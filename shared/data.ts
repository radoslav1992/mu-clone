// Game rules shared by the Worker (authority) and the client (display and prediction).

import { LESSONS, LESSON_SHOP_LEVEL, lessonId, uses } from './skills';

export const MAX_LEVEL = 400;
/** From this level on a hero may ascend. Going on instead makes the next ascension worth more. */
export const ASCEND_LEVEL = 100;
/** Stat points every ascension leaves behind for good. */
export const ASCEND_BONUS_POINTS = 120;
/** What an ascension is worth on top of that, for each level above the lowest. */
export const ascendExtra = (level: number) => 2 * Math.max(0, Math.min(level, MAX_LEVEL) - ASCEND_LEVEL);
export const MAX_CHARACTERS = 5;
export const BAG_COLS = 8;
export const BAG_MAX_ROWS = 12;
/** Rows every bag has on top of the `bag_rows` column. The column starts at 4, from when each piece took a single square. */
export const BAG_EXTRA_ROWS = 4;
export const VAULT_ROWS = 15;
export const MAX_UPGRADE = 11;
export const MAX_POTIONS = 999;

// ---------------------------------------------------------------- classes

/** The classes that have weapons of their own. */
export type ArmsId = 'knight' | 'warlock' | 'ranger';
export type ClassId = ArmsId | 'riftblade';
export type StatId = 'str' | 'agi' | 'vit' | 'ene';
export type Stats = Record<StatId, number>;

export interface ClassDef {
  id: ClassId;
  name: string;
  /** What the class is called after the second trial. See trials.ts. */
  grown?: string;
  blurb: string;
  base: Stats;
  /** Stat points for each level. */
  points: number;
  /** The stat that drives its attack. A weapon from another class brings its own. */
  primary: StatId;
  /** Whose weapons and off-hands it can use. */
  arms: ArmsId[];
  /** Goes without a helmet. */
  bare?: boolean;
  hp: number;
  hpPerLevel: number;
  hpPerVit: number;
  mp: number;
  mpPerLevel: number;
  mpPerEne: number;
  range: number;
  attackMs: number;
  speed: number;
}

export const CLASSES: Record<ClassId, ClassDef> = {
  knight: {
    id: 'knight', name: 'Iron Knight', grown: 'Iron Warlord', points: 5, arms: ['knight'],
    blurb: 'Plate and greatsword. Stands in the middle of the pack and swings.',
    base: { str: 28, agi: 20, vit: 25, ene: 10 }, primary: 'str',
    hp: 60, hpPerLevel: 5, hpPerVit: 3, mp: 25, mpPerLevel: 1, mpPerEne: 1,
    range: 2.3, attackMs: 850, speed: 6.2,
  },
  warlock: {
    id: 'warlock', name: 'Arcane Warlock', grown: 'Astral Magister', points: 5, arms: ['warlock'],
    blurb: 'Fragile and far away. Burns whole camps with vortex and lightning.',
    base: { str: 15, agi: 18, vit: 16, ene: 32 }, primary: 'ene',
    hp: 45, hpPerLevel: 3, hpPerVit: 2, mp: 45, mpPerLevel: 2, mpPerEne: 2,
    range: 9, attackMs: 1000, speed: 6,
  },
  ranger: {
    id: 'ranger', name: 'Sylvan Ranger', grown: 'Moon Warden', points: 5, arms: ['ranger'],
    blurb: 'Quick bow, long reach, and a healing song for the party.',
    base: { str: 18, agi: 30, vit: 18, ene: 16 }, primary: 'agi',
    hp: 50, hpPerLevel: 4, hpPerVit: 2, mp: 35, mpPerLevel: 1, mpPerEne: 2,
    range: 9.5, attackMs: 800, speed: 6.6,
  },
  riftblade: {
    id: 'riftblade', name: 'Riftblade', points: 7, arms: ['knight', 'warlock'], bare: true,
    blurb: 'Sword or staff, steel or fire. Grows by 7 points a level and wears no helmet.',
    base: { str: 26, agi: 26, vit: 26, ene: 26 }, primary: 'str',
    hp: 55, hpPerLevel: 4, hpPerVit: 2, mp: 40, mpPerLevel: 1, mpPerEne: 2,
    range: 2.3, attackMs: 820, speed: 6.4,
  },
};
export const ARMS: ArmsId[] = ['knight', 'warlock', 'ranger'];
/** A Riftblade answers only to accounts that already have a hero of this level, or one who has ascended. */
export const RIFTBLADE_LEVEL = 100;
/** Up close with a blade, or from afar. */
export const isMelee = (cls: ClassId) => CLASSES[cls].range < 5;

export const POTION_COOLDOWN = 1500;
export const POTION_HEAL = 0.4;

// ---------------------------------------------------------------- items

export type EquipSlot = 'helmet' | 'armor' | 'weapon' | 'wings' | 'gloves' | 'pants' | 'boots' | 'offhand' | 'pendant' | 'ring' | 'companion';
/** What each place on the body takes. A place is stored by its number, so new ones go at the end. There are two for rings. */
export const EQUIP_SLOTS: EquipSlot[] = ['helmet', 'armor', 'weapon', 'wings', 'gloves', 'pants', 'boots', 'offhand', 'pendant', 'ring', 'ring', 'companion'];
/** The five pieces that make a set. */
export const SET_SLOTS = ['helmet', 'armor', 'gloves', 'pants', 'boots'] as const;
export type JewelId = 'jewel_ember' | 'jewel_umbral' | 'jewel_rift' | 'jewel_vital' | 'jewel_verdant';

export interface ItemBase {
  id: string;
  name: string;
  /** Lessons are the orbs and scrolls that teach a skill. Tokens are proof for a trial. Parts go into the crucible. */
  kind: 'gear' | 'jewel' | 'lesson' | 'token' | 'casket' | 'part' | 'fruit' | 'ticket' | 'relic';
  /** Lessons: the skill they teach. */
  skill?: string;
  /** Fruit: the stat it feeds. */
  stat?: StatId;
  slot?: EquipSlot;
  cls?: ArmsId;
  /** Made for one class and no other. */
  hero?: ClassId;
  /** Which model to draw, when it is not the one of its tier. */
  look?: number;
  tier: number;
  level: number;
  atkMin?: number;
  atkMax?: number;
  def?: number;
  /** Wings only: bonus damage and absorbed damage, in percent. */
  dmgPct?: number;
  absorbPct?: number;
  /** Shields: chance to stop half of a blow. The rest are percent bonuses. */
  block?: number;
  hpPct?: number;
  mpPct?: number;
  defPct?: number;
  spdPct?: number;
  crit?: number;
  /** Rings, pendants and companions cannot be upgraded at the forge. */
  plain?: boolean;
  price: number;
  color: string;
  /** Squares it takes up in a bag, across and down. */
  size: [w: number, h: number];
}

/** The last four tiers are never for sale. The Barrowdeep, Thalmere, the Sunscar Wastes and the Firmament each keep one. */
export const TIER_LEVEL = [1, 15, 30, 50, 75, 110, 170, 240, 310];
const TIER_PRICE = [200, 2500, 15000, 70000, 260000, 420000, 640000, 900000, 1250000];
export const TIER_COLOR = ['#9a8f80', '#c9c2ae', '#d0703a', '#7d86a8', '#a83248', '#6fb08a', '#4fb8d0', '#f0b848', '#b9a8ff'];
const ATK: [number, number][] = [[6, 11], [18, 27], [36, 50], [62, 84], [100, 135], [165, 220], [270, 350], [410, 520], [600, 745]];
const HELM_DEF = [3, 8, 15, 25, 38, 56, 82, 114, 152];
const ARMOR_DEF = [6, 15, 28, 45, 68, 99, 144, 200, 268];
const GLOVE_DEF = [2, 6, 11, 18, 28, 41, 60, 83, 111];
const PANTS_DEF = [4, 11, 21, 34, 52, 76, 111, 154, 206];
const BOOT_DEF = [2, 6, 12, 19, 30, 44, 64, 89, 119];
const SHIELD_DEF = [4, 10, 18, 30, 46, 68, 99, 137, 183], SHIELD_BLOCK = [6, 8, 10, 12, 15, 17, 19, 21, 23];
const OFF_ATK: [number, number][] = [[2, 3], [5, 8], [10, 14], [17, 24], [27, 37], [44, 59], [72, 94], [109, 139], [160, 200]], TOME_MP = [5, 8, 11, 14, 18, 21, 24, 27, 30], QUIVER_SPD = [3, 4, 5, 6, 8, 9, 10, 12, 14];

const WEAPONS: Record<ArmsId, string[]> = {
  knight: ['Rusted Cleaver', 'Gravewarden Blade', 'Cinderbrand', 'Dreadfang Greatsword', 'Worldsplitter', 'Barrow Kingsblade', 'Maw of the Deep', 'Dawnsever', 'Last Horizon'],
  warlock: ['Crooked Branch', 'Whisperwood Staff', 'Emberglass Staff', 'Voidcaller', 'Starless Scepter', 'Widowglass Crook', 'Drowned Choir', 'Zenith Rod', 'Fallen Constellation'],
  ranger: ["Hunter's Shortbow", 'Thornwood Bow', 'Ashwing Recurve', 'Nightstalker Longbow', 'Moonpiercer', 'Gravesilk Bow', 'Leviathan Rib', 'Noonfall', 'Cometstring'],
};
/** Better weapons are longer, so a good find also costs more room. */
const WEAPON_SIZE: Record<ArmsId, [number, number][]> = {
  knight: [[1, 3], [1, 3], [1, 4], [1, 4], [2, 4], [2, 4], [2, 4], [2, 4], [2, 4]],
  warlock: [[1, 3], [1, 4], [1, 4], [1, 4], [2, 4], [2, 4], [2, 4], [2, 4], [2, 4]],
  ranger: [[2, 3], [2, 3], [2, 3], [2, 4], [2, 4], [2, 4], [2, 4], [2, 4], [2, 4]],
};
const OFFHANDS: Record<ArmsId, string[]> = {
  knight: ['Splintered Buckler', 'Bonesteel Kite', 'Cinderplate Shield', 'Dreadsteel Bulwark', 'Wyrmscar Aegis', 'Tombgilt Rampart', 'Tideglass Shell', 'Sunforged Disc', 'Starwrought Ward'],
  warlock: ['Frayed Primer', 'Whisperwood Codex', 'Emberglass Grimoire', 'Voidbound Tome', 'Starless Testament', 'Widowglass Psalter', 'Choir of the Drowned', 'Zenith Canon', 'Atlas of Dead Stars'],
  ranger: ['Hide Quiver', 'Thornwood Quiver', 'Ashwing Quiver', 'Nightstalker Quiver', 'Moonpiercer Quiver', 'Gravesilk Quiver', 'Leviathan Quiver', 'Noonfall Quiver', 'Cometstring Quiver'],
};
const OFFHAND_SIZE: Record<ArmsId, [number, number]> = { knight: [2, 2], warlock: [1, 2], ranger: [1, 2] };
const HELMETS = ['Worn Cap', 'Bonesteel Helm', 'Cinderplate Helm', 'Dreadsteel Helm', 'Wyrmscar Helm', 'Tombgilt Helm', 'Tideglass Helm', 'Sunforged Helm', 'Starwrought Helm'];
const ARMORS = ['Worn Jerkin', 'Bonesteel Cuirass', 'Cinderplate Armor', 'Dreadsteel Armor', 'Wyrmscar Armor', 'Tombgilt Armor', 'Tideglass Armor', 'Sunforged Armor', 'Starwrought Armor'];
const GLOVES = ['Worn Gloves', 'Bonesteel Gauntlets', 'Cinderplate Gauntlets', 'Dreadsteel Gauntlets', 'Wyrmscar Gauntlets', 'Tombgilt Gauntlets', 'Tideglass Gauntlets', 'Sunforged Gauntlets', 'Starwrought Gauntlets'];
const PANTS = ['Worn Breeches', 'Bonesteel Tassets', 'Cinderplate Tassets', 'Dreadsteel Tassets', 'Wyrmscar Tassets', 'Tombgilt Tassets', 'Tideglass Tassets', 'Sunforged Tassets', 'Starwrought Tassets'];
const BOOTS = ['Worn Boots', 'Bonesteel Greaves', 'Cinderplate Greaves', 'Dreadsteel Greaves', 'Wyrmscar Greaves', 'Tombgilt Greaves', 'Tideglass Greaves', 'Sunforged Greaves', 'Starwrought Greaves'];
/** What a full set is called, by tier. */
export const SET_NAMES = ['Worn', 'Bonesteel', 'Cinderplate', 'Dreadsteel', 'Wyrmscar', 'Tombgilt', 'Tideglass', 'Sunforged', 'Starwrought'];

export const ITEMS: Record<string, ItemBase> = {};
const add = (i: ItemBase) => { ITEMS[i.id] = i; };

for (let t = 0; t < TIER_LEVEL.length; t++) {
  const common = { kind: 'gear' as const, tier: t + 1, level: TIER_LEVEL[t], price: TIER_PRICE[t], color: TIER_COLOR[t] };
  add({ id: `helmet_${t + 1}`, name: HELMETS[t], slot: 'helmet', def: HELM_DEF[t], size: [2, 2], ...common });
  add({ id: `armor_${t + 1}`, name: ARMORS[t], slot: 'armor', def: ARMOR_DEF[t], size: [2, 3], ...common });
  add({ id: `gloves_${t + 1}`, name: GLOVES[t], slot: 'gloves', def: GLOVE_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.7) });
  add({ id: `pants_${t + 1}`, name: PANTS[t], slot: 'pants', def: PANTS_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.9) });
  add({ id: `boots_${t + 1}`, name: BOOTS[t], slot: 'boots', def: BOOT_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.7) });
  for (const cls of ARMS) {
    add({
      id: `offhand_${cls}_${t + 1}`, name: OFFHANDS[cls][t], slot: 'offhand', cls, size: OFFHAND_SIZE[cls], ...common, price: Math.round(common.price * 0.8),
      ...(cls === 'knight' ? { def: SHIELD_DEF[t], block: SHIELD_BLOCK[t] } : { atkMin: OFF_ATK[t][0], atkMax: OFF_ATK[t][1], ...(cls === 'warlock' ? { mpPct: TOME_MP[t] } : { spdPct: QUIVER_SPD[t] }) }),
    });
    add({ id: `weapon_${cls}_${t + 1}`, name: WEAPONS[cls][t], slot: 'weapon', cls, atkMin: ATK[t][0], atkMax: ATK[t][1], size: WEAPON_SIZE[cls][t], ...common });
  }
}
add({ id: 'wings_dusk', name: 'Duskfeather Wings', kind: 'gear', slot: 'wings', tier: 3, level: 30, dmgPct: 10, absorbPct: 8, price: 60000, color: '#8a6fc0', size: [3, 2] });
add({ id: 'wings_seraph', name: 'Astral Seraph Wings', kind: 'gear', slot: 'wings', tier: 5, level: 60, dmgPct: 20, absorbPct: 16, price: 300000, color: '#d8c890', size: [4, 2] });
/** The last pair of wings is different for every class, and only the crucible makes them. */
const GREAT: [id: string, name: string, hero: ClassId, color: string][] = [
  ['wings_wyrm', 'Wyrmhide Wings', 'knight', '#e0684a'], ['wings_soul', 'Soulglass Wings', 'warlock', '#7fc8ff'],
  ['wings_moon', 'Moonveil Wings', 'ranger', '#8fe8c4'], ['wings_eclipse', 'Eclipse Wings', 'riftblade', '#ff8a4a'],
];
for (const [id, name, hero, color] of GREAT) add({ id, name, kind: 'gear', slot: 'wings', hero, tier: 7, level: 180, dmgPct: 32, absorbPct: 25, price: 1800000, color, size: [4, 3] });
/** Weapons with a splinter of the rift in them. They hit like the fifth tier and can be worn ten levels sooner. */
const RIFT_MADE: [cls: ArmsId, name: string][] = [['knight', 'Riftmaw Axe'], ['warlock', 'Riftcoil Staff'], ['ranger', 'Riftbough Bow']];
for (const [cls, name] of RIFT_MADE) add({ id: `weapon_${cls}_rift`, name, kind: 'gear', slot: 'weapon', cls, look: 10, tier: 5, level: 65, atkMin: 96, atkMax: 130, price: 160000, color: '#3fe0c0', size: [2, 4] });
const JEWELLERY: [id: string, name: string, level: number, color: string, gives: Partial<ItemBase>][] = [
  ['ring_rime', 'Ring of Rime', 12, '#8fd8ff', { hpPct: 3 }], ['ring_ember', 'Ring of Embers', 25, '#ff8a3a', { dmgPct: 3 }],
  ['ring_storm', 'Ring of Storms', 40, '#a89aff', { spdPct: 4 }], ['ring_stone', 'Ring of Stone', 55, '#c8b48a', { defPct: 5 }], ['ring_rift', 'Ring of the Rift', 70, '#4af0d0', { crit: 4 }],
  ['pendant_tide', 'Tidewater Pendant', 15, '#5aa8ff', { mpPct: 10 }], ['pendant_ash', 'Pendant of Ash', 30, '#ff7a4a', { dmgPct: 4 }],
  ['pendant_gale', 'Gale Pendant', 45, '#b8f0c0', { spdPct: 5 }], ['pendant_blood', 'Bloodstone Pendant', 60, '#e03a4a', { hpPct: 6 }], ['pendant_star', 'Pendant of the Fallen Star', 75, '#ffe49a', { dmgPct: 7 }],
];
JEWELLERY.forEach(([id, name, level, color, gives]) => add({ id, name, kind: 'gear', slot: id.startsWith('ring') ? 'ring' : 'pendant', tier: 1 + (JEWELLERY.findIndex((j) => j[0] === id) % 5), level, color, price: 1500 + level * level * 18, plain: true, size: [1, 1], ...gives }));
/** Tokens that call a companion. What each one does is in companions.ts. */
add({ id: 'mate_warden', name: 'Candle Warden', kind: 'gear', slot: 'companion', plain: true, tier: 1, level: 12, hpPct: 5, price: 9000, color: '#ffd890', size: [1, 2] });
add({ id: 'mate_spite', name: 'Cinder Spite', kind: 'gear', slot: 'companion', plain: true, tier: 2, level: 18, dmgPct: 25, price: 14000, color: '#ff6a2a', size: [1, 2] });
add({ id: 'mate_duskmare', name: 'Duskmare Reins', kind: 'gear', slot: 'companion', plain: true, tier: 3, level: 25, price: 24000, color: '#8f8ad8', size: [2, 2] });
add({ id: 'mate_cloudrake', name: 'Cloudrake Reins', kind: 'gear', slot: 'companion', plain: true, tier: 6, level: 110, dmgPct: 15, price: 400000, color: '#9ad8ff', size: [2, 2] });
add({ id: 'jewel_ember', name: 'Ember Jewel', kind: 'jewel', tier: 1, level: 1, price: 900, color: '#ff8a2a', size: [1, 1] });
add({ id: 'jewel_umbral', name: 'Umbral Jewel', kind: 'jewel', tier: 2, level: 1, price: 2400, color: '#8a5cff', size: [1, 1] });
add({ id: 'jewel_rift', name: 'Rift Jewel', kind: 'jewel', tier: 3, level: 1, price: 6000, color: '#2ee6c8', size: [1, 1] });
add({ id: 'jewel_vital', name: 'Vital Jewel', kind: 'jewel', tier: 4, level: 1, price: 4000, color: '#ff4f86', size: [1, 1] });
add({ id: 'jewel_verdant', name: 'Verdant Jewel', kind: 'jewel', tier: 5, level: 1, price: 9000, color: '#8ee04a', size: [1, 1] });
add({ id: 'feather_storm', name: 'Stormcrest Feather', kind: 'part', tier: 1, level: 1, price: 60000, color: '#9ad8ff', size: [1, 2] });
/** Two halves of each ticket, and the tickets. See events.ts. */
for (const [id, name, color] of [['part_elegy', 'Torn Elegy', '#b8a8d8'], ['part_clasp', 'Bone Clasp', '#e8dcc0'], ['part_thread', 'Grey Thread', '#a8b4c0'], ['part_seal', "Captain's Seal", '#c8a058']] as const) add({ id, name, kind: 'part', tier: 1, level: 1, price: 2400, color, size: [1, 1] });
add({ id: 'ticket_keep', name: 'Mourning Veil', kind: 'ticket', tier: 1, level: 15, price: 12000, color: '#a890e0', size: [1, 1] });
add({ id: 'ticket_muster', name: 'Grey Tabard', kind: 'ticket', tier: 1, level: 15, price: 12000, color: '#b8c4d0', size: [1, 1] });
/** Never in anyone's bag: whoever picks it up carries it in plain sight. */
add({ id: 'dawnbrand', name: 'Dawnbrand', kind: 'relic', tier: 1, level: 1, price: 0, color: '#ffd98a', size: [1, 3] });
const FRUIT: [id: string, name: string, stat: StatId, color: string][] = [
  ['fruit_str', 'Ironbark Fig', 'str', '#d8563a'], ['fruit_agi', 'Swiftleaf Plum', 'agi', '#6fd05a'], ['fruit_vit', 'Heartroot Apple', 'vit', '#f0b43c'], ['fruit_ene', 'Moonpith Pear', 'ene', '#7a9cff'],
];
for (const [id, name, stat, color] of FRUIT) add({ id, name, kind: 'fruit', stat, tier: 1, level: 1, price: 30000, color, size: [1, 1] });

/** What the trials ask for. Each lies on the ground only for heroes who still need it. */
const TOKENS: [id: string, name: string, color: string, cls?: ArmsId][] = [
  ['token_writ', 'Sealed Writ', '#e0b060'], ['token_knight', 'Broken Oathblade', '#ff9a5a', 'knight'], ['token_warlock', 'Cracked Soulglass', '#b48aff', 'warlock'],
  ['token_ranger', 'Frozen Moontear', '#9ae6ff', 'ranger'], ['token_crown', 'Shard of the Ashen Crown', '#ff7a3a'], ['token_heart', 'Heart of the Pale Queen', '#8fe0ff'],
];
for (const [id, name, color, cls] of TOKENS) add({ id, name, kind: 'token', tier: 1, level: 1, price: 400, color, cls, size: [1, 1] });

/** What raiders carry off. `level` is the strength of what is inside, whoever opens it. */
export const CASKETS: [name: string, level: number, below: number, color: string][] = [
  ['Tarnished Casket', 35, 40, '#c88a4a'], ['Silvered Casket', 75, 90, '#c8d4e8'], ['Gilded Casket', 130, 150, '#ffc84a'], ['Runed Casket', 215, 250, '#7ad8ff'], ['Starlit Casket', 340, 1e9, '#d0a8ff'],
];
CASKETS.forEach(([name, level, , color], i) => add({ id: `casket_${i + 1}`, name, kind: 'casket', tier: i + 1, level, price: 1200 + level * 60, color, size: [1, 1] }));
/** The casket a raider of this level carries. */
export const casketOf = (level: number) => `casket_${CASKETS.findIndex((c) => level < c[2]) + 1}`;

for (const s of LESSONS) add({
  id: lessonId(s.id), name: `${s.cls === 'warlock' ? 'Scroll' : 'Orb'} of ${s.name}`, kind: 'lesson', skill: s.id, cls: s.cls as ArmsId, tier: 1 + Math.floor(s.level / 20), level: s.level,
  price: 400 + Math.round((s.level * s.level * 14) / 100) * 100, color: s.color, size: s.cls === 'warlock' ? [1, 2] : [1, 1],
});

/** Whether heroes of a class can put an item to use at all. */
export const suits = (cls: ClassId, b: ItemBase) => (b.kind === 'lesson' ? uses(cls, b.skill!) : !(b.slot === 'helmet' && CLASSES[cls].bare) && (!b.cls || CLASSES[cls].arms.includes(b.cls)) && (!b.hero || b.hero === cls));
const article = (s: string) => `${/^[AEIOU]/.test(s) ? 'an' : 'a'} ${s}`;
/** The classes an item is for, as in "an Iron Knight or a Riftblade". */
export const usersOf = (b: ItemBase) => (Object.keys(CLASSES) as ClassId[]).filter((c) => suits(c, b)).map((c) => article(CLASSES[c].name)).join(' or ');
/** Pieces with an upgrade level. */
export const canTemper = (id: string) => ITEMS[id].kind === 'gear' && !ITEMS[id].plain;
export const isJewel = (id: string): id is JewelId => ITEMS[id]?.kind === 'jewel';
export const sellPrice = (baseId: string, upgrade: number, qty: number, worth = 1) =>
  Math.floor(ITEMS[baseId].price * 0.25 * (1 + upgrade * 0.25) * worth) * qty;

export interface ItemRow {
  id: string;
  base_id: string;
  location: 'bag' | 'vault' | 'equip';
  slot: number;
  upgrade: number;
  quantity: number;
  /** Luck, bonus and exalted options. See options.ts. */
  opts: string;
}

// ---------------------------------------------------------------- forge

export interface UpgradeStep {
  jewels: Partial<Record<JewelId, number>>;
  gold: number;
  chance: number;
  /** Levels lost on failure. */
  drop: number;
  /** Chance that a failure destroys the item outright. */
  breakChance: number;
}

/** UPGRADES[n] describes the attempt that takes an item from +(n-1) to +n. */
export const UPGRADES: Record<number, UpgradeStep> = {
  1: { jewels: { jewel_ember: 1 }, gold: 200, chance: 1, drop: 0, breakChance: 0 },
  2: { jewels: { jewel_ember: 1 }, gold: 400, chance: 1, drop: 0, breakChance: 0 },
  3: { jewels: { jewel_ember: 1 }, gold: 800, chance: 1, drop: 0, breakChance: 0 },
  4: { jewels: { jewel_ember: 1 }, gold: 1500, chance: 1, drop: 0, breakChance: 0 },
  5: { jewels: { jewel_ember: 2 }, gold: 2500, chance: 1, drop: 0, breakChance: 0 },
  6: { jewels: { jewel_ember: 2 }, gold: 4000, chance: 1, drop: 0, breakChance: 0 },
  7: { jewels: { jewel_umbral: 1 }, gold: 7000, chance: 0.75, drop: 1, breakChance: 0 },
  8: { jewels: { jewel_umbral: 1 }, gold: 11000, chance: 0.65, drop: 2, breakChance: 0 },
  9: { jewels: { jewel_umbral: 2 }, gold: 17000, chance: 0.55, drop: 3, breakChance: 0 },
  10: { jewels: { jewel_umbral: 2, jewel_rift: 1 }, gold: 28000, chance: 0.45, drop: 3, breakChance: 0.25 },
  11: { jewels: { jewel_umbral: 3, jewel_rift: 2 }, gold: 45000, chance: 0.35, drop: 4, breakChance: 0.5 },
};
export const CHARM_FROM = 7;
/** A Vital Jewel raises the bonus on a piece by one level. Failing takes the bonus away. */
export const ENRICH = { jewels: { jewel_vital: 1 } as Partial<Record<JewelId, number>>, gold: 5000, chance: 0.6 };

// ---------------------------------------------------------------- gold shop

export interface GoldOffer { sku: string; name: string; text: string; price: number; item?: string; potions?: 'hp' | 'mp'; qty: number }
/** Whether a piece can be bought from Mirelle, or only be found. */
export const isSold = (b: ItemBase) => b.kind === 'lesson' && b.level <= LESSON_SHOP_LEVEL;
export function goldShop(cls: ClassId): GoldOffer[] {
  const out: GoldOffer[] = [
    { sku: 'hp10', name: 'Health Potion', text: 'Ten draughts. Each restores 40% health.', price: 150, potions: 'hp', qty: 10 },
    { sku: 'mp10', name: 'Mana Potion', text: 'Ten draughts. Each restores 40% mana.', price: 150, potions: 'mp', qty: 10 },
  ];
  for (const t of [1, 2, 3]) {
    for (const id of [...CLASSES[cls].arms.flatMap((a) => [`weapon_${a}_${t}`, `offhand_${a}_${t}`]), ...['helmet', 'armor', 'gloves', 'pants', 'boots'].map((k) => `${k}_${t}`)]) {
      const b = ITEMS[id];
      if (suits(cls, b)) out.push({ sku: id, name: b.name, text: `Requires level ${b.level}.`, price: b.price, item: id, qty: 1 });
    }
  }
  for (const b of Object.values(ITEMS)) if (isSold(b) && suits(cls, b)) out.push({ sku: b.id, name: b.name, text: `Requires level ${b.level}.`, price: b.price, item: b.id, qty: 1 });
  return out;
}

// ---------------------------------------------------------------- astral shop

export interface Bundle { id: string; cents: number; shards: number; name: string }
export const BUNDLES: Bundle[] = [
  { id: 'shards_500', cents: 499, shards: 500, name: 'Handful of Shards' },
  { id: 'shards_1100', cents: 999, shards: 1100, name: 'Pouch of Shards' },
  { id: 'shards_3000', cents: 2499, shards: 3000, name: 'Coffer of Shards' },
  { id: 'shards_6500', cents: 4999, shards: 6500, name: 'Reliquary of Shards' },
];

export type AstralKind = 'charm' | 'vip' | 'pet' | 'wings' | 'aura' | 'bag';
export interface AstralItem { sku: string; name: string; text: string; price: number; kind: AstralKind; unique: boolean; color: string }
export const VIP_DAYS = 7;
export const VIP_EXP = 1.5;
export const VIP_JEWEL = 1.3;

export const ASTRAL_SHOP: AstralItem[] = [
  { sku: 'forge_charm', name: 'Forge Protection Charm', text: 'A failed upgrade from +7 to +11 costs the charm instead of your item.', price: 60, kind: 'charm', unique: false, color: '#ffb347' },
  { sku: 'vip_7d', name: 'VIP Seal, 7 days', text: '50% more experience and 30% more jewel drops on every character.', price: 300, kind: 'vip', unique: false, color: '#ffd76a' },
  { sku: 'imp_pet', name: 'Auto-Loot Imp', text: 'A floating companion that picks up gold and jewels for you.', price: 450, kind: 'pet', unique: true, color: '#ff5a4a' },
  { sku: 'bag_scroll', name: 'Inventory Expansion Scroll', text: 'Unlocks one more row of 8 squares on this character, up to 4 rows.', price: 200, kind: 'bag', unique: false, color: '#d8c39a' },
  { sku: 'skin_wings_cinder', name: 'Phoenix Cinder Wings', text: 'Wing skin made of slow fire. Worn over any wings, or none.', price: 500, kind: 'wings', unique: true, color: '#ff7a2a' },
  { sku: 'skin_wings_frost', name: 'Frostveil Wings', text: 'Wing skin of pale blue ice light.', price: 500, kind: 'wings', unique: true, color: '#7fd4ff' },
  { sku: 'skin_wings_void', name: 'Voidrend Wings', text: 'Wing skin torn out of the dark, edged in violet.', price: 650, kind: 'wings', unique: true, color: '#b26bff' },
  { sku: 'skin_aura_crimson', name: 'Crimson Sigil Aura', text: 'A blood-red rune circle turns under your feet.', price: 300, kind: 'aura', unique: true, color: '#ff3b3b' },
  { sku: 'skin_aura_azure', name: 'Azure Sigil Aura', text: 'A cold blue rune circle turns under your feet.', price: 300, kind: 'aura', unique: true, color: '#4aa8ff' },
  { sku: 'skin_aura_gold', name: 'Sovereign Sigil Aura', text: 'A gold rune circle and drifting sparks.', price: 400, kind: 'aura', unique: true, color: '#ffc94a' },
];
export const ASTRAL_BY_SKU: Record<string, AstralItem> = Object.fromEntries(ASTRAL_SHOP.map((s) => [s.sku, s]));

// ---------------------------------------------------------------- mobs

/** Spire monsters match the party's level. They fall faster than wild ones and hit harder, so waves are lost to danger and not to the clock. */
export const SPIRE_MOB = { hp: 0.5, atk: 1.35 };
/** Those who hold the Widow's Keep. They come in greater numbers, so each is a little weaker. */
export const KEEP_MOB = { hp: 0.42, atk: 1.15 };

/** Heroes against each other: how much of a blow gets through, how much harder a player hits than the muster's own dead, and the most that one blow takes from full health. */
export const RIVAL = { scale: (level: number) => 0.11 / (1 + level / 300), bot: 0.8, most: 0.1 };

export interface MobDef {
  id: string;
  name: string;
  model: 'skeleton' | 'goblin' | 'darkknight' | 'boss' | 'mane' | 'golem' | 'queen' | 'spider' | 'wraith' | 'finned' | 'naga' | 'hydra' | 'hound' | 'worm' | 'sunlord'
    | 'thornling' | 'poacher' | 'treant' | 'magus' | 'brute' | 'fiend' | 'harpy' | 'drake' | 'roc' | 'portcullis' | 'reliquary';
  level: number;
  scale: number;
  hpMult: number;
  atkMult: number;
  speed: number;
  range: number;
  attackMs: number;
  aggro: number;
  /** Colour variant index for the model. */
  skin: number;
  /** Fights from afar, with a bolt of this colour. */
  bolt?: string;
  boss?: boolean;
  /** One of the Gilded Host, plated in gold from head to foot. `lead` is its captain. */
  gilt?: 'rank' | 'lead';
  /** Has no legs and no arms: a door or a chest that has to be broken. */
  still?: boolean;
  /** How far its edge is from its middle, when that has nothing to do with its size. */
  girth?: number;
  /** How much more it pays than others of its level, in experience and gold. */
  worth?: number;
  /** Whom a lord calls when the fight turns, and what it shouts. */
  calls?: { mob: string; cry: [string, string] };
}

export const MOBS: Record<string, MobDef> = {
  rattlebone: { id: 'rattlebone', name: 'Rattlebone', model: 'skeleton', level: 2, scale: 1, hpMult: 1, atkMult: 1, speed: 2.7, range: 1.9, attackMs: 1500, aggro: 5.5, skin: 0 },
  warden: { id: 'warden', name: 'Rattlebone Warden', model: 'skeleton', level: 10, scale: 1.12, hpMult: 1, atkMult: 1, speed: 2.9, range: 2, attackMs: 1500, aggro: 6.5, skin: 1 },
  goblin: { id: 'goblin', name: 'Cinder Goblin', model: 'goblin', level: 20, scale: 0.95, hpMult: 0.9, atkMult: 1, speed: 3.8, range: 1.8, attackMs: 1200, aggro: 7.5, skin: 0 },
  reaver: { id: 'reaver', name: 'Goblin Reaver', model: 'goblin', level: 35, scale: 1.18, hpMult: 1, atkMult: 1.05, speed: 3.9, range: 1.9, attackMs: 1250, aggro: 8, skin: 1 },
  dread: { id: 'dread', name: 'Dread Knight', model: 'darkknight', level: 50, scale: 1.12, hpMult: 1.05, atkMult: 1.05, speed: 3.4, range: 2.3, attackMs: 1500, aggro: 8, skin: 0 },
  champion: { id: 'champion', name: 'Dread Champion', model: 'darkknight', level: 70, scale: 1.3, hpMult: 1.15, atkMult: 1.1, speed: 3.6, range: 2.5, attackMs: 1500, aggro: 8.5, skin: 1 },
  morgrath: { id: 'morgrath', name: 'Morgrath the Ashen Tyrant', model: 'boss', level: 85, scale: 2.1, hpMult: 12, atkMult: 1.45, speed: 3.2, range: 3.6, attackMs: 1900, aggro: 11, skin: 0, boss: true, calls: { mob: 'dread', cry: ['Up, my knights! There is one more war in you.', 'Ashes, rise. Burn with me.'] } },
  rimeling: { id: 'rimeling', name: 'Rimeling', model: 'goblin', level: 15, scale: 0.92, hpMult: 0.95, atkMult: 1, speed: 3.6, range: 1.8, attackMs: 1250, aggro: 7, skin: 2 },
  frostmane: { id: 'frostmane', name: 'Frostmane', model: 'mane', level: 28, scale: 1.12, hpMult: 1.05, atkMult: 1, speed: 3.6, range: 2.1, attackMs: 1400, aggro: 7.5, skin: 0 },
  hoargolem: { id: 'hoargolem', name: 'Hoar Golem', model: 'golem', level: 42, scale: 1.2, hpMult: 1.2, atkMult: 1.05, speed: 2.8, range: 2.3, attackMs: 1700, aggro: 7.5, skin: 0 },
  eldermane: { id: 'eldermane', name: 'Elder Frostmane', model: 'mane', level: 55, scale: 1.34, hpMult: 1.1, atkMult: 1.05, speed: 3.8, range: 2.3, attackMs: 1400, aggro: 8.5, skin: 1 },
  glacier: { id: 'glacier', name: 'Glacier Knight', model: 'darkknight', level: 65, scale: 1.18, hpMult: 1.1, atkMult: 1.1, speed: 3.5, range: 2.4, attackMs: 1500, aggro: 8.5, skin: 2 },
  colossus: { id: 'colossus', name: 'Hoar Colossus', model: 'golem', level: 80, scale: 1.62, hpMult: 1.3, atkMult: 1.12, speed: 3, range: 2.8, attackMs: 1750, aggro: 8.5, skin: 1 },
  ysmira: { id: 'ysmira', name: 'Ysmira the Pale Queen', model: 'queen', level: 92, scale: 1.75, hpMult: 12, atkMult: 1.45, speed: 3.4, range: 3.6, attackMs: 1800, aggro: 11, skin: 0, boss: true, calls: { mob: 'rimeling', cry: ['Little ones, they have brought us warm blood.', 'Bury them where they stand.'] } },
  // Elmhallow.
  thornling: { id: 'thornling', name: 'Thornling', model: 'thornling', level: 3, scale: 0.82, hpMult: 1, atkMult: 1, speed: 2.9, range: 1.7, attackMs: 1450, aggro: 5.5, skin: 0 },
  barkback: { id: 'barkback', name: 'Barkback Beetle', model: 'spider', level: 10, scale: 0.86, hpMult: 1.1, atkMult: 1, speed: 2.8, range: 2, attackMs: 1500, aggro: 6.5, skin: 5 },
  poacher: { id: 'poacher', name: 'Glade Poacher', model: 'poacher', level: 17, scale: 1, hpMult: 0.85, atkMult: 0.95, speed: 3.4, range: 6.5, attackMs: 1700, aggro: 8.5, skin: 0, bolt: '#d8f08a' },
  mosswolf: { id: 'mosswolf', name: 'Mosswolf', model: 'hound', level: 26, scale: 1.02, hpMult: 0.9, atkMult: 1, speed: 4.4, range: 1.9, attackMs: 1200, aggro: 8.5, skin: 1 },
  treant: { id: 'treant', name: 'Woken Elm', model: 'treant', level: 38, scale: 1.18, hpMult: 1.25, atkMult: 1.05, speed: 2.7, range: 2.5, attackMs: 1750, aggro: 7.5, skin: 0 },
  mossgolem: { id: 'mossgolem', name: 'Moss Golem', model: 'golem', level: 50, scale: 1.36, hpMult: 1.25, atkMult: 1.05, speed: 2.9, range: 2.5, attackMs: 1700, aggro: 8, skin: 4 },
  harrowroot: { id: 'harrowroot', name: 'Old Harrowroot', model: 'treant', level: 66, scale: 2.05, hpMult: 12, atkMult: 1.4, speed: 3, range: 4, attackMs: 1900, aggro: 11, skin: 1, boss: true, calls: { mob: 'thornling', cry: ['Wake, saplings. There are axes in the wood.', 'Every root I have, come up!'] } },
  // The Wyrmgaol.
  shade: { id: 'shade', name: 'Gaol Shade', model: 'wraith', level: 56, scale: 1.05, hpMult: 0.95, atkMult: 1, speed: 3.6, range: 2, attackMs: 1400, aggro: 8, skin: 3 },
  hornbrute: { id: 'hornbrute', name: 'Hornbrute Gaoler', model: 'brute', level: 68, scale: 1.26, hpMult: 1.2, atkMult: 1.05, speed: 3.2, range: 2.4, attackMs: 1600, aggro: 8, skin: 0 },
  magus: { id: 'magus', name: 'Condemned Magus', model: 'magus', level: 80, scale: 1.08, hpMult: 0.85, atkMult: 0.95, speed: 3.3, range: 6.5, attackMs: 1700, aggro: 8.5, skin: 0, bolt: '#ff7ae0' },
  chainknight: { id: 'chainknight', name: 'Chainbound Knight', model: 'darkknight', level: 92, scale: 1.22, hpMult: 1.1, atkMult: 1.05, speed: 3.5, range: 2.4, attackMs: 1450, aggro: 8, skin: 5 },
  gargoyle: { id: 'gargoyle', name: 'Gargoyle', model: 'fiend', level: 105, scale: 1.16, hpMult: 1.05, atkMult: 1.05, speed: 4, range: 2.3, attackMs: 1350, aggro: 8.5, skin: 0 },
  flayer: { id: 'flayer', name: 'Pit Flayer', model: 'brute', level: 118, scale: 1.52, hpMult: 1.2, atkMult: 1.1, speed: 3.6, range: 2.8, attackMs: 1500, aggro: 8.5, skin: 1 },
  baldrak: { id: 'baldrak', name: 'Baldrak the Chained', model: 'fiend', level: 132, scale: 2.05, hpMult: 12, atkMult: 1.4, speed: 3.6, range: 4, attackMs: 1800, aggro: 12, skin: 1, boss: true, calls: { mob: 'shade', cry: ['Gaolers! Earn your eternity.', 'The chains come down with me!'] } },
  // The Barrowdeep.
  thrall: { id: 'thrall', name: 'Barrow Thrall', model: 'skeleton', level: 84, scale: 1.2, hpMult: 1, atkMult: 1, speed: 3.1, range: 2.1, attackMs: 1450, aggro: 7.5, skin: 2 },
  weaver: { id: 'weaver', name: 'Tomb Weaver', model: 'spider', level: 94, scale: 1.05, hpMult: 0.95, atkMult: 1, speed: 4.2, range: 2.2, attackMs: 1250, aggro: 8, skin: 0 },
  wraith: { id: 'wraith', name: 'Wailing Wraith', model: 'wraith', level: 104, scale: 1.12, hpMult: 0.9, atkMult: 0.95, speed: 3.4, range: 6.5, attackMs: 1700, aggro: 9, skin: 0, bolt: '#8ff0c8' },
  cryptknight: { id: 'cryptknight', name: 'Crypt Knight', model: 'darkknight', level: 114, scale: 1.24, hpMult: 1.1, atkMult: 1.05, speed: 3.6, range: 2.4, attackMs: 1450, aggro: 8.5, skin: 3 },
  matriarch: { id: 'matriarch', name: 'Widow Matriarch', model: 'spider', level: 124, scale: 1.55, hpMult: 1.15, atkMult: 1.05, speed: 4, range: 2.8, attackMs: 1400, aggro: 8.5, skin: 1 },
  revenant: { id: 'revenant', name: 'Revenant', model: 'wraith', level: 134, scale: 1.36, hpMult: 1.05, atkMult: 1, speed: 3.6, range: 6.5, attackMs: 1650, aggro: 9, skin: 1, bolt: '#b48aff' },
  veshkar: { id: 'veshkar', name: 'Veshkar the Unburied', model: 'wraith', level: 145, scale: 2.05, hpMult: 12, atkMult: 1.4, speed: 3.4, range: 4, attackMs: 1800, aggro: 12, skin: 2, boss: true, calls: { mob: 'thrall', cry: ['You swore to serve me past death. Come and serve.', 'Dig them out. Dig them all out.'] } },
  // Thalmere.
  tidespawn: { id: 'tidespawn', name: 'Tidespawn', model: 'finned', level: 132, scale: 1.08, hpMult: 1, atkMult: 1, speed: 3.7, range: 2.2, attackMs: 1350, aggro: 7.5, skin: 0 },
  crawler: { id: 'crawler', name: 'Reef Crawler', model: 'spider', level: 145, scale: 1.3, hpMult: 1.2, atkMult: 1, speed: 3.2, range: 2.4, attackMs: 1600, aggro: 7.5, skin: 2 },
  siren: { id: 'siren', name: 'Siren', model: 'naga', level: 158, scale: 1.12, hpMult: 0.9, atkMult: 0.95, speed: 3.5, range: 6.5, attackMs: 1650, aggro: 9, skin: 0, bolt: '#6fe0ff' },
  tidereaver: { id: 'tidereaver', name: 'Tidespawn Reaver', model: 'finned', level: 171, scale: 1.34, hpMult: 1.1, atkMult: 1.05, speed: 3.9, range: 2.4, attackMs: 1350, aggro: 8.5, skin: 1 },
  nagaguard: { id: 'nagaguard', name: 'Naga Warden', model: 'naga', level: 184, scale: 1.4, hpMult: 1.1, atkMult: 1.05, speed: 3.7, range: 2.8, attackMs: 1450, aggro: 8.5, skin: 1 },
  coralgolem: { id: 'coralgolem', name: 'Coral Golem', model: 'golem', level: 198, scale: 1.6, hpMult: 1.3, atkMult: 1.1, speed: 3, range: 2.8, attackMs: 1750, aggro: 8.5, skin: 2 },
  oruun: { id: 'oruun', name: 'Oruun the Deep Maw', model: 'hydra', level: 212, scale: 2.1, hpMult: 12, atkMult: 1.4, speed: 3.2, range: 4.4, attackMs: 1800, aggro: 12, skin: 0, boss: true, calls: { mob: 'tidespawn', cry: ['The deep has other mouths.', 'Drown them. Drown them again.'] } },
  // The Sunscar Wastes.
  scorpion: { id: 'scorpion', name: 'Dune Scorpion', model: 'spider', level: 204, scale: 1.2, hpMult: 1, atkMult: 1, speed: 4.1, range: 2.5, attackMs: 1350, aggro: 8, skin: 3 },
  gravehound: { id: 'gravehound', name: 'Grave Hound', model: 'hound', level: 220, scale: 1.2, hpMult: 0.95, atkMult: 1, speed: 4.6, range: 2.1, attackMs: 1200, aggro: 9, skin: 0 },
  sentinel: { id: 'sentinel', name: 'Bronze Sentinel', model: 'golem', level: 236, scale: 1.5, hpMult: 1.25, atkMult: 1.05, speed: 3.1, range: 2.7, attackMs: 1700, aggro: 8, skin: 3 },
  duelist: { id: 'duelist', name: 'Sunscar Duelist', model: 'darkknight', level: 252, scale: 1.26, hpMult: 1.05, atkMult: 1.1, speed: 4, range: 2.4, attackMs: 1300, aggro: 8.5, skin: 4 },
  dunemaw: { id: 'dunemaw', name: 'Dunemaw', model: 'worm', level: 268, scale: 1.5, hpMult: 1.15, atkMult: 1, speed: 3.2, range: 6.5, attackMs: 1700, aggro: 9, skin: 0, bolt: '#ffb84a' },
  emperor: { id: 'emperor', name: 'Emperor Scorpion', model: 'spider', level: 285, scale: 1.75, hpMult: 1.25, atkMult: 1.1, speed: 4, range: 3.1, attackMs: 1450, aggro: 9, skin: 4 },
  khepraan: { id: 'khepraan', name: 'Khepraan the Sun-Eater', model: 'sunlord', level: 300, scale: 2.05, hpMult: 12, atkMult: 1.4, speed: 3.6, range: 4, attackMs: 1800, aggro: 12, skin: 0, boss: true, calls: { mob: 'gravehound', cry: ['Hounds! Your master is hungry.', 'I ate a sun. What are you?'] } },
  // The Firmament.
  harrier: { id: 'harrier', name: 'Gale Harrier', model: 'harpy', level: 290, scale: 1.1, hpMult: 0.95, atkMult: 1, speed: 4.6, range: 2.2, attackMs: 1250, aggro: 9, skin: 0 },
  skydrake: { id: 'skydrake', name: 'Sky Drake', model: 'drake', level: 306, scale: 1.05, hpMult: 1.05, atkMult: 1, speed: 4.2, range: 2.7, attackMs: 1450, aggro: 8.5, skin: 0 },
  starknight: { id: 'starknight', name: 'Knight of the Fallen Star', model: 'darkknight', level: 322, scale: 1.24, hpMult: 1.1, atkMult: 1.05, speed: 3.9, range: 2.4, attackMs: 1350, aggro: 8.5, skin: 6 },
  stormroc: { id: 'stormroc', name: 'Storm Roc', model: 'roc', level: 340, scale: 1.2, hpMult: 0.95, atkMult: 0.95, speed: 4.4, range: 6.5, attackMs: 1650, aggro: 9, skin: 0, bolt: '#9ad8ff' },
  elderdrake: { id: 'elderdrake', name: 'Elder Drake', model: 'drake', level: 358, scale: 1.42, hpMult: 1.2, atkMult: 1.05, speed: 4, range: 3.1, attackMs: 1500, aggro: 9, skin: 1 },
  duskphoenix: { id: 'duskphoenix', name: 'Dusk Phoenix', model: 'roc', level: 376, scale: 1.5, hpMult: 1.15, atkMult: 1.05, speed: 4.4, range: 6.5, attackMs: 1650, aggro: 9.5, skin: 1, bolt: '#ff7a3a' },
  vaerisyx: { id: 'vaerisyx', name: 'Vaerisyx the Storm Wyrm', model: 'drake', level: 392, scale: 2.2, hpMult: 12, atkMult: 1.4, speed: 3.9, range: 4.8, attackMs: 1800, aggro: 13, skin: 2, boss: true, calls: { mob: 'harrier', cry: ['Storm, bring me your daughters.', 'The sky is mine to the last cloud!'] } },
  // Comes on its own wings, over whichever land it likes. Its level is that of the land.
  scaurn: { id: 'scaurn', name: 'Scaurn the Red Raider', model: 'drake', level: 46, scale: 2, hpMult: 11, atkMult: 1.35, speed: 4, range: 4.4, attackMs: 1800, aggro: 16, skin: 3, boss: true },
  // The Widow's Keep. Their level is that of the heroes who come.
  halberdier: { id: 'halberdier', name: 'Oathless Halberdier', model: 'skeleton', level: 60, scale: 1.14, hpMult: 1, atkMult: 1, speed: 3.5, range: 2.3, attackMs: 1450, aggro: 40, skin: 3 },
  bowman: { id: 'bowman', name: 'Oathless Bowman', model: 'poacher', level: 60, scale: 1.08, hpMult: 0.8, atkMult: 0.9, speed: 3.4, range: 7, attackMs: 1750, aggro: 40, skin: 1, bolt: '#cfd8ff' },
  oathknight: { id: 'oathknight', name: 'Oathless Knight', model: 'darkknight', level: 60, scale: 1.24, hpMult: 1.3, atkMult: 1.1, speed: 3.7, range: 2.4, attackMs: 1450, aggro: 40, skin: 7 },
  castellan: { id: 'castellan', name: 'The Castellan', model: 'boss', level: 60, scale: 1.75, hpMult: 6, atkMult: 1.2, speed: 3.5, range: 3.3, attackMs: 1700, aggro: 60, skin: 2, boss: true },
  portcullis: { id: 'portcullis', name: 'The Gate', model: 'portcullis', level: 60, scale: 1, hpMult: 9, atkMult: 0, speed: 0, range: 0, attackMs: 9999, aggro: 0, skin: 0, still: true, girth: 2.1, worth: 2 },
  reliquary: { id: 'reliquary', name: 'The Reliquary', model: 'reliquary', level: 60, scale: 1, hpMult: 8, atkMult: 0, speed: 0, range: 0, attackMs: 9999, aggro: 0, skin: 0, still: true, girth: 1.3, worth: 2 },
  crimson_warden: { id: 'crimson_warden', name: 'The Crimson Warden', model: 'boss', level: 60, scale: 1.9, hpMult: 7, atkMult: 1.25, speed: 3.3, range: 3.4, attackMs: 1800, aggro: 40, skin: 1, boss: true },
};

/** The Gilded Host: what walks the lands already, but plated, prouder and far better paid. */
const gild = (id: string, of: string, name: string, lead = false) => {
  const m = MOBS[of];
  MOBS[id] = { ...m, id, name, scale: m.scale * (lead ? 1.4 : 1.1), hpMult: m.hpMult * (lead ? 8 : 2.2), atkMult: m.atkMult * (lead ? 1.3 : 1.12), aggro: 10, gilt: lead ? 'lead' : 'rank', worth: lead ? 9 : 2.5, ...(m.bolt ? { bolt: '#ffd36a' } : {}) };
};
gild('gilt_mosswolf', 'mosswolf', 'Gilded Wolf'); gild('gilt_treant', 'treant', 'Gilded Elm', true);
gild('gilt_goblin', 'goblin', 'Gilded Goblin'); gild('gilt_reaver', 'reaver', 'Gilded Goblin Chief', true);
gild('gilt_frostmane', 'frostmane', 'Gilded Frostmane'); gild('gilt_golem', 'hoargolem', 'Gilded Titan', true);
gild('gilt_brute', 'hornbrute', 'Gilded Gaoler'); gild('gilt_magus', 'magus', 'Gilded Magus', true);
gild('gilt_crypt', 'cryptknight', 'Gilded Crypt Knight'); gild('gilt_revenant', 'revenant', 'Gilded Revenant', true);
gild('gilt_tide', 'tidereaver', 'Gilded Tidespawn'); gild('gilt_naga', 'nagaguard', 'Gilded Naga', true);
gild('gilt_duelist', 'duelist', 'Gilded Duelist'); gild('gilt_emperor', 'emperor', 'Gilded Emperor', true);
gild('gilt_star', 'starknight', 'Gilded Star Knight'); gild('gilt_drake', 'elderdrake', 'Gilded Elder Drake', true);
