import { CLASSES, type ClassId } from './data';

/**
 * Sister Averil's trials. A hero brings her what she asks for, one trial after another. The second makes
 * them more than they were, and the third lets them grow faster. What they earn outlasts an ascension.
 */
export interface Trial {
  level: number;
  gold: number;
  title: string;
  /** What she says when a hero can begin. */
  ask: string;
  /** Stat points that stay for good. */
  points: number;
  gives: string;
}
export const TRIALS: Trial[] = [
  { level: 80, gold: 20_000, title: 'The sealed writ', points: 10, ask: 'The old orders swore their heroes by letter. The dead carry those letters still. Bring me one with its seal unbroken.', gives: '10 stat points.' },
  { level: 100, gold: 60_000, title: 'What was broken', points: 40, ask: 'Somebody held your place before you, and fell. Bring me what they dropped, and I will say your new name.', gives: '40 stat points, a new class and its skill.' },
  { level: 150, gold: 150_000, title: 'Two crowns', points: 50, ask: 'Morgrath and Ysmira both swore here once. Bring me a piece of each, and they will have sworn to you.', gives: '50 stat points, and 1 more for every level from then on.' },
];
/** The trial that brings the second class, and the one that brings more points for each level. */
const GROWN = 2, RENOWNED = 3;

/** Riftblades swear to nobody. They already are what they will be. */
export const canSwear = (cls: ClassId) => !!CLASSES[cls].grown;
export const isGrown = (cls: ClassId, trial: number) => canSwear(cls) && trial >= GROWN;
export const className = (cls: ClassId, grown: boolean | number | undefined) => (grown && CLASSES[cls].grown) || CLASSES[cls].name;
export const pointsPerLevel = (cls: ClassId, trial: number) => CLASSES[cls].points + (canSwear(cls) && trial >= RENOWNED ? 1 : 0);

/** The proof a trial asks for. */
export const proofs = (cls: ClassId, trial: number): string[] => (!canSwear(cls) ? [] : [['token_writ'], [`token_${cls}`], ['token_crown', 'token_heart']][trial] ?? []);
/** The trial a hero is on, or null when there is none left for them. */
export const trialOf = (cls: ClassId, trial: number): Trial | null => (canSwear(cls) && TRIALS[trial]) || null;

/** Who carries the proof: a lord always, and other monsters from a certain level on now and then. */
export const BEARERS: Record<string, { mob?: string; level?: number; chance: number; text: string }> = {
  token_writ: { level: 65, chance: 0.05, text: 'Monsters from level 65 on carry them.' },
  token_knight: { level: 70, chance: 0.03, text: 'Monsters from level 70 on may have kept it.' },
  token_warlock: { level: 70, chance: 0.03, text: 'Monsters from level 70 on may have kept it.' },
  token_ranger: { level: 70, chance: 0.03, text: 'Monsters from level 70 on may have kept it.' },
  token_crown: { mob: 'morgrath', chance: 1, text: 'Morgrath the Ashen Tyrant wears it.' },
  token_heart: { mob: 'ysmira', chance: 1, text: 'It beats in Ysmira the Pale Queen.' },
};
