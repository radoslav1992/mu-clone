import { PIT_GATE, type Vec } from './world';

/** Hollowball: two guilds, one ball, and the west and east gates of the Hollowring for goals. The server plays by these rules and the client shows them. */
export const BALL = {
  /** The first side with this many goals wins, or whoever is ahead when the time is up. */
  goals: 5, ms: 6 * 60_000,
  /** Most on a side. Adventurers make up the numbers, to three on each side at least. */
  most: 5, least: 3,
  /** How long a guild waits for another to answer. After that the house plays them. */
  callMs: 60_000,
  /** How long both sides have to gather, against a guild and against the house. */
  gatherMs: 20_000, houseMs: 8000,
  readyMs: 3500, goalMs: 4200, overMs: 9000,
  /** The ball itself, and how close a hero must be to kick it. */
  r: 0.5, reach: 2.1, kickMs: 450,
  /** What a goal measures from its middle to a post, and from the sand to the bar. */
  mouth: PIT_GATE - 0.2, bar: 2.3,
  /** Rank it takes to call a game or to answer one: an officer's. */
  rank: 1,
  /** Purses for winning, for a draw and for losing. They are paid in full once a game has been played for this long. */
  purses: [12, 7, 4] as const, fullMs: 180_000,
} as const;

/** The pitmaster's own people. They play whoever finds nobody else. */
export const HOUSE = {
  name: 'The Ringhands',
  crest: '0088880008777780877007788700007887000078877007780877778000888800',
} as const;

export type BallPhase = 'call' | 'gather' | 'ready' | 'on' | 'goal' | 'over';
/** Whether the gates of the pit are shut, so that nobody walks in or out. */
export const pitched = (p: BallPhase | undefined) => p === 'ready' || p === 'on' || p === 'goal' || p === 'over';
/** Which way a side's own goal lies: the first one keeps the west gate. */
export const ownGoal = (side: 0 | 1) => (side ? 1 : -1);

/** `y` is the height of its lowest point over the sand. */
export interface Ball extends Vec { y: number; vx: number; vz: number; vy: number }
export const newBall = (): Ball => ({ x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 });

const STEP = 0.025;
/** Moves the ball on by a moment inside a pit of this size. Answers with the goal it has gone into, 0 for the west one and 1 for the east one, or with -1. */
export function roll(b: Ball, dt: number, pit: number): -1 | 0 | 1 {
  for (let left = dt; left > 1e-4; left -= STEP) {
    const s = Math.min(left, STEP);
    b.vy -= 17 * s;
    b.x += b.vx * s; b.z += b.vz * s; b.y += b.vy * s;
    if (b.y <= 0) { b.y = 0; b.vy = b.vy < -1.6 ? -b.vy * 0.48 : 0; }
    const v = Math.hypot(b.vx, b.vz), k = v ? Math.max(0, v - (b.y < 0.04 ? 1.3 + v * 0.55 : v * 0.05) * s) / v : 0;
    b.vx *= k; b.vz *= k;
    const d = Math.hypot(b.x, b.z);
    if (d <= pit - BALL.r) continue;
    if (Math.abs(b.z) < BALL.mouth - BALL.r * 0.6 && b.y + BALL.r < BALL.bar) { if (Math.abs(b.x) > pit + BALL.r) return b.x < 0 ? 0 : 1; continue; }
    // Off the rail, or off a post.
    const nx = b.x / d, nz = b.z / d, out = b.vx * nx + b.vz * nz;
    b.x = nx * (pit - BALL.r); b.z = nz * (pit - BALL.r);
    if (out > 0) { b.vx -= 1.66 * out * nx; b.vz -= 1.66 * out * nz; }
  }
  return -1;
}
/** Kicks the ball at a place: the further off that is, the harder, and the higher it flies. Answers with how hard, from 0 to 1. */
export function boot(b: Ball, at: Vec) {
  const dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz) || 1, k = Math.max(0, Math.min(1, (d - 2) / 13)), v = 8 + 11 * k;
  b.vx = (dx / d) * v; b.vz = (dz / d) * v; b.vy = 1.4 + 4.8 * k;
  return k;
}
