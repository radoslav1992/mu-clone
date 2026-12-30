import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MateId } from '../../shared/companions';
import { kf } from './gaits';
import { PI, along, belt, head, human, mid, robeSkin, shell, smooth, web } from './parts';
import { B, P, Rig, RigBuilder, rigMaterial, type Bones, type PartOpts, type Weights } from './rig';
import { Clay, blade, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { aim, leaf, plumes, tone } from './wilds';

/** The creatures that go with a hero: two that carry them, and two that hang in the air by a shoulder. */
export type SteedId = 'duskmare' | 'cloudrake';
export type SpriteId = 'warden' | 'spite';
export const isSteed = (id: MateId | undefined): id is SteedId => id === 'duskmare' || id === 'cloudrake';

// ---------------------------------------------------------------- what carries

/** Both are put together the same way: neck on `skirt`, jaw on `main`, tail on the three capes, and wings past the end. */
const HORSE: Bones = [
  [-1, 0, 1.06, -0.42], [B.hips, 0, 1.06, 0.02], [B.skirt, 0, 1.66, 0.86],
  [B.torso, 0.15, 0.92, 0.43], [B.armL, 0.15, 0.5, 0.46], [B.torso, -0.15, 0.92, 0.43], [B.armR, -0.15, 0.5, 0.46],
  [B.hips, 0.155, 0.98, -0.47], [B.legL, 0.155, 0.55, -0.66], [B.hips, -0.155, 0.98, -0.47], [B.legR, -0.155, 0.55, -0.66],
  [B.head, 0, 1.6, 0.94], [B.head, 0, 1.8, 0.86], [B.hips, 0, 1.24, -0.72], [B.torso, 0, 1.16, 0.42],
  [B.cape, 0, 1.02, -0.9], [B.cape2, 0, 0.74, -0.96],
];
const WINGED: Bones = [...HORSE.map((b, i): Bones[number] => (i === B.cape2 ? [B.cape, 0, 1.06, -1.12] : i === B.cape3 ? [B.cape2, 0, 0.96, -1.56] : b)), [B.torso, 0.2, 1.2, 0.26], [B.wingL, 0.84, 1.36, 0.34], [B.torso, -0.2, 1.2, 0.26], [B.wingR, -0.84, 1.36, 0.34]];
/** Where whoever rides it sits, in the rest pose. */
const SEAT = new THREE.Vector3(0, 1.41, 0.0);
/** Drawn a little under size, so that this fits it to its rider. */
const SIZE = 1.15;

/** Cloth or leather laid over the back: `at(z)` gives how wide and how high the body is there, and the angle runs from one flank over the spine to the other. */
function laid(r: RigBuilder, z0: number, z1: number, at: (z: number) => [rx: number, ry: number, cy: number], a0: number, a1: number, m: PartOpts, o: { trim?: PartOpts; rows?: number; hem?: number } = {}) {
  const rows = o.rows ?? 6, cols = 20, pt = (u: number, v: number, lift = 0): V3 => { const z = mid(z0, z1, v), a = mid(a0, a1, u), [rx, ry, cy] = at(z); return [Math.sin(a) * (rx + lift), cy + Math.cos(a) * (ry + lift) - (o.hem ?? 0) * (Math.abs(u * 2 - 1) > 0.98 ? Math.abs(Math.sin(v * PI * 3)) : 0), z]; };
  for (const side of [1, -1]) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { pos.push(...pt(i / cols, j / rows, side > 0 ? 0 : -0.008)); if (i && j) { const q = j * (cols + 1) + i; if (side > 0) idx.push(q, q - 1, q - cols - 2, q, q - cols - 2, q - cols - 1); else idx.push(q, q - cols - 2, q - 1, q, q - cols - 1, q - cols - 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); r.add(g, B.torso, m);
  }
  if (!o.trim) return;
  const edge = (n: number, f: (t: number) => V3) => r.add(tube(Array.from({ length: n + 1 }, (_, i) => f(i / n)), [0.011], { seg: 5, steps: n }), B.torso, o.trim!);
  edge(18, (t) => pt(t, 0, 0.002)); edge(18, (t) => pt(t, 1, 0.002)); edge(rows, (t) => pt(0, t, 0.002)); edge(rows, (t) => pt(1, t, 0.002));
}

/** Barrel, chest, quarters and four legs. `foot` finishes each leg. */
function body(c: Clay, hide: ClayOpts, pale: ClayOpts, sock: ClayOpts) {
  c.ball(B.torso, [0, 1.0, 0.02], [0.245, 0.285, 0.44], hide).ball(B.torso, [0, 1.02, 0.4], [0.215, 0.285, 0.24], hide).ball(B.torso, [0, 0.86, 0.06], [0.17, 0.16, 0.4], pale).ball(B.torso, [0, 1.24, 0.28], [0.075, 0.1, 0.2], hide);
  c.ball(B.hips, [0, 1.08, -0.3], [0.2, 0.215, 0.28], hide).ball(B.hips, [0, 1.1, -0.52], [0.215, 0.235, 0.255], hide);
  c.pair(B.torso, B.torso, (n, q) => c.ball(n, [q * 0.09, 0.98, 0.56], [0.095, 0.13, 0.085], hide));
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.16, 1.0, 0.42], [0.095, 0.22, 0.14], hide).limb(n, [q * 0.155, 0.88, 0.42], [q * 0.15, 0.51, 0.46], 0.1, 0.05, hide));
  c.pair(B.foreL, B.foreR, (n, q) => c.ball(n, [q * 0.15, 0.49, 0.468], [0.05, 0.062, 0.054], hide).limb(n, [q * 0.15, 0.46, 0.46], [q * 0.15, 0.2, 0.445], 0.04, 0.034, sock).ball(n, [q * 0.15, 0.17, 0.445], [0.043, 0.046, 0.05], sock).limb(n, [q * 0.15, 0.15, 0.455], [q * 0.15, 0.085, 0.49], 0.037, 0.042, sock));
  c.pair(B.legL, B.legR, (n, q) => c.ball(n, [q * 0.14, 1.0, -0.5], [0.115, 0.25, 0.21], hide).limb(n, [q * 0.155, 0.84, -0.46], [q * 0.155, 0.57, -0.655], 0.115, 0.052, hide));
  c.pair(B.shinL, B.shinR, (n, q) => c.ball(n, [q * 0.155, 0.555, -0.68], [0.046, 0.066, 0.056], hide).limb(n, [q * 0.155, 0.52, -0.665], [q * 0.155, 0.21, -0.605], 0.045, 0.036, sock).ball(n, [q * 0.155, 0.175, -0.6], [0.045, 0.048, 0.052], sock).limb(n, [q * 0.155, 0.15, -0.59], [q * 0.155, 0.085, -0.55], 0.039, 0.044, sock));
}
const FEET: [B, number, number][] = [[B.foreL, 0.15, 0.5], [B.shinL, 0.155, -0.54]];

/** Saddle, girth and the strap around the chest. The rider has to sit on something. */
function tack(r: RigBuilder, cloth: string, trim: PartOpts, hide = '#4a2c1c') {
  const back = (z: number): [number, number, number] => [0.258 - Math.abs(z) * 0.03, 0.312 + Math.max(0, z - 0.1) * 0.14, 1.0], lea = { c: hide, layer: Skin.leather };
  laid(r, -0.42, 0.24, (z) => { const [a, b, c] = back(z); return [a, b, c + Math.max(0, -z - 0.1) * 0.12]; }, -1.75, 1.75, { c: cloth, layer: Skin.cloth }, { trim, hem: 0.035 });
  const s = new Clay(0.02, { ...lea, k: 0.03 });
  s.ball(B.torso, [0, 1.32, -0.02], [0.15, 0.045, 0.2]).limb(B.torso, [-0.1, 1.35, -0.2], [0.1, 1.35, -0.2], 0.045, 0.045).ball(B.torso, [0, 1.4, -0.21], [0.12, 0.07, 0.035]).ball(B.torso, [0, 1.38, 0.17], [0.06, 0.075, 0.035]).limb(B.torso, [-0.07, 1.33, 0.15], [0.07, 1.33, 0.15], 0.036, 0.036);
  r.clay(s);
  laid(r, -0.12, 0.13, (z) => { const [a, b, c] = back(z); return [a + 0.016, b + 0.014, c]; }, -1.95, 1.95, { ...lea, c: tone(hide, 0.8) }, { rows: 4 });
  r.add(P.ball, B.torso, { ...trim, at: [0, 1.465, 0.17], scale: [0.05, 0.05, 0.05] });
  const loop = (z: number, w: number) => r.add(tube(Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * PI * 2; return [Math.sin(a) * 0.262, 0.992 + Math.cos(a) * 0.3, z]; }), [w], { seg: 5, steps: 24, squash: 0.5 }), B.torso, lea);
  loop(0.1, 0.018);
  r.pair(tube([[0.25, 1.0, 0.24], [0.22, 1.0, 0.5], [0.1, 0.96, 0.645], [0, 0.95, 0.665]], [0.018], { seg: 6, steps: 14, squash: 0.45 }), B.torso, lea);
  r.pair(tube([[0.16, 1.22, -0.34], [0.12, 1.3, -0.56], [0.04, 1.27, -0.72], [0, 1.24, -0.755]], [0.014], { seg: 6, steps: 12, squash: 0.45 }), B.hips, lea);
  // Irons to stand in.
  r.pair(tube([[0.27, 1.14, 0.06], [0.29, 0.96, 0.16], [0.295, 0.8, 0.27]], [0.011], { seg: 5, steps: 6, squash: 0.4 }), B.torso, lea);
  r.pair(new THREE.TorusGeometry(0.052, 0.009, 6, 16, PI).rotateY(0.35), B.torso, { ...trim, at: [0.298, 0.73, 0.29] }); r.pair(P.box, B.torso, { ...trim, at: [0.298, 0.726, 0.29], rot: [0, 0.35, 0], scale: [0.11, 0.012, 0.045] });
}
/** From the corners of the mouth to the pommel, giving with the neck. */
function reins(r: RigBuilder, bit: V3, m: PartOpts) {
  const skin: Weights = (_x, _y, z) => { const a = smooth(z, 0.32, 0.6), b = smooth(z, 0.8, 1.05); return [[B.torso, 1 - a], [B.skirt, a * (1 - b)], [B.head, a * b]]; };
  r.pair(tube([bit, [0.14, bit[1] - 0.02, bit[2] - 0.24], [0.2, 1.36, 0.5], [0.09, 1.42, 0.24], [0.02, 1.43, 0.19]], [0.009], { seg: 5, steps: 20, squash: 0.5 }), B.torso, { ...m, skin });
}

/** A mare the colour of the last light, with the first stars on her quarters and a mane like smoke with the moon behind it. */
function duskmare(r: RigBuilder) {
  const coat = '#2c2644', hide: ClayOpts = { c: coat, layer: Skin.flesh }, iron: PartOpts = { c: '#8d8894', metal: 0.92, layer: Skin.plate }, gold: PartOpts = { c: '#b98f52', metal: 0.95, layer: Skin.plate }, lea = { c: '#3a2018', layer: Skin.leather };
  r.bones = HORSE; r.bound = [1.1, 1.9];
  const c = new Clay(0.032, { ...hide, k: 0.075 });
  body(c, hide, { c: '#322a48', layer: Skin.flesh }, { c: '#17131f', layer: Skin.flesh, k: 0.03 });
  c.limb(B.skirt, [0, 1.1, 0.42], [0, 1.42, 0.68], 0.205, 0.145).limb(B.skirt, [0, 1.42, 0.68], [0, 1.66, 0.84], 0.145, 0.105).ball(B.skirt, [0, 1.36, 0.52], [0.075, 0.2, 0.16], { ...hide });
  r.clay(c);
  // Head: a dished face, wide nostrils, and small ears that turn to whoever is speaking.
  const h = new Clay(0.02, { ...hide, k: 0.04 });
  h.ball(B.head, [0, 1.7, 0.92], [0.088, 0.1, 0.12]).pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.045, 1.625, 0.945], [0.052, 0.085, 0.075])).limb(B.head, [0, 1.69, 0.98], [0, 1.455, 1.19], 0.076, 0.05).ball(B.head, [0, 1.425, 1.21], [0.052, 0.05, 0.05], { c: '#120f18' });
  h.limb(B.main, [0, 1.565, 0.99], [0, 1.415, 1.135], 0.048, 0.034, { k: 0.015 }).ball(B.main, [0, 1.395, 1.15], [0.036, 0.026, 0.034], { c: '#120f18', k: 0.02 });
  h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.078, 1.69, 0.985], [0.02, 0.026, 0.028], { mode: 'cut', k: 0.018 }).ball(n, [q * 0.036, 1.435, 1.25], [0.014, 0.018, 0.016], { mode: 'cut', k: 0.01 }).limb(n, [q * 0.05, 1.78, 0.87], [q * 0.066, 1.91, 0.87], 0.03, 0.007, { k: 0.02 }).limb(n, [q * 0.056, 1.81, 0.892], [q * 0.066, 1.88, 0.885], 0.016, 0.006, { mode: 'cut', k: 0.01 }));
  r.clay(h);
  r.pair(P.ball, B.head, { c: '#a890ff', glow: 0.9, layer: Skin.bone, at: [0.073, 1.69, 0.985], scale: [0.024, 0.036, 0.04] });
  for (const [b, x, z] of FEET) {
    r.pair(new THREE.CylinderGeometry(0.047, 0.066, 0.085, 14).rotateX(-0.16), b, { c: '#8a8496', layer: Skin.bone, at: [x, 0.043, z] });
    r.pair(new THREE.TorusGeometry(0.056, 0.01, 5, 14, 5).rotateX(PI / 2).rotateY(-0.95), b, { ...iron, at: [x, 0.012, z + 0.006] });
    for (let i = 0; i < 7; i++) { const a = 1.2 + (i / 6) * 3.9, s = Math.sin(a), k = Math.cos(a); r.pair(tube([[x + s * 0.034, 0.19, z - 0.055 + k * 0.036], [x + s * 0.062, 0.13, z - 0.062 + k * 0.062], [x + s * 0.072, 0.055, z - 0.05 + k * 0.078]], [0.014, 0.017, 0.002], { seg: 5, steps: 5 }), b, { c: i % 2 ? '#a79ec4' : '#7d739c', layer: Skin.hair }); }
  }
  // Mane: locks that fall to the near side and lift behind her when she runs.
  const mane = ['#d6d0ea', '#a99fd0', '#8579b4', '#efeaff'], lock = (bone: B, at: V3, to: V3, end: V3, w: number, i: number, skin?: Weights) => r.add(tube([at, [mid(at[0], to[0], 0.6), mid(at[1], to[1], 0.35) + 0.02, mid(at[2], to[2], 0.5)], to, end], [w * 0.8, w * 1.15, w, 0.002], { seg: 6, steps: 9, squash: 0.45 }), bone, { c: mane[i % 4], glow: i % 4 === 3 ? 0.22 : 0.06, layer: Skin.hair, skin });
  for (let i = 0; i < 20; i++) {
    const t = i / 19, y = mid(1.77, 1.3, t), z = mid(0.82, 0.4, t) - Math.sin(t * PI) * 0.02, s = i % 5 === 4 ? -1 : 1, l = 0.24 + Math.sin(t * PI) * 0.13 + (i % 3) * 0.035, out = mid(0.12, 0.2, t);
    lock(t < 0.12 ? B.head : B.skirt, [s * 0.012, y, z], [s * out, y - l * 0.35, z - 0.03 - (i % 2) * 0.03], [s * (out + 0.035), y - l, z - 0.09 - (i % 3) * 0.04], 0.034, i);
  }
  for (let i = 0; i < 5; i++) { const q = (i - 2) * 0.018; lock(B.head, [q, 1.8, 0.88], [q * 1.8, 1.74, 1.0], [q * 2.2, 1.6 - (i % 2) * 0.04, 1.075], 0.02, i + 1); }
  const tail: Weights = (_x, y) => { const a = 1 - smooth(y, 0.98, 1.2), b = 1 - smooth(y, 0.64, 0.86); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  for (let i = 0; i < 17; i++) { const a = i * 2.4, q = Math.sqrt(i / 17), x = Math.sin(a) * 0.075 * q, z = Math.cos(a) * 0.06 * q; r.add(tube([[x * 0.4, 1.25, -0.72 + z * 0.3], [x * 0.9, 1.21, -0.86 + z * 0.6], [x * 1.5, 0.92, -0.95 + z], [x * 1.9, 0.6, -0.97 + z * 1.2], [x * 1.4, 0.28 + (i % 4) * 0.06, -1.0 + z]], [0.03, 0.04, 0.043, 0.033, 0.002], { seg: 6, steps: 16, squash: 0.6 }), B.cape, { c: mane[i % 4], glow: i % 4 === 3 ? 0.2 : 0.05, layer: Skin.hair, skin: tail }); }
  // The first stars, on her quarters and shoulders.
  for (let i = 0; i < 15; i++) { const a = 0.35 + ((i * 0.618) % 1) * 1.25, z = -0.66 + ((i * 0.381) % 1) * 0.36, k = 1 - ((z + 0.5) / 0.3) ** 2 * 0.2; r.pair(P.gem, B.hips, { c: '#e8e2ff', glow: 1.3, layer: Skin.bone, at: [Math.sin(a) * 0.217 * k, 1.1 + Math.cos(a) * 0.236 * k, z], scale: 0.011 + (i % 3) * 0.005 }); }
  tack(r, '#4e1a24', gold, '#4a2c1c');
  r.add(P.gem, B.torso, { c: '#9a80f0', glow: 0.35, layer: Skin.bone, at: [0, 0.94, 0.69], scale: [0.055, 0.08, 0.03] }); for (let i = 0; i < 4; i++) r.pair(P.spike, B.torso, { ...gold, at: [0.075 + i * 0.045, 0.915 - i * 0.004, 0.655 - i * i * 0.012], rot: [PI, 0.5 + i * 0.25, 0], scale: [0.034, 0.085, 0.012] });
  // Bridle, and a plate of iron down her face with a thorn on the brow.
  const face: [number, number, number][] = [[1.805, 0.945, 0.058], [1.725, 1.055, 0.068], [1.62, 1.142, 0.056], [1.515, 1.222, 0.036]];
  for (let i = 0; i < 3; i++) { const [y0, z0, w0] = face[i], [y1, z1, w1] = face[i + 1], pos = [-w0, y0, z0 - 0.022, 0, y0 + 0.012, z0 + 0.016, w0, y0, z0 - 0.022, -w1, y1, z1 - 0.018, 0, y1 + 0.012, z1 + 0.016, w1, y1, z1 - 0.018]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]); g.computeVertexNormals(); r.add(g, B.head, iron); }
  r.add(blade([[0, 0.022, 0.018], [0.05, 0.026, 0.016], [0.19, 0.002, 0.002]]).rotateX(-0.62), B.head, { ...iron, at: [0, 1.765, 1.025] }).add(P.gem, B.head, { ...gold, at: [0, 1.76, 1.035], scale: [0.055, 0.055, 0.035] });
  const strap = (p: V3[], w = 0.011) => r.pair(tube(p, [w], { seg: 5, steps: 10, squash: 0.5 }), B.head, lea);
  strap([[0, 1.8, 0.93], [0.075, 1.775, 0.93], [0.105, 1.68, 0.91], [0.09, 1.55, 0.99], [0.06, 1.47, 1.1]]); strap([[0, 1.545, 1.16], [0.062, 1.52, 1.11], [0.05, 1.45, 1.06], [0, 1.425, 1.04]]); r.pair(P.ring, B.head, { ...gold, at: [0.062, 1.465, 1.115], rot: [0, PI / 2, 0], scale: 0.05 });
  reins(r, [0.066, 1.455, 1.11], lea);
}

/** Half a horse and half the weather: scaled like a drake, horned, and winged with feathers the colour of a storm coming in. */
function cloudrake(r: RigBuilder) {
  const scale = '#4f6788', hide: ClayOpts = { c: scale, layer: Skin.scale }, pale: ClayOpts = { c: '#b4c6d8', layer: Skin.scale }, horn: PartOpts = { c: '#e2dccb', layer: Skin.bone }, gold: PartOpts = { c: '#c9a45a', metal: 0.95, layer: Skin.plate }, lea = { c: '#3c2c26', layer: Skin.leather };
  r.bones = WINGED; r.bound = [1.25, 2.5];
  const c = new Clay(0.033, { ...hide, k: 0.075 });
  body(c, hide, pale, { c: '#33445e', layer: Skin.scale, k: 0.03 });
  c.limb(B.skirt, [0, 1.1, 0.42], [0, 1.44, 0.66], 0.21, 0.14).limb(B.skirt, [0, 1.44, 0.66], [0, 1.67, 0.84], 0.14, 0.1).limb(B.skirt, [0, 1.06, 0.55], [0, 1.52, 0.82], 0.12, 0.07, pale);
  const tail: Weights = (_x, _y, z) => { const a = smooth(-z, 0.96, 1.26), b = smooth(-z, 1.4, 1.7); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
  r.clay(c);
  r.add(tube([[0, 1.16, -0.62], [0, 1.18, -0.84], [0, 1.08, -1.1], [0, 0.97, -1.44], [0, 0.98, -1.95]], [0.15, 0.115, 0.08, 0.055, 0.012], { seg: 11, steps: 28 }), B.cape, { ...hide, c: scale, skin: tail } as PartOpts);
  // A drake's wedge of a head on a horse's neck.
  const h = new Clay(0.02, { ...hide, k: 0.035 });
  h.ball(B.head, [0, 1.71, 0.92], [0.098, 0.09, 0.13]).limb(B.head, [0, 1.7, 0.98], [0, 1.56, 1.25], 0.078, 0.052).pair(B.head, B.head, (n, q) => h.limb(n, [q * 0.04, 1.775, 1.0], [q * 0.085, 1.78, 0.9], 0.026, 0.032, { k: 0.02 }).ball(n, [q * 0.035, 1.6, 1.265], [0.024, 0.022, 0.03], { k: 0.015 }).ball(n, [q * 0.07, 1.735, 1.0], [0.022, 0.018, 0.028], { mode: 'cut', k: 0.014 }).ball(n, [q * 0.075, 1.645, 0.93], [0.045, 0.06, 0.07]));
  h.limb(B.main, [0, 1.61, 0.98], [0, 1.5, 1.2], 0.05, 0.03, { ...pale, k: 0.014 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: '#4ac0ff', glow: 1.1, layer: Skin.bone, at: [0.069, 1.735, 1.0], scale: [0.024, 0.026, 0.04] });
  for (let i = 0; i < 4; i++) r.pair(P.cone, B.head, { c: '#efe6cc', layer: Skin.bone, at: [0.05 - i * 0.006, 1.575 - i * 0.014, 1.1 + i * 0.045], rot: [PI, 0, 0], scale: [0.013, i === 3 ? 0.05 : 0.028, 0.013] });
  r.pair(tube([[0.055, 1.79, 0.9], [0.115, 1.88, 0.76], [0.155, 1.89, 0.58], [0.14, 1.99, 0.42]], [0.034, 0.03, 0.02, 0.002], { seg: 8, steps: 16 }), B.head, horn); r.pair(tube([[0.085, 1.72, 0.88], [0.15, 1.72, 0.78], [0.18, 1.77, 0.68]], [0.022, 0.017, 0.002], { seg: 7, steps: 9 }), B.head, horn);
  // A ruff of cloud at the jaw, and a crest of it running down the neck.
  const fluff = ['#f2f7fc', '#c8d8e8', '#9fb6cc', '#dfeaf4'], tuft = (bone: B, at: V3, d: V3, up: V3, l: number, w: number, i: number, skin?: Weights) => r.add(aim(leaf(l, w, 0.16, true, 5), at, d, up), bone, { c: fluff[i % 4], layer: Skin.hair, skin });
  for (let i = 0; i < 26; i++) { const t = (i >> 1) / 12, s = i % 2 ? 1 : -1, y = mid(1.79, 1.27, t), z = mid(0.83, 0.34, t); tuft(t < 0.12 ? B.head : B.skirt, [s * 0.018, y, z], [s * 0.45, 0.35 - t * 0.2, -1], [s * 0.4, 1, 0.3], 0.26 + Math.sin(t * PI) * 0.09, 0.09, i); }
  for (let i = 0; i < 14; i++) { const a = -2.2 + (i / 13) * 4.4, s = Math.sin(a), k = Math.cos(a); tuft(B.skirt, [s * 0.105, 1.59 - k * 0.085, 0.84 + k * 0.03], [s * 0.7, -k * 0.6, -0.75], [s, -k, 0.4], 0.2, 0.085, i + 1); }
  for (let i = 0; i < 9; i++) r.add(P.spike, i < 2 ? B.hips : B.cape, { ...horn, at: [0, 1.335 - i * 0.02 - Math.max(0, i - 3) * 0.022, -0.5 - i * 0.13], rot: [-0.8, PI / 4, 0], scale: [0.036, 0.13 - i * 0.007, 0.036], skin: i < 2 ? undefined : tail });
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.5, l = 0.52 - Math.abs(i - 4) * 0.045; r.add(aim(leaf(l, 0.15, 0.06, true, 7), [Math.sin(a) * 0.03, 0.99 + (i % 2) * 0.008, -1.62], [Math.sin(a), 0.05, -Math.cos(a)], [0, 1, 0]), B.cape3, { c: i % 2 ? '#7f96b4' : '#5f789c', layer: Skin.hair }); r.add(aim(leaf(l * 0.36, 0.13, 0.08, true, 5), [Math.sin(a) * (0.03 + l * 0.68), 1.01 + l * 0.01, -1.62 - Math.cos(a) * l * 0.68], [Math.sin(a), 0.03, -Math.cos(a)], [0, 1, 0]), B.cape3, { c: '#eef6fc', layer: Skin.hair }); }
  // Three claws before and one behind, on legs feathered to the knee.
  for (const [b, x, z] of FEET) {
    for (let i = 0; i < 4; i++) { const a = [-0.55, 0, 0.55, PI][i], l = i === 3 ? 0.06 : 0.1, s = Math.sin(a), k = Math.cos(a); r.pair(tube([[x, 0.075, z - 0.02], [x + s * l * 0.7, 0.05, z + k * l * 0.7], [x + s * l * 1.25, 0.03, z + k * l * 1.25]], [0.036, 0.03, 0.02], { seg: 6, steps: 5 }), b, { c: '#33445e', layer: Skin.scale }); r.pair(tube([[x + s * l * 1.2, 0.035, z + k * l * 1.2], [x + s * l * 1.65, 0.035, z + k * l * 1.65], [x + s * l * 1.9, 0.002, z + k * l * 1.95]], [0.018, 0.014, 0.001], { seg: 5, steps: 5 }), b, horn); }
    for (let i = 0; i < 6; i++) { const a = 1.4 + (i / 5) * 3.5, s = Math.sin(a), k = Math.cos(a), back = b === B.shinL ? -0.09 : -0.035; r.pair(aim(leaf(0.19, 0.065, 0.12, true), [x + s * 0.03, 0.36, z + back + k * 0.03], [s * 0.35, -1, k * 0.4 - 0.25], [s, 0.2, k]), b, { c: fluff[(i + 2) % 4], layer: Skin.hair }); }
  }
  plumes(r, { root: [0.2, 1.2, 0.26], wrist: [0.84, 1.36, 0.34], tip: [1.62, 1.3, 0.12], len: 0.98, wide: 0.165, c: ['#34486a', '#9db6cf', '#5b7598', '#8fa8c2'], glow: 0.05, bones: [B.wingL, B.tipL] });
  tack(r, '#24485a', gold, '#5a3a24');
  r.add(P.gem, B.torso, { c: '#3aa8e0', glow: 0.4, layer: Skin.bone, at: [0, 0.94, 0.695], scale: [0.06, 0.09, 0.032] });
  const strap = (p: V3[]) => r.pair(tube(p, [0.011], { seg: 5, steps: 10, squash: 0.5 }), B.head, lea);
  strap([[0, 1.8, 0.95], [0.08, 1.785, 0.945], [0.118, 1.68, 0.93], [0.095, 1.58, 1.02], [0.07, 1.56, 1.12]]); strap([[0, 1.665, 1.15], [0.068, 1.62, 1.12], [0.055, 1.54, 1.08], [0, 1.515, 1.06]]); r.pair(P.ring, B.head, { ...gold, at: [0.074, 1.565, 1.12], rot: [0, PI / 2, 0], scale: 0.05 });
  reins(r, [0.078, 1.555, 1.115], lea);
}

const cache = new Map<string, THREE.BufferGeometry>();
const keep = (key: string, make: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) cache.set(key, (g = make())); return g; };
export const steedGeometry = (id: SteedId) => keep(id, () => { const r = new RigBuilder(); (id === 'duskmare' ? duskmare : cloudrake)(r); return r.build(); });

/** Four legs, and wings where there are any. */
export class Steed {
  rig: Rig;
  group = new THREE.Group();
  /** How far off its feet it has reared, 0 to 1. */
  rear = 0;
  /** 0 with the ground under it, 1 on the wing. */
  fly = 0;
  private phase = Math.random() * 6;
  private walk = 0;
  private clock = Math.random() * 40;
  /** Where the rider's hips go, and how far they lean back. */
  readonly seat = new THREE.Vector3();
  pitch = 0;
  constructor(readonly id: SteedId) { this.rig = new Rig(steedGeometry(id)); this.rig.mesh.scale.setScalar(SIZE); this.group.add(this.rig.mesh); this.update(0, false, false, 0); }
  /** `speed` in metres a second sets the beat of the hooves. */
  /** Counts strides, or beats of the wings in the air, so that somebody can make them heard. */
  get strides() { return this.walk < 0.3 && this.fly < 0.5 ? 0 : 1 + Math.floor((this.fly > 0.5 ? this.clock * 5.4 : this.phase) / (Math.PI * 2)); }
  update(dt: number, moving: boolean, aloft: boolean, speed: number) {
    this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, dt * 9);
    this.fly += ((aloft ? 1 : 0) - this.fly) * Math.min(1, dt * 4);
    this.clock += dt;
    this.phase += dt * (3 + speed * 1.12) * (moving ? 1 : 0.2);
    const b = this.rig.bones, { walk: w, fly: f, clock: t, rear } = this, land = 1 - f, p = this.phase, still = (1 - w) * land;
    const { sin, cos, max } = Math, set = (i: B, x: number, y = 0, z = 0) => b[i].rotation.set(x, y, z);
    // At a gallop the body rocks: hind legs drive, then the front reach. Reared up, it stands on its hind feet.
    const rock = sin(p + 0.4) * 0.075 * w * land, up = 0.72 * rear, beat = t * (f > 0.5 ? 5.4 : 3.2 + 3 * w), flap = sin(beat);
    const tip = rock - up + f * (0.02 + 0.1 * w), hop = max(0, sin(p + 1.5)) * 0.1 * w * land + f * (0.42 - cos(beat - 0.4) * 0.07);
    const oy = 1.06, oz = 0.13, c = cos(up), s = sin(up);
    b[B.hips].position.set(0, oy * c + oz * s + hop + sin(t * 1.4) * 0.006 * still, -0.55 + oz * c - oy * s);
    set(B.hips, tip, 0, 0);
    set(B.torso, -rock * 1.5, 0, 0);
    const nod = sin(t * 0.9) * 0.05 * still, toss = max(0, sin(t * 0.62) - 0.94) * 9 * still, graze = sin(t * 0.21) * 0.5 + 0.5;
    set(B.skirt, 0.16 * w * land + rock * 1.1 + nod + 0.12 * graze * still + 0.34 * rear - toss * 0.3 + f * 0.1, sin(t * 0.31) * 0.12 * still);
    set(B.head, -0.2 * w * land - rock * 0.5 - nod * 0.6 + 0.3 * rear + toss * 0.35 - f * 0.08, sin(t * 0.31 + 0.7) * 0.14 * still);
    set(B.main, 0.05 + 0.3 * rear + 0.05 * w * max(0, sin(p)));
    const leg = (a: B, k: B, q: number, hind: boolean) => {
      const lift = max(0, cos(q)), swing = -sin(q) * (hind ? 0.62 : 0.72) * w * land;
      set(a, swing + (hind ? up - f * -0.5 : -1.15 * rear + 0.4 * rear * sin(t * 9 + (a === B.armL ? 0 : 1.6)) - f * 0.95));
      set(k, lift * (hind ? 0.95 : 1.35) * w * land + (hind ? 0.1 * rear + f * 0.55 : 1.45 * rear + f * 1.35));
    };
    leg(B.legL, B.shinL, p, true); leg(B.legR, B.shinR, p - 0.7, true); leg(B.armL, B.foreL, p - 2.5, false); leg(B.armR, B.foreR, p - 3.2, false);
    // Standing, one hind foot rests.
    if (still > 0.01) { b[B.legR].rotation.x -= 0.1 * still; b[B.shinR].rotation.x += 0.24 * still; }
    const swish = sin(t * 1.1) * (0.1 + 0.1 * still), wave = (k: number) => sin(p - k) * 0.09 * w + sin(t * 1.7 - k) * 0.05;
    const drake = this.id === 'cloudrake', out = drake ? 0.22 : 0.75;
    set(B.cape, (drake ? 0.12 : 0.18) + out * max(w, f) * 0.8 + 0.3 * rear * (drake ? 0 : 1) + wave(0), swish); set(B.cape2, out * 0.5 * w + wave(0.9), swish * 1.5); set(B.cape3, out * 0.3 * w + wave(1.8), swish * 2);
    if (drake) {
      // On the ground the wings are half open and keep time with the legs. In the air they do the work.
      const late = sin(beat - 0.9), a = f * (0.1 + 0.55 * flap) + land * (0.62 + 0.13 * flap * (0.4 + w) - 0.2 * rear * flap), k = f * (0.04 + 0.5 * late) + land * (0.1 + 0.12 * late * (0.4 + w)), back = land * 0.85 + f * 0.1 * w;
      set(B.wingL, 0, back, a); set(B.wingR, 0, -back, -a); set(B.tipL, 0, back * 0.55, k); set(B.tipR, 0, -back * 0.55, -k);
    }
    const [hips, torso] = [b[B.hips], b[B.torso]];
    this.seat.set(SEAT.x, SEAT.y - HORSE[B.torso][2], SEAT.z - HORSE[B.torso][3]).applyEuler(torso.rotation).add(torso.position).applyEuler(hips.rotation).add(hips.position).multiplyScalar(SIZE);
    this.pitch = tip - rock * 1.5;
  }
  dispose() { this.group.removeFromParent(); this.rig.dispose(); }
}
/** Rears on a heavy blow: up as the arm goes back, and down with it. */
export const rearing = (k: number) => kf(k, [[0, 0], [0.38, 1], [0.52, 1], [0.7, 0], [1, 0]]);

/** Perrin Oake, who can be found by the straw on them. */
export function stablehand(r: RigBuilder) {
  const linen: ClayOpts = { c: '#b8a584', layer: Skin.cloth }, skin: ClayOpts = { c: '#b98a68', layer: Skin.flesh }, boot: ClayOpts = { c: '#3a2618', layer: Skin.leather }, vest = { c: '#4f5a3c', layer: Skin.leather }, wood: PartOpts = { c: '#8a6844', layer: Skin.leather }, straw = ['#d8b45c', '#c29a44', '#e8cc7c'];
  human(r, { torso: linen, arm: linen, fore: skin, hand: skin, leg: { c: '#5c4632', layer: Skin.leather }, shin: boot, foot: boot, bulk: 0.95, waist: 0.96 });
  shell(r, B.torso, [[1.04, 0.158, 0.13], [1.2, 0.158, 0.128], [1.36, 0.186, 0.142], [1.48, 0.15, 0.112]], 0.42, 2 * PI - 0.42, { ...vest, trim: '#8a7444' }, { inner: true, seg: 22 });
  shell(r, B.skirt, [[0.86, 0.2, 0.175], [1.04, 0.165, 0.138]], 0.55, 2 * PI - 0.55, { ...vest, skin: robeSkin }, { inner: true, seg: 20 });
  shell(r, B.shinL, [[0.4, 0.07, 0.078, -0.008, 0.149], [0.5, 0.084, 0.094, -0.004, 0.147]], -PI, PI, { c: '#54382a', layer: Skin.leather }, { inner: true, seg: 14 }, true);
  shell(r, B.foreL, [[1.09, 0.064, 0.066, 0, 0.377], [1.16, 0.07, 0.072, 0, 0.371]], -PI, PI, { c: '#c8b694', layer: Skin.cloth }, { seg: 12, sub: 1 }, true);
  belt(r, 0.17, 0.142, '#a08a58');
  head(r, { skin: '#b98a68', hair: '#5a3a1c', soft: true });
  r.add(skirt([[1.47, 0.12, 0.1], [1.53, 0.105, 0.09], [1.58, 0.075, 0.075]], 8, 0.16), B.torso, { c: '#8a3a2c' });
  // A straw hat somebody has bitten a piece out of.
  const rows = 7; for (let i = 0; i < rows; i++) { const q = i / (rows - 1), R = mid(0.1, 0.225, q); r.add(new THREE.TorusGeometry(R, 0.0135, 5, 26, i > 4 ? 5.5 : PI * 2).rotateX(PI / 2).rotateY(0.9), B.head, { c: straw[i % 3], layer: Skin.hair, at: [0, 1.868 - q * q * 0.03, -0.03], rot: [-0.3, 0, 0] }); }
  for (let i = 0; i < 6; i++) r.add(new THREE.TorusGeometry(0.105 - i * i * 0.0026, 0.0135, 5, 22).rotateX(PI / 2), B.head, { c: straw[(i + 1) % 3], layer: Skin.hair, at: [0, 1.88 + i * 0.02, -0.034 - i * 0.0065], rot: [-0.3, 0, 0] });
  r.add(new THREE.TorusGeometry(0.111, 0.014, 6, 24).rotateX(PI / 2), B.head, { c: '#8a3a2c', layer: Skin.cloth, at: [0, 1.888, -0.036], rot: [-0.3, 0, 0] });
  // Hay fork, tines up.
  r.add(tube([along(-0.8), along(0.98)], [0.016, 0.015], { seg: 7, steps: 4 }), B.main, wood); r.add(tube([along(0.94), along(1.02)], [0.024], { seg: 7, steps: 1 }), B.main, { c: '#55525a', metal: 0.9 });
  for (const x of [-0.075, 0, 0.075]) r.add(tube([along(1.0), along(1.05, x * 0.9, -0.012), along(1.2, x * 1.1, -0.02), along(1.4, x, 0.01)], [0.01, 0.01, 0.009, 0.002], { seg: 5, steps: 10 }), B.main, { c: '#77747e', metal: 0.9 });
  for (let i = 0; i < 14; i++) { const a = i * 2.4; r.add(tube([along(1.12 + (i % 5) * 0.03, Math.sin(a) * 0.03, -0.01), along(1.16 + (i % 4) * 0.04, Math.sin(a) * 0.14, Math.cos(a) * 0.09), along(1.08 + (i % 3) * 0.04, Math.sin(a) * 0.2, Math.cos(a) * 0.13)], [0.006, 0.005, 0.002], { seg: 4, steps: 5 }), B.main, { c: straw[i % 3], layer: Skin.hair }); }
  // A halter over the shoulder, coiled.
  for (let i = 0; i < 4; i++) r.add(new THREE.TorusGeometry(0.185 + i * 0.007, 0.0115, 6, 32).scale(0.82, 1.32, 1).rotateY(0.5 + i * 0.06), B.torso, { c: i % 2 ? '#a58a5a' : '#8a7048', layer: Skin.cloth, at: [0.115, 1.29 - i * 0.008, 0.015 + i * 0.004], rot: [0, 0, 0.42] });
}

// ---------------------------------------------------------------- what hovers

const both = (g: THREE.BufferGeometry) => { const h = g.clone(), i = h.index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } h.computeVertexNormals(); return [g, h]; };
const outlineOf = (p: [number, number][]) => both(new THREE.ShapeGeometry(new THREE.Shape(new THREE.SplineCurve([...p, p[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(p.length * 4)), 4));

/** A keeper of the haven's lights: a hood of wax with a flame where its face should be, a shield too big for it, and the wings of the moths that came to look. */
function warden(r: RigBuilder) {
  const wax: ClayOpts = { c: '#e4d6b2', layer: Skin.bone }, gold: PartOpts = { c: '#c49a50', metal: 0.95, layer: Skin.plate };
  const c = new Clay(0.0125, { ...wax, k: 0.03 });
  // Hood and shoulders in one pour, then the hollow for the flame.
  c.ball(0, [0, 0.2, -0.015], [0.115, 0.13, 0.12]).limb(0, [0, 0.27, -0.03], [0, 0.4, -0.1], 0.075, 0.012).ball(0, [0, 0.03, -0.01], [0.115, 0.1, 0.09]);
  c.pair(0, 0, (n, q) => { c.limb(n, [q * 0.1, 0.05, 0], [q * 0.165, -0.06, 0.075], 0.045, 0.03).limb(n, [q * 0.165, -0.06, 0.075], [q * 0.08, -0.05, 0.175], 0.032, 0.026); });
  c.ball(0, [0, 0.185, 0.085], [0.078, 0.092, 0.1], { mode: 'cut', k: 0.02 });
  r.clay(c);
  r.add(skirt([[-0.36, 0.16, 0.14, -0.03], [-0.18, 0.13, 0.115, -0.02], [-0.02, 0.1, 0.085], [0.08, 0.085, 0.075]], 9, 0.24), 0, { c: '#cfbf98', layer: Skin.bone });
  // Wax that has run and set.
  for (let i = 0; i < 13; i++) { const a = i * 0.483, s = Math.sin(a), k = Math.cos(a), l = 0.05 + ((i * 7) % 5) * 0.022; r.add(tube([[s * 0.102, 0.07, k * 0.088 - 0.01], [s * 0.128, 0.04 - l * 0.4, k * 0.112 - 0.01], [s * 0.132, 0.02 - l, k * 0.116 - 0.01]], [0.013, 0.012, 0.016], { seg: 6, steps: 6 }), 0, { c: i % 2 ? '#f2e8cc' : '#e4d6b2', layer: Skin.bone }); }
  r.add(P.ball, 0, { c: '#2a160a', at: [0, 0.185, 0.03], scale: [0.15, 0.18, 0.06] });
  r.add(lathe([[0, -0.06], [0.034, -0.03], [0.04, 0.0], [0.026, 0.05], [0.008, 0.1], [0, 0.115]]), 0, { c: '#ff8a20', glow: 0.8, layer: Skin.bone, at: [0, 0.165, 0.065] }).add(P.ball, 0, { c: '#ffd060', glow: 1.3, layer: Skin.bone, at: [0, 0.16, 0.085], scale: [0.034, 0.06, 0.034] });
  // Shield before it, taper behind the shield.
  const R = 0.145, at: V3 = [0, -0.075, 0.205];
  r.add(P.cyl, 0, { c: '#6e4a2c', layer: Skin.leather, at, rot: [PI / 2 - 0.12, 0, 0], scale: [R * 2, 0.022, R * 2] }).add(new THREE.TorusGeometry(R, 0.015, 7, 28).rotateX(-0.12), 0, { ...gold, at }).add(P.dome, 0, { ...gold, at: [0, -0.074, 0.214], rot: [PI / 2 - 0.12, 0, 0], scale: [0.09, 0.07, 0.09] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; r.add(blade([[0, 0.01, 0.006], [0.03, 0.017, 0.006], [0.1, 0.002, 0.002]]).rotateX(-PI / 2).rotateZ(a), 0, { ...gold, at: [-Math.sin(a) * 0.035, -0.074 + Math.cos(a) * 0.035, 0.219 + Math.cos(a) * 0.004] }); }
}
const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(14).map((p) => (p.x < 0 ? p.setX(0) : p)), 12);
function mothWing(r: RigBuilder) {
  const lobe = (p: [number, number][], c: string, z: number, glow = 0) => r.add(outlineOf(p), 0, { c, glow, layer: Skin.hair, at: [0, 0, z] });
  lobe([[0, 0.02], [0.14, 0.2], [0.34, 0.31], [0.44, 0.22], [0.36, 0.04], [0.16, -0.04]], '#c9b48a', 0); lobe([[0, -0.02], [0.16, -0.05], [0.27, -0.16], [0.24, -0.3], [0.12, -0.25], [0.03, -0.12]], '#a88c62', -0.004);
  lobe([[0.3, 0.265], [0.4, 0.24], [0.4, 0.14], [0.34, 0.09], [0.345, 0.18]], '#6e5238', 0.004); lobe([[0.22, 0.17], [0.27, 0.2], [0.295, 0.15], [0.25, 0.11]], '#3a2418', 0.005); lobe([[0.24, 0.16], [0.262, 0.176], [0.272, 0.152], [0.252, 0.136]], '#ffc860', 0.008, 0.9); lobe([[0.17, -0.18], [0.21, -0.17], [0.2, -0.23], [0.165, -0.225]], '#ffc860', 0.004, 0.6);
  r.add(tube([[0, 0.02, 0.004], [0.14, 0.195, 0.006], [0.34, 0.305, 0.004]], [0.011, 0.008, 0.003], { seg: 5, steps: 8 }), 0, { c: '#e8d8b0', layer: Skin.hair });
}

/** A coal that would not go out, and took offence. */
function spite(r: RigBuilder) {
  const coal: ClayOpts = { c: '#241c1e', layer: Skin.scale }, ember = '#ff6a1e', bone: PartOpts = { c: '#d8c8a0', layer: Skin.bone }, c = new Clay(0.0125, { ...coal, k: 0.026 });
  c.ball(0, [0, 0.0, 0], [0.1, 0.12, 0.09]).ball(0, [0, 0.03, 0.045], [0.07, 0.08, 0.055], { c: '#3a2622' }).ball(0, [0, 0.2, 0.03], [0.115, 0.095, 0.105]).ball(0, [0, 0.165, 0.09], [0.085, 0.05, 0.06]);
  c.pair(0, 0, (n, q) => {
    c.limb(n, [q * 0.095, 0.21, 0.0], [q * 0.27, 0.27, -0.07], 0.038, 0.006).limb(n, [q * 0.04, 0.262, 0.115], [q * 0.1, 0.285, 0.085], 0.02, 0.024);
    c.limb(n, [q * 0.09, 0.05, 0.02], [q * 0.18, -0.03, 0.06], 0.03, 0.024).limb(n, [q * 0.18, -0.03, 0.06], [q * 0.17, 0.03, 0.15], 0.025, 0.022).limb(n, [q * 0.055, -0.08, 0.0], [q * 0.1, -0.15, 0.08], 0.05, 0.03).limb(n, [q * 0.1, -0.15, 0.08], [q * 0.095, -0.25, 0.03], 0.028, 0.02).limb(n, [q * 0.095, -0.255, 0.03], [q * 0.105, -0.26, 0.09], 0.022, 0.016);
    c.ball(n, [q * 0.05, 0.228, 0.12], [0.03, 0.022, 0.03], { mode: 'cut', k: 0.012 });
  });
  c.limb(0, [-0.055, 0.155, 0.15], [0.055, 0.155, 0.15], 0.014, 0.014, { mode: 'cut', k: 0.01 });
  r.clay(c);
  r.pair(P.ball, 0, { c: '#ffd24a', glow: 2, at: [0.05, 0.228, 0.107], rot: [0, 0, 0.35], scale: [0.05, 0.03, 0.036] });
  r.add(P.ball, 0, { c: ember, glow: 1.7, layer: Skin.bone, at: [0, 0.155, 0.112], scale: [0.125, 0.034, 0.06] });
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.02; r.add(P.cone, 0, { ...bone, at: [x, 0.165, 0.146 - Math.abs(x) * 0.3], rot: [PI, 0, 0], scale: [0.012, i === 1 || i === 4 ? 0.036 : 0.02, 0.012] }); }
  // Cracks with the fire showing through.
  for (const p of [[[-0.05, 0.09], [-0.02, 0.05], [-0.04, 0.01], [0.0, -0.03]], [[0.055, 0.08], [0.03, 0.03], [0.05, -0.02]], [[0, 0.02], [0.03, -0.01], [0.015, -0.06], [0.04, -0.09]]] as [number, number][][]) r.add(tube(c.drapeOver(p, 0.001), [0.0045, 0.0075, 0.002], { seg: 5, steps: 8 }), 0, { c: ember, glow: 1.5, layer: Skin.bone });
  r.pair(tube([[0.05, 0.27, 0.05], [0.11, 0.36, 0.06], [0.1, 0.46, 0.0], [0.045, 0.49, -0.03]], [0.026, 0.021, 0.013, 0.002], { seg: 7, steps: 12 }), 0, { c: '#4a3a34', layer: Skin.bone }); r.pair(tube([[0.1, 0.46, 0.0], [0.045, 0.49, -0.03]], [0.013, 0.002], { seg: 6, steps: 3 }), 0, { c: ember, glow: 0.9, layer: Skin.bone });
  r.add(tube([[0, -0.06, -0.07], [0.02, -0.17, -0.17], [0.08, -0.2, -0.29], [0.1, -0.09, -0.36]], [0.03, 0.02, 0.013, 0.008], { seg: 6, steps: 14 }), 0, { c: '#241c1e', layer: Skin.scale }).add(lathe([[0, -0.05], [0.03, -0.02], [0.028, 0.02], [0, 0.085]]), 0, { c: ember, glow: 1.4, layer: Skin.bone, at: [0.1, -0.04, -0.365] });
  // A fork from somebody's hearth.
  r.add(tube([[-0.17, -0.2, 0.13], [-0.17, 0.3, 0.17]], [0.009], { seg: 6, steps: 2 }), 0, { c: '#5a4a44', metal: 0.9 }).add(tube([[-0.21, 0.41, 0.18], [-0.21, 0.31, 0.172], [-0.17, 0.285, 0.17], [-0.13, 0.31, 0.172], [-0.13, 0.41, 0.18]], [0.003, 0.009, 0.01, 0.009, 0.003], { seg: 6, steps: 14 }), 0, { c: '#8a5a44', glow: 0.35, metal: 0.9 }).add(P.cone, 0, { c: ember, glow: 0.8, at: [-0.17, 0.35, 0.176], scale: [0.018, 0.13, 0.018] });
}
function coalWing(r: RigBuilder) {
  const rib: PartOpts = { c: '#2c2224', layer: Skin.scale }, w: V3 = [0.17, 0.22, -0.02];
  r.add(tube([[0, 0, 0], [0.08, 0.13, -0.01], w], [0.02, 0.016, 0.012], { seg: 6, steps: 8 }), 0, rib);
  web(r, 0, [[w, [0.45, 0.2, -0.04]], [w, [0.41, 0.02, -0.04]], [w, [0.27, -0.1, -0.02]], [[0.06, 0.09, 0], [0.12, -0.12, 0]], [[0, 0.01, 0], [0.02, -0.08, 0]]], rib, { c: '#38201c', glow: 0.1, layer: Skin.leather }, 0.01);
  r.add(P.spike, 0, { c: '#d8c8a0', layer: Skin.bone, at: [0.17, 0.26, -0.02], scale: [0.022, 0.08, 0.022] });
}

const make = (draw: (r: RigBuilder) => void) => { const r = new RigBuilder(); draw(r); return r.build(); };
const SPRITES: Record<SpriteId, { body: (r: RigBuilder) => void; wing: (r: RigBuilder) => void; at: V3; /** Wing beats a second, and how far each goes. */ beat: number; sweep: number; size: number; mote: string }> = {
  warden: { body: warden, wing: mothWing, at: [0.05, 0.06, -0.1], beat: 1.5, sweep: 0.55, size: 1.08, mote: '#ffc860' },
  spite: { body: spite, wing: coalWing, at: [0.05, 0.05, -0.08], beat: 2.9, sweep: 0.8, size: 1.08, mote: '#ff5a1e' },
};
let clay: THREE.Material | null = null;
/** Something small in the air. Its wings are the second and third children. */
export function sprite(id: SpriteId) {
  const s = SPRITES[id], g = new THREE.Group(), mat = (clay ??= rigMaterial().mat), wing = keep(`${id}|wing`, () => make(s.wing)), [x, y, z] = s.at;
  const l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat);
  l.position.set(x, y, z); r.position.set(-x, y, z); r.scale.x = -1;
  g.add(new THREE.Mesh(keep(id, () => make(s.body)), mat), l, r);
  g.scale.setScalar(s.size);
  g.userData = { beat: s.beat * PI * 2, sweep: s.sweep, mote: s.mote, side: -2.3 };
  return g;
}

// ---------------------------------------------------------------- their pictures

/** Head and neck alone, for the token that calls something to ride. */
function bust(g: THREE.BufferGeometry) {
  const own = new Set<number>([B.skirt, B.head, B.main, B.off]), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, held = (i: number) => { let w = 0; for (let k = 0; k < 4; k++) if (own.has(si.getComponent(i, k))) w += sw.getComponent(i, k); return w > 0.4 && g.attributes.position.getZ(i) > 0.42; };
  const out = g.clone(), ix = g.index!, idx: number[] = [];
  for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if (held(a) && held(b) && held(c)) idx.push(a, b, c); }
  const map = new Map<number, number>(), order: number[] = [];
  for (const i of idx) if (!map.has(i)) { map.set(i, order.length); order.push(i); }
  for (const [name, at] of Object.entries(g.attributes)) { const n = at.itemSize, src = at.array, to = new (src.constructor as Float32ArrayConstructor)(order.length * n); order.forEach((i, k) => { for (let c = 0; c < n; c++) to[k * n + c] = src[i * n + c]; }); out.setAttribute(name, new THREE.BufferAttribute(to, n)); }
  return out.setIndex(idx.map((i) => map.get(i)!));
}
/** What lies on the ground or in a bag: the small ones whole, the large ones from the shoulders up. */
export function mateGeometry(id: MateId) {
  if (isSteed(id)) return bust(steedGeometry(id));
  const s = SPRITES[id], wing = make(s.wing), l = wing.clone().rotateY(0.3).translate(...s.at), r = wing.clone().scale(-1, 1, 1).rotateY(-0.3).translate(-s.at[0], s.at[1], s.at[2]), i = r.index!;
  for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  return mergeGeometries([make(s.body), l, r]);
}
