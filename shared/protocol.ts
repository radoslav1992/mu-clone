import type { BallPhase } from './ball';
import type { ArmsId, ClassId, ItemRow } from './data';
import type { MateId } from './companions';
import type { EventId, Timetable } from './events';
import type { Rank } from './rivalry';
import type { BuffId } from './skills';
import type { ZoneId } from './world';

/** A worn piece as others see it. The third number is 1 on an exalted piece. */
export type Look = [tier: number, upgrade: number, exalted?: 0 | 1];
export interface Appearance {
  helmet: Look | null;
  armor: Look | null;
  weapon: Look | null;
  gloves: Look | null;
  pants: Look | null;
  boots: Look | null;
  offhand: Look | null;
  /** Base id of equipped wings, or the sku of a wing skin when one is worn. */
  wings: string | null;
  wingUp: number;
  aura: string | null;
  pet: boolean;
  /** The companion at the hero's side, or under the saddle. */
  mate?: MateId;
  /** Set when the weapon or off-hand comes from another class than the hero's own. */
  wc?: ArmsId;
  oc?: ArmsId;
  /** The hero holds the second class. */
  g?: 1;
  /** Hidden under the grey tabard of the muster. */
  veil?: 1;
}

export interface HeroSpawn {
  k: 'p';
  id: number;
  n: string;
  c: ClassId;
  l: number;
  r: number;
  a: Appearance;
  x: number;
  z: number;
  h: number;
  f: number;
  bot?: 1;
  /** What others hold against them, from 1 to 3. See rivalry.ts. */
  s?: 1 | 2 | 3;
  /** The guild they belong to. */
  gd?: [name: string, crest: string];
  /** The stall they keep: what the sign says, and what lies on the counter. */
  st?: { n: string; g: Look3[] };
}
/** A piece on a counter, by its base id. */
export type Look3 = [base: string, upgrade: number, exalted: 0 | 1];
export interface MobSpawn {
  k: 'm'; id: number; m: string; l: number; x: number; z: number; h: number; f: number;
  /** A beast that fights for this hero. */
  o?: number;
}
export type Spawn = HeroSpawn | MobSpawn;

/** [id, x, z, hp percent, flags] */
export type Update = [number, number, number, number, number];

export const F = { MOVING: 1, DEAD: 2, STUN: 4, SLOW: 8, RAGE: 16, SHIELD: 32, HEAL: 64, VIGOR: 128, WARD: 256, MIGHT: 512, POISON: 1024, BROKEN: 2048, ALOFT: 4096,
  /** Carries the Dawnbrand. */
  BEARER: 8192,
  /** Has just struck an innocent hero, so anyone may strike back. */
  WRATH: 16384 } as const;

export interface DropView { id: number; k: 'gold' | 'item'; b?: string; up?: number; op?: string; q: number; x: number; z: number; o: number }

export type GameEvent =
  | ['atk', src: number, target: number]
  /** The place is where the skill lands. For a leap or a blink that is where the hero ends up. */
  | ['skill', src: number, skill: string, x: number, z: number, targets: number[]]
  /** A knight's third attack in a row, bursting around this place. */
  | ['combo', src: number, x: number, z: number]
  /** `how`: 0 plain, 1 critical, 2 exalted, 3 blocked, 4 poison. An amount of 0 is a miss. */
  | ['dmg', target: number, src: number, amount: number, how: 0 | 1 | 2 | 3 | 4]
  | ['die', id: number, killer: number]
  | ['level', id: number, level: number]
  /** A hero has put a trial behind them. */
  | ['rise', id: number, trial: number]
  | ['potion', id: number, kind: 'hp' | 'mp']
  | ['heal', id: number, amount: number]
  | ['notice', text: string]
  /** The ground is marked: whoever stands within `r` of the place when the time is up is struck. */
  | ['mark', src: number, x: number, z: number, r: number, ms: number]
  /** A lord calls for help, which climbs out of the ground at these places after a moment. */
  | ['call', src: number, at: [x: number, z: number][]]
  | ['say', id: number, text: string]
  /** A blow has thrown someone back to this place. */
  | ['push', id: number, x: number, z: number]
  /** Someone has gone over the edge here. */
  | ['fall', id: number, x: number, z: number]
  /** The crowd at the arena has seen somebody win, for the so-manieth time in a row. */
  | ['cheer', id: number, streak: number]
  /** Someone has kicked the ball, this hard from 0 to 1. */
  | ['boot', id: number, power: number]
  /** Something the whole land talks about. */
  | ['news', text: string];

export interface Me {
  hp: number; mp: number; mhp: number; mmp: number;
  lv: number; exp: number; gold: number; pts: number;
  hpp: number; mpp: number;
  /** Milliseconds left on each skill that is not ready. Sent only when a skill is cast. */
  cd: Record<string, number>;
  /** Songs, shouts and shields at work on this hero, with the milliseconds each has left. Sent when they change. */
  bf: [BuffId, number][];
  /** How far a knight's combo has come: 0, 1 or 2 attacks. */
  ch: number;
  auto: 0 | 1;
  /** What the companion can still bear, in percent. 0 without one, and below 0 the seconds until it is back. */
  pal: number;
  /** Minutes until nobody holds anything against this hero any more. */
  inf: number;
}

/** A duel in this land, for everyone to watch. */
export interface DuelView {
  id: number; x: number; z: number;
  a: [Duellist, Duellist]; s: [number, number];
  p: 'ready' | 'on' | 'rest' | 'over';
  /** Server time when this phase ends. While they fight, when the duel does. */
  u: number;
  /** Who won, once it is over. Nobody, when they part as equals. */
  w?: number;
}
export interface Duellist { id: number; n: string; c: ClassId; l: number; g?: 1 }

/** The game of hollowball at the arena. The first side keeps the west gate. */
export interface BallView {
  p: BallPhase;
  /** Server time when this phase ends. While they play, when the game does. */
  u: number;
  s: [number, number];
  /** The guilds, and who is on the field for each. The second is missing while nobody has answered the call. */
  a: [BallSide, BallSide | null];
  /** Who scored last, and whether into their own goal. */
  g?: { n: string; side: 0 | 1; own?: 1 };
  /** Which side won, once it is over, or -1 for a draw. */
  w?: 0 | 1 | -1;
}
export interface BallSide { n: string; crest: string; m: number[]; /** The pitmaster's own people. */ house?: 1 }

/** How the event in this room stands. */
export interface EventView {
  id: EventId;
  phase: 'closed' | 'lobby' | 'on' | 'won' | 'lost';
  /** The wave, the task from `KEEP_STEPS`, or how often the ground has fallen, counted from 1. */
  step: number;
  steps: number;
  /** Foes that are left, or fighters still standing. */
  left: number;
  /** Server time when this phase ends, 0 if untimed. */
  until: number;
  /** Who carries the Dawnbrand, or who won the muster. */
  who?: string;
  /** Half the width of the ground, what will be left of it, and when the edge goes. */
  half?: number;
  next?: [half: number, at: number];
}

/** Heroes are known to each other by name, which is unique. `z` is null while a member is offline. */
export interface PartyView { lead: string; m: { n: string; c: ClassId; l: number; z: ZoneId | null; g?: 1 }[] }

export interface GuildMember { n: string; c: ClassId; l: number; g?: 1; r: Rank; /** The land they are in, or null while they are away. */ z: ZoneId | null }
export interface GuildView {
  name: string; crest: string; cap: number; won: number; lost: number;
  /** Games of hollowball won and lost against other guilds. */
  ball: { won: number; lost: number };
  m: GuildMember[];
  war: { n: string; crest: string; mine: number; theirs: number; until: number } | null;
}

export type AskKind = 'party' | 'trade' | 'duel' | 'guild' | 'war' | 'ball';
/** `of` is the guild that asks. A declaration of war comes from another land, and `id` is 0. A game of hollowball asks for a place in the hero's own guild, or with `vs` for another guild to play against. */
export interface AskView { k: AskKind; id: number; n: string; of?: string; vs?: 1 }

/** A piece on the trade tray. `slot` is where it lies there, and `q` how many of a stack are offered. */
export interface DealPiece { id: string; b: string; up: number; op: string; q: number; slot: number }
export interface DealSide { items: DealPiece[]; gold: number; ok: boolean }
export interface DealView {
  /** Goes up whenever either offer changes. Accepting names the revision that was on screen. */
  rev: number;
  n: string; c: ClassId; l: number; g?: 1;
  mine: DealSide; theirs: DealSide;
  /** The goods are changing hands, and nothing can be altered. */
  busy: boolean;
}

/** A piece for sale at a stall. `k` changes whenever the piece or its price does, and `p` is for the whole stack. */
export interface StallGood { k: number; b: string; up: number; op: string; q: number; p: number }
/** The stall of another player, for whoever stands in front of it. */
export interface StallView { id: number; n: string; c: ClassId; l: number; g?: 1; gd?: [name: string, crest: string]; sign: string; goods: StallGood[] }
export interface Sale { b: string; up: number; op: string; q: number; p: number; /** The buyer. */ n: string }
/** The player's own stall while it is open. */
export interface OwnStall { sign: string; goods: (StallGood & { id: string })[]; sold: Sale[]; taken: number }

export type ServerMsg =
  | { t: 'welcome'; zone: ZoneId; you: number; now: number; ents: Spawn[]; drops: DropView[]; me: Me; event: EventView | null; duels: DuelView[]; ball?: BallView | null; at?: BallSpot }
  | { t: 's'; c: { u?: Update[]; n?: Spawn[]; g?: number[]; dn?: DropView[]; dg?: [number, number][]; ev?: GameEvent[]; sp?: EventView; du?: DuelView[]; bv?: BallView | null; b?: BallSpot }; p?: Personal }
  | { t: 'zone'; /** Said to a hero who did not choose to leave. */ why?: string }
  | { t: 'kick'; why: string };

/** Where the ball is, and how high it flies. */
export type BallSpot = [x: number, z: number, y: number];

export interface Personal {
  me?: Partial<Me>;
  /** Experience gained this tick. */
  xp?: number;
  /** Gold picked up this tick. */
  g?: number;
  /** Items that reached the bag. The client refetches its inventory. */
  got?: { b: string; up: number; q: number; op?: string }[];
  msg?: string[];
  /** Messages that report something good. */
  note?: string[];
  /** Party chat, from this zone or any other. */
  say?: [name: string, text: string][];
  ask?: AskView[];
  party?: PartyView | null;
  deal?: DealView | null;
  /** Guild chat, from this land or any other. */
  gsay?: [name: string, text: string][];
  guild?: GuildView | null;
  /** The stall this hero is looking at, and the one they keep. */
  stall?: StallView | null;
  own?: OwnStall | null;
  /** What has just been sold from their own stall. */
  sold?: Sale[];
  /** Everyone whom this hero's blows would hit now, whether they are aimed at them or not. */
  odds?: number[];
}

export type ClientMsg =
  | { t: 'mv'; x: number; z: number }
  | { t: 'stop' }
  /** With `on`, the hero turns on another hero who has done nothing to them. */
  | { t: 'atk'; id: number; on?: 1 }
  /** The place is where to blink to. */
  | { t: 'sk'; s: string; id?: number; x?: number; z?: number }
  | { t: 'pot'; k: 'hp' | 'mp' }
  | { t: 'loot'; id?: number }
  | { t: 'auto'; on: boolean }
  | { t: 'portal'; to: ZoneId }
  /** Asks to be taken to a land from the travel list. */
  | { t: 'ride'; to: ZoneId }
  /** Asks for a place in an event that takes a ticket. */
  | { t: 'enter'; to: EventId }
  | { t: 'hb' }
  | { t: 'say'; to: 'all' | 'party' | 'guild'; text: string }
  | { t: 'ask'; k: AskKind; id: number }
  | { t: 'answer'; k: AskKind; id: number; yes: boolean }
  /** An officer calls a game of hollowball, takes one up for their guild, or has the house play. A member takes a place on their side, or gives it up. */
  | { t: 'ball'; do: 'call' | 'meet' | 'house' | 'join' | 'leave' }
  /** Kicks the ball at this place. */
  | { t: 'kick'; x: number; z: number }
  /** Gives up a duel. */
  | { t: 'yield' }
  /** Steps up to someone's stall, or away from it with 0. */
  | { t: 'look'; id: number }
  /** Takes the hero's own stall down. */
  | { t: 'shut' }
  | { t: 'guild'; do: 'leave' | 'disband' | 'yield' }
  | { t: 'guild'; do: 'remove'; n: string }
  | { t: 'guild'; do: 'rank'; n: string; r: Rank }
  | { t: 'guild'; do: 'crest'; crest: string }
  | { t: 'guild'; do: 'war'; n: string }
  | { t: 'party'; do: 'leave' }
  | { t: 'party'; do: 'remove'; n: string }
  | { t: 'deal'; do: 'put'; id: string; q: number }
  | { t: 'deal'; do: 'take'; id: string }
  | { t: 'deal'; do: 'gold'; g: number }
  | { t: 'deal'; do: 'accept'; rev: number }
  | { t: 'deal'; do: 'wait' }
  | { t: 'deal'; do: 'close' };

// ---------------------------------------------------------------- REST

export interface UserView { id: string; email: string | null; guest: boolean; shards: number; vipUntil: number; owned: string[] }
export interface CharacterSummary { id: string; name: string; class: ClassId; level: number; resets: number; zone: ZoneId; look: Appearance }
export interface CharacterView {
  id: string; name: string; class: ClassId; level: number; exp: number; resets: number;
  str: number; agi: number; vit: number; ene: number; stat_points: number;
  gold: number; hp_potions: number; mp_potions: number; forge_charms: number; bag_rows: number;
  wing_skin: string | null; aura_skin: string | null; pet_active: number; zone: ZoneId;
  /** Skills learned, and the five on the bar. See skills.ts. */
  skills: string; bar: string;
  /** Trials done, and the points that stay after an ascension on top of 120 for each. */
  trial: number; boon: number;
  /** Points eaten so far. */
  fruit: number;
  items: ItemRow[];
}
export interface ServerConfig { sandbox: boolean; hours: Timetable; raidPeriodMs: number; raidOpenMs: number; now: number }
export interface Session { user: UserView; characters: CharacterSummary[]; config: ServerConfig }
/** What was in a casket: a piece, some jewels, or gold when `b` is missing. */
export interface CasketResult { b?: string; up: number; op: string; q: number }
/** What came out of the crucible. Without `b`, the work failed, and `core` says whether a piece lived through it. */
export interface CrucibleResult { b?: string; up: number; op: string; core?: string }
export interface ForgeResult { outcome: 'success' | 'downgrade' | 'break' | 'protected' | 'enriched' | 'spoiled'; upgrade: number }
