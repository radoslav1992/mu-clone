import { ITEMS } from './data';
import { weaponSkill } from './skills';

/**
 * What a piece of gear can carry besides its upgrade level. It is stored and sent as a short string, so two
 * pieces are the same exactly when their strings are: `L` for luck, `S` for a weapon that carries a skill,
 * `a3` for bonus level 3, and `x` with the exalted options as hexadecimal bits. An ordinary piece has an empty string.
 */
export interface Opts { luck: boolean; skill: boolean; add: number; ex: number }

export const ADD_MAX = 4;
export const LUCK_CRIT = 3;
/** Added to the chance of any upgrade that can fail. */
export const LUCK_FORGE = 0.2;
/** Exalted pieces are made better to begin with. */
export const EXALTED_BASE = 1.15;

const seen = new Map<string, Opts>();
export function readOpts(s: string | null | undefined): Opts {
  const key = s ?? '';
  let o = seen.get(key);
  if (!o) {
    const m = /^(L?)(S?)(?:a([1-9]))?(?:x([0-9a-f]{1,2}))?$/.exec(key);
    o = { luck: !!m?.[1], skill: !!m?.[2], add: Math.min(ADD_MAX, Number(m?.[3] ?? 0)), ex: parseInt(m?.[4] ?? '0', 16) & 63 };
    if (seen.size < 5000) seen.set(key, o);
  }
  return o;
}
export const writeOpts = (o: Opts) => `${o.luck ? 'L' : ''}${o.skill ? 'S' : ''}${o.add ? `a${o.add}` : ''}${o.ex ? `x${o.ex.toString(16)}` : ''}`;

export const EX = {
  /** For weapons, off-hands that strike, and pendants. */
  atk: { edge: 1, level: 2, dmg: 4, speed: 8, life: 16, mana: 32 },
  /** For armour, shields and rings. */
  def: { hp: 1, mp: 2, soft: 4, thorns: 8, dodge: 16, gold: 32 },
} as const;
export const EX_VALUE = { edge: 10, level: 5, dmg: 3, speed: 6, life: 4, mana: 4, hp: 4, mp: 4, soft: 3, thorns: 5, dodge: 3, gold: 15 };

const TEXT: Record<'atk' | 'def', string[]> = {
  atk: [
    `${EX_VALUE.edge}% chance of an exalted hit`, `Attack +1 for every ${EX_VALUE.level} levels`, `Damage +${EX_VALUE.dmg}%`,
    `Attack speed +${EX_VALUE.speed}%`, `Each kill restores ${EX_VALUE.life}% health`, `Each kill restores ${EX_VALUE.mana}% mana`,
  ],
  def: [
    `Health +${EX_VALUE.hp}%`, `Mana +${EX_VALUE.mp}%`, `Damage taken -${EX_VALUE.soft}%`,
    `Returns ${EX_VALUE.thorns}% of damage taken`, `${EX_VALUE.dodge}% chance to dodge`, `Gold from monsters +${EX_VALUE.gold}%`,
  ],
};

/** Whether a piece takes the options that hurt or the ones that protect. */
export function optSide(baseId: string): 'atk' | 'def' {
  const b = ITEMS[baseId];
  return b.slot === 'weapon' || b.slot === 'pendant' || (b.slot === 'offhand' && !b.def) ? 'atk' : 'def';
}

export type AddKind = 'attack' | 'defence' | 'recovery';
export function addKind(baseId: string): AddKind {
  const b = ITEMS[baseId];
  if (b.slot === 'ring' || b.slot === 'pendant') return 'recovery';
  return b.slot === 'weapon' || b.slot === 'wings' || (b.slot === 'offhand' && !b.def) ? 'attack' : 'defence';
}
/** How much one level of the bonus is worth on this piece. Recovery is percent of full health every five seconds. */
export function addStep(baseId: string) {
  const b = ITEMS[baseId], k = addKind(baseId);
  return k === 'recovery' ? 1 : k === 'attack' ? (b.slot === 'offhand' ? 1 + b.tier : 1 + b.tier * 2) : b.tier;
}

/** All gear can carry options but companions, which are born with them or not. */
export const takesOpts = (baseId: string) => ITEMS[baseId].kind === 'gear' && ITEMS[baseId].slot !== 'companion';

/** One line for each option, in the order they are shown. */
export function optLines(baseId: string, opts: string | null | undefined): { kind: 'skill' | 'luck' | 'add' | 'ex'; text: string }[] {
  const o = readOpts(opts), out: { kind: 'skill' | 'luck' | 'add' | 'ex'; text: string }[] = [], cls = ITEMS[baseId].cls;
  if (o.skill && cls) out.push({ kind: 'skill', text: `Skill: ${weaponSkill(cls).name}` });
  if (o.luck) out.push({ kind: 'luck', text: `Luck: critical chance +${LUCK_CRIT}%${ITEMS[baseId].plain ? '' : `, upgrades +${Math.round(LUCK_FORGE * 100)}%`}` });
  if (o.add) {
    const n = addStep(baseId) * o.add, k = addKind(baseId);
    out.push({ kind: 'add', text: k === 'recovery' ? `Bonus: recovers ${n}% health every 5 seconds` : `Bonus: ${k} +${n}` });
  }
  TEXT[optSide(baseId)].forEach((text, i) => { if (o.ex & (1 << i)) out.push({ kind: 'ex', text }); });
  return out;
}

/** The colour of everything exalted. */
export const EXALTED = '#7dffb0';
export const pieceName = (id: string, upgrade: number, opts?: string) => `${readOpts(opts).ex ? 'Exalted ' : ''}${ITEMS[id].name}${upgrade ? ` +${upgrade}` : ''}`;

/** What the options add to a price. */
export function optWorth(opts: string | null | undefined) {
  const o = readOpts(opts);
  let n = 0;
  for (let b = o.ex; b; b >>= 1) n += b & 1;
  return (o.luck ? 1.4 : 1) * (o.skill ? 1.4 : 1) * (1 + o.add * 0.3) * (1 + n * 2);
}
