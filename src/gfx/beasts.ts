import * as THREE from 'three';
import { boulder } from './nature';
import { PI, along, belt, cape, greathelm, greaves, human, lathe, mid, pauldrons, shell, smooth, vambraces, web, type Look } from './parts';
import { B, HUMAN, P, type Bones, type PartOpts, type RigBuilder, type Weights } from './rig';
import { Clay, blade, drape, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { leaf } from './wilds';

/**
 * Creatures that are not built like people. Each one lays the shared set of bones out its own way,
 * and `gaits.ts` knows how to move that layout.
 */

const lay = (over: Partial<Record<B, Bones[number]>>): Bones => HUMAN.map((b, i) => over[i as B] ?? b);
/** Bones a creature has no use for stay at its root. */
const own = (over: Partial<Record<B, Bones[number]>>): Bones => HUMAN.map((_, i) => over[i as B] ?? [i ? 0 : -1, 0, 0, 0]);
const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const LEGS = [B.armL, B.foreL, B.legL, B.shinL] as const;
/** Spreads a long part over a chain of bones by how far along z or y it lies. */
const chain = (axis: 'y' | 'z', stops: [at: number, bone: B][]): Weights => (_x, y, z) => {
  const t = axis === 'y' ? y : z;
  for (let i = 1; i < stops.length; i++) if (t >= Math.min(stops[i - 1][0], stops[i][0]) && t <= Math.max(stops[i - 1][0], stops[i][0])) {
    const k = smooth(Math.abs((t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])), 0, 1);
    return [[stops[i - 1][1], 1 - k], [stops[i][1], k]];
  }
  const first = Math.abs(t - stops[0][0]) < Math.abs(t - stops[stops.length - 1][0]);
  return [[stops[first ? 0 : stops.length - 1][1], 1]];
};

// ---------------------------------------------------------------- things with eight legs

/** Tomb Weaver, Widow Matriarch, Reef Crawler, Dune Scorpion, Emperor Scorpion, Barkback Beetle. */
export function spider(r: RigBuilder, skin: number) {
  const crab = skin === 2, beetle = skin === 5, sting = skin > 2 && !beetle, big = skin === 1 || skin === 4;
  const hide = ['#4c4438', '#1c1518', '#24484c', '#7e4a20', '#241c26', '#4a3a26'][skin], pale = ['#7a7058', '#3a1c22', '#6a8a7a', '#a8763a', '#4a3448', '#8a7448'][skin], mark = ['#a89c78', '#a81420', '#a04a2a', '#4a2812', '#d09a34', '#2a2016'][skin], eye = ['#9aff6a', '#ff2a3a', '#ffd06a', '#ff9a2a', '#ff5a1e', '#ffd84a'][skin];
  const layer = sting || crab || beetle ? Skin.bone : skin === 1 ? Skin.scale : Skin.hair, metal = skin === 4 ? 0.35 : 0;
  r.bones = own({
    [B.hips]: [-1, 0, 0.62, 0], [B.torso]: [0, 0, 0.66, -0.2], [B.head]: [0, 0, 0.6, 0.26],
    [B.armL]: [0, 0.15, 0.6, 0.19], [B.foreL]: [0, 0.18, 0.6, 0.07], [B.legL]: [0, 0.18, 0.6, -0.06], [B.shinL]: [0, 0.15, 0.6, -0.17],
    [B.armR]: [0, -0.15, 0.6, 0.19], [B.foreR]: [0, -0.18, 0.6, 0.07], [B.legR]: [0, -0.18, 0.6, -0.06], [B.shinR]: [0, -0.15, 0.6, -0.17],
    [B.off]: [0, 0.13, 0.58, 0.28], [B.main]: [0, -0.13, 0.58, 0.28],
    [B.cape]: [B.torso, 0, 0.7, -0.78], [B.cape2]: [B.cape, 0, 0.98, -1.04], [B.cape3]: [B.cape2, 0, 1.36, -0.98], [B.skirt]: [B.cape3, 0, 1.62, -0.66],
  });
  r.bound = [0.8, 2];
  const o: PartOpts = { c: hide, layer, metal }, joint: PartOpts = { ...o, c: `#${new THREE.Color(hide).lerp(new THREE.Color(pale), 0.45).getHexString()}` };
  // The legs: up and out from the body to a high knee, then down to a claw.
  LEGS.forEach((bone, i) => {
    const a = [0.95, 0.3, -0.3, -0.98][i], s = Math.sin(a), c = Math.cos(a), hip: V3 = [i % 3 ? 0.18 : 0.15, 0.6, [0.19, 0.07, -0.06, -0.17][i]];
    const kneeR = crab ? 0.42 : sting ? 0.4 : beetle ? 0.38 : 0.36, kneeY = crab ? 0.82 : sting ? 0.8 : beetle ? 0.74 : 1.02, footR = crab ? 0.78 : sting ? 0.8 : beetle ? 0.7 : 0.86, w = crab ? 0.062 : sting ? 0.05 : beetle ? 0.048 : 0.042;
    const at = (d: number, y: number): V3 => [hip[0] + c * d, y, hip[2] + s * d], knee = at(kneeR, kneeY), shin = at(kneeR + (footR - kneeR) * 0.62, kneeY * 0.42), foot = at(footR, 0.01);
    r.pair(tube([hip, at(kneeR * 0.5, mid(0.6, kneeY, 0.62)), knee], [w * 0.9, w * 1.25, w * 0.85], { seg: 8, steps: 7 }), bone, o);
    r.pair(tube([knee, at(mid(kneeR, footR, 0.35), kneeY * 0.78), shin], [w * 0.8, w * 0.95, w * 0.6], { seg: 7, steps: 6 }), bone, o);
    r.pair(tube([shin, at(mid(kneeR, footR, 0.9), 0.14), foot], [w * 0.55, w * 0.4, 0.004], { seg: 6, steps: 5 }), bone, { ...o, c: mark });
    r.pair(P.ball, bone, { ...joint, at: knee, scale: w * 2.0 }); r.pair(P.ball, bone, { ...joint, at: shin, scale: w * 1.4 }); r.pair(P.ball, bone, { ...joint, at: hip, scale: w * 2.8 });
    // Bristles on hunters, spines on the armoured ones.
    const spikes = skin === 0 ? 7 : skin === 1 ? 6 : 3;
    for (let k = 0; k < spikes; k++) {
      const t = 0.15 + (k / spikes) * 0.8, q = t < 0.5 ? at(kneeR * t * 2, mid(0.6, kneeY, t * 2) + w) : at(mid(kneeR, footR, (t - 0.5) * 1.3), mid(kneeY, 0.3, (t - 0.5) * 1.7) + w * 0.8), out: V3 = [c * 0.35, 0.8, s * 0.35 + (k % 2 ? 0.4 : -0.4)];
      const l = sting ? 0.07 : skin === 1 ? 0.13 : 0.08;
      r.pair(tube([q, add3(q, out, l)], [sting || skin === 1 ? 0.014 : 0.006, 0.001], { seg: 4, steps: 1 }), bone, { ...o, c: skin === 1 ? mark : pale });
    }
  });
  if (crab) {
    // One broad shell, rough with barnacles and weed, eyes on stalks, and a claw on each side as big as a man's chest.
    const c = new Clay(0.024, { c: hide, layer, k: 0.05 });
    c.ball(B.hips, [0, 0.66, -0.1], [0.46, 0.19, 0.38]).ball(B.hips, [0, 0.74, -0.12], [0.34, 0.16, 0.28]).ball(B.hips, [0, 0.54, 0], [0.32, 0.12, 0.28], { c: pale }).ball(B.head, [0, 0.62, 0.26], [0.16, 0.09, 0.08], { c: pale, k: 0.03 });
    c.pair(B.hips, B.hips, (n, q) => { for (let i = 0; i < 5; i++) c.limb(n, [q * (0.36 + Math.sin(i * 0.8) * 0.07), 0.68, 0.2 - i * 0.12], [q * (0.5 + Math.sin(i * 0.8) * 0.07), 0.7, 0.24 - i * 0.14], 0.045, 0.012, { c: mark, k: 0.02 }); });
    r.clay(c);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.09 + (i % 4) * 0.075, x = Math.cos(a) * d, z = -0.12 + Math.sin(a) * d; r.add(lathe([[0.5, 0], [0.42, 0.35], [0.2, 0.8], [0.13, 0.7], [0, 0.35]], 8), B.hips, { c: '#b9b29a', layer: Skin.bone, at: [x, 0.86 - d * d * 1.3, z], rot: [Math.sin(a) * d * 1.6, 0, -Math.cos(a) * d * 1.6], scale: 0.075 + (i % 3) * 0.022 }); }
    for (let i = 0; i < 5; i++) r.add(tube([[-0.16 + i * 0.09, 0.9, -0.2], [-0.2 + i * 0.1, 1.06 + (i % 2) * 0.06, -0.28], [-0.24 + i * 0.12, 1.0, -0.4]], [0.016, 0.013, 0.002], { seg: 5, steps: 6, squash: 0.35 }), B.hips, { c: i % 2 ? '#3a6a3a' : '#5a7a34', layer: Skin.leather });
    r.pair(tube([[0.07, 0.68, 0.3], [0.09, 0.82, 0.36]], [0.016, 0.02], { seg: 6, steps: 2 }), B.head, o); r.pair(P.ball, B.head, { c: eye, glow: 1.2, layer: Skin.bone, at: [0.092, 0.845, 0.368], scale: 0.055 });
    for (const x of [0.03, 0.07]) r.pair(tube([[x, 0.58, 0.32], [x * 0.9, 0.52, 0.37], [x * 0.5, 0.48, 0.34]], [0.018, 0.014, 0.004], { seg: 5 }), B.head, { ...o, c: pale });
  } else if (sting) {
    // Plates overlap from the head to the root of the tail.
    const c = new Clay(0.022, { c: hide, layer, metal, k: 0.022 });
    c.ball(B.hips, [0, 0.62, 0.14], [0.2, 0.11, 0.17]).ball(B.hips, [0, 0.64, 0.0], [0.23, 0.125, 0.12]);
    for (let i = 0; i < 5; i++) c.ball(B.torso, [0, 0.655 + Math.sin(i * 0.7) * 0.015, -0.14 - i * 0.125], [0.25 - i * i * 0.0085, 0.13 - i * 0.008, 0.095]);
    c.ball(B.hips, [0, 0.55, -0.1], [0.17, 0.08, 0.3], { c: pale }).pair(B.hips, B.hips, (n, q) => c.ball(n, [q * 0.06, 0.685, 0.24], [0.045, 0.045, 0.05], { c: mark, k: 0.02 }));
    r.clay(c);
    // The tail, bead by bead, up and over the back.
    const path: [B, V3, number][] = [[B.cape, [0, 0.72, -0.8], 0.1], [B.cape, [0, 0.8, -0.93], 0.096], [B.cape2, [0, 0.96, -1.03], 0.092], [B.cape2, [0, 1.15, -1.07], 0.088], [B.cape3, [0, 1.34, -1.0], 0.084], [B.cape3, [0, 1.5, -0.86], 0.08], [B.skirt, [0, 1.6, -0.68], 0.092]];
    const t = new Clay(0.02, { c: hide, layer, metal, k: 0.014 });
    path.forEach(([b, at, w], i) => t.ball(b, at, [w * 0.95, w * 1.05, w * 1.05]).ball(b, add3(at, [0, w * 0.75, i < 4 ? -w * 0.5 : w * 0.2]), [w * 0.35, w * 0.4, w * 0.5], { c: mark }));
    r.clay(t);
    r.add(tube([[0, 1.63, -0.6], [0, 1.65, -0.46], [0, 1.55, -0.34], [0, 1.42, -0.32]], [0.07, 0.05, 0.026, 0.002], { seg: 9, steps: 12 }), B.skirt, { c: skin === 4 ? '#ffb03a' : '#3a1c0c', glow: skin === 4 ? 0.5 : 0, layer: Skin.bone });
    r.add(P.ball, B.skirt, { c: eye, glow: 1.3, layer: Skin.bone, at: [0, 1.6, -0.6], scale: [0.09, 0.07, 0.11] });
    if (skin === 4) {
      const gold = { c: mark, metal: 0.92, layer: Skin.plate };
      for (let i = 0; i < 5; i++) r.pair(tube([[0.16 - i * 0.014, 0.74, -0.1 - i * 0.12], [0.24 - i * 0.016, 0.86, -0.14 - i * 0.125], [0.25 - i * 0.016, 1.0 - i * 0.02, -0.24 - i * 0.13]], [0.034, 0.024, 0.002], { seg: 6 }), B.torso, gold);
      for (let i = 0; i < 5; i++) r.add(tube([[-0.05 + i * 0.025, 0.72, 0.26], [-0.1 + i * 0.05, 0.86 + (i === 2 ? 0.08 : 0), 0.24], [-0.13 + i * 0.065, 1.0 + (i === 2 ? 0.1 : 0), 0.16]], [0.022, 0.016, 0.002], { seg: 5 }), B.head, gold);
      for (let i = 0; i < 4; i++) r.add(new THREE.TorusGeometry(0.236 - i * 0.012, 0.012, 6, 26), B.torso, { ...gold, at: [0, 0.65, -0.2 - i * 0.125], scale: [1, 0.55, 1] });
    }
    r.pair(P.ball, B.head, { c: eye, glow: 1.6, layer: Skin.bone, at: [0.06, 0.71, 0.275], scale: 0.036 }); r.pair(P.ball, B.head, { c: eye, glow: 1.4, layer: Skin.bone, at: [0.11, 0.68, 0.262], scale: 0.022 });
    r.pair(tube([[0.05, 0.6, 0.32], [0.06, 0.58, 0.42], [0.02, 0.55, 0.45]], [0.03, 0.022, 0.003], { seg: 6 }), B.head, { ...o, c: mark });
  } else if (beetle) {
    // Two halves of bark for a back, with the moss still on, and a forked horn in front.
    const c = new Clay(0.022, { c: hide, layer, k: 0.035 });
    c.ball(B.torso, [0, 0.72, -0.4], [0.37, 0.27, 0.46]).ball(B.hips, [0, 0.68, 0.06], [0.28, 0.19, 0.2]).ball(B.head, [0, 0.62, 0.28], [0.16, 0.11, 0.12]).ball(B.torso, [0, 0.56, -0.34], [0.28, 0.14, 0.38], { c: pale });
    c.limb(B.torso, [0, 1.02, -0.02], [0, 0.98, -0.78], 0.014, 0.016, { mode: 'cut', c: mark, k: 0.02 }); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) c.limb(B.torso, [q * (0.07 + i * 0.075), 0.99 - i * i * 0.016, -0.12 - i * 0.02], [q * (0.05 + i * 0.07), 0.95 - i * i * 0.016, -0.74 + i * 0.05], 0.008, 0.01, { mode: 'cut', k: 0.014 });
    r.clay(c);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.08 + (i % 4) * 0.07, x = Math.cos(a) * d, z = -0.42 + Math.sin(a) * d * 1.3; r.add(boulder(9 + i, 2, 0.35), B.torso, { c: ['#6d8040', '#86984e', '#55702f'][i % 3], layer: Skin.hair, at: [x, 0.985 - x * x * 1.9 - (z + 0.4) ** 2 * 1.2, z], rot: [0, i, -x * 1.6], scale: 0.075 + (i % 3) * 0.02 }); }
    for (const [x, z] of [[0.13, -0.25], [-0.17, -0.55]]) { r.add(tube([[x, 0.95, z], [x * 1.12, 1.07, z]], [0.014, 0.012], { seg: 6, steps: 1 }), B.torso, { c: '#e0d4b0', layer: Skin.bone }); r.add(P.dome, B.torso, { c: '#b8502a', layer: Skin.leather, at: [x * 1.12, 1.05, z], scale: [0.11, 0.09, 0.11] }); }
    r.add(tube([[0, 0.7, 0.34], [0, 0.82, 0.5], [0, 0.98, 0.58]], [0.05, 0.036, 0.022], { seg: 8, steps: 9 }), B.head, { ...o, c: mark }); r.pair(tube([[0, 0.95, 0.57], [0.07, 1.05, 0.6], [0.09, 1.14, 0.54]], [0.024, 0.017, 0.002], { seg: 6, steps: 7 }), B.head, { ...o, c: mark });
    r.pair(tube([[0.07, 0.58, 0.36], [0.13, 0.56, 0.48], [0.05, 0.54, 0.56]], [0.032, 0.026, 0.002], { seg: 7, steps: 8 }), B.head, { ...o, c: mark }); r.pair(P.ball, B.head, { c: eye, glow: 1.5, layer: Skin.bone, at: [0.11, 0.66, 0.34], scale: 0.042 });
  } else {
    // A small front, a huge back, and more eyes than it needs.
    const c = new Clay(0.024, { c: hide, layer, k: 0.04 }), s = big ? 1.12 : 1;
    c.ball(B.hips, [0, 0.62, 0.06], [0.2, 0.125, 0.22]).ball(B.hips, [0, 0.66, 0.13], [0.13, 0.1, 0.12]).ball(B.head, [0, 0.6, 0.29], [0.13, 0.1, 0.09]).limb(B.torso, [0, 0.62, -0.12], [0, 0.68, -0.24], 0.06, 0.08);
    c.ball(B.torso, [0, 0.76, -0.55], [0.33 * s, 0.29 * s, 0.4 * s], { k: 0.07 }).ball(B.torso, [0, 0.66, -0.94 * (big ? 1.04 : 1)], [0.07, 0.06, 0.08], { c: pale });
    // The mark on its back: a long pale skull on the weaver, a red hourglass on the widow.
    if (skin === 0) c.ball(B.torso, [0, 1.05, -0.5], [0.12, 0.09, 0.14], { mode: 'paint', c: mark, k: 0.03 }).ball(B.torso, [0, 0.98, -0.74], [0.07, 0.12, 0.12], { mode: 'paint', c: mark, k: 0.03 }).pair(B.torso, B.torso, (n, q) => { c.ball(n, [q * 0.05, 1.07, -0.44], [0.03, 0.07, 0.035], { mode: 'paint', c: '#1c1712', k: 0.015 }); for (let i = 0; i < 3; i++) c.limb(n, [q * 0.16, 0.98, -0.44 - i * 0.14], [q * 0.32, 0.8, -0.42 - i * 0.15], 0.022, 0.014, { mode: 'paint', c: pale, k: 0.015 }); });
    else c.ball(B.torso, [0, 1.09, -0.44], [0.12, 0.1, 0.11], { mode: 'paint', c: mark, glow: 0.35, k: 0.02 }).ball(B.torso, [0, 1.06, -0.7], [0.14, 0.12, 0.12], { mode: 'paint', c: mark, glow: 0.35, k: 0.02 }).ball(B.torso, [0, 1.1, -0.56], [0.045, 0.1, 0.09], { mode: 'paint', c: mark, glow: 0.35, k: 0.02 });
    r.clay(c);
    if (skin === 0) for (let i = 0; i < 60; i++) { const a = i * 2.4, h = 0.1 + (i / 60) * 0.9, w = Math.sqrt(1 - (h - 0.1) ** 2 * 0.9), n: V3 = [Math.cos(a) * w, h, Math.sin(a) * w], q: V3 = [n[0] * 0.32, 0.76 + n[1] * 0.28, -0.55 + n[2] * 0.39]; r.add(tube([q, add3(q, [n[0], n[1] * 0.7, n[2] - 0.6], 0.075)], [0.006, 0.001], { seg: 3, steps: 1 }), B.torso, { c: i % 3 ? '#8a7e60' : '#c8bc94', layer: Skin.hair }); }
    else {
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.9; r.add(tube([[Math.sin(a) * 0.12, 0.72, 0.16 - Math.cos(a) * 0.02], [Math.sin(a) * 0.2, 0.88 - Math.abs(i - 3) * 0.015, 0.12], [Math.sin(a) * 0.22, 1.06 - Math.abs(i - 3) * 0.035, 0.02]], [0.026, 0.018, 0.002], { seg: 6 }), B.hips, { c: '#d8c8a8', layer: Skin.bone }); }
      for (let i = 0; i < 9; i++) r.add(tube([[0, 1.1 - (i / 9) ** 2 * 0.3, -0.3 - i * 0.075], [0, 1.22 - (i / 9) ** 2 * 0.32, -0.36 - i * 0.08]], [0.022, 0.002], { seg: 5, steps: 2 }), B.torso, { c: mark, layer: Skin.bone });
      // Eggs, carried below in a net of silk.
      for (let i = 0; i < 9; i++) r.add(P.ball, B.torso, { c: '#d8d0bc', layer: Skin.cloth, at: [Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), 0.47 - Math.sqrt(i) * 0.008, -0.62 + Math.sin(i * 2.4) * 0.065 * Math.sqrt(i)], scale: 0.12 });
    }
    for (const [x, y, z, w] of [[0.034, 0.655, 0.366, 0.042], [0.085, 0.64, 0.35, 0.03], [0.05, 0.695, 0.338, 0.026], [0.108, 0.678, 0.31, 0.022]]) r.pair(P.ball, B.head, { c: eye, glow: 1.5, layer: Skin.bone, at: [x, y, z], scale: w });
    r.pair(tube([[0.05, 0.57, 0.34], [0.062, 0.52, 0.42], [0.05, 0.42, 0.42]], [0.038, 0.032, 0.02], { seg: 7 }), B.head, { ...o, c: pale }); r.pair(tube([[0.05, 0.43, 0.42], [0.04, 0.36, 0.41], [0.015, 0.3, 0.37]], [0.018, 0.012, 0.001], { seg: 6 }), B.head, { c: skin ? '#c8b088' : '#2a1c12', layer: Skin.bone });
  }
  // The front pair of limbs: feelers on a spider, pincers on the others.
  if (skin < 2 || beetle) { r.pair(tube([[0.13, 0.58, 0.28], [0.2, 0.66, 0.42], [0.19, 0.52, 0.52], [0.16, 0.36, 0.54]], [0.026, 0.024, 0.018, 0.01], { seg: 6, steps: 9 }), B.off, o); return; }
  const k = crab ? 1.25 : skin === 4 ? 1.12 : 0.92, el: V3 = [0.4, 0.68, 0.36], wr: V3 = [0.36 + (crab ? 0.06 : 0), 0.6, 0.6];
  r.pair(tube([[0.13, 0.58, 0.28], [0.28, 0.66, 0.28], el], [0.045, 0.055, 0.05], { seg: 8, steps: 6 }), B.off, o); r.pair(tube([el, [0.43, 0.66, 0.48], wr], [0.05, 0.062, 0.05], { seg: 8, steps: 6 }), B.off, o); r.pair(P.ball, B.off, { ...joint, at: el, scale: 0.108 });
  const claw = new Clay(0.018, { c: crab ? mark : hide, layer, metal, k: 0.03 });
  claw.pair(B.off, B.main, (n, q) => { claw.ball(n, [q * (wr[0] + 0.01), 0.61, 0.6 + 0.13 * k], [0.095 * k, 0.082 * k, 0.15 * k]).limb(n, [q * (wr[0] + 0.05 * k), 0.61, 0.6 + 0.22 * k], [q * (wr[0] + 0.01 * k), 0.6, 0.6 + 0.47 * k], 0.045 * k, 0.012).limb(n, [q * (wr[0] - 0.05 * k), 0.61, 0.6 + 0.22 * k], [q * (wr[0] - 0.03 * k), 0.6, 0.6 + 0.44 * k], 0.036 * k, 0.01, { c: pale, k: 0.015 }); });
  r.clay(claw);
  for (let i = 0; i < 4; i++) r.pair(P.cone, B.off, { c: '#e8dcc0', layer: Skin.bone, at: [wr[0] + 0.024 * k, 0.61, 0.6 + (0.27 + i * 0.045) * k], rot: [0, 0, PI / 2], scale: [0.026, 0.035, 0.02] });
  if (crab || skin === 4) for (let i = 0; i < 4; i++) r.pair(tube([[wr[0] + 0.05 * k, 0.66, 0.6 + (0.05 + i * 0.05) * k], [wr[0] + 0.09 * k, 0.75, 0.6 + (0.04 + i * 0.05) * k]], [0.02, 0.002], { seg: 5, steps: 1 }), B.off, { c: skin === 4 ? mark : pale, metal: skin === 4 ? 0.92 : 0, layer: skin === 4 ? Skin.plate : Skin.bone });
}

// ---------------------------------------------------------------- the dead that float

const DRIFT = lay({ [B.cape]: [0, 0, 0.92, -0.01], [B.cape2]: [B.cape, 0, 0.58, -0.03], [B.cape3]: [B.cape2, 0, 0.28, -0.06] });
const shroud = chain('y', [[1.02, B.hips], [0.84, B.cape], [0.52, B.cape2], [0.18, B.cape3]]);

/** Wailing Wraith, Revenant, their king Veshkar, and the shades that never left their cells. */
export function wraith(r: RigBuilder, skin: number) {
  const lord = skin === 2, cloth = ['#56685c', '#2c2440', '#1d2a28', '#5a4a42'][skin], inner = ['#2c3832', '#120d1e', '#0c1312', '#241816'][skin], light = ['#8ff0c8', '#b48aff', '#5affc0', '#ff7a4a'][skin], bone = { c: ['#b9bda8', '#a89c9c', '#d2c6a0', '#b8a894'][skin], layer: Skin.bone }, gold = { c: '#c9a04a', metal: 0.92, layer: Skin.plate };
  r.bones = DRIFT;
  r.bound = [1.2, 2.8];
  // A body of rags over nothing much.
  const c = new Clay(0.024, { c: inner, layer: Skin.cloth, k: 0.05 });
  c.ball(B.torso, [0, 1.34, -0.01], [0.17, 0.19, 0.12]).ball(B.torso, [0, 1.12, 0], [0.12, 0.15, 0.09]).ball(B.hips, [0, 0.95, 0], [0.13, 0.13, 0.1]).limb(B.cape, [0, 0.85, 0], [0, 0.6, -0.02], 0.1, 0.07).limb(B.cape2, [0, 0.6, -0.02], [0, 0.3, -0.04], 0.07, 0.03);
  c.pair(B.armL, B.armR, (n, q) => c.limb(n, [q * 0.26, 1.47, 0], [q * 0.37, 1.18, 0], 0.075, 0.055)).limb(B.head, [0, 1.5, -0.01], [0, 1.66, 0], 0.06, 0.05);
  r.clay(c);
  r.add(skirt([[0.06, 0.2, 0.2, -0.05], [0.4, 0.24, 0.22, -0.03], [0.78, 0.19, 0.165], [1.1, 0.145, 0.11]], 9, 0.3), B.cape, { c: inner, skin: shroud });
  r.add(skirt([[-0.02, 0.33, 0.32, -0.1], [0.36, 0.31, 0.29, -0.06], [0.76, 0.22, 0.19, -0.01], [1.12, 0.155, 0.12]], 13, 0.26, 0.42), B.cape, { c: cloth, skin: shroud });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2, d = 0.24 + (i % 3) * 0.03; r.add(drape(0.12, 0.05, 0.62 + (i % 4) * 0.09, 0.05, { folds: 1, cols: 4, rows: 7, wrap: 0, tatter: 0.35 }).map((g) => g.rotateY(a)), B.cape, { c: i % 2 ? cloth : inner, at: [Math.sin(a) * d * 0.8, 0.62, Math.cos(a) * d * 0.7 - 0.03], skin: shroud }); }
  // Cold fire licks up from the hem.
  for (let i = 0; i < 9; i++) { const a = i * 0.7, d = 0.29 + (i % 3) * 0.04, x = Math.sin(a) * d, z = Math.cos(a) * d - 0.08; r.add(tube([[x * 0.9, -0.1, z], [x * 1.12, 0.12 + (i % 2) * 0.05, z * 1.1], [x * 0.92, 0.36 + (i % 3) * 0.06, z]], [0.002, 0.03, 0.002], { seg: 5, steps: 6 }), B.cape3, { c: light, glow: 0.16, layer: Skin.bone, skin: shroud }); }
  // Hands of bone reach out of wide sleeves.
  r.pair(skirt([[0.7, 0.115, 0.17, -0.07], [0.92, 0.082, 0.105, -0.03], [1.12, 0.07, 0.075], [1.22, 0.066, 0.07]], 7, 0.22).map((g) => g.translate(0.385, 0, 0)), B.foreL, { c: cloth });
  r.pair(tube([[0.375, 1.15, 0], [0.39, 0.92, 0.01]], [0.026, 0.02], { seg: 6, steps: 2 }), B.foreL, bone);
  for (let i = 0; i < 4; i++) { const z = -0.03 + i * 0.026; r.pair(tube([[0.392, 0.92, 0.01 + z * 0.5], [0.41 + (i % 2) * 0.006, 0.82, z * 1.3], [0.405, 0.735, 0.012 + z * 1.9], [0.375, 0.665 - (i === 1 ? 0.02 : 0), 0.03 + z * 2.1]], [0.013, 0.012, 0.009, 0.001], { seg: 5, steps: 8 }), B.foreL, bone); }
  // The hood, and what looks out of it.
  const h = new Clay(0.0165, { c: cloth, layer: Skin.cloth, k: 0.04 });
  h.ball(B.head, [0, 1.8, -0.03], [0.135, 0.15, 0.145]).limb(B.head, [0, 1.88, -0.07], [0, 1.93, -0.22], 0.075, 0.018).limb(B.head, [0, 1.7, -0.05], [0, 1.53, -0.04], 0.12, 0.15).pair(B.head, B.head, (n, q) => h.limb(n, [q * 0.1, 1.82, 0.06], [q * 0.08, 1.56, 0.085], 0.03, 0.028)).limb(B.head, [-0.075, 1.9, 0.08], [0.075, 1.9, 0.08], 0.034, 0.034);
  h.ball(B.head, [0, 1.75, 0.08], [0.088, 0.13, 0.14], { mode: 'cut', k: 0.02 }).limb(B.head, [0, 1.74, 0], [0, 1.5, 0.03], 0.085, 0.09, { mode: 'cut', k: 0.02 });
  r.clay(h);
  r.add(P.ball, B.head, { c: '#030405', at: [0, 1.76, 0.0], scale: [0.17, 0.22, 0.17] });
  const s = new Clay(0.0112, { ...bone, k: 0.018 });
  s.ball(B.head, [0, 1.8, 0.01], [0.07, 0.078, 0.078]).ball(B.head, [0, 1.74, 0.055], [0.044, 0.046, 0.04]).pair(B.head, B.head, (n, q) => { s.ball(n, [q * 0.03, 1.782, 0.088], [0.022, 0.024, 0.034], { mode: 'cut', k: 0.01 }); s.limb(n, [q * 0.05, 1.7, 0.02], [q * 0.026, 1.6 - (lord ? 0 : 0.03), 0.075], 0.011, 0.013); }).limb(B.head, [-0.026, 1.6 - (lord ? 0 : 0.03), 0.075], [0.026, 1.6 - (lord ? 0 : 0.03), 0.075], 0.013, 0.013).ball(B.head, [0, 1.748, 0.1], [0.01, 0.018, 0.02], { mode: 'cut', k: 0.006 });
  r.clay(s);
  r.pair(P.ball, B.head, { c: light, glow: 2.6, at: [0.031, 1.78, 0.068], scale: 0.026 }); r.add(P.ball, B.head, { c: light, glow: 0.7, at: [0, 1.665, 0.03], scale: [0.06, 0.07, 0.04] });
  for (let i = 0; i < 7; i++) r.add(P.box, B.head, { c: '#d8ccaa', layer: Skin.bone, at: [(i - 3) * 0.0095, 1.7, 0.09 - Math.abs(i - 3) * 0.004], scale: [0.007, 0.018, 0.006] });
  // Rags about the shoulders.
  r.add(skirt([[1.28, 0.34, 0.24, -0.02], [1.42, 0.29, 0.2, -0.015], [1.53, 0.17, 0.14, -0.005], [1.59, 0.1, 0.1]], 13, 0.16), B.torso, { c: cloth });
  if (skin & 1) {
    // Chained when it was buried, and the chains came with it.
    const iron: Look = { c: '#4a4458', trim: '#8a7ea8', metal: 0.88, layer: Skin.plate };
    if (skin === 1) pauldrons(r, iron, 1.12, 3, { x: 0.3, y: 1.49 }); else { r.add(new THREE.TorusGeometry(0.1, 0.024, 7, 22).rotateX(PI / 2), B.torso, { c: '#5a504a', metal: 0.88, at: [0, 1.56, -0.005] }); r.pair(new THREE.TorusGeometry(0.05, 0.017, 7, 18).rotateX(PI / 2), B.foreL, { c: '#5a504a', metal: 0.88, at: [0.39, 0.93, 0.01] }); }
    if (skin === 1) for (let i = 0; i < 3; i++) r.pair(tube([[0.32 + i * 0.045, 1.62 - i * 0.03, -0.02], [0.37 + i * 0.07, 1.76 - i * 0.04, -0.05], [0.34 + i * 0.09, 1.9 - i * 0.07, -0.1]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: '#8a7ea8', metal: 0.88, layer: Skin.plate });
    const link = (bone: B, a: V3, b: V3, sag: number, n: number, skinned?: Weights) => { for (let i = 0; i <= n; i++) { const t = i / n; r.add(new THREE.TorusGeometry(0.02, 0.006, 5, 10), bone, { c: '#7d7690', metal: 0.88, at: [mid(a[0], b[0], t), mid(a[1], b[1], t) - Math.sin(t * PI) * sag, mid(a[2], b[2], t)], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.6], skin: skinned }); } };
    link(B.torso, [-0.24, 1.5, 0.12], [0.2, 1.12, 0.15], 0.05, 15); link(B.torso, [0.24, 1.5, 0.12], [-0.2, 1.12, 0.15], 0.05, 15); link(B.cape, [0.2, 1.08, 0.08], [0.33, 0.25, 0.06], 0, 20, shroud); link(B.cape, [-0.2, 1.08, 0.08], [-0.3, 0.4, 0.02], 0, 16, shroud);
  }
  if (!lord) return;
  // Veshkar was a king once: crown, breastplate, a mantle of skulls, and the scythe that let him out.
  const m: Look = { c: '#2b3d38', trim: gold.c, metal: 0.92, layer: Skin.plate };
  shell(r, B.torso, [[1.08, 0.16, 0.125], [1.2, 0.165, 0.135, 0.004], [1.33, 0.205, 0.168, 0.008], [1.43, 0.205, 0.16, 0.006], [1.5, 0.15, 0.12]], -PI, PI, m, { keel: 0.09, seg: 24 });
  for (const q of [-1, 1]) for (let i = 0; i < 4; i++) r.add(tube([[q * 0.012, 1.19 + i * 0.066, 0.158 + i * 0.012], [q * 0.1, 1.22 + i * 0.066, 0.148 + i * 0.01], [q * 0.175, 1.17 + i * 0.07, 0.09]], [0.013, 0.013, 0.004], { seg: 5 }), B.torso, bone);
  r.add(P.gem, B.torso, { c: light, glow: 1.6, at: [0, 1.4, 0.2], scale: [0.06, 0.1, 0.035] });
  pauldrons(r, m, 1.5, 4, { x: 0.33, y: 1.5 }); belt(r, 0.18, 0.145, gold.c); vambraces(r, m, 1.0, true);
  for (const q of [-1, 1]) {
    const k = new Clay(0.014, { ...bone, k: 0.016 }), x = q * 0.36, y = 1.655;
    k.ball(q > 0 ? B.armL : B.armR, [x, y, 0.09], [0.06, 0.062, 0.066]).ball(q > 0 ? B.armL : B.armR, [x, y - 0.05, 0.128], [0.036, 0.034, 0.03]);
    for (const e of [-1, 1]) k.ball(q > 0 ? B.armL : B.armR, [x + e * 0.024, y - 0.008, 0.148], [0.016, 0.017, 0.024], { mode: 'cut', k: 0.008 });
    r.clay(k);
    for (const e of [-1, 1]) r.add(P.ball, q > 0 ? B.armL : B.armR, { c: light, glow: 1.6, at: [x + e * 0.024, y - 0.008, 0.138], scale: 0.016 });
    for (let i = 0; i < 4; i++) r.add(tube([[q * (0.3 + i * 0.06), 1.68 - i * 0.035, -0.03 - i * 0.02], [q * (0.35 + i * 0.085), 1.84 - i * 0.045, -0.07 - i * 0.03], [q * (0.33 + i * 0.11), 2.02 - i * 0.08, -0.12 - i * 0.04]], [0.034, 0.024, 0.002], { seg: 6 }), q > 0 ? B.armL : B.armR, i % 2 ? gold : bone);
  }
  r.add(tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * 2 * PI; return [Math.sin(a) * 0.137, 1.875 + Math.cos(a) * 0.012, Math.cos(a) * 0.142 - 0.02]; }), [0.017], { seg: 6, steps: 36, loop: true }), B.head, gold);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * PI, f = 0.5 + 0.5 * Math.cos(a), l = 0.16 + f * f * 0.2 - (i % 2) * 0.05; r.add(tube([[Math.sin(a) * 0.138, 1.88, Math.cos(a) * 0.144 - 0.02], [Math.sin(a) * 0.17, 1.88 + l * 0.55, Math.cos(a) * 0.17 - 0.02], [Math.sin(a) * 0.155, 1.88 + l, Math.cos(a) * 0.15 - 0.02]], [0.024, 0.017, 0.002], { seg: 5, steps: 6, squash: 0.5 }), B.head, gold); if (!(i % 2)) r.add(P.gem, B.head, { c: light, glow: 1.2, at: [Math.sin(a) * 0.155, 1.88, Math.cos(a) * 0.16 - 0.02], scale: [0.022, 0.035, 0.022] }); }
  cape(r, '#14201d', { w0: 0.66, w1: 1.36, len: 1.5, y: 1.58, z: -0.24, tatter: 0.4, trim: undefined });
  r.add(tube([along(-0.95), along(-0.2, 0.02), along(0.5, -0.015), along(1.25)], [0.02, 0.025, 0.024, 0.028], { seg: 8, steps: 14 }), B.main, { c: '#3a2c24', layer: Skin.leather });
  for (const z of [-0.9, -0.3, 0.35, 1.1]) r.add(P.ring, B.main, { ...gold, at: along(z), scale: [0.075, 0.075, 0.12] });
  const e = new THREE.Shape(); e.moveTo(0, -0.07); e.quadraticCurveTo(0.62, -0.02, 0.98, 0.62); e.quadraticCurveTo(0.5, 0.2, -0.06, 0.1); e.lineTo(-0.2, 0.16); e.lineTo(-0.15, 0); e.lineTo(-0.24, -0.1); e.closePath();
  r.add(new THREE.ExtrudeGeometry(e, { depth: 0.012, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.006), B.main, { c: '#7f9a90', metal: 0.95, layer: Skin.plate, at: along(1.18), rot: [0, PI / 2, PI / 2] });
  r.add(P.ball, B.main, { ...bone, at: along(1.2), scale: [0.12, 0.14, 0.13] }).add(P.gem, B.main, { c: light, glow: 1.5, at: along(1.32), scale: [0.07, 0.07, 0.13] });
}

// ---------------------------------------------------------------- the drowned city

/** Tidespawn and the reavers that lead them. */
export function finned(r: RigBuilder, skin: number) {
  const hide = ['#3d7a74', '#5a2c48'][skin], pale = ['#b8c8a4', '#c89a86'][skin], fin: PartOpts = { c: ['#2a9a9a', '#b8404a'][skin], glow: 0.08, layer: Skin.scale }, spine: PartOpts = { c: ['#1f4c4c', '#2c1424'][skin], layer: Skin.bone }, eye = ['#ffe06a', '#ff8a3a'][skin];
  const c = new Clay(0.0245, { c: hide, layer: Skin.scale, k: 0.055 });
  c.ball(B.hips, [0, 0.97, -0.01], [0.17, 0.115, 0.135]).ball(B.torso, [0, 1.15, 0.03], [0.165, 0.16, 0.14], { c: pale, k: 0.07 }).ball(B.torso, [0, 1.36, -0.02], [0.23, 0.18, 0.155], { k: 0.09 }).ball(B.torso, [0, 1.48, -0.09], [0.17, 0.11, 0.11], { k: 0.07 }).ball(B.torso, [0, 1.33, 0.1], [0.14, 0.13, 0.055], { c: pale });
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.29, 1.47, 0], [0.095, 0.1, 0.095]).limb(n, [q * 0.31, 1.43, 0], [q * 0.37, 1.18, 0], 0.075, 0.056));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.37, 1.18, 0], [q * 0.39, 0.92, 0.01], 0.063, 0.045).ball(n, [q * 0.39, 0.87, 0.035], [0.042, 0.052, 0.06], { k: 0.03 }); for (let i = 0; i < 3; i++) c.limb(n, [q * 0.425, 0.866, -0.012 + i * 0.044], [q * 0.394, 0.8, -0.006 + i * 0.044], 0.024, 0.016, { k: 0.012 }); });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.12, 0.93, 0], [q * 0.15, 0.55, 0.02], 0.115, 0.072));
  c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.148, 0.53, 0.015], [q * 0.155, 0.1, -0.03], 0.066, 0.042).ball(n, [q * 0.155, 0.38, -0.04], [0.058, 0.11, 0.06]).limb(n, [q * 0.155, 0.045, -0.04], [q * 0.165, 0.035, 0.09], 0.048, 0.04, { k: 0.03 }));
  r.clay(c);
  // Webbed feet, sails on the forearms and calves, one great sail down the back.
  r.pair(blade([[0, 0.05, 0.02], [0.1, 0.11, 0.014], [0.2, 0.13, 0.008], [0.26, 0.05, 0.003]]), B.shinL, { ...fin, at: [0.165, 0.028, 0.05], rot: [0, 0, PI / 2] });
  for (const i of [-1, 0, 1]) r.pair(tube([[0.165 + i * 0.03, 0.04, 0.1], [0.165 + i * 0.075, 0.03, 0.3]], [0.022, 0.003], { seg: 5, steps: 2 }), B.shinL, spine);
  web(r, B.foreL, [[[0.42, 1.14, -0.03], [0.5, 1.26, -0.16]], [[0.43, 1.07, -0.035], [0.56, 1.13, -0.22]], [[0.43, 1.0, -0.03], [0.55, 0.99, -0.2]], [[0.425, 0.94, -0.02], [0.49, 0.89, -0.13]]], spine, fin, 0.012, true);
  web(r, B.shinL, [[[0.18, 0.48, -0.08], [0.23, 0.56, -0.22]], [[0.18, 0.38, -0.09], [0.24, 0.4, -0.26]], [[0.175, 0.26, -0.07], [0.21, 0.22, -0.2]]], spine, fin, 0.011, true);
  const tall = skin ? 1.35 : 1, back: [number, number, number][] = [[1.92, -0.06, 0.2], [1.8, -0.14, 0.27], [1.65, -0.2, 0.32], [1.5, -0.24, 0.32], [1.33, -0.21, 0.28], [1.17, -0.15, 0.2]];
  web(r, B.torso, back.slice(2).map(([y, z, l]) => [[0, y, z + 0.03], [0, y + l * 0.35 * tall, z - l * tall]]), spine, fin, 0.015);
  // A wide head that is mostly mouth.
  const h = new Clay(0.0145, { c: hide, layer: Skin.scale, k: 0.035 }), z = 0.06;
  h.ball(B.head, [0, 1.79, z], [0.13, 0.115, 0.15]).ball(B.head, [0, 1.71, z + 0.09], [0.125, 0.06, 0.12], { c: pale }).ball(B.head, [0, 1.78, z + 0.12], [0.095, 0.06, 0.07]).limb(B.head, [0, 1.52, 0], [0, 1.72, 0.05], 0.1, 0.095);
  h.pair(B.head, B.head, (n, q) => { h.ball(n, [q * 0.1, 1.84, z + 0.07], [0.045, 0.045, 0.045], { k: 0.02 }); h.ball(n, [q * 0.022, 1.81, z + 0.19], [0.008, 0.012, 0.015], { mode: 'cut', k: 0.006 }); });
  h.ball(B.head, [0, 1.735, z + 0.2], [0.115, 0.02, 0.09], { mode: 'cut', k: 0.012 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: eye, glow: 1.2, layer: Skin.bone, at: [0.119, 1.846, z + 0.094], scale: [0.044, 0.04, 0.046] }); r.pair(tube([[0.05, 1.885, z + 0.13], [0.11, 1.885, z + 0.115], [0.155, 1.868, z + 0.06]], [0.016, 0.024, 0.01], { seg: 6 }), B.head, { c: hide, layer: Skin.scale });
  for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.5, x = Math.sin(a) * 0.1, zz = z + 0.09 + Math.cos(a) * 0.108; r.add(P.cone, B.head, { c: '#e8e2c8', layer: Skin.bone, at: [x, 1.742, zz], rot: [PI, 0, 0], scale: [0.013, 0.036 + (i % 3) * 0.012, 0.013] }); r.add(P.cone, B.head, { c: '#e8e2c8', layer: Skin.bone, at: [x * 1.03, 1.728, zz + 0.004], scale: [0.013, 0.034 + ((i + 1) % 3) * 0.012, 0.013] }); }
  web(r, B.head, back.slice(0, 3).map(([y, bz, l]) => [[0, y - 0.02, bz + 0.1], [0, y + l * 0.55 * tall, bz + 0.02 - l * 0.5 * tall]]), spine, fin, 0.013);
  web(r, B.head, [[[0.115, 1.83, 0.02], [0.22, 1.96, -0.08]], [[0.125, 1.78, 0.0], [0.27, 1.83, -0.12]], [[0.12, 1.72, 0.0], [0.24, 1.69, -0.1]], [[0.105, 1.67, 0.01], [0.17, 1.58, -0.05]]], spine, fin, 0.012, true);
  r.pair(tube([[0.07, 1.67, z + 0.15], [0.1, 1.6, z + 0.2], [0.09, 1.5, z + 0.19]], [0.014, 0.01, 0.002], { seg: 5 }), B.head, { c: pale, layer: Skin.flesh });
  r.add(skirt([[0.5, 0.25, 0.22], [0.78, 0.21, 0.18], [1.03, 0.172, 0.142]], 9, 0.24, 0.3), B.skirt, { c: skin ? '#2a1c2c' : '#3a4a2c', layer: Skin.leather });
  belt(r, 0.178, 0.148, '#c9b48a', 1.03);
  if (skin) {
    // Reavers wear what ships and whales left behind.
    const m: Look = { c: '#8a8068', trim: '#d8cca4', metal: 0, layer: Skin.bone };
    pauldrons(r, m, 1.25, 3, { x: 0.31, y: 1.49 });
    for (let i = 0; i < 4; i++) r.pair(tube([[0.3 + i * 0.05, 1.62 - i * 0.03, 0.02 - i * 0.03], [0.36 + i * 0.075, 1.75 - i * 0.04, 0 - i * 0.05], [0.33 + i * 0.1, 1.9 - i * 0.07, -0.06 - i * 0.06]], [0.034, 0.024, 0.002], { seg: 6 }), B.armL, { c: '#e2d8b8', layer: Skin.bone });
    for (let i = 0; i < 4; i++) r.pair(tube([[0.02, 1.2 + i * 0.07, 0.165 + i * 0.006], [0.13, 1.23 + i * 0.07, 0.15], [0.21, 1.2 + i * 0.075, 0.07]], [0.014, 0.014, 0.004], { seg: 5 }), B.torso, { c: '#d8cca4', layer: Skin.bone });
    // An anchor, sharpened.
    r.add(tube([along(-0.45), along(0.95)], [0.024, 0.028], { seg: 8, steps: 3 }), B.main, { c: '#5a4a3c', layer: Skin.leather });
    const e = new THREE.Shape(); e.moveTo(-0.045, 0); e.lineTo(0.045, 0); e.lineTo(0.05, 0.24); e.quadraticCurveTo(0.2, 0.22, 0.3, 0.0); e.lineTo(0.36, 0.13); e.lineTo(0.47, 0.06); e.quadraticCurveTo(0.34, 0.4, 0, 0.46); e.quadraticCurveTo(-0.34, 0.4, -0.47, 0.06); e.lineTo(-0.36, 0.13); e.lineTo(-0.3, 0); e.quadraticCurveTo(-0.2, 0.22, -0.05, 0.24); e.closePath();
    r.add(new THREE.ExtrudeGeometry(e, { depth: 0.03, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.015), B.main, { c: '#6a7a78', metal: 0.85, layer: Skin.plate, at: along(0.86), rot: [PI / 2, 0, PI / 2] });
  } else {
    // A fisher's trident.
    const iron = { c: '#8aa49c', metal: 0.85, layer: Skin.plate };
    r.add(tube([along(-0.7), along(0.1, 0.01), along(0.85)], [0.017, 0.02, 0.02], { seg: 7, steps: 5 }), B.main, { c: '#6a5a40', layer: Skin.leather });
    for (const s of [-1, 0, 1]) r.add(tube([along(0.82, 0, 0), along(0.92, 0, s * 0.11), along(1.3 + (s ? 0 : 0.08), 0, s * 0.12)], [0.02, 0.019, 0.002], { seg: 6, steps: 9 }), B.main, iron).add(P.cone, B.main, { ...iron, at: along(1.2 + (s ? 0 : 0.08), 0, s * 0.12 + 0.02), rot: [-PI / 2 - 0.5, 0, 0], scale: [0.02, 0.07, 0.02] });
    for (let i = 0; i < 4; i++) r.add(P.ring, B.main, { c: '#b8a878', layer: Skin.cloth, at: along(0.7 + i * 0.025), scale: [0.06, 0.06, 0.18] });
  }
}

const COIL: V3[] = [[0, 0.95, 0], [0, 0.55, 0.04], [0.03, 0.22, 0.02], [0.17, 0.12, -0.3], [0.05, 0.11, -0.72], [-0.2, 0.09, -1.02], [-0.12, 0.065, -1.42], [0.14, 0.04, -1.72]];
const COILED = [B.hips, B.skirt, B.legL, B.cape, B.cape2, B.cape3, B.shinL, B.legR] as const;

/** Sirens, and the wardens who stand before them. */
export function naga(r: RigBuilder, skin: number) {
  const man = skin === 1, hide = ['#2f8a88', '#3d5a2c'][skin], pale = ['#c6d8b8', '#b8a86a'][skin], fin: PartOpts = { c: ['#8a2e50', '#a8661f'][skin], glow: 0.08, layer: Skin.scale }, spine: PartOpts = { c: ['#e8c8b0', '#4a3a1c'][skin], layer: Skin.bone }, flesh = ['#8fb8a8', '#5f7a44'][skin], light = ['#6fe0ff', '#ffc44a'][skin];
  r.bones = HUMAN.map((b, i) => { const k = (COILED as readonly number[]).indexOf(i); return k > 0 ? [COILED[k - 1], ...COIL[k]] : i === B.shinR ? [0, 0, 1, 0] : b; }) as Bones;
  r.bound = [1.1, 3];
  const c = new Clay(0.0245, { c: hide, layer: Skin.scale, k: 0.05 }), k = man ? 1.18 : 0.94, skinOf: ClayOpts = { c: flesh, layer: Skin.flesh };
  COIL.forEach((p, i) => { if (!i) return; const w = [0.15, 0.155, 0.15, 0.135, 0.112, 0.085, 0.055, 0.02], a = COIL[i - 1]; c.limb(COILED[i - 1], a, p, w[i - 1] * k, w[i] * k, { k: 0.07 }).limb(COILED[i - 1], add3(a, i < 3 ? [0, 0, 0.09 * k] : [0, -0.05, 0]), add3(p, i < 3 ? [0, 0, 0.09 * k] : [0, -0.05, 0]), w[i - 1] * 0.6 * k, w[i] * 0.6 * k, { c: pale, k: 0.03 }); });
  c.ball(B.torso, [0, 1.12, 0], [0.128 * k, 0.13, 0.1 * k], skinOf).ball(B.torso, [0, 1.34, -0.01], [0.175 * k, 0.175, 0.115 * k], skinOf).limb(B.head, [0, 1.5, -0.01], [0, 1.68, 0], 0.06 * k, 0.05 * k, skinOf);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.25 * k, 1.47, 0], 0.075 * k, skinOf).limb(n, [q * 0.29, 1.45, 0], [q * 0.37, 1.18, 0], 0.062 * k, 0.047 * k, skinOf));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.37, 1.18, 0], [q * 0.39, 0.92, 0.01], 0.052 * k, 0.036 * k, skinOf).ball(n, [q * 0.39, 0.865, 0.035], [0.034 * k, 0.05, 0.05], skinOf); for (let i = 0; i < 3; i++) c.limb(n, [q * 0.422, 0.86, 0 + i * 0.034], [q * 0.392, 0.81, 0.006 + i * 0.032], 0.019, 0.014, { ...skinOf, k: 0.01 }); });
  r.clay(c);
  // A sail along the tail, and a fluke at its end.
  for (let i = 3; i < COIL.length - 1; i++) { const a = COIL[i], b = COIL[i + 1], h = 0.26 - i * 0.022; web(r, COILED[i], [0, 0.33, 0.66, 1].map((t): [V3, V3] => { const p: V3 = [mid(a[0], b[0], t), mid(a[1], b[1], t) + 0.09 - i * 0.008, mid(a[2], b[2], t)]; return [p, add3(p, [0, h, -h * 0.55])]; }), spine, fin, 0.011); }
  const tip = COIL[7];
  web(r, B.legR, [-1, -0.5, 0, 0.5, 1].map((s): [V3, V3] => [tip, [tip[0] + s * 0.24, 0.06 + Math.abs(s) * 0.03, tip[2] - 0.34 + Math.abs(s) * 0.12]]), spine, fin, 0.014);
  const m: Look = man ? { c: '#7a5a22', trim: '#e8c468', metal: 0.92, layer: Skin.plate } : { c: '#2a6a7a', trim: '#f0dcb0', metal: 0.88, layer: Skin.plate };
  shell(r, B.torso, [[1.09, 0.136 * k, 0.11 * k], [1.2, 0.138 * k, 0.118 * k, 0.004], [1.33, 0.186 * k, 0.15 * k, 0.008], [1.43, 0.186 * k, 0.142 * k, 0.004], [1.5, 0.13 * k, 0.105 * k]], -PI, PI, m, { keel: man ? 0.08 : 0.03, seg: 24 });
  for (let i = 0; i < 3; i++) shell(r, B.hips, [[0.86 - i * 0.075, (0.18 + i * 0.012) * k, (0.16 + i * 0.012) * k], [0.96 - i * 0.075, (0.162 + i * 0.012) * k, (0.142 + i * 0.012) * k]], -PI, PI, m, { seg: 22, sub: 1, inner: i === 2, point: 0.03 });
  belt(r, 0.155 * k, 0.125 * k, m.trim!, 1.04);
  r.add(P.gem, B.torso, { c: light, glow: 1.4, at: [0, 1.39, 0.158 * k], scale: [0.05, 0.075, 0.028] });
  web(r, B.torso, [1.56, 1.45, 1.32, 1.18].map((y, i): [V3, V3] => [[0, y, -0.1 * k], [0, y + 0.1, -0.33 + i * 0.03]]), spine, fin, 0.013);
  web(r, B.foreL, [[[0.415, 1.12, -0.03], [0.49, 1.22, -0.13]], [[0.42, 1.05, -0.03], [0.53, 1.09, -0.17]], [[0.418, 0.98, -0.02], [0.5, 0.95, -0.14]]], spine, fin, 0.01, true);
  if (man) {
    pauldrons(r, m, 1.3, 4, { x: 0.32, y: 1.49 }); vambraces(r, m, 1.14);
    greathelm(r, 7, m, { trim: m.trim! });
    r.add(tube([along(-0.85), along(0.95)], [0.02, 0.022], { seg: 8, steps: 3 }), B.main, { c: '#3a4a34', layer: Skin.leather });
    for (const z of [-0.8, -0.2, 0.4, 0.9]) r.add(P.ring, B.main, { c: m.trim!, metal: 0.92, at: along(z), scale: [0.066, 0.066, 0.12] });
    // A halberd shaped like a wave.
    const e = new THREE.Shape(); e.moveTo(0, -0.05); e.quadraticCurveTo(0.2, -0.16, 0.34, 0.02); e.quadraticCurveTo(0.42, 0.22, 0.28, 0.42); e.quadraticCurveTo(0.3, 0.2, 0.14, 0.2); e.quadraticCurveTo(0.06, 0.24, 0.03, 0.62); e.lineTo(-0.03, 0.62); e.quadraticCurveTo(-0.05, 0.2, -0.2, 0.22); e.quadraticCurveTo(-0.12, 0.08, -0.03, 0.02); e.closePath();
    r.add(new THREE.ExtrudeGeometry(e, { depth: 0.014, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.016, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -0.007), B.main, { c: '#c8b88a', metal: 0.94, layer: Skin.plate, at: along(0.86), rot: [PI / 2, 0, PI / 2] });
    return;
  }
  // The siren: a calm pale face, a crown of coral, hair like weed in a current, and a pearl that listens.
  const f = new Clay(0.0112, { c: '#a9c8b8', layer: Skin.flesh, k: 0.022 });
  f.ball(B.head, [0, 1.8, -0.012], [0.076, 0.095, 0.094]).ball(B.head, [0, 1.735, 0.028], [0.05, 0.07, 0.06]).ball(B.head, [0, 1.685, 0.062], [0.022, 0.018, 0.02]).limb(B.head, [0, 1.79, 0.085], [0, 1.752, 0.1], 0.009, 0.012, { k: 0.012 }).pair(B.head, B.head, (n, q) => f.ball(n, [q * 0.032, 1.785, 0.084], [0.021, 0.012, 0.018], { mode: 'cut', k: 0.008 }).limb(n, [q * 0.052, 1.8, 0.07], [q * 0.016, 1.797, 0.09], 0.007, 0.007, { k: 0.01 })).ball(B.head, [0, 1.718, 0.088], [0.02, 0.007, 0.008], { c: '#7a4a5a', k: 0.006 });
  r.clay(f);
  r.pair(P.ball, B.head, { c: light, glow: 1.5, at: [0.032, 1.784, 0.071], scale: [0.034, 0.016, 0.018] });
  for (let i = 0; i < 15; i++) { const a = PI * 0.5 + (i / 14) * PI, x = Math.sin(a - PI / 2) * -0.086 * (i < 7 ? 1 : 1), q = (i / 14 - 0.5) * 2, len = 0.62 + (1 - q * q) * 0.35; r.add(tube([[x * 0.6, 1.89, -0.02 - (1 - q * q) * 0.05], [x * 1.15, 1.78, -0.05 - (1 - q * q) * 0.075], [x * 1.9 + Math.sin(i * 2) * 0.03, 1.78 - len * 0.55, -0.1 - (1 - q * q) * 0.1], [x * 2.2 + Math.sin(i * 1.3) * 0.05, 1.78 - len, -0.13 - (1 - q * q) * 0.12]], [0.024, 0.034, 0.028, 0.003], { seg: 6, steps: 10, squash: 0.55 }), i % 2 ? B.torso : B.head, { c: i % 3 ? '#1f5a4a' : '#2f7a5a', layer: Skin.hair }); }
  web(r, B.head, [[[0.078, 1.83, 0.0], [0.17, 1.93, -0.08]], [[0.082, 1.79, -0.01], [0.21, 1.81, -0.12]], [[0.078, 1.75, -0.01], [0.18, 1.7, -0.09]]], spine, fin, 0.009, true);
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6, l = 0.19 - Math.abs(i - 4) * 0.022, x = Math.sin(a), z = Math.cos(a), base: V3 = [x * 0.086, 1.86, z * 0.095 - 0.012], top = add3(base, [x * 0.35, 0.94, z * 0.12], l); r.add(tube([base, add3(base, [x * 0.3, 1, 0], l * 0.5), top], [0.014, 0.011, 0.007], { seg: 5, steps: 5 }), B.head, { c: '#e0705a', layer: Skin.bone }).add(P.ball, B.head, { c: '#f0a088', layer: Skin.bone, at: top, scale: 0.021 }); const b = add3(base, [x * 0.3, 1, 0], l * 0.55); r.add(tube([b, add3(b, [x * 0.5 + (i % 2 ? 0.5 : -0.5), 0.7, 0], l * 0.4)], [0.009, 0.004], { seg: 4, steps: 1 }), B.head, { c: '#e0705a', layer: Skin.bone }); }
  r.add(skirt([[1.36, 0.25, 0.18, -0.01], [1.46, 0.215, 0.155, -0.008], [1.54, 0.12, 0.1]], 11, 0.09), B.torso, { c: '#1c4a5a', layer: Skin.scale });
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * PI; r.add(P.ball, B.torso, { c: '#f4efe4', glow: 0.06, layer: Skin.bone, at: [Math.sin(a) * 0.095, 1.53 - Math.cos(a) * 0.03, Math.cos(a) * 0.1], scale: 0.026 }); }
  r.add(tube([along(-0.8), along(-0.2, 0.015), along(0.4, -0.015), along(0.9)], [0.014, 0.019, 0.019, 0.022], { seg: 7, steps: 12 }), B.main, { c: '#e0a890', layer: Skin.bone });
  for (const s of [-1, 1]) for (const [d, l] of [[0.1, 0.4], [0.17, 0.26]]) r.add(tube([along(0.82), along(0.95, 0, s * d), along(0.95 + l * 0.6, 0, s * d * 1.15), along(0.95 + l, 0, s * d * 0.35)], [0.017, 0.016, 0.012, 0.003], { seg: 6, steps: 9 }), B.main, { c: d > 0.12 ? '#e0705a' : '#f0c0a8', layer: Skin.bone });
  r.add(P.ball, B.main, { c: light, glow: 0.9, layer: Skin.bone, at: along(1.12), scale: 0.15 });
}

/** Oruun: three throats on one drowned mountain. */
export function hydra(r: RigBuilder) {
  const hide = '#24464e', pale = '#8aa88e', horn = { c: '#c8b88e', layer: Skin.bone }, fin: PartOpts = { c: '#1f8a8a', glow: 0.12, layer: Skin.scale }, spine: PartOpts = { c: '#122a30', layer: Skin.bone }, light = '#5ff0e0';
  r.bones = own({
    [B.hips]: [-1, 0, 0.8, 0], [B.torso]: [0, 0, 1.12, 0.3], [B.head]: [B.torso, 0, 1.62, 0.36], [B.cape]: [B.head, 0, 2.02, 0.42], [B.skirt]: [B.cape, 0, 1.98, 0.5],
    [B.armL]: [0, 0.3, 1.05, 0.22], [B.foreL]: [B.armL, 0.58, 1.44, 0.34], [B.off]: [B.foreL, 0.72, 1.72, 0.48], [B.armR]: [0, -0.3, 1.05, 0.22], [B.foreR]: [B.armR, -0.58, 1.44, 0.34], [B.main]: [B.foreR, -0.72, 1.72, 0.48],
    [B.legL]: [0, 0.38, 0.6, 0.3], [B.legR]: [0, -0.38, 0.6, 0.3], [B.shinL]: [0, 0.4, 0.58, -0.36], [B.shinR]: [0, -0.4, 0.58, -0.36],
    [B.cape2]: [0, 0, 0.62, -0.62], [B.cape3]: [B.cape2, 0, 0.36, -1.1],
  });
  r.bound = [1.2, 2.6];
  const c = new Clay(0.03, { c: hide, layer: Skin.scale, k: 0.08 });
  c.ball(B.hips, [0, 0.82, -0.05], [0.5, 0.4, 0.62]).ball(B.hips, [0, 0.62, 0.1], [0.4, 0.28, 0.5], { c: pale }).ball(B.hips, [0, 1.02, 0.2], [0.42, 0.28, 0.32]);
  c.limb(B.cape2, [0, 0.66, -0.55], [0, 0.4, -1.08], 0.27, 0.15).limb(B.cape3, [0, 0.4, -1.08], [0.05, 0.14, -1.62], 0.15, 0.04);
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.4, 0.62, 0.3], [q * 0.52, 0.22, 0.38], 0.19, 0.12).limb(n, [q * 0.52, 0.14, 0.34], [q * 0.56, 0.06, 0.58], 0.13, 0.09)); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.42, 0.6, -0.36], [q * 0.54, 0.22, -0.4], 0.2, 0.12).limb(n, [q * 0.54, 0.14, -0.42], [q * 0.6, 0.06, -0.18], 0.13, 0.09));
  // Three necks, the middle one highest.
  c.limb(B.torso, [0, 1.05, 0.26], [0, 1.62, 0.36], 0.21, 0.145).limb(B.head, [0, 1.62, 0.36], [0, 2.02, 0.38], 0.145, 0.12).limb(B.torso, [0, 1.05, 0.4], [0, 1.62, 0.46], 0.12, 0.08, { c: pale, k: 0.03 }).limb(B.head, [0, 1.62, 0.46], [0, 1.98, 0.46], 0.08, 0.07, { c: pale, k: 0.03 });
  c.pair(B.armL, B.armR, (n, q) => c.limb(n, [q * 0.24, 1.0, 0.22], [q * 0.58, 1.44, 0.34], 0.18, 0.12).limb(n, [q * 0.26, 0.98, 0.34], [q * 0.56, 1.4, 0.43], 0.1, 0.07, { c: pale, k: 0.03 })); c.pair(B.foreL, B.foreR, (n, q) => c.limb(n, [q * 0.58, 1.44, 0.34], [q * 0.72, 1.73, 0.46], 0.12, 0.1).limb(n, [q * 0.57, 1.42, 0.43], [q * 0.71, 1.69, 0.53], 0.07, 0.06, { c: pale, k: 0.03 }));
  r.clay(c);
  const skull = (up: B, low: B, at: V3, turn: number, s: number, side: 0 | 1) => {
    // Built facing forward at the origin, then turned a little and set on its neck.
    const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(s, s, s)), put = (p: V3): V3 => { const v = new THREE.Vector3(...p).applyMatrix4(m); return [v.x + at[0], v.y + at[1], v.z + at[2]]; };
    const h = new Clay(0.021, { c: hide, layer: Skin.scale, k: 0.035 }), l = (bone: B, a: V3, b: V3, ra: number, rb: number, o: ClayOpts = {}) => { h.limb(bone, put(a), put(b), ra * s, rb * s, o); if (side) h.limb(bone === up ? B.main : bone, put(a).map((v, i) => (i ? v : -v)) as V3, put(b).map((v, i) => (i ? v : -v)) as V3, ra * s, rb * s, o); };
    l(up, [0, 0.03, -0.04], [0, 0.04, 0.12], 0.15, 0.13); l(up, [0, 0.03, 0.12], [0, -0.01, 0.46], 0.115, 0.06); l(up, [-0.07, 0.1, 0.12], [-0.045, 0.05, 0.36], 0.04, 0.025); l(up, [0.07, 0.1, 0.12], [0.045, 0.05, 0.36], 0.04, 0.025);
    if (side) l(up, [0, -0.09, 0.06], [0, -0.17, 0.4], 0.075, 0.04, { c: pale }); else l(low, [0, -0.09, 0.06], [0, -0.17, 0.42], 0.08, 0.045, { c: pale });
    r.clay(h);
    const p = (g: THREE.BufferGeometry, bone: B, o: PartOpts) => { const q = g.clone().applyMatrix4(m).translate(...at); if (side) r.pair(q, bone, o); else r.add(q, bone, o); };
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const z = 0.16 + i * 0.055, w = 0.082 - i * 0.008, len = i === 4 ? 0.1 : 0.055 + (i % 2) * 0.02; p(tube([[e * w, -0.02, z], [e * w * 1.05, -0.02 - len, z + 0.012]], [0.013, 0.001], { seg: 5, steps: 1 }), up, horn); p(tube([[e * w * 0.85, -0.1 - i * 0.012, z], [e * w * 0.9, -0.1 - i * 0.012 + len * 0.8, z + 0.012]], [0.011, 0.001], { seg: 5, steps: 1 }), side ? up : low, horn); }
    for (const e of [-1, 1]) {
      p(new THREE.SphereGeometry(0.028, 10, 8).translate(e * 0.088, 0.075, 0.2), up, { c: light, glow: 2, layer: Skin.bone });
      p(tube([[e * 0.07, 0.13, 0.0], [e * 0.12, 0.25, -0.1], [e * 0.11, 0.34, -0.26]], [0.036, 0.026, 0.002], { seg: 7, steps: 9 }), up, horn);
    }
    p(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.6, 2).translate(0, -0.06, 0.2), up, { c: light, glow: 0.6, layer: Skin.bone });
    return { put };
  };
  const mid0 = skull(B.cape, B.skirt, [0, 2.1, 0.42], 0, 1.3, 0); skull(B.off, B.off, [0.74, 1.8, 0.5], 0.22, 1.08, 1);
  // A crest behind each jaw, a lantern before the middle one, and a ridge of sails down to the tail.
  for (const e of [-1, 1]) web(r, B.cape, [0.9, 0.35, -0.2, -0.75].map((a): [V3, V3] => [mid0.put([e * 0.1, a * 0.05, -0.04]), mid0.put([e * (0.12 + Math.cos(a) * 0.24), Math.sin(a) * 0.3, -0.16])]), spine, fin, 0.017);
  web(r, B.off, [0.8, 0.2, -0.4].map((a): [V3, V3] => [[0.84, 1.8 + a * 0.05, 0.46], [0.86 + Math.cos(a) * 0.22, 1.8 + Math.sin(a) * 0.28, 0.34]]), spine, fin, 0.014, true);
  r.add(tube([[0, 2.28, 0.5], [0, 2.56, 0.62], [0, 2.56, 0.98], [0, 2.4, 1.12]], [0.022, 0.016, 0.012, 0.01], { seg: 6, steps: 14 }), B.cape, spine).add(P.ball, B.cape, { c: '#a8fff0', glow: 2, layer: Skin.bone, at: [0, 2.36, 1.14], scale: 0.09 });
  web(r, B.head, [2.02, 1.88, 1.74, 1.6].map((y): [V3, V3] => [[0, y, 0.24], [0, y + 0.12, 0.02]]), spine, fin, 0.015); web(r, B.torso, [1.6, 1.44, 1.28, 1.14].map((y, i): [V3, V3] => [[0, y, 0.2 - i * 0.03], [0, y + 0.14, -0.06 - i * 0.05]]), spine, fin, 0.017);
  web(r, B.hips, [0, 1, 2, 3, 4, 5].map((i): [V3, V3] => { const z = 0.0 - i * 0.12, y = 1.2 - (i / 5) ** 2 * 0.24; return [[0, y, z], [0, y + 0.34 - i * 0.015, z - 0.16]]; }), spine, fin, 0.022);
  web(r, B.cape2, [0, 1, 2, 3].map((i): [V3, V3] => [[0, 0.88 - i * 0.12, -0.66 - i * 0.14], [0, 1.12 - i * 0.14, -0.86 - i * 0.15]]), spine, fin, 0.018); web(r, B.cape3, [-1, -0.5, 0, 0.5, 1].map((s): [V3, V3] => [[0.05, 0.16, -1.56], [0.05 + s * 0.3, 0.2 + (1 - Math.abs(s)) * 0.1, -2.0 + Math.abs(s) * 0.16]]), spine, fin, 0.02);
  for (let i = 0; i < 3; i++) for (const [bone, z] of [[B.legL, 0.6], [B.shinL, -0.16]] as const) r.pair(tube([[0.49 + i * 0.07, 0.07, z], [0.49 + i * 0.08, 0.05, z + 0.16]], [0.035, 0.003], { seg: 6, steps: 2 }), bone, horn);
  // What has grown on it while it slept.
  for (let i = 0; i < 20; i++) { const a = i * 2.4, h = 0.25 + (i / 20) * 0.6, w = Math.sqrt(1 - h * h), n: V3 = [Math.cos(a) * w, h, Math.sin(a) * w]; if (n[2] > 0.4) continue; r.add(i % 3 ? lathe([[0.5, 0], [0.42, 0.35], [0.2, 0.8], [0.13, 0.7], [0, 0.35]], 8) : boulder(i, 1, 1), B.hips, { c: i % 3 ? '#b9b29a' : '#6a7a5a', layer: Skin.bone, at: [n[0] * 0.5, 0.82 + n[1] * 0.4, -0.05 + n[2] * 0.6], rot: [n[2] * 1.2, 0, -n[0] * 1.2], scale: i % 3 ? 0.07 + (i % 4) * 0.018 : 0.07 }); }
}

// ---------------------------------------------------------------- the desert

/** A jackal that was buried with its master and has not stopped guarding him, and the wolf the forest grew over. */
export function hound(r: RigBuilder, skin: number) {
  const wolf = skin === 1, hide = wolf ? '#5a5c4c' : '#2a231f', wrap = { c: '#a8977a', layer: Skin.cloth }, gold = { c: '#d9a642', metal: 0.92, layer: Skin.plate }, eye = wolf ? '#c8ff5a' : '#ffb02a', bone = { c: '#d8ccaa', layer: Skin.bone };
  r.bones = own({
    [B.hips]: [-1, 0, 0.78, -0.34], [B.torso]: [0, 0, 0.8, 0.02], [B.head]: [B.torso, 0, 1.06, 0.42], [B.main]: [B.head, 0, 1.07, 0.58], [B.skirt]: [B.torso, 0, 0.9, 0.28],
    [B.armL]: [B.torso, 0.13, 0.74, 0.24], [B.foreL]: [B.armL, 0.14, 0.4, 0.2], [B.armR]: [B.torso, -0.13, 0.74, 0.24], [B.foreR]: [B.armR, -0.14, 0.4, 0.2],
    [B.legL]: [0, 0.12, 0.74, -0.38], [B.shinL]: [B.legL, 0.14, 0.44, -0.46], [B.legR]: [0, -0.12, 0.74, -0.38], [B.shinR]: [B.legR, -0.14, 0.44, -0.46],
    [B.cape]: [0, 0, 0.82, -0.56], [B.cape2]: [B.cape, 0, 0.7, -0.8], [B.cape3]: [B.cape2, 0, 0.62, -1.04],
  });
  r.bound = [0.8, 1.7];
  const c = new Clay(0.021, { c: hide, layer: Skin.hair, k: 0.05 });
  c.ball(B.torso, [0, 0.8, 0.12], [0.155, 0.2, 0.25]).ball(B.torso, [0, 0.84, -0.12], [0.115, 0.13, 0.2]).ball(B.hips, [0, 0.8, -0.38], [0.13, 0.15, 0.19]).limb(B.skirt, [0, 0.86, 0.24], [0, 1.08, 0.42], 0.13, 0.1);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.13, 0.76, 0.22], [0.07, 0.13, 0.09]).limb(n, [q * 0.14, 0.7, 0.22], [q * 0.145, 0.4, 0.18], 0.065, 0.042)); c.pair(B.foreL, B.foreR, (n, q) => c.limb(n, [q * 0.145, 0.4, 0.18], [q * 0.145, 0.08, 0.22], 0.04, 0.03).limb(n, [q * 0.145, 0.045, 0.21], [q * 0.147, 0.035, 0.3], 0.042, 0.034, { k: 0.025 }));
  c.pair(B.legL, B.legR, (n, q) => c.ball(n, [q * 0.125, 0.74, -0.38], [0.075, 0.16, 0.13]).limb(n, [q * 0.135, 0.68, -0.34], [q * 0.145, 0.43, -0.46], 0.075, 0.042)); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.145, 0.43, -0.47], [q * 0.145, 0.1, -0.4], 0.04, 0.03).limb(n, [q * 0.145, 0.045, -0.42], [q * 0.147, 0.035, -0.32], 0.04, 0.034, { k: 0.025 }));
  const brush = wolf ? 1.6 : 1; if (wolf) c.ball(B.torso, [0, 0.88, 0.14], [0.17, 0.19, 0.27]).ball(B.skirt, [0, 0.92, 0.27], [0.16, 0.18, 0.15]);
  c.limb(B.cape, [0, 0.84, -0.54], [0, 0.7, -0.8], 0.04, 0.045 * brush).limb(B.cape2, [0, 0.7, -0.8], [0, 0.6, -1.04], 0.045 * brush, 0.05 * brush).limb(B.cape3, [0, 0.6, -1.04], [0, 0.6, -1.26], 0.05 * brush, 0.008);
  r.clay(c);
  // A long skull with tall ears.
  const h = new Clay(0.0135, { c: hide, layer: Skin.hair, k: 0.025 });
  h.ball(B.head, [0, 1.13, 0.46], [0.09, 0.09, 0.115]).limb(B.head, [0, 1.13, 0.54], [0, 1.1, 0.8], 0.058, 0.032).limb(B.main, [0, 1.07, 0.52], [0, 1.045, 0.75], 0.036, 0.022, { k: 0.012 }).ball(B.head, [0, 1.12, 0.825], [0.022, 0.018, 0.018], { c: '#0c0806', layer: Skin.leather });
  h.pair(B.head, B.head, (n, q) => { h.limb(n, [q * 0.055, 1.19, 0.42], [q * 0.105, wolf ? 1.3 : 1.42, 0.38], 0.042, 0.008).limb(n, [q * 0.062, 1.22, 0.45], [q * 0.1, wolf ? 1.26 : 1.36, 0.42], 0.024, 0.008, { mode: 'cut', k: 0.012 }).ball(n, [q * 0.05, 1.15, 0.555], [0.02, 0.014, 0.024], { mode: 'cut', k: 0.01 }); });
  r.clay(h);
  r.pair(P.ball, B.head, { c: eye, glow: 2.2, at: [0.046, 1.15, 0.55], scale: [0.026, 0.02, 0.03] });
  for (let i = 0; i < 6; i++) { const z = 0.6 + i * 0.036, w = 0.034 - i * 0.003; r.pair(P.cone, B.head, { ...bone, at: [w, 1.078, z], rot: [PI, 0, 0], scale: [0.012, i === 4 ? 0.055 : 0.028, 0.012] }); if (i < 5) r.pair(P.cone, B.main, { ...bone, at: [w * 0.8, 1.075, z + 0.012], scale: [0.01, i === 3 ? 0.045 : 0.025, 0.01] }); }
  if (wolf) {
    // Moss for a mane, ivy down the flanks, and two antlers of dead wood nobody can explain.
    const moss = ['#6d8040', '#8a9a52', '#566e34'], shag = (bone: B, at: V3, dir: V3, l: number, i: number) => r.add(tube([at, add3(at, [dir[0], dir[1] + 0.2, dir[2]], l * 0.5), add3(at, dir, l)], [0.026, 0.021, 0.002], { seg: 4, steps: 4 }), bone, { c: i % 3 ? moss[i % 3] : '#6a6a56', layer: Skin.hair });
    for (let i = 0; i < 64; i++) { const a = (i * 2.4) % 6.283, k = (i % 16) / 15, x = Math.sin(a), u = Math.cos(a), z = 0.36 - k * 0.42; shag(z > 0.2 ? B.skirt : B.torso, [x * 0.155, 0.9 + u * 0.17 + (z > 0.2 ? 0.05 : 0), z], [x * 0.7, u * 0.35 - 0.35, -0.85], 0.17 + (i % 4) * 0.025, i); }
    for (let i = 0; i < 26; i++) { const a = (i * 2.4) % 6.283, z = -0.6 - (i / 26) * 0.52; shag(i < 9 ? B.cape : i < 18 ? B.cape2 : B.cape3, [Math.sin(a) * 0.04, 0.82 - (i / 26) * 0.22 + Math.cos(a) * 0.05, z], [Math.sin(a) * 0.45, -0.3, -0.9], 0.18, i); }
    for (let i = 0; i < 16; i++) { const a = -1.1 + (i % 8) * 0.31, z = -0.08 - (i >> 3) * 0.2; r.add(leaf(0.1, 0.075, 0.2), z < -0.2 ? B.hips : B.torso, { c: i % 2 ? '#5f8a3a' : '#7a9a44', layer: Skin.leather, at: [Math.sin(a) * 0.15, 0.82 + Math.cos(a) * 0.15, z - (i % 3) * 0.05], rot: [-1.3, a, -Math.sin(a) * 0.9] }); }
    r.pair(tube([[0.05, 1.21, 0.42], [0.12, 1.36, 0.34], [0.13, 1.52, 0.36]], [0.021, 0.016, 0.002], { seg: 6, steps: 8 }), B.head, { c: '#7a6448', layer: Skin.bone }); r.pair(tube([[0.12, 1.36, 0.34], [0.2, 1.43, 0.28]], [0.013, 0.001], { seg: 5, steps: 2 }), B.head, { c: '#7a6448', layer: Skin.bone });
    return;
  }
  // Ribs show through where the linen has gone.
  for (let i = 0; i < 6; i++) r.pair(tube([[0.02, 0.965 - i * 0.004, 0.2 - i * 0.07], [0.135 - i * 0.004, 0.905, 0.21 - i * 0.075], [0.166 - i * 0.007, 0.78, 0.2 - i * 0.075], [0.112 - i * 0.006, 0.64 + i * 0.012, 0.18 - i * 0.07]], [0.01, 0.012, 0.012, 0.004], { seg: 5, steps: 9 }), B.torso, bone);
  for (let i = 0; i < 9; i++) r.add(P.spike, i < 5 ? B.torso : B.hips, { ...bone, at: [0, 1.0 - Math.max(0, i - 4) * 0.008, 0.18 - i * 0.082], rot: [-0.45, 0, 0], scale: [0.028, 0.08, 0.05] });
  const band = (bone: B, at: V3, r0: number, tilt: number) => r.pair(new THREE.TorusGeometry(r0, 0.016, 5, 16), bone, { ...wrap, at, rot: [PI / 2 + tilt, 0, 0], scale: [1, 1, 1.5] });
  for (let i = 0; i < 4; i++) { band(B.foreL, [0.145, 0.13 + i * 0.045, 0.21 - i * 0.006], 0.036, i % 2 ? 0.25 : -0.2); band(B.shinL, [0.145, 0.14 + i * 0.045, -0.41 - i * 0.01], 0.036, i % 2 ? 0.25 : -0.2); }
  for (let i = 0; i < 4; i++) r.add(new THREE.TorusGeometry(0.135 + (i % 2) * 0.004, 0.017, 5, 24), B.hips, { ...wrap, at: [0, 0.81, -0.28 - i * 0.05], rot: [0.16 * (i % 2 ? 1 : -1), 0, 0.1], scale: [1, 1.14, 1.6] });
  r.pair(tube([[0.12, 0.72, -0.3], [0.16, 0.6, -0.34], [0.17, 0.45, -0.32]], [0.02, 0.018, 0.004], { seg: 5, squash: 0.3 }), B.hips, wrap);
  shell(r, B.skirt, [[0.86, 0.17, 0.15, 0.24], [0.93, 0.15, 0.135, 0.28], [1.0, 0.125, 0.115, 0.32]], -PI, PI, { ...gold, trim: '#2a6a8a' }, { seg: 22 });
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2; r.add(P.gem, B.skirt, { c: i % 2 ? '#2a8ab8' : '#c8402a', glow: 0.25, layer: Skin.bone, at: [Math.sin(a) * 0.165, 0.86, 0.24 + Math.cos(a) * 0.155], scale: [0.03, 0.06, 0.02] }); }
}

/** Dunemaw: a throat that swims through sand. */
export function worm(r: RigBuilder) {
  const hide = '#8a6238', pale = '#d2ab74', tooth = { c: '#efe2c0', layer: Skin.bone }, glow = '#ff9a2a';
  const spineAt: [B, V3, number][] = [[B.hips, [0, -0.1, -0.1], 0.36], [B.hips, [0, 0.16, -0.12], 0.35], [B.torso, [0, 0.4, -0.16], 0.335], [B.torso, [0, 0.62, -0.2], 0.32], [B.skirt, [0, 0.84, -0.23], 0.31], [B.skirt, [0, 1.05, -0.23], 0.3], [B.cape, [0, 1.25, -0.2], 0.295], [B.cape, [0, 1.43, -0.13], 0.295], [B.cape2, [0, 1.58, -0.02], 0.3], [B.cape2, [0, 1.7, 0.12], 0.29]];
  r.bones = own({
    [B.hips]: [-1, 0, 0, 0], [B.torso]: [0, 0, 0.3, -0.14], [B.skirt]: [B.torso, 0, 0.73, -0.22], [B.cape]: [B.skirt, 0, 1.15, -0.22], [B.cape2]: [B.cape, 0, 1.5, -0.08], [B.head]: [B.cape2, 0, 1.76, 0.2],
    [B.armL]: [B.head, 0.16, 1.92, 0.27], [B.armR]: [B.head, -0.16, 1.92, 0.27], [B.foreL]: [B.head, 0.17, 1.68, 0.36], [B.foreR]: [B.head, -0.17, 1.68, 0.36],
  });
  r.bound = [1.1, 2.2];
  const c = new Clay(0.027, { c: hide, layer: Skin.scale, k: 0.035 });
  for (const [b, at, w] of spineAt) c.ball(b, at, [w, w * 0.52, w]).ball(b, add3(at, [0, -0.02, 0.09]), [w * 0.8, w * 0.46, w * 0.82], { c: pale, k: 0.02 });
  c.ball(B.head, [0, 1.8, 0.24], [0.25, 0.25, 0.2]).limb(B.head, [0, 1.8, 0.3], [0, 1.82, 0.7], 0.17, 0.2, { mode: 'cut', k: 0.03 });
  r.clay(c);
  r.add(P.ball, B.head, { c: glow, glow: 0.9, layer: Skin.bone, at: [0, 1.79, 0.2], scale: [0.26, 0.26, 0.12] });
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 12 - ring * 2; i++) { const a = (i / (12 - ring * 2)) * PI * 2 + ring * 0.25, d = 0.185 - ring * 0.035, l = 0.1 - ring * 0.018, y = 1.81, z = 0.41 - ring * 0.07; r.add(tube([[Math.cos(a) * d, y + Math.sin(a) * d, z], [Math.cos(a) * d * 0.55, y + Math.sin(a) * d * 0.55, z + l * 0.6]], [0.018, 0.001], { seg: 5, steps: 1 }), B.head, tooth); }
  // Four jaws that open like a flower.
  const jaw = (bone: B, at: V3, dir: V3) => {
    const j = new Clay(0.02, { c: hide, layer: Skin.scale, k: 0.04 }), tip = add3(add3(at, dir, 0.17), [0, 0, 0.36]);
    j.limb(bone, at, add3(add3(at, dir, 0.16), [0, 0, 0.17]), 0.1, 0.085).limb(bone, add3(add3(at, dir, 0.16), [0, 0, 0.17]), tip, 0.085, 0.02).limb(bone, add3(at, [0, 0, 0.06]), add3(add3(at, dir, 0.1), [0, 0, 0.3]), 0.06, 0.02, { c: '#a8442a', layer: Skin.flesh, k: 0.02 });
    r.clay(j);
    r.add(tube([add3(tip, [0, 0, -0.04]), add3(add3(tip, dir, -0.03), [0, 0, 0.1]), add3(add3(tip, dir, -0.13), [0, 0, 0.17])], [0.028, 0.02, 0.001], { seg: 6 }), bone, tooth);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const side: V3 = [-dir[1] * s * 0.07, dir[0] * s * 0.07, 0], q = add3(add3(add3(at, dir, 0.09 + i * 0.03), side), [0, 0, 0.1 + i * 0.08]); r.add(tube([q, add3(add3(q, dir, -0.07), [0, 0, 0.05])], [0.014, 0.001], { seg: 4, steps: 1 }), bone, tooth); }
  };
  jaw(B.armL, [0.15, 1.93, 0.28], [0.7, 0.72, 0]); jaw(B.armR, [-0.15, 1.93, 0.28], [-0.7, 0.72, 0]); jaw(B.foreL, [0.16, 1.69, 0.35], [0.72, -0.68, 0]); jaw(B.foreR, [-0.16, 1.69, 0.35], [-0.72, -0.68, 0]);
  // Plates along the back, each with its horn.
  spineAt.forEach(([b, at, w], i) => { if (i < 1) return; const up: V3 = i < 7 ? [0, 0.25, -1] : [0, 0.85, -0.55]; for (const x of [-0.62, 0, 0.62]) { const q: V3 = [at[0] + x * w * 0.95, at[1] + up[1] * w * 0.5 * (1 - Math.abs(x) * 0.6), at[2] + up[2] * w * (1 - Math.abs(x) * 0.35) * 0.93]; r.add(tube([q, add3(q, [x * 0.8, up[1] + 0.15, up[2]], 0.13 - Math.abs(x) * 0.05), add3(q, [x * 1.1, up[1] + 0.75, up[2] * 1.05], 0.2 - Math.abs(x) * 0.09)], [0.052, 0.034, 0.002], { seg: 6, steps: 6 }), b, { c: '#4a3018', layer: Skin.bone }); } });
  // The sand it has thrown up around itself.
  const s = new Clay(0.05, { c: '#cfa468', layer: Skin.cloth, k: 0.12 });
  for (let i = 0; i < 9; i++) { const a = i * 0.698, d = 0.46 + (i % 2) * 0.07; s.ball(B.hips, [Math.cos(a) * d, 0.0, Math.sin(a) * d - 0.1], [0.2, 0.11 + (i % 3) * 0.03, 0.2]); }
  r.clay(s);
}

/** Khepraan, who swallowed a sun and stands taller for it. */
export function sunlord(r: RigBuilder) {
  const flesh: ClayOpts = { c: '#33261f', layer: Skin.flesh }, gold: Look = { c: '#c8922e', trim: '#ffe6a4', metal: 0.95, layer: Skin.plate }, lapis = '#1f4f9a', fire = '#ffb02a', g = { c: '#e0ae48', metal: 0.95, layer: Skin.plate };
  human(r, { torso: flesh, arm: flesh, fore: flesh, hand: flesh, leg: flesh, shin: flesh, foot: { c: '#4a3222', layer: Skin.leather }, bulk: 1.3, waist: 1.02 });
  // A breastplate of beetle wings under a collar as wide as the shoulders.
  shell(r, B.torso, [[1.09, 0.172, 0.138], [1.2, 0.172, 0.144, 0.004], [1.33, 0.236, 0.18, 0.008], [1.43, 0.25, 0.184, 0.006], [1.5, 0.2, 0.15]], -PI, PI, gold, { keel: 0.07, box: 2.2, seg: 26 });
  for (let i = 0; i < 4; i++) shell(r, B.torso, [[1.385 + i * 0.045, 0.3 - i * 0.055, 0.222 - i * 0.032, 0.004], [1.435 + i * 0.045, 0.262 - i * 0.05, 0.192 - i * 0.028, 0.002]], -PI, PI, { c: [lapis, g.c, '#a8321e', g.c][i], metal: i % 2 ? 0.95 : 0.6, layer: Skin.plate, trim: gold.trim }, { seg: 30, sub: 1, inner: !i, rim: 0.006 });
  // The scarab, holding its ember.
  r.add(P.ball, B.torso, { c: lapis, metal: 0.7, layer: Skin.plate, at: [0, 1.27, 0.19], scale: [0.11, 0.13, 0.05] }).add(P.ball, B.torso, { c: fire, glow: 1.6, layer: Skin.bone, at: [0, 1.365, 0.215], scale: [0.07, 0.07, 0.04] });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.add(tube([[s * 0.05, 1.29 - i * 0.012, 0.2], [s * (0.13 + i * 0.006), 1.35 - i * 0.035, 0.182 - i * 0.004], [s * (0.21 - i * 0.012), 1.4 - i * 0.055, 0.13 - i * 0.006]], [0.012, 0.016, 0.003], { seg: 5, steps: 7, squash: 0.5 }), B.torso, i % 2 ? { ...g, c: lapis, metal: 0.7 } : g);
  // Kilt, apron and a lion's share of gold.
  r.add(skirt([[0.5, 0.27, 0.25], [0.75, 0.232, 0.2], [1.06, 0.186, 0.15]], 18, 0.06), B.skirt, { c: '#e2d6b8', skin: (x, y) => { const k = (1 - smooth(y, 0.45, 1.0)) * 0.6, l = smooth(x, -0.2, 0.2); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; } });
  r.add(drape(0.15, 0.22, 0.66, -0.05, { folds: 1, cols: 6, wrap: 0 }), B.skirt, { c: lapis, at: [0, 1.02, 0.18] }); for (let i = 0; i < 4; i++) r.add(P.box, B.skirt, { ...g, at: [0, 0.92 - i * 0.14, 0.205 + i * 0.022], rot: [-0.1, 0, 0], scale: [0.14 + i * 0.016, 0.02, 0.012] });
  shell(r, B.hips, [[0.99, 0.2, 0.162], [1.09, 0.184, 0.148]], -PI, PI, gold, { seg: 24 }); r.add(P.gem, B.hips, { c: fire, glow: 1.4, at: [0, 1.04, 0.172], scale: [0.09, 0.07, 0.03] });
  pauldrons(r, gold, 1.5, 4, { x: 0.35, y: 1.5 }); vambraces(r, gold, 1.24); greaves(r, gold, 1.22);
  for (let i = 0; i < 6; i++) { const a = 0.35 + i * 0.36, l = i % 2 ? 0.16 : 0.28; r.pair(tube([[0.35 + Math.cos(a) * 0.12, 1.53 + Math.sin(a) * 0.12, -0.02], [0.35 + Math.cos(a) * (0.12 + l), 1.53 + Math.sin(a) * (0.12 + l), -0.06]], [0.034, 0.002], { seg: 5, steps: 2, squash: 0.5 }), B.armL, { ...g, c: '#ffe0a0' }); }
  // The jackal's head, under a striped cloth.
  const h = new Clay(0.0145, { c: '#1c1512', layer: Skin.hair, k: 0.03 }), z = 0.04;
  h.limb(B.head, [0, 1.5, 0], [0, 1.72, 0.0], 0.09, 0.08).ball(B.head, [0, 1.82, z - 0.02], [0.1, 0.105, 0.12]).limb(B.head, [0, 1.8, z + 0.06], [0, 1.75, z + 0.32], 0.066, 0.034).limb(B.head, [0, 1.745, z + 0.05], [0, 1.705, z + 0.27], 0.045, 0.024, { k: 0.012 }).ball(B.head, [0, 1.772, z + 0.345], [0.026, 0.02, 0.02], { c: '#080504', layer: Skin.leather });
  h.pair(B.head, B.head, (n, q) => h.limb(n, [q * 0.06, 1.88, z - 0.03], [q * 0.12, 2.2, z - 0.05], 0.05, 0.008).limb(n, [q * 0.068, 1.93, z + 0.0], [q * 0.115, 2.12, z - 0.02], 0.028, 0.008, { mode: 'cut', k: 0.012 }).ball(n, [q * 0.058, 1.83, z + 0.09], [0.024, 0.015, 0.026], { mode: 'cut', k: 0.01 }));
  r.clay(h);
  r.pair(P.ball, B.head, { c: fire, glow: 2.6, at: [0.054, 1.828, z + 0.085], scale: [0.032, 0.02, 0.032] }); r.pair(tube([[0.07, 1.825, z + 0.075], [0.09, 1.8, z + 0.03], [0.085, 1.74, z + 0.03]], [0.006, 0.008, 0.002], { seg: 4, steps: 6 }), B.head, g);
  for (let i = 0; i < 9; i++) { const s = i % 2, a0 = 1.15 + i * 0.03; shell(r, B.head, [[1.5 + i * 0.052, 0.172 - i * 0.0055, 0.128, -0.035], [1.555 + i * 0.052, 0.166 - i * 0.0065, 0.13, -0.035]], a0, 2 * PI - a0, { c: s ? '#e0ae48' : lapis, metal: s ? 0.92 : 0.4, layer: s ? Skin.plate : Skin.cloth }, { seg: 20, sub: 1, inner: true, rim: 0 }); }
  shell(r, B.head, [[1.9, 0.11, 0.128, -0.02], [1.945, 0.09, 0.11, -0.02]], -PI, PI, gold, { seg: 22, sub: 1 });
  // And the sun itself, riding behind him.
  r.add(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 40).rotateX(PI / 2), B.torso, { c: '#ff9a1e', glow: 1.1, layer: Skin.bone, at: [0, 2.06, -0.26] }).add(new THREE.TorusGeometry(0.255, 0.024, 8, 44), B.torso, { ...g, at: [0, 2.06, -0.26] });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2, l = i % 2 ? 0.12 : 0.24; if (Math.sin(a) < -0.75) continue; r.add(tube([[Math.cos(a) * 0.27, 2.06 + Math.sin(a) * 0.27, -0.26], [Math.cos(a) * (0.27 + l), 2.06 + Math.sin(a) * (0.27 + l), -0.28]], [0.034, 0.002], { seg: 4, steps: 2, squash: 0.45 }), B.torso, i % 2 ? g : { ...g, c: '#ffe0a0' }); }
  r.add(tube([[0, 1.45, -0.2], [0, 1.7, -0.29], [0, 1.86, -0.28]], [0.03, 0.024, 0.02], { seg: 7, steps: 7 }), B.torso, g);
  cape(r, '#7a1f14', { w0: 0.66, w1: 1.2, len: 1.42, y: 1.56, z: -0.25, trim: '#e0ae48' });
  // A glaive with a crescent of white-hot bronze.
  r.add(tube([along(-0.85), along(1.0)], [0.022, 0.025], { seg: 8, steps: 3 }), B.main, { c: lapis, metal: 0.5, layer: Skin.plate }); for (const q of [-0.82, -0.3, 0.3, 0.62, 0.96]) r.add(P.ring, B.main, { ...g, at: along(q), scale: [0.078, 0.078, 0.16] });
  const e = new THREE.Shape(); e.moveTo(-0.03, -0.02); e.quadraticCurveTo(0.24, 0.1, 0.24, 0.46); e.quadraticCurveTo(0.24, 0.76, 0.0, 0.94); e.quadraticCurveTo(0.1, 0.66, 0.04, 0.42); e.quadraticCurveTo(0.0, 0.22, -0.1, 0.12); e.closePath();
  r.add(new THREE.ExtrudeGeometry(e, { depth: 0.014, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.007), B.main, { c: '#ffd890', metal: 0.9, glow: 0.1, layer: Skin.plate, at: along(0.96), rot: [PI / 2, 0, PI / 2] });
  r.add(P.ball, B.main, { c: fire, glow: 1.5, layer: Skin.bone, at: along(1.02), scale: 0.1 }).add(new THREE.TorusGeometry(0.075, 0.014, 6, 22), B.main, { ...g, at: along(1.02), rot: [0, PI / 2, 0] });
}
