import { mateItem, mateOf, type Mate, type MateId } from '../shared/companions';
import { GREAT_WINGS } from '../shared/crucible';
import {
  ARMS, CLASSES, ITEMS, TIER_LEVEL, type ClassId, type ItemRow, type MobDef, type Stats,
} from '../shared/data';
import { derive, gearFrom, mobStats, type Derived, type Gear, type MobStats } from '../shared/formulas';
import { readOpts } from '../shared/options';
import { F, type Appearance, type DropView, type HeroSpawn, type Me, type MobSpawn, type Personal, type Update } from '../shared/protocol';
import { standingOf } from '../shared/rivalry';
import { CLASS_SKILLS, COMBO, isAttack, knows, readBar, uses, type BuffId } from '../shared/skills';
import { isGrown } from '../shared/trials';
import type { Vec } from '../shared/world';
import { appearance, bagRows, type CharacterRow } from './characters';
import type { Guild } from './guild';
import { onShow, type Stall } from './market';
import type { Party } from './party';
import type { Duel } from './rivalry';
import type { Deal } from './social';

export interface Pending { gold: number; hpPot: number; mpPot: number; pts: number }
const noPending = (): Pending => ({ gold: 0, hpPot: 0, mpPot: 0, pts: 0 });

/** What everyone in the muster looks like to everyone else. Only the weapon in hand gives anything away. */
const MASKED = 'Grey fighter';
const TABARD: Appearance = { helmet: null, armor: null, weapon: [2, 0], gloves: null, pants: null, boots: null, offhand: null, wings: null, wingUp: 0, aura: null, pet: false, veil: 1 };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Whoever a hero can strike: a monster, or in the muster another hero. */
export type Foe = Mob | Hero;

export abstract class Body {
  x = 0;
  z = 0;
  f = 0;
  hp = 1;
  dead = false;
  moving = false;
  radius = 0.45;
  stunUntil = 0;
  slowUntil = 0;
  /** Until then its armour is broken. */
  brokenUntil = 0;
  poison: { by: number; per: number; left: number; next: number } | null = null;
  /** Out of reach on its wings. */
  aloft = false;
  private last: Update | null = null;
  constructor(public id: number) {}
  abstract maxHp(): number;
  abstract flags(now: number): number;
  /** Too heavy to be dragged about, and hard to stun. */
  get steady() { return false; }
  stun(ms: number, now: number) { this.stunUntil = Math.max(this.stunUntil, now + (this.steady ? ms / 4 : ms)); }
  protected ailments(now: number) {
    return (now < this.stunUntil ? F.STUN : 0) | (now < this.slowUntil ? F.SLOW : 0) | (this.poison ? F.POISON : 0) | (now < this.brokenUntil ? F.BROKEN : 0);
  }

  /** The wire update, or null when nothing visible changed since the last broadcast. */
  diff(now: number): Update | null {
    const u: Update = [this.id, r2(this.x), r2(this.z), this.hp <= 0 ? 0 : Math.max(1, Math.round((this.hp / this.maxHp()) * 100)), this.flags(now)];
    const l = this.last;
    if (l && l[1] === u[1] && l[2] === u[2] && l[3] === u[3] && l[4] === u[4]) return null;
    this.last = u;
    return u;
  }
}

export class Hero extends Body {
  ws: WebSocket | null = null;
  bot = false;
  charId = '';
  userId = '';
  nonce = '';
  name = '';
  cls: ClassId = 'knight';
  level = 1;
  exp = 0;
  resets = 0;
  /** Trials behind them. See trials.ts. */
  trial = 0;
  /** The trial they have just finished, until the zone has been told. */
  rose = 0;
  stats: Stats = { str: 0, agi: 0, vit: 0, ene: 0 };
  gear: Gear = {};
  d!: Derived;
  look!: Appearance;
  mp = 1;
  gold = 0;
  pts = 0;
  hpPot = 0;
  mpPot = 0;
  bagRows = 0;
  vipUntil = 0;

  goal: Vec | null = null;
  target = 0;
  /** A skill that waits until its target is in reach. */
  queued = '';
  lootGoal = 0;
  cd: Record<string, number> = {};
  cdDirty = true;
  /** When the next skill may follow the last one. */
  nextCast = 0;
  skills = '';
  bar: string[] = [];
  buffs = new Map<BuffId, { until: number; k: number }>();
  buffsDirty = false;
  /** Different attacks that landed in a row, for a knight's combo. */
  chain: string[] = [];
  chainAt = 0;
  /** Carries the Dawnbrand. */
  bearer = false;
  /** Under the grey tabard, where nobody can tell who it is. */
  masked = false;
  private clearUntil = 0;
  /** Paying for a ride, so nothing else may take the hero away. */
  leaving = false;
  beast: Beast | null = null;
  /** The companion that is with the hero now, how much it can still bear from 0 to 1, and when it is back once it has had enough. */
  mate: Mate | null = null;
  mateHeart = 1;
  mateBack = 0;
  /** In a place without ground, where a Duskmare will not go. */
  sky = false;
  /** When the companion may next ask for its toll. */
  tollAt = 0;
  nextAttack = 0;
  potReady = 0;
  lastHurt = 0;
  respawnAt = 0;
  deaths: number[] = [];

  auto = false;
  anchor: Vec | null = null;
  autoPausedUntil = 0;
  /** Until then, anything at least as large as `noRoomFor` squares is left on the ground. */
  bagFullUntil = 0;
  noRoomFor = 0;
  /** Jewels stack, so each kind finds out for itself whether there is room. These did not find any. */
  noStackOf = new Set<string>();
  petAt = 0;

  // Bot patrol state.
  waitUntil = 0;
  relocateAt = 0;

  pend = noPending();
  saved = '';
  nextFlush = 0;
  lastInput = Date.now();
  tokens = 60;
  out: Personal = {};
  private sent: Partial<Me> = {};

  party: Party | null = null;
  deal: Deal | null = null;
  /** The guild this hero belongs to by the book, and what the guild hall last said about it. */
  guildId: string | null = null;
  guild: Guild | null = null;

  /** Seconds of infamy that are still to run out. See rivalry.ts. */
  infamy = 0;
  /** Has struck an innocent hero, so anyone may strike back until then. */
  wrathUntil = 0;
  /** Has only just arrived or got up, and is left alone until then. */
  graceUntil = 0;
  /** When the stairs of a tower work again for this hero. */
  stairAt = 0;
  /** The last fight in the pit still counts until then, inside it or not. */
  pitUntil = 0;
  /** Fights won in the pit without a loss. */
  streak = 0;
  /** Heroes who have traded blows with this one lately, and until when that makes them enemies. */
  quarrels = new Map<number, number>();
  duel: Duel | null = null;
  /** The stall this hero keeps, and the keeper of the one they are looking at. See market.ts. */
  stall: Stall | null = null;
  looking: Hero | null = null;
  /** The enemies this hero's own screen knows of. */
  private foes = '';
  /** Settles once the party hall has said whether this hero belongs to a party. */
  entered: Promise<void> = Promise.resolve();
  /** Chat lines this hero may still send in a row. */
  breath = 5;
  spokeAt = 0;

  maxHp() { return this.d.maxHp; }

  /** Loads everything D1 owns. Unsaved deltas stay layered on top. */
  apply(row: CharacterRow, equips: ItemRow[], vipUntil: number, fresh: boolean) {
    this.name = row.name;
    this.cls = row.class;
    if (fresh || row.resets !== this.resets) {
      this.level = row.level;
      this.exp = row.exp;
      this.resets = row.resets;
    }
    if (fresh) this.infamy = row.infamy;
    if (!fresh && row.trial > this.trial) this.rose = row.trial;
    this.trial = row.trial;
    this.stats = { str: row.str, agi: row.agi, vit: row.vit, ene: row.ene };
    this.gold = row.gold + this.pend.gold;
    this.pts = row.stat_points + this.pend.pts;
    this.hpPot = Math.max(0, row.hp_potions - this.pend.hpPot);
    this.mpPot = Math.max(0, row.mp_potions - this.pend.mpPot);
    this.bagRows = bagRows(row);
    this.bagFullUntil = 0; // The bag may have changed, so everything is worth another try.
    this.vipUntil = vipUntil;
    this.skills = row.skills;
    this.bar = readBar(row.bar, row.class);
    this.gear = gearFrom(equips);
    this.look = appearance(row, this.gear);
    this.gather();
    if (fresh) {
      this.hp = row.hp <= 0 ? this.d.maxHp : row.hp;
      this.mp = row.mp;
    }
    this.hp = Math.min(this.hp, this.d.maxHp);
    this.mp = Math.min(this.mp, this.d.maxMp);
  }

  /** Sees who goes with the hero now, and what that makes of them. */
  gather() {
    const m = mateOf(this.gear.companion?.base_id);
    this.mate = m && !this.masked && !this.mateBack && !(this.sky && m.pace && !m.flies) ? m : null;
    const { mate: _, ...look } = this.look;
    this.look = this.mate ? { ...look, mate: this.mate.id } : look;
    this.recalc();
  }
  /** What the companion is good for, as the hero's own screen shows it. See `Me`. */
  private pal(now: number) {
    if (this.mate) return Math.max(1, Math.round(this.mateHeart * 100));
    return this.mateBack && !this.masked && this.gear.companion ? -Math.max(1, Math.ceil((this.mateBack - now) / 1000)) : 0;
  }
  recalc() {
    const d = (this.d = derive(this.cls, this.level, this.stats, this.mate ? this.gear : { ...this.gear, companion: null })), k = (id: BuffId) => this.buffs.get(id)?.k ?? 0;
    d.maxHp = Math.round(d.maxHp * (1 + k('vigor') / 100));
    d.def = Math.round(d.def * (1 + k('ward') / 100));
    d.dmgPct += k('might');
  }
  /** Whether a skill can be used with what the hero knows and holds. */
  can(id: string) {
    const w = this.gear.weapon;
    return this.bot ? uses(this.cls, id) : knows(this.cls, id, { skills: this.skills, armed: (w && readOpts(w.opts).skill && ITEMS[w.base_id].cls) || null, grown: isGrown(this.cls, this.trial) });
  }
  has(id: BuffId, now: number) { return now < (this.buffs.get(id)?.until ?? 0); }
  /** Ends what has run out. */
  fade(now: number) {
    let gone = false;
    for (const [id, b] of this.buffs) if (now >= b.until) { this.buffs.delete(id); gone = true; }
    if (!gone) return;
    this.recalc();
    this.hp = Math.min(this.hp, this.d.maxHp);
    this.buffsDirty = true;
  }

  takePending() {
    const p = this.pend;
    this.pend = noPending();
    return p;
  }
  restorePending(p: Pending) {
    this.pend.gold += p.gold;
    this.pend.hpPot += p.hpPot;
    this.pend.mpPot += p.mpPot;
    this.pend.pts += p.pts;
  }
  signature() {
    return `${this.level}|${this.exp}|${Math.round(this.hp)}|${Math.round(this.mp)}|${Math.round(this.x)}|${Math.round(this.z)}|${Object.values(this.pend).join()}|${Math.ceil(this.infamy)}`;
  }

  flags(now: number) {
    return (this.moving ? F.MOVING : 0) | (this.dead ? F.DEAD : 0) | (this.has('rage', now) ? F.RAGE : 0) | (this.has('shield', now) ? F.SHIELD : 0) |
      (this.has('heal', now) ? F.HEAL : 0) | (this.has('vigor', now) ? F.VIGOR : 0) | (this.has('ward', now) ? F.WARD : 0) | (this.has('might', now) ? F.MIGHT : 0) |
      this.ailments(now) | (this.bearer ? F.BEARER : 0) | (now < this.wrathUntil ? F.WRATH : 0);
  }
  /** Heroes shake a stun off sooner, and are safe from the next one for a while. */
  override stun(ms: number, now: number) {
    if (now < this.clearUntil) return;
    this.stunUntil = now + Math.min(ms, 700);
    this.clearUntil = this.stunUntil + 3000;
  }

  spawnView(): HeroSpawn {
    const at = { x: r2(this.x), z: r2(this.z), h: Math.round((this.hp / this.d.maxHp) * 100), f: this.flags(Date.now()) };
    if (this.masked) return { k: 'p', id: this.id, n: MASKED, c: this.cls, l: 0, r: 0, a: { ...TABARD, ...(this.look.wc ? { wc: this.look.wc } : {}) }, ...at };
    const s = standingOf(this.infamy);
    return {
      k: 'p', id: this.id, n: this.name, c: this.cls, l: this.level, r: this.resets, a: this.stall ? this.afoot() : this.look, ...at, ...(this.bot ? { bot: 1 as const } : {}),
      ...(s ? { s } : {}), ...(this.guild ? { gd: [this.guild.name, this.guild.crest] as [string, string] } : {}),
      ...(this.stall ? { st: { n: this.stall.name, g: onShow(this.stall) } } : {}),
    };
  }
  /** Nobody serves customers from the saddle. */
  private afoot(): Appearance {
    const { mate, ...look } = this.look;
    return mate && !this.mate?.pace ? this.look : look;
  }

  me(now: number): Me {
    return {
      hp: Math.max(0, Math.round(this.hp)), mp: Math.round(this.mp), mhp: this.d.maxHp, mmp: this.d.maxMp,
      lv: this.level, exp: Math.floor(this.exp), gold: this.gold, pts: this.pts, hpp: this.hpPot, mpp: this.mpPot,
      cd: Object.fromEntries(Object.entries(this.cd).filter(([, t]) => t > now).map(([id, t]) => [id, t - now])),
      bf: [...this.buffs].filter(([, b]) => b.until > now).map(([id, b]) => [id, b.until - now]),
      ch: this.chain.length && now - this.chainAt < COMBO.window ? this.chain.length : 0, auto: this.auto ? 1 : 0, pal: this.pal(now), inf: Math.ceil(this.infamy / 60),
    };
  }
  /** Marks the current state as known to the client, after a full `me` went out in a welcome. */
  markSent(me: Me) {
    this.sent = { ...me, cd: undefined, bf: undefined };
    this.foes = '';
    this.cdDirty = this.buffsDirty = false;
  }

  /** Personal part of this tick's frame, or null when there is nothing to say. */
  personal(now: number): Personal | null {
    const { cd, bf, ...cur } = this.me(now);
    const me: Partial<Me> = {};
    let changed = false;
    for (const k of Object.keys(cur) as (keyof typeof cur)[]) {
      if (this.sent[k] !== cur[k]) {
        (me as Record<string, unknown>)[k] = cur[k];
        changed = true;
      }
    }
    if (this.cdDirty) {
      me.cd = cd;
      this.cdDirty = false;
      changed = true;
    }
    if (this.buffsDirty) {
      me.bf = bf;
      this.buffsDirty = false;
      changed = true;
    }
    if (changed) {
      this.sent = cur;
      this.out.me = me;
    }
    const out = this.out;
    this.out = {};
    return Object.keys(out).length ? out : null;
  }
  /** Tells the hero's own screen whom they are at odds with, when that has changed. */
  heed(foes: Hero[]) {
    const ids = foes.map((f) => f.id).sort((a, b) => a - b), now = ids.join();
    if (now === this.foes) return;
    this.foes = now;
    this.out.odds = ids;
  }
  say(text: string) {
    const list = (this.out.msg ??= []);
    if (!list.includes(text)) list.push(text);
  }
}

export class Mob extends Body {
  st: MobStats;
  home: Vec;
  target = 0;
  goal: Vec | null = null;
  nextAttack = 0;
  thinkAt = 0;
  wanderAt = 0;
  returning = false;
  /** Share of its speed at which it strolls. */
  pace = 0.45;
  /** The lord that called it, and how often this one has called. */
  helper = 0;
  called = 0;
  nextStrike = 0;
  damage = new Map<number, number>();
  constructor(id: number, public def: MobDef, public level: number, x: number, z: number, public camp: number) {
    super(id);
    this.st = mobStats(def, level);
    this.hp = this.st.hp;
    this.x = x;
    this.z = z;
    this.home = { x, z };
    this.radius = def.girth ?? 0.4 * def.scale + (def.boss ? 0.4 : 0);
  }
  maxHp() { return this.st.hp; }
  override get steady() { return !!(this.def.boss || this.def.still); }
  flags(now: number) { return (this.moving ? F.MOVING : 0) | this.ailments(now) | (this.aloft ? F.ALOFT : 0); }
  spawnView(): MobSpawn {
    return { k: 'm', id: this.id, m: this.def.id, l: this.level, x: r2(this.x), z: r2(this.z), h: Math.max(1, Math.round((this.hp / this.st.hp) * 100)), f: this.flags(Date.now()) };
  }
}

/** A creature that fights for a ranger. It is seen as a monster with a master. */
export class Beast extends Body {
  st: MobStats;
  target = 0;
  nextAttack = 0;
  thinkAt = 0;
  lastHurt = 0;
  constructor(id: number, public def: MobDef, public level: number, public master: Hero, x: number, z: number) {
    super(id);
    const st = mobStats(def, level);
    this.st = { ...st, hp: Math.round(st.hp * 1.6) };
    this.hp = this.st.hp;
    this.x = x;
    this.z = z;
    this.radius = 0.4 * def.scale;
  }
  maxHp() { return this.st.hp; }
  flags() { return this.moving ? F.MOVING : 0; }
  spawnView(): MobSpawn {
    return { k: 'm', id: this.id, m: this.def.id, l: this.level, x: r2(this.x), z: r2(this.z), h: Math.max(1, Math.round((this.hp / this.st.hp) * 100)), f: this.flags(), o: this.master.id };
  }
}

export interface Drop extends DropView {
  ownerUntil: number; expires: number; claimed: boolean;
  /** The character who threw it away. Their hero only picks it up again when told to. */
  by?: string;
}
export const dropView = ({ id, k, b, up, op, q, x, z, o }: Drop): DropView => ({ id, k, b, up, ...(op ? { op } : {}), q, x: r2(x), z: r2(z), o });

// ---------------------------------------------------------------- adventurer bots

const BOT_NAMES = ['Thalric', 'Nyssane', 'Corvane', 'Isolwen', 'Brannoch', 'Vespera', 'Odrin', 'Maelis', 'Garrun', 'Sylthea'];

export function makeBot(id: number, taken: Set<string>, level: number): Hero {
  const h = new Hero(id);
  h.bot = true;
  const names = BOT_NAMES.filter((n) => !taken.has(n));
  h.name = names[Math.floor(Math.random() * names.length)] ?? 'Wanderer';
  h.cls = level >= 50 && Math.random() < 0.15 ? 'riftblade' : ARMS[Math.floor(Math.random() * 3)];
  h.level = level;
  const c = CLASSES[h.cls];
  const points = (level - 1) * c.points, arms = c.arms[Math.floor(Math.random() * c.arms.length)];
  h.stats = { ...c.base };
  h.stats[CLASSES[arms].primary] += Math.round(points * 0.65);
  h.stats.vit += Math.round(points * 0.35);
  let tier = 1;
  TIER_LEVEL.forEach((l, i) => { if (level >= l) tier = i + 1; });
  const up = () => Math.min(11, Math.floor(Math.random() * (3 + Math.min(level, 100) / 6)));
  const wear = (base_id: string) => ({ base_id, upgrade: up(), opts: Math.random() < 0.05 ? 'x4' : '' });
  h.gear = {
    weapon: wear(level >= 65 && level < 110 && Math.random() < 0.4 ? `weapon_${arms}_rift` : `weapon_${arms}_${tier}`), armor: wear(`armor_${tier}`), pants: wear(`pants_${tier}`), boots: wear(`boots_${tier}`),
    gloves: level > 4 ? wear(`gloves_${tier}`) : null, helmet: level > 6 && !c.bare ? wear(`helmet_${tier}`) : null,
    offhand: level > 10 && Math.random() < 0.7 ? wear(`offhand_${arms}_${tier}`) : null,
    wings: level > 32 ? { base_id: level >= 200 ? GREAT_WINGS[h.cls] : level > 60 ? 'wings_seraph' : 'wings_dusk', upgrade: 0, opts: '' } : null,
    companion: calls(level),
  };
  h.bar = botBar(h.cls, level);
  h.look = appearance({ class: h.cls, trial: 0, wing_skin: null, aura_skin: null, pet_active: 0 }, h.gear);
  h.gather();
  h.hp = h.d.maxHp;
  h.mp = h.d.maxMp;
  return h;
}

/** Half of them have somebody with them. */
function calls(level: number) {
  const r = Math.random(), id: MateId | null = r < 0.22 ? (level >= 110 ? 'cloudrake' : 'duskmare') : r < 0.36 ? 'warden' : r < 0.5 ? 'spite' : null;
  return id && level >= ITEMS[mateItem(id)].level ? { base_id: mateItem(id), upgrade: 0, opts: '' } : null;
}

/** What an adventurer of this level has on the bar: two attacks and two ways to help. No called beasts, which would take kills from players. */
function botBar(cls: ClassId, level: number): string[] {
  const can = CLASS_SKILLS[cls].filter((s) => s.kind !== 'blink' && s.kind !== 'call' && s.from !== 'weapon' && s.from !== 'rank' && (s.from === 'birth' || s.level <= level)).sort((a, b) => b.level - a.level);
  const calm = can.filter((s) => !isAttack(s));
  return [...new Set([...can.filter(isAttack).slice(0, 2), ...calm.slice(0, 1), ...calm.slice(-1)])].map((s) => s.id);
}
