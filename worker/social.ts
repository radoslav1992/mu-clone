import { ITEMS, isJewel, type ItemRow } from '../shared/data';
import { findRoom } from '../shared/bag';
import type { AskKind, ClientMsg, DealPiece, DealSide, DealView, GameEvent, PartyView } from '../shared/protocol';
import { zoneIn } from '../shared/events';
import { ASK_MS, CHAT_MAX, PARTY_MAX, SHARE_RANGE, TRADE_LEASH, TRADE_RANGE, TRADE_ROWS } from '../shared/social';
import type { Vec } from '../shared/world';
import type { Hero } from './entities';
import type { Env } from './env';
import type { Party, Who } from './party';
import { exchange } from './trade';

/** What the zone room lends to this part of it. */
export interface Room {
  readonly env: Env;
  readonly heroes: Map<number, Hero>;
  /** What this room is called, which is more than its zone where a zone has several. */
  name(): string;
  tell(e: GameEvent): void;
  wait(work: Promise<unknown>): void;
  flush(h: Hero): Promise<void>;
  refresh(h: Hero): Promise<void>;
  /** Makes sure a tick follows, so that what was put in someone's `out` is sent. */
  rouse(): void;
}

interface Half { h: Hero; items: DealPiece[]; gold: number; ok: boolean }
export interface Deal { rev: number; halves: [Half, Half]; busy: boolean }
interface Ask { k: AskKind; from: Hero; to: Hero; until: number }

/** After a refusal, the same hero cannot ask again for this long. */
const REFUSED_MS = 15_000;
const MAX_ASKS = 4;

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const who = (h: Hero): Who => ({ charId: h.charId, name: h.name, cls: h.cls, level: h.level, ...(h.look.g ? { grown: 1 as const } : {}) });
const partyView = (p: Party): PartyView => ({ lead: p.members[0].name, m: p.members.map((m) => ({ n: m.name, c: m.cls, l: m.level, z: zoneIn(m.zone ?? ''), ...(m.grown ? { g: 1 as const } : {}) })) });

/** Plain words only: no control or direction marks, no towers of accents, and no more than fits. */
export function tidyWords(v: unknown) {
  if (typeof v !== 'string') return '';
  const s = v.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').replace(/(\p{M}{3})\p{M}+/gu, '$1').trim();
  return s.length > CHAT_MAX ? [...s].slice(0, CHAT_MAX).join('') : s;
}

/** Everything players in one zone do with each other: talk, band together and trade. */
export class Social {
  private asks: Ask[] = [];
  private refused = new Map<string, number>();
  /** The newest revision seen of each party, so that news arriving late is not taken for news. */
  private seen = new Map<string, number>();
  private turns = new Map<string, number>();
  constructor(private room: Room) {}

  private players() { return [...this.room.heroes.values()].filter((h) => !h.bot); }
  private get hall() { return this.room.env.PARTY_HALL.get(this.room.env.PARTY_HALL.idFromName('all')); }
  /** Runs a request to the party hall. If it cannot be reached, the hero hears about it and nothing else breaks. */
  private ask<T>(h: Hero, work: Promise<T>, then: (r: T) => void) {
    this.room.wait(work.then(then).catch((e) => { console.error('Party hall failed', e); h.say('Parties cannot be reached right now. Try again.'); }));
  }

  /** Returns false when the message is not for this part of the room. */
  handle(h: Hero, m: ClientMsg): boolean {
    const now = Date.now();
    switch (m.t) {
      case 'say': this.say(h, m.to, tidyWords(m.text), now); return true;
      case 'ask': if (m.k === 'party' || m.k === 'trade') this.request(h, m.k, m.id, now); return true;
      case 'answer': this.answer(h, m.k, m.id, m.yes === true, now); return true;
      case 'party': {
        const p = h.party;
        if (!p) return true;
        const out = m.do === 'leave' ? h.charId : m.do === 'remove' ? p.members.find((k) => k.name === m.n)?.charId : undefined;
        if (!out) return true;
        if (out !== h.charId && p.members[0].charId !== h.charId) h.say('Only the leader can remove someone.');
        else this.ask(h, this.hall.leave(out, h.charId, this.room.name()), (r) => { if (r) this.partyChanged(r); });
        return true;
      }
      case 'deal': if (h.deal) this.bargain(h, h.deal, m); return true;
    }
    return false;
  }

  // ================================================================ chat

  private say(h: Hero, to: 'all' | 'party', text: string, now: number) {
    if (!text) return;
    h.breath = Math.min(5, h.breath + (now - h.spokeAt) / 1500);
    h.spokeAt = now;
    if (h.breath < 1) return h.say('You are talking too fast. Wait a moment.');
    h.breath--;
    if (to !== 'party') return this.room.tell(['say', h.id, text]);
    const p = h.party;
    if (!p) return h.say('You are not in a party.');
    this.partySay(p.id, h.name, text);
    if (p.members.some((k) => k.zone && k.zone !== this.room.name())) this.ask(h, this.hall.say(h.charId, text, this.room.name()), () => {});
  }
  partySay(id: string, name: string, text: string) {
    for (const h of this.players()) if (h.party?.id === id) (h.out.say ??= []).push([name, text]);
    this.room.rouse();
  }

  // ================================================================ asking

  private request(h: Hero, k: AskKind, id: number, now: number) {
    const to = this.room.heroes.get(id);
    if (!to || to === h) return;
    if (to.bot) return h.say(`${to.name} is an adventurer who travels alone.`);
    this.asks = this.asks.filter((a) => a.until > now);
    // Two heroes who ask each other for the same thing have agreed.
    if (this.asks.some((a) => a.k === k && a.from === to && a.to === h)) return this.answer(h, k, id, true, now);
    const no = this.trouble(h, to, k);
    if (no) return h.say(no);
    if (this.asks.some((a) => a.k === k && a.from === h && a.to === to)) return h.say(`${to.name} has not answered yet.`);
    if ((this.refused.get(`${k}${h.charId}${to.charId}`) ?? 0) > now) return h.say(`${to.name} has just declined. Wait a little before asking again.`);
    if (this.asks.filter((a) => a.from === h).length >= MAX_ASKS) return h.say('Wait for an answer before you ask anyone else.');
    this.asks.push({ k, from: h, to, until: now + ASK_MS });
    (to.out.ask ??= []).push({ k, id: h.id, n: h.name });
    (h.out.note ??= []).push(k === 'party' ? `You invited ${to.name} to your party.` : `You asked ${to.name} to trade.`);
  }

  /** Why these two cannot join forces or trade at the moment, in words for the one who asked. */
  private trouble(h: Hero, to: Hero, k: AskKind): string | null {
    if (k === 'party') {
      if (h.party && h.party.members[0].charId !== h.charId) return 'Only the leader can invite.';
      if (h.party && h.party.members.length >= PARTY_MAX) return 'Your party is full.';
      if (to.party) return `${to.name} is already in ${to.party.id === h.party?.id ? 'your' : 'a'} party.`;
      return null;
    }
    if (h.dead || to.dead) return 'The fallen cannot trade.';
    if (h.deal) return 'Finish your trade first.';
    if (to.deal) return `${to.name} is trading with someone else.`;
    return dist(h, to) > TRADE_RANGE ? `Walk closer to ${to.name} to trade.` : null;
  }

  private answer(h: Hero, k: AskKind, id: number, yes: boolean, now: number) {
    const a = this.asks.find((q) => q.k === k && q.to === h && q.from.id === id);
    this.asks = this.asks.filter((q) => q !== a);
    if (!a || a.until < now) { if (yes) h.say('That offer has run out.'); return; }
    const { from } = a;
    if (!yes) {
      if (this.refused.size > 200) this.refused.clear();
      this.refused.set(`${k}${from.charId}${h.charId}`, now + REFUSED_MS);
      return from.say(`${h.name} declined.`);
    }
    const no = this.trouble(from, h, k);
    if (no) { h.say(no); return from.say(no); }
    if (k === 'trade') return this.open(from, h);
    this.ask(h, this.hall.join(who(from), who(h), this.room.name()), (r) => {
      if (r.party) return void this.partyChanged(r.party);
      for (const p of [h, from]) p.say(r.why ?? 'That did not work.');
    });
  }

  // ================================================================ parties

  /** Looks up the party of a hero who has arrived, or passes on that they gained a level. */
  enter(h: Hero) {
    h.entered = this.hall.enter(who(h), this.room.name()).then((p) => {
      if (p) this.partyChanged(p, h);
      else { h.party = null; h.out.party = null; }
    }).catch((e) => console.error('Could not look up a party', e));
    this.room.wait(h.entered);
  }
  /** Reports a hero who has left the zone. */
  async away(h: Hero) {
    await h.entered;
    if (h.party) await this.hall.away(h.charId, this.room.name()).catch((e) => console.error('Could not report a departure', e));
  }

  /** Takes in the newest state of a party, and answers with everyone who is here. */
  partyChanged(p: Party, arrived?: Hero): string[] {
    const last = this.seen.get(p.id) ?? 0, here = this.players();
    if (p.rev > last || (arrived && p.rev === last)) {
      if (this.seen.size > 300) for (const id of [...this.seen.keys()]) if (!here.some((h) => h.party?.id === id)) this.seen.delete(id);
      this.seen.set(p.id, p.rev);
      const view = p.members.length ? partyView(p) : null;
      for (const h of here) {
        if (p.members.some((m) => m.charId === h.charId)) { h.party = p; h.out.party = view; }
        else if (h.party?.id === p.id) { h.party = null; h.out.party = null; }
      }
      this.room.rouse();
    }
    return here.map((h) => h.charId);
  }

  /** The hero and every party member who stands close enough to share in something that happens at a place. */
  near(h: Hero, at: Vec): Hero[] {
    const p = h.party;
    if (!p) return [h];
    return this.players().filter((k) => k === h || (k.party?.id === p.id && !k.dead && dist(k, at) <= SHARE_RANGE));
  }
  /** Whose turn it is to receive a piece. Party members close by take turns. */
  turn(h: Hero, at: Vec): Hero {
    const near = this.near(h, at);
    if (near.length < 2) return h;
    if (this.turns.size > 300) this.turns.clear();
    const n = this.turns.get(h.party!.id) ?? 0;
    this.turns.set(h.party!.id, n + 1);
    return near[n % near.length];
  }

  // ================================================================ trading

  private open(a: Hero, b: Hero) {
    const half = (h: Hero): Half => ({ h, items: [], gold: 0, ok: false });
    a.deal = b.deal = { rev: 1, halves: [half(a), half(b)], busy: false };
    for (const h of [a, b]) { h.goal = null; h.target = 0; h.lootGoal = 0; h.queued = ''; }
    this.show(a.deal);
  }
  private show(d: Deal) {
    const side = ({ items, gold, ok }: Half): DealSide => ({ items, gold, ok });
    d.halves.forEach((mine, i) => {
      const theirs = d.halves[i ? 0 : 1], { name: n, cls: c, level: l } = theirs.h, g = theirs.h.look.g;
      mine.h.out.deal = { rev: d.rev, n, c, l, ...(g ? { g } : {}), mine: side(mine), theirs: side(theirs), busy: d.busy } satisfies DealView;
    });
    this.room.rouse();
  }
  /** Any change to either offer takes back both acceptances, so nobody agrees to something they have not seen. */
  private changed(d: Deal) {
    d.rev++;
    for (const s of d.halves) s.ok = false;
    this.show(d);
  }

  private bargain(h: Hero, d: Deal, m: Extract<ClientMsg, { t: 'deal' }>) {
    if (d.busy) return;
    const mine = d.halves.find((s) => s.h === h)!;
    switch (m.do) {
      case 'put': if (typeof m.id === 'string' && m.id.length <= 64) this.room.wait(this.put(d, mine, m.id, m.q).catch((e) => console.error('Could not offer a piece', e))); return;
      case 'take': {
        const left = mine.items.filter((i) => i.id !== m.id);
        if (left.length === mine.items.length) return;
        mine.items = left;
        return this.changed(d);
      }
      case 'gold': {
        if (!Number.isInteger(m.g) || m.g < 0) return;
        const g = Math.min(m.g, h.gold);
        if (g < m.g) h.say(`You have ${h.gold.toLocaleString('en')} gold.`);
        if (g === mine.gold) return this.show(d);
        mine.gold = g;
        return this.changed(d);
      }
      case 'accept':
        // Whoever accepts names the offer they were looking at. If it has changed since, that is no agreement.
        if (m.rev !== d.rev) return h.say('The offer has just changed. Look again.');
        if (d.halves.every((s) => !s.items.length && !s.gold)) return h.say('Neither of you has offered anything yet.');
        if (mine.gold > h.gold) { mine.gold = h.gold; h.say('You no longer have that much gold.'); return this.changed(d); }
        mine.ok = true;
        d.busy = d.halves.every((s) => s.ok);
        this.show(d);
        if (d.busy) this.room.wait(this.settle(d));
        return;
      case 'wait':
        mine.ok = false;
        return this.show(d);
      case 'close': return this.end(d, `${h.name} closed the trade.`, h);
    }
  }

  private async put(d: Deal, mine: Half, id: string, q: unknown) {
    const row = await this.room.env.DB.prepare(`SELECT id, base_id, upgrade, quantity, opts FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag' AND quantity > 0`)
      .bind(id, mine.h.charId).first<ItemRow>();
    if (mine.h.deal !== d || d.busy) return;
    if (!row) return mine.h.say('That piece is no longer in your bag.');
    const old = mine.items.find((i) => i.id === id), rest = mine.items.filter((i) => i !== old);
    const many = isJewel(row.base_id) && Number.isInteger(q) ? Math.max(1, Math.min(row.quantity, q as number)) : row.quantity;
    if (old?.q === many) return;
    const slot = old?.slot ?? findRoom(rest.map((i) => ({ id: i.id, base_id: i.b, slot: i.slot })), row.base_id, TRADE_ROWS);
    if (slot < 0) return mine.h.say(`There is no room in the trade for ${ITEMS[row.base_id].name}.`);
    mine.items = [...rest, { id, b: row.base_id, up: row.upgrade, op: row.opts, q: many, slot }];
    this.changed(d);
  }

  private async settle(d: Deal) {
    const [a, b] = d.halves, both = [a, b] as const;
    try {
      // Gold picked up in the last few seconds has to be in the purse before it can be spent.
      await Promise.all([this.room.flush(a.h), this.room.flush(b.h)]);
      const r = await exchange(this.room.env.DB, [a, b].map((s) => ({ charId: s.h.charId, nonce: s.h.nonce, rows: s.h.bagRows, gold: s.gold, items: s.items })) as Parameters<typeof exchange>[1]);
      if (r !== 'done') {
        d.busy = false;
        if (both.some((s) => !this.room.heroes.has(s.h.id))) return this.end(d, 'The other hero has left. Nothing changed hands.');
        for (const s of both) {
          s.h.say(r === 'poor' ? 'One of you no longer has the gold. Nothing changed hands.' : r === 'changed' ? 'A piece on offer is no longer in the bag. Nothing changed hands.'
            : both[r.full] === s ? 'Your bag has no room for this. Nothing changed hands.' : `${both[r.full].h.name} has no room in their bag. Nothing changed hands.`);
        }
        if (r === 'changed') await this.recheck(both);
        return this.changed(d);
      }
      for (const [s, o] of [[a, b], [b, a]] as const) {
        s.h.deal = null;
        s.h.out.deal = null;
        (s.h.out.note ??= []).push(`Trade with ${o.h.name} complete.`);
        for (const i of o.items) (s.h.out.got ??= []).push({ b: i.b, up: i.up, q: i.q, op: i.op });
        if (o.gold) s.h.out.g = (s.h.out.g ?? 0) + o.gold;
      }
    } catch (e) {
      console.error('Trade failed', e);
      d.busy = false;
      this.end(d, 'The trade could not be finished. Look in your bag to see what you have.');
    }
    this.room.rouse();
    for (const s of both) if (this.room.heroes.has(s.h.id)) await this.room.refresh(s.h).catch((e) => console.error('Could not reload after a trade', e));
  }

  /** Drops from the trays whatever has left a bag in the meantime. */
  private async recheck(both: readonly Half[]) {
    for (const s of both) {
      const { results } = await this.room.env.DB.prepare(`SELECT id, upgrade, quantity, opts FROM inventory_items WHERE character_id = ? AND location = 'bag' AND quantity > 0`).bind(s.h.charId).all<ItemRow>();
      s.items = s.items.filter((i) => results.some((r) => r.id === i.id && r.upgrade === i.up && r.opts === i.op && r.quantity >= i.q));
    }
  }

  private end(d: Deal, why: string, by?: Hero) {
    for (const { h } of d.halves) {
      if (h.deal !== d) continue;
      h.deal = null;
      h.out.deal = null;
      if (h !== by) h.say(why);
    }
    this.room.rouse();
  }

  // ================================================================ upkeep

  tick() {
    for (const { deal: d } of this.room.heroes.values()) {
      if (!d || d.busy) continue;
      const [a, b] = d.halves, fallen = [a.h, b.h].find((h) => h.dead);
      if (fallen) this.end(d, `The trade ended when ${fallen.name} fell.`);
      else if (dist(a.h, b.h) > TRADE_LEASH) this.end(d, 'You walked too far apart to trade.');
    }
  }
  /** A hero is gone from this zone. A trade that is already being settled finishes by itself. */
  left(h: Hero) {
    this.asks = this.asks.filter((a) => a.from !== h && a.to !== h);
    if (h.deal && !h.deal.busy) this.end(h.deal, `${h.name} left. Nothing changed hands.`, h);
  }
  /** Before the room falls asleep, which forgets everything that is not stored. */
  sleep() {
    this.asks = [];
    for (const { deal: d } of this.room.heroes.values()) if (d && !d.busy) this.end(d, 'The trade was closed because nobody moved.');
  }
}
