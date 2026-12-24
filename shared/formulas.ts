import { CLASSES, ITEMS, type ClassId, type MobDef, type Stats } from './data';

/** Experience needed to go from `level` to the next one. */
export const expToNext = (level: number) => Math.round(60 + 45 * level + 7 * level ** 2.35);

/** Gear strength multiplier. Each step past +6 is worth noticeably more. */
export const upgradeMult = (up: number) => 1 + up * 0.08 + Math.max(0, up - 6) * 0.05;

export interface GearPiece { base_id: string; upgrade: number }
export type Gear = Partial<Record<'helmet' | 'armor' | 'weapon' | 'wings', GearPiece | null>>;

export interface Derived {
  maxHp: number;
  maxMp: number;
  atkMin: number;
  atkMax: number;
  def: number;
  crit: number;
  dmgPct: number;
  absorbPct: number;
}

export function derive(cls: ClassId, level: number, stats: Stats, gear: Gear): Derived {
  const c = CLASSES[cls];
  const primary = stats[c.primary];
  let atkMin = primary / 5 + 1;
  let atkMax = primary / 3 + 3;
  let def = stats.agi / 6 + level / 4;
  let dmgPct = 0;
  let absorbPct = 0;
  for (const piece of Object.values(gear)) {
    if (!piece) continue;
    const b = ITEMS[piece.base_id];
    if (!b) continue;
    const m = upgradeMult(piece.upgrade);
    atkMin += (b.atkMin ?? 0) * m;
    atkMax += (b.atkMax ?? 0) * m;
    def += (b.def ?? 0) * m;
    if (b.dmgPct) dmgPct += b.dmgPct + piece.upgrade;
    if (b.absorbPct) absorbPct += b.absorbPct + piece.upgrade;
  }
  return {
    maxHp: Math.round(c.hp + level * c.hpPerLevel + stats.vit * c.hpPerVit),
    maxMp: Math.round(c.mp + level * c.mpPerLevel + stats.ene * c.mpPerEne),
    atkMin: Math.round(atkMin),
    atkMax: Math.round(atkMax),
    def: Math.round(def),
    crit: Math.min(0.4, 0.05 + stats.agi / 1500),
    dmgPct,
    absorbPct: Math.min(60, absorbPct),
  };
}

export interface MobStats { hp: number; atkMin: number; atkMax: number; def: number; exp: number; gold: number }

export function mobStats(def: MobDef, level = def.level): MobStats {
  const atk = (4 + 1.15 * level + 0.011 * level * level) * def.atkMult;
  const exp = 10 + level * 6 + level * level * 0.45;
  return {
    hp: Math.round((20 + 10 * level + 0.6 * level * level) * def.hpMult),
    atkMin: Math.round(atk * 0.8),
    atkMax: Math.round(atk * 1.2),
    def: Math.round(2 + 0.9 * level + 0.003 * level * level),
    exp: Math.round(exp * (def.boss ? 25 : 1)),
    gold: Math.round((6 + level * 3.2) * (def.boss ? 20 : 1)),
  };
}

/** Attack against defence. Never reaches zero, so weak hits still register. */
export const mitigate = (atk: number, def: number) => Math.max(1, (atk * atk) / (atk + def));

/** Hunting far below your level pays less. */
export const expFactor = (heroLevel: number, mobLevel: number) =>
  Math.max(0.1, Math.min(1, 1 - (heroLevel - mobLevel - 15) * 0.04));
