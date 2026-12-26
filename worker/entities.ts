import {
  CLASSES, POINTS_PER_LEVEL, TIER_LEVEL, type ClassId, type ItemRow, type MobDef, type Stats,
} from '../shared/data';
import { derive, gearFrom, mobStats, type Derived, type Gear, type MobStats } from '../shared/formulas';
import { F, type Appearance, type DropView, type HeroSpawn, type Me, type MobSpawn, type Personal, type Update } from '../shared/protocol';
import type { Vec } from '../shared/world';
import { appearance, bagRows, type CharacterRow } from './characters';
import type { Party } from './party';
import type { Deal } from './social';

export interface Pending { gold: number; hpPot: number; mpPot: number; pts: number }
const noPending = (): Pending => ({ gold: 0, hpPot: 0, mpPot: 0, pts: 0 });

const r2 = (n: number) => Math.round(n * 100) / 100;

export abstract class Body {
  x = 0;
  z = 0;
  f = 0;
  hp = 1;
  dead = false;
  moving = false;
  radius = 0.45;
  private last: Update | null = null;
  constructor(public id: number) {}
  abstract maxHp(): number;
  abstract flags(now: number): number;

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
  queued = -1;
  lootGoal = 0;
  cd: [number, number, number] = [0, 0, 0];
  cdDirty = true;
  nextAttack = 0;
  potReady = 0;
  rageUntil = 0;
  shieldUntil = 0;
  healUntil = 0;
  healPerSec = 0;
  lastHurt = 0;
  respawnAt = 0;
  deaths: number[] = [];

  auto = false;
  anchor: Vec | null = null;
  autoPausedUntil = 0;
  /** Until then, anything at least as large as `noRoomFor` squares is left on the ground. */
  bagFullUntil = 0;
  noRoomFor = 0;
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
    this.stats = { str: row.str, agi: row.agi, vit: row.vit, ene: row.ene };
    this.gold = row.gold + this.pend.gold;
    this.pts = row.stat_points + this.pend.pts;
    this.hpPot = Math.max(0, row.hp_potions - this.pend.hpPot);
    this.mpPot = Math.max(0, row.mp_potions - this.pend.mpPot);
    this.bagRows = bagRows(row);
    this.bagFullUntil = 0; // The bag may have changed, so everything is worth another try.
    this.vipUntil = vipUntil;
    this.gear = gearFrom(equips);
    this.look = appearance(row, this.gear);
    this.recalc();
    if (fresh) {
      this.hp = row.hp <= 0 ? this.d.maxHp : row.hp;
      this.mp = row.mp;
    }
    this.hp = Math.min(this.hp, this.d.maxHp);
    this.mp = Math.min(this.mp, this.d.maxMp);
  }

  recalc() { this.d = derive(this.cls, this.level, this.stats, this.gear); }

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
    return `${this.level}|${this.exp}|${Math.round(this.hp)}|${Math.round(this.mp)}|${Math.round(this.x)}|${Math.round(this.z)}|${Object.values(this.pend).join()}`;
  }

  flags(now: number) {
    return (this.moving ? F.MOVING : 0) | (this.dead ? F.DEAD : 0) | (now < this.rageUntil ? F.RAGE : 0) |
      (now < this.shieldUntil ? F.SHIELD : 0) | (now < this.healUntil ? F.HEAL : 0);
  }

  spawnView(): HeroSpawn {
    return {
      k: 'p', id: this.id, n: this.name, c: this.cls, l: this.level, r: this.resets, a: this.look,
      x: r2(this.x), z: r2(this.z), h: Math.round((this.hp / this.d.maxHp) * 100), f: this.flags(Date.now()), ...(this.bot ? { bot: 1 as const } : {}),
    };
  }

  me(now: number): Me {
    return {
      hp: Math.max(0, Math.round(this.hp)), mp: Math.round(this.mp), mhp: this.d.maxHp, mmp: this.d.maxMp,
      lv: this.level, exp: Math.floor(this.exp), gold: this.gold, pts: this.pts, hpp: this.hpPot, mpp: this.mpPot,
      cd: this.cd.map((t) => Math.max(0, t - now)) as Me['cd'], auto: this.auto ? 1 : 0,
    };
  }
  /** Marks the current state as known to the client, after a full `me` went out in a welcome. */
  markSent(me: Me) {
    this.sent = { ...me, cd: undefined };
    this.cdDirty = false;
  }

  /** Personal part of this tick's frame, or null when there is nothing to say. */
  personal(now: number): Personal | null {
    const { cd, ...cur } = this.me(now);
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
    if (changed) {
      this.sent = cur;
      this.out.me = me;
    }
    const out = this.out;
    this.out = {};
    return Object.keys(out).length ? out : null;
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
  stunUntil = 0;
  slowUntil = 0;
  returning = false;
  damage = new Map<number, number>();
  constructor(id: number, public def: MobDef, public level: number, x: number, z: number, public camp: number) {
    super(id);
    this.st = mobStats(def, level);
    this.hp = this.st.hp;
    this.x = x;
    this.z = z;
    this.home = { x, z };
    this.radius = 0.4 * def.scale + (def.boss ? 0.4 : 0);
  }
  maxHp() { return this.st.hp; }
  flags(now: number) {
    return (this.moving ? F.MOVING : 0) | (now < this.stunUntil ? F.STUN : 0) | (now < this.slowUntil ? F.SLOW : 0);
  }
  spawnView(): MobSpawn {
    return { k: 'm', id: this.id, m: this.def.id, l: this.level, x: r2(this.x), z: r2(this.z), h: Math.max(1, Math.round((this.hp / this.st.hp) * 100)), f: this.flags(Date.now()) };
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
  h.cls = (Object.keys(CLASSES) as ClassId[])[Math.floor(Math.random() * 3)];
  h.level = level;
  const c = CLASSES[h.cls];
  const points = (level - 1) * POINTS_PER_LEVEL;
  h.stats = { ...c.base };
  h.stats[c.primary] += Math.round(points * 0.65);
  h.stats.vit += Math.round(points * 0.35);
  let tier = 1;
  TIER_LEVEL.forEach((l, i) => { if (level >= l) tier = i + 1; });
  const up = () => Math.min(11, Math.floor(Math.random() * (3 + level / 6)));
  const wear = (base_id: string) => ({ base_id, upgrade: up(), opts: Math.random() < 0.05 ? 'x4' : '' });
  h.gear = {
    weapon: wear(`weapon_${h.cls}_${tier}`), armor: wear(`armor_${tier}`), pants: wear(`pants_${tier}`), boots: wear(`boots_${tier}`),
    gloves: level > 4 ? wear(`gloves_${tier}`) : null, helmet: level > 6 ? wear(`helmet_${tier}`) : null,
    offhand: level > 10 && Math.random() < 0.7 ? wear(`offhand_${h.cls}_${tier}`) : null,
    wings: level > 32 ? { base_id: level > 60 ? 'wings_seraph' : 'wings_dusk', upgrade: 0, opts: '' } : null,
  };
  h.look = appearance({ wing_skin: null, aura_skin: null, pet_active: 0 }, h.gear);
  h.recalc();
  h.hp = h.d.maxHp;
  h.mp = h.d.maxMp;
  return h;
}

