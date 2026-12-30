import type * as THREE from 'three';
import type { MobDef } from '../../shared/data';
import { B } from './rig';

/** How far a creature is through its stride, its blow and its fall. */
export interface Stride {
  phase: number;
  /** 0 standing, 1 walking. */
  walk: number;
  /** Progress of an attack from 0 to 1, or -1 between attacks. */
  strike: number;
  /** 0 alive, 1 lying dead. */
  fallen: number;
  t: number;
  /** Seconds since the start, which run on while everything else about it stands still. */
  clock: number;
}

/** Piecewise-linear keyframes with eased segments. */
export function kf(k: number, keys: [number, number][]) {
  for (let i = 1; i < keys.length; i++) {
    if (k <= keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb] = keys[i];
      const t = (k - a) / (b - a);
      return va + (vb - va) * t * t * (3 - 2 * t);
    }
  }
  return keys[keys.length - 1][1];
}

type Joints = THREE.Bone[];
const { sin, cos, max } = Math;
/** Rises to 1 just before the blow lands, and is back at 0 by the end. */
const wind = (k: number) => (k < 0 ? 0 : kf(k, [[0, 0], [0.32, 1], [0.5, 0], [1, 0]]));
const blow = (k: number) => (k < 0 ? 0 : kf(k, [[0, 0], [0.34, 0], [0.55, 1], [0.7, 1], [1, 0]]));

/** Eight legs move in two sets of four. */
function spider(b: Joints, s: Stride) {
  const { walk: w, fallen: f } = s, up = wind(s.strike), hit = blow(s.strike), breathe = sin(s.t * 0.9) * (1 - w);
  b[B.hips].position.y = 0.62 + breathe * 0.012 + abs2(s.phase) * 0.02 * w - f * 0.34;
  b[B.hips].rotation.set(-0.3 * up + 0.22 * hit, sin(s.phase) * 0.04 * w, f * 0.25);
  const legs = [B.armL, B.foreL, B.legL, B.shinL, B.armR, B.foreR, B.legR, B.shinR];
  legs.forEach((bone, i) => {
    const row = i % 4, side = i < 4 ? 1 : -1, beat = s.phase * 1.25 + (row % 2 ? Math.PI : 0) + (side > 0 ? 0 : Math.PI), swing = sin(beat), lift = max(0, cos(beat));
    // Lying dead, the legs fold up and inward.
    const raise = (lift * 0.32 * w + (row === 0 ? up * 0.75 - hit * 0.12 : 0) + sin(s.t * 0.7 + i * 1.7) * 0.015 * (1 - w)) * (1 - f) + f * (0.95 + 0.12 * sin(i * 2.1));
    b[bone].rotation.set(0, -swing * 0.3 * w * side * (1 - f) + (row === 0 ? -0.18 * side * up : 0), raise * side);
  });
  b[B.torso].rotation.set(0.05 * breathe - 0.12 * up + 0.16 * hit, -sin(s.phase) * 0.06 * w, 0);
  b[B.head].rotation.set(0.25 * hit, 0, 0);
  const snap = 0.12 * sin(s.t * 0.8) * (1 - w);
  b[B.off].rotation.set(-0.25 * up + 0.12 * hit, 0.35 * up - 0.3 * hit + snap * 0.5, 0.1 * up); b[B.main].rotation.set(-0.25 * up + 0.12 * hit, -0.35 * up + 0.3 * hit - snap * 0.5, -0.1 * up);
  // The tail coils back, then comes over the head.
  const sway = sin(s.t * 0.6) * 0.05;
  b[B.cape].rotation.set(-0.12 * up + 0.3 * hit - f * 0.7, sway, 0); b[B.cape2].rotation.set(-0.16 * up + 0.42 * hit - f * 0.5, sway, 0); b[B.cape3].rotation.set(-0.2 * up + 0.5 * hit - f * 0.4, sway, 0); b[B.skirt].rotation.set(-0.3 * up + 0.45 * hit, 0, 0);
}
const abs2 = (p: number) => Math.abs(sin(p * 1.25));

/** A trot: legs move in diagonal pairs. */
function hound(b: Joints, s: Stride) {
  const { walk: w, fallen: f } = s, up = wind(s.strike), hit = blow(s.strike), a = sin(s.phase), idle = sin(s.t * 0.8) * (1 - w);
  b[B.hips].position.set(0, 0.78 + abs2(s.phase * 0.8) * 0.05 * w - 0.05 * up + 0.04 * hit - f * 0.56, -0.34 + 0.22 * hit - 0.08 * up);
  b[B.hips].rotation.set((0.1 * up - 0.16 * hit) * (1 - f), 0, f * 1.42);
  b[B.torso].rotation.set(-0.12 * hit + 0.03 * idle + cos(s.phase) * 0.05 * w, a * 0.05 * w, 0);
  b[B.skirt].rotation.set(0.25 * up - 0.2 * hit, 0, 0);
  b[B.head].rotation.set(0.05 + 0.34 * up - 0.28 * hit + idle * 0.04 - f * 0.3, sin(s.t * 0.37) * 0.16 * (1 - w), 0);
  b[B.main].rotation.set(0.08 + 0.55 * max(up, hit * 0.4) + f * 0.4 + 0.04 * max(0, idle), 0, 0);
  const leg = (upper: B, lower: B, k: number, back: boolean) => { const lift = max(0, cos(k)); b[upper].rotation.set((-sin(k) * 0.62 * w - (back ? 0 : 0.7 * hit)) * (1 - f) - f * 0.3, 0, 0); b[lower].rotation.set((lift * (back ? 0.9 : 1.0) * w + (back ? 0 : 0.5 * hit)) * (1 - f) + f * 0.5, 0, 0); };
  const p = s.phase * 1.05;
  leg(B.armL, B.foreL, p, false); leg(B.armR, B.foreR, p + Math.PI, false); leg(B.legL, B.shinL, p + Math.PI, true); leg(B.legR, B.shinR, p, true);
  const wag = sin(s.t * 1.3) * 0.12;
  b[B.cape].rotation.set(0.35 * w + 0.2 * hit, wag, 0); b[B.cape2].rotation.set(0.2 * w, wag * 1.4, 0); b[B.cape3].rotation.set(0.1 * w, wag * 1.8, 0);
}

/** A ring of muscle: each length follows the one below it. */
function worm(b: Joints, s: Stride) {
  const { walk: w, fallen: f } = s, up = wind(s.strike), hit = blow(s.strike);
  const parts = [B.torso, B.skirt, B.cape, B.cape2];
  parts.forEach((bone, i) => { const k = s.t * 0.75 - i * 0.8; b[bone].rotation.set((sin(k) * 0.05 + 0.07 * w - 0.13 * up + 0.22 * hit) * (1 - f) + f * 0.42, cos(k * 0.8) * 0.045, sin(k * 0.7) * 0.05 * (1 - f)); });
  b[B.hips].position.y = -0.04 * sin(s.phase) * w - 0.12 * up - f * 0.25;
  b[B.head].rotation.set(-0.1 * up - 0.3 * hit + f * 0.3, 0, 0);
  // The jaws breathe, then gape.
  const open = 0.06 + sin(s.t * 0.9) * 0.05 + 0.6 * up - 0.18 * hit + f * 0.5;
  b[B.armL].rotation.set(-open, open, 0); b[B.armR].rotation.set(-open, -open, 0); b[B.foreL].rotation.set(open, open, 0); b[B.foreR].rotation.set(open, -open, 0);
}

/** Three heads that never agree, on a body that takes its time. */
function hydra(b: Joints, s: Stride) {
  const { walk: w, fallen: f } = s, up = wind(s.strike), hit = blow(s.strike), a = s.phase * 0.8, live = 1 - f;
  b[B.hips].position.y = 0.8 + Math.abs(sin(a)) * 0.05 * w + sin(s.t * 0.5) * 0.015 - f * 0.42;
  b[B.hips].rotation.set(-0.07 * up + 0.09 * hit, sin(a) * 0.05 * w, sin(a) * 0.04 * w + f * 0.3);
  const neck = (base: B, top: B, skull: B, side: number, lag: number) => {
    const t = s.t * 0.55 + lag, y = sin(t) * 0.2 * live, x = sin(t * 0.8 + 1) * 0.09 * live;
    b[base].rotation.set(x - 0.3 * up + 0.42 * hit + f * 0.75, y * 0.6, -side * (0.1 * sin(t * 0.7)) * live + side * f * -0.5);
    b[top].rotation.set(x * 1.3 - 0.35 * up + 0.4 * hit + f * 0.5, y, 0);
    b[skull].rotation.set(-x * 1.6 + 0.4 * up - 0.45 * hit + 0.05 - f * 0.2, y * 0.6, 0);
  };
  neck(B.torso, B.head, B.cape, 0, 0); neck(B.armL, B.foreL, B.off, 1, 2.1); neck(B.armR, B.foreR, B.main, -1, 4.3);
  b[B.skirt].rotation.set(0.1 + 0.06 * sin(s.t * 0.9) + 0.6 * up - 0.05 * hit + f * 0.3, 0, 0);
  const leg = (bone: B, k: number) => b[bone].rotation.set((-sin(k) * 0.4 * w) * live, 0, max(0, cos(k)) * 0.12 * w * (bone === B.legL || bone === B.shinL ? 1 : -1));
  leg(B.legL, a); leg(B.legR, a + Math.PI); leg(B.shinL, a + Math.PI); leg(B.shinR, a);
  b[B.cape2].rotation.set(0, sin(s.t * 0.5) * 0.16 * live + sin(a) * 0.12 * w, 0); b[B.cape3].rotation.set(0, sin(s.t * 0.5 - 0.9) * 0.26 * live, 0);
}

/** What a naga has below the belt: waves that run from the hips to the tip of the tail. */
export function slither(b: Joints, phase: number, w: number, fallen: number) {
  const chain = [B.skirt, B.legL, B.cape, B.cape2, B.cape3, B.shinL, B.legR], k = 0.05 + 0.2 * w, live = 1 - fallen;
  chain.forEach((bone, i) => {
    const t = phase * (0.5 + 0.35 * w) - i * 0.85;
    // The upright part sways, the part on the ground turns from side to side.
    if (i < 2) b[bone].rotation.set((0.1 * w + sin(t) * 0.02) * live, 0, sin(t) * (0.03 + 0.05 * w) * live);
    else b[bone].rotation.set(i === 2 ? -0.15 * w * live : 0, sin(t) * k * live, 0);
  });
}

/** On the wing: a slow, heavy beat with the body riding it. `rest` is the height of the hips and `up` how far it stands upright. */
const flier = (rest: number, keel: number, reach: number, slow: number) => (b: Joints, s: Stride) => {
  const { walk: w, fallen: f } = s, up = wind(s.strike), hit = blow(s.strike), live = 1 - f, beat = s.clock * 5.2 * slow + s.phase * 0.32, flap = sin(beat), late = sin(beat - 0.85);
  // Every downstroke lifts it, and the blow is a stoop: back and up, then down and through.
  b[B.hips].position.set(0, (rest - cos(beat - 0.4) * 0.07 + sin(s.t * 0.4) * 0.05 + 0.28 * up - 0.42 * hit) * live + f * 0.3, (-0.26 * up + reach * hit) * live);
  b[B.hips].rotation.set((keel + 0.16 * w - 0.38 * up + 0.42 * hit) * live + f * 0.12, 0, sin(s.t * 0.33) * 0.05 * live + f * 0.55);
  b[B.torso].rotation.set(-0.05 * flap * live - 0.12 * up + 0.12 * hit, 0, 0);
  const inner = (0.08 + 0.5 * flap + 0.55 * up - 0.75 * hit) * live - f * 0.95, outer = (0.02 + 0.52 * late + 0.3 * up - 0.35 * hit) * live + f * 0.5, sweep = (-0.12 * w - 0.35 * hit) * live - f * 0.8;
  b[B.armL].rotation.set(-0.1 * late * live, -sweep, inner); b[B.armR].rotation.set(-0.1 * late * live, sweep, -inner);
  b[B.foreL].rotation.set(0, -sweep * 0.6, outer); b[B.foreR].rotation.set(0, sweep * 0.6, -outer);
  // The head stays level whatever the body does.
  const level = -(keel * 0.9 + 0.14 * w - 0.34 * up + 0.3 * hit) * live, look = sin(s.t * 0.27) * 0.22 * (1 - w) * live;
  if (rest > 1.45) b[B.skirt].rotation.set(level * 0.5 - 0.22 * up + 0.3 * hit + f * 0.5 + sin(s.t * 0.6) * 0.04, look * 0.5, 0);
  b[B.head].rotation.set(level * (rest > 1.45 ? 0.5 : 1) + 0.12 * up - 0.12 * hit, look, 0);
  b[B.main].rotation.set(0.06 + 0.42 * up + 0.3 * hit * (1 - hit * 0.6) + f * 0.35, 0, 0);
  // Talons trail, then swing to the front.
  const legs = (0.5 + 0.35 * w + 0.3 * up - 1.55 * hit) * live + f * 0.9 + 0.08 * late * live;
  b[B.legL].rotation.set(legs, 0, 0.06); b[B.legR].rotation.set(legs + 0.1 * live, 0, -0.06); b[B.shinL].rotation.set((0.55 - 0.45 * hit) * live, 0, 0); b[B.shinR].rotation.set((0.65 - 0.5 * hit) * live, 0, 0);
  const wave = (lag: number) => sin(s.clock * 2.1 - lag) * 0.1 * live, lift = (0.1 * late - 0.25 * hit + 0.2 * up) * live - f * 0.15;
  b[B.cape].rotation.set(lift + wave(0) * 0.6 - keel * 0.6, wave(0.4), 0); b[B.cape2].rotation.set(lift * 0.7 + wave(1) * 0.8, wave(1.4) * 1.3, 0); b[B.cape3].rotation.set(lift * 0.4 + wave(2), wave(2.4) * 1.6, 0);
};

/** Iron that takes a beating until something gives, and then goes over backwards. */
const portcullis = (b: Joints, s: Stride) => {
  const f = Math.min(1, s.fallen * 1.25), land = f * f;
  b[B.hips].rotation.set(-1.52 * land, 0, 0);
};
/** The doors of the cage swing open, and what was inside is no longer there. */
const reliquary = (b: Joints, s: Stride) => {
  const f = s.fallen, open = f * (2 - f) * 1.9;
  b[B.armL].rotation.set(0, open, 0); b[B.armR].rotation.set(0, -open, 0);
  b[B.main].rotation.set(0, s.clock * 0.7, 0); b[B.main].position.y = 1.75 + sin(s.clock * 1.6) * 0.05 + f * 0.6; b[B.main].scale.setScalar(max(0.001, 1 - f * 1.4));
};

export const GAITS: Partial<Record<MobDef['model'], (b: Joints, s: Stride) => void>> = { spider, hound, worm, hydra, harpy: flier(1.42, 0.3, 0.7, 1.15), drake: flier(1.5, 0.02, 0.55, 0.82), roc: flier(1.5, 0.05, 0.6, 0.95), portcullis, reliquary };
