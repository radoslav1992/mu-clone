import { DurableObject } from 'cloudflare:workers';
import {
  CLASSES, ITEMS, MAX_LEVEL, MOBS, POTION_COOLDOWN, POTION_HEAL, RIVAL, VIP_EXP, VIP_JEWEL, casketOf, isJewel, isMelee, type ItemRow,
} from '../shared/data';
import { sizeOf } from '../shared/bag';
import { MATE_BACK, MATE_BRUNT, MATE_MEND, MATE_REST_MS, flies } from '../shared/companions';
import { EVENTS, TICKET_PARTS, eventWindow, isEvent, roomFor, zoneIn, type EventId } from '../shared/events';
import { expFactor, expToNext, mitigate } from '../shared/formulas';
import { WYRM } from '../shared/raids';
import type { ClientMsg, GameEvent, ServerMsg, Spawn, Update } from '../shared/protocol';
import {
  LOOT_RADIUS, PET_LOOT_RADIUS, PORTAL_RADIUS, ZONES, entryLevel, floorOf, isTown, isZone, needs, resolve, sameFloor, sees, step, type Portal, type Vec, type Zone, type ZoneId,
} from '../shared/world';
import { FORFEIT, RIVAL_LEVEL, inPit, standingOf } from '../shared/rivalry';
import { PARTY_BONUS } from '../shared/social';
import { SKILLS } from '../shared/skills';
import { BEARERS, pointsPerLevel, proofs, trialOf } from '../shared/trials';
import { Arts } from './arts';
import { asHero, bagInsert, type CharacterRow } from './characters';
import type { Contest, Hall } from './contest';
import { Beast, Hero, Mob, dropView, makeBot, type Drop, type Foe } from './entities';
import { raidTiming, timetable, type Env } from './env';
import { isAssertFailure, isUniqueFailure, secureRandom } from './http';
import { Keep } from './keep';
import { command, dismiss } from './lords';
import { Market } from './market';
import { Muster } from './muster';
import type { Guild } from './guild';
import type { Party } from './party';
import { Raids, type Field } from './raids';
import { Rivalry } from './rivalry';
import { Hollowball } from './ball';
import { Social } from './social';
import { Spire } from './spire';
import { rollGear, rollLesson, rollMate } from './spoils';

const TICK_MS = 100;
const FLUSH_MS = 10_000;
/** Town rooms stop simulating after this long without input, which lets the object hibernate. */
const TOWN_SLEEP_MS = 180_000;
const RESPAWN_MS = 4000;
const DROP_LIFE_MS = 45_000;
const DROP_OWNER_MS = 12_000;
/** A piece someone threw down lies longer, so a mistake can be put right. */
const DISCARD_LIFE_MS = 120_000;
const BOT_FILL_BELOW = 5;
const HUNT_RADIUS = 15;
const HUNT_LEASH = 30;

const HERO_SQL = `SELECT c.*, u.vip_until, (SELECT guild_id FROM guild_members WHERE character_id = c.id) AS guild_id
  FROM characters c JOIN users u ON u.id = c.user_id WHERE c.id = ?`;
type HeroRow = CharacterRow & { vip_until: number; guild_id: string | null };

interface Attachment { room: string; charId: string; userId: string }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
/** Bag squares a drop needs. */
const squares = (d: Drop) => sizeOf(d.b!)[0] * sizeOf(d.b!)[1];

export class ZoneRoom extends DurableObject<Env> {
  private zone!: Zone;
  /** What this room is called. A zone has one room, or one for each level bracket. */
  private name = '';
  private contest: Contest | null = null;
  private heroes = new Map<number, Hero>();
  private mobs = new Map<number, Mob>();
  private beasts = new Map<number, Beast>();
  private drops = new Map<number, Drop>();
  private bySocket = new Map<WebSocket, Hero>();
  private leaving = new Map<string, Promise<void>>();
  private respawns: { at: number; camp: number }[] = [];
  private bossAt = 0;
  private later: { at: number; run: () => void }[] = [];
  private nextId = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTick = 0;
  private slowAt = 0;
  private ball: Hollowball = new Hollowball({
    heroes: this.heroes,
    zone: () => this.zone,
    tell: (e) => { this.events.push(e); },
    show: (h) => { if (this.heroes.has(h.id)) this.added.push(h); },
    recruit: (level, at) => this.recruit(level, at),
    fight: (h, foe, now) => { this.arts.choose(h, foe, dist(h, foe) - foe.radius, now); },
    pay: (h, gold) => { h.gold += gold; h.pend.gold += gold; h.out.g = (h.out.g ?? 0) + gold; },
    rally: (h) => this.social.rally(h),
    record: (guilds, winner) => this.social.played(guilds, winner),
  });
  private rivalry = new Rivalry({
    heroes: this.heroes,
    zone: () => this.zone,
    event: () => !!this.contest,
    tell: (e) => { this.events.push(e); },
    show: (h) => { this.added.push(h); },
    fight: (h, foe, now) => { this.arts.choose(h, foe, dist(h, foe) - foe.radius, now); },
    pay: (h, at, gold) => this.lay(at, 'gold', gold, undefined, 0, '', h, Date.now()),
    forfeit: (v, by) => { this.ctx.waitUntil(this.forfeit(v, by).catch((e) => console.error('An outlaw kept everything', e))); },
    ball: this.ball,
    warKill: (by, v) => this.social.warKill(by, v),
  });
  private social = new Social({
    env: this.env, heroes: this.heroes, rivalry: this.rivalry,
    name: () => this.name,
    tell: (e) => { this.events.push(e); },
    wait: (work) => this.ctx.waitUntil(work),
    flush: (h) => this.flush(h),
    refresh: (h) => this.refresh(h),
    rouse: () => { if (this.players().length) this.start(); },
    show: (h) => { if (this.heroes.has(h.id)) this.added.push(h); },
    later: (ms, run) => this.wait(ms, run),
  });

  private market = new Market({
    env: this.env, heroes: this.heroes, store: this.ctx.storage.kv,
    zone: () => this.zone,
    wait: (work) => this.ctx.waitUntil(work),
    flush: (h) => this.flush(h),
    refresh: (h) => this.refresh(h),
    show: (h) => { if (this.heroes.has(h.id)) this.added.push(h); },
    rouse: () => { if (this.players().length) this.start(); },
  });

  private arts = new Arts({
    heroes: this.heroes, mobs: this.mobs, beasts: this.beasts,
    zone: () => this.zone,
    foes: (h) => this.foes(h),
    foe: (h, id) => this.foe(h, id),
    solo: () => !!this.contest?.solo,
    tell: (e) => { this.events.push(e); },
    wait: (ms, run) => this.wait(ms, run),
    hit: (h, m, mult) => this.hit(h, m, mult),
    harm: (h, m, amount, how, src) => this.harm(h, m, amount, how, src),
    newId: () => this.nextId++,
    appear: (b) => { this.added.push(b); },
    vanish: (id) => { this.removed.push(id); },
  });

  private field: Field = {
    heroes: this.heroes, mobs: this.mobs, beasts: this.beasts,
    zone: () => this.zone,
    timing: () => raidTiming(this.env),
    store: this.ctx.storage.kv,
    tell: (e) => { this.events.push(e); },
    wait: (ms, run) => this.wait(ms, run),
    spawn: (id, level, x, z) => this.spawnMob(id, level, x, z, -1),
    hurt: (h, m, mult) => this.hurt(h, m, mult),
    hurtBeast: (b, m) => this.arts.hurtBeast(b, m),
    vanish: (m) => { if (this.mobs.delete(m.id)) this.removed.push(m.id); },
  };
  private raids = new Raids(this.field);

  private hall: Hall = {
    heroes: this.heroes, mobs: this.mobs,
    zone: () => this.zone,
    hours: () => timetable(this.env)[this.contest!.id],
    players: () => this.players(),
    tell: (e) => { this.events.push(e); },
    spawn: (id, level, x, z) => this.spawnMob(id, level, x, z, -1),
    clear: () => { for (const id of this.mobs.keys()) this.removed.push(id); this.mobs.clear(); },
    recruit: (level, at) => this.recruit(level, at),
    dismiss: (h) => this.drop(h),
    show: (h) => { this.added.push(h); },
    home: (h, why) => { if (h.ws && !h.leaving) this.travel(h, 'haven', why); },
    drop: (b, x, z) => {
      const d: Drop = { id: this.nextId++, k: 'item', b, q: 1, x, z, o: 0, ownerUntil: 0, expires: Infinity, claimed: false };
      resolve(this.zone, d, 0.6);
      this.drops.set(d.id, d);
      this.dropsAdded.push(d);
      return d;
    },
    reward: (h, share, goods) => this.reward(h, share, goods),
    end: (h, by, over) => this.die(h, by, over),
    fight: (h, foe, now) => { this.arts.choose(h, foe, dist(h, foe) - foe.radius, now); },
    changed: () => { this.eventDirty = true; },
  };

  // Changes collected during a tick and sent as one frame.
  private added: (Hero | Mob | Beast)[] = [];
  private removed: number[] = [];
  private dropsAdded: Drop[] = [];
  private dropsGone: [number, number][] = [];
  private events: GameEvent[] = [];
  private eventDirty = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    const sockets = ctx.getWebSockets();
    if (sockets.length) ctx.blockConcurrencyWhile(() => this.wake(sockets));
  }

  // ================================================================ lifecycle

  /** Back from hibernation: memory is empty but the sockets are still open. Rebuild from attachments. */
  private async wake(sockets: WebSocket[]) {
    for (const ws of sockets) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (!a) { ws.close(1011, 'lost'); continue; }
      this.open(a.room);
      try {
        await this.join(ws, a);
      } catch (e) {
        console.error('Could not restore a session', e);
        ws.close(1011, 'restore failed');
      }
    }
  }

  private open(room: string) {
    if (this.zone) return;
    const id = zoneIn(room) ?? 'haven';
    this.name = room;
    this.contest = id === 'spire' ? new Spire(this.hall) : id === 'keep' ? new Keep(this.hall) : id === 'muster' ? new Muster(this.hall) : null;
    // Whatever moves in a land, moves in this room only.
    const { pit } = ZONES[id];
    this.zone = this.contest || pit ? { ...ZONES[id], ...(pit ? { pit: { ...pit } } : {}) } : ZONES[id];
    this.bossAt = Date.now() + 45_000;
  }

  private start() {
    if (this.timer) return;
    this.lastTick = Date.now();
    if (!this.mobs.size && !this.respawns.length) this.zone.camps.forEach((c, i) => { for (let n = 0; n < c.count; n++) this.spawnCampMob(i); });
    this.timer = setInterval(() => {
      try {
        this.tick();
      } catch (e) {
        console.error('Tick failed', this.name, e);
      }
    }, TICK_MS);
  }
  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const room = url.searchParams.get('room') ?? '';
    const charId = url.searchParams.get('char');
    if (!zoneIn(room) || !charId) return new Response('Bad request', { status: 400 });
    this.open(room);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    const a: Attachment = { room, charId, userId: '' };
    pair[1].serializeAttachment(a);
    await this.join(pair[1], a);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private async join(ws: WebSocket, a: Attachment) {
    await this.leaving.get(a.charId);
    const now = Date.now();
    let h = [...this.heroes.values()].find((p) => p.charId === a.charId);
    if (h?.ws) {
      // Same character, new tab or a page reload: hand the live hero to the new socket.
      const old = h.ws;
      // The new window knows nothing of a trade that was open in the old one.
      this.social.left(h);
      this.bySocket.delete(old);
      this.sendTo(old, { t: 'kick', why: 'This character connected from another window.' });
      this.close(old, 'replaced');
    } else {
      const nonce = crypto.randomUUID();
      const db = this.env.DB;
      const [, row, equips] = await db.batch([
        db.prepare('UPDATE characters SET session_nonce = ? WHERE id = ?').bind(nonce, a.charId),
        db.prepare(HERO_SQL).bind(a.charId),
        db.prepare(`SELECT * FROM inventory_items WHERE character_id = ? AND location = 'equip'`).bind(a.charId),
      ]);
      const c = asHero((row.results[0] ?? null) as unknown as HeroRow | null);
      if (!c) throw new Error('character vanished');
      h = new Hero(this.nextId++);
      h.charId = c.id;
      h.userId = c.user_id;
      h.nonce = nonce;
      h.sky = !!this.zone.wings;
      h.apply(c, equips.results as unknown as ItemRow[], c.vip_until, true);
      const at = c.zone === this.name ? c : this.zone.spawn;
      h.x = at.x + (at === c ? 0 : rnd(-1.5, 1.5));
      h.z = at.z + (at === c ? 0 : rnd(-1.5, 1.5));
      resolve(this.zone, h, h.radius);
      if (c.zone !== this.name) await db.prepare('UPDATE characters SET zone = ? WHERE id = ? AND session_nonce = ?').bind(this.name, c.id, nonce).run();
      h.nextFlush = now + FLUSH_MS;
      h.saved = h.signature();
      h.guildId = c.guild_id;
      this.market.back(h, c.zone === this.name, now);
      this.rivalry.spare(h, now);
      this.heroes.set(h.id, h);
      this.added.push(h);
    }
    const fresh = !h.ws;
    h.ws = ws;
    h.lastInput = now;
    this.bySocket.set(ws, h);
    ws.serializeAttachment({ ...a, userId: h.userId } satisfies Attachment);
    this.balanceBots();
    this.start();
    if (fresh) this.contest?.joined(h);
    if (!this.heroes.has(h.id)) return;
    this.welcome(h);
    this.social.enter(h);
    this.social.report(h);
    this.market.greet(h);
  }

  private welcome(h: Hero) {
    const now = Date.now();
    const me = h.me(now);
    h.markSent(me);
    this.sendTo(h.ws!, {
      t: 'welcome', zone: this.zone.id, you: h.id, now,
      ents: [...this.heroes.values(), ...this.mobs.values(), ...this.beasts.values()].map((e) => e.spawnView()),
      drops: [...this.drops.values()].map(dropView),
      me, event: this.contest?.view() ?? null, duels: this.rivalry.view(), ball: this.ball.view(), at: this.ball.spot(),
    });
  }

  private drop(h: Hero) {
    if (!this.heroes.delete(h.id)) return;
    this.arts.dismiss(h);
    this.social.left(h);
    if (h.ws) this.bySocket.delete(h.ws);
    this.removed.push(h.id);
    for (const m of this.mobs.values()) if (m.target === h.id) m.target = 0;
    this.contest?.left(h);
    this.rivalry.left(h);
    this.ball.left(h);
  }

  /** Saves a departing player, who may be on the way to another room. A quick reconnect waits for this so it cannot read stale rows. */
  private depart(h: Hero, to?: string) {
    this.market.left(h, !!to, Date.now());
    this.drop(h);
    const work = (async () => {
      await Promise.all([this.flush(h), this.social.away(h)]);
      const db = this.env.DB;
      if (to) {
        const s = ZONES[zoneIn(to)!].spawn;
        await db.prepare('UPDATE characters SET zone = ?, x = ?, z = ?, session_nonce = NULL WHERE id = ? AND session_nonce = ?')
          .bind(to, s.x + rnd(-1.5, 1.5), s.z + rnd(-1.5, 1.5), h.charId, h.nonce).run();
      } else {
        await db.prepare('UPDATE characters SET session_nonce = NULL WHERE id = ? AND session_nonce = ?').bind(h.charId, h.nonce).run();
      }
    })().catch((e) => console.error('Could not save a departing player', e)).finally(() => this.leaving.delete(h.charId));
    this.leaving.set(h.charId, work);
    this.ctx.waitUntil(work);
    this.balanceBots();
    if (!this.players().length) this.empty();
    return work;
  }

  private empty() {
    this.stop();
    this.later = [];
    this.raids.forget();
    this.rivalry.clear();
    this.ball.clear();
    if (this.contest) {
      this.mobs.clear();
      this.drops.clear();
      this.heroes.clear();
      this.contest.reset();
      this.zone = { ...ZONES[this.zone.id] };
      this.events = [];
      this.dropsAdded = [];
      this.dropsGone = [];
    }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const h = this.bySocket.get(ws);
    if (!h || typeof raw !== 'string' || raw.length > 512) return;
    if (--h.tokens < 0) return this.kick(h, 'Too many messages.');
    let m: ClientMsg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.t !== 'hb') h.lastInput = Date.now();
    this.start();
    this.handle(h, m);
  }
  async webSocketClose(ws: WebSocket) {
    this.close(ws, 'bye');
    const h = this.bySocket.get(ws);
    if (h) await this.depart(h);
  }
  async webSocketError(ws: WebSocket) {
    const h = this.bySocket.get(ws);
    if (h) await this.depart(h);
  }

  // ================================================================ calls from the Worker

  async flushCharacter(charId: string) {
    await this.leaving.get(charId);
    const h = this.players().find((p) => p.charId === charId);
    if (h) await this.flush(h);
  }
  async reloadCharacter(charId: string) {
    const h = this.players().find((p) => p.charId === charId);
    if (h) await this.reload(h);
  }
  /** Throws a piece from a hero's bag or body to the ground. The room that shows it is also the one that takes it away, so it is never in both places. */
  async discard(charId: string, item: Pick<ItemRow, 'id' | 'base_id' | 'upgrade' | 'quantity' | 'opts'>): Promise<'ok' | 'away' | 'changed'> {
    const h = this.players().find((p) => p.charId === charId);
    if (!h || h.dead) return 'away';
    const gone = await this.env.DB.prepare(`DELETE FROM inventory_items WHERE id = ? AND character_id = ? AND location IN ('bag', 'equip') AND upgrade = ? AND quantity = ? AND opts = ?`)
      .bind(item.id, charId, item.upgrade, item.quantity, item.opts).run();
    if (!gone.meta.changes) return 'changed';
    // Beside the hero, on whichever of a few spots is clearest of other loot.
    const spots = Array.from({ length: 8 }, (_, i) => {
      const a = (i + Math.random()) * 0.785, r = rnd(0.9, 1.6), p = { x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r };
      resolve(this.zone, p, 0.3);
      let room = 9;
      for (const o of this.drops.values()) room = Math.min(room, Math.hypot(o.x - p.x, o.z - p.z));
      return { ...p, room: room + Math.random() * 0.2 };
    });
    const { x, z } = spots.reduce((a, b) => (b.room > a.room ? b : a)), now = Date.now();
    const d: Drop = {
      id: this.nextId++, k: 'item', b: item.base_id, up: item.upgrade, op: item.opts, q: item.quantity, x, z, o: h.id,
      ownerUntil: now + DROP_OWNER_MS, expires: now + DISCARD_LIFE_MS, claimed: false, by: charId,
    };
    this.drops.set(d.id, d);
    this.dropsAdded.push(d);
    await this.reload(h);
    return 'ok';
  }
  /** From the party hall. Answers with everyone who is here, so that it can put its list right. */
  async partyChanged(p: Party) { return this.social.partyChanged(p); }
  async partySay(id: string, name: string, text: string) { this.social.partySay(id, name, text); }
  /** From the guild hall, in the same way. News goes to every member who is here. */
  async guildChanged(g: Guild, news: string) { return this.social.guildChanged(g, news); }
  async guildSay(id: string, name: string, text: string) { this.social.guildSay(id, name, text); }
  async warAsked(charId: string, guild: string, name: string) { return this.social.warAsked(charId, guild, name); }
  /** From a player who opens a stall, or buys from one. Says what is in the way, if anything is. */
  async openStall(charId: string, name: string, goods: { id: string; p: number }[]) { return this.atMarket(charId, (h) => this.market.open(h, name, goods)); }
  async buyFromStall(charId: string, from: string, k: number, p: number) { return this.atMarket(charId, (h) => this.market.buy(h, from, k, p)); }
  private async atMarket(charId: string, work: (h: Hero) => Promise<string | null>) {
    const h = this.players().find((o) => o.charId === charId);
    if (!h || h.leaving) return 'You cannot do that right now.';
    h.lastInput = Date.now();
    this.start();
    return work(h);
  }
  /** Whether a character who belongs in this event may still come back to it. */
  async admits(room: string, charId: string) { this.open(room); return !!this.contest?.admits(charId); }
  /** Keeps a place in this event for a hero who is about to pay with a ticket. Answers with what stands in the way, if anything does. */
  async seat(room: string, charId: string): Promise<string | null> {
    this.open(room);
    const no = this.contest!.reserve(charId, Date.now());
    if (!no) this.start();
    return no;
  }
  async unseat(charId: string) { this.contest?.release(charId); }

  // ================================================================ persistence

  private async flush(h: Hero) {
    if (h.bot) return;
    const p = h.takePending();
    h.nextFlush = Date.now() + FLUSH_MS;
    try {
      const r = await this.env.DB.prepare(
        `UPDATE characters SET level = ?, exp = ?, hp = ?, mp = ?, x = ?, z = ?, gold = gold + ?,
           hp_potions = MAX(0, hp_potions - ?), mp_potions = MAX(0, mp_potions - ?), stat_points = stat_points + ?, infamy = ?
         WHERE id = ? AND session_nonce = ? AND resets = ?`,
      ).bind(h.level, Math.floor(h.exp), Math.max(1, Math.round(h.hp)), Math.round(h.mp), h.x, h.z, p.gold, p.hpPot, p.mpPot, p.pts, Math.ceil(h.infamy), h.charId, h.nonce, h.resets).run();
      h.saved = h.signature();
      if (r.meta.changes) return;
      // Either another room owns this character now, or the player has just ascended.
      const row = await this.env.DB.prepare('SELECT session_nonce FROM characters WHERE id = ?').bind(h.charId).first<{ session_nonce: string | null }>();
      if (row?.session_nonce !== h.nonce) return this.kick(h, 'This character connected from another window.', false);
      p.pts = 0;
      h.restorePending(p);
      await this.refresh(h);
    } catch (e) {
      h.restorePending(p);
      console.error('Flush failed', e);
    }
  }

  private async reload(h: Hero) {
    await this.flush(h);
    await this.refresh(h);
  }
  private async refresh(h: Hero) {
    const db = this.env.DB;
    const [row, equips] = await db.batch([
      db.prepare(HERO_SQL).bind(h.charId),
      db.prepare(`SELECT * FROM inventory_items WHERE character_id = ? AND location = 'equip'`).bind(h.charId),
    ]);
    const c = asHero((row.results[0] ?? null) as unknown as HeroRow | null);
    if (!c || !this.heroes.has(h.id)) return;
    h.apply(c, equips.results as unknown as ItemRow[], c.vip_until, false);
    if (h.guildId !== c.guild_id) { h.guildId = c.guild_id; this.social.report(h); }
    this.added.push(h);
    if (h.stall) await this.market.check(h);
    if (!h.rose) return;
    this.events.push(['rise', h.id, h.rose]);
    h.hp = h.d.maxHp;
    h.mp = h.d.maxMp;
    h.rose = 0;
  }

  // ================================================================ input

  private handle(h: Hero, m: ClientMsg) {
    if (this.contest?.solo && (m.t === 'ask' || (m.t === 'answer' && m.k !== 'war'))) return h.say('Nobody has a name here.');
    const now = Date.now();
    if (m.t === 'answer' && m.k === 'ball') return this.ball.answer(h, m.yes === true, now);
    if (this.social.handle(h, m)) return;
    if (m.t === 'look') return this.market.look(h, m.id);
    if (m.t === 'shut') return this.market.close(h);
    if (m.t === 'ball') return this.ball.handle(h, m.do, now);
    if (h.dead && m.t !== 'auto') return;
    if (h.stall && m.t !== 'pot' && m.t !== 'hb') { if (m.t !== 'mv' && m.t !== 'stop') h.say('Close your stall first.'); return; }
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    switch (m.t) {
      case 'mv':
        if (!num(m.x) || !num(m.z)) return;
        h.goal = { x: m.x, z: m.z };
        h.target = 0;
        h.lootGoal = 0;
        h.queued = '';
        h.autoPausedUntil = now + 1500;
        if (h.auto) h.anchor = { x: m.x, z: m.z };
        return;
      case 'stop':
        h.goal = null;
        return;
      case 'atk':
        if (!this.foe(h, m.id)) {
          const o = m.on === 1 && num(m.id) ? this.heroes.get(m.id) : undefined;
          if (!o || o === h || o.dead) return;
          const no = this.rivalry.pick(h, o, now);
          if (no) return h.say(no);
          if (!this.foe(h, m.id)) return;
        }
        h.target = m.id;
        h.goal = null;
        h.lootGoal = 0;
        return;
      case 'sk':
        if (typeof m.s === 'string' && h.duel?.phase !== 'ready' && !this.ball.held(h)) this.arts.cast(h, m.s, num(m.id) ? m.id : 0, now, num(m.x) && num(m.z) ? { x: m.x, z: m.z } : undefined);
        return;
      case 'pot':
        if (m.k === 'hp' || m.k === 'mp') this.drink(h, m.k, now);
        return;
      case 'kick':
        if (num(m.x) && num(m.z)) this.ball.kick(h, { x: m.x, z: m.z }, now);
        return;
      case 'loot': return this.lootNear(h, num(m.id) ? m.id : 0, now);
      case 'auto':
        if (m.on && this.zone.safe) return h.say('There is nothing to hunt inside the citadel.');
        if (m.on && (this.contest?.solo || this.zone.pit || h.duel)) return h.say('Nobody fights this one for you.');
        h.auto = m.on === true;
        h.anchor = h.auto ? { x: h.x, z: h.z } : null;
        h.autoPausedUntil = 0;
        if (!h.auto) { h.target = 0; h.goal = null; }
        return;
      case 'portal': return this.portal(h, m.to, now);
      case 'ride': return void this.ride(h, m.to, now);
      case 'enter': return void this.enter(h, m.to, now);
    }
  }

  private portal(h: Hero, to: ZoneId, now: number) {
    const p = this.zone.portals.filter((q) => q.to === to).sort((a, b) => dist(h, a) - dist(h, b))[0];
    if (!p || h.leaving || (!this.contest && dist(h, p) > PORTAL_RADIUS + 1.5)) return;
    if (p.land) return this.climb(h, p, now);
    if (to === 'spire') {
      if (standingOf(h.infamy) > 1) return h.say('The Crimson Spire is closed to outlaws.');
      if (!eventWindow(now, timetable(this.env).spire).open) return h.say('The Crimson Spire is sealed. Wait for it to open.');
    }
    if (this.mayEnter(h, to)) this.travel(h, to);
  }
  private mayEnter(h: Hero, to: ZoneId) {
    const need = entryLevel(to, h.cls);
    if (h.level < need) h.say(`${ZONES[to].name} opens to heroes from level ${need} on.`);
    else if (ZONES[to].wings && !flies(Object.values(h.gear))) h.say(`There is no ground in ${ZONES[to].name}. Come back wearing wings, or on a Cloudrake.`);
    else return true;
    return false;
  }
  /** Takes a stair to another floor of the same land. */
  private climb(h: Hero, p: Portal, now: number) {
    const need = needs(p.level ?? 1, h.cls);
    // The stair back is within reach of where one arrives, so a second press must not count.
    if (h.dead || now < h.stairAt) return;
    if (h.level < need) return h.say(`That floor opens to heroes from level ${need} on.`);
    h.stairAt = now + 1000;
    h.x = p.land!.x + rnd(-0.8, 0.8);
    h.z = p.land!.z + rnd(-0.8, 0.8);
    resolve(this.zone, h, h.radius);
    h.goal = null;
    h.target = h.lootGoal = 0;
    h.queued = '';
    if (h.anchor) h.anchor = { x: h.x, z: h.z };
    this.added.push(h);
    this.balanceBots();
  }
  /** The travel list takes a hero to any land they have the level for, from anywhere, for gold. */
  private async ride(h: Hero, to: ZoneId, now: number) {
    const fee = isZone(to) ? ZONES[to].fee : undefined;
    if (fee === undefined || to === this.zone.id || h.dead || h.leaving) return;
    if (this.contest) return h.say(`Nobody is carried out of ${EVENTS[this.contest.id].name}. Leave it first.`);
    if (standingOf(h.infamy) > 1) return h.say('No carter takes an outlaw. You will have to walk.');
    if (h.duel) return h.say('Finish your duel first.');
    if (now - h.lastHurt < 5000) return h.say('You are still in a fight. Get clear of it first.');
    if (!this.mayEnter(h, to)) return;
    if (h.gold < fee) return h.say(`The way to ${ZONES[to].name} costs ${fee.toLocaleString('en')} gold.`);
    h.leaving = true;
    try {
      // The database has the last word on the gold, because the forge and the shop spend it too.
      await this.flush(h);
      const paid = !fee || (await this.env.DB.prepare('UPDATE characters SET gold = gold - ? WHERE id = ? AND session_nonce = ? AND gold >= ?').bind(fee, h.charId, h.nonce, fee).run()).meta.changes === 1;
      if (!paid) return h.say(`The way to ${ZONES[to].name} costs ${fee.toLocaleString('en')} gold.`);
      h.gold -= fee;
      if (h.ws && this.heroes.has(h.id)) this.travel(h, to);
    } catch (e) {
      console.error('Could not carry a hero to another land', e);
      h.say('The way is closed for a moment. Try again.');
    } finally {
      h.leaving = false;
    }
  }
  /** Takes a hero into an event that asks for a ticket. The seat is kept first and the ticket torn after, so neither is ever lost for nothing. */
  private async enter(h: Hero, to: EventId, now: number) {
    const e = isEvent(to) ? EVENTS[to] : null;
    if (!e?.ticket || h.dead || h.leaving) return;
    if (this.contest) return h.say(`Leave ${EVENTS[this.contest.id].name} first.`);
    if (standingOf(h.infamy) > 1) return h.say(`${e.name} is closed to outlaws.`);
    if (h.duel) return h.say('Finish your duel first.');
    if (now - h.lastHurt < 5000) return h.say('You are still in a fight. Get clear of it first.');
    if (!this.mayEnter(h, to)) return;
    const name = roomFor(to, h.level), room = this.env.ZONE_ROOM.get(this.env.ZONE_ROOM.idFromName(name));
    let seated = false;
    h.leaving = true;
    try {
      const no = await room.seat(name, h.charId);
      if (no) return h.say(no);
      seated = true;
      await this.flush(h);
      const torn = await this.env.DB.prepare(
        `DELETE FROM inventory_items WHERE id = (SELECT i.id FROM inventory_items i JOIN characters c ON c.id = i.character_id
           WHERE c.id = ? AND c.session_nonce = ? AND i.location = 'bag' AND i.base_id = ? LIMIT 1)`,
      ).bind(h.charId, h.nonce, e.ticket).run();
      if (!torn.meta.changes) return h.say(`${e.name} asks for a ${ITEMS[e.ticket].name}. The Rift Crucible makes them.`);
      seated = false;
      if (h.ws && this.heroes.has(h.id)) this.travel(h, to, undefined, name);
      // Whoever lost the line just now finds themselves there when they are back.
      else await this.env.DB.prepare('UPDATE characters SET zone = ? WHERE id = ? AND session_nonce IS NULL').bind(name, h.charId).run();
    } catch (err) {
      console.error('Could not take a hero into an event', err);
      h.say('The way is closed for a moment. Try again.');
    } finally {
      h.leaving = false;
      if (seated) await room.unseat(h.charId).catch(() => {});
    }
  }
  private travel(h: Hero, to: ZoneId, why?: string, room: string = to) {
    const ws = h.ws!;
    if (this.contest || h.dead) { h.hp = Math.max(h.hp, h.d.maxHp * 0.5); h.dead = false; }
    this.ctx.waitUntil(this.depart(h, room).then(() => {
      this.sendTo(ws, { t: 'zone', why });
      this.close(ws, 'travel');
    }));
  }
  private kick(h: Hero, why: string, save = true) {
    const ws = h.ws!;
    this.sendTo(ws, { t: 'kick', why });
    this.close(ws, 'kicked');
    if (save) this.depart(h);
    else {
      this.market.left(h, true, Date.now());
      this.drop(h);
      this.balanceBots();
      if (!this.players().length) this.empty();
    }
  }

  private drink(h: Hero, k: 'hp' | 'mp', now: number) {
    if (this.contest?.solo) return h.say('There are no pockets in a grey tabard.');
    if (now < h.potReady || (k === 'hp' ? h.hpPot : h.mpPot) < 1) return;
    if (k === 'hp') {
      if (h.hp >= h.d.maxHp) return;
      h.hp = Math.min(h.d.maxHp, h.hp + h.d.maxHp * POTION_HEAL);
    } else {
      if (h.mp >= h.d.maxMp) return;
      h.mp = Math.min(h.d.maxMp, h.mp + h.d.maxMp * POTION_HEAL);
    }
    if (!h.bot) {
      if (k === 'hp') { h.hpPot--; h.pend.hpPot++; } else { h.mpPot--; h.pend.mpPot++; }
    }
    h.potReady = now + POTION_COOLDOWN;
    this.events.push(['potion', h.id, k]);
  }

  // ================================================================ combat

  /** Whom a hero can strike here. In the muster that is everyone else who still stands. In a duel, nothing but the other one counts. */
  private foes(h: Hero): Foe[] {
    if (this.contest?.rivals) return [...this.heroes.values()].filter((o) => o !== h && !o.dead);
    const rivals = this.rivalry.rivals(h, Date.now());
    return h.duel ? rivals : rivals.length ? [...this.mobs.values(), ...rivals] : [...this.mobs.values()];
  }
  private foe(h: Hero, id: number): Foe | undefined {
    const m = this.contest?.rivals || h.duel ? undefined : this.mobs.get(id), o = m ? undefined : this.heroes.get(id);
    if (m || !o) return m;
    return (this.contest?.rivals ? o !== h && !o.dead : this.rivalry.odds(h, o, Date.now())) ? o : undefined;
  }

  private nearestMob(at: Vec, range: number, ok: (m: Mob) => boolean = () => true) {
    let best: Mob | null = null, bd = range;
    for (const m of this.mobs.values()) {
      const d = dist(at, m) - m.radius;
      if (d < bd && ok(m) && sees(this.zone, at, m)) { bd = d; best = m; }
    }
    return best;
  }

  private wait(ms: number, run: () => void) { this.later.push({ at: Date.now() + ms, run }); }

  private hit(h: Hero, m: Foe, mult: number) {
    if (!this.foe(h, m.id) || !this.heroes.has(h.id)) return;
    const now = Date.now();
    const exalted = Math.random() < h.d.exalted, crit = !exalted && Math.random() < h.d.crit;
    // The Spite drinks once for a blow, however many it lands on, and always leaves its hero standing.
    if (h.mate?.toll && now >= h.tollAt) { h.tollAt = now + 400; h.hp = Math.max(Math.min(h.hp, 1), h.hp - h.d.maxHp * h.mate.toll); }
    let raw = (exalted ? h.d.atkMax * 1.2 : rnd(h.d.atkMin, h.d.atkMax)) * mult * (1 + h.d.dmgPct / 100);
    if (h.has('rage', now)) raw *= SKILLS.rage.mult;
    if (crit || exalted) raw *= 1.7;
    if (m instanceof Hero) return this.strike(h, m, raw, exalted ? 2 : crit ? 1 : 0, now);
    if (h.bot) raw *= 0.6;
    this.harm(h, m, Math.round(mitigate(raw, m.st.def * (now < m.brokenUntil ? 0.7 : 1))), exalted ? 2 : crit ? 1 : 0);
  }
  /** One hero's blow against another. Heroes hit far harder than monsters do, so most of it is held back, and no single blow ends a fight. */
  private strike(h: Hero, v: Hero, raw: number, how: 0 | 1 | 2, now: number) {
    if (h.dead) return;
    if (!this.contest) this.rivalry.struck(v, h, now);
    if (Math.random() < v.d.dodge) { this.events.push(['dmg', v.id, h.id, 0, 0]); return; }
    let dmg = mitigate(raw, v.d.def * (now < v.brokenUntil ? 0.7 : 1)) * (1 - v.d.absorbPct / 100) * RIVAL.scale(v.level) * (h.bot ? RIVAL.bot : 1);
    const blocked = Math.random() < v.d.block;
    if (blocked) dmg /= 2;
    dmg = Math.min(dmg, v.d.maxHp * RIVAL.most);
    dmg -= this.spared(v, dmg, now);
    if (v.has('shield', now)) {
      const soak = Math.min(v.mp, dmg * SKILLS.shield.mult);
      v.mp -= soak;
      dmg -= soak;
    }
    this.wound(v, h, Math.max(1, Math.round(dmg)), blocked ? 3 : how);
    if (!v.dead) this.contest?.struck(v, h, how > 0);
  }
  /** The part of a blow that a companion takes for its hero. It feels every blow, and leaves for a while when it has had enough. */
  private spared(h: Hero, dmg: number, now: number) {
    const m = h.mate;
    if (!m) return 0;
    h.mateHeart -= (dmg * Math.max(m.share, MATE_BRUNT)) / (h.d.maxHp * m.heart);
    if (h.mateHeart <= 0) {
      h.mateHeart = 0;
      h.mateBack = now + MATE_REST_MS;
      h.gather();
      this.added.push(h);
      h.say(`Your ${m.name} has had enough. It comes back in a minute.`);
    }
    return dmg * m.share;
  }
  /** Lets a companion get its strength back, and calls it when it has rested. */
  private tend(h: Hero, dt: number, calm: boolean, home: boolean, now: number) {
    if (h.mateBack) {
      if (now < h.mateBack) return;
      h.mateBack = 0;
      h.mateHeart = MATE_BACK;
      h.gather();
      if (h.mate) this.added.push(h);
    } else if (h.mateHeart < 1 && (calm || home)) h.mateHeart = Math.min(1, h.mateHeart + dt * (home ? MATE_MEND.home : MATE_MEND.calm));
  }
  private wound(v: Hero, by: Hero, dmg: number, how: 0 | 1 | 2 | 3 | 4) {
    v.hp -= dmg;
    v.lastHurt = Date.now();
    this.events.push(['dmg', v.id, by.id, dmg, how]);
    if (v.hp <= 0) this.die(v, by.id);
  }
  /** Takes health from a monster in a hero's name. `src` is who is seen to do it: the hero, or their beast. */
  private harm(h: Hero, m: Foe, dmg: number, how: 0 | 1 | 2 | 4, src = h.id) {
    if (m instanceof Hero) { if (this.foe(h, m.id)) this.wound(m, h, Math.max(1, Math.round(dmg * RIVAL.scale(m.level))), how); return; }
    if (!this.mobs.has(m.id) || m.aloft) return;
    m.hp -= dmg;
    m.returning = false;
    if (!m.target) m.target = src;
    // Bots never earn credit, so they cannot cost a player experience or loot.
    if (!h.bot) m.damage.set(h.id, (m.damage.get(h.id) ?? 0) + dmg);
    this.events.push(['dmg', m.id, src, dmg, how]);
    if (m.hp <= 0) this.kill(m, h, Date.now());
  }

  private kill(m: Mob, killer: Hero, now: number) {
    this.mobs.delete(m.id);
    this.events.push(['die', m.id, killer.id]);
    if (!killer.dead) {
      killer.hp = Math.min(killer.d.maxHp, killer.hp + (killer.d.maxHp * killer.d.killHp) / 100);
      killer.mp = Math.min(killer.d.maxMp, killer.mp + (killer.d.maxMp * killer.d.killMp) / 100);
    }
    if (m.camp >= 0) this.respawns.push({ at: now + rnd(6000, 11_000), camp: m.camp });
    if (killer.infamy && m.level >= Math.min(killer.level, 200) * 0.4) this.rivalry.atonesFor(killer);
    if (m.def.calls) dismiss(this.field, m);
    if (this.raids.owns(m)) this.raids.fell(m, killer.name);
    this.contest?.killed(m);
    if (this.zone.lord?.mob === m.def.id) {
      this.bossAt = now + 180_000;
      this.events.push(['notice', this.zone.lord.falls]);
    }
    const total = [...m.damage.values()].reduce((a, b) => a + b, 0);
    // Damage counts for each solo hero, or for a party as a whole.
    const sides = new Map<string, { dmg: number; fought: Hero[]; top: number }>();
    for (const [id, dmg] of m.damage) {
      const h = this.heroes.get(id);
      if (!h) continue;
      const key = h.party?.id ?? h.charId, s = sides.get(key);
      if (!s) { sides.set(key, { dmg, fought: [h], top: dmg }); continue; }
      s.dmg += dmg;
      // Whoever did the most stands first.
      if (dmg > s.top) { s.top = dmg; s.fought.unshift(h); } else s.fought.push(h);
    }
    let best: Hero | null = null, top = 0;
    for (const s of sides.values()) {
      if (s.dmg > top) { top = s.dmg; best = s.fought[0]; }
      // Members close by share what the party earned in proportion to their levels, so a strong friend cannot raise a weak one in minutes.
      const all = [...new Set([...s.fought, ...this.social.near(s.fought[0], m)])], levels = all.reduce((a, h) => a + h.level, 0);
      const pool = m.st.exp * (s.dmg / total) * (1 + PARTY_BONUS * (all.length - 1));
      for (const h of all) {
        const bonus = (now < h.vipUntil ? VIP_EXP : 1) * (this.contest?.exp ?? 1);
        this.gainExp(h, Math.max(1, Math.round(pool * (h.level / levels) * expFactor(h.level, m.level) * bonus)));
      }
    }
    if (!best) return;
    this.loot(m, best, now);
    // Everyone who had a hand in it may find the proof they are looking for.
    for (const h of new Set([...this.heroes.values()].filter((h) => m.damage.has(h.id)).concat(this.social.near(best, m)))) this.proof(m, h, now);
  }

  /** What an event pays: a share of the hero's level, and goods. */
  private reward(h: Hero, share: number, goods: readonly (readonly [id: string, n: number])[]) {
    if (h.bot) return;
    this.gainExp(h, Math.round(expToNext(Math.min(h.level, MAX_LEVEL - 1)) * share * (Date.now() < h.vipUntil ? VIP_EXP : 1)));
    if (goods.length) this.ctx.waitUntil((async () => {
      for (const [id, n] of goods) if (!(await this.grant(h, id, 0, n))) h.say(`Your bag is full. ${ITEMS[id].name} was lost.`);
    })().catch((e) => console.error('An event reward failed', e)));
  }
  private gainExp(h: Hero, xp: number) {
    if (h.level >= MAX_LEVEL) return;
    h.exp += xp;
    h.out.xp = (h.out.xp ?? 0) + xp;
    let up = false;
    while (h.level < MAX_LEVEL && h.exp >= expToNext(h.level)) {
      h.exp -= expToNext(h.level);
      h.level++;
      const pts = pointsPerLevel(h.cls, h.trial);
      h.pts += pts;
      h.pend.pts += pts;
      up = true;
    }
    if (!up) return;
    if (h.level >= MAX_LEVEL) h.exp = 0;
    h.recalc();
    h.hp = h.d.maxHp;
    h.mp = h.d.maxMp;
    this.events.push(['level', h.id, h.level]);
    this.ctx.waitUntil(this.flush(h));
    if (h.party) this.social.enter(h);
    if (h.guild) this.social.report(h);
  }

  /** The nearest hero in reach who has already drawn blood from this one. */
  private nextFoe(m: Mob) {
    let best = 0, bd = 16;
    for (const id of m.damage.keys()) {
      const h = this.heroes.get(id);
      if (!h || h.dead || h.duel || dist(h, this.zone.spawn) < this.zone.safeRadius || !sees(this.zone, m, h)) continue;
      const d = dist(m, h);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  private hurt(h: Hero, m: Mob, mult = 1) {
    if (h.dead) return;
    const now = Date.now();
    h.lastHurt = now;
    if (Math.random() < h.d.dodge) { this.events.push(['dmg', h.id, m.id, 0, 0]); return; }
    let dmg = mitigate(rnd(m.st.atkMin, m.st.atkMax) * mult, h.d.def) * (1 - h.d.absorbPct / 100);
    const blocked = Math.random() < h.d.block;
    if (blocked) dmg /= 2;
    const thorns = Math.round(dmg * h.d.thorns);
    dmg -= this.spared(h, dmg, now);
    if (h.has('shield', now)) {
      const soak = Math.min(h.mp, dmg * SKILLS.shield.mult);
      h.mp -= soak;
      dmg -= soak;
    }
    dmg = Math.max(1, Math.round(dmg));
    h.hp -= dmg;
    this.events.push(['dmg', h.id, m.id, dmg, blocked ? 3 : 0]);
    // Thorns hurt the attacker, but never strike the last blow.
    if (thorns > 0 && !h.bot && m.hp > 1) {
      const back = Math.min(thorns, Math.ceil(m.hp) - 1);
      m.hp -= back;
      m.damage.set(h.id, (m.damage.get(h.id) ?? 0) + back);
      if (back > 0) this.events.push(['dmg', m.id, h.id, back, 0]);
    }
    if (h.hp <= 0) this.die(h, m.id);
  }
  /** Ends a hero, by a blow or by a step into nothing. */
  private die(h: Hero, by: number, over?: Vec) {
    if (h.dead) return;
    const now = Date.now();
    h.hp = 0;
    h.dead = true;
    h.moving = false;
    h.goal = null;
    h.target = 0;
    h.lootGoal = 0;
    h.poison = null;
    h.respawnAt = now + RESPAWN_MS;
    this.events.push(over ? ['fall', h.id, Math.round(over.x * 100) / 100, Math.round(over.z * 100) / 100] : ['die', h.id, by]);
    if (this.contest) this.contest.fell(h, by); else this.rivalry.fell(h, this.heroes.get(by), now);
    if (h.duel) return;
    h.deaths = [...h.deaths.filter((t) => now - t < 120_000), now];
    if (h.auto && !h.bot && h.deaths.length >= 3) {
      h.auto = false;
      h.say('Auto-Hunt stopped: you fell three times in two minutes. Try an easier camp.');
    }
  }

  // ================================================================ loot

  /** What a marked hero loses to the one who brought them down. The database has the last word on the gold, because the shop spends it too. */
  private async forfeit(v: Hero, by: Hero) {
    const { gold, piece } = FORFEIT[standingOf(v.infamy)], at = { x: v.x, z: v.z }, db = this.env.DB;
    await this.flush(v);
    const g = Math.floor(v.gold * gold);
    if (g > 0 && (await db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ? AND session_nonce = ? AND gold >= ?').bind(g, v.charId, v.nonce, g).run()).meta.changes) {
      v.gold -= g;
      this.lay(at, 'gold', g, undefined, 0, '', by, Date.now());
      v.say(`You lost ${g.toLocaleString('en')} gold.`);
    }
    if (secureRandom() >= piece) return;
    const bag = (await db.prepare(`SELECT * FROM inventory_items WHERE character_id = ? AND location = 'bag'`).bind(v.charId).all<ItemRow>()).results.filter((i) => ITEMS[i.base_id].kind === 'gear');
    if (!bag.length) return;
    const i = bag[Math.floor(secureRandom() * bag.length)];
    const gone = await db.prepare(`DELETE FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag' AND upgrade = ? AND opts = ?`).bind(i.id, v.charId, i.upgrade, i.opts).run();
    if (!gone.meta.changes) return;
    this.lay(at, 'item', 1, i.base_id, i.upgrade, i.opts, by, Date.now());
    v.say(`You lost your ${ITEMS[i.base_id].name}.`);
    if (this.heroes.has(v.id)) await this.reload(v);
  }

  private lay(m: Vec, k: Drop['k'], q: number, b: string | undefined, up: number, op: string, to: Hero, now: number) {
    const a = Math.random() * Math.PI * 2, r = rnd(0.4, m instanceof Mob && m.def.boss ? 3 : 1.3);
    const d: Drop = {
      id: this.nextId++, k, b, up, op, q, x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, o: to.id,
      ownerUntil: now + DROP_OWNER_MS, expires: now + DROP_LIFE_MS, claimed: false,
    };
    resolve(this.zone, d, 0.3);
    this.drops.set(d.id, d);
    this.dropsAdded.push(d);
  }
  /** What Sister Averil asks for lies only in front of heroes who are ready for that trial. */
  private proof(m: Mob, h: Hero, now: number) {
    const t = h.bot ? null : trialOf(h.cls, h.trial);
    if (!t || h.level < t.level) return;
    for (const id of proofs(h.cls, h.trial)) {
      const b = BEARERS[id];
      if ((b.mob ? b.mob === m.def.id : m.level >= b.level!) && secureRandom() < b.chance) this.lay(m, 'item', 1, id, 0, '', h, now);
    }
  }
  /** The spoils of a kill. In a party, pieces go to the members close by in turn. */
  private loot(m: Mob, owner: Hero, now: number) {
    const spawn = (k: Drop['k'], q: number, b?: string, up = 0, op = '', to = k === 'item' ? this.social.turn(owner, m) : owner) => this.lay(m, k, q, b, up, op, to, now);
    const lv = m.level;
    const boss = !!m.def.boss;
    // Those a lord called carry nothing: they came for the fight.
    if (m.helper) return;
    // Raiders carry off caskets. One lies here and there in the wilds too, where a raid has passed.
    const lead = m.def.gilt === 'lead', caskets = m.def.id === WYRM ? 3 : lead ? 2 : secureRandom() < (m.def.gilt ? 0.35 : boss ? 0.25 : 0.002) ? 1 : 0;
    for (let i = 0; i < caskets; i++) spawn('item', 1, casketOf(lv));
    if (lead) spawn('item', 1, lv >= 20 && secureRandom() < 0.5 ? 'jewel_umbral' : 'jewel_ember');
    const jewelRate = (1 + lv / 150) * (now < owner.vipUntil ? VIP_JEWEL : 1) * (this.contest?.jewels ?? 1);
    if (boss || m.def.gilt || secureRandom() < 0.65) spawn('gold', Math.round(m.st.gold * rnd(0.7, 1.3) * (1 + owner.d.goldPct / 100)));
    if (boss) {
      for (const [id, n] of [['jewel_ember', 3], ['jewel_umbral', 2], ['jewel_rift', 1], ['jewel_vital', 1]] as const) for (let i = 0; i < n; i++) spawn('item', 1, id);
    } else {
      if (secureRandom() < 0.03 * jewelRate) spawn('item', 1, 'jewel_ember');
      if (lv >= 10 && secureRandom() < 0.014 * jewelRate) spawn('item', 1, 'jewel_umbral');
      if (lv >= 20 && secureRandom() < 0.007 * jewelRate) spawn('item', 1, 'jewel_rift');
      if (lv >= 15 && secureRandom() < 0.006 * jewelRate) spawn('item', 1, 'jewel_vital');
    }
    if (secureRandom() < (boss ? 0.5 : lv >= 60 ? 0.004 * jewelRate : 0)) spawn('item', 1, 'jewel_verdant');
    // Only what flies on feathers sheds one, unless it is in the hoard of something greater.
    if (secureRandom() < (m.def.id === WYRM ? 0.25 : boss && lv >= 130 ? 0.15 : m.def.model === 'harpy' || m.def.model === 'roc' ? 0.008 : 0)) spawn('item', 1, 'feather_storm');
    // One half of a ticket. Its other half is just as rare.
    if (lv >= 10 && secureRandom() < (boss ? 0.6 : 0.016)) spawn('item', 1, TICKET_PARTS[Math.floor(secureRandom() * TICKET_PARTS.length)]);
    if (boss || secureRandom() < 0.075) {
      const to = this.social.turn(owner, m), p = rollGear(lv, to.cls, boss ? 0.2 : this.contest?.exalted ?? 0.02, boss);
      spawn('item', 1, p.base, p.up, p.opts, to);
    }
    const mate = rollMate(lv, boss);
    if (mate) spawn('item', 1, mate);
    if (secureRandom() < (boss ? 0.6 : 0.012)) {
      const to = this.social.turn(owner, m), id = rollLesson(lv, to.cls);
      if (id) spawn('item', 1, id, 0, '', to);
    }
  }

  private canTake(h: Hero, d: Drop, now: number) { return !d.claimed && (d.o === h.id || now > d.ownerUntil) && sameFloor(this.zone, h, d); }
  /** What a hero picks up unasked. Not what they threw away themselves. */
  private wants(h: Hero, d: Drop, now: number) { return this.canTake(h, d, now) && (!d.by || d.by !== h.charId); }

  private lootNear(h: Hero, id: number, now: number) {
    const mine = [...this.drops.values()].filter((d) => this.canTake(h, d, now));
    const one = id ? mine.find((d) => d.id === id) : null;
    if (one && dist(h, one) > LOOT_RADIUS) {
      h.lootGoal = one.id;
      h.target = 0;
      return;
    }
    if (one) return this.take(h, one);
    // What fits comes first. A piece that found no room is only tried again when nothing else is about.
    const around = mine.filter((d) => dist(h, d) < 12 && this.wants(h, d, now)), roomy = around.filter((d) => this.hasRoom(h, d, now)), want = roomy.length ? roomy : around;
    const near = want.filter((d) => dist(h, d) <= LOOT_RADIUS);
    if (near.length) return near.forEach((d) => this.take(h, d));
    const next = want.sort((a, b) => dist(h, a) - dist(h, b))[0];
    if (next) { h.lootGoal = next.id; h.target = 0; h.goal = null; }
  }

  private take(h: Hero, d: Drop) {
    const event = this.contest?.takes(h, d) ?? null;
    if (event !== null) { if (event) this.removeDrop(d, h.id); return; }
    if (d.k === 'gold') {
      this.removeDrop(d, h.id);
      // Shared evenly with party members close by. The odd coin goes to the one who bent down.
      const all = this.social.near(h, h), each = Math.floor(d.q / all.length);
      for (const p of all) {
        const g = each + (p === h ? d.q - each * all.length : 0);
        if (!g) continue;
        p.gold += g;
        p.pend.gold += g;
        p.out.g = (p.out.g ?? 0) + g;
      }
      return;
    }
    d.claimed = true;
    this.ctx.waitUntil(this.grant(h, d.b!, d.up ?? 0, d.q, d.op ?? '').then((ok) => {
      if (ok) return this.removeDrop(d, h.id);
      d.claimed = false;
      const now = Date.now(), n = squares(d);
      // A sword that finds no room must not keep the hero from a jewel that would.
      if (now >= h.bagFullUntil) h.noStackOf.clear();
      if (isJewel(d.b!)) h.noStackOf.add(d.b!);
      h.noRoomFor = now < h.bagFullUntil ? Math.min(h.noRoomFor, n) : n;
      h.bagFullUntil = now + 20_000;
      h.say(`There is no room in your bag for ${ITEMS[d.b!].name}.`);
    }).catch((e) => {
      d.claimed = false;
      console.error('Pickup failed', e);
    }));
  }
  private hasRoom(h: Hero, d: Drop, now: number) {
    return d.k === 'gold' || now > h.bagFullUntil || (isJewel(d.b!) ? !h.noStackOf.has(d.b!) : squares(d) < h.noRoomFor);
  }
  private removeDrop(d: Drop, by: number) {
    if (this.drops.delete(d.id)) this.dropsGone.push([d.id, by]);
  }

  /** Writes an item into the player's bag in D1. Returns false when there is no room. */
  private async grant(h: Hero, base: string, up: number, qty: number, opts = ''): Promise<boolean> {
    const db = this.env.DB;
    for (let attempt = 0; attempt < 6; attempt++) {
      if (ITEMS[base].kind === 'jewel') {
        const r = await db.prepare(
          `UPDATE inventory_items SET quantity = quantity + ? WHERE id = (SELECT id FROM inventory_items WHERE character_id = ? AND location = 'bag' AND base_id = ? LIMIT 1)`,
        ).bind(qty, h.charId, base).run();
        if (r.meta.changes) return this.granted(h, base, up, qty, opts);
      }
      const ins = await bagInsert(db, h.charId, h.bagRows, base, up, qty, opts);
      if (!ins) return false;
      try {
        await db.batch(ins);
        return this.granted(h, base, up, qty, opts);
      } catch (e) {
        if (!isUniqueFailure(e) && !isAssertFailure(e)) throw e; // Another pickup took the room first. Look again.
      }
    }
    return false;
  }
  private granted(h: Hero, b: string, up: number, q: number, op: string) {
    (h.out.got ??= []).push({ b, up, q, op });
    return true;
  }

  // ================================================================ tick

  private tick() {
    const now = Date.now();
    const dt = Math.min(0.3, (now - this.lastTick) / 1000);
    this.lastTick = now;

    if (this.later.length) {
      const due = this.later.filter((l) => l.at <= now);
      this.later = this.later.filter((l) => l.at > now);
      for (const l of due) l.run();
    }
    for (const h of [...this.heroes.values()]) this.tickHero(h, dt, now);
    for (const b of [...this.beasts.values()]) this.arts.tickBeast(b, dt, now);
    this.raids.tick(dt, now);
    for (const m of [...this.mobs.values()]) if (!m.aloft) this.tickMob(m, dt, now);
    for (const d of this.drops.values()) if (now > d.expires && !d.claimed) this.removeDrop(d, 0);
    this.social.tick();
    if (!this.contest) this.rivalry.tick(now);
    this.ball.tick(dt, now);

    const ready = this.respawns.filter((r) => r.at <= now);
    if (ready.length) {
      this.respawns = this.respawns.filter((r) => r.at > now);
      ready.forEach((r) => this.spawnCampMob(r.camp));
    }
    const lord = this.zone.lord;
    if (lord && now > this.bossAt) {
      this.bossAt = Infinity;
      const at = lord.at[Math.floor(Math.random() * lord.at.length)];
      this.spawnMob(lord.mob, MOBS[lord.mob].level, at[0], at[1], -1);
      this.events.push(['notice', lord.wakes]);
    }
    if (this.contest) {
      if (this.contest.idle(now)) return this.empty();
      this.contest.tick(now);
    }
    if (now > this.slowAt) {
      this.slowAt = now + 1000;
      this.balanceBots();
      this.market.tick();
      const players = this.players();
      if (!this.contest && !this.zone.safe) for (const p of players) if (!p.dead) this.rivalry.penance(p, 1);
      if (this.zone.wings) for (const p of players) if (!flies(Object.values(p.gear)) && !p.leaving) this.travel(p, this.zone.portals[0].to, `Nothing holds you up in ${this.zone.name} without wings.`);
      if (this.zone.safe && players.length && players.every((p) => now - p.lastInput > TOWN_SLEEP_MS)) {
        players.forEach((p) => this.ctx.waitUntil(this.flush(p)));
        this.social.sleep();
        this.broadcast(now);
        this.stop();
        return;
      }
    }
    this.broadcast(now);
  }

  private players() { return [...this.heroes.values()].filter((h) => !h.bot); }

  private tickHero(h: Hero, dt: number, now: number) {
    h.tokens = Math.min(60, h.tokens + dt * 30);
    h.fade(now);
    if (h.dead) {
      if (now < h.respawnAt) return;
      if (this.contest && !this.contest.rises(h)) { if (h.bot) this.drop(h); else if (!h.leaving) this.travel(h, 'haven', this.contest.parting(h)); return; }
      h.dead = false;
      h.hp = h.d.maxHp;
      h.mp = h.d.maxMp;
      this.rivalry.spare(h, now);
      const at = this.ball.rise(h, now) ?? { x: this.zone.spawn.x + rnd(-1.5, 1.5), z: this.zone.spawn.z + rnd(-1.5, 1.5) };
      h.x = at.x;
      h.z = at.z;
      this.added.push(h);
      return;
    }
    if (h.poison) { this.arts.tickPoison(h, now); if (h.dead) return; }
    if (now < h.stunUntil || h.duel?.phase === 'ready' || this.ball.held(h)) { h.moving = false; return; }
    const calm = now - h.lastHurt > 4000, home = this.zone.safe || (this.zone.pit && calm && !inPit(this.zone, h)) || (isTown(this.zone.id) && calm && dist(h, this.zone.spawn) < this.zone.safeRadius);
    h.hp = Math.min(h.d.maxHp, h.hp + h.d.maxHp * dt * ((home ? 0.12 : calm ? 0.02 : 0.004) + h.d.recover / 500) + (h.has('heal', now) ? h.buffs.get('heal')!.k * dt : 0));
    h.mp = Math.min(h.d.maxMp, h.mp + h.d.maxMp * dt * (home ? 0.12 : 0.025));
    this.tend(h, dt, calm, home, now);

    if (h.bot && this.contest) this.contest.drive(h, now);
    else if (h.bot && this.ball.closed && this.ball.plays(h)) this.ball.drive(h, now);
    else if (h.bot && (h.duel || this.zone.pit)) this.rivalry.drive(h, now);
    else if (h.bot && this.zone.safe) this.patrol(h, now);
    else if ((h.auto || h.bot) && now > h.autoPausedUntil && !h.deal) { if (!this.defend(h, now)) this.hunt(h, now); }

    if (h.lootGoal) {
      const d = this.drops.get(h.lootGoal);
      if (!d || !this.canTake(h, d, now)) h.lootGoal = 0;
      else if (dist(h, d) < 1.2) { this.take(h, d); h.lootGoal = 0; h.goal = null; } else h.goal = { x: d.x, z: d.z };
    }

    const c = CLASSES[h.cls];
    if (h.target) {
      const m = this.foe(h, h.target);
      if (!m) { h.target = 0; h.queued = ''; } else {
        const d = dist(h, m) - m.radius;
        const clear = d < 14 && !m.aloft && sees(this.zone, h, m);
        if (h.queued && clear && d <= SKILLS[h.queued].range) this.arts.cast(h, h.queued, m.id, now);
        // Nobody can reach a wyrm on the wing. A hero waits for it to come down.
        if (m.aloft) h.goal = null;
        else if (d > c.range || !clear) h.goal = { x: m.x, z: m.z };
        else {
          h.goal = null;
          if (now >= h.nextAttack) {
            h.nextAttack = now + (c.attackMs / (1 + h.d.spd / 100)) * (now < h.slowUntil ? 1.4 : 1);
            this.events.push(['atk', h.id, m.id]);
            this.wait(isMelee(h.cls) ? 220 : 280, () => this.hit(h, m, 1));
          }
        }
      }
    }
    h.moving = false;
    if (h.goal) {
      const ox = h.x, oz = h.z;
      if (step(this.zone, h, h.goal.x, h.goal.z, c.speed * (h.mate?.pace ?? 1) * (now < h.slowUntil ? 0.6 : 1) * dt)) h.goal = null;
      h.moving = Math.abs(h.x - ox) + Math.abs(h.z - oz) > 0.01;
    }

    if (h.look.pet && now > h.petAt) {
      h.petAt = now + 400;
      for (const d of this.drops.values()) {
        if (d.k === 'item' && ITEMS[d.b!].kind !== 'jewel') continue;
        if (dist(h, d) < PET_LOOT_RADIUS && this.wants(h, d, now) && this.hasRoom(h, d, now)) this.take(h, d);
      }
    }
    if (!h.bot && now > h.nextFlush) {
      h.nextFlush = now + FLUSH_MS;
      if (h.signature() !== h.saved) this.ctx.waitUntil(this.flush(h));
    }
  }

  /** Whoever hunts by themselves turns on a hero who strikes at them. */
  private defend(h: Hero, now: number) {
    const foe = this.rivalry.pressing(h, now);
    if (!foe) return false;
    if (h.hp < h.d.maxHp * 0.5) this.drink(h, 'hp', now);
    h.target = foe.id;
    h.goal = null;
    h.lootGoal = 0;
    this.arts.choose(h, foe, dist(h, foe) - foe.radius, now);
    return true;
  }
  /** Auto-Hunt. The same routine drives players who enable it and the bots in hunting zones. */
  private hunt(h: Hero, now: number) {
    if (h.hp < h.d.maxHp * 0.5) this.drink(h, 'hp', now);
    else if (h.mp < h.d.maxMp * 0.3) this.drink(h, 'mp', now);
    if (h.bot) this.roam(h, now);
    const anchor = (h.anchor ??= { x: h.x, z: h.z });
    if (h.lootGoal) return;

    if (!h.bot) {
      let best: Drop | null = null, bd = 9;
      for (const d of this.drops.values()) {
        const dd = dist(h, d);
        if (dd < bd && this.wants(h, d, now) && this.hasRoom(h, d, now)) { bd = dd; best = d; }
      }
      if (best) { h.lootGoal = best.id; h.target = 0; return; }
    }

    // Adventurers leave a player's prey alone, unless it has turned on them.
    const taken = (q: Mob) => h.bot && !q.def.boss && q.target !== h.id && (q.damage.size > 0 || this.players().some((p) => p.target === q.id));
    let m = this.mobs.get(h.target) ?? null;
    if (m && (m.aloft || taken(m))) { h.target = 0; m = null; }
    if (!m) {
      const strongEnough = (q: Mob) => !q.aloft && !taken(q) && q.level <= h.level + 12 && (!q.def.boss || h.level >= q.level - 10 || !!this.contest);
      const leash = this.contest ? 999 : HUNT_LEASH;
      m = this.nearestMob(h, HUNT_RADIUS, (q) => strongEnough(q) && dist(q, anchor) < leash) ??
        this.nearestMob(anchor, leash, strongEnough);
      if (!m) {
        if (dist(h, anchor) > 3) h.goal = { ...anchor };
        return;
      }
      h.target = m.id;
      h.goal = null;
    }
    const d = dist(h, m) - m.radius;
    this.arts.choose(h, m, d, now);
  }

  // ================================================================ bots

  /** Adds an adventurer of this level. */
  private recruit(level: number, at: Vec) {
    const b = makeBot(this.nextId++, new Set([...this.heroes.values()].map((h) => h.name)), level);
    b.x = at.x;
    b.z = at.z;
    resolve(this.zone, b, b.radius);
    this.heroes.set(b.id, b);
    this.added.push(b);
    return b;
  }
  private balanceBots() {
    if (this.contest) return;
    const real = this.players();
    // Where floors hang apart, company keeps to the floors that players are on.
    if (this.zone.floors) for (const b of [...this.heroes.values()]) if (b.bot && !real.some((p) => sameFloor(this.zone, p, b))) this.drop(b);
    const bots = [...this.heroes.values()].filter((h) => h.bot);
    // The pit needs a crowd, or there is nothing to walk into.
    const full = this.zone.pit ? 8 : BOT_FILL_BELOW, want = real.length === 0 || real.length >= full ? 0 : this.zone.pit ? full - real.length : real.length >= 3 ? 3 : 4;
    if (bots.length > want) for (const b of bots.filter((b) => (!b.duel && !this.ball.plays(b)) || !real.length).slice(want - bots.length)) this.drop(b);
    for (let i = bots.length; i < want; i++) {
      // Strong enough for the land they are in, and half of them about as strong as the heroes they meet.
      const host = real[Math.floor(Math.random() * real.length)], near = host.level, least = Math.max(3, this.zone.level), most = this.zone.safe || this.zone.pit ? 380 : Math.max(...this.zone.camps.map((c) => MOBS[c.mob].level)) + 15;
      const level = this.zone.pit ? Math.max(RIVAL_LEVEL, Math.round(near * rnd(0.88, 1.1))) : i % 2 === 0 ? Math.max(least, Math.min(most, near + Math.round(rnd(1, 8)))) : Math.round(rnd(Math.max(8, least), this.zone.safe ? 120 : most));
      const s = this.zone.floors?.[floorOf(this.zone, host)] ?? this.zone.spawn;
      this.recruit(level, { x: s.x + rnd(-7, 7), z: s.z + rnd(-7, 7) });
    }
  }

  /** Town bots stroll between the places players use. */
  private patrol(h: Hero, now: number) {
    if (h.goal || now < h.waitUntil) return;
    if (!h.waitUntil || Math.random() < 0.5) { h.waitUntil = now + rnd(2500, 8000); if (h.waitUntil && Math.random() < 0.7) return; }
    const spots = [...this.zone.npcs.map((n) => ({ x: n.x + 2.2, z: n.z + 2.2 })), { x: 5, z: 5 }, { x: -5, z: 6 }, { x: 5, z: -6 }, { x: 2, z: -24 }, { x: 24, z: 6 }, { x: -24, z: -6.5 }, { x: 8, z: 14 }, { x: -10, z: 0 }];
    const s = spots[Math.floor(Math.random() * spots.length)];
    h.goal = { x: s.x + rnd(-1.5, 1.5), z: s.z + rnd(-1.5, 1.5) };
    h.waitUntil = now + rnd(5000, 12_000);
  }

  /** Hunting bots move between camps they can handle, along the zone's paths. */
  private roam(h: Hero, now: number) {
    if (now < h.relocateAt && h.anchor) return;
    h.relocateAt = now + rnd(60_000, 120_000);
    const here = this.zone.camps.filter((c) => sameFloor(this.zone, h, c)), fit = here.filter((c) => MOBS[c.mob].level <= h.level + 4);
    const pick = fit.slice(-4)[Math.floor(Math.random() * Math.min(4, fit.length))] ?? here[0];
    h.anchor = { x: pick.x, z: pick.z };
  }

  // ================================================================ mobs

  private spawnCampMob(i: number) {
    const c = this.zone.camps[i];
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * c.r;
    this.spawnMob(c.mob, MOBS[c.mob].level, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, i);
  }
  private spawnMob(id: string, level: number, x: number, z: number, camp: number) {
    const m = new Mob(this.nextId++, MOBS[id], level, x, z, camp);
    resolve(this.zone, m, m.radius);
    this.mobs.set(m.id, m);
    this.added.push(m);
    return m;
  }

  private tickMob(m: Mob, dt: number, now: number) {
    m.moving = false;
    if (m.poison) { this.arts.tickPoison(m, now); if (!this.mobs.has(m.id)) return; }
    if (now < m.stunUntil || m.def.still) return;
    const event = !!this.contest;
    const slow = now < m.slowUntil ? 0.5 : 1;

    if (!m.target && !m.returning && now > m.thinkAt) {
      m.thinkAt = now + 300;
      let bd = m.def.aggro;
      for (const h of [...this.heroes.values(), ...this.beasts.values()]) {
        if (h.dead || (h instanceof Hero && h.duel) || dist(h, this.zone.spawn) < this.zone.safeRadius) continue;
        const d = dist(h, m);
        if (d < bd && sees(this.zone, m, h)) { bd = d; m.target = h.id; }
      }
    }
    if (m.target) {
      const h = this.heroes.get(m.target) ?? this.beasts.get(m.target);
      const leash = event ? 999 : m.def.boss ? 55 : 24;
      if (!h || h.dead || (h instanceof Hero && h.duel) || !sameFloor(this.zone, m, h) || dist(m, m.home) > leash || dist(h, this.zone.spawn) < this.zone.safeRadius) {
        // A lord that has cut one hero down turns on the next, and does not send its helpers home while anyone still fights it.
        const next = m.def.boss && dist(m, m.home) <= leash ? this.nextFoe(m) : 0;
        if (next) { m.target = next; return; }
        if (m.called) { m.called = 0; dismiss(this.field, m); }
        m.target = 0;
        m.returning = !event;
        m.goal = null;
      } else {
        const d = dist(m, h);
        if (m.def.boss) command(this.field, m, h, now);
        if (d > m.def.range || (m.def.range > 5 && !sees(this.zone, m, h))) {
          step(this.zone, m, h.x, h.z, m.def.speed * slow * dt, m.radius);
          m.moving = true;
          this.separate(m);
        } else if (now >= m.nextAttack) {
          m.nextAttack = now + m.def.attackMs / slow;
          this.events.push(['atk', m.id, h.id]);
          this.wait(380, () => { if (!this.mobs.has(m.id) || dist(m, h) >= m.def.range + 1.6) return; if (h instanceof Beast) this.arts.hurtBeast(h, m); else if (this.heroes.has(h.id)) this.hurt(h, m); });
        }
        return;
      }
    }
    if (m.returning) {
      m.moving = true;
      m.hp = Math.min(m.st.hp, m.hp + m.st.hp * dt * 0.25);
      if (step(this.zone, m, m.home.x, m.home.z, m.def.speed * 1.4 * dt, m.radius) || dist(m, m.home) < 1) {
        m.returning = false;
        m.damage.clear();
      }
      return;
    }
    if (m.goal) {
      m.moving = true;
      if (step(this.zone, m, m.goal.x, m.goal.z, m.def.speed * m.pace * dt, m.radius)) m.goal = null;
    } else if (now > m.wanderAt) {
      m.wanderAt = now + rnd(4000, 11_000);
      const r = m.def.boss ? 22 : 4;
      m.goal = { x: m.home.x + rnd(-r, r), z: m.home.z + rnd(-r, r) };
      // Bosses really roam: each stroll moves their territory.
      const roam = this.zone.lord?.roam;
      if (roam && this.zone.lord!.mob === m.def.id) m.home = { x: Math.max(roam.x[0], Math.min(roam.x[1], m.goal.x)), z: Math.max(roam.z[0], Math.min(roam.z[1], m.goal.z)) };
    }
  }

  /** Keeps a pack from collapsing into a single point while it chases. */
  private separate(m: Mob) {
    for (const o of this.mobs.values()) {
      if (o === m) continue;
      const min = (m.radius + o.radius) * 1.5;
      const dx = m.x - o.x, dz = m.z - o.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) * 0.35;
        m.x += (dx / d) * push;
        m.z += (dz / d) * push;
      }
    }
  }

  // ================================================================ output

  private broadcast(now: number) {
    const u: Update[] = [];
    for (const e of this.heroes.values()) { const d = e.diff(now); if (d) u.push(d); }
    for (const e of this.mobs.values()) { const d = e.diff(now); if (d) u.push(d); }
    for (const e of this.beasts.values()) { const d = e.diff(now); if (d) u.push(d); }
    if (this.contest?.id === 'spire' && this.contest.phase === 'on' && (this.removed.length || this.added.length || this.events.some((e) => e[0] === 'die'))) this.eventDirty = true;

    const c: Extract<ServerMsg, { t: 's' }>['c'] = {};
    if (u.length) c.u = u;
    if (this.added.length) c.n = [...new Set(this.added)].filter((e) => this.heroes.has(e.id) || this.mobs.has(e.id) || this.beasts.has(e.id)).map((e): Spawn => e.spawnView());
    if (this.removed.length) c.g = this.removed;
    if (this.dropsAdded.length) c.dn = this.dropsAdded.map(dropView);
    if (this.dropsGone.length) c.dg = this.dropsGone;
    if (this.events.length) c.ev = this.events;
    if (this.eventDirty && this.contest) c.sp = this.contest.view();
    if (this.ball.dirty) { c.bv = this.ball.view(); this.ball.dirty = false; }
    const spot = this.ball.moved();
    if (spot) c.b = spot;
    if (this.rivalry.dirty) { c.du = this.rivalry.view(); this.rivalry.dirty = false; }
    this.added = [];
    this.removed = [];
    this.dropsAdded = [];
    this.dropsGone = [];
    this.events = [];
    this.eventDirty = false;

    // The shared part is serialised once per tick, whatever the number of players.
    const quiet = Object.keys(c).length === 0;
    const common = JSON.stringify(c);
    for (const [ws, h] of this.bySocket) {
      if (!this.contest) h.heed(this.rivalry.rivals(h, now));
      const p = h.personal(now);
      if (quiet && !p) continue;
      this.sendRaw(ws, `{"t":"s","c":${common}${p ? `,"p":${JSON.stringify(p)}` : ''}}`);
    }
  }

  private sendTo(ws: WebSocket, m: ServerMsg) { this.sendRaw(ws, JSON.stringify(m)); }
  private sendRaw(ws: WebSocket, s: string) {
    try {
      ws.send(s);
    } catch { /* The close handler cleans up. */ }
  }
  private close(ws: WebSocket, why: string) {
    try {
      ws.close(1000, why);
    } catch { /* Already closed. */ }
  }
}
