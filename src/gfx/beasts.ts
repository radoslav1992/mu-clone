import * as THREE from 'three';
import { boulder } from './nature';
import { PI, along, cape, lathe, mid, shell, smooth, web, type Look } from './parts';
import { B, HUMAN, P, type Bones, type Hide, type PartOpts, type RigBuilder, type Weights } from './rig';
import { Clay, blade, drape, honed, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { helm } from './helms';
import { fleshOf, harness, metal, smith } from './folk';
import { over, sheet } from './forge';
import { bell, hood, mantlet, tint } from './tailor';
import { girdle, skirtOf, spaulders, tabard } from './armoury';
import { Page, figure } from './figures';
import { beastly, crown } from './kin';

/**
 * Creatures that are not built like people. Each one lays the shared set of bones out its own way,
 * and `gaits.ts` knows how to move that layout.
 */

const lay = (over: Partial<Record<B, Bones[number]>>): Bones => HUMAN.map((b, i) => over[i as B] ?? b);
/** Bones a creature has no use for stay at its root. */
const tone = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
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
  const hide = ['#4a3c2c', '#17110f', '#33483f', '#5e3718', '#1c1720', '#3e2f1e'][skin], pale = ['#8a7450', '#3a1c22', '#8a9a80', '#a86a2c', '#4a3448', '#7a6440'][skin], mark = ['#a89c78', '#a81420', '#8a4326', '#4a2812', '#d09a34', '#2a2016'][skin], eye = ['#9aff6a', '#ff2a3a', '#ffd06a', '#ff9a2a', '#ff5a1e', '#ffd84a'][skin];
  const layer = beetle ? Skin.bark : crab ? Skin.leather : sting ? Skin.bone : skin === 1 ? Skin.scale : Skin.hair, metal = skin === 4 ? 0.35 : 0;
  r.bones = own({
    [B.hips]: [-1, 0, 0.62, 0], [B.torso]: [0, 0, 0.66, -0.2], [B.head]: [0, 0, 0.6, 0.26],
    [B.armL]: [0, 0.15, 0.6, 0.19], [B.foreL]: [0, 0.18, 0.6, 0.07], [B.legL]: [0, 0.18, 0.6, -0.06], [B.shinL]: [0, 0.15, 0.6, -0.17],
    [B.armR]: [0, -0.15, 0.6, 0.19], [B.foreR]: [0, -0.18, 0.6, 0.07], [B.legR]: [0, -0.18, 0.6, -0.06], [B.shinR]: [0, -0.15, 0.6, -0.17],
    [B.off]: [0, 0.13, 0.58, 0.28], [B.main]: [0, -0.13, 0.58, 0.28],
    [B.cape]: [B.torso, 0, 0.7, -0.78], [B.cape2]: [B.cape, 0, 0.98, -1.04], [B.cape3]: [B.cape2, 0, 1.36, -0.98], [B.skirt]: [B.cape3, 0, 1.62, -0.66],
  });
  r.bound = [0.8, 2];
  const o: PartOpts = { c: hide, layer, metal }, joint: PartOpts = { ...o, c: `#${new THREE.Color(hide).lerp(new THREE.Color(pale), 0.45).getHexString()}` };
  // The legs, joint by joint: a short hip, a stout thigh, a knee, a shin and a foot that tapers to a claw.
  const hairy = skin === 0, from = r.mark(), dark = tone(hide, 0.6);
  LEGS.forEach((bone, i) => {
    const a = [0.95, 0.3, -0.3, -0.98][i], s = Math.sin(a), c = Math.cos(a), hip: V3 = [i % 3 ? 0.18 : 0.15, 0.6, [0.19, 0.07, -0.06, -0.17][i]];
    const kneeR = crab ? 0.42 : sting ? 0.4 : beetle ? 0.38 : 0.36, kneeY = crab ? 0.82 : sting ? 0.78 : beetle ? 0.74 : 1.0, footR = crab ? 0.78 : sting ? 0.82 : beetle ? 0.7 : 0.88, w = crab ? 0.062 : sting ? 0.044 : beetle ? 0.048 : hairy ? 0.044 : 0.038;
    const at = (d: number, y: number): V3 => [hip[0] + c * d, y, hip[2] + s * d], on = (t: number, y: number) => at(mid(kneeR, footR, t), y), knee = at(kneeR, kneeY), l: PartOpts = { ...o, layer: hairy ? Skin.leather : layer }, shin = on(0.16, kneeY * 0.93), ankle = on(0.6, kneeY * 0.42);
    r.pair(tube([[hip[0] - 0.04, hip[1] - 0.01, hip[2] - s * 0.04], at(0.05, 0.64), at(0.085, mid(0.62, kneeY, 0.24))], [w * 1.15, w * 1.3, w * 0.8], { seg: 9, steps: 6 }), bone, { ...l, c: dark });
    r.pair(tube([at(0.07, mid(0.61, kneeY, 0.2)), at(kneeR * 0.42, mid(0.6, kneeY, 0.62)), at(kneeR * 0.75, mid(0.6, kneeY, 0.92)), at(kneeR * 0.95, kneeY * 0.995)], [w * 0.72, w * 1.24, w * 1.12, w * 0.76], { seg: 10, steps: 12 }), bone, l);
    r.pair(tube([at(kneeR * 0.93, kneeY * 0.99), [knee[0], kneeY + w * 0.12, knee[2]], shin], [w * 0.66, w * 0.98, w * 0.68], { seg: 9, steps: 6 }), bone, { ...l, c: skin === 4 ? mark : hairy ? pale : joint.c, metal: skin === 4 ? 0.8 : 0 });
    r.pair(tube([on(0.14, kneeY * 0.95), on(0.3, kneeY * 0.78), ankle], [w * 0.6, w * 0.92, w * 0.54], { seg: 9, steps: 9 }), bone, l);
    r.pair(tube([on(0.585, kneeY * 0.44), on(0.8, kneeY * 0.21), on(0.93, 0.075)], [w * 0.44, w * 0.52, w * 0.32], { seg: 8, steps: 7 }), bone, { ...l, c: hairy ? dark : mark });
    r.pair(tube([on(0.925, 0.085), on(0.97, 0.035), on(1.02, 0.0)], [w * 0.3, w * 0.22, 0.0015], { seg: 7, steps: 5 }), bone, { ...l, c: '#140e0a' });
    const spikes = hairy ? 0 : skin === 1 ? 6 : 4;
    for (let k = 0; k < spikes; k++) { const t = k / spikes, q = on(0.2 + t * 0.6, kneeY * (0.9 - t * 0.68)), e = k % 2 ? 1 : -1, d: V3 = [c * 0.4 - s * e * 0.7, 0.05, s * 0.4 + c * e * 0.7], n = sting ? 0.045 : 0.07; r.pair(tube([q, add3(q, d, n * 0.6), add3(q, [d[0], -0.35, d[2]], n)], [w * 0.2, w * 0.12, 0.0008], { seg: 5, steps: 3 }), bone, { ...l, c: dark }); }
  });
  if (crab) {
    // One broad shell, rough with barnacles and weed, eyes on stalks, and a claw on each side as big as a man's chest.
    const c = new Clay(0.024, { c: hide, layer, k: 0.05 });
    c.ball(B.hips, [0, 0.66, -0.1], [0.46, 0.19, 0.38]).ball(B.hips, [0, 0.74, -0.12], [0.34, 0.16, 0.28]).ball(B.hips, [0, 0.54, 0], [0.32, 0.12, 0.28], { c: pale }).ball(B.head, [0, 0.62, 0.26], [0.16, 0.09, 0.08], { c: pale, k: 0.03 });
    c.pair(B.hips, B.hips, (n, q) => { for (let i = 0; i < 5; i++) c.limb(n, [q * (0.36 + Math.sin(i * 0.8) * 0.07), 0.68, 0.2 - i * 0.12], [q * (0.5 + Math.sin(i * 0.8) * 0.07), 0.7, 0.24 - i * 0.14], 0.045, 0.012, { c: mark, k: 0.02 }); });
    for (let i = 0; i < 60; i++) { const a = i * 2.4, d = Math.sqrt(i / 60), x = Math.cos(a) * d * 0.42, z = -0.1 + Math.sin(a) * d * 0.33, y = 0.66 + 0.235 * Math.sqrt(Math.max(0, 1 - d * d * 0.9)); c.ball(B.hips, [x, y - 0.006, z], 0.012 + (i % 4) * 0.004, { c: i % 3 ? hide : tone(pale, 0.8), k: 0.012 }); }
    c.ball(B.hips, [0, 0.93, -0.12], [0.2, 0.08, 0.16], { mode: 'paint', c: '#1f2e2a', k: 0.09 }).pair(B.hips, B.hips, (n, q) => c.ball(n, [q * 0.26, 0.84, -0.08], [0.08, 0.05, 0.1], { mode: 'paint', c: mark, k: 0.06 }));
    r.clay(c);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.09 + (i % 4) * 0.075, x = Math.cos(a) * d, z = -0.12 + Math.sin(a) * d; r.add(lathe([[0.5, 0], [0.42, 0.35], [0.2, 0.8], [0.13, 0.7], [0, 0.35]], 8), B.hips, { c: '#b9b29a', layer: Skin.bone, at: [x, 0.86 - d * d * 1.3, z], rot: [Math.sin(a) * d * 1.6, 0, -Math.cos(a) * d * 1.6], scale: 0.075 + (i % 3) * 0.022 }); }
    for (let i = 0; i < 5; i++) r.add(tube([[-0.16 + i * 0.09, 0.9, -0.2], [-0.2 + i * 0.1, 1.06 + (i % 2) * 0.06, -0.28], [-0.24 + i * 0.12, 1.0, -0.4]], [0.016, 0.013, 0.002], { seg: 5, steps: 6, squash: 0.35 }), B.hips, { c: i % 2 ? '#3a6a3a' : '#5a7a34', layer: Skin.leather });
    r.pair(tube([[0.07, 0.68, 0.3], [0.09, 0.82, 0.36]], [0.016, 0.02], { seg: 6, steps: 2 }), B.head, o); r.pair(P.ball, B.head, { c: '#0c0a08', layer: Skin.bone, at: [0.092, 0.838, 0.368], scale: [0.046, 0.056, 0.046] }); r.pair(P.ball, B.head, { c: eye, glow: 0.7, layer: Skin.bone, at: [0.098, 0.846, 0.384], scale: [0.02, 0.026, 0.018] });
    for (const x of [0.03, 0.07]) r.pair(tube([[x, 0.58, 0.32], [x * 0.9, 0.52, 0.37], [x * 0.5, 0.48, 0.34]], [0.018, 0.014, 0.004], { seg: 5 }), B.head, { ...o, c: pale });
  } else if (sting) {
    // Plates overlap from the head to the root of the tail.
    const c = new Clay(0.022, { c: hide, layer, metal, k: 0.022 });
    c.ball(B.hips, [0, 0.625, 0.13], [0.185, 0.095, 0.19]).ball(B.hips, [0, 0.645, -0.03], [0.225, 0.1, 0.09], { rot: [-0.2, 0, 0], k: 0.006 }).limb(B.hips, [0, 0.735, 0.24], [0, 0.745, 0.05], 0.006, 0.01, { mode: 'cut', k: 0.02 });
    for (let i = 0; i < 6; i++) c.ball(B.torso, [0, 0.655 + Math.sin(i * 0.6) * 0.018, -0.12 - i * 0.105], [0.25 - i * i * 0.0062, 0.112 - i * 0.004, 0.082], { rot: [-0.24, 0, 0], k: 0.005 }); for (const q of [-1, 1]) c.limb(B.torso, [q * 0.1, 0.77, -0.08], [q * 0.06, 0.775, -0.68], 0.009, 0.008, { k: 0.02 });
    c.ball(B.hips, [0, 0.56, -0.12], [0.18, 0.07, 0.36], { c: pale, k: 0.02 }).pair(B.hips, B.hips, (n, q) => c.ball(n, [q * 0.055, 0.695, 0.21], [0.034, 0.032, 0.04], { c: mark, k: 0.02 })).limb(B.torso, [0, 0.79, 0.1], [0, 0.8, -0.72], 0.07, 0.05, { mode: 'paint', c: mark, k: 0.06 });
    r.clay(c);
    // The tail, barrel by barrel, up and over the back, with a keel down each side.
    const path: V3[] = [[0, 0.7, -0.72], [0, 0.77, -0.88], [0, 0.92, -1.01], [0, 1.1, -1.06], [0, 1.29, -1.02], [0, 1.46, -0.9], [0, 1.58, -0.74]], own: B[] = [B.cape, B.cape, B.cape2, B.cape2, B.cape3, B.cape3];
    const t = new Clay(0.0165, { c: hide, layer, metal, k: 0.006 });
    own.forEach((b, i) => {
      const p = path[i], q = path[i + 1], d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), u = d.clone().normalize(), w = 0.092 - i * 0.0035, up: V3 = [0, -u.z, u.y], on = (k: number, lift = 0, x = 0): V3 => [x, p[1] + d.y * k + up[1] * lift, p[2] + d.z * k + up[2] * lift];
      t.limb(b, on(0.12), on(0.8), w * 0.8, w); for (const x of [-1, 1]) t.limb(b, on(0.1, w * 0.62, x * w * 0.42), on(0.86, w * 0.86, x * w * 0.5), 0.014, 0.019, { c: mark, k: 0.012 }).limb(b, on(0.12, -w * 0.5, x * w * 0.6), on(0.82, -w * 0.62, x * w * 0.68), 0.012, 0.015, { k: 0.012 }); t.limb(b, on(-0.06), on(0.2), w * 0.55, w * 0.55, { c: dark });
    });
    t.ball(B.skirt, [0, 1.62, -0.64], [0.082, 0.084, 0.115], { rot: [0.5, 0, 0], k: 0.014 }).limb(B.skirt, [0, 1.57, -0.76], [0, 1.6, -0.7], 0.05, 0.05, { c: dark, k: 0.01 });
    r.clay(t);
    r.add(tube([[0, 1.645, -0.57], [0, 1.665, -0.46], [0, 1.6, -0.36], [0, 1.45, -0.335]], [0.05, 0.034, 0.019, 0.001], { seg: 10, steps: 14 }), B.skirt, { c: skin === 4 ? '#ffb03a' : '#3a1c0c', glow: skin === 4 ? 0.5 : 0, layer: Skin.bone });
    if (skin === 4) {
      const gold = { c: mark, metal: 0.92, layer: Skin.plate };
      for (let i = 0; i < 5; i++) r.pair(tube([[0.16 - i * 0.014, 0.74, -0.1 - i * 0.12], [0.24 - i * 0.016, 0.86, -0.14 - i * 0.125], [0.25 - i * 0.016, 1.0 - i * 0.02, -0.24 - i * 0.13]], [0.034, 0.024, 0.002], { seg: 6 }), B.torso, gold);
      for (let i = 0; i < 5; i++) r.add(tube([[-0.05 + i * 0.025, 0.72, 0.26], [-0.1 + i * 0.05, 0.86 + (i === 2 ? 0.08 : 0), 0.24], [-0.13 + i * 0.065, 1.0 + (i === 2 ? 0.1 : 0), 0.16]], [0.022, 0.016, 0.002], { seg: 5 }), B.head, gold);
      for (let i = 0; i < 4; i++) r.add(new THREE.TorusGeometry(0.236 - i * 0.012, 0.012, 6, 26), B.torso, { ...gold, at: [0, 0.65, -0.2 - i * 0.125], scale: [1, 0.55, 1] });
    }
    r.pair(P.ball, B.head, { c: eye, glow: 0.5, layer: Skin.bone, at: [0.045, 0.714, 0.237], scale: 0.024 }); r.pair(P.ball, B.head, { c: eye, glow: 0.5, layer: Skin.bone, at: [0.125, 0.665, 0.255], scale: 0.015 });
    r.pair(tube([[0.05, 0.6, 0.32], [0.06, 0.58, 0.42], [0.02, 0.55, 0.45]], [0.03, 0.022, 0.003], { seg: 6 }), B.head, { ...o, c: mark });
  } else if (beetle) {
    // Two halves of bark for a back, with the moss still on, and a forked horn in front.
    const c = new Clay(0.022, { c: hide, layer, k: 0.035 });
    c.ball(B.torso, [0, 0.72, -0.4], [0.37, 0.27, 0.46]).ball(B.hips, [0, 0.68, 0.06], [0.28, 0.19, 0.2]).ball(B.head, [0, 0.62, 0.28], [0.16, 0.11, 0.12]).ball(B.torso, [0, 0.56, -0.34], [0.28, 0.14, 0.38], { c: pale });
    c.limb(B.torso, [0, 1.02, -0.02], [0, 0.98, -0.78], 0.014, 0.016, { mode: 'cut', c: mark, k: 0.02 }); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) c.limb(B.torso, [q * (0.07 + i * 0.075), 0.99 - i * i * 0.016, -0.12 - i * 0.02], [q * (0.05 + i * 0.07), 0.95 - i * i * 0.016, -0.74 + i * 0.05], 0.008, 0.01, { mode: 'cut', k: 0.014 });
    r.clay(c);
    { const grown = r.mark(), m = new Clay(0.022, { c: '#4a5c28', layer: Skin.leather, k: 0.05 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.06 + (i % 4) * 0.07, x = Math.cos(a) * d, z = -0.42 + Math.sin(a) * d * 1.3; m.ball(B.torso, [x, 0.965 - x * x * 1.9 - (z + 0.4) ** 2 * 1.2, z], [0.075, 0.03, 0.085], { c: ['#4c5e2a', '#66783a', '#3c4c22'][i % 3] }); } r.clay(m); r.coat(grown, { n: 2600, len: 0.04, wide: 0.03, bunch: 0.08, lift: 0.9, tint: [0.7, 1.7], at: (_x, _y, _z, ny) => (ny < 0 ? 0 : 1), flow: (x, _y, z) => [x + 0.2, 0.3, z + 0.3] }); }
    for (const [x, z, k] of [[0.05, -0.3, 0.17], [-0.12, -0.42, 0.13], [0.1, -0.62, 0.14]]) r.thing('fern_02', B.torso, { c: '#e8f0c8', layer: Skin.leather, at: [x, 0.97 - x * x * 1.9 - (z + 0.4) ** 2 * 1.2, z], rot: [0, x * 20, -x * 1.6], scale: k }, false, 1.3);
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
    if (skin === 0) r.coat(from, { n: 1500, len: 0.095, wide: 0.026, bunch: 0.05, lift: 0.75, tint: [0.65, 1.8], tip: '#a88f62', at: (x, y, z) => (y < 0.1 ? 0 : z > 0.33 && Math.abs(x) < 0.13 ? 0.12 : y > 0.99 && z < -0.3 && Math.abs(x) < 0.12 ? 0.25 : z < -0.2 && Math.abs(x) < 0.36 ? 1.1 : 0.62), flow: (x, y, z) => (z < -0.2 && Math.abs(x) < 0.36 ? [x, -0.15, -1] : [x * 1.2, -0.8, z * 1.2]) });
    if (skin === 0) for (let i = 0; i < 14; i++) { const a = i * 2.4, h = 0.1 + (i / 60) * 0.9, w = Math.sqrt(1 - (h - 0.1) ** 2 * 0.9), n: V3 = [Math.cos(a) * w, h, Math.sin(a) * w], q: V3 = [n[0] * 0.32, 0.76 + n[1] * 0.28, -0.55 + n[2] * 0.39]; r.add(tube([q, add3(q, [n[0], n[1] * 0.7, n[2] - 0.6], 0.075)], [0.006, 0.001], { seg: 3, steps: 1 }), B.torso, { c: i % 3 ? '#8a7e60' : '#c8bc94', layer: Skin.hair }); }
    else {
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.9; r.add(tube([[Math.sin(a) * 0.12, 0.72, 0.16 - Math.cos(a) * 0.02], [Math.sin(a) * 0.2, 0.88 - Math.abs(i - 3) * 0.015, 0.12], [Math.sin(a) * 0.22, 1.06 - Math.abs(i - 3) * 0.035, 0.02]], [0.026, 0.018, 0.002], { seg: 6 }), B.hips, { c: '#d8c8a8', layer: Skin.bone }); }
      for (let i = 0; i < 9; i++) r.add(tube([[0, 1.1 - (i / 9) ** 2 * 0.3, -0.3 - i * 0.075], [0, 1.22 - (i / 9) ** 2 * 0.32, -0.36 - i * 0.08]], [0.022, 0.002], { seg: 5, steps: 2 }), B.torso, { c: mark, layer: Skin.bone });
      // Eggs, carried below in a net of silk.
      for (let i = 0; i < 9; i++) r.add(P.ball, B.torso, { c: '#d8d0bc', layer: Skin.cloth, at: [Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), 0.47 - Math.sqrt(i) * 0.008, -0.62 + Math.sin(i * 2.4) * 0.065 * Math.sqrt(i)], scale: 0.12 });
    }
    for (const [x, y, z, w] of [[0.034, 0.655, 0.366, 0.042], [0.085, 0.64, 0.35, 0.03], [0.05, 0.695, 0.338, 0.026], [0.108, 0.678, 0.31, 0.022]]) r.pair(P.ball, B.head, { c: tone(eye, 0.55), glow: 0.5, layer: Skin.bone, at: [x, y, z], scale: w });
    r.pair(tube([[0.05, 0.57, 0.34], [0.062, 0.52, 0.42], [0.05, 0.42, 0.42]], [0.038, 0.032, 0.02], { seg: 7 }), B.head, { ...o, c: pale }); r.pair(tube([[0.05, 0.43, 0.42], [0.04, 0.36, 0.41], [0.015, 0.3, 0.37]], [0.018, 0.012, 0.001], { seg: 6 }), B.head, { c: skin ? '#c8b088' : '#2a1c12', layer: Skin.bone });
  }
  // The front pair of limbs: feelers on a spider, pincers on the others.
  if (skin < 2 || beetle) { r.pair(tube([[0.13, 0.58, 0.28], [0.2, 0.66, 0.42], [0.19, 0.52, 0.52], [0.16, 0.36, 0.54]], [0.026, 0.024, 0.018, 0.01], { seg: 6, steps: 9 }), B.off, o); return; }
  const k = crab ? 1.25 : skin === 4 ? 1.12 : 0.92, el: V3 = [0.4, 0.68, 0.36], wr: V3 = [0.36 + (crab ? 0.06 : 0), 0.6, 0.6];
  r.pair(tube([[0.13, 0.58, 0.28], [0.28, 0.66, 0.28], el], [0.045, 0.055, 0.05], { seg: 8, steps: 6 }), B.off, o); r.pair(tube([el, [0.43, 0.66, 0.48], wr], [0.05, 0.062, 0.05], { seg: 8, steps: 6 }), B.off, o); r.pair(P.ball, B.off, { ...joint, at: el, scale: 0.108 });
  const claw = new Clay(0.0155, { c: crab ? mark : hide, layer, metal, k: 0.02 });
  claw.pair(B.off, B.main, (n, q) => {
    const X = (x: number, z: number, y = 0.61): V3 => [q * (wr[0] + x * k), y, 0.6 + z * k], tipc = crab ? '#1c1614' : mark;
    claw.ball(n, X(0.012, 0.12), [0.085 * k, 0.075 * k, 0.13 * k]).ball(n, X(0.04, 0.17), [0.055 * k, 0.062 * k, 0.09 * k]).limb(n, X(-0.02, 0.0), X(0, 0.05), 0.04 * k, 0.05 * k, { c: dark });
    claw.limb(n, X(0.055, 0.22), X(0.078, 0.33), 0.042 * k, 0.03 * k).limb(n, X(0.078, 0.33), X(0.03, 0.47), 0.03 * k, 0.008 * k, { c: tipc }); claw.limb(n, X(-0.045, 0.2, 0.615), X(-0.066, 0.31, 0.62), 0.034 * k, 0.025 * k, { k: 0.008 }).limb(n, X(-0.066, 0.31, 0.62), X(-0.014, 0.45, 0.615), 0.025 * k, 0.007 * k, { c: tipc, k: 0.01 });
    for (let i = 0; i < 5; i++) claw.ball(n, X(0.05 - Math.abs(i - 1) * 0.006, 0.27 + i * 0.036), 0.012 * k, { c: '#e8dcc0', k: 0.004 }).ball(n, X(-0.044 + i * 0.007, 0.27 + i * 0.034), 0.01 * k, { c: '#e8dcc0', k: 0.004 });
  });
  r.clay(claw);
  if (crab || skin === 4) for (let i = 0; i < 4; i++) r.pair(tube([[wr[0] + 0.05 * k, 0.66, 0.6 + (0.05 + i * 0.05) * k], [wr[0] + 0.09 * k, 0.75, 0.6 + (0.04 + i * 0.05) * k]], [0.02, 0.002], { seg: 5, steps: 1 }), B.off, { c: skin === 4 ? mark : pale, metal: skin === 4 ? 0.92 : 0, layer: skin === 4 ? Skin.plate : Skin.bone });
}

// ---------------------------------------------------------------- the dead that float

const DRIFT = lay({ [B.cape]: [0, 0, 0.92, -0.01], [B.cape2]: [B.cape, 0, 0.58, -0.03], [B.cape3]: [B.cape2, 0, 0.28, -0.06] });
const shroud = chain('y', [[1.02, B.hips], [0.84, B.cape], [0.52, B.cape2], [0.18, B.cape3]]);

/** Wailing Wraith, Revenant, their king Veshkar, and the shades that never left their cells. */
export function wraith(r: RigBuilder, skin: number) {
  const lord = skin === 2, cloth = ['#56685c', '#2c2440', '#1d2a28', '#5a4a42'][skin], inner = ['#2c3832', '#120d1e', '#0c1312', '#241816'][skin], light = ['#8ff0c8', '#b48aff', '#5affc0', '#ff7a4a'][skin], bone = { c: ['#b9bda8', '#a89c9c', '#d2c6a0', '#b8a894'][skin], layer: Skin.bone }, gold = { c: '#c9a04a', metal: 0.92, layer: Skin.plate };
  const f = figure('rift'); r.on(f); const cold: Hide = { c: bone.c, layer: Skin.bone }, old: Hide = { c: tint(bone.c, 0.7), layer: Skin.bone }, [ex, ey, ez] = f.eye, sh = f.bones[B.armL][2];
  // Bones to the waist, and below it nothing but rags.
  r.skeleton((_x, y, _z, b) => (b === B.legL || b === B.legR || b === B.shinL || b === B.shinR || y < 1.02 ? null : b === B.torso || b === B.hips ? old : cold));
  r.limbs({ [B.cape]: DRIFT[B.cape], [B.cape2]: DRIFT[B.cape2], [B.cape3]: DRIFT[B.cape3] }); r.bound = [1.2, 2.8];
  r.pair(P.ball, B.head, { c: '#060504', at: [ex, ey, ez - 0.026], scale: [0.036, 0.034, 0.03], fit: true }).add(P.ball, B.head, { c: '#060504', at: [0, ey - 0.034, ez - 0.012], scale: [0.018, 0.026, 0.03], fit: true }).pair(P.ball, B.head, { c: light, glow: 2.4, at: [ex, ey, ez - 0.004], scale: 0.017, fit: true }).add(P.ball, B.head, { c: light, glow: 0.7, at: [0, f.mouth[1], f.mouth[2] - 0.05], scale: [0.04, 0.03, 0.03], fit: true });
  r.add(skirt([[0.06, 0.2, 0.2, -0.05], [0.4, 0.24, 0.22, -0.03], [0.78, 0.19, 0.165], [1.1, 0.145, 0.11]], 9, 0.3), B.cape, { c: inner, skin: shroud });
  r.add(skirt([[-0.02, 0.33, 0.32, -0.1], [0.36, 0.31, 0.29, -0.06], [0.76, 0.22, 0.19, -0.01], [1.12, 0.155, 0.12]], 13, 0.26, 0.42), B.cape, { c: cloth, skin: shroud });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2, d = 0.24 + (i % 3) * 0.03; r.add(drape(0.12, 0.05, 0.62 + (i % 4) * 0.09, 0.05, { folds: 1, cols: 4, rows: 7, wrap: 0, tatter: 0.35 }).map((g) => g.rotateY(a)), B.cape, { c: i % 2 ? cloth : inner, at: [Math.sin(a) * d * 0.8, 0.62, Math.cos(a) * d * 0.7 - 0.03], skin: shroud }); }
  // Cold fire licks up from the hem.
  for (let i = 0; i < 22; i++) { const a = i * 2.4, d = 0.26 + (i % 4) * 0.03, x = Math.sin(a) * d, z = Math.cos(a) * d - 0.08, h = 0.1 + ((i * 7) % 5) * 0.045; r.add(tube([[x * 0.92, -0.08, z], [x * 1.1, h * 0.35, z * 1.08], [x * 0.98, h * 0.7, z * 0.96], [x * 1.06, h, z]], [0.001, 0.0085, 0.006, 0.0006], { seg: 4, steps: 7 }), B.cape3, { c: light, glow: 0.5, layer: Skin.cloth, skin: shroud }); }
  // Hands of bone reach out of wide sleeves, and the hood hides as much of the skull as it can.
  bell(r, f, { c: cloth }, { wide: 0.1, drop: 0.2, from: 0.02, to: 0.82 }); sheet(r, B.armL, over(f, 'arm', 1.02, -0.1, 0, PI * 2, 0.012, 0.6), { c: cloth, layer: Skin.cloth }, { wrap: true, nu: 18, nv: 7, th: 0.004, lining: true });
  skirtOf(r, f, { c: cloth, layer: Skin.cloth }, 0.8, { folds: 8, depth: 0.02, flare: 0.04, tatter: 1, from: 1.2 }); sheet(r, B.torso, over(f, 'torso', f.t('torso', 1.1), f.t('torso', sh + 0.03), 0, PI * 2, 0.012, 0.9), { c: inner, layer: Skin.cloth }, { wrap: true, nu: 30, nv: 9, th: 0.004 });
  hood(r, f, { c: cloth }, { deep: 0.035, point: 0.08, off: 0.008 }); mantlet(r, f, { c: cloth }, sh - 0.16, { off: 0.018, folds: 10, tatter: 1 });
  if (skin & 1) {
    // Chained when it was buried, and the chains came with it.
    const iron: Look = { c: '#4a4458', trim: '#8a7ea8', metal: 0.88, layer: Skin.plate };
    if (skin === 1) spaulders(r, f, metal(iron.c, iron.trim, 0.88), smith({ lames: 3, bulk: 1.05 })); else { r.add(new THREE.TorusGeometry(0.1, 0.024, 7, 22).rotateX(PI / 2), B.torso, { c: '#5a504a', metal: 0.88, at: [0, 1.56, -0.005] }); r.pair(new THREE.TorusGeometry(0.05, 0.017, 7, 18).rotateX(PI / 2), B.foreL, { c: '#5a504a', metal: 0.88, at: [0.39, 0.93, 0.01] }); }
    if (skin === 1) for (let i = 0; i < 3; i++) r.pair(tube([[0.32 + i * 0.045, 1.62 - i * 0.03, -0.02], [0.37 + i * 0.07, 1.76 - i * 0.04, -0.05], [0.34 + i * 0.09, 1.9 - i * 0.07, -0.1]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: '#8a7ea8', metal: 0.88, layer: Skin.plate });
    const link = (bone: B, a: V3, b: V3, sag: number, n: number, skinned?: Weights) => { for (let i = 0; i <= n; i++) { const t = i / n; r.add(new THREE.TorusGeometry(0.02, 0.006, 5, 10), bone, { c: '#7d7690', metal: 0.88, at: [mid(a[0], b[0], t), mid(a[1], b[1], t) - Math.sin(t * PI) * sag, mid(a[2], b[2], t)], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.6], skin: skinned }); } };
    link(B.torso, [-0.24, 1.5, 0.12], [0.2, 1.12, 0.15], 0.05, 15); link(B.torso, [0.24, 1.5, 0.12], [-0.2, 1.12, 0.15], 0.05, 15); link(B.cape, [0.2, 1.08, 0.08], [0.33, 0.25, 0.06], 0, 20, shroud); link(B.cape, [-0.2, 1.08, 0.08], [-0.3, 0.4, 0.02], 0, 16, shroud);
  }
  if (!lord) return;
  // Veshkar was a king once: crown, breastplate, a mantle of skulls, and the scythe that let him out.
  const m: Look = { c: '#2b3d38', trim: gold.c, metal: 0.92, layer: Skin.plate };
  const M = metal(m.c, m.trim, 0.92), H = smith({ bulk: 1.12, lames: 4, guard: 0.05, band: 0.012, flutes: 5 }); harness(r, f, M, H, ['chest', 'neck', 'shoulders', 'arms', 'hips']);
  girdle(r, f, { trim: gold.c, off: 0.05, pouches: 0, wide: 0.06 }); { const p = f.at('torso', f.t('torso', sh - 0.12), 0, 0.05, 1); r.add(P.gem, B.torso, { c: light, glow: 1.6, at: [p.x, p.y, p.z], scale: [0.05, 0.085, 0.03], fit: true }); }
  for (const q of [-1, 1]) {
    const k = new Clay(0.014, { ...bone, k: 0.016 }), x = q * 0.36, y = 1.655;
    k.ball(q > 0 ? B.armL : B.armR, [x, y, 0.09], [0.06, 0.062, 0.066]).ball(q > 0 ? B.armL : B.armR, [x, y - 0.05, 0.128], [0.036, 0.034, 0.03]);
    for (const e of [-1, 1]) k.ball(q > 0 ? B.armL : B.armR, [x + e * 0.024, y - 0.008, 0.148], [0.016, 0.017, 0.024], { mode: 'cut', k: 0.008 });
    r.clay(k);
    for (const e of [-1, 1]) r.add(P.ball, q > 0 ? B.armL : B.armR, { c: light, glow: 1.6, at: [x + e * 0.024, y - 0.008, 0.138], scale: 0.016 });
    for (let i = 0; i < 4; i++) r.add(tube([[q * (0.3 + i * 0.06), 1.68 - i * 0.035, -0.03 - i * 0.02], [q * (0.35 + i * 0.085), 1.84 - i * 0.045, -0.07 - i * 0.03], [q * (0.33 + i * 0.11), 2.02 - i * 0.08, -0.12 - i * 0.04]], [0.034, 0.024, 0.002], { seg: 6 }), q > 0 ? B.armL : B.armR, i % 2 ? gold : bone);
  }
  crown(r, f, gold, { n: 11, low: 0.05, tall: (e: number, i: number) => 0.09 + e * e * 0.16 - (i % 2) * 0.03, wide: 0.034, gem: light });
  cape(r, '#14201d', { w0: 0.66, w1: 1.36, len: 1.5, y: 1.58, z: -0.24, tatter: 0.4, trim: undefined });
  r.add(tube([along(-0.95), along(-0.2, 0.02), along(0.5, -0.015), along(1.25)], [0.02, 0.025, 0.024, 0.028], { seg: 8, steps: 14 }), B.main, { c: '#3a2c24', layer: Skin.leather });
  for (const z of [-0.9, -0.3, 0.35, 1.1]) r.add(P.ring, B.main, { ...gold, at: along(z), scale: [0.075, 0.075, 0.12] });
  const e = new THREE.Shape(); e.moveTo(0, -0.07); e.quadraticCurveTo(0.62, -0.02, 0.98, 0.62); e.quadraticCurveTo(0.5, 0.2, -0.06, 0.1); e.lineTo(-0.2, 0.16); e.lineTo(-0.15, 0); e.lineTo(-0.24, -0.1); e.closePath();
  r.add(honed(e, 0.022, 0.035), B.main, { c: '#7f9a90', metal: 0.95, layer: Skin.plate, at: along(1.18), rot: [0, PI / 2, PI / 2] });
  r.add(P.ball, B.main, { ...bone, at: along(1.2), scale: [0.12, 0.14, 0.13] }).add(P.gem, B.main, { c: light, glow: 1.5, at: along(1.32), scale: [0.07, 0.07, 0.13] });
}

// ---------------------------------------------------------------- the drowned city

/** Tidespawn and the reavers that lead them. */
export function finned(r: RigBuilder, skin: number) {
  const hide = ['#3d7a74', '#5a2c48'][skin], pale = ['#b8c8a4', '#c89a86'][skin], fin: PartOpts = { c: ['#2a9a9a', '#b8404a'][skin], glow: 0.08, layer: Skin.scale }, spine: PartOpts = { c: ['#1f4c4c', '#2c1424'][skin], layer: Skin.bone }, eye = ['#ffe06a', '#ff8a3a'][skin];
  const f = beastly(r, skin ? 'brute' : 'fiend', { c: hide, layer: Skin.scale, puff: 0.002 }, { c: pale, layer: Skin.scale, puff: 0.002 });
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
  skirtOf(r, f, { c: skin ? '#3a2438' : '#4c5c38', layer: Skin.leather }, 0.62, { folds: 8, depth: 0.026, flare: 0.09, tatter: 1, open: 14, off: 0.008, from: f.bones[B.legL][2] + 0.04 }); girdle(r, f, { trim: '#c9b48a', off: 0.02, y: f.bones[B.legL][2] + 0.06, pouches: 1 });
  if (skin) {
    // Reavers wear what ships and whales left behind.
    const m: Look = { c: '#8a8068', trim: '#d8cca4', metal: 0, layer: Skin.bone };
    spaulders(r, f, { c: m.c, trim: m.trim, layer: Skin.bone }, smith({ bulk: 1.1, lames: 3 }));
    for (let i = 0; i < 4; i++) r.pair(tube([[0.3 + i * 0.05, 1.62 - i * 0.03, 0.02 - i * 0.03], [0.36 + i * 0.075, 1.75 - i * 0.04, 0 - i * 0.05], [0.33 + i * 0.1, 1.9 - i * 0.07, -0.06 - i * 0.06]], [0.034, 0.024, 0.002], { seg: 6 }), B.armL, { c: '#e2d8b8', layer: Skin.bone });
    // An anchor, sharpened.
    r.add(tube([along(-0.45), along(0.95)], [0.024, 0.028], { seg: 8, steps: 3 }), B.main, { c: '#5a4a3c', layer: Skin.leather });
    const e = new THREE.Shape(); e.moveTo(-0.045, 0); e.lineTo(0.045, 0); e.lineTo(0.05, 0.24); e.quadraticCurveTo(0.2, 0.22, 0.3, 0.0); e.lineTo(0.36, 0.13); e.lineTo(0.47, 0.06); e.quadraticCurveTo(0.34, 0.4, 0, 0.46); e.quadraticCurveTo(-0.34, 0.4, -0.47, 0.06); e.lineTo(-0.36, 0.13); e.lineTo(-0.3, 0); e.quadraticCurveTo(-0.2, 0.22, -0.05, 0.24); e.closePath();
    r.add(honed(e, 0.035, 0.03), B.main, { c: '#6a7a78', metal: 0.85, layer: Skin.plate, at: along(0.86), rot: [PI / 2, 0, PI / 2] });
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
  const man = skin === 1, hide = ['#2f8a88', '#3d5a2c'][skin], pale = ['#c6d8b8', '#b8a86a'][skin], fin: PartOpts = { c: ['#8a2e50', '#a8661f'][skin], glow: 0.08, layer: Skin.scale }, spine: PartOpts = { c: ['#e8c8b0', '#4a3a1c'][skin], layer: Skin.bone }, light = ['#6fe0ff', '#ffc44a'][skin];
  const f = figure(man ? 'brute' : 'ranger'); r.on(f); const waist = f.bones[B.legL][2] + (man ? 0.06 : 0.08), fl = fleshOf(man ? Page.pale : Page.maid, man ? '#7f9a5c' : '#b4e0d0'), scaled: Hide = { c: hide, layer: Skin.scale, puff: 0.003 };
  r.body({ page: man ? Page.pale : Page.maid, tone: man ? '#7f9a5c' : '#b4e0d0', headless: man, bare: true, hair: man ? undefined : 'long01', dye: '#2a7a62', eyes: { c: light, glow: 1.2 }, trunk: (_x, y, _z, b) => (y < waist - 0.12 || b >= B.legL && b <= B.shinR ? null : b === B.hips || (b === B.torso && y < f.bones[B.armL][2] + (man ? -0.2 : 0.01)) ? scaled : fl), hands: fl, feet: null });
  r.limbs(Object.fromEntries(COILED.slice(1).map((n, i) => [n, [COILED[i], ...COIL[i + 1]]])) as Partial<Record<B, Bones[number]>>); r.limbs({ [B.shinR]: [0, 0, 1, 0], [B.hips]: [-1, 0, 1, 0] }); r.bound = [1.1, 3];
  const c = new Clay(0.02, { c: hide, layer: Skin.scale, k: 0.05 }), k = man ? 1.18 : 0.94;
  COIL.forEach((p, i) => { if (!i) return; const w = [0.15, 0.155, 0.15, 0.135, 0.112, 0.085, 0.055, 0.02], a: V3 = i === 1 ? [0, waist, 0] : COIL[i - 1]; c.limb(COILED[i - 1], a, p, w[i - 1] * k, w[i] * k, { k: 0.07 }).limb(COILED[i - 1], add3(a, i < 3 ? [0, 0, 0.09 * k] : [0, -0.05, 0]), add3(p, i < 3 ? [0, 0, 0.09 * k] : [0, -0.05, 0]), w[i - 1] * 0.6 * k, w[i] * 0.6 * k, { c: pale, k: 0.03 }); });
  r.clay(c);
  // A sail along the tail, and a fluke at its end.
  for (let i = 3; i < COIL.length - 1; i++) { const a = COIL[i], b = COIL[i + 1], h = 0.26 - i * 0.022; web(r, COILED[i], [0, 0.33, 0.66, 1].map((t): [V3, V3] => { const p: V3 = [mid(a[0], b[0], t), mid(a[1], b[1], t) + 0.09 - i * 0.008, mid(a[2], b[2], t)]; return [p, add3(p, [0, h, -h * 0.55])]; }), spine, fin, 0.011); }
  const tip = COIL[7];
  web(r, B.legR, [-1, -0.5, 0, 0.5, 1].map((s): [V3, V3] => [tip, [tip[0] + s * 0.24, 0.06 + Math.abs(s) * 0.03, tip[2] - 0.34 + Math.abs(s) * 0.12]]), spine, fin, 0.014);
  const m: Look = man ? { c: '#7a5a22', trim: '#e8c468', metal: 0.92, layer: Skin.plate } : { c: '#2a6a7a', trim: '#f0dcb0', metal: 0.88, layer: Skin.plate };
  const M = metal(m.c, m.trim, 0.9), H = smith({ bulk: man ? 1.1 : 0.88, lames: man ? 4 : 2, guard: man ? 0.05 : 0, band: 0.011, plackart: man }); harness(r, f, M, H, man ? ['chest', 'neck', 'shoulders', 'arms', 'hips'] : ['chest', 'hips']); girdle(r, f, { trim: m.trim!, off: 0.03, y: waist + 0.02, pouches: 0 });
  { const p = f.at('torso', f.t('torso', f.bones[B.armL][2] - 0.1), 0, 0.04, 1); r.add(P.gem, B.torso, { c: light, glow: 1.4, at: [p.x, p.y, p.z], scale: [0.045, 0.07, 0.026], fit: true }); }
  web(r, B.torso, [1.56, 1.45, 1.32, 1.18].map((y, i): [V3, V3] => [[0, y, -0.1 * k], [0, y + 0.1, -0.33 + i * 0.03]]), spine, fin, 0.013);
  web(r, B.foreL, [[[0.415, 1.12, -0.03], [0.49, 1.22, -0.13]], [[0.42, 1.05, -0.03], [0.53, 1.09, -0.17]], [[0.418, 0.98, -0.02], [0.5, 0.95, -0.14]]], spine, fin, 0.01, true);
  if (man) {
    helm(r, f, 7, M, H); r.pair(P.ball, B.head, { c: light, glow: 1.6, at: [f.eye[0], f.eye[1], f.eye[2]], scale: 0.02, fit: true });
    r.add(tube([along(-0.85), along(0.95)], [0.02, 0.022], { seg: 8, steps: 3 }), B.main, { c: '#3a4a34', layer: Skin.leather });
    for (const z of [-0.8, -0.2, 0.4, 0.9]) r.add(P.ring, B.main, { c: m.trim!, metal: 0.92, at: along(z), scale: [0.066, 0.066, 0.12] });
    // A halberd shaped like a wave.
    const e = new THREE.Shape(); e.moveTo(0, -0.05); e.quadraticCurveTo(0.2, -0.16, 0.34, 0.02); e.quadraticCurveTo(0.42, 0.22, 0.28, 0.42); e.quadraticCurveTo(0.3, 0.2, 0.14, 0.2); e.quadraticCurveTo(0.06, 0.24, 0.03, 0.62); e.lineTo(-0.03, 0.62); e.quadraticCurveTo(-0.05, 0.2, -0.2, 0.22); e.quadraticCurveTo(-0.12, 0.08, -0.03, 0.02); e.closePath();
    r.add(honed(e, 0.022, 0.028), B.main, { c: '#c8b88a', metal: 0.94, layer: Skin.plate, at: along(0.86), rot: [PI / 2, 0, PI / 2] });
    return;
  }
  // The siren: a calm pale face, a crown of coral, and a pearl that listens.
  web(r, B.head, [[[0.078, 1.83, 0.0], [0.17, 1.93, -0.08]], [[0.082, 1.79, -0.01], [0.21, 1.81, -0.12]], [[0.078, 1.75, -0.01], [0.18, 1.7, -0.09]]], spine, fin, 0.009, true);
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6, l = 0.19 - Math.abs(i - 4) * 0.022, x = Math.sin(a), z = Math.cos(a), base: V3 = [x * 0.086, 1.86, z * 0.095 - 0.012], top = add3(base, [x * 0.35, 0.94, z * 0.12], l); r.add(tube([base, add3(base, [x * 0.3, 1, 0], l * 0.5), top], [0.014, 0.011, 0.007], { seg: 5, steps: 5 }), B.head, { c: '#e0705a', layer: Skin.bone }).add(P.ball, B.head, { c: '#f0a088', layer: Skin.bone, at: top, scale: 0.021 }); const b = add3(base, [x * 0.3, 1, 0], l * 0.55); r.add(tube([b, add3(b, [x * 0.5 + (i % 2 ? 0.5 : -0.5), 0.7, 0], l * 0.4)], [0.009, 0.004], { seg: 4, steps: 1 }), B.head, { c: '#e0705a', layer: Skin.bone }); }
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * PI; r.add(P.ball, B.torso, { c: '#f4efe4', glow: 0.06, layer: Skin.bone, at: [Math.sin(a) * 0.095, 1.53 - Math.cos(a) * 0.03, Math.cos(a) * 0.1], scale: 0.026 }); }
  r.add(tube([along(-0.8), along(-0.2, 0.015), along(0.4, -0.015), along(0.9)], [0.014, 0.019, 0.019, 0.022], { seg: 7, steps: 12 }), B.main, { c: '#e0a890', layer: Skin.bone });
  for (const s of [-1, 1]) for (const [d, l] of [[0.1, 0.4], [0.17, 0.26]]) r.add(tube([along(0.82), along(0.95, 0, s * d), along(0.95 + l * 0.6, 0, s * d * 1.15), along(0.95 + l, 0, s * d * 0.35)], [0.017, 0.016, 0.012, 0.003], { seg: 6, steps: 9 }), B.main, { c: d > 0.12 ? '#e0705a' : '#f0c0a8', layer: Skin.bone });
  r.add(P.ball, B.main, { c: light, glow: 0.9, layer: Skin.bone, at: along(1.12), scale: 0.15 });
}

/** Oruun: three throats on one drowned mountain. */
export function hydra(r: RigBuilder) {
  const hide = '#2b4244', shade = '#101c1e', pale = '#8d9a7a', horn = { c: '#c8b88e', layer: Skin.bone }, fin: PartOpts = { c: '#2f6e68', layer: Skin.leather }, spine: PartOpts = { c: '#122a30', layer: Skin.bone };
  r.bones = own({
    [B.hips]: [-1, 0, 0.8, 0], [B.torso]: [0, 0, 1.12, 0.3], [B.head]: [B.torso, 0, 1.62, 0.36], [B.cape]: [B.head, 0, 2.02, 0.42], [B.skirt]: [B.cape, 0, 1.98, 0.5],
    [B.armL]: [0, 0.3, 1.05, 0.22], [B.foreL]: [B.armL, 0.58, 1.44, 0.34], [B.off]: [B.foreL, 0.72, 1.72, 0.48], [B.armR]: [0, -0.3, 1.05, 0.22], [B.foreR]: [B.armR, -0.58, 1.44, 0.34], [B.main]: [B.foreR, -0.72, 1.72, 0.48],
    [B.legL]: [0, 0.38, 0.6, 0.3], [B.legR]: [0, -0.38, 0.6, 0.3], [B.shinL]: [0, 0.4, 0.58, -0.36], [B.shinR]: [0, -0.4, 0.58, -0.36],
    [B.cape2]: [0, 0, 0.62, -0.62], [B.cape3]: [B.cape2, 0, 0.36, -1.1],
  });
  r.bound = [1.2, 2.6];
  const c = new Clay(0.0265, { c: hide, layer: Skin.scale, k: 0.07 }), belly: ClayOpts = { c: pale, layer: Skin.leather, k: 0.008 };
  c.ball(B.hips, [0, 0.83, -0.05], [0.45, 0.4, 0.6]).ball(B.hips, [0, 1.03, 0.18], [0.36, 0.28, 0.32]).ball(B.hips, [0, 1.16, -0.12], [0.14, 0.1, 0.4]);
  for (let i = 0; i < 8; i++) { const z = 0.36 - i * 0.12, d = Math.sqrt(Math.max(0.1, 1 - ((z + 0.05) / 0.66) ** 2)); c.ball(B.hips, [0, 0.8 - d * 0.2, z], [d * 0.36, d * 0.19, 0.08], { ...belly, rot: [0.25, 0, 0] }); }
  c.limb(B.cape2, [0, 0.68, -0.5], [0, 0.4, -1.08], 0.27, 0.15).limb(B.cape3, [0, 0.4, -1.08], [0.05, 0.14, -1.62], 0.15, 0.04);
  // Legs like a crocodile's grown to the size of a bull's: bent out at the elbow, on broad webbed feet.
  c.pair(B.legL, B.legR, (n, q) => { c.ball(n, [q * 0.36, 0.78, 0.26], [0.17, 0.25, 0.22]).limb(n, [q * 0.4, 0.66, 0.26], [q * 0.56, 0.42, 0.2], 0.16, 0.115).limb(n, [q * 0.56, 0.42, 0.2], [q * 0.54, 0.12, 0.36], 0.115, 0.085).ball(n, [q * 0.55, 0.065, 0.44], [0.12, 0.06, 0.13], { k: 0.05 }); for (let i = 0; i < 4; i++) c.limb(n, [q * (0.5 + i * 0.035), 0.07, 0.48], [q * (0.43 + i * 0.08), 0.035, 0.62 - Math.abs(i - 1.5) * 0.02], 0.045, 0.032, { k: 0.025 }); });
  c.pair(B.shinL, B.shinR, (n, q) => { c.ball(n, [q * 0.36, 0.74, -0.36], [0.18, 0.28, 0.26]).limb(n, [q * 0.42, 0.64, -0.32], [q * 0.57, 0.42, -0.26], 0.17, 0.12).limb(n, [q * 0.57, 0.42, -0.26], [q * 0.55, 0.13, -0.42], 0.115, 0.08).ball(n, [q * 0.56, 0.065, -0.34], [0.12, 0.06, 0.13], { k: 0.05 }); for (let i = 0; i < 4; i++) c.limb(n, [q * (0.51 + i * 0.035), 0.07, -0.3], [q * (0.45 + i * 0.08), 0.035, -0.16 - Math.abs(i - 1.5) * 0.02], 0.045, 0.032, { k: 0.025 }); });
  // Three necks, the middle one highest, ribbed down the front.
  const ribbed = (bones: B[], from: V3, to: V3, ra: number, rb: number, n: number) => { const e: V3 = [Math.sign(to[0]) * 0.0, -0.35, 0.94]; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, w = mid(ra, rb, t), p: V3 = [mid(from[0], to[0], t), mid(from[1], to[1], t), mid(from[2], to[2], t)]; c.ball(bones[Math.min(bones.length - 1, Math.floor(t * bones.length))], add3(p, e, w * 0.5), [w * 0.72, w * 0.36, w * 0.62], { ...belly, rot: [-0.2, 0, 0] }); } };
  c.limb(B.torso, [0, 1.05, 0.24], [0, 1.34, 0.36], 0.2, 0.16).limb(B.torso, [0, 1.34, 0.36], [0, 1.64, 0.33], 0.16, 0.14).limb(B.head, [0, 1.64, 0.33], [0, 2.02, 0.38], 0.14, 0.12); ribbed([B.torso, B.torso, B.head, B.head], [0, 1.1, 0.34], [0, 1.98, 0.38], 0.19, 0.12, 13);
  c.pair(B.armL, B.armR, (n, q) => { c.limb(n, [q * 0.2, 1.0, 0.2], [q * 0.44, 1.22, 0.36], 0.18, 0.13).limb(n, [q * 0.44, 1.22, 0.36], [q * 0.6, 1.46, 0.34], 0.13, 0.115); ribbed([n], [q * 0.26, 1.03, 0.28], [q * 0.6, 1.46, 0.34], 0.165, 0.115, 8); }); c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.6, 1.46, 0.34], [q * 0.72, 1.73, 0.46], 0.115, 0.1); ribbed([n], [q * 0.61, 1.48, 0.35], [q * 0.72, 1.7, 0.45], 0.11, 0.1, 5); });
  c.limb(B.hips, [0, 1.34, 0.12], [0, 1.2, -0.6], 0.22, 0.16, { mode: 'paint', c: shade, k: 0.22 }).limb(B.cape2, [0, 0.94, -0.6], [0, 0.4, -1.6], 0.16, 0.1, { mode: 'paint', c: shade, k: 0.14 }).limb(B.torso, [0, 1.3, 0.14], [0, 2.1, 0.22], 0.12, 0.09, { mode: 'paint', c: shade, k: 0.1 }); for (const [a, b] of [[B.legL, B.legR], [B.shinL, B.shinR]] as const) c.pair(a, b, (n, q) => c.ball(n, [q * 0.55, 0.04, a === B.legL ? 0.44 : -0.32], [0.24, 0.16, 0.24], { mode: 'paint', c: shade, k: 0.14 }));
  r.clay(c);
  const skull = (up: B, low: B, at: V3, turn: number, s: number, side: 0 | 1) => {
    // Built facing forward at the origin, then turned a little and set on its neck.
    const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(s, s, s)), put = (p: V3): V3 => { const v = new THREE.Vector3(...p).applyMatrix4(m); return [v.x + at[0], v.y + at[1], v.z + at[2]]; };
    const h = new Clay(0.0165, { c: hide, layer: Skin.scale, k: 0.028 }), l = (bone: B, a: V3, b: V3, ra: number, rb: number, o: ClayOpts = {}) => { h.limb(bone, put(a), put(b), ra * s, rb * s, o); if (side) h.limb(bone === up ? B.main : bone, put(a).map((v, i) => (i ? v : -v)) as V3, put(b).map((v, i) => (i ? v : -v)) as V3, ra * s, rb * s, o); };
    l(up, [0, 0.03, -0.04], [0, 0.04, 0.12], 0.15, 0.13); l(up, [0, 0.03, 0.12], [0, -0.01, 0.46], 0.115, 0.06); l(up, [-0.07, 0.1, 0.12], [-0.045, 0.05, 0.36], 0.04, 0.025); l(up, [0.07, 0.1, 0.12], [0.045, 0.05, 0.36], 0.04, 0.025);
    if (side) l(up, [0, -0.09, 0.06], [0, -0.17, 0.4], 0.075, 0.04, { c: pale }); else l(low, [0, -0.09, 0.06], [0, -0.17, 0.42], 0.08, 0.045, { c: pale });
    for (const e of [-1, 1]) { l(up, [e * 0.035, 0.125, 0.22], [e * 0.105, 0.14, 0.08], 0.022, 0.034, { k: 0.014 }); l(up, [e * 0.09, -0.02, 0.0], [e * 0.1, -0.05, 0.12], 0.06, 0.045); l(up, [e * 0.095, -0.03, 0.14], [e * 0.05, -0.035, 0.46], 0.022, 0.02, { k: 0.014 }); l(up, [e * 0.035, 0.035, 0.46], [e * 0.035, 0.03, 0.48], 0.022, 0.02, { k: 0.016 }); l(up, [e * 0.042, 0.04, 0.485], [e * 0.045, 0.04, 0.51], 0.009, 0.009, { mode: 'cut', c: shade, k: 0.006 }); }
    l(up, [0, 0.19, -0.1], [0, 0.08, 0.44], 0.07, 0.035, { mode: 'paint', c: shade, k: 0.07 });
    r.clay(h);
    const p = (g: THREE.BufferGeometry, bone: B, o: PartOpts) => { const q = g.clone().applyMatrix4(m).translate(...at); if (side) r.pair(q, bone, o); else r.add(q, bone, o); };
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const z = 0.16 + i * 0.055, w = 0.082 - i * 0.008, len = i === 4 ? 0.1 : 0.055 + (i % 2) * 0.02; p(tube([[e * w, -0.02, z], [e * w * 1.05, -0.02 - len, z + 0.012]], [0.013, 0.001], { seg: 5, steps: 1 }), up, horn); p(tube([[e * w * 0.85, -0.1 - i * 0.012, z], [e * w * 0.9, -0.1 - i * 0.012 + len * 0.8, z + 0.012]], [0.011, 0.001], { seg: 5, steps: 1 }), side ? up : low, horn); }
    for (const e of [-1, 1]) {
      p(new THREE.SphereGeometry(0.023, 12, 9).translate(e * 0.09, 0.078, 0.19), up, { c: '#c8b040', glow: 0.35, layer: Skin.bone }); p(new THREE.SphereGeometry(0.01, 8, 6).scale(0.7, 1.9, 0.8).translate(e * 0.107, 0.08, 0.197), up, { c: '#050403', layer: Skin.bone });
      p(tube([[e * 0.07, 0.13, 0.0], [e * 0.12, 0.25, -0.1], [e * 0.11, 0.34, -0.26]], [0.036, 0.026, 0.002], { seg: 7, steps: 9 }), up, horn);
    }
    p(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.5, 2.4).translate(0, -0.075, 0.2), up, { c: '#6a2a30', layer: Skin.flesh });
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
  for (let i = 0; i < 4; i++) for (const [bone, z] of [[B.legL, 0.62], [B.shinL, -0.16]] as const) { const x = (bone === B.legL ? 0.43 : 0.45) + i * 0.08, zz = z - Math.abs(i - 1.5) * 0.02; r.pair(tube([[x, 0.05, zz], [x + (i - 1.5) * 0.01, 0.055, zz + 0.07], [x + (i - 1.5) * 0.016, 0.008, zz + 0.13]], [0.026, 0.02, 0.0015], { seg: 7, steps: 6 }), bone, horn); }
  // What has grown on it while it slept.
  for (let i = 0; i < 20; i++) { const a = i * 2.4, h = 0.25 + (i / 20) * 0.6, w = Math.sqrt(1 - h * h), n: V3 = [Math.cos(a) * w, h, Math.sin(a) * w]; if (n[2] > 0.4) continue; r.add(i % 3 ? lathe([[0.5, 0], [0.42, 0.35], [0.2, 0.8], [0.13, 0.7], [0, 0.35]], 8) : boulder(i, 1, 1), B.hips, { c: i % 3 ? '#b9b29a' : '#6a7a5a', layer: Skin.bone, at: [n[0] * 0.5, 0.82 + n[1] * 0.4, -0.05 + n[2] * 0.6], rot: [n[2] * 1.2, 0, -n[0] * 1.2], scale: i % 3 ? 0.07 + (i % 4) * 0.018 : 0.07 }); }
}

// ---------------------------------------------------------------- the desert

/** A big dog, built as one is: deep chest, tucked belly, shoulder blades that show, hocks that bend backwards. */
export function hound(r: RigBuilder, skin: number) {
  const wolf = skin === 1, hide = wolf ? '#5c5444' : '#2e2723', under = wolf ? '#a0967a' : '#4a3d34', wrap = { c: '#a8977a', layer: Skin.cloth }, gold = { c: '#d9a642', metal: 0.92, layer: Skin.plate }, eye = wolf ? '#c8962a' : '#ff9a1a', bone = { c: '#d8ccaa', layer: Skin.bone };
  // A wolf carries its head level with its back, a grave hound holds it high.
  const hy = wolf ? -0.13 : 0, hz = wolf ? 0.05 : 0, big = wolf ? 1.14 : 1;
  r.bones = own({
    [B.hips]: [-1, 0, 0.8, -0.34], [B.torso]: [0, 0, 0.84, 0.02], [B.head]: [B.torso, 0, 1.06 + hy, 0.42 + hz], [B.main]: [B.head, 0, 1.075 + hy, 0.52 + hz], [B.skirt]: [B.torso, 0, 0.9, 0.28],
    [B.armL]: [B.torso, 0.12, 0.8, 0.22], [B.foreL]: [B.armL, 0.135, 0.5, 0.15], [B.armR]: [B.torso, -0.12, 0.8, 0.22], [B.foreR]: [B.armR, -0.135, 0.5, 0.15],
    [B.legL]: [0, 0.11, 0.78, -0.4], [B.shinL]: [B.legL, 0.13, 0.46, -0.31], [B.legR]: [0, -0.11, 0.78, -0.4], [B.shinR]: [B.legR, -0.13, 0.46, -0.31],
    [B.cape]: [0, 0, 0.86, -0.56], [B.cape2]: [B.cape, 0, 0.7, -0.76], [B.cape3]: [B.cape2, 0, 0.56, -0.96],
  });
  r.bound = [0.8, 1.7];
  const start = r.mark(), c = new Clay(0.0185, { c: hide, layer: Skin.leather, k: 0.045 });
  c.ball(B.torso, [0, 0.79, 0.14], [0.142 * big, 0.205 * big, 0.25]).ball(B.torso, [0, 0.94, 0.12], [0.075, 0.075, 0.17]).ball(B.torso, [0, 0.68, 0.3], [0.09, 0.11, 0.09]).limb(B.torso, [0, 0.83, 0.02], [0, 0.865, -0.28], 0.128 * big, 0.092).ball(B.hips, [0, 0.86, -0.38], [0.118, 0.11, 0.175]).limb(B.skirt, [0, 0.88, 0.24], [0, 1.09 + hy, 0.42 + hz], wolf ? 0.155 : 0.125, wolf ? 0.108 : 0.078);
  c.pair(B.armL, B.armR, (n, q) => c.limb(n, [q * 0.075, 0.95, 0.12], [q * 0.13, 0.7, 0.29], 0.055, 0.075).limb(n, [q * 0.13, 0.7, 0.28], [q * 0.138, 0.5, 0.155], 0.068, 0.047)); c.pair(B.foreL, B.foreR, (n, q) => c.ball(n, [q * 0.138, 0.52, 0.12], 0.03).limb(n, [q * 0.138, 0.49, 0.16], [q * 0.138, 0.18, 0.2], 0.045 * big, 0.027 * big).ball(n, [q * 0.138, 0.165, 0.203], 0.034 * big).limb(n, [q * 0.138, 0.15, 0.2], [q * 0.138, 0.055, 0.225], 0.028 * big, 0.027 * big));
  c.pair(B.legL, B.legR, (n, q) => c.ball(n, [q * 0.1, 0.76, -0.4], [0.075, 0.17, 0.145], { rot: [0.35, 0, 0] }).limb(n, [q * 0.118, 0.68, -0.38], [q * 0.132, 0.47, -0.3], 0.092, 0.055)); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.132, 0.46, -0.31], [q * 0.136, 0.27, -0.51], 0.053, 0.028 * big).ball(n, [q * 0.136, 0.275, -0.535], 0.027).limb(n, [q * 0.136, 0.26, -0.515], [q * 0.136, 0.06, -0.455], 0.03 * big, 0.026 * big));
  // Paws: four toes and a pad.
  for (const [l, rr, z] of [[B.foreL, B.foreR, 0.245], [B.shinL, B.shinR, -0.435]] as const) c.pair(l, rr, (n, q) => { c.ball(n, [q * 0.138, 0.035, z], [0.04 * big, 0.033, 0.052], { k: 0.025 }); for (let i = 0; i < 4; i++) c.ball(n, [q * 0.138 + (i - 1.5) * 0.023 * big, 0.024, z + 0.05 - Math.abs(i - 1.5) * 0.013], [0.015, 0.02, 0.027], { k: 0.007 }); });
  c.limb(B.cape, [0, 0.88, -0.52], [0, 0.71, -0.75], 0.045, wolf ? 0.05 : 0.026).limb(B.cape2, [0, 0.71, -0.75], [0, 0.56, -0.95], wolf ? 0.05 : 0.026, wolf ? 0.055 : 0.022).limb(B.cape3, [0, 0.56, -0.95], [0, wolf ? 0.47 : 0.52, -1.16], wolf ? 0.055 : 0.022, 0.008);
  // Pale beneath and down the legs, dark along the back.
  c.ball(B.torso, [0, 0.6, 0.16], [0.13, 0.13, 0.36], { mode: 'paint', c: under, k: 0.09 }).ball(B.hips, [0, 0.76, -0.28], [0.08, 0.06, 0.2], { mode: 'paint', c: under, k: 0.07 }).limb(B.skirt, [0, 0.78, 0.38], [0, 0.98 + hy, 0.5 + hz], 0.09, 0.06, { mode: 'paint', c: under, k: 0.06 }).limb(B.torso, [0, 1.02, 0.26], [0, 0.96, -0.5], 0.07, 0.07, { mode: 'paint', c: wolf ? '#3a4426' : '#161110', k: 0.1 });
  c.pair(B.foreL, B.foreR, (n, q) => c.limb(n, [q * 0.12, 0.44, 0.15], [q * 0.13, 0.02, 0.24], 0.06, 0.06, { mode: 'paint', c: wolf ? '#7d765c' : hide, k: 0.05 })); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.13, 0.3, -0.5], [q * 0.13, 0.02, -0.42], 0.055, 0.06, { mode: 'paint', c: wolf ? '#7d765c' : hide, k: 0.05 }));
  r.clay(c);
  // The head: a flat skull, a stop between the eyes, a muzzle with lips, and a wet nose.
  const Y = 1.12 + hy, Z = 0.46 + hz, w = wolf ? 1.12 : 0.92, L = wolf ? 0.27 : 0.33, h = new Clay(0.0112, { c: hide, layer: Skin.leather, k: 0.026 }), nose = Z + 0.09 + L * 0.72;
  h.ball(B.head, [0, Y + 0.012, Z], [0.078 * w, 0.07, 0.095]).limb(B.head, [0, Y + 0.02, Z + 0.05], [0, Y + 0.002, Z + 0.1], 0.052 * w, 0.045 * w).limb(B.head, [0, Y - 0.018, Z + 0.1], [0, Y - 0.034, nose - 0.02], 0.043 * w, 0.028 * w).limb(B.main, [0, Y - 0.062, Z + 0.03], [0, Y - 0.074, nose - 0.055], 0.034 * w, 0.018, { c: under, k: 0.014 });
  h.pair(B.head, B.head, (n, q) => { h.ball(n, [q * 0.055 * w, Y - 0.03, Z + 0.03], [0.034, 0.045, 0.06]).limb(n, [q * 0.026 * w, Y + 0.052, Z + 0.085], [q * 0.06 * w, Y + 0.045, Z + 0.06], 0.013, 0.015, { k: 0.018 }).limb(n, [q * 0.026 * w, Y - 0.05, Z + 0.12], [q * 0.016 * w, Y - 0.052, nose - 0.022], 0.018, 0.016, { k: 0.018 }).ball(n, [q * 0.047 * w, Y + 0.022, Z + 0.093], [0.014, 0.011, 0.016], { mode: 'cut', k: 0.008 });
    h.ball(n, [q * (wolf ? 0.055 : 0.05), Y + (wolf ? 0.098 : 0.13), Z - 0.025], [0.029, wolf ? 0.066 : 0.105, 0.014], { rot: [-0.18, q * 0.25, -q * (wolf ? 0.2 : 0.14)], k: 0.02 }).ball(n, [q * (wolf ? 0.056 : 0.051), Y + (wolf ? 0.092 : 0.125), Z - 0.006], [0.017, wolf ? 0.045 : 0.078, 0.012], { rot: [-0.18, q * 0.25, -q * (wolf ? 0.2 : 0.14)], mode: 'cut', c: '#5a4038', k: 0.012 }).ball(n, [q * 0.009, Y - 0.026, nose + 0.008], [0.0045, 0.0055, 0.008], { mode: 'cut', k: 0.004 }); });
  h.ball(B.head, [0, Y - 0.027, nose - 0.008], [0.021 * w, 0.017, 0.019], { c: '#0e0b0a', layer: Skin.bone, k: 0.008 }).limb(B.head, [0, Y - 0.05, Z + 0.16], [0, Y - 0.05, nose], 0.042, 0.03, { mode: 'paint', c: wolf ? '#a59c80' : '#1a1412', k: 0.02 }).limb(B.head, [0, Y + 0.05, Z + 0.04], [0, Y + 0.006, nose - 0.06], 0.026, 0.014, { mode: 'paint', c: wolf ? '#3a3a2a' : '#120d0c', k: 0.025 }).ball(B.head, [0, Y - 0.027, nose], [0.021 * w, 0.017, 0.019], { mode: 'paint', c: '#0e0b0a', layer: Skin.bone, k: 0.006 });
  h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.048 * w, Y + 0.021, Z + 0.095], [0.019, 0.014, 0.02], { mode: 'paint', c: '#0b0807', k: 0.007 }));
  if (wolf) h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.08, Y - 0.045, Z + 0.05], [0.035, 0.05, 0.06], { mode: 'paint', c: '#a59c80', k: 0.03 }));
  r.clay(h);
  r.add(P.ball, B.head, { c: '#5a1c1a', layer: Skin.flesh, at: [0, Y - 0.052, Z + 0.1], scale: [0.05 * w, 0.02, 0.15] });
  // The coat, laid from nose to tail and down.
  const zone = (x: number, y: number, z: number, ny: number) => {
    if (z > Z + 0.07 && y > Y - 0.12) return 0; if (z > Z - 0.09 && y > Y - 0.09) return y > Y + 0.075 ? 0.16 : z > Z + 0.02 ? 0.2 : 0.42;
    if (y < 0.075) return 0; if (y < 0.42 && z > -0.62) return 0.3; if (z < -0.6) return wolf ? 1.7 : 0.45; if (y < 0.62 && Math.abs(x) > 0.08) return 0.5;
    const ruff = Math.max(0, 1 - Math.hypot((z - 0.3) / 0.24, (y - 0.98) / 0.34)); return (wolf ? 0.85 : 0.5) + ruff * (wolf ? 1.5 : 0.35) + (ny < -0.4 && wolf ? 0.3 : 0);
  };
  r.coat(start, { n: wolf ? 1050 : 1000, len: wolf ? 0.092 : 0.062, wide: wolf ? 0.075 : 0.06, lift: wolf ? 0.32 : 0.14, tint: wolf ? [0.7, 1.55] : [0.8, 1.5], at: zone, flow: (_x, y, z) => (z < -0.56 ? [0, -0.75, -0.65] : y < 0.6 ? [0, -1, -0.12] : z > Z - 0.1 && y > Y ? [0, 0.1, -1] : [0, -0.55, -0.9]) });
  const E: V3 = [0.0445 * w, Y + 0.021, Z + 0.0885]; r.pair(P.ball, B.head, { c: eye, glow: wolf ? 0.1 : 0.75, layer: Skin.bone, at: E, scale: [0.0185, 0.0165, 0.0185] }); r.pair(P.ball, B.head, { c: '#080503', layer: Skin.bone, at: [E[0] * 1.03, E[1], E[2] + 0.006], scale: [0.0085, 0.009, 0.0075] });
  for (let i = 0; i < 6; i++) { const t = i / 5, z = mid(Z + 0.13, nose - 0.02, t), x = mid(0.031, 0.013, t) * w, l = i === 4 ? 0.034 : 0.015; r.pair(P.cone, B.head, { ...bone, at: [x, Y - 0.054 - l * 0.4, z], rot: [PI, 0, 0], scale: [0.009, l, 0.009] }); if (i < 5) r.pair(P.cone, B.main, { ...bone, at: [x * 0.86, Y - 0.058, z - 0.004], scale: [0.008, i === 3 ? 0.026 : 0.014, 0.008] }); }
  for (const [n, z] of [[B.foreL, 0.31], [B.shinL, -0.37]] as const) for (let i = 0; i < 4; i++) r.pair(tube([[0.138 + (i - 1.5) * 0.024 * big, 0.026, z - Math.abs(i - 1.5) * 0.013], [0.138 + (i - 1.5) * 0.025 * big, 0.022, z + 0.018 - Math.abs(i - 1.5) * 0.013], [0.138 + (i - 1.5) * 0.026 * big, 0.004, z + 0.03 - Math.abs(i - 1.5) * 0.013]], [0.0075, 0.006, 0.0008], { seg: 5, steps: 4 }), n, { c: '#1c1713', layer: Skin.bone });
  if (wolf) {
    // The forest has got into its coat: moss over the shoulders, ivy and a few small ferns that have taken root.
    for (let i = 0; i < 9; i++) { const a = [0.1, -0.5, 0.6, -0.2, 0.45, -0.65, 0.0, 0.35, -0.35][i], z = 0.27 - i * 0.078; r.thing('fern_02', z > -0.1 ? B.torso : B.hips, { c: i % 2 ? '#ffffff' : '#d8e8b0', layer: Skin.leather, at: [Math.sin(a) * 0.135, 0.84 + Math.cos(a) * 0.15, z], rot: [-0.35, i * 1.9, -a * 0.8], scale: 0.11 + (i % 3) * 0.03 }, false, 1.3); }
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
  const hide = '#6e4b2a', pale = '#a98455', tooth = { c: '#efe2c0', layer: Skin.bone }, glow = '#ff9a2a';
  const spineAt: [B, V3, number][] = [[B.hips, [0, -0.1, -0.1], 0.36], [B.hips, [0, 0.16, -0.12], 0.35], [B.torso, [0, 0.4, -0.16], 0.335], [B.torso, [0, 0.62, -0.2], 0.32], [B.skirt, [0, 0.84, -0.23], 0.31], [B.skirt, [0, 1.05, -0.23], 0.3], [B.cape, [0, 1.25, -0.2], 0.295], [B.cape, [0, 1.43, -0.13], 0.295], [B.cape2, [0, 1.58, -0.02], 0.3], [B.cape2, [0, 1.7, 0.12], 0.29]];
  r.bones = own({
    [B.hips]: [-1, 0, 0, 0], [B.torso]: [0, 0, 0.3, -0.14], [B.skirt]: [B.torso, 0, 0.73, -0.22], [B.cape]: [B.skirt, 0, 1.15, -0.22], [B.cape2]: [B.cape, 0, 1.5, -0.08], [B.head]: [B.cape2, 0, 1.76, 0.2],
    [B.armL]: [B.head, 0.16, 1.92, 0.27], [B.armR]: [B.head, -0.16, 1.92, 0.27], [B.foreL]: [B.head, 0.17, 1.68, 0.36], [B.foreR]: [B.head, -0.17, 1.68, 0.36],
  });
  r.bound = [1.1, 2.2];
  const c = new Clay(0.024, { c: hide, layer: Skin.leather, k: 0.02 }), line = new THREE.CatmullRomCurve3(spineAt.map(([, p]) => new THREE.Vector3(...p)));
  // Under the armour, wrinkled hide; over it, plates that lap like tiles from the mouth down.
  for (let i = 0; i < 27; i++) { const t = i / 26, k = Math.min(9, Math.round(t * 9)), p = line.getPoint(t), d = line.getTangent(t), [b, , w] = spineAt[k], a = Math.atan2(d.z, d.y); c.ball(b, [0, p.y, p.z], [w * 0.93, 0.075, w * 0.93], { rot: [a, 0, 0], c: i % 2 ? pale : tone(pale, 0.78), k: 0.03 }); if (i % 2) continue; const q = i / 2, back: V3 = [0, d.z * -0.07, -d.y * 0.07]; c.ball(b, add3([0, p.y, p.z], back), [w * 1.03, 0.088, w * 0.97], { rot: [a + 0.24, 0, 0], c: q % 2 ? hide : tone(hide, 0.82), layer: Skin.bark, k: 0.007 }); }
  c.limb(B.torso, [0, 0, -0.6], [0, 1.2, -0.66], 0.2, 0.2, { mode: 'paint', c: '#3a2513', k: 0.2 }).limb(B.cape, [0, 1.2, -0.62], [0, 2.0, -0.2], 0.18, 0.16, { mode: 'paint', c: '#3a2513', k: 0.18 });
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
  const s = new Clay(0.045, { c: '#b08a56', layer: Skin.cloth, k: 0.16 });
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.4 + (i % 4) * 0.13; s.ball(B.hips, [Math.cos(a) * d, -0.03, Math.sin(a) * d - 0.1], [0.22, 0.13 - (i % 4) * 0.026, 0.22]); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.7, d = 0.62 + (i % 3) * 0.12; r.add(boulder(i + 3, 1, 0.8), B.hips, { c: i % 2 ? '#9a7a4e' : '#7e6240', layer: Skin.bone, at: [Math.cos(a) * d, 0.03, Math.sin(a) * d - 0.1], rot: [i, i * 2, 0], scale: 0.09 + (i % 3) * 0.035 }); }
  r.clay(s);
}

/** Khepraan, who swallowed a sun and stands taller for it. */
export function sunlord(r: RigBuilder) {
  const gold: Look = { c: '#c8922e', trim: '#ffe6a4', metal: 0.95, layer: Skin.plate }, lapis = '#1f4f9a', fire = '#ffb02a', g = { c: '#e0ae48', metal: 0.95, layer: Skin.plate };
  const dusk: Hide = { c: '#4a3226', layer: Skin.flesh }, f = figure('brute'), M = metal(gold.c, gold.trim, 0.95), H = smith({ bulk: 1.08, lames: 5, band: 0.013, flutes: 7, guard: 0.04 }), sh = f.bones[B.armL][2], hip = f.bones[B.legL][2]; r.on(f); r.body({ page: Page.pale, headless: true, bare: true, trunk: () => dusk, hands: dusk, feet: dusk });
  harness(r, f, M, H, ['chest', 'shoulders', 'arms', 'hips', 'knees', 'shins']);
  // A breastplate under a collar as wide as the shoulders, in bands of gold and lapis.
  for (let i = 0; i < 4; i++) mantlet(r, f, { c: [lapis, g.c, '#a8321e', lapis][i], layer: i === 1 ? Skin.plate : Skin.cloth, trim: gold.trim }, sh - 0.13 + i * 0.045, { off: 0.022 + i * 0.007, folds: 0, grow: 0.01 - i * 0.012, band: 0.007 });
  // The scarab, holding its ember.
  r.add(P.ball, B.torso, { c: lapis, metal: 0.7, layer: Skin.plate, at: [0, 1.27, 0.19], scale: [0.11, 0.13, 0.05] }).add(P.ball, B.torso, { c: fire, glow: 1.6, layer: Skin.bone, at: [0, 1.365, 0.215], scale: [0.07, 0.07, 0.04] });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.add(tube([[s * 0.05, 1.29 - i * 0.012, 0.2], [s * (0.13 + i * 0.006), 1.35 - i * 0.035, 0.182 - i * 0.004], [s * (0.21 - i * 0.012), 1.4 - i * 0.055, 0.13 - i * 0.006]], [0.012, 0.016, 0.003], { seg: 5, steps: 7, squash: 0.5 }), B.torso, i % 2 ? { ...g, c: lapis, metal: 0.7 } : g);
  // Kilt, apron and a lion's share of gold.
  skirtOf(r, f, { c: '#e2d6b8', layer: Skin.cloth, trim: g.c }, 0.6, { folds: 18, depth: 0.009, flare: 0.14, off: 0.034, from: hip + 0.05 });
  tabard(r, f, { c: lapis, trim: g.c }, 0.085, 0.12, 0.44, false);
  girdle(r, f, { trim: g.c, off: 0.05, y: hip + 0.09, wide: 0.07, pouches: 0 });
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
  r.add(honed(e, 0.024, 0.03), B.main, { c: '#ffd890', metal: 0.9, glow: 0.1, layer: Skin.plate, at: along(0.96), rot: [PI / 2, 0, PI / 2] });
  r.add(P.ball, B.main, { c: fire, glow: 1.5, layer: Skin.bone, at: along(1.02), scale: 0.1 }).add(new THREE.TorusGeometry(0.075, 0.014, 6, 22), B.main, { ...g, at: along(1.02), rot: [0, PI / 2, 0] });
}
