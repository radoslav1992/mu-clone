import { ITEMS, type ItemRow } from './data';
import { readOpts } from './options';
import { resolve, type Vec, type Zone } from './world';

/** Rules for stalls that players keep themselves. The server decides with these numbers and the client shows them. */
export const STALL_LEVEL = 6;
/** How many pieces or stacks fit on one stall. */
export const STALL_GOODS = 24;
export const SIGN_MIN = 3;
export const SIGN_MAX = 24;
export const PRICE_MAX = 2_000_000_000;
/** How close a buyer has to be. Beyond this the goods are out of sight. */
export const LOOK_LEASH = 14;
/** How many of the goods lie on the counter for everyone to see. */
export const ON_SHOW = 5;
/** A stall waits this long for a keeper who lost the connection. */
export const STALL_KEPT_MS = 5 * 60_000;
/** Which way a keeper faces, and where the counter stands from them. */
export const STALL_FACING = Math.PI / 4;
const COUNTER = 0.42, ROOM = 1.3, GAP = 3.5;

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** What stands in the way of a stall in this place, or null when it fits. */
export function stallTrouble(zone: Zone, at: Vec, others: Vec[]): string | null {
  if (zone.id !== 'haven') return 'The market is in Haven Citadel. Keep your stall there.';
  if (others.some((o) => dist(o, at) < GAP)) return 'Another stall is too close. Take a few steps away from it.';
  const npc = zone.npcs.find((n) => dist(n, at) < 3.4), gate = zone.portals.find((p) => dist(p, at) < 6);
  if (npc) return `You would block the way to ${npc.name}. Take a few steps.`;
  if (gate) return `You would block the gate to ${gate.name}. Take a few steps.`;
  if (dist(zone.spawn, at) < 4.5) return 'This is where travellers arrive. Take a few steps.';
  const mid = { x: at.x + COUNTER, z: at.z + COUNTER }, free = { ...mid };
  resolve(zone, free, ROOM);
  return dist(mid, free) > 0.01 ? 'There is no room for a counter here. Find a clearer spot.' : null;
}

export const isPrice = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= PRICE_MAX;

/** Large sums are easy to misread by a digit, so each size of price has a colour of its own. */
export const priceColor = (g: number) => (g >= 100_000_000 ? '#ff7a6a' : g >= 10_000_000 ? '#ffb43c' : g >= 1_000_000 ? '#a8e07a' : g >= 100_000 ? '#8fc4ff' : '#ece2cc');

/** The goods that catch the eye go to the front of the counter. */
export const showy = (i: Pick<ItemRow, 'base_id' | 'upgrade'> & { opts?: string }, price: number) =>
  price + (readOpts(i.opts).ex ? 1e10 : 0) + (ITEMS[i.base_id].slot === 'wings' ? 2e10 : 0);
