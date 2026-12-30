import type { Vec, Zone } from './world';

/** Rules for heroes who fight each other, alone or as guilds. The server decides with these numbers and the client shows them. */

// ---------------------------------------------------------------- blood and law

/** Nobody can strike or be struck by another hero before this level. */
export const RIVAL_LEVEL = 50;
/** Whoever has just arrived or got up again is left alone for this long, unless they strike first. */
export const GRACE_MS = 12_000;
/** Whoever strikes an innocent hero can be struck by anyone for this long. */
export const WRATH_MS = 60_000;
/** How long two heroes stay each other's enemies after the last blow between them. */
export const QUARREL_MS = 20_000;
/** Seconds of infamy for killing an innocent. They run out in the wilds, faster for those who hunt monsters. */
export const MARK_S = 1200;
export const MARKS_MAX = 10;
export const PENANCE_S = 8;

/** 0 free, 1 marked, 2 outlaw, 3 reaver. */
export type Standing = 0 | 1 | 2 | 3;
export const STANDING = ['Free', 'Marked', 'Outlaw', 'Reaver'] as const;
/** Over their heads and in windows. The last one is for a hero who struck an innocent a moment ago. */
export const STANDING_COLOR = ['#dfe6ff', '#ffb066', '#ff7a4a', '#ff3f3f'] as const;
export const WRATH_COLOR = '#ffd05a';
export const marksOf = (infamy: number) => Math.ceil(infamy / MARK_S);
export const standingOf = (infamy: number): Standing => { const m = marksOf(infamy); return m >= 4 ? 3 : m >= 2 ? 2 : m ? 1 : 0; };
/** What a marked hero leaves behind when another hero brings them down: a share of their gold, and perhaps a piece out of the bag. */
export const FORFEIT: readonly { gold: number; piece: number }[] = [{ gold: 0, piece: 0 }, { gold: 0.1, piece: 0 }, { gold: 0.2, piece: 0.25 }, { gold: 0.3, piece: 0.5 }];

// ---------------------------------------------------------------- duels

export const DUEL = {
  level: 15,
  /** Whoever brings the other down this often wins. */
  falls: 3,
  /** Reach of the ring, and how long a fighter may stand outside it. */
  ring: 13, outMs: 5000,
  readyMs: 4000, restMs: 3000, ms: 240_000, overMs: 5000,
  /** How close two heroes must stand to agree on one. */
  range: 14,
} as const;

// ---------------------------------------------------------------- the pit

/** Whether a spot lies in the pit of the arena, where everyone fights everyone and nobody asks who started it. */
export const inPit = (zone: Zone, p: Vec) => !!zone.pit && Math.hypot(p.x - zone.pit.x, p.z - zone.pit.z) < zone.pit.r;
/** What the crowd throws to whoever wins a fight in the pit. */
export const purse = (level: number) => 40 + level * 12;
/** The crowd pays for the same loser once in this long. */
export const PURSE_MS = 45_000;

// ---------------------------------------------------------------- guilds

export const GUILD_LEVEL = 60;
export const GUILD_FEE = 100_000;
/** A guild has room for ten, and for one more with every ten levels of its master. */
export const guildCap = (level: number) => 10 + Math.floor(level / 10);
export type Rank = 0 | 1 | 2;
export const RANK = ['Member', 'Officer', 'Master'] as const;
export const isGuildName = (s: string) => /^[A-Za-z][A-Za-z0-9]*(?: [A-Za-z0-9]+)*$/.test(s) && s.length >= 3 && s.length <= 16;

/** A crest is eight by eight squares, written as one hexadecimal digit each, row by row. 0 is bare cloth. */
export const CREST = 8;
export const DYES = ['', '#f2ead6', '#9a968c', '#3b3a42', '#0e0d12', '#c8382e', '#7a1520', '#e8812c', '#f4c542', '#7fae3a', '#2f6b45', '#4fc3b4', '#3f7fd0', '#27366f', '#8a55c4', '#e58bb0'] as const;
export const isCrest = (s: string) => /^[0-9a-f]{64}$/.test(s) && /[1-9a-f]/.test(s);

export const WAR = {
  /** The first guild with this many points wins. */
  points: 20,
  ms: 20 * 60_000,
  /** What it is worth to bring down a member, an officer and the master. */
  worth: [1, 2, 5] as const,
  askMs: 60_000,
} as const;
