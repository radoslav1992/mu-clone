import { ARMS, CLASSES, ITEMS, TIER_LEVEL, isSold, suits, type ClassId } from '../shared/data';
import { STABLE } from '../shared/companions';
import { takesOpts, writeOpts } from '../shared/options';
import type { CasketResult } from '../shared/protocol';
import { secureRandom } from './http';

/** What a fallen monster leaves behind. Every roll that is worth something uses the secure generator. */

/** How often each place on the body turns up, out of 100. */
const SHARES: [slot: string, share: number][] = [['weapon', 22], ['offhand', 9], ['armor', 13], ['pants', 13], ['helmet', 13], ['gloves', 13], ['boots', 13], ['jewellery', 4]];
const JEWELLERY = Object.values(ITEMS).filter((i) => i.slot === 'ring' || i.slot === 'pendant').sort((a, b) => b.level - a.level);

function rollOpts(base: string, exalted: number) {
  if (!takesOpts(base)) return '';
  const a = secureRandom();
  let ex = 0;
  if (secureRandom() < exalted) {
    // One option, sometimes two, rarely three.
    const r = secureRandom();
    for (let left = r < 0.76 ? 1 : r < 0.97 ? 2 : 3; left > 0; ) {
      const bit = 1 << Math.floor(secureRandom() * 6);
      if (!(ex & bit)) { ex |= bit; left--; }
    }
  }
  return writeOpts({ luck: secureRandom() < 0.22, skill: ITEMS[base].slot === 'weapon' && (ex > 0 || secureRandom() < 0.35), add: a < 0.72 ? 0 : a < 0.9 ? 1 : a < 0.98 ? 2 : 3, ex });
}

/** A piece fit for a monster's level, more often than not for the hero it belongs to. */
export function rollGear(level: number, cls: ClassId, exalted: number, best: boolean): { base: string; up: number; opts: string } {
  let tier = 1;
  TIER_LEVEL.forEach((l, i) => { if (level + 5 >= l) tier = i + 1; });
  if (!best && tier > 1 && secureRandom() < 0.35) tier--;
  const own = secureRandom() < 0.6 ? CLASSES[cls].arms : ARMS, who = own[Math.floor(secureRandom() * own.length)];
  let at = secureRandom() * 100, slot = SHARES.find(([, n]) => (at -= n) < 0)?.[0] ?? 'weapon';
  if (slot === 'jewellery') {
    const near = JEWELLERY.filter((i) => i.level <= level + 5).slice(0, 4);
    if (near.length) {
      const base = near[Math.floor(secureRandom() * near.length)].id;
      return { base, up: 0, opts: rollOpts(base, exalted) };
    }
    slot = 'gloves';
  }
  const base = slot === 'weapon' || slot === 'offhand' ? `${slot}_${who}_${tier}` : `${slot}_${tier}`, r = secureRandom();
  return { base, up: r < 0.6 ? 0 : r < 0.85 ? 1 : r < 0.95 ? 2 : 3, opts: rollOpts(base, exalted) };
}

const LESSONS = Object.values(ITEMS).filter((i) => i.kind === 'lesson').sort((a, b) => b.level - a.level);
/** An orb or scroll a monster of this level can carry. The ones nobody sells come up more often. */
export function rollLesson(level: number, cls: ClassId): string | null {
  const own = secureRandom() < 0.6, near = LESSONS.filter((i) => i.level <= level + 5 && (!own || suits(cls, i))).slice(0, own ? 3 : 9);
  if (!near.length) return null;
  const weight = (i: (typeof near)[number]) => (isSold(i) ? 1 : 3);
  let at = secureRandom() * near.reduce((n, i) => n + weight(i), 0);
  return (near.find((i) => (at -= weight(i)) < 0) ?? near[0]).id;
}

/** Creatures without a master follow whoever freed them. Now and then one of them is worth keeping. */
export function rollMate(level: number, boss: boolean): string | null {
  if (secureRandom() >= (boss ? 0.1 : 0.0035)) return null;
  const near = STABLE.map((o) => o.item!).filter((id) => ITEMS[id].level <= level);
  return near.length ? near[Math.floor(secureRandom() * near.length)] : null;
}

const HOARD: [jewel: string, weight: number, most: number][] = [['jewel_ember', 36, 4], ['jewel_umbral', 26, 3], ['jewel_rift', 15, 2], ['jewel_vital', 15, 2], ['jewel_verdant', 8, 1]];
/** What a casket holds: a good piece half the time, otherwise jewels, or a heap of gold. */
export function rollCasket(level: number, cls: ClassId): CasketResult {
  const r = secureRandom();
  if (r < 0.5) {
    const p = rollGear(level, cls, 0.3, true);
    return { b: p.base, up: ITEMS[p.base].plain ? 0 : p.up + 1, op: p.opts, q: 1 };
  }
  if (r < 0.85) {
    // The finest caskets hide a feather now and then, for those who cannot reach the sky yet.
    if (level >= 200 && secureRandom() < 0.1) return { b: 'feather_storm', up: 0, op: '', q: 1 };
    let at = secureRandom() * 100;
    const [b, , most] = HOARD.find(([, w]) => (at -= w) < 0) ?? HOARD[0];
    return { b, up: 0, op: '', q: 1 + Math.floor(secureRandom() * most) };
  }
  return { up: 0, op: '', q: Math.round((6 + level * 3.2) * (40 + secureRandom() * 60)) };
}
