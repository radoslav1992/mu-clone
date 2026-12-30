import * as THREE from 'three';
import { boulder } from './nature';
import { PI, along, cape, mid, shell, smooth, web, type Look } from './parts';
import { B, HUMAN, P, type Bones, type Hide, type PartOpts, type RigBuilder, type Weights } from './rig';
import { Clay, drape, honed, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { Page, figure } from './figures';
import { girdle, gorget, skirtOf, tabard } from './armoury';
import { bootTop, bracer, cloth, fleshOf, harness, hide, metal, person, smith, vest } from './folk';
import { beard, bell, collar, crackOn, hood, mantlet } from './tailor';
import { beastly, crown, hornbrute } from './kin';

/** What lives in the old forest, in the hanging gaol, and above the clouds. */

const own = (over: Partial<Record<B, Bones[number]>>): Bones => HUMAN.map((_, i) => over[i as B] ?? [i ? 0 : -1, 0, 0, 0]);
export const tone = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

/** One leaf or one flight feather, growing along +y and drawn on both sides. */
export function leaf(len: number, w: number, bend = 0.12, blunt = false, n = 4) {
  const pos: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) for (let i = 0; i <= n; i++) {
    const t = i / n, q = w * 0.5 * (blunt ? Math.min(1, 0.35 + t * 2.6) * Math.sqrt(Math.max(0.004, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2)) : Math.max(0.04, Math.sin(PI * Math.min(1, 0.06 + t * 0.94) ** 0.82)));
    for (const x of [-1, 0, 1]) pos.push(x * q, t * len, -bend * len * t * t + (x ? -w * 0.1 : 0) + side * 0.002);
    if (i) { const b = pos.length / 3 - 3; for (const o of [0, 1]) { const a = b + o - 3; if (side > 0) idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); else idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4();
/** Turns something that grows along +y so that it grows along `dir` with its face toward `up`. */
export const aim = (g: THREE.BufferGeometry, at: V3, dir: V3, up: V3) => {
  Y.set(...dir).normalize(); Z.set(...up).addScaledVector(Y, -Y.dot(Z.set(...up))).normalize(); X.crossVectors(Y, Z);
  return g.applyMatrix4(M.makeBasis(X, Y, Z).setPosition(...at));
};

/** Moves smoothly from the upper bone of a wing to the outer one. */
const wingSkin = (wrist: number, [inner, outer]: [B, B] = [B.armL, B.foreL]): Weights => (x) => { const k = smooth(Math.abs(x), wrist - 0.16, wrist + 0.2); return [[inner, 1 - k], [outer, k]]; };

interface Plumage { thick?: number; root: V3; wrist: V3; tip: V3; len: number; /** Flight feathers, their tips, and the two rows of coverts above them. */ c: [string, string, string, string]; glow?: number; wide?: number; /** The two bones of the left wing, where they are not the arms. */ bones?: [B, B] }
/** A spread wing: flight feathers fanned from the wrist, with two rows of coverts lying over their roots. */
export function plumes(r: RigBuilder, o: Plumage) {
  const arm = new THREE.CatmullRomCurve3([o.root, [mid(o.root[0], o.wrist[0], 0.5), mid(o.root[1], o.wrist[1], 0.4), o.wrist[2] - 0.05] as V3, o.wrist, [mid(o.wrist[0], o.tip[0], 0.55), mid(o.wrist[1], o.tip[1], 0.45), o.wrist[2] - 0.02] as V3, o.tip].map((p) => new THREE.Vector3(...(p as V3)))), skin = wingSkin(o.wrist[0], o.bones), wide = o.wide ?? 0.15;
  for (const [n, k, y, c] of [[19, 1, 0, o.c[0]], [16, 0.56, 0.022, o.c[2]], [13, 0.31, 0.044, o.c[3]]] as const) for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = arm.getPoint(t), out = Math.max(0, (t - 0.45) / 0.55), a = 0.04 + t * 0.34 + out ** 1.25 * 1.02, dir: V3 = [Math.sin(a), -0.07, -Math.cos(a)];
    const l = o.len * k * (0.72 + 0.34 * Math.sin(PI * Math.min(1, 0.1 + t * 0.8)) + 0.12 * out), at: V3 = [p.x, p.y + y + (i % 2) * 0.006, p.z + 0.02], w = wide * (k === 1 ? 1 : 0.92), shade = 0.86 + ((i * 7) % 5) * 0.065;
    r.pair(aim(leaf(l, w, 0.1, true), at, dir, [0, 1, 0]), B.armL, { c: tone(c, shade), layer: Skin.hair, skin });
    if (k === 1) r.pair(aim(leaf(l * 0.42, w * 0.86, 0.14, true), [at[0] + dir[0] * l * 0.6, at[1] + 0.008 - l * 0.075, at[2] + dir[2] * l * 0.6], [dir[0], -0.16, dir[2]], [0, 1, 0]), B.armL, { c: tone(o.c[1], shade), glow: o.glow, layer: Skin.hair, skin });
  }
  const down = r.mark(); r.pair(tube(arm.getPoints(8), [o.thick ?? 0.07, 0.06, 0.05, 0.02], { seg: 8, steps: 14, squash: 0.8 }), B.armL, { c: o.c[3], layer: Skin.leather, skin });
  r.coat(down, { n: 560, len: 0.12, wide: 0.075, lift: 0.14, tint: [0.8, 1.35], flow: (x) => [Math.sign(x) * 0.55, -0.05, -1] });
}

// ---------------------------------------------------------------- Elmhallow

/** Thornling: a bulb that pulled up its own roots and learned to bite. */
export function thornling(r: RigBuilder) {
  const stem: ClayOpts = { c: '#5c7a38', layer: Skin.leather, k: 0.04 }, root = { c: '#8a6a44', layer: Skin.bark }, thorn = { c: '#d8c890', layer: Skin.bone }, petal = ['#c8486a', '#e07a90', '#a8325a'];
  const c = new Clay(0.022, stem);
  c.ball(B.hips, [0, 0.98, 0], [0.12, 0.12, 0.11], { c: '#7a5a38' }).limb(B.torso, [0, 1.02, 0], [0.02, 1.3, 0.02], 0.1, 0.085).limb(B.torso, [0.02, 1.3, 0.02], [0, 1.5, 0], 0.085, 0.06).ball(B.torso, [0, 1.2, 0.05], [0.1, 0.13, 0.08], { c: '#8a9a50' });
  c.pair(B.armL, B.armR, (n, q) => c.limb(n, [q * 0.1, 1.42, 0], [q * 0.28, 1.45, 0], 0.04, 0.036).limb(n, [q * 0.28, 1.45, 0], [q * 0.36, 1.18, 0], 0.036, 0.03)); c.pair(B.foreL, B.foreR, (n, q) => c.limb(n, [q * 0.365, 1.17, 0], [q * 0.39, 0.9, 0.02], 0.032, 0.042));
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.07, 0.94, 0], [q * 0.17, 0.56, 0.06], 0.055, 0.04, { c: '#7a5a38' })); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.17, 0.56, 0.06], [q * 0.16, 0.1, -0.02], 0.042, 0.035, { c: '#7a5a38' }));
  // The head is a shut bud with a mouth that goes most of the way round.
  c.ball(B.head, [0, 1.74, 0.03], [0.2, 0.2, 0.2], { c: '#6f8a3e' }).ball(B.head, [0, 1.68, 0.2], [0.15, 0.055, 0.1], { mode: 'cut', c: '#2a0c14', k: 0.02 }).ball(B.head, [0, 1.66, 0.08], [0.15, 0.09, 0.13], { c: '#8a9a50', k: 0.03 }).pair(B.head, B.head, (n, q) => c.ball(n, [q * 0.085, 1.79, 0.19], [0.04, 0.045, 0.04], { mode: 'cut', k: 0.015 }));
  r.clay(c);
  r.pair(P.ball, B.head, { c: '#ffd84a', glow: 1.7, at: [0.082, 1.79, 0.172], scale: [0.058, 0.066, 0.04] }); r.pair(P.ball, B.head, { c: '#1a0a04', at: [0.082, 1.79, 0.193], scale: [0.015, 0.045, 0.01] }); r.add(P.ball, B.head, { c: '#3a0c18', at: [0, 1.69, 0.1], scale: [0.26, 0.1, 0.18] });
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.1; for (const s of [1, -1]) r.add(P.cone, B.head, { ...thorn, at: [Math.sin(a) * 0.155, 1.69 + s * 0.036, 0.045 + Math.cos(a) * 0.17], rot: [s > 0 ? PI : 0, 0, 0], scale: [0.022, 0.05 + (i % 2) * 0.02, 0.022] }); }
  // Petals fold back from the crown, leaves from the neck, thorns from everywhere else.
  for (let i = 0; i < 11; i++) { const a = i * 0.5712, k = i % 2; r.add(aim(leaf(0.3 - k * 0.05, 0.17, 0.5), [Math.sin(a) * 0.07, 1.88 - k * 0.02, Math.cos(a) * 0.07 + 0.01], [Math.sin(a) * 0.9, 0.75 - k * 0.3, Math.cos(a) * 0.9], [-Math.sin(a), 0.9, -Math.cos(a)]), B.head, { c: petal[i % 3], layer: Skin.leather }); }
  for (let i = 0; i < 7; i++) r.add(tube([[Math.sin(i * 0.9) * 0.02, 1.9, Math.cos(i * 0.9) * 0.02], [Math.sin(i * 0.9) * 0.06, 2.03, Math.cos(i * 0.9) * 0.06]], [0.007, 0.012], { seg: 5, steps: 2 }), B.head, { c: '#ffd86a', glow: 0.4, layer: Skin.bone });
  for (let i = 0; i < 7; i++) { const a = i * 0.898; r.add(aim(leaf(0.3, 0.12, 0.35), [Math.sin(a) * 0.06, 1.5, Math.cos(a) * 0.05], [Math.sin(a), 0.1, Math.cos(a)], [0, 1, 0]), B.torso, { c: i % 2 ? '#7a9a44' : '#5f8a3a', layer: Skin.leather }); }
  for (let i = 0; i < 9; i++) { const a = i * 0.698, l = 0.26 + (i % 3) * 0.05; r.add(aim(leaf(l, 0.13, 0.3), [Math.sin(a) * 0.1, 1.02, Math.cos(a) * 0.09], [Math.sin(a) * 0.7, -1, Math.cos(a) * 0.7], [Math.sin(a), 0.5, Math.cos(a)]), B.skirt, { c: i % 2 ? '#6a8a3a' : '#4f7232', layer: Skin.leather }); }
  for (let i = 0; i < 3; i++) r.pair(tube([[0.39, 0.9, 0.02], [0.43 - i * 0.03, 0.8, 0.0 + i * 0.045], [0.4 - i * 0.03, 0.68, 0.03 + i * 0.05]], [0.024, 0.017, 0.001], { seg: 5, steps: 6 }), B.foreL, thorn);
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; r.pair(tube([[0.16, 0.12, -0.02], [0.16 + Math.sin(a) * 0.09, 0.05, -0.02 + Math.cos(a) * 0.1], [0.16 + Math.sin(a) * 0.19, 0.0, -0.02 + Math.cos(a) * 0.21]], [0.032, 0.02, 0.003], { seg: 5, steps: 6 }), B.shinL, root); }
  for (const [b, x, y, z] of [[B.armL, 0.33, 1.32, -0.03], [B.foreL, 0.39, 1.02, -0.02], [B.legL, 0.15, 0.74, 0.07], [B.shinL, 0.19, 0.36, 0.04]] as const) r.pair(tube([[x, y, z], [x + 0.075, y + 0.03, z * 1.8]], [0.018, 0.001], { seg: 5, steps: 1 }), b, thorn);
}

/** Glade Poacher: leathers, a deep hood, a yew bow and other people's rabbits. */
export function poacher(r: RigBuilder) {
  const green = '#4c5a32', strap = { c: '#2e2014', layer: Skin.leather };
  const f = person(r, 'rift', { page: Page.weathered, tone: '#e0c4b0', hair: 'short01', dye: '#3a2a1c', chest: cloth('#6a6844'), fore: hide('#5a4630', 0.006), hands: hide('#3a2c20', 0.003), leg: cloth('#4a3e2e'), shin: hide('#3c2e20', 0.007) });
  beard(r, f, '#3a2a1c', 0.05); skirtOf(r, f, { c: green, layer: Skin.cloth }, 0.72, { folds: 8, depth: 0.016, flare: 0.1, open: 26, tatter: 0.7 });
  vest(r, f, '#6a4c30', '#8a6a3c', { off: 0.014 }); girdle(r, f, { trim: '#9a8a62', off: 0.03, pouches: 3 }); bracer(r, f, '#4a3420', '#8a6a3c'); bootTop(r, f, '#4a3826', 0.14);
  hood(r, f, { c: green }, { deep: 0.02, point: 0.07 }); mantlet(r, f, { c: green }, f.bones[B.armL][2] - 0.09, { off: 0.016, folds: 9, tatter: 0.8 });
  // Leaves sewn to the hood and shoulders.
  for (let i = 0; i < 26; i++) { const a = i * 2.4, up = false, y = up ? 1.8 + (i % 4) * 0.04 : 1.36 + (i % 5) * 0.035, d = up ? 0.125 : 0.29 - (i % 5) * 0.022; r.add(aim(leaf(0.13, 0.06, 0.2), [Math.sin(a) * d, y, (up ? -0.05 : -0.02) + Math.cos(a) * d * (up ? 0.9 : 0.68) * (up && Math.cos(a) > 0.3 ? -0.8 : 1)], [Math.sin(a) * 0.5, -1, Math.cos(a) * 0.5], [Math.sin(a), 0.4, Math.cos(a)]), up ? B.head : B.torso, { c: ['#6a7a34', '#8a7a3a', '#50662e'][i % 3], layer: Skin.leather }); }
  cape(r, '#3a3f26', { w0: 0.44, w1: 0.72, len: 0.95, y: 1.5, z: -0.2, tatter: 0.4 });
  const at = (z: number, y: number): V3 => [0.39, 0.86 + y, 0.04 + z];
  for (const s of [-1, 1]) { r.add(tube([at(0, -0.02), at(s * 0.2, -0.06), at(s * 0.48, -0.02), at(s * 0.7, 0.12), at(s * 0.76, 0.1)], [0.022, 0.024, 0.017, 0.01, 0.006], { seg: 7, steps: 14 }), B.off, { c: '#6a4a26', layer: Skin.bone }); r.add(P.ring, B.off, { ...strap, at: at(s * 0.09, -0.04), scale: [0.055, 0.055, 0.2] }); }
  r.add(tube([at(-0.7, 0.12), at(0.7, 0.12)], [0.003, 0.003], { seg: 4, steps: 1 }), B.off, { c: '#d8ccb0' });
  r.add(tube([[-0.02, 1.04, -0.24], [0.14, 1.54, -0.21]], [0.055, 0.068], { seg: 10, steps: 2 }), B.torso, strap);
  for (let i = 0; i < 6; i++) { const x = 0.12 + (i % 3) * 0.025, z = -0.23 + (i >> 1) * 0.022, y = 1.68 + (i % 2) * 0.05; r.add(tube([[x - 0.05, 1.45, z], [x + 0.03, y, z]], [0.005, 0.005], { seg: 4, steps: 1 }), B.torso, { c: '#8a6a40', layer: Skin.bone }); for (const a of [0, 1.57]) r.add(P.box, B.torso, { c: i % 2 ? '#b8a878' : '#8a3a2a', at: [x + 0.026, y - 0.02, z], rot: [0, a, -0.25], scale: [0.035, 0.08, 0.003] }); }
  r.add(tube([[-0.17, 1.05, 0.02], [-0.21, 0.9, 0.04], [-0.2, 0.68, 0.05]], [0.014, 0.05, 0.034], { seg: 7 }), B.hips, { c: '#a8906a', layer: Skin.hair });
}

/** Woken Elm, and Old Harrowroot whose shade kills whatever grows under it. */
export function treant(r: RigBuilder, skin: number) {
  const lord = skin === 1, bark = lord ? '#4e4438' : '#6d5a42', pale = lord ? '#7a6c58' : '#93805e', light = lord ? '#b8ff4a' : '#ffd24a', leaves = lord ? ['#8a3a1c', '#b8601e', '#6a2418', '#c88a2a'] : ['#5a7a2e', '#7a9a3a', '#48682a', '#94a648'];
  const c = new Clay(0.027, { c: bark, layer: Skin.bark, k: 0.06 });
  c.limb(B.hips, [0, 0.92, 0], [0, 1.1, 0], 0.2, 0.21).limb(B.torso, [0, 1.08, 0], [0, 1.45, -0.03], 0.21, 0.28).ball(B.torso, [0, 1.5, -0.04], [0.34, 0.19, 0.24]).limb(B.head, [0, 1.52, 0.02], [0, 1.78, 0.07], 0.18, 0.15);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.36, 1.52, 0], [0.16, 0.15, 0.16]).limb(n, [q * 0.38, 1.46, 0], [q * 0.44, 1.18, 0.02], 0.105, 0.085)); c.pair(B.foreL, B.foreR, (n, q) => c.limb(n, [q * 0.44, 1.18, 0.02], [q * 0.46, 0.86, 0.04], 0.09, 0.115).ball(n, [q * 0.48, 1.02, 0.0], [0.09, 0.09, 0.08]));
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.14, 0.95, 0], [q * 0.19, 0.52, 0.03], 0.15, 0.12)); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.19, 0.52, 0.03], [q * 0.2, 0.08, 0], 0.125, 0.15));
  // A face the axe marks made: brow, hollow eyes and a long split for a mouth.
  c.pair(B.head, B.head, (n, q) => c.limb(n, [q * 0.16, 1.86, 0.12], [q * 0.015, 1.765, 0.225], 0.04, 0.042, { c: pale, k: 0.025 }).limb(n, [q * 0.13, 1.68, 0.13], [q * 0.1, 1.55, 0.14], 0.035, 0.04, { c: pale, k: 0.03 })).limb(B.head, [0, 1.77, 0.21], [0, 1.655, 0.265], 0.022, 0.036, { c: pale, k: 0.025 }).pair(B.head, B.head, (n, q) => c.ball(n, [q * 0.08, 1.738, 0.2], [0.048, 0.026, 0.06], { mode: 'cut', k: 0.016, rot: [0, 0, q * 0.45] }).limb(n, [0, 1.6, 0.24], [q * 0.115, 1.565, 0.16], 0.028, 0.02, { mode: 'cut', k: 0.014 }));
  c.ball(B.torso, [0, 1.3, 0.24], lord ? [0.12, 0.17, 0.11] : [0.06, 0.09, 0.07], { mode: 'cut', k: 0.03 });
  r.clay(c);
  // Real roots at the feet, and a real stump split open across the shoulders.
  const wood = { c: lord ? '#9a8c7c' : '#d8c4a4', layer: Skin.bark }; r.thing('tree_stump_01', B.shinL, { ...wood, at: [0.2, -0.02, 0.02], rot: [0, 0.6, 0], scale: [0.36, 0.62, 0.36] }, true, 1.5); r.thing('tree_stump_02', B.torso, { ...wood, at: [0, 1.72, -0.05], rot: [PI, 0.4, 0], scale: [0.6, 0.62, 0.46] }, false, 1.4);
  r.thing('dead_quiver_trunk', B.armL, { ...wood, at: [0.36, 1.68, 0], rot: [0, 0, PI - 0.16], scale: [0.62, 0.26, 0.62] }, true, 1.5);
  r.pair(P.ball, B.head, { c: light, glow: 2, at: [0.078, 1.737, 0.172], rot: [0, 0, 0.45], scale: [0.058, 0.026, 0.04] }); r.add(P.ball, B.head, { c: tone(light, 0.6), glow: 0.5, at: [0, 1.588, 0.17], scale: [0.17, 0.04, 0.07] }); r.add(P.ball, B.torso, { c: light, glow: lord ? 1.3 : 0.8, layer: Skin.bone, at: [0, 1.3, 0.13], scale: lord ? [0.17, 0.26, 0.1] : [0.09, 0.13, 0.08] });
  // Ropes of root climb the legs and wind about the trunk.
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, t = (k: number, y: number, d: number): V3 => [Math.sin(a + k) * d, y, Math.cos(a + k) * d * 0.86]; r.add(tube([t(0, 0.9, 0.2), t(0.35, 1.12, 0.225), t(0.7, 1.34, 0.27), t(1.0, 1.56, 0.29)], [0.045, 0.035, 0.03, 0.012], { seg: 6, steps: 10 }), B.torso, { c: i % 2 ? pale : bark, layer: Skin.bark, skin: (_x, y) => { const k = smooth(y, 0.98, 1.16); return [[B.hips, 1 - k], [B.torso, k]]; } }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3, s = Math.sin(a), z = Math.cos(a); r.pair(tube([[0.2 + s * 0.1, 0.34, z * 0.1], [0.2 + s * 0.16, 0.12, z * 0.16], [0.2 + s * 0.3, 0.01, z * 0.32]], [0.05, 0.045, 0.008], { seg: 6, steps: 7 }), B.shinL, { c: i % 2 ? pale : bark, layer: Skin.bark }); r.pair(tube([[0.18 + s * 0.11, 0.86, z * 0.12], [0.2 + s * 0.12, 0.6, z * 0.13 + 0.02], [0.2 + s * 0.09, 0.42, z * 0.1]], [0.028, 0.032, 0.02], { seg: 5, steps: 5 }), B.legL, { c: i % 2 ? pale : bark, layer: Skin.bark }); }
  for (let i = 0; i < 4; i++) r.pair(tube([[0.44 + (i % 2) * 0.05, 0.84, -0.03 + i * 0.04], [0.5 - i * 0.02, 0.66, -0.06 + i * 0.065], [0.45 - i * 0.02, 0.48 - (i % 2) * 0.05, -0.02 + i * 0.07]], [0.042, 0.03, 0.004], { seg: 6, steps: 7 }), B.foreL, { c: i % 2 ? pale : bark, layer: Skin.bark });
  // Boughs, twigs, and the leaves they still carry.
  const twig = (bone: B, a: V3, d: V3, l: number, w: number, n: number, pair: boolean, bare: boolean, seed: number) => {
    const e: V3 = [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l], put = (g: THREE.BufferGeometry, o: PartOpts) => (pair ? r.pair(g, bone, o) : r.add(g, bone, o));
    put(tube([a, [mid(a[0], e[0], 0.5) + 0.03, mid(a[1], e[1], 0.5) + 0.02, mid(a[2], e[2], 0.5)], e], [w, w * 0.72, n ? w * 0.5 : 0.004], { seg: 6, steps: 5 }), { c: seed % 2 ? pale : bark, layer: Skin.bark });
    if (n) { for (const s of [-1, 1]) twig(bone, [mid(a[0], e[0], 0.62), mid(a[1], e[1], 0.62), mid(a[2], e[2], 0.62)], [d[0] + s * 0.55, d[1] * 0.85 + 0.1, d[2] + s * 0.42 * (seed % 2 ? 1 : -1)], l * 0.62, w * 0.6, n - 1, pair, bare, seed * 2 + s); twig(bone, e, [d[0] * 0.8, d[1] + 0.2, d[2] * 0.8], l * 0.5, w * 0.5, 0, pair, bare, seed + 5); return; }
    if (!bare) for (let i = 0; i < 9; i++) { const q = i * 2.4 + seed, u = 1 - ((i + 0.5) / 9) * 1.5, h = Math.sqrt(Math.max(0, 1 - u * u)), n3: V3 = [Math.cos(q) * h, u, Math.sin(q) * h]; put(aim(leaf(0.2 + (i % 3) * 0.04, 0.12, 0.25), [e[0] + n3[0] * 0.09, e[1] + n3[1] * 0.08, e[2] + n3[2] * 0.09], [n3[0], n3[1] * 0.5 - 0.15, n3[2]], [n3[0] * 0.4, 1, n3[2] * 0.4]), { c: leaves[(i + seed + 12) % 4], layer: Skin.leather }); }
  };
  twig(B.armL, [0.4, 1.6, -0.04], [0.55, 0.85, -0.12], lord ? 0.42 : 0.32, 0.062, 1, true, false, 1); twig(B.torso, [0.12, 1.62, -0.16], [0.2, 0.9, -0.5], 0.36, 0.055, 1, true, false, 3); twig(B.torso, [0, 1.6, -0.18], [0, 0.9, -0.62], 0.4, 0.06, 1, false, false, 4); twig(B.foreL, [0.52, 1.0, -0.04], [0.8, 0.45, -0.35], 0.24, 0.032, 0, true, false, 2);
  twig(B.head, [0.07, 1.86, 0.02], [0.42, 0.95, -0.12], lord ? 0.52 : 0.28, lord ? 0.05 : 0.04, lord ? 2 : 1, true, lord, 6); if (!lord) twig(B.head, [0, 1.88, 0.0], [0, 1, -0.15], 0.26, 0.045, 1, false, false, 8);
  // Moss hangs from the jaw and the arms.
  r.add(drape(0.24, 0.1, lord ? 0.62 : 0.4, 0.05, { folds: 3, cols: 9, wrap: -0.1, tatter: 0.5 }), B.head, { c: lord ? '#8a8a62' : '#7d8f4a', layer: Skin.hair, at: [0, 1.585, 0.215] });
  for (const [x, z, l] of [[0.4, 0.09, 0.4], [0.47, -0.05, 0.34]]) r.pair(drape(0.12, 0.05, l, 0.03, { folds: 2, cols: 5, wrap: 0, tatter: 0.5 }), B.armL, { c: lord ? '#77775a' : '#6d8040', layer: Skin.hair, at: [x, 1.42, z] });
  for (let i = 0; i < 5; i++) r.add(new THREE.SphereGeometry(0.5, 9, 5, 0, PI * 2, 0, PI / 2), i % 2 ? B.torso : B.hips, { c: lord ? '#a8c05a' : '#c8843a', glow: lord ? 0.25 : 0, layer: Skin.leather, at: [i % 2 ? 0.2 - i * 0.02 : -0.17, 1.02 + i * 0.09, 0.14 - i * 0.02], rot: [0.5, 0, i % 2 ? -0.7 : 0.7], scale: [0.12, 0.05, 0.12] });
  if (!lord) return;
  // Lanterns and skulls, hung there by people who hoped it would be enough.
  for (const [x, y, z, k] of [[0.62, 1.72, 0.02, 0], [0.78, 1.55, -0.06, 1]] as const) { r.pair(tube([[x, y + 0.22, z], [x, y, z]], [0.006, 0.006], { seg: 4, steps: 1 }), B.armL, { c: '#8a7a5a', layer: Skin.leather }); if (k) { r.pair(P.ball, B.armL, { c: '#d8ccaa', layer: Skin.bone, at: [x, y - 0.05, z], scale: [0.1, 0.12, 0.13] }); r.pair(P.ball, B.armL, { c: '#1a140c', at: [x, y - 0.045, z + 0.045], scale: [0.07, 0.03, 0.05] }); } else { r.pair(P.cyl, B.armL, { c: '#3a3026', metal: 0.7, at: [x, y - 0.12, z], scale: [0.1, 0.02, 0.1] }); r.pair(P.cone, B.armL, { c: '#3a3026', metal: 0.7, at: [x, y + 0.02, z], scale: [0.12, 0.07, 0.12] }); r.pair(P.ball, B.armL, { c: light, glow: 1.8, layer: Skin.bone, at: [x, y - 0.06, z], scale: [0.065, 0.09, 0.065] }); } }
  for (let i = 0; i < 6; i++) { const a = -1 + i * 0.4; r.add(P.ball, B.torso, { c: '#d8ccaa', layer: Skin.bone, at: [Math.sin(a) * 0.29, 1.4 - Math.cos(a) * 0.1, 0.03 + Math.cos(a) * 0.23], scale: [0.075, 0.09, 0.09] }); }
}

// ---------------------------------------------------------------- the Wyrmgaol

/** Condemned Magus: still in his robes, still in his irons. */
export function magus(r: RigBuilder) {
  const robe = '#3a2448', inner = '#6a2c5a', trim = { c: '#b08a4a', metal: 0.88, layer: Skin.plate }, iron = { c: '#5a5450', metal: 0.85, layer: Skin.plate }, light = '#ff6ad8';
  const f = person(r, 'warlock', { page: Page.old, tone: '#c9b2c6', hair: 'long01', dye: '#cfc8d4', eyes: { c: light, glow: 1.5 }, chest: cloth(robe), leg: cloth(tone(robe, 0.7)), shin: cloth(tone(robe, 0.7)), feet: hide('#2a1e1c', 0.006) });
  skirtOf(r, f, { c: inner, layer: Skin.cloth }, 0.05, { folds: 8, depth: 0.02, flare: 0.12, off: 0.01 }); skirtOf(r, f, { c: robe, layer: Skin.cloth, trim: trim.c }, 0.04, { folds: 9, depth: 0.03, flare: 0.2, open: 30, off: 0.026, tatter: 0.5 });
  tabard(r, f, { c: inner, trim: trim.c }, 0.2, 0.26, 0.22, false, 0.4); bell(r, f, { c: robe, trim: trim.c }, { wide: 0.085, drop: 0.16 }); beard(r, f, '#cfc8d4', 0.2);
  mantlet(r, f, { c: tone(robe, 0.8), trim: trim.c }, f.bones[B.armL][2] - 0.1, { off: 0.014, folds: 8, tatter: 0.4 }); collar(r, f, { c: robe, trim: trim.c }, 0.2, { open: 62, flare: 0.09 });
  // Shackles, a collar of iron, and the length of chain he was left with.
  r.add(new THREE.TorusGeometry(0.085, 0.022, 7, 22).rotateX(PI / 2), B.torso, { ...iron, at: [0, 1.545, 0.0] }); r.pair(new THREE.TorusGeometry(0.052, 0.018, 7, 18).rotateX(PI / 2), B.foreL, { ...iron, at: [0.389, 0.945, 0.008] });
  for (let i = 0; i < 9; i++) r.add(new THREE.TorusGeometry(0.021, 0.0065, 5, 10), B.torso, { ...iron, at: [0.02 + i * 0.004, 1.49 - i * 0.036, 0.13 + Math.sin(i * 0.3) * 0.02], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.3] }); for (let i = 0; i < 6; i++) r.pair(new THREE.TorusGeometry(0.019, 0.006, 5, 10), B.foreL, { ...iron, at: [0.42 + i * 0.004, 0.91 - i * 0.03, -0.03], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.2] });
  crown(r, f, trim, { n: 7, low: 0.085, tall: (e: number) => 0.05 + 0.13 * e * e, gem: light, wide: 0.012 }); girdle(r, f, { trim: trim.c, off: 0.034, pouches: 1 });
  cape(r, '#241630', { w0: 0.44, w1: 1.0, len: 1.36, y: 1.52, z: -0.2, tatter: 0.35 });
  r.add(tube([along(-0.8), along(-0.2, 0.012), along(0.35, -0.01), along(0.92)], [0.015, 0.021, 0.02, 0.026], { seg: 7, steps: 14 }), B.main, { c: '#2a1c22', layer: Skin.leather });
  for (const z of [-0.78, -0.12, 0.2, 0.86]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.062, 0.062, 0.1] });
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a), y = Math.sin(a); r.add(tube([along(0.9, x * 0.02, y * 0.02), along(1.0, x * 0.13, y * 0.13), along(1.18, x * 0.12, y * 0.12), along(1.32, x * 0.03, y * 0.03)], [0.018, 0.016, 0.012, 0.002], { seg: 5, steps: 9 }), B.main, trim); } r.add(P.gem, B.main, { c: light, glow: 1.4, layer: Skin.bone, at: along(1.12), scale: [0.13, 0.13, 0.22] });
  // An open book hangs at his side, and pages that will not lie still.
  for (const q of [-1, 1]) r.add(P.box, B.hips, { c: '#4a1c30', layer: Skin.leather, at: [0.27 + q * 0.005, 0.92, 0.04 + q * 0.055], rot: [0, 0, -0.2], scale: [0.045, 0.17, 0.115] });
}

/** Hornbrute Gaoler, and the Pit Flayer whom even the gaolers avoid. */
export function brute(r: RigBuilder, skin: number) {
  const pit = skin === 1, iron: Look = { c: pit ? '#38302e' : '#5a5652', trim: pit ? '#b0803a' : '#8f867a', metal: 0.88, layer: Skin.plate }, bone = { c: '#d4c6a2', layer: Skin.bone };
  hornbrute(r, skin); r.bound = [1.2, 2.8];
  if (!pit) {
    // The keys to every cell, and an axe for the ones that argue.
    r.add(new THREE.TorusGeometry(0.075, 0.009, 6, 20), B.hips, { ...iron, at: [0.225, 0.94, 0.09], rot: [0, 0.9, 0] }); for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; r.add(P.box, B.hips, { c: i % 2 ? '#b08a4a' : '#7a746c', metal: 0.88, at: [0.235 + Math.sin(a) * 0.03, 0.83 - Math.cos(a) * 0.03, 0.09 - Math.sin(a) * 0.08], rot: [a * 0.6, 0, 0], scale: [0.012, 0.13, 0.018] }).add(P.ring, B.hips, { c: i % 2 ? '#b08a4a' : '#7a746c', metal: 0.88, at: [0.235 + Math.sin(a) * 0.03, 0.9 - Math.cos(a) * 0.03, 0.09 - Math.sin(a) * 0.06], rot: [0, PI / 2, 0], scale: [0.04, 0.04, 0.06] }); }
    r.add(tube([along(-0.65), along(0.0), along(0.95)], [0.024, 0.027, 0.026], { seg: 8, steps: 6 }), B.main, { c: '#4a3222', layer: Skin.leather });
    const e = new THREE.Shape(); e.moveTo(0.02, -0.09); e.quadraticCurveTo(0.2, -0.1, 0.36, -0.3); e.quadraticCurveTo(0.48, 0, 0.36, 0.3); e.quadraticCurveTo(0.2, 0.1, 0.02, 0.09); e.closePath();
    for (const s of [1, -1]) r.add(honed(e, 0.026, 0.045), B.main, { c: '#a8a49c', metal: 0.95, layer: Skin.plate, at: along(0.76), rot: [PI / 2, PI / 2 * (s > 0 ? 1 : 3), 0] });
    for (const z of [0.62, 0.9]) r.add(P.ring, B.main, { ...iron, at: along(z), scale: [0.09, 0.09, 0.2] }); r.add(P.spike, B.main, { ...iron, at: along(1.06), rot: [PI / 2, 0, 0], scale: [0.06, 0.2, 0.06] });
    return;
  }
  // Hooks on the shoulders, skulls on the belt, and a cleaver as long as a door.
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2; r.add(P.ball, B.hips, { ...bone, at: [Math.sin(a) * 0.23, 0.95, Math.cos(a) * 0.19], scale: [0.08, 0.095, 0.09] }); }
  cape(r, '#4a201a', { w0: 0.6, w1: 0.9, len: 1.1, y: 1.52, z: -0.27, tatter: 0.55 });
  r.add(tube([along(-0.42), along(0.24)], [0.028, 0.03], { seg: 8, steps: 3 }), B.main, { c: '#2a1a14', layer: Skin.leather });
  const e = new THREE.Shape(); e.moveTo(-0.06, 0); e.lineTo(0.2, 0.06); e.quadraticCurveTo(0.3, 0.6, 0.26, 1.16); e.lineTo(0.1, 1.3); e.lineTo(0.05, 1.12); e.lineTo(-0.06, 1.1); e.closePath();
  const hole = new THREE.Path(); hole.absarc(0.14, 1.05, 0.045, 0, PI * 2, true); e.holes.push(hole);
  r.add(honed(e, 0.028, 0.035), B.main, { c: '#8a8480', metal: 0.94, layer: Skin.plate, at: along(0.2), rot: [PI / 2, -PI / 2, 0] });
  for (let i = 0; i < 8; i++) r.add(P.cone, B.main, { c: '#8a8480', metal: 0.94, layer: Skin.plate, at: along(0.34 + i * 0.115, 0, -0.29 - Math.sin(i * 0.4) * 0.01), rot: [PI - 0.3, 0, 0], scale: [0.03, 0.09, 0.055] });
}

/** Gargoyle, and Baldrak whom the gaol was built to hold. */
export function fiend(r: RigBuilder, skin: number) {
  const lord = skin === 1, hide = lord ? '#3e161a' : '#6e7078', pale = lord ? '#7a2a22' : '#8f9298', layer = lord ? Skin.scale : Skin.bone, light = lord ? '#ff6a1e' : '#ffb43a', horn = { c: lord ? '#1e1614' : '#4c4e56', layer: Skin.bone }, skinC = lord ? '#5c1a16' : '#565a66', body: Hide = { c: hide, layer, puff: 0.002 };
  const f = beastly(r, lord ? 'brute' : 'fiend', body, { ...body, c: pale }, { claws: lord ? '#1e1614' : '#3c3e46' });
  // Wings take the place of whatever would be held; a sword goes straight in the fist.
  r.limbs({ [B.off]: [B.torso, 0.12, 1.42, -0.13], [B.main]: [B.torso, -0.12, 1.42, -0.13], [B.cape]: [B.hips, 0, 0.98, -0.12], [B.cape2]: [B.cape, 0, 0.72, -0.42], [B.cape3]: [B.cape2, 0, 0.5, -0.78] });
  r.bound = [1.3, 3];
  const h = new Clay(0.015, { c: hide, layer, k: 0.03 });
  h.limb(B.head, [0, 1.52, 0], [0, 1.72, 0.03], 0.1, 0.08).ball(B.head, [0, 1.8, 0.02], [0.098, 0.1, 0.11]).limb(B.head, [0, 1.755, 0.09], [0, 1.735, 0.17], 0.062, 0.04).ball(B.head, [0, 1.69, 0.085], [0.05, 0.035, 0.07]).limb(B.head, [-0.075, 1.84, 0.1], [0.075, 1.84, 0.1], 0.024, 0.024).limb(B.head, [-0.04, 1.718, 0.17], [0.04, 1.718, 0.17], 0.008, 0.008, { mode: 'cut', k: 0.01 });
  h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.042, 1.803, 0.125], [0.026, 0.016, 0.026], { mode: 'cut', k: 0.01 }).limb(n, [q * 0.09, 1.8, -0.01], [q * 0.2, 1.88, -0.08], 0.03, 0.006).limb(n, [q * 0.07, 1.76, 0.08], [q * 0.085, 1.68, 0.03], 0.026, 0.02));
  r.clay(h);
  r.pair(P.ball, B.head, { c: light, glow: 2.3, at: [0.042, 1.803, 0.112], scale: [0.036, 0.018, 0.02] }); for (let i = 0; i < 4; i++) r.pair(P.cone, B.head, { c: '#e0d4b4', layer: Skin.bone, at: [0.012 + i * 0.013, 1.712, 0.185 - i * 0.012], rot: [PI, 0, 0], scale: [0.011, i === 1 ? 0.05 : 0.026, 0.011] });
  r.pair(tube(lord ? [[0.06, 1.88, 0.05], [0.17, 1.98, 0.02], [0.24, 2.14, 0.02], [0.21, 2.32, 0.1], [0.13, 2.4, 0.18]] : [[0.055, 1.87, 0.05], [0.12, 1.96, -0.02], [0.17, 2.0, -0.13], [0.16, 1.96, -0.24]], [0.042, 0.038, 0.028, 0.014, 0.002], { seg: 8, steps: 16 }), B.head, horn);
  if (lord) { r.pair(tube([[0.085, 1.84, 0.0], [0.19, 1.86, -0.06], [0.27, 1.95, -0.12], [0.28, 2.08, -0.1]], [0.032, 0.028, 0.018, 0.002], { seg: 7, steps: 12 }), B.head, horn); r.add(tube([[0, 1.88, 0.1], [0, 1.98, 0.1], [0, 2.06, 0.05]], [0.022, 0.016, 0.002], { seg: 6 }), B.head, horn); }
  // Claws on hands and feet.
  for (let i = 0; i < 4; i++) if (!lord || i) { const put = (b: B, mirror: boolean) => r.add(tube([[0.405, 0.835, -0.005 + i * 0.026], [0.42, 0.77, 0.0 + i * 0.03], [0.39, 0.7, 0.02 + i * 0.032]], [0.014, 0.011, 0.001], { seg: 5, steps: 5 }), b, horn, mirror); put(B.foreL, false); if (!lord) put(B.foreR, true); }
  // A tail with a barb on it.
  const tail: Weights = (_x, _y, z) => { const a = smooth(-z, 0.3, 0.5), b = smooth(-z, 0.68, 0.88); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  r.add(tube([[0, 0.98, -0.08], [0, 0.82, -0.28], [0, 0.62, -0.52], [0, 0.48, -0.82], [0, 0.52, -1.12]], [0.075, 0.06, 0.045, 0.032, 0.018], { seg: 8, steps: 20 }), B.cape, { c: hide, layer, skin: tail }); r.add(P.spike, B.cape3, { ...horn, at: [0, 0.55, -1.2], rot: [-1.35, PI / 4, 0], scale: [0.15, 0.24, 0.04] });
  for (let i = 0; i < 10; i++) { const t = i / 9; r.add(P.spike, i < 4 ? B.torso : B.cape, { ...horn, at: i < 4 ? [0, 1.52 - i * 0.1, -0.135 - Math.sin(i * 0.8) * 0.02] : [0, 0.98 - (t - 0.4) * 0.75, -0.16 - (t - 0.4) * 0.95], rot: [-0.9, PI / 4, 0], scale: [0.035, 0.11 - i * 0.004, 0.035], skin: i < 4 ? undefined : tail }); }
  // Wings: an arm, a wrist with a claw, and four fingers with skin between them.
  const k = lord ? 1.32 : 1, at = (x: number, y: number, z: number): V3 => [0.12 + x * k, 1.42 + y * k, -0.13 + z * k], wrist = at(0.42, 0.62, -0.26), elbow = at(0.2, 0.2, -0.24), spine = { c: lord ? '#4a1c18' : hide, layer }, sheet = { c: skinC, layer: Skin.leather };
  r.pair(tube([at(0, 0, 0), elbow, wrist], [0.055 * k, 0.045 * k, 0.034 * k], { seg: 7, steps: 10 }), B.off, spine); r.pair(tube([wrist, at(0.45, 0.76, -0.2), at(0.42, 0.84, -0.1)], [0.026, 0.02, 0.002], { seg: 6 }), B.off, horn);
  web(r, B.off, [[wrist, at(1.16, 0.62, -0.42)], [wrist, at(1.2, 0.12, -0.52)], [wrist, at(0.96, -0.32, -0.5)], [at(0.34, 0.46, -0.26), at(0.6, -0.5, -0.42)], [elbow, at(0.3, -0.52, -0.3)], [at(0.02, 0, -0.02), at(0.08, -0.42, -0.1)]], spine, sheet, 0.02 * k, true);
  if (!lord) {
    // Lichen, and what is left of a rainspout.
    for (const [b, x, y, z, s] of [[B.armL, 0.33, 1.53, 0.03, 0.13], [B.torso, 0.1, 1.44, 0.12, 0.1], [B.legL, 0.15, 0.8, 0.1, 0.09]] as const) r.pair(boulder(5, 2, 0.3), b, { c: '#56603f', layer: Skin.hair, at: [x, y, z], scale: [s * 0.6, s * 0.35, s * 0.55] });
    r.add(drape(0.2, 0.16, 0.42, -0.02, { folds: 2, cols: 8, wrap: 0, tatter: 0.3 }), B.skirt, { c: '#3a3c44', at: [0, 1.0, 0.14] }); r.add(new THREE.TorusGeometry(0.15, 0.018, 6, 22).rotateX(PI / 2), B.hips, { c: '#4c4e56', layer: Skin.bone, at: [0, 1.03, 0], scale: [1.1, 1, 0.85] });
    return;
  }
  const iron: Look = { c: '#2c2628', trim: '#c08a3a', metal: 0.92, layer: Skin.plate }, link = { c: '#6a625c', metal: 0.88, layer: Skin.plate };
  const m = metal(iron.c, iron.trim, 0.92), k2 = smith({ bulk: 1.12, lames: 5, guard: 0.05, band: 0.014 }), T = (y: number) => f.t('torso', y), sh = f.bones[B.armL][2]; harness(r, f, m, k2, ['shoulders', 'hips', 'shins', 'knees']); bracer(r, f, iron.c as string, iron.trim, { from: 0.2, layer: Skin.plate, metal: 0.92 });
  crackOn(r, f, 'torso', B.torso, [[T(sh), 0], [T(sh - 0.1), 6], [T(sh - 0.2), -5], [T(sh - 0.32), 4], [T(sh - 0.42), -2]], 0.013, light, { glow: 1.3 }); for (const s of [-1, 1]) for (const y of [0.1, 0.2, 0.3]) crackOn(r, f, 'torso', B.torso, [[T(sh - y), s * 4], [T(sh - y - 0.03), s * 20], [T(sh - y + 0.02), s * 38], [T(sh - y - 0.01), s * 56]], 0.009, light, { glow: 1.2 });
  for (let i = 0; i < 3; i++) r.pair(tube([[0.36 + i * 0.06, 1.68 - i * 0.035, 0.0], [0.42 + i * 0.085, 1.84 - i * 0.05, -0.02], [0.4 + i * 0.12, 2.0 - i * 0.09, 0.02]], [0.036, 0.026, 0.002], { seg: 6 }), B.armL, horn);
  girdle(r, f, { trim: iron.trim!, off: 0.05, y: f.bones[B.legL][2] + 0.09, wide: 0.07, pouches: 0 }); r.add(drape(0.24, 0.3, 0.72, -0.03, { folds: 2, cols: 9, wrap: 0, tatter: 0.35 }), B.skirt, { c: '#4a1410', at: [0, 1.0, 0.19] });
  // The chains he broke still hang from him.
  r.pair(new THREE.TorusGeometry(0.075, 0.024, 7, 20).rotateX(PI / 2), B.foreL, { ...link, at: [0.388, 0.955, 0.008] }); for (let i = 0; i < 8; i++) r.pair(new THREE.TorusGeometry(0.03, 0.01, 5, 12), B.foreL, { ...link, at: [0.455, 0.94 - i * 0.045, -0.02], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.1] }); for (let i = 0; i < 12; i++) r.add(new THREE.TorusGeometry(0.03, 0.01, 5, 12), B.torso, { ...link, at: [-0.23 + i * 0.038, 1.5 - i * 0.033, 0.215 - Math.abs(i - 6) * 0.012], rot: [i % 2 ? PI / 2 : 0, 0.4, 0.7] });
  // A sword of cooling iron, red along the fuller.
  const g = { c: iron.trim!, metal: 0.92, layer: Skin.plate };
  r.add(tube([along(-0.3), along(0.14)], [0.026, 0.026], { seg: 8, steps: 3 }), B.foreR, { c: '#2a1a14', layer: Skin.leather }); r.add(P.ball, B.foreR, { ...g, at: along(-0.33), scale: 0.085 }); for (const s of [-1, 1]) r.add(tube([along(0.15), along(0.18, 0, s * 0.18), along(0.3, 0, s * 0.27)], [0.034, 0.026, 0.004], { seg: 7 }), B.foreR, g);
  const e = new THREE.Shape(); e.moveTo(-0.075, 0); for (let i = 0; i < 6; i++) { e.lineTo(-0.11 + i * 0.006, 0.16 + i * 0.2); e.lineTo(-0.07 + i * 0.006, 0.24 + i * 0.2); } e.lineTo(0, 1.55); for (let i = 5; i >= 0; i--) { e.lineTo(0.07 - i * 0.006, 0.24 + i * 0.2); e.lineTo(0.11 - i * 0.006, 0.16 + i * 0.2); } e.lineTo(0.075, 0); e.closePath();
  r.add(honed(e, 0.026, 0.022), B.foreR, { c: '#4a3a38', metal: 0.92, layer: Skin.plate, at: along(0.17), rot: [PI / 2, PI / 2, 0] }); for (const s of [-1, 1]) r.add(P.box, B.foreR, { c: light, glow: 1.5, layer: Skin.bone, at: along(0.84, s * 0.022), scale: [0.006, 0.03, 1.1] });
}

// ---------------------------------------------------------------- the Firmament

/** Height at which flying things keep their hips. */
export const ALOFT = 1.5;

/** Gale Harrier: half a woman's shape, all of an eagle's temper. */
export function harpy(r: RigBuilder) {
  const down: ClayOpts = { c: '#8f9cb4', layer: Skin.hair }, scale = { c: '#c8a04a', layer: Skin.scale }, claw = { c: '#241f22', layer: Skin.bone }, bronze: Look = { c: '#8a7a9a', trim: '#e0d4ff', metal: 0.9, layer: Skin.plate };
  const f = figure('ranger'), feather: Hide = { c: '#8f9cb4', layer: Skin.hair, puff: 0.004 }, flesh = fleshOf(Page.maid, '#cfd0e4'), [, sx, sy, sz] = f.bones[B.armL]; r.on(f);
  r.body({ page: Page.maid, tone: '#cfd0e4', hair: 'long01', dye: '#dfe4f2', eyes: { c: '#ffc83a', glow: 0.8 }, trunk: (x, y, _z, b) => (b === B.torso || b === B.hips || b === B.head || ((b === B.armL || b === B.armR) && y > sy - 0.03 && Math.abs(x) < sx + 0.05) ? (y > f.bones[B.armL][2] + 0.03 ? flesh : feather) : null), hands: null, feet: null });
  r.limbs({
    [B.armL]: [B.torso, sx, sy, sz], [B.foreL]: [B.armL, 0.8, sy + 0.17, sz], [B.armR]: [B.torso, -sx, sy, sz], [B.foreR]: [B.armR, -0.8, sy + 0.17, sz], [B.main]: [0, 0, 0, 0], [B.off]: [0, 0, 0, 0], [B.wingL]: [0, 0, 0, 0], [B.tipL]: [0, 0, 0, 0], [B.wingR]: [0, 0, 0, 0], [B.tipR]: [0, 0, 0, 0],
    [B.legL]: [0, 0.1, 0.96, 0], [B.shinL]: [B.legL, 0.13, 0.6, 0.06], [B.legR]: [0, -0.1, 0.96, 0], [B.shinR]: [B.legR, -0.13, 0.6, 0.06], [B.cape]: [0, 0, 0.95, -0.1], [B.cape2]: [B.cape, 0, 0.8, -0.34], [B.cape3]: [B.cape2, 0, 0.68, -0.6], [B.skirt]: [B.torso, 0, 1.6, -0.08],
  });
  r.bound = [1.6, 2.6];
  const c = new Clay(0.023, { ...down, k: 0.05 });
  c.ball(B.hips, [0, 0.98, -0.01], [0.14, 0.11, 0.11]);
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.09, 0.94, 0], [q * 0.13, 0.62, 0.06], 0.1, 0.055).ball(n, [q * 0.115, 0.8, 0.03], [0.085, 0.14, 0.09])); c.pair(B.shinL, B.shinR, (n, q) => c.limb(n, [q * 0.13, 0.6, 0.06], [q * 0.135, 0.28, -0.03], 0.042, 0.027, scale));
  r.clay(c);
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.2, l = 0.34 - Math.abs(i - 4) * 0.03; r.add(aim(leaf(l, 0.075, 0.2, true), [Math.sin(a) * 0.07, 1.87, -0.03 - Math.cos(a) * 0.02], [Math.sin(a) * 0.8, 0.9, -0.85], [0, 1, 0.6]), B.head, { c: i % 2 ? '#5a6aa0' : '#e8ecff', layer: Skin.hair }); }
  // Feathers in overlapping rows, over her whole body and up to a collar of bronze.
  const T = (y: number) => f.t('torso', y), low = f.bones[B.legL][2] - 0.02, rows = 13;
  for (let row = 0; row < rows; row++) { const y = mid(low, sy - 0.005, row / (rows - 1)), n = 17, down = y < low + 0.1; for (let i = 0; i < n; i++) { const a = ((i + (row % 2) * 0.5) / n) * 2 * PI, p = f.at('torso', T(y), a, 0.004, 0.85), s = Math.sin(a), q = Math.cos(a); r.add(aim(leaf(0.115, 0.062, 0.1, true), [p.x, p.y, p.z], [s * 0.2, -1, q * 0.2], [s, 0.2, q]), down ? B.hips : B.torso, { c: tone(row % 3 ? '#8e9cba' : '#c2ccdf', 1.1 - ((i * 5 + row * 3) % 7) * 0.05), layer: Skin.hair, fit: true }); } }
  const m = metal(bronze.c, bronze.trim, 0.9), h = smith({ bulk: 0.9, lames: 2, plackart: false }); gorget(r, f, m, h, false); { const p = f.at('torso', f.t('torso', f.bones[B.armL][2] - 0.02), 0, 0.02, 1); r.add(P.gem, B.torso, { c: '#9ad8ff', glow: 1.3, at: [p.x, p.y, p.z], scale: [0.04, 0.065, 0.022], fit: true }); }
  for (let i = 0; i < 8; i++) { const a = i * 0.785; r.pair(aim(leaf(0.24, 0.1, 0.15, true), [0.115 + Math.sin(a) * 0.075, 0.82, 0.03 + Math.cos(a) * 0.08], [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], [Math.sin(a), 0.2, Math.cos(a)]), B.legL, { c: i % 2 ? '#7a88a8' : '#98a4bc', layer: Skin.hair }); }
  for (let i = 0; i < 4; i++) { const a = [-0.5, 0, 0.5, PI][i], s = Math.sin(a), z = Math.cos(a), l = i === 3 ? 0.1 : 0.15; r.pair(tube([[0.135, 0.28, -0.03], [0.135 + s * l * 0.6, 0.23, -0.03 + z * l * 0.7], [0.135 + s * l, 0.17, -0.03 + z * l]], [0.026, 0.02, 0.017], { seg: 6, steps: 5 }), B.shinL, scale); r.pair(tube([[0.135 + s * l, 0.17, -0.03 + z * l], [0.135 + s * l * 1.35, 0.13, -0.03 + z * l * 1.4], [0.135 + s * l * 1.3, 0.05, -0.03 + z * l * 1.42]], [0.017, 0.012, 0.001], { seg: 5, steps: 5 }), B.shinL, claw); }
  const tail: Weights = (_x, _y, z) => { const a = smooth(-z, 0.2, 0.42), b = smooth(-z, 0.5, 0.72); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.1; r.add(aim(leaf(0.78 - Math.abs(i - 4) * 0.05, 0.13, 0.1, true, 6), [Math.sin(a) * 0.05, 0.98 + (i % 2) * 0.01, -0.09], [Math.sin(a) * 0.75, -0.42, -Math.cos(a)], [0, 1, -0.3]), B.cape, { c: i % 2 ? '#4a5a90' : '#8a98bc', layer: Skin.hair, skin: tail }); }
  plumes(r, { root: [sx + 0.005, sy + 0.005, sz], wrist: [0.8, sy + 0.17, sz], tip: [1.44, sy + 0.07, sz - 0.2], len: 0.86, thick: 0.078, c: ['#5a6a9c', '#e8f0ff', '#8a9ac0', '#c8d2e4'] });
}

/** Sky Drake, Elder Drake, Vaerisyx the Storm Wyrm, and Scaurn the Red Raider. */
export function drake(r: RigBuilder, skin: number) {
  const lord = skin >= 2, storm = skin === 2, hide = ['#3b5a66', '#67302a', '#2c2a46', '#701612'][skin], pale = ['#a9b7a6', '#c39a68', '#8a86ac', '#b87440'][skin], sheet = ['#6a8a8c', '#8e4a30', '#473c7a', '#8a2416'][skin], shade = ['#1c2c36', '#2c1412', '#121020', '#260806'][skin], light = ['#9affe8', '#ffb03a', '#c8a8ff', '#ff9a2a'][skin], horn = { c: ['#d8ccb0', '#2a1a16', '#e8e0ff', '#221816'][skin], layer: Skin.bone }, H = ALOFT, o = { c: hide, layer: Skin.scale }, trim = { c: '#d8b86a', metal: 0.9, layer: Skin.plate };
  const neck: V3[] = [[0, H + 0.1, 0.42], [0, H + 0.26, 0.66], [0, H + 0.46, 0.82], [0, H + 0.58, 1.0]];
  r.bones = own({
    [B.hips]: [-1, 0, H, -0.1], [B.torso]: [0, 0, H + 0.02, 0.1], [B.skirt]: [B.torso, 0, H + 0.12, 0.44], [B.head]: [B.skirt, 0, H + 0.56, 0.98], [B.main]: [B.head, 0, H + 0.53, 1.06],
    [B.armL]: [B.torso, 0.17, H + 0.16, 0.24], [B.foreL]: [B.armL, 0.86, H + 0.34, 0.3], [B.armR]: [B.torso, -0.17, H + 0.16, 0.24], [B.foreR]: [B.armR, -0.86, H + 0.34, 0.3],
    [B.legL]: [0, 0.15, H - 0.06, -0.2], [B.shinL]: [B.legL, 0.19, H - 0.36, -0.12], [B.legR]: [0, -0.15, H - 0.06, -0.2], [B.shinR]: [B.legR, -0.19, H - 0.36, -0.12],
    [B.cape]: [0, 0, H, -0.42], [B.cape2]: [B.cape, 0, H - 0.05, -0.92], [B.cape3]: [B.cape2, 0, H - 0.05, -1.42],
  });
  r.bound = [H, 3];
  const c = new Clay(lord ? 0.022 : 0.025, { ...o, k: 0.07 });
  c.ball(B.torso, [0, H + 0.04, 0.22], [0.215, 0.23, 0.3]).ball(B.hips, [0, H + 0.0, -0.18], [0.165, 0.175, 0.3]).ball(B.torso, [0, H + 0.2, 0.16], [0.1, 0.07, 0.2]);
  // Broad plates across the belly, one behind another.
  const deep = (z: number) => Math.max(Math.sqrt(Math.max(0, 1 - ((z - 0.22) / 0.31) ** 2)) * 0.235 - 0.04, Math.sqrt(Math.max(0, 1 - ((z + 0.18) / 0.32) ** 2)) * 0.178, 0.1);
  for (let i = 0; i < 12; i++) { const z = 0.44 - i * 0.074, d = deep(z); c.ball(i < 6 ? B.torso : B.hips, [0, H - d * 0.42, z], [d * 0.74, d * 0.6 + 0.008, 0.05], { rot: [0.3, 0, 0], c: pale, k: 0.007, layer: Skin.leather }); }
  for (let i = 0; i < 3; i++) c.limb(i < 2 ? B.skirt : B.head, neck[i], neck[i + 1], [0.15, 0.115, 0.095][i], [0.115, 0.095, 0.085][i]);
  for (let i = 0; i < 9; i++) { const t = i / 8, p = new THREE.CatmullRomCurve3(neck.map((q) => new THREE.Vector3(...q))).getPoint(t), w = mid(0.135, 0.08, t); c.ball(t < 0.72 ? B.skirt : B.head, [0, p.y - w * 0.52, p.z + w * 0.62], [w * 0.66, w * 0.3, w * 0.42], { rot: [-0.55 + t * 0.2, 0, 0], c: pale, k: 0.007, layer: Skin.leather }); }
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.17, H + 0.14, 0.2], [0.115, 0.095, 0.15]).limb(n, [q * 0.08, H - 0.04, 0.38], [q * 0.22, H + 0.12, 0.24], 0.075, 0.07, { k: 0.05 }).limb(n, [q * 0.07, H + 0.22, 0.02], [q * 0.22, H + 0.17, 0.2], 0.045, 0.06, { k: 0.04 }));
  c.pair(B.legL, B.legR, (n, q) => c.ball(n, [q * 0.15, H - 0.09, -0.2], [0.085, 0.175, 0.15], { rot: [0.35, 0, 0], k: 0.04 }).limb(n, [q * 0.17, H - 0.14, -0.17], [q * 0.19, H - 0.35, -0.08], 0.088, 0.05).limb(n, [q * 0.16, H - 0.12, -0.27], [q * 0.185, H - 0.31, -0.15], 0.06, 0.03, { k: 0.025 })); c.pair(B.shinL, B.shinR, (n, q) => c.ball(n, [q * 0.19, H - 0.35, -0.075], 0.05).limb(n, [q * 0.19, H - 0.37, -0.11], [q * 0.19, H - 0.55, -0.25], 0.054, 0.028).limb(n, [q * 0.19, H - 0.54, -0.255], [q * 0.19, H - 0.63, -0.19], 0.032, 0.034).ball(n, [q * 0.19, H - 0.635, -0.17], [0.05, 0.03, 0.055]));
  // Dark along the back, so that light seems to come from above even in shadow.
  c.limb(B.torso, [0, H + 0.34, 0.4], [0, H + 0.24, -0.45], 0.12, 0.1, { mode: 'paint', c: shade, k: 0.14 }).limb(B.skirt, [0, H + 0.38, 0.5], [0, H + 0.72, 0.9], 0.11, 0.08, { mode: 'paint', c: shade, k: 0.1 }).pair(B.shinL, B.shinR, (n, q) => c.ball(n, [q * 0.19, H - 0.62, -0.18], [0.1, 0.13, 0.13], { mode: 'paint', c: shade, k: 0.12 }));
  // A long wedge of a head: brow, muzzle, nostrils, and a jaw that opens.
  const y = H + 0.6;
  r.clay(c); const h = new Clay(lord ? 0.0125 : 0.0145, { ...o, k: 0.03 });
  h.ball(B.head, [0, y + 0.015, 1.03], [0.092, 0.088, 0.125]).ball(B.head, [0, y - 0.02, 0.94], [0.075, 0.075, 0.09]).limb(B.head, [0, y + 0.022, 1.1], [0, y - 0.012, 1.33], 0.062, 0.04).limb(B.main, [0, y - 0.082, 1.02], [0, y - 0.108, 1.29], 0.046, 0.027, { c: pale, k: 0.01 }).ball(B.main, [0, y - 0.128, 1.275], [0.02, 0.022, 0.03], { c: pale, k: 0.015 }).limb(B.head, [0, y + 0.075, 1.1], [0, y + 0.03, 1.3], 0.014, 0.012, { k: 0.02 });
  h.pair(B.head, B.head, (n, q) => {
    h.limb(n, [q * 0.04, y + 0.075, 1.155], [q * 0.09, y + 0.095, 1.05], 0.02, 0.03, { k: 0.016 }).limb(n, [q * 0.09, y + 0.095, 1.05], [q * 0.1, y + 0.08, 0.95], 0.03, 0.02, { k: 0.016 }).ball(n, [q * 0.075, y - 0.02, 1.03], [0.045, 0.05, 0.08]).limb(n, [q * 0.082, y - 0.05, 1.05], [q * 0.05, y - 0.043, 1.2], 0.02, 0.018, { k: 0.018 }).limb(n, [q * 0.05, y - 0.043, 1.2], [q * 0.032, y - 0.04, 1.35], 0.018, 0.017, { k: 0.018 });
    h.ball(n, [q * 0.03, y + 0.018, 1.345], [0.02, 0.018, 0.028]).ball(n, [q * 0.037, y + 0.016, 1.366], [0.0095, 0.008, 0.013], { mode: 'cut', c: shade, k: 0.006 }).ball(n, [q * 0.074, y + 0.045, 1.115], [0.021, 0.0155, 0.028], { mode: 'cut', k: 0.008 }).ball(n, [q * 0.076, y + 0.045, 1.115], [0.03, 0.022, 0.04], { mode: 'paint', c: shade, k: 0.012 });
  });
  h.limb(B.head, [0, y + 0.13, 0.94], [0, y + 0.07, 1.3], 0.06, 0.035, { mode: 'paint', c: shade, k: 0.06 }).limb(B.head, [0, y - 0.05, 1.1], [0, y - 0.045, 1.4], 0.07, 0.05, { mode: 'paint', c: tone(pale, 0.8), k: 0.05 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: light, glow: 0.8, layer: Skin.bone, at: [0.068, y + 0.044, 1.113], scale: [0.032, 0.027, 0.04] }); r.pair(P.ball, B.head, { c: '#060304', layer: Skin.bone, at: [0.0805, y + 0.044, 1.121], scale: [0.007, 0.024, 0.0085] }); r.add(P.ball, B.main, { c: storm ? '#5a3aa8' : lord ? '#ff6a1a' : '#6a1a1c', glow: storm ? 0.6 : lord ? 1.1 : 0.1, at: [0, y - 0.07, 1.16], scale: [0.09, 0.03, 0.26] });
  for (let i = 0; i < 6; i++) { const z = 1.17 + i * 0.036, w = 0.056 - i * 0.006; r.pair(P.cone, B.head, { c: '#efe6cc', layer: Skin.bone, at: [w, y - 0.065 - i * 0.003, z], rot: [PI, 0, 0], scale: [0.015, i === 4 ? 0.06 : 0.034, 0.015] }); if (i < 5) r.pair(P.cone, B.main, { c: '#efe6cc', layer: Skin.bone, at: [w * 0.75, y - 0.075, z + 0.012], scale: [0.012, 0.03, 0.012] }); }
  // Horns: two swept back on the young, four on the old, and a crown of them on the lord.
  r.pair(tube([[0.06, y + 0.08, 1.0], [0.12, y + 0.17, 0.86], [0.17, y + 0.2, 0.68], [0.18, y + (lord ? 0.34 : 0.27), 0.5]], [0.04, 0.034, 0.022, 0.002], { seg: 8, steps: 14 }), B.head, horn);
  if (skin) r.pair(tube([[0.09, y + 0.02, 0.98], [0.17, y + 0.04, 0.86], [0.23, y + 0.02, 0.72], [0.24, y + 0.09, 0.62]], [0.03, 0.025, 0.016, 0.002], { seg: 7, steps: 12 }), B.head, horn);
  if (lord) for (const q of [-1, 0, 1]) r.add(tube([[q * 0.03, y + 0.1, 1.04], [q * 0.06, y + 0.26, 0.98], [q * 0.085, y + 0.42 - Math.abs(q) * 0.06, 0.82]], [0.024, 0.018, 0.002], { seg: 6, steps: 9 }), B.head, horn);
  web(r, B.head, Array.from({ length: 5 }, (_, i): [V3, V3] => { const a = -0.5 + i * 0.42; return [[0.09, y - 0.02 + Math.sin(a) * 0.05, 0.98], [0.2 + Math.cos(a) * 0.05, y - 0.02 + Math.sin(a) * 0.24, 0.8 - Math.cos(a) * 0.06]]; }), { ...o, c: pale }, { c: sheet, layer: Skin.leather }, 0.01, true);
  // Tail.
  const tail: Weights = (_x, _y, z) => { const a = smooth(-z, 0.72, 1.04), b = smooth(-z, 1.22, 1.56); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  r.add(tube([[0, H, -0.36], [0, H - 0.01, -0.66], [0, H - 0.06, -1.0], [0, H - 0.06, -1.4], [0, H + 0.02, -1.95]], [0.16, 0.12, 0.085, 0.055, 0.016], { seg: 10, steps: 26 }), B.cape, { ...o, skin: tail });
  r.add(aim(leaf(0.5, lord ? 0.42 : 0.3, 0), [0, H - 0.0, -1.78], [0, 0.12, -1], [0, 1, 0]), B.cape3, { c: sheet, layer: Skin.leather }); if (lord) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) r.add(tube([[0, H - 0.03, -1.55 - i * 0.12], [s * 0.12, H + 0.02, -1.66 - i * 0.12], [s * 0.2, H + 0.05, -1.84 - i * 0.12]], [0.024, 0.016, 0.002], { seg: 5 }), B.cape3, horn);
  // A ridge from the skull to the tail.
  const ridge: [B, number, number, number][] = [];
  for (let i = 0; i < 7; i++) { const t = i / 6, p = new THREE.CatmullRomCurve3(neck.map((q) => new THREE.Vector3(...q))).getPoint(1 - t); ridge.push([i < 2 ? B.head : B.skirt, p.y + mid(0.085, 0.15, t), p.z - mid(0.05, 0.03, t), 0.11 + t * 0.02]); }
  for (let i = 0; i < 6; i++) ridge.push([i < 3 ? B.torso : B.hips, H + 0.26 - i * 0.016, 0.3 - i * 0.12, 0.14 - i * 0.004]); for (let i = 0; i < 11; i++) ridge.push([B.cape, H + 0.13 - i * 0.012, -0.45 - i * 0.125, 0.11 - i * 0.007]);
  for (const [b, py, pz, l] of ridge) r.add(P.spike, b, { ...(lord ? { c: tone(light, 0.45), glow: 0.5, layer: Skin.bone } : horn), at: [0, py + l * 0.35, pz], rot: [-0.75, PI / 4, 0], scale: [0.04, l * (lord ? 1.5 : 1.1), 0.04], skin: b === B.cape ? tail : undefined });
  for (let i = 0; i < 3; i++) r.pair(tube([[0.175 + i * 0.018, H - 0.62, -0.2], [0.17 + (i - 1) * 0.045, H - 0.67, -0.1], [0.17 + (i - 1) * 0.055, H - 0.75, -0.06]], [0.02, 0.016, 0.001], { seg: 5, steps: 5 }), B.shinL, horn);
  // Wings: arm, wrist, and four long fingers with sky between them.
  const S: V3 = [0.17, H + 0.16, 0.24], W: V3 = [0.86, H + 0.34, 0.3], bend = wingSkin(0.86), rib = { ...o, skin: bend }, sail = { c: sheet, layer: Skin.leather, skin: bend };
  r.pair(tube([S, [0.48, H + 0.24, 0.12], W], [0.085, 0.062, 0.048], { seg: 8, steps: 12 }), B.armL, rib); r.pair(tube([W, [0.92, H + 0.42, 0.4], [0.9, H + 0.4, 0.5]], [0.03, 0.022, 0.002], { seg: 6 }), B.foreL, horn);
  web(r, B.armL, [[W, [1.86, H + 0.3, 0.02]], [W, [1.78, H + 0.22, -0.42]], [W, [1.42, H + 0.16, -0.78]], [[0.66, H + 0.28, 0.22], [0.92, H + 0.1, -0.86]], [[0.44, H + 0.23, 0.14], [0.52, H + 0.06, -0.78]], [[0.17, H + 0.12, 0.06], [0.17, H + 0.02, -0.52]]], rib, sail, 0.026, true);
  if (skin === 1) for (let i = 0; i < 5; i++) r.pair(P.spike, B.armL, { ...horn, at: [0.26 + i * 0.12, H + 0.25 + i * 0.022, 0.19 - Math.sin(i * 0.8) * 0.05], rot: [0.2, 0, -0.25], scale: [0.035, 0.12, 0.035], skin: bend });
  if (!lord) return;
  if (!storm) {
    // Fire between his plates, and what is left of those who thought they had him: lances broken off in his shoulders, one with its banner still on.
    for (let i = 0; i < 5; i++) r.pair(tube([[0.09, H - 0.02 - i * 0.012, 0.44 - i * 0.12], [0.17, H + 0.05, 0.4 - i * 0.12], [0.2, H + 0.12, 0.34 - i * 0.12]], [0.012, 0.016, 0.004], { seg: 5, steps: 8 }), i < 3 ? B.torso : B.hips, { c: tone(light, 0.45), glow: 1, layer: Skin.bone });
    for (const [x, z, lx, lz, len] of [[0.1, 0.18, 0.35, -0.55, 0.62], [-0.13, 0.04, -0.5, -0.4, 0.5], [0.05, -0.12, 0.1, -0.8, 0.44]] as const) {
      const d = new THREE.Vector3(lx, 0.75, lz).normalize(), at: V3 = [x, H + 0.2, z], end: V3 = [x + d.x * len, H + 0.2 + d.y * len, z + d.z * len];
      r.add(tube([at, end], [0.017, 0.015], { seg: 6, steps: 3 }), B.torso, { c: '#5a4028', layer: Skin.leather }).add(P.cyl, B.torso, { c: '#8a8478', metal: 0.9, layer: Skin.plate, at: [x + d.x * 0.05, H + 0.2 + d.y * 0.05, z + d.z * 0.05], scale: [0.055, 0.07, 0.055] });
      if (len > 0.6) r.add(aim(leaf(0.34, 0.2, 0.03, true, 6), end, [0.2, -0.35, -1], [1, 0, 0]), B.torso, { c: '#3a4a8a', layer: Skin.cloth });
    }
    r.pair(tube([[0.05, y - 0.03, 1.32], [0.075, y - 0.08, 1.4], [0.07, y + 0.03, 1.46]], [0.02, 0.016, 0.002], { seg: 5, steps: 7 }), B.head, horn);
    return;
  }
  // The storm sits under his scales: seams of light, a collar of gold somebody dared to fit, and stars in his wings.
  for (let i = 0; i < 4; i++) r.pair(tube([[0.05 + i * 0.02, H + 0.24 - i * 0.02, 0.36 - i * 0.16], [0.19, H + 0.12, 0.32 - i * 0.15], [0.225, H - 0.04, 0.24 - i * 0.13], [0.15, H - 0.17, 0.2 - i * 0.12]], [0.006, 0.013, 0.012, 0.003], { seg: 5, steps: 10 }), i < 2 ? B.torso : B.hips, { c: tone(light, 0.3), glow: 1, layer: Skin.bone });
  shell(r, B.skirt, [[H + 0.1, 0.185, 0.16, 0.42], [H + 0.18, 0.17, 0.15, 0.47], [H + 0.26, 0.14, 0.13, 0.55]], -PI, PI, { ...trim, trim: '#fff0c8' }, { seg: 22 }); r.add(P.gem, B.skirt, { c: light, glow: 1.6, at: [0, H + 0.1, 0.6], scale: [0.09, 0.14, 0.05] });
  for (const [x, z] of [[0.62, -0.2], [0.82, -0.42], [1.02, -0.08], [1.12, -0.44], [1.36, -0.3], [1.3, 0.04], [1.54, -0.1], [0.42, -0.36], [1.58, -0.34]]) r.pair(P.gem, B.foreL, { c: tone(light, 0.4), glow: 1, layer: Skin.bone, at: [x, H + 0.27, z], scale: [0.026, 0.012, 0.026], skin: bend });
}

/** Storm Roc, and the Dusk Phoenix that burns at the edge of night. */
export function roc(r: RigBuilder, skin: number) {
  const fire = skin === 1, H = ALOFT, down = fire ? '#a83c1c' : '#36404e', breast = fire ? '#e0913a' : '#a3adb4', tip = fire ? '#f0a83a' : '#8f9aa2', dark = fire ? '#5a1c34' : '#20262f', beak = { c: fire ? '#3a2230' : '#d8b04a', layer: Skin.bone }, glow = fire ? 0.16 : 0;
  r.bones = own({
    [B.hips]: [-1, 0, H, -0.05], [B.torso]: [0, 0, H + 0.02, 0.08], [B.skirt]: [B.torso, 0, H + 0.14, 0.34], [B.head]: [B.skirt, 0, H + 0.34, 0.5], [B.main]: [B.head, 0, H + 0.34, 0.6],
    [B.armL]: [B.torso, 0.15, H + 0.12, 0.16], [B.foreL]: [B.armL, 0.8, H + 0.28, 0.24], [B.armR]: [B.torso, -0.15, H + 0.12, 0.16], [B.foreR]: [B.armR, -0.8, H + 0.28, 0.24],
    [B.legL]: [0, 0.1, H - 0.1, -0.1], [B.shinL]: [B.legL, 0.12, H - 0.32, -0.08], [B.legR]: [0, -0.1, H - 0.1, -0.1], [B.shinR]: [B.legR, -0.12, H - 0.32, -0.08],
    [B.cape]: [0, 0, H, -0.34], [B.cape2]: [B.cape, 0, H - 0.04, -0.72], [B.cape3]: [B.cape2, 0, H - 0.06, -1.14],
  });
  r.bound = [H, 2.8];
  const start = r.mark();
  const c = new Clay(0.024, { c: down, layer: Skin.hair, k: 0.06 });
  c.ball(B.torso, [0, H + 0.03, 0.14], [0.2, 0.21, 0.27]).ball(B.torso, [0, H - 0.04, 0.2], [0.155, 0.17, 0.21], { c: breast }).ball(B.hips, [0, H, -0.16], [0.14, 0.14, 0.22]).limb(B.skirt, [0, H + 0.12, 0.3], [0, H + 0.32, 0.48], 0.13, 0.09).ball(B.head, [0, H + 0.4, 0.52], [0.09, 0.09, 0.11]).limb(B.head, [-0.04, H + 0.445, 0.6], [0.04, H + 0.445, 0.6], 0.024, 0.024, { c: dark, k: 0.02 }).pair(B.head, B.head, (n, q) => c.ball(n, [q * 0.06, H + 0.415, 0.595], [0.022, 0.018, 0.026], { mode: 'cut', k: 0.01 }));
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.1, H - 0.1, -0.1], [q * 0.12, H - 0.31, -0.07], 0.085, 0.045));
  r.clay(c); r.coat(start, { n: 420, len: 0.1, wide: 0.07, lift: 0.2, tint: [0.75, 1.5], at: (_x, y, z) => (z > 0.5 ? 0.3 : z > 0.3 && y > H + 0.2 ? 0.62 : 1), flow: (_x, y, _z) => (y < H - 0.16 ? [0, -1, -0.15] : [0, -0.3, -1]) });
  r.pair(P.ball, B.head, { c: fire ? '#ffc040' : '#e0b040', glow: fire ? 0.7 : 0.15, layer: Skin.bone, at: [0.058, H + 0.415, 0.592], scale: [0.026, 0.023, 0.028] }); r.pair(P.ball, B.head, { c: '#070504', layer: Skin.bone, at: [0.0665, H + 0.416, 0.599], scale: [0.011, 0.012, 0.013] });
  r.add(tube([[0, H + 0.4, 0.6], [0, H + 0.415, 0.7], [0, H + 0.37, 0.79], [0, H + 0.3, 0.8]], [0.048, 0.04, 0.022, 0.002], { seg: 9, steps: 12 }), B.head, beak); r.add(tube([[0, H + 0.355, 0.59], [0, H + 0.345, 0.68], [0, H + 0.335, 0.735]], [0.034, 0.024, 0.003], { seg: 8, steps: 6 }), B.main, beak);
  // Crest, hackles, and rows of feathers down the back and breast.
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.9, l = (fire ? 0.42 : 0.3) - Math.abs(i - 4) * 0.025; r.add(aim(leaf(l, 0.06, fire ? -0.25 : 0.15, true, 5), [Math.sin(a) * 0.055, H + 0.47, 0.5], [Math.sin(a) * 0.55, 0.75, -0.9], [0, 1, 0.8]), B.head, { c: i % 2 ? tip : down, glow: i % 2 ? glow : 0, layer: Skin.hair }); }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI + row * 0.3, t = row / 3, z = mid(0.46, 0.24, t), y = H + mid(0.3, 0.1, t), w = mid(0.085, 0.165, t); r.add(aim(leaf(0.2, 0.09, 0.2, true), [Math.sin(a) * w, y + Math.cos(a) * w * 0.85, z], [Math.sin(a) * 0.45, Math.cos(a) * 0.4 - 0.25, -1], [Math.sin(a), Math.cos(a), 0.2]), B.skirt, { c: tone(Math.cos(a) > 0 ? down : breast, 0.85 + ((i * 3 + row) % 4) * 0.1), layer: Skin.hair }); }
  for (let row = 0; row < 5; row++) for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2, z = 0.22 - row * 0.12, w = [0.19, 0.19, 0.17, 0.15, 0.13][row]; r.add(aim(leaf(0.24, 0.12, 0.08, true), [Math.sin(a) * w, H + 0.03 + Math.cos(a) * w * 1.02, z], [Math.sin(a) * 0.2, -0.05, -1], [Math.sin(a), Math.cos(a), 0.1]), row < 3 ? B.torso : B.hips, { c: tone(row % 2 ? down : dark, 0.9 + ((i + row) % 3) * 0.12), layer: Skin.hair }); }
  for (let i = 0; i < 7; i++) { const a = i * 0.898; r.pair(aim(leaf(0.18, 0.08, 0.1, true), [0.11 + Math.sin(a) * 0.055, H - 0.18, -0.09 + Math.cos(a) * 0.055], [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], [Math.sin(a), 0.2, Math.cos(a)]), B.legL, { c: i % 2 ? down : breast, layer: Skin.hair }); }
  r.pair(tube([[0.12, H - 0.3, -0.07], [0.125, H - 0.42, -0.1], [0.125, H - 0.54, -0.08]], [0.028, 0.02, 0.024], { seg: 7, steps: 5 }), B.shinL, { c: '#c89a3a', layer: Skin.scale });
  for (let i = 0; i < 4; i++) { const a = [-0.5, 0, 0.5, PI][i], s = Math.sin(a), z = Math.cos(a), l = i === 3 ? 0.08 : 0.13; r.pair(tube([[0.125, H - 0.53, -0.08], [0.125 + s * l, H - 0.58, -0.08 + z * l], [0.125 + s * l * 1.4, H - 0.62, -0.08 + z * l * 1.45], [0.125 + s * l * 1.3, H - 0.7, -0.08 + z * l * 1.4]], [0.022, 0.018, 0.012, 0.001], { seg: 5, steps: 8 }), B.shinL, { c: i % 2 ? '#c89a3a' : '#b88a34', layer: Skin.scale }); }
  // The tail: a broad fan on the roc, long burning streamers on the phoenix.
  const tail: Weights = (_x, _y, z) => { const a = smooth(-z, 0.52, 0.86), b = smooth(-z, 0.96, 1.3); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  const n = fire ? 9 : 11; for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5, a = t * (fire ? 0.8 : 1.25), l = fire ? 1.5 - Math.abs(t) * 0.9 : 0.86 - Math.abs(t) * 0.16, d: V3 = [Math.sin(a), -0.08, -Math.cos(a)]; r.add(aim(leaf(l, fire ? 0.12 : 0.17, 0.05, true, 8), [Math.sin(a) * 0.08, H + 0.02 + (i % 2) * 0.012, -0.28], d, [0, 1, 0]), B.cape, { c: tone(i % 2 ? down : dark, 1 + (i % 3) * 0.12), glow: fire ? 0.12 : 0, layer: Skin.hair, skin: tail });
    r.add(aim(leaf(l * 0.26, fire ? 0.2 : 0.15, 0.1, !fire, 5), [d[0] * l * 0.8 + Math.sin(a) * 0.08, H + 0.035 - l * 0.1, -0.28 + d[2] * l * 0.8], d, [0, 1, 0]), B.cape, { c: tip, glow: glow * 1.4, layer: Skin.hair, skin: tail }); if (fire) r.add(P.ball, B.cape, { c: '#8a3aff', glow: 0.9, layer: Skin.bone, at: [d[0] * l * 0.93 + Math.sin(a) * 0.08, H + 0.02 - l * 0.1, -0.28 + d[2] * l * 0.93], scale: [0.07, 0.02, 0.1], skin: tail }); }
  plumes(r, { root: [0.15, H + 0.12, 0.16], wrist: [0.8, H + 0.28, 0.24], tip: [1.56, H + 0.22, 0.0], len: 0.98, wide: 0.17, c: fire ? ['#8a2e22', tip, '#b85420', '#d07a30'] : ['#272d37', tip, '#454f5c', '#6b7681'], glow });
}
