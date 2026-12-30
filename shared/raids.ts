import { MOBS } from './data';
import { ZONES, sameFloor, type Vec, type ZoneId } from './world';

/**
 * Raids run by the clock, so every land and every screen agrees on them without asking anyone.
 * The Gilded Host marches on three lands at a time, and between its marches a red wyrm hunts over two.
 */
export type RaidKind = 'host' | 'wyrm';
export interface Raid { n: number; kind: RaidKind; lands: ZoneId[]; open: boolean; from: number; until: number }
export const RAID_NAME: Record<RaidKind, string> = { host: 'The Gilded Host', wyrm: 'Scaurn the Red Raider' };

const LOW: ZoneId[] = ['ashen', 'grove', 'rime'], MID: ZoneId[] = ['gaol', 'barrow', 'deep'], HIGH: ZoneId[] = ['sands', 'sky'];

/** The raid that is under way, or else the next one. Null when raids are turned off. */
export function raidAt(now: number, periodMs: number, openMs: number): Raid | null {
  if (periodMs <= 0) return null;
  let n = Math.floor(now / periodMs);
  const open = now - n * periodMs < openMs;
  if (!open) n++;
  const k = n >> 1, kind: RaidKind = n % 2 ? 'wyrm' : 'host', from = n * periodMs;
  // A wyrm needs sky over it, so it stays out of tombs, towers and the sea.
  const lands = kind === 'host' ? [LOW[k % 3], MID[k % 3], HIGH[k % 2]] : [LOW[k % 3], HIGH[k % 2]];
  return { n, kind, lands, open, from, until: from + openMs };
}

/** Who marches on a land: six of the ranks and the captain who leads them. */
export const HOSTS: Partial<Record<ZoneId, { men: string; lead: string }>> = {
  grove: { men: 'gilt_mosswolf', lead: 'gilt_treant' },
  ashen: { men: 'gilt_goblin', lead: 'gilt_reaver' },
  rime: { men: 'gilt_frostmane', lead: 'gilt_golem' },
  gaol: { men: 'gilt_brute', lead: 'gilt_magus' },
  barrow: { men: 'gilt_crypt', lead: 'gilt_revenant' },
  deep: { men: 'gilt_tide', lead: 'gilt_naga' },
  sands: { men: 'gilt_duelist', lead: 'gilt_emperor' },
  sky: { men: 'gilt_star', lead: 'gilt_drake' },
};
export const HOST_MEN = 6;
/** How strong the wyrm is over each land it hunts. */
export const WYRM = 'scaurn', WYRM_LEVEL: Partial<Record<ZoneId, number>> = { grove: 36, ashen: 46, rime: 58, sands: 270, sky: 360 };

/** The camps a host marches between: those of its own kin, which are the ones for heroes of its strength. */
export function marchRoute(id: ZoneId): Vec[] {
  const z = ZONES[id], host = HOSTS[id]!, kin = [MOBS[host.men].model + MOBS[host.men].level, MOBS[host.lead].model + MOBS[host.lead].level];
  const camps = z.camps.filter((c) => kin.includes(MOBS[c.mob].model + MOBS[c.mob].level)), first = camps[0];
  // In a tower it keeps to one floor, and walks all of it if its kin have only one camp there. Everywhere else it goes round the land the short way.
  const own = camps.filter((c) => sameFloor(z, c, first)), here = (own.length > 1 ? own : z.camps.filter((c) => sameFloor(z, c, first)))
    .filter((c, i, all) => all.findIndex((o) => Math.hypot(o.x - c.x, o.z - c.z) < 6) === i).map(({ x, z: at }) => ({ x, z: at }));
  return here.sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
}
/** Every land a raid can come to, in words. */
export const raidPlaces = (lands: ZoneId[]) => {
  const n = lands.map((l) => ZONES[l].name);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0];
};
