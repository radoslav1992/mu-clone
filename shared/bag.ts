import { BAG_COLS, CLASSES, EQUIP_SLOTS, ITEMS, isJewel, suits, usersOf, type ClassId, type ItemRow } from './data';

/**
 * How pieces lie in a bag or vault. Each covers a block of squares, and its slot is the top-left one.
 * The server decides with these rules and the client shows with them where a piece will land.
 */
export type Loc = ItemRow['location'];
type Piece = Pick<ItemRow, 'id' | 'base_id' | 'slot'>;
export interface Rows { bag: number; vault: number }
export interface Wearer { class: ClassId; level: number; resets: number }

export const sizeOf = (base: string) => ITEMS[base].size;
export const colOf = (slot: number) => slot % BAG_COLS;
export const rowOf = (slot: number) => Math.floor(slot / BAG_COLS);

const inside = (base: string, slot: number, rows: number) => {
  const [w, h] = sizeOf(base);
  return slot >= 0 && colOf(slot) + w <= BAG_COLS && rowOf(slot) + h <= rows;
};
/** Pieces that a block of this size would lie on top of. */
function under<T extends Piece>(items: T[], base: string, slot: number): T[] {
  const [w, h] = sizeOf(base), c = colOf(slot), r = rowOf(slot);
  return items.filter((i) => {
    const [iw, ih] = sizeOf(i.base_id), ic = colOf(i.slot), ir = rowOf(i.slot);
    return c < ic + iw && ic < c + w && r < ir + ih && ir < r + h;
  });
}
const fits = (items: Piece[], base: string, slot: number, rows: number) => inside(base, slot, rows) && !under(items, base, slot).length;

/** The first place a piece fits, reading left to right and top to bottom, or -1. */
export function findRoom(items: Piece[], base: string, rows: number) {
  for (let s = 0; s < rows * BAG_COLS; s++) if (fits(items, base, s, rows)) return s;
  return -1;
}

/** Rows needed to show everything, counting pieces left below the last usable row. */
export const rowsUsed = (items: Piece[]) => items.reduce((m, i) => Math.max(m, rowOf(i.slot) + sizeOf(i.base_id)[1]), 0);

/** True when nothing overlaps or hangs over the side. */
export const isSound = (items: Piece[]) => items.every((i) => inside(i.base_id, i.slot, Infinity) && under(items, i.base_id, i.slot).length === 1);

const KINDS = Object.keys(ITEMS);
/** What to lay down first. No single order suits every bag, so each is tried and the shortest result wins. */
const ORDERS: ((w: number, h: number) => number)[] = [(w, h) => w * h, (w, h) => h * 10 + w, (w, h) => w * 10 + h];

/** Packs pieces from the top, with pieces of a kind side by side. What does not fit goes below the last row, so nothing is ever lost. */
export function pack<T extends Piece>(items: T[]): T[] {
  let best: T[] | null = null;
  for (const weight of ORDERS) {
    const of = (i: T) => weight(...sizeOf(i.base_id)), out: T[] = [];
    for (const i of [...items].sort((a, b) => of(b) - of(a) || KINDS.indexOf(a.base_id) - KINDS.indexOf(b.base_id) || a.slot - b.slot)) out.push({ ...i, slot: findRoom(out, i.base_id, 999) });
    if (!best || rowsUsed(out) < rowsUsed(best)) best = out;
  }
  return best!;
}

/** A neater bag or vault: one stack for each jewel, and everything packed from the top. Null when there is nothing to gain. */
export function planTidy(items: ItemRow[]): ItemRow[] | null {
  const left: ItemRow[] = [];
  for (const i of items) {
    const n = isJewel(i.base_id) ? left.findIndex((k) => k.base_id === i.base_id) : -1;
    if (n < 0) left.push(i); else left[n] = { ...left[n], quantity: left[n].quantity + i.quantity };
  }
  const packed = pack(left);
  // A bag filled by hand can be tighter than anything the packer finds. It never gives up a row to be neat.
  const next = rowsUsed(packed) > rowsUsed(left) ? left : packed;
  return next.length < items.length || next.some((i) => items.find((k) => k.id === i.id)!.slot !== i.slot) ? next : null;
}

/** Why this hero cannot wear a piece in that place, or null. */
export function wearProblem(who: Wearer, base: string, slot: number): string | null {
  const b = ITEMS[base];
  if (b.kind !== 'gear' || EQUIP_SLOTS[slot] !== b.slot) return `${b.name} does not go in that slot.`;
  if (b.slot === 'helmet' && CLASSES[who.class].bare) return `A ${CLASSES[who.class].name} wears no helmet.`;
  if (!suits(who.class, b)) return `Only ${usersOf(b)} can use ${b.name}.`;
  // Ascended characters keep the right to wear what they have earned.
  return who.level < b.level && !who.resets ? `${b.name} requires level ${b.level}.` : null;
}

/** Where a piece goes when it is put on without saying where: the first free place that takes it, or else the first one. */
export function placeFor(base: string, worn: Pick<ItemRow, 'slot'>[]) {
  const first = EQUIP_SLOTS.indexOf(ITEMS[base].slot!), free = EQUIP_SLOTS.findIndex((s, i) => s === ITEMS[base].slot && !worn.some((w) => w.slot === i));
  return free < 0 ? first : free;
}

export interface Move {
  slot: number;
  /** A stack of the same jewel that takes this one in. */
  merge?: string;
  /** The piece that has to give way, and where it goes. */
  other?: { id: string; to: Loc; slot: number };
}

/** Works out what moving a piece would do, or says why it cannot be done. Without a slot, the piece finds its own place. */
export function planMove(all: ItemRow[], item: ItemRow, to: Loc, slot: number | undefined, rows: Rows, who: Wearer): Move | string {
  const name = ITEMS[item.base_id].name, at = (l: Loc) => all.filter((i) => i.location === l && i.id !== item.id);
  if (to === 'equip') {
    const worns = at('equip'), want = slot ?? placeFor(item.base_id, worns), no = wearProblem(who, item.base_id, want);
    if (no) return no;
    const worn = worns.find((i) => i.slot === want);
    if (!worn) return { slot: want };
    // Two rings changing hands.
    if (item.location === 'equip') return { slot: want, other: { id: worn.id, to: 'equip', slot: item.slot } };
    const home = settle(at(item.location), worn, item.slot, rows[item.location]);
    return home < 0 ? `Make room in your ${item.location} for ${ITEMS[worn.base_id].name} first.` : { slot: want, other: { id: worn.id, to: item.location, slot: home } };
  }
  const there = at(to);
  if (slot === undefined) {
    const stack = isJewel(item.base_id) && there.find((i) => i.base_id === item.base_id);
    if (stack) return { slot: stack.slot, merge: stack.id };
    const free = findRoom(there, item.base_id, rows[to]);
    return free < 0 ? `There is no room in your ${to} for ${name}.` : { slot: free };
  }
  if (!inside(item.base_id, slot, rows[to])) return `${name} does not fit there.`;
  const below = under(there, item.base_id, slot), o = below[0];
  if (!o) return { slot };
  if (below.length > 1) return `${name} does not fit there.`;
  if (isJewel(item.base_id) && o.base_id === item.base_id) return { slot: o.slot, merge: o.id };
  if (item.location === 'equip') {
    if (ITEMS[o.base_id].slot !== ITEMS[item.base_id].slot) return `${name} does not fit there.`;
    return wearProblem(who, o.base_id, item.slot) ?? { slot, other: { id: o.id, to: 'equip', slot: item.slot } };
  }
  // Two pieces trade places. The one giving way goes where the first came from, or as near to the top as it fits.
  const rest = at(item.location).filter((i) => i.id !== o.id);
  if (item.location === to) rest.push({ ...item, slot });
  const home = settle(rest, o, item.slot, rows[item.location]);
  return home < 0 ? `There is no room to swap ${name} with ${ITEMS[o.base_id].name}.` : { slot, other: { id: o.id, to: item.location, slot: home } };
}
const settle = (items: Piece[], i: Piece, slot: number, rows: number) => (fits(items, i.base_id, slot, rows) ? slot : findRoom(items, i.base_id, rows));

/** The list of pieces once a move is made. */
export const afterMove = (all: ItemRow[], item: ItemRow, to: Loc, m: Move): ItemRow[] =>
  m.merge
    ? all.filter((i) => i.id !== item.id).map((i) => (i.id === m.merge ? { ...i, quantity: i.quantity + item.quantity } : i))
    : all.map((i) => (i.id === item.id ? { ...i, location: to, slot: m.slot } : i.id === m.other?.id ? { ...i, location: m.other.to, slot: m.other.slot } : i));
