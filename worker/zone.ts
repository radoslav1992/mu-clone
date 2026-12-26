import { DurableObject } from 'cloudflare:workers';
import {
  BUFF_MS, CLASSES, ITEMS, MAX_LEVEL, MOBS, POINTS_PER_LEVEL, POTION_COOLDOWN, POTION_HEAL, SKILLS, SPIRE_MOB, VIP_EXP, VIP_JEWEL,
  type ItemRow, type SkillDef,
} from '../shared/data';
import { sizeOf } from '../shared/bag';
import { expFactor, expToNext, mitigate } from '../shared/formulas';
import type { ClientMsg, GameEvent, ServerMsg, Spawn, SpireView, Update } from '../shared/protocol';
import {
  LOOT_RADIUS, PET_LOOT_RADIUS, PORTAL_RADIUS, SPIRE_WAVES, ZONES, isZone, resolve, spireWindow, step, type Vec, type Zone, type ZoneId,
} from '../shared/world';
import { PARTY_BONUS } from '../shared/social';
import { bagInsert, type CharacterRow } from './characters';
import { Hero, Mob, dropView, makeBot, type Drop } from './entities';
import { spireTiming, type Env } from './env';
import { isAssertFailure, isUniqueFailure, secureRandom } from './http';
import type { Party } from './party';
import { Social } from './social';
import { rollGear } from './spoils';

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

interface Attachment { zone: ZoneId; charId: string; userId: string }
interface SpireRun { phase: SpireView['phase']; wave: number; until: number; level: number; queue: { mob: string; level: number }[]; nextSpawn: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
/** Bag squares a drop needs. */
const squares = (d: Drop) => sizeOf(d.b!)[0] * sizeOf(d.b!)[1];

export class ZoneRoom extends DurableObject<Env> {
  private zone!: Zone;
  private heroes = new Map<number, Hero>();
  private mobs = new Map<number, Mob>();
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
  private spire: SpireRun = { phase: 'closed', wave: 0, until: 0, level: 1, queue: [], nextSpawn: 0 };
  private social = new Social({
    env: this.env, heroes: this.heroes,
    zoneId: () => this.zone.id,
    tell: (e) => { this.events.push(e); },
    wait: (work) => this.ctx.waitUntil(work),
    flush: (h) => this.flush(h),
    refresh: (h) => this.refresh(h),
    rouse: () => { if (this.players().length) this.start(); },
  });

  // Changes collected during a tick and sent as one frame.
  private added: (Hero | Mob)[] = [];
  private removed: number[] = [];
  private dropsAdded: Drop[] = [];
  private dropsGone: [number, number][] = [];
  private events: GameEvent[] = [];
  private spireDirty = false;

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
      this.open(a.zone);
      try {
        await this.join(ws, a);
      } catch (e) {
        console.error('Could not restore a session', e);
        ws.close(1011, 'restore failed');
      }
    }
  }

  private open(id: ZoneId) {
    if (this.zone) return;
    this.zone = ZONES[id];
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
        console.error('Tick failed', this.zone.id, e);
      }
    }, TICK_MS);
  }
  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const zone = url.searchParams.get('zone');
    const charId = url.searchParams.get('char');
    if (!isZone(zone) || !charId) return new Response('Bad request', { status: 400 });
    this.open(zone);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    const a: Attachment = { zone, charId, userId: '' };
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
        db.prepare('SELECT c.*, u.vip_until FROM characters c JOIN users u ON u.id = c.user_id WHERE c.id = ?').bind(a.charId),
        db.prepare(`SELECT * FROM inventory_items WHERE character_id = ? AND location = 'equip'`).bind(a.charId),
      ]);
      const c = row.results[0] as unknown as CharacterRow & { vip_until: number };
      if (!c) throw new Error('character vanished');
      h = new Hero(this.nextId++);
      h.charId = c.id;
      h.userId = c.user_id;
      h.nonce = nonce;
      h.apply(c, equips.results as unknown as ItemRow[], c.vip_until, true);
      const at = c.zone === this.zone.id ? c : this.zone.spawn;
      h.x = at.x + (at === c ? 0 : rnd(-1.5, 1.5));
      h.z = at.z + (at === c ? 0 : rnd(-1.5, 1.5));
      resolve(this.zone, h, h.radius);
      if (c.zone !== this.zone.id) await db.prepare('UPDATE characters SET zone = ? WHERE id = ? AND session_nonce = ?').bind(this.zone.id, c.id, nonce).run();
      h.nextFlush = now + FLUSH_MS;
      h.saved = h.signature();
      this.heroes.set(h.id, h);
      this.added.push(h);
    }
    h.ws = ws;
    h.lastInput = now;
    this.bySocket.set(ws, h);
    ws.serializeAttachment({ ...a, userId: h.userId } satisfies Attachment);
    if (this.zone.id === 'spire' && this.spire.phase === 'closed') this.setSpire({ phase: 'lobby', wave: 0, until: now + 20_000 });
    this.balanceBots();
    this.start();
    this.welcome(h);
    this.social.enter(h);
  }

  private welcome(h: Hero) {
    const now = Date.now();
    const me = h.me(now);
    h.markSent(me);
    this.sendTo(h.ws!, {
      t: 'welcome', zone: this.zone.id, you: h.id, now,
      ents: [...this.heroes.values(), ...this.mobs.values()].map((e) => e.spawnView()),
      drops: [...this.drops.values()].map(dropView),
      me, spire: this.zone.id === 'spire' ? this.spireView() : null,
    });
  }

  private drop(h: Hero) {
    if (!this.heroes.delete(h.id)) return;
    this.social.left(h);
    if (h.ws) this.bySocket.delete(h.ws);
    this.removed.push(h.id);
    for (const m of this.mobs.values()) if (m.target === h.id) m.target = 0;
  }

  /** Saves a departing player. A quick reconnect waits for this so it cannot read stale rows. */
  private depart(h: Hero, to?: ZoneId) {
    this.drop(h);
    const work = (async () => {
      await Promise.all([this.flush(h), this.social.away(h)]);
      const db = this.env.DB;
      if (to) {
        const s = ZONES[to].spawn;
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
    if (this.zone.id === 'spire') {
      this.mobs.clear();
      this.drops.clear();
      this.spire = { phase: 'closed', wave: 0, until: 0, level: 1, queue: [], nextSpawn: 0 };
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
  async spireActive() { return this.spire.phase === 'lobby' || this.spire.phase === 'wave'; }

  // ================================================================ persistence

  private async flush(h: Hero) {
    if (h.bot) return;
    const p = h.takePending();
    h.nextFlush = Date.now() + FLUSH_MS;
    try {
      const r = await this.env.DB.prepare(
        `UPDATE characters SET level = ?, exp = ?, hp = ?, mp = ?, x = ?, z = ?, gold = gold + ?,
           hp_potions = MAX(0, hp_potions - ?), mp_potions = MAX(0, mp_potions - ?), stat_points = stat_points + ?
         WHERE id = ? AND session_nonce = ? AND resets = ?`,
      ).bind(h.level, Math.floor(h.exp), Math.max(1, Math.round(h.hp)), Math.round(h.mp), h.x, h.z, p.gold, p.hpPot, p.mpPot, p.pts, h.charId, h.nonce, h.resets).run();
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
      db.prepare('SELECT c.*, u.vip_until FROM characters c JOIN users u ON u.id = c.user_id WHERE c.id = ?').bind(h.charId),
      db.prepare(`SELECT * FROM inventory_items WHERE character_id = ? AND location = 'equip'`).bind(h.charId),
    ]);
    const c = row.results[0] as unknown as CharacterRow & { vip_until: number };
    if (!c || !this.heroes.has(h.id)) return;
    h.apply(c, equips.results as unknown as ItemRow[], c.vip_until, false);
    this.added.push(h);
  }

  // ================================================================ input

  private handle(h: Hero, m: ClientMsg) {
    if (this.social.handle(h, m)) return;
    const now = Date.now();
    if (h.dead && m.t !== 'auto') return;
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    switch (m.t) {
      case 'mv':
        if (!num(m.x) || !num(m.z)) return;
        h.goal = { x: m.x, z: m.z };
        h.target = 0;
        h.lootGoal = 0;
        h.queued = -1;
        h.autoPausedUntil = now + 1500;
        if (h.auto) h.anchor = { x: m.x, z: m.z };
        return;
      case 'stop':
        h.goal = null;
        return;
      case 'atk':
        if (!this.mobs.has(m.id)) return;
        h.target = m.id;
        h.goal = null;
        h.lootGoal = 0;
        return;
      case 'sk':
        if (m.i === 0 || m.i === 1 || m.i === 2) this.cast(h, m.i, num(m.id) ? m.id : 0, now);
        return;
      case 'pot':
        if (m.k === 'hp' || m.k === 'mp') this.drink(h, m.k, now);
        return;
      case 'loot': return this.lootNear(h, num(m.id) ? m.id : 0, now);
      case 'auto':
        if (m.on && this.zone.safe) return h.say('There is nothing to hunt inside the citadel.');
        h.auto = m.on === true;
        h.anchor = h.auto ? { x: h.x, z: h.z } : null;
        h.autoPausedUntil = 0;
        if (!h.auto) { h.target = 0; h.goal = null; }
        return;
      case 'portal': return this.portal(h, m.to, now);
    }
  }

  private portal(h: Hero, to: ZoneId, now: number) {
    const p = this.zone.portals.find((q) => q.to === to);
    if (!p || (this.zone.id !== 'spire' && dist(h, p) > PORTAL_RADIUS + 1.5)) return;
    if (to === 'spire') {
      const { periodMs, openMs } = spireTiming(this.env);
      if (!spireWindow(now, periodMs, openMs).open) return h.say('The Crimson Spire is sealed. Wait for it to open.');
    }
    this.travel(h, to);
  }
  private travel(h: Hero, to: ZoneId) {
    const ws = h.ws!;
    if (this.zone.id === 'spire' || h.dead) { h.hp = Math.max(h.hp, h.d.maxHp * 0.5); h.dead = false; }
    this.ctx.waitUntil(this.depart(h, to).then(() => {
      this.sendTo(ws, { t: 'zone' });
      this.close(ws, 'travel');
    }));
  }
  private kick(h: Hero, why: string, save = true) {
    const ws = h.ws!;
    this.sendTo(ws, { t: 'kick', why });
    this.close(ws, 'kicked');
    if (save) this.depart(h);
    else {
      this.drop(h);
      this.balanceBots();
      if (!this.players().length) this.empty();
    }
  }

  private drink(h: Hero, k: 'hp' | 'mp', now: number) {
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

  private nearestMob(at: Vec, range: number, ok: (m: Mob) => boolean = () => true) {
    let best: Mob | null = null, bd = range;
    for (const m of this.mobs.values()) {
      const d = dist(at, m) - m.radius;
      if (d < bd && ok(m)) { bd = d; best = m; }
    }
    return best;
  }

  private cast(h: Hero, i: 0 | 1 | 2, targetId: number, now: number) {
    const sk = SKILLS[h.cls][i];
    // A little slack absorbs network jitter. The server clock still sets the pace.
    if (now < h.cd[i] - 50) return;
    if (h.mp < sk.mana) return h.say('Not enough mana.');
    if (this.zone.safe && sk.kind !== 'buff') return h.say('Weapons stay sheathed inside the citadel.');

    let aim: Mob | null = null;
    if (sk.kind === 'target-aoe' || sk.kind === 'single' || sk.kind === 'multi') {
      const wanted = this.mobs.get(targetId) ?? this.mobs.get(h.target);
      if (wanted && dist(h, wanted) - wanted.radius <= sk.range) aim = wanted;
      else aim = this.nearestMob(h, sk.range);
      if (!aim) {
        // Out of reach: walk to the chosen target and cast on arrival.
        if (wanted) { h.target = wanted.id; h.queued = i; h.goal = null; }
        return;
      }
    }
    h.mp -= sk.mana;
    h.cd[i] = now + sk.cooldown;
    h.cdDirty = true;
    h.queued = -1;
    if (aim && !h.goal) h.target = aim.id;
    this.effect(h, sk, aim, now);
  }

  private effect(h: Hero, sk: SkillDef, aim: Mob | null, now: number) {
    const targets: number[] = aim ? [aim.id] : [];
    const within = (at: Vec, r: number) => [...this.mobs.values()].filter((m) => dist(at, m) - m.radius <= r);
    switch (sk.id) {
      case 'spin':
        this.wait(sk.delay, () => within(h, sk.radius).forEach((m) => this.hit(h, m, sk.mult)));
        break;
      case 'slam':
        this.wait(sk.delay, () => within(h, sk.radius).forEach((m) => {
          m.stunUntil = Date.now() + (m.def.boss ? 300 : 1200);
          this.hit(h, m, sk.mult);
        }));
        break;
      case 'rage': h.rageUntil = now + BUFF_MS.rage; break;
      case 'shield': h.shieldUntil = now + BUFF_MS.shield; break;
      case 'heal':
        for (const a of this.heroes.values()) {
          if (a.dead || dist(a, h) > sk.radius) continue;
          a.healUntil = now + BUFF_MS.heal;
          a.healPerSec = (a.d.maxHp * sk.mult) / (BUFF_MS.heal / 1000);
        }
        break;
      case 'vortex': {
        const at = { x: aim!.x, z: aim!.z };
        for (const d of [0, 450, 900]) {
          this.wait(sk.delay + d, () => within(at, sk.radius).forEach((m) => {
            if (!m.def.boss) {
              const k = Math.min(1, dist(m, at));
              if (k > 0.8) { m.x += ((at.x - m.x) / dist(m, at)) * 0.8; m.z += ((at.z - m.z) / dist(m, at)) * 0.8; resolve(this.zone, m, m.radius); }
            }
            this.hit(h, m, sk.mult);
          }));
        }
        this.events.push(['skill', h.id, sk.id, at.x, at.z, targets]);
        return;
      }
      case 'bolt': {
        const chain = within(aim!, sk.radius).filter((m) => m !== aim).sort((a, b) => dist(a, aim!) - dist(b, aim!)).slice(0, 2);
        targets.push(...chain.map((m) => m.id));
        this.wait(sk.delay, () => { this.hit(h, aim!, sk.mult); chain.forEach((m) => this.hit(h, m, sk.mult / 2)); });
        break;
      }
      case 'triple': {
        const others = within(aim!, sk.radius).filter((m) => m !== aim).sort((a, b) => dist(a, h) - dist(b, h)).slice(0, 2);
        targets.push(...others.map((m) => m.id));
        while (targets.length < 3) targets.push(aim!.id);
        this.wait(sk.delay, () => targets.forEach((id) => { const m = this.mobs.get(id); if (m) this.hit(h, m, sk.mult); }));
        break;
      }
      case 'frost':
        this.wait(sk.delay, () => { aim!.slowUntil = Date.now() + 3000; this.hit(h, aim!, sk.mult); });
        break;
    }
    this.events.push(['skill', h.id, sk.id, h.x, h.z, targets]);
  }

  private wait(ms: number, run: () => void) { this.later.push({ at: Date.now() + ms, run }); }

  private hit(h: Hero, m: Mob, mult: number) {
    if (!this.mobs.has(m.id) || !this.heroes.has(h.id)) return;
    const now = Date.now();
    const exalted = Math.random() < h.d.exalted, crit = !exalted && Math.random() < h.d.crit;
    let raw = (exalted ? h.d.atkMax * 1.2 : rnd(h.d.atkMin, h.d.atkMax)) * mult * (1 + h.d.dmgPct / 100);
    if (now < h.rageUntil) raw *= SKILLS.knight[2].mult;
    if (crit || exalted) raw *= 1.7;
    if (h.bot) raw *= 0.6;
    const dmg = Math.round(mitigate(raw, m.st.def));
    m.hp -= dmg;
    m.returning = false;
    if (!m.target) m.target = h.id;
    // Bots never earn credit, so they cannot cost a player experience or loot.
    if (!h.bot) m.damage.set(h.id, (m.damage.get(h.id) ?? 0) + dmg);
    this.events.push(['dmg', m.id, h.id, dmg, exalted ? 2 : crit ? 1 : 0]);
    if (m.hp <= 0) this.kill(m, h, now);
  }

  private kill(m: Mob, killer: Hero, now: number) {
    this.mobs.delete(m.id);
    this.events.push(['die', m.id, killer.id]);
    if (!killer.dead) {
      killer.hp = Math.min(killer.d.maxHp, killer.hp + (killer.d.maxHp * killer.d.killHp) / 100);
      killer.mp = Math.min(killer.d.maxMp, killer.mp + (killer.d.maxMp * killer.d.killMp) / 100);
    }
    if (m.camp >= 0) this.respawns.push({ at: now + rnd(6000, 11_000), camp: m.camp });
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
        const bonus = (now < h.vipUntil ? VIP_EXP : 1) * (this.zone.id === 'spire' ? 1.6 : 1);
        this.gainExp(h, Math.max(1, Math.round(pool * (h.level / levels) * expFactor(h.level, m.level) * bonus)));
      }
    }
    if (best) this.loot(m, best, now);
  }

  private gainExp(h: Hero, xp: number) {
    if (h.level >= MAX_LEVEL) return;
    h.exp += xp;
    h.out.xp = (h.out.xp ?? 0) + xp;
    let up = false;
    while (h.level < MAX_LEVEL && h.exp >= expToNext(h.level)) {
      h.exp -= expToNext(h.level);
      h.level++;
      h.pts += POINTS_PER_LEVEL;
      h.pend.pts += POINTS_PER_LEVEL;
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
  }

  private hurt(h: Hero, m: Mob) {
    if (h.dead) return;
    const now = Date.now();
    h.lastHurt = now;
    if (Math.random() < h.d.dodge) { this.events.push(['dmg', h.id, m.id, 0, 0]); return; }
    let dmg = mitigate(rnd(m.st.atkMin, m.st.atkMax), h.d.def) * (1 - h.d.absorbPct / 100);
    const blocked = Math.random() < h.d.block;
    if (blocked) dmg /= 2;
    const thorns = Math.round(dmg * h.d.thorns);
    if (now < h.shieldUntil) {
      const soak = Math.min(h.mp, dmg * SKILLS.warlock[2].mult);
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
    if (h.hp > 0) return;
    h.hp = 0;
    h.dead = true;
    h.moving = false;
    h.goal = null;
    h.target = 0;
    h.lootGoal = 0;
    h.respawnAt = now + RESPAWN_MS;
    this.events.push(['die', h.id, m.id]);
    h.deaths = [...h.deaths.filter((t) => now - t < 120_000), now];
    if (h.auto && !h.bot && h.deaths.length >= 3) {
      h.auto = false;
      h.say('Auto-Hunt stopped: you fell three times in two minutes. Try an easier camp.');
    }
  }

  // ================================================================ loot

  /** The spoils of a kill. In a party, pieces go to the members close by in turn. */
  private loot(m: Mob, owner: Hero, now: number) {
    const spawn = (k: Drop['k'], q: number, b?: string, up = 0, op = '', to = k === 'item' ? this.social.turn(owner, m) : owner) => {
      const a = Math.random() * Math.PI * 2, r = rnd(0.4, m.def.boss ? 3 : 1.3);
      const d: Drop = {
        id: this.nextId++, k, b, up, op, q, x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, o: to.id,
        ownerUntil: now + DROP_OWNER_MS, expires: now + DROP_LIFE_MS, claimed: false,
      };
      resolve(this.zone, d, 0.3);
      this.drops.set(d.id, d);
      this.dropsAdded.push(d);
    };
    const lv = m.level;
    const boss = !!m.def.boss;
    const jewelRate = (1 + lv / 150) * (now < owner.vipUntil ? VIP_JEWEL : 1) * (this.zone.id === 'spire' ? 2 : 1);
    if (boss || secureRandom() < 0.65) spawn('gold', Math.round(m.st.gold * rnd(0.7, 1.3) * (1 + owner.d.goldPct / 100)));
    if (boss) {
      for (const [id, n] of [['jewel_ember', 3], ['jewel_umbral', 2], ['jewel_rift', 1], ['jewel_vital', 1]] as const) for (let i = 0; i < n; i++) spawn('item', 1, id);
    } else {
      if (secureRandom() < 0.03 * jewelRate) spawn('item', 1, 'jewel_ember');
      if (lv >= 10 && secureRandom() < 0.014 * jewelRate) spawn('item', 1, 'jewel_umbral');
      if (lv >= 20 && secureRandom() < 0.007 * jewelRate) spawn('item', 1, 'jewel_rift');
      if (lv >= 15 && secureRandom() < 0.006 * jewelRate) spawn('item', 1, 'jewel_vital');
    }
    if (boss || secureRandom() < 0.075) {
      const to = this.social.turn(owner, m), p = rollGear(lv, to.cls, boss ? 0.2 : this.zone.id === 'spire' ? 0.05 : 0.02, boss);
      spawn('item', 1, p.base, p.up, p.opts, to);
    }
  }

  private canTake(h: Hero, d: Drop, now: number) { return !d.claimed && (d.o === h.id || now > d.ownerUntil); }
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
      h.noRoomFor = now < h.bagFullUntil ? Math.min(h.noRoomFor, n) : n;
      h.bagFullUntil = now + 20_000;
      h.say(`There is no room in your bag for ${ITEMS[d.b!].name}.`);
    }).catch((e) => {
      d.claimed = false;
      console.error('Pickup failed', e);
    }));
  }
  private hasRoom(h: Hero, d: Drop, now: number) { return d.k === 'gold' || now > h.bagFullUntil || squares(d) < h.noRoomFor; }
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
    for (const m of this.mobs.values()) this.tickMob(m, dt, now);
    for (const d of this.drops.values()) if (now > d.expires && !d.claimed) this.removeDrop(d, 0);
    this.social.tick();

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
    if (this.zone.id === 'spire') this.tickSpire(now);
    if (now > this.slowAt) {
      this.slowAt = now + 1000;
      this.balanceBots();
      const players = this.players();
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
    if (h.dead) {
      if (now < h.respawnAt) return;
      if (this.zone.id === 'spire') return void (h.bot || this.travel(h, 'haven'));
      h.dead = false;
      h.hp = h.d.maxHp;
      h.mp = h.d.maxMp;
      h.x = this.zone.spawn.x + rnd(-1.5, 1.5);
      h.z = this.zone.spawn.z + rnd(-1.5, 1.5);
      this.added.push(h);
      return;
    }
    const calm = now - h.lastHurt > 4000;
    h.hp = Math.min(h.d.maxHp, h.hp + h.d.maxHp * dt * ((this.zone.safe ? 0.12 : calm ? 0.02 : 0.004) + h.d.recover / 500) + (now < h.healUntil ? h.healPerSec * dt : 0));
    h.mp = Math.min(h.d.maxMp, h.mp + h.d.maxMp * dt * (this.zone.safe ? 0.12 : 0.025));

    if (h.bot && this.zone.safe) this.patrol(h, now);
    else if ((h.auto || h.bot) && now > h.autoPausedUntil && !h.deal) this.hunt(h, now);

    if (h.lootGoal) {
      const d = this.drops.get(h.lootGoal);
      if (!d || !this.canTake(h, d, now)) h.lootGoal = 0;
      else if (dist(h, d) < 1.2) { this.take(h, d); h.lootGoal = 0; h.goal = null; } else h.goal = { x: d.x, z: d.z };
    }

    const c = CLASSES[h.cls];
    if (h.target) {
      const m = this.mobs.get(h.target);
      if (!m) { h.target = 0; h.queued = -1; } else {
        const d = dist(h, m) - m.radius;
        if (h.queued >= 0 && d <= SKILLS[h.cls][h.queued].range) this.cast(h, h.queued as 0 | 1 | 2, m.id, now);
        if (d > c.range) h.goal = { x: m.x, z: m.z };
        else {
          h.goal = null;
          if (now >= h.nextAttack) {
            h.nextAttack = now + c.attackMs / (1 + h.d.spd / 100);
            this.events.push(['atk', h.id, m.id]);
            this.wait(h.cls === 'knight' ? 220 : 280, () => this.hit(h, m, 1));
          }
        }
      }
    }
    h.moving = false;
    if (h.goal) {
      const ox = h.x, oz = h.z;
      if (step(this.zone, h, h.goal.x, h.goal.z, c.speed * dt)) h.goal = null;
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

    let m = this.mobs.get(h.target) ?? null;
    if (!m) {
      const strongEnough = (q: Mob) => q.level <= h.level + 12 && (!q.def.boss || h.level >= 75 || this.zone.id === 'spire');
      const leash = this.zone.id === 'spire' ? 999 : HUNT_LEASH;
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
    const [a, b, buff] = SKILLS[h.cls];
    const ready = (i: 0 | 1 | 2, s: SkillDef) => now >= h.cd[i] && h.mp >= s.mana + (i === 2 ? 0 : h.d.maxMp * 0.1);
    if (d < 9 && ready(2, buff) && (h.cls !== 'ranger' || h.hp < h.d.maxHp * 0.65)) return this.cast(h, 2, 0, now);
    for (const [i, s] of [[1, b], [0, a]] as const) {
      const reach = s.kind === 'self-aoe' ? s.radius - 0.6 : s.range;
      if (d <= reach && ready(i, s)) return this.cast(h, i, m.id, now);
    }
  }

  // ================================================================ bots

  private balanceBots() {
    if (this.zone.id === 'spire') return;
    const real = this.players();
    const bots = [...this.heroes.values()].filter((h) => h.bot);
    const want = real.length === 0 || real.length >= BOT_FILL_BELOW ? 0 : real.length >= 3 ? 3 : 4;
    for (const b of bots.slice(want)) this.drop(b);
    for (let i = bots.length; i < want; i++) {
      const near = real[Math.floor(Math.random() * real.length)].level;
      const level = i % 2 === 0 ? Math.max(3, Math.min(95, near + Math.round(rnd(1, 8)))) : Math.round(rnd(8, 80));
      const b = makeBot(this.nextId++, new Set([...this.heroes.values()].map((h) => h.name)), level);
      const s = this.zone.spawn;
      b.x = s.x + rnd(-7, 7);
      b.z = s.z + rnd(-7, 7);
      resolve(this.zone, b, b.radius);
      this.heroes.set(b.id, b);
      this.added.push(b);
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
    const fit = this.zone.camps.filter((c) => MOBS[c.mob].level <= h.level + 4);
    const pick = fit.slice(-4)[Math.floor(Math.random() * Math.min(4, fit.length))] ?? this.zone.camps[0];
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
    if (now < m.stunUntil) return;
    const spire = this.zone.id === 'spire';
    const slow = now < m.slowUntil ? 0.5 : 1;

    if (!m.target && !m.returning && now > m.thinkAt) {
      m.thinkAt = now + 300;
      let bd = m.def.aggro;
      for (const h of this.heroes.values()) {
        if (h.dead || dist(h, this.zone.spawn) < this.zone.safeRadius) continue;
        const d = dist(h, m);
        if (d < bd) { bd = d; m.target = h.id; }
      }
    }
    if (m.target) {
      const h = this.heroes.get(m.target);
      const leash = spire ? 999 : m.def.boss ? 55 : 24;
      if (!h || h.dead || dist(m, m.home) > leash || dist(h, this.zone.spawn) < this.zone.safeRadius) {
        m.target = 0;
        m.returning = !spire;
        m.goal = null;
      } else {
        const d = dist(m, h);
        if (d > m.def.range) {
          step(this.zone, m, h.x, h.z, m.def.speed * slow * dt, m.radius);
          m.moving = true;
          this.separate(m);
        } else if (now >= m.nextAttack) {
          m.nextAttack = now + m.def.attackMs / slow;
          this.events.push(['atk', m.id, h.id]);
          this.wait(380, () => { if (this.mobs.has(m.id) && this.heroes.has(h.id) && dist(m, h) < m.def.range + 1.6) this.hurt(h, m); });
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
      if (step(this.zone, m, m.goal.x, m.goal.z, m.def.speed * 0.45 * dt, m.radius)) m.goal = null;
    } else if (now > m.wanderAt) {
      m.wanderAt = now + rnd(4000, 11_000);
      const r = m.def.boss ? 22 : 4;
      m.goal = { x: m.home.x + rnd(-r, r), z: m.home.z + rnd(-r, r) };
      // Bosses really roam: each stroll moves their territory.
      const roam = this.zone.lord?.roam;
      if (m.def.boss && roam) m.home = { x: Math.max(roam[0], Math.min(roam[1], m.goal.x)), z: Math.max(roam[0], Math.min(roam[1], m.goal.z)) };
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

  // ================================================================ Crimson Spire

  private setSpire(s: Partial<SpireRun>) {
    Object.assign(this.spire, s);
    this.spireDirty = true;
  }
  private spireView(): SpireView {
    const s = this.spire;
    return { phase: s.phase, wave: s.wave, waves: SPIRE_WAVES, left: this.mobs.size + s.queue.length, until: s.until };
  }

  private tickSpire(now: number) {
    const s = this.spire;
    const alive = this.players().filter((h) => !h.dead);
    switch (s.phase) {
      case 'lobby':
        if (now >= s.until && alive.length) this.beginWave(1, now);
        return;
      case 'wave': {
        if (s.queue.length && now > s.nextSpawn) {
          s.nextSpawn = now + 250;
          const { mob, level } = s.queue.shift()!;
          const a = Math.random() * Math.PI * 2;
          const m = this.spawnMob(mob, level, Math.cos(a) * 21.5, Math.sin(a) * 21.5, -1);
          m.st = { ...m.st, hp: Math.round(m.st.hp * SPIRE_MOB.hp), atkMin: m.st.atkMin * SPIRE_MOB.atk, atkMax: m.st.atkMax * SPIRE_MOB.atk };
          m.hp = m.st.hp;
        }
        const left = this.mobs.size + s.queue.length;
        if (!alive.length || now > s.until) {
          this.mobs.forEach((m) => this.removed.push(m.id));
          this.mobs.clear();
          this.setSpire({ phase: 'failed', until: now + 6000, queue: [] });
          return;
        }
        if (left === 0) {
          if (s.wave >= SPIRE_WAVES) return this.winSpire(alive, now);
          this.beginWave(s.wave + 1, now);
        }
        return;
      }
      case 'victory':
      case 'failed':
        if (now > s.until) {
          this.setSpire({ phase: 'closed' });
          this.players().forEach((h) => this.travel(h, 'haven'));
        }
        return;
    }
  }

  private beginWave(n: number, now: number) {
    const heroes = this.players().filter((h) => !h.dead);
    const base = n === 1 ? Math.round(heroes.reduce((a, h) => a + h.level, 0) / heroes.length) : this.spire.level;
    const level = Math.max(1, base - 3 + n);
    const kinds = [['rattlebone'], ['rattlebone', 'goblin'], ['warden', 'goblin'], ['reaver', 'warden'], ['reaver', 'dread'], ['dread', 'champion'], ['champion']][n - 1];
    const count = 4 + n + heroes.length * 2;
    const queue = Array.from({ length: count }, (_, i) => ({ mob: kinds[i % kinds.length], level }));
    if (n === SPIRE_WAVES) queue.unshift({ mob: 'crimson_warden', level: level + 2 });
    this.setSpire({ phase: 'wave', wave: n, level: base, until: now + (n === SPIRE_WAVES ? 180_000 : 90_000), queue, nextSpawn: now + 1500 });
  }

  private winSpire(alive: Hero[], now: number) {
    this.setSpire({ phase: 'victory', until: now + 15_000 });
    for (const h of alive) {
      this.gainExp(h, Math.round(expToNext(Math.min(h.level, MAX_LEVEL - 1)) * 0.75));
      this.ctx.waitUntil((async () => {
        for (const [id, n] of [['jewel_ember', 3], ['jewel_umbral', 2], ['jewel_rift', 1], ['jewel_vital', 1]] as const) {
          if (!(await this.grant(h, id, 0, n))) h.say('Your bag is full. A Spire reward was lost.');
        }
      })().catch((e) => console.error('Spire reward failed', e)));
    }
  }

  // ================================================================ output

  private broadcast(now: number) {
    const u: Update[] = [];
    for (const e of this.heroes.values()) { const d = e.diff(now); if (d) u.push(d); }
    for (const e of this.mobs.values()) { const d = e.diff(now); if (d) u.push(d); }
    if (this.zone.id === 'spire' && this.spire.phase === 'wave' && (this.removed.length || this.added.length || this.events.some((e) => e[0] === 'die'))) this.spireDirty = true;

    const c: Extract<ServerMsg, { t: 's' }>['c'] = {};
    if (u.length) c.u = u;
    if (this.added.length) c.n = [...new Set(this.added)].filter((e) => this.heroes.has(e.id) || this.mobs.has(e.id)).map((e): Spawn => e.spawnView());
    if (this.removed.length) c.g = this.removed;
    if (this.dropsAdded.length) c.dn = this.dropsAdded.map(dropView);
    if (this.dropsGone.length) c.dg = this.dropsGone;
    if (this.events.length) c.ev = this.events;
    if (this.spireDirty) c.sp = this.spireView();
    this.added = [];
    this.removed = [];
    this.dropsAdded = [];
    this.dropsGone = [];
    this.events = [];
    this.spireDirty = false;

    // The shared part is serialised once per tick, whatever the number of players.
    const quiet = Object.keys(c).length === 0;
    const common = JSON.stringify(c);
    for (const [ws, h] of this.bySocket) {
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
