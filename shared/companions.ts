import { ITEMS, type GoldOffer } from './data';

/**
 * The creatures that go with a hero. One at a time is called by the token worn in its own place, and goes along
 * until it has taken more than it can bear. Then it slips away for a minute. It is never lost for good.
 */
export type MateId = 'warden' | 'spite' | 'duskmare' | 'cloudrake';
export interface Mate {
  id: MateId;
  name: string;
  /** Part of every blow against its hero that it takes on itself. */
  share: number;
  /** How much it can bear, against the full health of its hero. */
  heart: number;
  /** Carries the hero, and how much faster. */
  pace?: number;
  /** Goes where there is no ground, and takes the hero with it. */
  flies?: boolean;
  /** Part of the hero's full health it drinks when they strike. */
  toll?: number;
  /** One line for each thing it does, besides the numbers every piece of gear can have. */
  does: string[];
}

export const MATES: Record<MateId, Mate> = {
  warden: { id: 'warden', name: 'Candle Warden', share: 0.2, heart: 0.8, does: ['Takes 20% of every blow on itself'] },
  spite: { id: 'spite', name: 'Cinder Spite', share: 0, heart: 0.5, toll: 0.008, does: ['Your blows cost you a little health, but never the last of it'] },
  duskmare: { id: 'duskmare', name: 'Duskmare', share: 0, heart: 0.8, pace: 1.35, does: ['Carries you 35% faster', 'Will not go where there is no ground'] },
  cloudrake: { id: 'cloudrake', name: 'Cloudrake', share: 0.1, heart: 1.2, pace: 1.45, flies: true, does: ['Carries you 45% faster', 'Takes 10% of every blow on itself', 'Holds you up in the Firmament without wings'] },
};
/** The least of a blow that any companion feels, whether or not it spares its hero. */
export const MATE_BRUNT = 0.1;
/** How long it stays away once it has had enough, and how much of its strength it comes back with. */
export const MATE_REST_MS = 60_000;
export const MATE_BACK = 0.5;
/** Strength it gets back each second when nobody strikes, and in a town. */
export const MATE_MEND = { calm: 0.03, home: 0.2 };

export const mateItem = (id: MateId) => `mate_${id}`;
/** The companion a token calls. */
export const mateOf = (base: string | null | undefined): Mate | null => (base?.startsWith('mate_') ? MATES[base.slice(5) as MateId] ?? null : null);
/** Whether something worn keeps a hero up where there is no ground. */
export const liftsUp = (base: string) => ITEMS[base].slot === 'wings' || !!mateOf(base)?.flies;
export const flies = (worn: ({ base_id: string } | null | undefined)[]) => worn.some((p) => !!p && liftsUp(p.base_id));

/** What Perrin sells at the stable. The Cloudrake is not a matter of gold alone. */
export const STABLE: GoldOffer[] = (['warden', 'spite', 'duskmare'] as const).map((id) => {
  const b = ITEMS[mateItem(id)];
  return { sku: b.id, name: b.name, text: `Requires level ${b.level}.`, price: b.price, item: b.id, qty: 1 };
});
