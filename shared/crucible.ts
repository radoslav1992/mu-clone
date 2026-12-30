import { ITEMS, isJewel, type ClassId, type ItemRow, type JewelId, type StatId } from './data';
import { optWorth, readOpts } from './options';

/**
 * The Rift Crucible turns gear and jewels into things nobody can buy. Every work names what it is made from,
 * and most of them take spare gear on top: the more it was worth, the better the chance. The client shows
 * the odds with these rules and the server rolls against them.
 */
export type WorkId = 'weapon' | 'dusk' | 'seraph' | 'great' | 'steed' | 'fruit' | 'veil' | 'tabard';
type Piece = Pick<ItemRow, 'base_id' | 'upgrade' | 'opts'>;

export interface Work {
  id: WorkId;
  name: string;
  /** What its button says. */
  short: string;
  text: string;
  /** The piece it grows out of. It lives through a failure, but falls to +0. */
  core?: { ask: string; from: string; takes: (i: Piece) => boolean };
  /** Whether it takes spare gear, and one kind of piece that has to be among it, at least `need` times. */
  feed?: { ask?: string; must?: (i: Piece) => boolean; need?: number };
  jewels: Partial<Record<JewelId, number>>;
  /** Other things it uses up, one of each. */
  parts: string[];
  gold: number;
  /** Chance before anything is fed, and what each upgrade on the core adds. */
  base: number;
  perUp: number;
  /** Worth of gear that would add a full hundred percent. */
  full: number;
  most: number;
}

export const MAX_FED = 8;
export const RIFT_WEAPONS = ['weapon_knight_rift', 'weapon_warlock_rift', 'weapon_ranger_rift'];
/** The last pair of wings, made for the hero who stands at the crucible. */
export const GREAT_WINGS: Record<ClassId, string> = { knight: 'wings_wyrm', warlock: 'wings_soul', ranger: 'wings_moon', riftblade: 'wings_eclipse' };
export const FRUITS = Object.values(ITEMS).filter((i) => i.kind === 'fruit').map((i) => i.id);

export const WORKS: Work[] = [
  {
    id: 'weapon', name: 'Rift weapon', short: 'Weapon', text: 'An axe, a staff or a bow with a splinter of the rift in it. Any of them can become wings.',
    feed: { ask: 'At least one piece must be +4 or higher.', must: (i) => i.upgrade >= 4 },
    jewels: { jewel_rift: 1 }, parts: [], gold: 15000, base: 0, perUp: 0, full: 160000, most: 0.85,
  },
  {
    id: 'dusk', name: ITEMS.wings_dusk.name, short: 'Dusk wings', text: 'The first pair. They open the way to the Firmament.',
    core: { ask: 'a rift weapon', from: 'weapon_knight_rift', takes: (i) => RIFT_WEAPONS.includes(i.base_id) }, feed: {},
    jewels: { jewel_umbral: 1, jewel_rift: 1 }, parts: [], gold: 25000, base: 0.45, perUp: 0.04, full: 500000, most: 0.9,
  },
  {
    id: 'seraph', name: ITEMS.wings_seraph.name, short: 'Seraph wings', text: 'Twice as strong as the first pair, and needed for the last.',
    core: { ask: 'Duskfeather Wings', from: 'wings_dusk', takes: (i) => i.base_id === 'wings_dusk' }, feed: {},
    jewels: { jewel_ember: 5, jewel_umbral: 5, jewel_rift: 2 }, parts: [], gold: 150000, base: 0.4, perUp: 0.04, full: 1200000, most: 0.9,
  },
  {
    id: 'great', name: 'Great wings', short: 'Great wings', text: 'Made for your class alone, and the strongest there are.',
    core: { ask: 'Astral Seraph Wings', from: 'wings_seraph', takes: (i) => i.base_id === 'wings_seraph' },
    feed: { ask: 'At least one piece must be exalted, for level 50 or higher.', must: (i) => ITEMS[i.base_id].level >= 50 && !!readOpts(i.opts).ex },
    jewels: { jewel_umbral: 3, jewel_rift: 3 }, parts: ['feather_storm'], gold: 600000, base: 0.2, perUp: 0.04, full: 6000000, most: 0.9,
  },
  {
    id: 'steed', name: ITEMS.mate_cloudrake.name, short: 'Cloudrake', text: 'Three Duskmares go in and one creature flies out. It carries you 45% faster, and up into the Firmament.',
    core: { ask: 'Duskmare Reins', from: 'mate_duskmare', takes: (i) => i.base_id === 'mate_duskmare' },
    feed: { ask: 'Two more Duskmare Reins must go in with the first.', must: (i) => i.base_id === 'mate_duskmare', need: 2 },
    jewels: { jewel_umbral: 1, jewel_rift: 1 }, parts: [], gold: 80000, base: 0.25, perUp: 0, full: 120000, most: 0.85,
  },
  {
    id: 'fruit', name: 'Fruit of the rift', short: 'Fruit', text: 'One of four. Eating it adds 1 to 3 points to a stat for good.',
    jewels: { jewel_rift: 1, jewel_verdant: 1 }, parts: [], gold: 40000, base: 0.9, perUp: 0, full: 1, most: 0.9,
  },
  {
    id: 'veil', name: ITEMS.ticket_keep.name, short: 'Veil', text: "Opens the Widow's Keep, once. The Widow lets nobody by who does not share her grief.",
    jewels: { jewel_rift: 1 }, parts: ['part_elegy', 'part_clasp'], gold: 6000, base: 0.8, perUp: 0, full: 1, most: 0.8,
  },
  {
    id: 'tabard', name: ITEMS.ticket_muster.name, short: 'Tabard', text: 'A place in the Grey Muster, for one fight. Once it is on, nobody can tell you from the rest.',
    jewels: { jewel_rift: 1 }, parts: ['part_thread', 'part_seal'], gold: 6000, base: 0.8, perUp: 0, full: 1, most: 0.8,
  },
];
export const WORK = Object.fromEntries(WORKS.map((w) => [w.id, w])) as Record<WorkId, Work>;

/** What a piece is worth to the crucible. */
export const feedWorth = (i: Piece) => ITEMS[i.base_id].price * (1 + i.upgrade * 0.25) * optWorth(i.opts);
export const canFeed = (i: Piece) => ITEMS[i.base_id].kind === 'gear';
export const chanceOf = (w: Work, core: Piece | undefined, fed: Piece[]) =>
  Math.min(w.most, w.base + (core?.upgrade ?? 0) * w.perUp + fed.reduce((n, i) => n + feedWorth(i), 0) / w.full);

/** Why the crucible will not take this yet, or null. Jewels, parts and gold are counted apart. */
export function workProblem(w: Work, core: Piece | undefined, fed: Piece[]): string | null {
  if (w.core && !core) return `Put ${w.core.ask} in first.`;
  if (core && !w.core?.takes(core)) return `${ITEMS[core.base_id].name} cannot become that.`;
  if (fed.length && !w.feed) return 'This work takes no gear.';
  if (fed.length > MAX_FED) return `The crucible takes ${MAX_FED} pieces at a time.`;
  if (fed.some((i) => !canFeed(i))) return 'Only gear can be fed to the crucible.';
  return w.feed?.must && fed.filter(w.feed.must).length < (w.feed.need ?? 1) ? w.feed.ask! : null;
}
const MADE: Partial<Record<WorkId, string>> = { dusk: 'wings_dusk', seraph: 'wings_seraph', steed: 'mate_cloudrake', veil: 'ticket_keep', tabard: 'ticket_muster' };
/** What a work turns out, when that is known beforehand. */
export const makes = (w: Work, cls: ClassId): string | null => (w.id === 'great' ? GREAT_WINGS[cls] : MADE[w.id] ?? null);
/** What is used up apart from gear, as it lies in the bag. */
export const isPart = (id: string) => isJewel(id) || ITEMS[id].kind === 'part';

// ---------------------------------------------------------------- fruit

/** How many points a hero of this level can hold from fruit. Points eaten earlier stay after an ascension. */
export const fruitCap = (level: number) => 10 + Math.floor(level * 0.3);
/** Chance of one, two and three points. */
export const FRUIT_ODDS = [0.5, 0.35, 0.15];
export const STAT_WORD: Record<StatId, string> = { str: 'strength', agi: 'agility', vit: 'vitality', ene: 'energy' };
