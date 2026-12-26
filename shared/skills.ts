import type { ArmsId, ClassId } from './data';

/**
 * Every skill in the game. A hero is born with three, learns six from orbs and scrolls, borrows one from
 * a weapon that carries it, and is given one more with the second class. Five at a time go on the bar.
 */
export type SkillKind = 'self-aoe' | 'target-aoe' | 'single' | 'multi' | 'cone' | 'line' | 'dash' | 'buff' | 'blink' | 'call';
export type BuffId = 'rage' | 'shield' | 'heal' | 'vigor' | 'ward' | 'might';

export interface SkillDef {
  id: string;
  cls: ClassId;
  name: string;
  text: string;
  /** Its light, its picture and the orb that teaches it share one colour. */
  color: string;
  kind: SkillKind;
  cooldown: number;
  mana: number;
  mult: number;
  range: number;
  /** Reach of the effect. For a line, half its width. */
  radius: number;
  /** Milliseconds between the cast and the damage landing. */
  delay: number;
  /** Where a hero gets it. */
  from: 'birth' | 'lesson' | 'weapon' | 'rank';
  /** The level an orb or scroll asks for. */
  level: number;
}

type Row = [id: string, name: string, level: number, kind: SkillKind, cooldown: number, mana: number, mult: number, range: number, radius: number, delay: number, text: string];
const BOOK: Record<ClassId, Row[]> = {
  knight: [
    ['spin', 'Spinning Slash', 0, 'self-aoe', 2500, 6, 1.6, 0, 3.6, 180, 'Hits everything around you for 160% damage.'],
    ['slam', 'Ground Slam', 0, 'self-aoe', 6500, 14, 2.4, 0, 4.8, 320, '240% damage in a wide circle. Stuns for 1.2 seconds.'],
    ['rage', 'Rage', 0, 'buff', 24000, 18, 1.35, 0, 0, 0, 'Deal 35% more damage for 12 seconds.'],
    ['lunge', 'Wolf Lunge', -1, 'dash', 3500, 8, 1.9, 7, 0, 160, 'Leap to an enemy and strike for 190% damage.'],
    ['cleave', "Reaper's Arc", 10, 'cone', 3200, 9, 2, 4.4, 1.15, 200, 'A wide cut that hits everything in front of you for 200% damage.'],
    ['vigor', 'Iron Vigor', 22, 'buff', 45000, 30, 0, 0, 9, 0, 'Raises health by 15% and more with vitality, for you and allies near you. Lasts 60 seconds.'],
    ['fang', 'Rising Fang', 32, 'single', 5000, 14, 3, 2.8, 0, 220, 'An uppercut for 300% damage that stuns for one second.'],
    ['thrust', 'Grave Thrust', 45, 'single', 6000, 18, 3.6, 3.2, 0, 240, '360% damage to one enemy. Breaks its armour, so it has 30% less defence for 6 seconds.'],
    ['quake', 'Worldbreaker', 60, 'self-aoe', 9000, 28, 3.4, 0, 6.4, 420, 'Splits the ground around you for 340% damage.'],
    ['winter', 'Winterfall', 78, 'target-aoe', 8000, 30, 3, 8, 4, 340, 'Brings down a field of ice for 300% damage and slows for 3 seconds.'],
    ['tempest', "Warlord's Tempest", -2, 'self-aoe', 9000, 36, 1.2, 0, 5.6, 180, 'You become a storm of steel. Four turns of the blade, 120% damage each, to everything around you.'],
  ],
  warlock: [
    ['vortex', 'Shadow Vortex', 0, 'target-aoe', 4000, 14, 0.7, 10, 4.2, 250, 'Drags enemies together and hits three times for 70% damage.'],
    ['bolt', 'Lightning Bolt', 0, 'single', 1900, 8, 2.3, 10.5, 5, 80, '230% damage to one target, arcing to two more for half.'],
    ['shield', 'Mana Shield', 0, 'buff', 26000, 20, 0.5, 0, 0, 0, 'For 15 seconds, half of all damage drains mana instead of health.'],
    ['wave', 'Force Wave', -1, 'line', 2800, 9, 1.8, 10, 1.2, 160, 'A wall of force that rolls through a line of enemies for 180% damage.'],
    ['venom', 'Venom Cloud', 8, 'target-aoe', 6000, 12, 0.8, 10, 2.8, 260, '80% damage, then poison: another 200% over 6 seconds.'],
    ['blink', 'Blink', 18, 'blink', 7000, 15, 0, 9, 0, 0, 'Steps through the air to a spot up to 9 paces away.'],
    ['meteor', 'Falling Star', 30, 'target-aoe', 5500, 22, 3, 10.5, 3.3, 620, 'Calls down a burning rock for 300% damage.'],
    ['spirits', 'Restless Spirits', 45, 'self-aoe', 6000, 30, 0.8, 0, 7.5, 200, 'The dead fly out around you. Four waves of 80% damage, each on up to six enemies.'],
    ['inferno', 'Hellmouth', 60, 'self-aoe', 8000, 40, 3.8, 0, 5.8, 420, 'A ring of fire bursts from the ground around you for 380% damage.'],
    ['blizzard', "Winter's Wrath", 78, 'target-aoe', 10000, 45, 0.75, 10.5, 5, 300, 'Five waves of falling ice for 75% damage each. Slows everything in it.'],
    ['nova', 'Dying Star', -2, 'self-aoe', 13000, 70, 6.5, 0, 8.5, 1050, 'Gathers light for a second, then lets it go: 650% damage in a wide circle around you.'],
  ],
  ranger: [
    ['triple', 'Triple Shot', 0, 'multi', 2200, 7, 1.3, 10.5, 7, 260, 'Three arrows at up to three targets, 130% damage each.'],
    ['frost', 'Frost Arrow', 0, 'single', 4500, 11, 2.1, 11, 0, 260, '210% damage and slows the target by half for 3 seconds.'],
    ['heal', 'Healing Aura', 0, 'buff', 18000, 22, 0.35, 0, 7, 0, 'Restores 35% health over 5 seconds to you and nearby allies.'],
    ['pierce', 'Piercing Shot', -1, 'line', 3000, 8, 1.9, 11.5, 0.8, 200, 'One arrow that goes through everything in its way for 190% damage.'],
    ['ward', 'Warding Song', 10, 'buff', 40000, 22, 0, 0, 9, 0, 'Raises defence by 15% and more with energy, for you and allies near you. Lasts 60 seconds.'],
    ['might', 'Song of Might', 22, 'buff', 40000, 26, 0, 0, 9, 0, 'Raises damage by 10% and more with energy, for you and allies near you. Lasts 60 seconds.'],
    ['call', 'Call of the Wild', 30, 'call', 30000, 40, 0, 0, 0, 0, 'A beast of the snow fights at your side until it falls. It grows with your level.'],
    ['rain', 'Rain of Arrows', 42, 'target-aoe', 6500, 22, 0.75, 11, 4, 420, 'Four volleys from the sky for 75% damage each.'],
    ['fan', 'Fivefold Volley', 58, 'cone', 4500, 24, 2.1, 10, 0.62, 260, 'Five arrows in a fan, 210% damage to everything in front of you.'],
    ['moonfall', 'Moonfall Arrow', 75, 'single', 7000, 30, 3.8, 11.5, 3.2, 380, '380% damage, and half of that to everything around the target.'],
    ['flock', 'Silver Flock', -2, 'multi', 8000, 36, 1.2, 12, 9, 340, 'Six birds of light that each seek an enemy, 120% damage apiece. With fewer enemies they share them out.'],
  ],
  riftblade: [
    ['rend', 'Rift Slash', 0, 'cone', 2600, 8, 1.8, 6.4, 0.75, 190, 'Throws the edge of the blade forward for 180% damage to everything in front of you.'],
    ['brand', 'Burning Brand', 0, 'single', 5500, 14, 2.7, 2.9, 0, 220, '270% damage. Burns through armour, so the enemy has 30% less defence for 6 seconds.'],
  ],
};

const COLOR: Record<string, string> = {
  spin: '#ffd9a0', slam: '#ff9a4a', rage: '#ff4a2a', lunge: '#ffcf8a', cleave: '#ff6a3a', vigor: '#ffb84a', fang: '#fff0b8', thrust: '#ff3a3a', quake: '#ff8a2a', winter: '#9ae0ff',
  vortex: '#8a3cff', bolt: '#9ad0ff', shield: '#6a8aff', wave: '#6ad8ff', venom: '#8ae04a', blink: '#c08aff', meteor: '#ff7a2a', spirits: '#8affd8', inferno: '#ff5a1a', blizzard: '#b8e8ff',
  tempest: '#ffc46a', nova: '#a9c4ff', flock: '#d6f4ff', rend: '#4af0d0', brand: '#ff6a2a',
  triple: '#d8ff9a', frost: '#8adcff', heal: '#5dffa0', pierce: '#ffe27a', ward: '#6ab0ff', might: '#ff8a5a', call: '#c8e0f0', rain: '#b8f07a', fan: '#ffd24a', moonfall: '#dce8ff',
};
export const SKILLS: Record<string, SkillDef> = {};
/** What a Riftblade takes from the other two: a warlock's lightning, the skill of whichever weapon it holds, and six lessons. */
const BORROWED: Partial<Record<ClassId, string[]>> = { riftblade: ['bolt', 'lunge', 'wave', 'venom', 'cleave', 'meteor', 'spirits', 'inferno', 'blizzard'] };
/** The skills of each class: the three it is born with, what its weapons carry, those it can learn, and the one that comes with rank. */
export const CLASS_SKILLS = {} as Record<ClassId, SkillDef[]>;
for (const cls of Object.keys(BOOK) as ClassId[]) {
  CLASS_SKILLS[cls] = BOOK[cls].map(([id, name, level, kind, cooldown, mana, mult, range, radius, delay, text]) =>
    (SKILLS[id] = { id, cls, name, text, color: COLOR[id], kind, cooldown, mana, mult, range, radius, delay, from: level === -1 ? 'weapon' : level < 0 ? 'rank' : level ? 'lesson' : 'birth', level: Math.max(1, level) }));
}
for (const cls of Object.keys(BORROWED) as ClassId[]) CLASS_SKILLS[cls].push(...BORROWED[cls]!.map((id) => SKILLS[id]));
/** Whether a skill belongs to a class, learned or not. */
export const uses = (cls: ClassId, id: string) => CLASS_SKILLS[cls].includes(SKILLS[id]);
export const LESSONS = Object.values(SKILLS).filter((s) => s.from === 'lesson');
/** The skill that a class's weapons can carry. */
export const weaponSkill = (arms: ArmsId) => CLASS_SKILLS[arms].find((s) => s.from === 'weapon')!;
/** The skill that comes with the second class, if there is one. */
export const rankSkill = (cls: ClassId) => CLASS_SKILLS[cls].find((s) => s.from === 'rank');

/** Lessons up to this level are for sale. The rest are only found. */
export const LESSON_SHOP_LEVEL = 32;
/** The item that teaches a skill. */
export const lessonId = (skill: string) => `${SKILLS[skill].cls === 'warlock' ? 'scroll' : 'orb'}_${skill}`;

export const BUFF_MS: Record<BuffId, number> = { rage: 12_000, shield: 15_000, heal: 5000, vigor: 60_000, ward: 60_000, might: 60_000 };
/** How strong a lasting song or shout is, in percent. It grows with the caster and has a ceiling. */
export const buffPower = (id: 'vigor' | 'ward' | 'might', stats: { vit: number; ene: number }) =>
  Math.round(id === 'vigor' ? Math.min(40, 15 + stats.vit / 40) : id === 'ward' ? Math.min(45, 15 + stats.ene / 20) : Math.min(35, 10 + stats.ene / 25));

/** The least time between two skills, so that a full bar is not fired off in one breath. */
export const CAST_GAP = 420;
export const isAttack = (s: SkillDef) => s.kind !== 'buff' && s.kind !== 'blink' && s.kind !== 'call';
/** Skills that need an enemy to aim at. */
export const needsAim = (s: SkillDef) => isAttack(s) && s.kind !== 'self-aoe';

/** Three different attacks that land in a row end in a burst around the last enemy hit. Knights only. */
export const COMBO = { level: 50, window: 4000, mult: 1.5, radius: 3.4 };

// ---------------------------------------------------------------- what a hero knows

export const BAR = 5;
const list = (s: string | null | undefined) => (s ? s.split(',') : []);
/** Skills learned from lessons, as stored. The ones a hero is born with are not listed. */
export const learned = (skills: string | null | undefined, cls: ClassId) => list(skills).filter((id) => uses(cls, id) && SKILLS[id].from === 'lesson');
/** What decides which skills a hero can use. */
export interface Learned {
  skills: string | null | undefined;
  /** Whose weapon is in hand, if it carries a skill. */
  armed: ArmsId | null;
  /** Holds the second class. */
  grown: boolean;
}
/** Whether a hero can use a skill now. */
export const knows = (cls: ClassId, id: string, k: Learned) => {
  const s = SKILLS[id];
  return !!s && uses(cls, id) && (s.from === 'birth' || (s.from === 'weapon' ? k.armed === s.cls : s.from === 'rank' ? k.grown : learned(k.skills, cls).includes(id)));
};
/** The bar as stored, always five places long. A hero who never touched it has the three skills they were born with. */
export function readBar(bar: string | null | undefined, cls: ClassId): string[] {
  const out = bar ? bar.split(',') : CLASS_SKILLS[cls].filter((s) => s.from === 'birth').map((s) => s.id);
  return Array.from({ length: BAR }, (_, i) => (uses(cls, out[i]) && out.indexOf(out[i]) === i ? out[i] : ''));
}
