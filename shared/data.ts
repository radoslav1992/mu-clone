// Game rules shared by the Worker (authority) and the client (display and prediction).

export const MAX_LEVEL = 100;
export const POINTS_PER_LEVEL = 5;
export const ASCEND_BONUS_POINTS = 120;
export const MAX_CHARACTERS = 3;
export const BAG_COLS = 8;
export const BAG_MAX_ROWS = 12;
/** Rows every bag has on top of the `bag_rows` column. The column starts at 4, from when each piece took a single square. */
export const BAG_EXTRA_ROWS = 4;
export const VAULT_ROWS = 15;
export const MAX_UPGRADE = 11;
export const MAX_POTIONS = 999;

// ---------------------------------------------------------------- classes

export type ClassId = 'knight' | 'warlock' | 'ranger';
export type StatId = 'str' | 'agi' | 'vit' | 'ene';
export type Stats = Record<StatId, number>;

export interface ClassDef {
  id: ClassId;
  name: string;
  blurb: string;
  base: Stats;
  primary: StatId;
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
    id: 'knight', name: 'Iron Knight',
    blurb: 'Plate and greatsword. Stands in the middle of the pack and swings.',
    base: { str: 28, agi: 20, vit: 25, ene: 10 }, primary: 'str',
    hp: 60, hpPerLevel: 5, hpPerVit: 3, mp: 25, mpPerLevel: 1, mpPerEne: 1,
    range: 2.3, attackMs: 850, speed: 6.2,
  },
  warlock: {
    id: 'warlock', name: 'Arcane Warlock',
    blurb: 'Fragile and far away. Burns whole camps with vortex and lightning.',
    base: { str: 15, agi: 18, vit: 16, ene: 32 }, primary: 'ene',
    hp: 45, hpPerLevel: 3, hpPerVit: 2, mp: 45, mpPerLevel: 2, mpPerEne: 2,
    range: 9, attackMs: 1000, speed: 6,
  },
  ranger: {
    id: 'ranger', name: 'Sylvan Ranger',
    blurb: 'Quick bow, long reach, and a healing song for the party.',
    base: { str: 18, agi: 30, vit: 18, ene: 16 }, primary: 'agi',
    hp: 50, hpPerLevel: 4, hpPerVit: 2, mp: 35, mpPerLevel: 1, mpPerEne: 2,
    range: 9.5, attackMs: 800, speed: 6.6,
  },
};

export type SkillKind = 'self-aoe' | 'target-aoe' | 'single' | 'multi' | 'buff';

export interface SkillDef {
  id: string;
  name: string;
  text: string;
  kind: SkillKind;
  cooldown: number;
  mana: number;
  mult: number;
  range: number;
  radius: number;
  /** Milliseconds between the cast and the damage landing. */
  delay: number;
}

export const SKILLS: Record<ClassId, [SkillDef, SkillDef, SkillDef]> = {
  knight: [
    { id: 'spin', name: 'Spinning Slash', text: 'Hits everything around you for 160% damage.', kind: 'self-aoe', cooldown: 2500, mana: 6, mult: 1.6, range: 0, radius: 3.6, delay: 180 },
    { id: 'slam', name: 'Ground Slam', text: '240% damage in a wide circle. Stuns for 1.2 seconds.', kind: 'self-aoe', cooldown: 6500, mana: 14, mult: 2.4, range: 0, radius: 4.8, delay: 320 },
    { id: 'rage', name: 'Rage', text: 'Deal 35% more damage for 12 seconds.', kind: 'buff', cooldown: 24000, mana: 18, mult: 1.35, range: 0, radius: 0, delay: 0 },
  ],
  warlock: [
    { id: 'vortex', name: 'Shadow Vortex', text: 'Drags enemies together and hits three times for 70% damage.', kind: 'target-aoe', cooldown: 4000, mana: 14, mult: 0.7, range: 10, radius: 4.2, delay: 250 },
    { id: 'bolt', name: 'Lightning Bolt', text: '230% damage to one target, arcing to two more for half.', kind: 'single', cooldown: 1900, mana: 8, mult: 2.3, range: 10.5, radius: 5, delay: 80 },
    { id: 'shield', name: 'Mana Shield', text: 'For 15 seconds, half of all damage drains mana instead of health.', kind: 'buff', cooldown: 26000, mana: 20, mult: 0.5, range: 0, radius: 0, delay: 0 },
  ],
  ranger: [
    { id: 'triple', name: 'Triple Shot', text: 'Three arrows at up to three targets, 130% damage each.', kind: 'multi', cooldown: 2200, mana: 7, mult: 1.3, range: 10.5, radius: 7, delay: 260 },
    { id: 'frost', name: 'Frost Arrow', text: '210% damage and slows the target by half for 3 seconds.', kind: 'single', cooldown: 4500, mana: 11, mult: 2.1, range: 11, radius: 0, delay: 260 },
    { id: 'heal', name: 'Healing Aura', text: 'Restores 35% health over 5 seconds to you and nearby allies.', kind: 'buff', cooldown: 18000, mana: 22, mult: 0.35, range: 0, radius: 7, delay: 0 },
  ],
};

export const BUFF_MS = { rage: 12000, shield: 15000, heal: 5000 };
export const POTION_COOLDOWN = 1500;
export const POTION_HEAL = 0.4;

// ---------------------------------------------------------------- items

export type EquipSlot = 'helmet' | 'armor' | 'weapon' | 'wings' | 'gloves' | 'pants' | 'boots' | 'offhand' | 'pendant' | 'ring';
/** What each place on the body takes. A place is stored by its number, so new ones go at the end. There are two for rings. */
export const EQUIP_SLOTS: EquipSlot[] = ['helmet', 'armor', 'weapon', 'wings', 'gloves', 'pants', 'boots', 'offhand', 'pendant', 'ring', 'ring'];
/** The five pieces that make a set. */
export const SET_SLOTS = ['helmet', 'armor', 'gloves', 'pants', 'boots'] as const;
export type JewelId = 'jewel_ember' | 'jewel_umbral' | 'jewel_rift' | 'jewel_vital';

export interface ItemBase {
  id: string;
  name: string;
  kind: 'gear' | 'jewel';
  slot?: EquipSlot;
  cls?: ClassId;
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
  /** Rings and pendants cannot be upgraded at the forge. */
  plain?: boolean;
  price: number;
  color: string;
  /** Squares it takes up in a bag, across and down. */
  size: [w: number, h: number];
}

export const TIER_LEVEL = [1, 15, 30, 50, 75];
const TIER_PRICE = [200, 2500, 15000, 70000, 260000];
export const TIER_COLOR = ['#9a8f80', '#c9c2ae', '#d0703a', '#7d86a8', '#a83248'];
const ATK: [number, number][] = [[6, 11], [18, 27], [36, 50], [62, 84], [100, 135]];
const HELM_DEF = [3, 8, 15, 25, 38];
const ARMOR_DEF = [6, 15, 28, 45, 68];
const GLOVE_DEF = [2, 6, 11, 18, 28];
const PANTS_DEF = [4, 11, 21, 34, 52];
const BOOT_DEF = [2, 6, 12, 19, 30];
const SHIELD_DEF = [4, 10, 18, 30, 46], SHIELD_BLOCK = [6, 8, 10, 12, 15];
const OFF_ATK: [number, number][] = [[2, 3], [5, 8], [10, 14], [17, 24], [27, 37]], TOME_MP = [5, 8, 11, 14, 18], QUIVER_SPD = [3, 4, 5, 6, 8];

const WEAPONS: Record<ClassId, string[]> = {
  knight: ['Rusted Cleaver', 'Gravewarden Blade', 'Cinderbrand', 'Dreadfang Greatsword', 'Worldsplitter'],
  warlock: ['Crooked Branch', 'Whisperwood Staff', 'Emberglass Staff', 'Voidcaller', 'Starless Scepter'],
  ranger: ["Hunter's Shortbow", 'Thornwood Bow', 'Ashwing Recurve', 'Nightstalker Longbow', 'Moonpiercer'],
};
/** Better weapons are longer, so a good find also costs more room. */
const WEAPON_SIZE: Record<ClassId, [number, number][]> = {
  knight: [[1, 3], [1, 3], [1, 4], [1, 4], [2, 4]],
  warlock: [[1, 3], [1, 4], [1, 4], [1, 4], [2, 4]],
  ranger: [[2, 3], [2, 3], [2, 3], [2, 4], [2, 4]],
};
const OFFHANDS: Record<ClassId, string[]> = {
  knight: ['Splintered Buckler', 'Bonesteel Kite', 'Cinderplate Shield', 'Dreadsteel Bulwark', 'Wyrmscar Aegis'],
  warlock: ['Frayed Primer', 'Whisperwood Codex', 'Emberglass Grimoire', 'Voidbound Tome', 'Starless Testament'],
  ranger: ['Hide Quiver', 'Thornwood Quiver', 'Ashwing Quiver', 'Nightstalker Quiver', 'Moonpiercer Quiver'],
};
const OFFHAND_SIZE: Record<ClassId, [number, number]> = { knight: [2, 2], warlock: [1, 2], ranger: [1, 2] };
const HELMETS = ['Worn Cap', 'Bonesteel Helm', 'Cinderplate Helm', 'Dreadsteel Helm', 'Wyrmscar Helm'];
const ARMORS = ['Worn Jerkin', 'Bonesteel Cuirass', 'Cinderplate Armor', 'Dreadsteel Armor', 'Wyrmscar Armor'];
const GLOVES = ['Worn Gloves', 'Bonesteel Gauntlets', 'Cinderplate Gauntlets', 'Dreadsteel Gauntlets', 'Wyrmscar Gauntlets'];
const PANTS = ['Worn Breeches', 'Bonesteel Tassets', 'Cinderplate Tassets', 'Dreadsteel Tassets', 'Wyrmscar Tassets'];
const BOOTS = ['Worn Boots', 'Bonesteel Greaves', 'Cinderplate Greaves', 'Dreadsteel Greaves', 'Wyrmscar Greaves'];
/** What a full set is called, by tier. */
export const SET_NAMES = ['Worn', 'Bonesteel', 'Cinderplate', 'Dreadsteel', 'Wyrmscar'];

export const ITEMS: Record<string, ItemBase> = {};
const add = (i: ItemBase) => { ITEMS[i.id] = i; };

for (let t = 0; t < 5; t++) {
  const common = { kind: 'gear' as const, tier: t + 1, level: TIER_LEVEL[t], price: TIER_PRICE[t], color: TIER_COLOR[t] };
  add({ id: `helmet_${t + 1}`, name: HELMETS[t], slot: 'helmet', def: HELM_DEF[t], size: [2, 2], ...common });
  add({ id: `armor_${t + 1}`, name: ARMORS[t], slot: 'armor', def: ARMOR_DEF[t], size: [2, 3], ...common });
  add({ id: `gloves_${t + 1}`, name: GLOVES[t], slot: 'gloves', def: GLOVE_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.7) });
  add({ id: `pants_${t + 1}`, name: PANTS[t], slot: 'pants', def: PANTS_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.9) });
  add({ id: `boots_${t + 1}`, name: BOOTS[t], slot: 'boots', def: BOOT_DEF[t], size: [2, 2], ...common, price: Math.round(common.price * 0.7) });
  for (const cls of Object.keys(WEAPONS) as ClassId[]) {
    add({
      id: `offhand_${cls}_${t + 1}`, name: OFFHANDS[cls][t], slot: 'offhand', cls, size: OFFHAND_SIZE[cls], ...common, price: Math.round(common.price * 0.8),
      ...(cls === 'knight' ? { def: SHIELD_DEF[t], block: SHIELD_BLOCK[t] } : { atkMin: OFF_ATK[t][0], atkMax: OFF_ATK[t][1], ...(cls === 'warlock' ? { mpPct: TOME_MP[t] } : { spdPct: QUIVER_SPD[t] }) }),
    });
    add({ id: `weapon_${cls}_${t + 1}`, name: WEAPONS[cls][t], slot: 'weapon', cls, atkMin: ATK[t][0], atkMax: ATK[t][1], size: WEAPON_SIZE[cls][t], ...common });
  }
}
add({ id: 'wings_dusk', name: 'Duskfeather Wings', kind: 'gear', slot: 'wings', tier: 3, level: 30, dmgPct: 10, absorbPct: 8, price: 60000, color: '#8a6fc0', size: [3, 2] });
add({ id: 'wings_seraph', name: 'Astral Seraph Wings', kind: 'gear', slot: 'wings', tier: 5, level: 60, dmgPct: 20, absorbPct: 16, price: 300000, color: '#d8c890', size: [4, 2] });
const JEWELLERY: [id: string, name: string, level: number, color: string, gives: Partial<ItemBase>][] = [
  ['ring_rime', 'Ring of Rime', 12, '#8fd8ff', { hpPct: 3 }], ['ring_ember', 'Ring of Embers', 25, '#ff8a3a', { dmgPct: 3 }],
  ['ring_storm', 'Ring of Storms', 40, '#a89aff', { spdPct: 4 }], ['ring_stone', 'Ring of Stone', 55, '#c8b48a', { defPct: 5 }], ['ring_rift', 'Ring of the Rift', 70, '#4af0d0', { crit: 4 }],
  ['pendant_tide', 'Tidewater Pendant', 15, '#5aa8ff', { mpPct: 10 }], ['pendant_ash', 'Pendant of Ash', 30, '#ff7a4a', { dmgPct: 4 }],
  ['pendant_gale', 'Gale Pendant', 45, '#b8f0c0', { spdPct: 5 }], ['pendant_blood', 'Bloodstone Pendant', 60, '#e03a4a', { hpPct: 6 }], ['pendant_star', 'Pendant of the Fallen Star', 75, '#ffe49a', { dmgPct: 7 }],
];
JEWELLERY.forEach(([id, name, level, color, gives]) => add({ id, name, kind: 'gear', slot: id.startsWith('ring') ? 'ring' : 'pendant', tier: 1 + (JEWELLERY.findIndex((j) => j[0] === id) % 5), level, color, price: 1500 + level * level * 18, plain: true, size: [1, 1], ...gives }));
add({ id: 'jewel_ember', name: 'Ember Jewel', kind: 'jewel', tier: 1, level: 1, price: 900, color: '#ff8a2a', size: [1, 1] });
add({ id: 'jewel_umbral', name: 'Umbral Jewel', kind: 'jewel', tier: 2, level: 1, price: 2400, color: '#8a5cff', size: [1, 1] });
add({ id: 'jewel_rift', name: 'Rift Jewel', kind: 'jewel', tier: 3, level: 1, price: 6000, color: '#2ee6c8', size: [1, 1] });

add({ id: 'jewel_vital', name: 'Vital Jewel', kind: 'jewel', tier: 4, level: 1, price: 4000, color: '#ff4f86', size: [1, 1] });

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

export interface Recipe { id: string; result: string; jewels: Partial<Record<JewelId, number>>; gold: number }
export const RECIPES: Recipe[] = [
  { id: 'craft_dusk', result: 'wings_dusk', jewels: { jewel_umbral: 5, jewel_rift: 3 }, gold: 20000 },
  { id: 'craft_seraph', result: 'wings_seraph', jewels: { jewel_ember: 10, jewel_umbral: 10, jewel_rift: 8 }, gold: 150000 },
];

// ---------------------------------------------------------------- gold shop

export interface GoldOffer { sku: string; name: string; text: string; price: number; item?: string; potions?: 'hp' | 'mp'; qty: number }
export function goldShop(cls: ClassId): GoldOffer[] {
  const out: GoldOffer[] = [
    { sku: 'hp10', name: 'Health Potion', text: 'Ten draughts. Each restores 40% health.', price: 150, potions: 'hp', qty: 10 },
    { sku: 'mp10', name: 'Mana Potion', text: 'Ten draughts. Each restores 40% mana.', price: 150, potions: 'mp', qty: 10 },
  ];
  for (const t of [1, 2, 3]) {
    for (const id of [`weapon_${cls}_${t}`, `offhand_${cls}_${t}`, ...['helmet', 'armor', 'gloves', 'pants', 'boots'].map((k) => `${k}_${t}`)]) {
      const b = ITEMS[id];
      out.push({ sku: id, name: b.name, text: `Requires level ${b.level}.`, price: b.price, item: id, qty: 1 });
    }
  }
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

export interface MobDef {
  id: string;
  name: string;
  model: 'skeleton' | 'goblin' | 'darkknight' | 'boss' | 'mane' | 'golem' | 'queen';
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
  boss?: boolean;
}

export const MOBS: Record<string, MobDef> = {
  rattlebone: { id: 'rattlebone', name: 'Rattlebone', model: 'skeleton', level: 2, scale: 1, hpMult: 1, atkMult: 1, speed: 2.7, range: 1.9, attackMs: 1500, aggro: 5.5, skin: 0 },
  warden: { id: 'warden', name: 'Rattlebone Warden', model: 'skeleton', level: 10, scale: 1.12, hpMult: 1, atkMult: 1, speed: 2.9, range: 2, attackMs: 1500, aggro: 6.5, skin: 1 },
  goblin: { id: 'goblin', name: 'Cinder Goblin', model: 'goblin', level: 20, scale: 0.95, hpMult: 0.9, atkMult: 1, speed: 3.8, range: 1.8, attackMs: 1200, aggro: 7.5, skin: 0 },
  reaver: { id: 'reaver', name: 'Goblin Reaver', model: 'goblin', level: 35, scale: 1.18, hpMult: 1, atkMult: 1.05, speed: 3.9, range: 1.9, attackMs: 1250, aggro: 8, skin: 1 },
  dread: { id: 'dread', name: 'Dread Knight', model: 'darkknight', level: 50, scale: 1.12, hpMult: 1.05, atkMult: 1.05, speed: 3.4, range: 2.3, attackMs: 1500, aggro: 8, skin: 0 },
  champion: { id: 'champion', name: 'Dread Champion', model: 'darkknight', level: 70, scale: 1.3, hpMult: 1.15, atkMult: 1.1, speed: 3.6, range: 2.5, attackMs: 1500, aggro: 8.5, skin: 1 },
  morgrath: { id: 'morgrath', name: 'Morgrath the Ashen Tyrant', model: 'boss', level: 85, scale: 2.1, hpMult: 12, atkMult: 1.45, speed: 3.2, range: 3.6, attackMs: 1900, aggro: 11, skin: 0, boss: true },
  rimeling: { id: 'rimeling', name: 'Rimeling', model: 'goblin', level: 15, scale: 0.92, hpMult: 0.95, atkMult: 1, speed: 3.6, range: 1.8, attackMs: 1250, aggro: 7, skin: 2 },
  frostmane: { id: 'frostmane', name: 'Frostmane', model: 'mane', level: 28, scale: 1.12, hpMult: 1.05, atkMult: 1, speed: 3.6, range: 2.1, attackMs: 1400, aggro: 7.5, skin: 0 },
  hoargolem: { id: 'hoargolem', name: 'Hoar Golem', model: 'golem', level: 42, scale: 1.2, hpMult: 1.2, atkMult: 1.05, speed: 2.8, range: 2.3, attackMs: 1700, aggro: 7.5, skin: 0 },
  eldermane: { id: 'eldermane', name: 'Elder Frostmane', model: 'mane', level: 55, scale: 1.34, hpMult: 1.1, atkMult: 1.05, speed: 3.8, range: 2.3, attackMs: 1400, aggro: 8.5, skin: 1 },
  glacier: { id: 'glacier', name: 'Glacier Knight', model: 'darkknight', level: 65, scale: 1.18, hpMult: 1.1, atkMult: 1.1, speed: 3.5, range: 2.4, attackMs: 1500, aggro: 8.5, skin: 2 },
  colossus: { id: 'colossus', name: 'Hoar Colossus', model: 'golem', level: 80, scale: 1.62, hpMult: 1.3, atkMult: 1.12, speed: 3, range: 2.8, attackMs: 1750, aggro: 8.5, skin: 1 },
  ysmira: { id: 'ysmira', name: 'Ysmira the Pale Queen', model: 'queen', level: 92, scale: 1.75, hpMult: 12, atkMult: 1.45, speed: 3.4, range: 3.6, attackMs: 1800, aggro: 11, skin: 0, boss: true },
  crimson_warden: { id: 'crimson_warden', name: 'The Crimson Warden', model: 'boss', level: 60, scale: 1.9, hpMult: 7, atkMult: 1.25, speed: 3.3, range: 3.4, attackMs: 1800, aggro: 40, skin: 1, boss: true },
};
