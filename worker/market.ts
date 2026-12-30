import { ITEMS, isJewel } from '../shared/data';
import { LOOK_LEASH, ON_SHOW, SIGN_MAX, SIGN_MIN, STALL_GOODS, STALL_KEPT_MS, STALL_LEVEL, isPrice, showy, stallTrouble } from '../shared/market';
import { pieceName, readOpts } from '../shared/options';
import type { OwnStall, Sale, StallGood, StallView } from '../shared/protocol';
import type { Vec, Zone } from '../shared/world';
import { loadItems, requireTown, type CharacterRow } from './characters';
import type { Hero } from './entities';
import type { Env } from './env';
import { ApiError, int, str } from './http';
import { tidyWords } from './social';
import { exchange } from './trade';

/** What the zone room lends to its market. */
export interface Square {
  readonly env: Env;
  readonly heroes: Map<number, Hero>;
  readonly store: SyncKvStorage;
  zone(): Zone;
  wait(work: Promise<unknown>): void;
  flush(h: Hero): Promise<void>;
  refresh(h: Hero): Promise<void>;
  show(h: Hero): void;
  rouse(): void;
}

/** One piece on a counter. `k` is new whenever the piece or its price is, so a buyer always gets what they saw. */
export interface Good extends StallGood { id: string }
export interface Stall { name: string; goods: Good[]; sold: Sale[]; taken: number; x: number; z: number; left?: number }

const KEY = 'stall:', SOLD_SHOWN = 12;
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const gold = (n: number) => `${n.toLocaleString('en')} gold`;
const called = (g: { b: string; up: number; op: string; q: number }) => (g.q > 1 ? `${g.q} ${ITEMS[g.b].name}s` : pieceName(g.b, g.up, g.op));

/**
 * Stalls that players keep in Haven. The goods stay in the keeper's bag until someone pays, and then change hands
 * together with the gold in one database transaction. What a stall offers is also written down in the room, because
 * the room forgets everything else when the town falls asleep.
 */
export class Market {
  private buying = new Set<Good>();
  /** Starts from the clock, so that a number is not used again after the room has forgotten everything. */
  private next = Date.now() % 1e9;
  constructor(private at: Square) {}

  // ================================================================ keeping a stall

  private keepers() { return [...this.at.heroes.values()].filter((h) => h.stall); }

  /** Opens a stall where the hero stands. Says what is in the way, if anything is. */
  async open(h: Hero, name: string, want: { id: string; p: number }[]): Promise<string | null> {
    const trouble = () => {
      if (h.stall) return 'Your stall is open already.';
      if (h.level < STALL_LEVEL && !h.resets) return `You can keep a stall from level ${STALL_LEVEL} on.`;
      if (h.dead || h.duel) return 'You cannot do that right now.';
      if (h.deal) return 'Finish your trade first.';
      return stallTrouble(this.at.zone(), h, this.keepers());
    };
    const no = trouble();
    if (no) return no;
    const items = await loadItems(this.at.env.DB, h.charId), goods: Good[] = [];
    for (const { id, p } of want) {
      const i = items.find((k) => k.id === id && k.location === 'bag');
      if (!i) return 'One of these pieces is no longer in your bag.';
      goods.push({ k: ++this.next, id, b: i.base_id, up: i.upgrade, op: i.opts, q: i.quantity, p });
    }
    const late = this.at.heroes.has(h.id) ? trouble() : 'You cannot do that right now.';
    if (late) return late;
    h.stall = { name, goods, sold: [], taken: 0, x: h.x, z: h.z };
    h.goal = null;
    h.target = h.lootGoal = 0;
    h.queued = '';
    h.auto = false;
    this.changed(h);
    return null;
  }
  close(h: Hero, why = '') {
    if (!h.stall) return;
    h.stall = null;
    this.at.store.delete(KEY + h.charId);
    h.out.own = null;
    if (why) (h.out.note ??= []).push(why);
    for (const b of this.at.heroes.values()) if (b.looking === h) this.turnAway(b, `${h.name} has closed the stall.`);
    this.at.show(h);
    this.at.rouse();
  }
  /** Tells everyone concerned how a stall stands now, and writes it down. */
  private changed(h: Hero) {
    const s = h.stall!;
    this.at.store.put(KEY + h.charId, s);
    h.out.own = this.own(s);
    const view = this.view(h);
    for (const b of this.at.heroes.values()) if (b.looking === h) b.out.stall = view;
    this.at.show(h);
    this.at.rouse();
  }

  // ================================================================ what others see

  private view(h: Hero): StallView {
    return { id: h.id, n: h.name, c: h.cls, l: h.level, ...(h.look.g ? { g: h.look.g } : {}), ...(h.guild ? { gd: [h.guild.name, h.guild.crest] as [string, string] } : {}), sign: h.stall!.name, goods: h.stall!.goods.map(({ k, b, up, op, q, p }) => ({ k, b, up, op, q, p })) };
  }
  private own(s: Stall): OwnStall {
    return { sign: s.name, goods: s.goods.map(({ id, k, b, up, op, q, p }) => ({ id, k, b, up, op, q, p })), sold: s.sold, taken: s.taken };
  }

  /** A hero steps up to a stall, or with 0 turns away from it. */
  look(h: Hero, id: unknown) {
    const s = typeof id === 'number' ? this.at.heroes.get(id) : undefined;
    h.looking = null;
    if (!s || s === h) return;
    if (!s.stall) return h.say(`${s.name} has closed the stall.`);
    if (dist(h, s) > LOOK_LEASH) return h.say(`Walk closer to ${s.name}'s stall.`);
    h.looking = s;
    h.out.stall = this.view(s);
  }
  private turnAway(b: Hero, why = '') {
    b.looking = null;
    b.out.stall = null;
    if (why) b.say(why);
  }

  // ================================================================ buying

  /** One hero buys one piece from another. Says what stood in the way, if anything did. */
  async buy(h: Hero, from: string, k: number, p: number): Promise<string | null> {
    const s = this.keepers().find((o) => o.name === from), stall = s?.stall, g = stall?.goods.find((x) => x.k === k);
    if (!s || !stall) return `${from} has closed the stall.`;
    if (s === h) return 'You cannot buy from yourself.';
    if (!g || g.p !== p) return 'That piece is no longer for sale.';
    if (h.dead) return 'You cannot do that right now.';
    if (h.stall) return 'Close your own stall first.';
    if (h.deal) return 'Finish your trade first.';
    if (dist(h, s) > LOOK_LEASH) return `Walk closer to ${s.name}'s stall.`;
    if (this.buying.has(g)) return 'Somebody else is paying for that piece right now.';
    this.buying.add(g);
    try {
      // Gold picked up in the last few seconds has to be in the purse before it can be spent.
      await Promise.all([this.at.flush(h), this.at.flush(s)]);
      if (s.stall !== stall || !stall.goods.includes(g)) return 'That piece is no longer for sale.';
      const r = await exchange(this.at.env.DB, [
        { charId: s.charId, nonce: s.nonce, rows: s.bagRows, gold: 0, items: [{ id: g.id, b: g.b, up: g.up, op: g.op, q: g.q, slot: 0 }] },
        { charId: h.charId, nonce: h.nonce, rows: h.bagRows, gold: g.p, items: [] },
      ]);
      if (r === 'poor') return `That costs ${gold(g.p)}. You do not have enough.`;
      if (r === 'changed') { await this.check(s); return 'That piece is no longer for sale.'; }
      if (r !== 'done') return 'Your bag has no room for this.';
      stall.goods = stall.goods.filter((x) => x !== g);
      stall.sold = [{ b: g.b, up: g.up, op: g.op, q: g.q, p: g.p, n: h.name }, ...stall.sold].slice(0, SOLD_SHOWN);
      stall.taken += g.p;
      s.out.sold = [...(s.out.sold ?? []), { b: g.b, up: g.up, op: g.op, q: g.q, p: g.p, n: h.name }];
      if (s.stall === stall) {
        if (stall.goods.length) this.changed(s);
        else this.close(s, `Everything is sold. Your stall took ${gold(stall.taken)}.`);
      }
      this.at.rouse();
      // The buyer's own reply already carries the new bag.
      await Promise.all([s, h].filter((o) => this.at.heroes.has(o.id)).map((o) => this.at.refresh(o).catch((e) => console.error('Could not reload after a sale', e))));
      return null;
    } finally {
      this.buying.delete(g);
    }
  }

  // ================================================================ upkeep

  /** Takes down whatever has left the keeper's bag, or changed in it, since it was put on the counter. */
  async check(h: Hero) {
    const s = h.stall;
    if (!s) return;
    const items = await loadItems(this.at.env.DB, h.charId);
    if (h.stall !== s) return;
    const there = (g: Good) => items.some((i) => i.id === g.id && i.location === 'bag' && i.upgrade === g.up && i.opts === g.op && i.quantity === g.q);
    const gone = s.goods.filter((g) => !there(g) && !this.buying.has(g));
    if (!gone.length) return;
    s.goods = s.goods.filter((g) => !gone.includes(g));
    for (const g of gone) h.say(`${called(g)} ${isJewel(g.b) && g.q > 1 ? 'are' : 'is'} no longer on your stall, because your bag has changed.`);
    if (s.goods.length) this.changed(h); else this.close(h, 'Your stall is closed. Nothing is left on it.');
  }

  /** Buyers who wander off lose sight of the goods. */
  tick() {
    for (const h of this.at.heroes.values()) if (h.looking && (h.dead || dist(h, h.looking) > LOOK_LEASH)) this.turnAway(h);
  }

  /** A hero is back in town. If they kept a stall a moment ago, or while the town slept, it still stands. */
  back(h: Hero, stayed: boolean, now: number) {
    const s = this.at.store.get<Stall>(KEY + h.charId);
    if (!s) return;
    if (!stayed || (s.left && now - s.left > STALL_KEPT_MS)) { this.at.store.delete(KEY + h.charId); return; }
    delete s.left;
    h.stall = s;
    h.x = s.x;
    h.z = s.z;
    this.at.store.put(KEY + h.charId, s);
  }
  /** The hero's own screen is ready and has to hear about their stall. */
  greet(h: Hero) {
    h.looking = null;
    if (!h.stall) return;
    h.out.own = this.own(h.stall);
    this.at.wait(this.check(h).catch((e) => console.error('Could not look through a stall', e)));
  }
  /** A hero is gone from this room. Whoever only lost the connection may come back to their stall. */
  left(h: Hero, away: boolean, now: number) {
    for (const b of this.at.heroes.values()) if (b.looking === h) this.turnAway(b, `${h.name} has left.`);
    h.looking = null;
    if (!h.stall) return;
    if (away) this.at.store.delete(KEY + h.charId); else this.at.store.put(KEY + h.charId, { ...h.stall, left: now });
    h.stall = null;
    for (const [k, s] of this.at.store.list<Stall>({ prefix: KEY })) if (s.left && now - s.left > STALL_KEPT_MS) this.at.store.delete(k);
  }
}

/** What stands on the counter for everyone to see. */
export const onShow = (s: Stall): [string, number, 0 | 1][] => [...s.goods]
  .sort((a, b) => showy({ base_id: b.b, upgrade: b.up, opts: b.op }, b.p) - showy({ base_id: a.b, upgrade: a.up, opts: a.op }, a.p))
  .slice(0, ON_SHOW).map((g) => [g.b, g.up, readOpts(g.op).ex ? 1 : 0]);

// ================================================================ requests

const room = (env: Env, c: CharacterRow) => env.ZONE_ROOM.get(env.ZONE_ROOM.idFromName(c.zone));

export async function openStall(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const sign = tidyWords(body.sign), goods = body.goods;
  if (sign.length < SIGN_MIN || [...sign].length > SIGN_MAX) throw new ApiError(400, `Write ${SIGN_MIN} to ${SIGN_MAX} letters on your sign.`);
  if (!Array.isArray(goods) || !goods.length) throw new ApiError(400, 'Put something on your stall first.');
  if (goods.length > STALL_GOODS) throw new ApiError(400, `A stall holds ${STALL_GOODS} pieces.`);
  const want = goods.map((g: { id?: unknown; p?: unknown } | null) => {
    if (!isPrice(g?.p)) throw new ApiError(400, 'Every piece needs a price in whole gold.');
    return { id: str(g?.id, 'id', 64), p: g.p };
  });
  if (new Set(want.map((g) => g.id)).size !== want.length) throw new ApiError(400, 'A piece can only lie on your stall once.');
  const no = c.session_nonce ? await room(env, c).openStall(c.id, sign, want) : 'You cannot do that right now.';
  if (no) throw new ApiError(409, no);
}

export async function buyFromStall(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const from = str(body.from, 'from', 40), k = int(body.k, 'k', 1, 1e12);
  if (!isPrice(body.p)) throw new ApiError(400, 'Missing or invalid "p".');
  const no = c.session_nonce ? await room(env, c).buyFromStall(c.id, from, k, body.p) : 'You cannot do that right now.';
  if (no) throw new ApiError(409, no);
}
