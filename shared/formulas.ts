import { CLASSES, EQUIP_SLOTS, ITEMS, SET_SLOTS, type ClassId, type ItemRow, type MobDef, type Stats } from './data';
import { EX, EX_VALUE, EXALTED_BASE, LUCK_CRIT, addKind, addStep, optSide, readOpts } from './options';

/** Experience needed to go from `level` to the next one. */
export const expToNext = (level: number) => Math.round(60 + 45 * level + 7 * level ** 2.35);

/** Gear strength multiplier. Each step past +6 is worth noticeably more. */
export const upgradeMult = (up: number) => 1 + up * 0.08 + Math.max(0, up - 6) * 0.05;

export interface GearPiece { base_id: string; upgrade: number; opts: string }
/** Worn pieces by place on the body, with the two rings kept apart. */
export type Place = Exclude<(typeof EQUIP_SLOTS)[number], 'ring'> | 'ring1' | 'ring2';
export type Gear = Partial<Record<Place, GearPiece | null>>;
export const PLACES = EQUIP_SLOTS.map((s, i) => (s === 'ring' ? (EQUIP_SLOTS.indexOf('ring') === i ? 'ring1' : 'ring2') : s)) as Place[];
export function gearFrom(items: Pick<ItemRow, 'base_id' | 'upgrade' | 'slot' | 'opts'>[]): Gear {
  const gear: Gear = {};
  for (const i of items) if (PLACES[i.slot]) gear[PLACES[i.slot]] = { base_id: i.base_id, upgrade: i.upgrade, opts: i.opts ?? '' };
  return gear;
}

export interface Derived {
  maxHp: number;
  maxMp: number;
  atkMin: number;
  atkMax: number;
  def: number;
  crit: number;
  dmgPct: number;
  absorbPct: number;
  /** Percent of extra attack speed. */
  spd: number;
  /** Chance of an exalted hit, which always does the most a weapon can and a fifth more. */
  exalted: number;
  /** Chance to stop half of a blow, and to avoid it outright. */
  block: number;
  dodge: number;
  /** Share of damage taken that the attacker takes as well. */
  thorns: number;
  /** Percent of full health and mana that each kill gives back. */
  killHp: number;
  killMp: number;
  goldPct: number;
  /** Percent of full health recovered every five seconds. */
  recover: number;
  /** Tier of a complete set, or 0, and what it adds to defence in percent. */
  set: number;
  setPct: number;
}

/** The pieces a class needs for a set. Those who wear no helmet do without it. */
export const setSlots = (cls: ClassId) => SET_SLOTS.filter((s) => s !== 'helmet' || !CLASSES[cls].bare);
/** A full set of one tier adds to defence, and more once every piece is at least +10. */
export function setBonus(gear: Gear, cls: ClassId): { set: number; setPct: number } {
  const all = setSlots(cls).map((s) => gear[s]), tier = all[0] ? ITEMS[all[0].base_id].tier : 0;
  if (!tier || !all.every((g) => g && ITEMS[g.base_id].tier === tier)) return { set: 0, setPct: 0 };
  const low = Math.min(...all.map((g) => g!.upgrade));
  return { set: tier, setPct: 6 + (low >= 11 ? 10 : low >= 10 ? 5 : 0) };
}

/** Base numbers of one piece, before anything the hero adds. */
export function pieceStats(g: GearPiece) {
  const b = ITEMS[g.base_id], o = readOpts(g.opts), m = (b.plain ? 1 : upgradeMult(g.upgrade)) * (o.ex ? EXALTED_BASE : 1), add = o.add * addStep(b.id), k = addKind(b.id);
  return {
    atkMin: (b.atkMin ?? 0) * m + (k === 'attack' ? add : 0), atkMax: (b.atkMax ?? 0) * m + (k === 'attack' ? add : 0),
    def: (b.def ?? 0) * m + (k === 'defence' ? add : 0), recover: k === 'recovery' ? add : 0,
    // Wings grow by a point for each upgrade. Rings and pendants stay as they are.
    dmgPct: b.dmgPct ? b.dmgPct + (b.plain ? 0 : g.upgrade) : 0, absorbPct: b.absorbPct ? b.absorbPct + g.upgrade : 0,
  };
}

/** The stat behind a hero's attack. The weapon in hand decides: a sword asks for strength, a staff for energy. */
export const mainStat = (cls: ClassId, gear: Gear) => CLASSES[(gear.weapon && ITEMS[gear.weapon.base_id].cls) || cls].primary;

export function derive(cls: ClassId, level: number, stats: Stats, gear: Gear): Derived {
  const c = CLASSES[cls], primary = stats[mainStat(cls, gear)];
  let atkMin = primary / 5 + 1;
  let atkMax = primary / 3 + 3;
  let def = stats.agi / 6 + level / 4;
  let dmgPct = 0, absorbPct = 0, crit = 5 + stats.agi / 15, hpPct = 0, mpPct = 0, defPct = 0, spd = 0, block = 0, recover = 0;
  let exalted = 0, dodge = 0, soft = 0, thorns = 0, killHp = 0, killMp = 0, goldPct = 0;
  for (const piece of Object.values(gear)) {
    const b = piece && ITEMS[piece.base_id];
    if (!b) continue;
    const p = pieceStats(piece), o = readOpts(piece.opts);
    atkMin += p.atkMin; atkMax += p.atkMax; def += p.def; recover += p.recover; dmgPct += p.dmgPct; absorbPct += p.absorbPct;
    hpPct += b.hpPct ?? 0; mpPct += b.mpPct ?? 0; defPct += b.defPct ?? 0; spd += b.spdPct ?? 0; block += b.block ?? 0; crit += (b.crit ?? 0) + (o.luck ? LUCK_CRIT : 0);
    if (!o.ex) continue;
    if (optSide(b.id) === 'atk') {
      const has = (bit: number) => (o.ex & bit) !== 0, e = EX.atk;
      if (has(e.edge)) exalted += EX_VALUE.edge;
      if (has(e.level)) { atkMin += level / EX_VALUE.level; atkMax += level / EX_VALUE.level; }
      if (has(e.dmg)) dmgPct += EX_VALUE.dmg;
      if (has(e.speed)) spd += EX_VALUE.speed;
      if (has(e.life)) killHp += EX_VALUE.life;
      if (has(e.mana)) killMp += EX_VALUE.mana;
    } else {
      const has = (bit: number) => (o.ex & bit) !== 0, e = EX.def;
      if (has(e.hp)) hpPct += EX_VALUE.hp;
      if (has(e.mp)) mpPct += EX_VALUE.mp;
      if (has(e.soft)) soft += EX_VALUE.soft;
      if (has(e.thorns)) thorns += EX_VALUE.thorns;
      if (has(e.dodge)) dodge += EX_VALUE.dodge;
      if (has(e.gold)) goldPct += EX_VALUE.gold;
    }
  }
  const { set, setPct } = setBonus(gear, cls);
  return {
    maxHp: Math.round((c.hp + level * c.hpPerLevel + stats.vit * c.hpPerVit) * (1 + hpPct / 100)),
    maxMp: Math.round((c.mp + level * c.mpPerLevel + stats.ene * c.mpPerEne) * (1 + mpPct / 100)),
    atkMin: Math.round(atkMin),
    atkMax: Math.round(atkMax),
    def: Math.round(def * (1 + (defPct + setPct) / 100)),
    crit: Math.min(0.5, crit / 100),
    dmgPct,
    absorbPct: Math.min(65, absorbPct + soft),
    spd: Math.min(40, spd),
    exalted: Math.min(0.3, exalted / 100),
    block: Math.min(0.3, block / 100),
    dodge: Math.min(0.2, dodge / 100),
    thorns: Math.min(0.3, thorns / 100),
    killHp, killMp, goldPct, recover, set, setPct,
  };
}

export interface MobStats { hp: number; atkMin: number; atkMax: number; def: number; exp: number; gold: number }

/** By level 30 most heroes have learned something, and by 80 they fight with a full bar. Monsters of the wilds answer with more health. */
export const toughness = (level: number) => 1 + 0.3 * Math.min(1, Math.max(0, (level - 30) / 50));

/** The level of the Spire's monsters for heroes of this level. Past 100 better gear is rarer than levels are, so the Spire climbs more slowly than they do. */
export const spireLevel = (heroes: number) => Math.round(heroes <= 100 ? heroes : 100 + (heroes - 100) * 0.7);

export function mobStats(def: MobDef, level = def.level): MobStats {
  // Heroes wear five pieces of armour, so blows from deeper in the wilds land a little harder. In the lands past 140 they grow by the same step each level.
  const near = Math.min(level, 140), atk = (4 + 1.15 * near + 0.011 * near * near + 3 * (level - near)) * def.atkMult * (1 + Math.min(0.2, level / 400));
  const exp = 10 + level * 6 + level * level * 0.45;
  return {
    hp: Math.round((20 + 10 * level + 0.6 * level * level) * def.hpMult * toughness(level)),
    atkMin: Math.round(atk * 0.8),
    atkMax: Math.round(atk * 1.2),
    def: Math.round(2 + 0.9 * level + 0.003 * level * level),
    exp: Math.round(exp * (def.boss ? 25 : def.worth ?? 1)),
    gold: Math.round((6 + level * 3.2) * (def.boss ? 20 : def.worth ?? 1)),
  };
}

/** Attack against defence. Never reaches zero, so weak hits still register. */
export const mitigate = (atk: number, def: number) => Math.max(1, (atk * atk) / (atk + def));

/** Hunting far below your level pays less, but never next to nothing: the strongest heroes have outgrown every monster. */
export const expFactor = (heroLevel: number, mobLevel: number) =>
  Math.max(0.3, Math.min(1, 1 - (heroLevel - mobLevel - 15) * 0.04));
