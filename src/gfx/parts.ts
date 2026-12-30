import * as THREE from 'three';
import { B, P, type PartOpts, type RigBuilder, type Weights } from './rig';
import { Clay, blade, detail, drape, plate, tube, type ClayOpts, type PlateOpts, type Ring, type V3 } from './sculpt';
import { Skin } from './surfaces';

/** What heroes, townsfolk and monsters are all put together from: bodies, faces, capes and armour. */

export interface Tier { main: string; trim: string; cloth: string; metal: number; layer: Skin }
/** One palette per gear tier: worn leather, bone and steel, cinder bronze, dreadsteel, wyrm crimson, tomb bronze, tideglass, sun gold, star porcelain. */
export const TIERS: Tier[] = [
  { main: '#6b4c33', trim: '#9a8468', cloth: '#57493a', metal: 0.06, layer: Skin.leather },
  { main: '#a7a59c', trim: '#d8c79c', cloth: '#4d4a40', metal: 0.86, layer: Skin.plate },
  { main: '#96603e', trim: '#efb060', cloth: '#5d2a1c', metal: 0.88, layer: Skin.plate },
  { main: '#4a5a88', trim: '#b9c9f2', cloth: '#22283f', metal: 0.92, layer: Skin.plate },
  { main: '#8c1a30', trim: '#f6c062', cloth: '#33101a', metal: 0.92, layer: Skin.plate },
  { main: '#2c5546', trim: '#d9b052', cloth: '#14231d', metal: 0.92, layer: Skin.plate },
  { main: '#1c6a8a', trim: '#cdebf0', cloth: '#0d2a3b', metal: 0.94, layer: Skin.plate },
  { main: '#c07a1e', trim: '#ffe9ae', cloth: '#5b1c12', metal: 0.95, layer: Skin.plate },
  { main: '#c9cee6', trim: '#8a62e8', cloth: '#231a4a', metal: 0.72, layer: Skin.plate },
];
/** The stone set into the pieces of each tier. */
export const GEMS = ['#c08a4a', '#8dffb4', '#ff8a2a', '#6a98ff', '#ff3a4a', '#38f59a', '#3ad4ff', '#ffc436', '#c49aff'];
export const FLESH = '#bd937a', BELT = '#3a281b', HAND: V3 = [-0.39, 0.86, 0.04];
export const PI = Math.PI;

export type Look = Pick<PartOpts, 'c' | 'metal' | 'slot' | 'layer' | 'skin' | 'glow'> & { trim?: string };
/** Adds a plate with a rolled rim in the trim colour. */
export function shell(r: RigBuilder, bone: B, rings: Ring[], a0: number, a1: number, m: Look, o: PlateOpts = {}, both = false) {
  const { trim, ...body } = m, p = plate(rings, a0, a1, { rim: trim ? 0.009 : 0, ...o });
  const put = (g: THREE.BufferGeometry | THREE.BufferGeometry[], opt: PartOpts) => (both ? r.pair(g, bone, opt) : r.add(g, bone, opt));
  put(p.parts, body);
  if (p.rim) put(p.rim, { ...body, c: trim!, metal: Math.max(0.75, m.metal ?? 0), layer: Skin.plate });
}
export const lathe = (pts: [number, number][], seg = 20) => {
  // An outline drawn from the top down would come out inside out.
  let v = 0; for (let i = 1; i < pts.length; i++) v += (pts[i][0] + pts[i - 1][0]) ** 2 * (pts[i][1] - pts[i - 1][1]);
  return new THREE.LatheGeometry((v < 0 ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y)), seg);
};
export const mid = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = THREE.MathUtils.smoothstep;

/** Cape cloth follows three bones, so it swings like a chain. */
export const capeSkin: Weights = (_x, y) => { const a = 1 - smooth(y, 0.92, 1.24), b = 1 - smooth(y, 0.5, 0.84); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
/** Robes hang from the hips and are pushed along by the legs inside them. */
export const robeSkin: Weights = (x, y) => { const k = (1 - smooth(y, 0.35, 1.02)) * 0.68, l = smooth(x, -0.2, 0.2); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };

export function cape(r: RigBuilder, c: string, o: { w0?: number; w1?: number; len?: number; y?: number; z?: number; tatter?: number; trim?: string; x?: number; folds?: number; /** How far the edges come forward over the shoulders. */ wrap?: number } = {}) {
  const cols = detail.low ? 10 : 18, rows = detail.low ? 7 : 11, sheet = drape(o.w0 ?? 0.5, o.w1 ?? 0.86, o.len ?? 1.26, 0.13, { folds: o.folds ?? 5, wrap: o.wrap ?? 0.26, tatter: o.tatter, cols, rows }), at: V3 = [o.x ?? 0, o.y ?? 1.53, o.z ?? -0.215];
  r.add(sheet, B.cape, { c, layer: Skin.cloth, at, skin: capeSkin });
  if (!o.trim) return;
  // A cord sewn along both edges and the hem.
  const p = sheet[0].attributes.position, v = (row: number, col: number): V3 => { const i = row * (cols + 1) + col; return [p.getX(i), p.getY(i), p.getZ(i) - 0.006]; };
  const edge = [...Array.from({ length: rows }, (_, i) => v(i, 0)), ...Array.from({ length: cols + 1 }, (_, i) => v(rows, i)), ...Array.from({ length: rows }, (_, i) => v(rows - 1 - i, cols))];
  r.add(tube(edge, [0.013], { seg: 5, steps: edge.length * 2 }), B.cape, { c: o.trim, metal: 0.85, layer: Skin.plate, at, skin: capeSkin });
}

// ---------------------------------------------------------------- bodies

export interface Body { torso: ClayOpts; arm: ClayOpts; fore: ClayOpts; hand: ClayOpts; leg: ClayOpts; shin: ClayOpts; foot: ClayOpts; bulk?: number; waist?: number }

/** A heroic figure of about eight heads. Every muscle is a soft shape blended into the next. */
export function human(r: RigBuilder, o: Body) {
  const b = o.bulk ?? 1, w = o.waist ?? 1, c = new Clay(0.0245, { c: '#888', k: 0.045 });
  const { torso: t, arm: a, fore: f, hand: h, leg: l, shin: s, foot: x } = o;
  c.ball(B.hips, [0, 0.985, -0.005], [0.155 * w, 0.105, 0.108], l).ball(B.torso, [0, 1.13, 0.004], [0.138 * w * b, 0.13, 0.098 * b], t);
  c.ball(B.torso, [0, 1.33, -0.005], [0.178 * b, 0.19, 0.118 * b], { ...t, k: 0.07 });
  c.limb(B.torso, [0, 1.5, -0.01], [0, 1.62, 0.006], 0.066, 0.055, { ...t, k: 0.05 });
  c.pair(B.torso, B.torso, (n, q) => {
    c.ball(n, [q * 0.08, 1.385, 0.072 * b], [0.09 * b, 0.068, 0.052], t).ball(n, [q * 0.11, 1.33, -0.075], [0.08 * b, 0.13, 0.05], t);
    c.limb(n, [q * 0.03, 1.545, -0.03], [q * 0.215 * b, 1.475, -0.015], 0.05, 0.062, t);
  });
  c.pair(B.armL, B.armR, (n, q) => {
    c.ball(n, [q * 0.292, 1.458, 0], [0.074 * b, 0.086 * b, 0.08 * b], a).limb(n, [q * 0.312, 1.42, 0], [q * 0.366, 1.18, 0], 0.057 * b, 0.044 * b, a);
    c.ball(n, [q * 0.338, 1.335, 0.018], [0.049 * b, 0.088, 0.055 * b], a);
  });
  c.pair(B.foreL, B.foreR, (n, q) => {
    c.limb(n, [q * 0.369, 1.175, -0.002], [q * 0.39, 0.93, 0.008], 0.046 * b, 0.031 * b, f).ball(n, [q * 0.379, 1.095, 0.004], [0.047 * b, 0.082, 0.05 * b], f);
    // A closed fist, wrapped around whatever runs along z.
    c.ball(n, [q * 0.392, 0.872, 0.03], [0.03, 0.045, 0.046], { ...h, k: 0.02 });
    for (let i = 0; i < 4; i++) c.limb(n, [q * 0.413, 0.868, -0.004 + i * 0.024], [q * 0.392, 0.829, 0.0 + i * 0.023], 0.0155, 0.0135, { ...h, k: 0.008 });
    c.limb(n, [q * 0.366, 0.892, 0.052], [q * 0.383, 0.85, 0.086], 0.016, 0.013, { ...h, k: 0.01 });
  });
  c.pair(B.legL, B.legR, (n, q) => {
    c.limb(n, [q * 0.103, 0.94, -0.002], [q * 0.143, 0.55, 0.002], 0.09 * b, 0.055 * b, l).ball(n, [q * 0.125, 0.76, 0.024], [0.068 * b, 0.15, 0.068 * b], l).ball(n, [q * 0.08, 0.93, -0.058], [0.08, 0.09, 0.07], l);
  });
  c.pair(B.shinL, B.shinR, (n, q) => {
    c.limb(n, [q * 0.145, 0.535, 0.004], [q * 0.152, 0.1, -0.012], 0.054 * b, 0.037 * b, s).ball(n, [q * 0.151, 0.385, -0.034], [0.046 * b, 0.11, 0.05 * b], s).ball(n, [q * 0.145, 0.53, 0.03], [0.036, 0.042, 0.03], s);
    c.limb(n, [q * 0.153, 0.052, -0.045], [q * 0.162, 0.04, 0.13], 0.046, 0.034, { ...x, k: 0.03 }).ball(n, [q * 0.163, 0.034, 0.12], [0.046, 0.032, 0.07], x);
    c.limb(n, [q * 0.152, 0.16, -0.012], [q * 0.152, 0.07, -0.01], 0.044, 0.05, x);
  });
  r.clay(c);
}

export interface Face { skin?: string; hair?: string; beard?: number; long?: boolean; bald?: boolean; eyes?: string; soft?: boolean }
export function head(r: RigBuilder, o: Face) {
  const skin = o.skin ?? FLESH, c = new Clay(0.0112, { c: skin, layer: Skin.flesh, k: 0.022 }), lip = '#8a4a3c', jaw = o.soft ? 0.88 : 1;
  c.ball(B.head, [0, 1.802, -0.012], [0.079, 0.097, 0.098]).ball(B.head, [0, 1.742, 0.026], [0.06 * jaw, 0.078, 0.064]).limb(B.head, [0, 1.58, -0.012], [0, 1.72, -0.01], 0.056 * jaw, 0.05 * jaw);
  c.ball(B.head, [0, 1.682, 0.066], [0.026 * jaw, 0.021, 0.022]).pair(B.head, B.head, (n, q) => {
    c.ball(n, [q * 0.046, 1.756, 0.058], [0.024, 0.019, 0.024]).limb(n, [q * 0.054, 1.712, 0.012], [q * 0.02, 1.682, 0.06], 0.02 * jaw, 0.018 * jaw);
    c.ball(n, [q * 0.082, 1.764, -0.006], [0.011, 0.029, 0.018], { k: 0.01 });
    c.ball(n, [q * 0.033, 1.777, 0.097], [0.0225, 0.0135, 0.016], { mode: 'cut', k: 0.012 });
  });
  c.limb(B.head, [-0.046, 1.793, 0.077], [0.046, 1.793, 0.077], 0.0125, 0.0125, { k: 0.016 });
  // Heavy upper lids keep the eyes from staring.
  for (const q of [-1, 1]) c.limb(B.head, [q * 0.019, 1.7835, 0.0855], [q * 0.047, 1.782, 0.0775], 0.0058, 0.0055, { k: 0.004 }).limb(B.head, [q * 0.02, 1.769, 0.0845], [q * 0.045, 1.7695, 0.078], 0.0045, 0.004, { k: 0.005 });
  c.limb(B.head, [0, 1.786, 0.09], [0, 1.75, 0.111], 0.0085, 0.0125, { k: 0.012 }).ball(B.head, [0, 1.744, 0.1], [0.018, 0.009, 0.013], { k: 0.008 });
  c.ball(B.head, [0, 1.7215, 0.087], [0.023, 0.0065, 0.013], { c: lip, k: 0.006 }).ball(B.head, [0, 1.7085, 0.086], [0.02, 0.0075, 0.012], { c: lip, k: 0.006 });
  c.limb(B.head, [-0.024, 1.715, 0.1], [0.024, 1.715, 0.1], 0.003, 0.003, { mode: 'cut', k: 0.006 });
  const hair: ClayOpts = { c: o.hair ?? '#3a281b', layer: Skin.hair, k: 0.016 };
  if (o.bald) c.ball(B.head, [0, 1.8, 0.05], 0.09, { mode: 'paint', c: skin });
  else {
    c.ball(B.head, [0, 1.829, -0.03], [0.089, 0.088, 0.1], hair).ball(B.head, [0, 1.775, -0.06], [0.082, 0.082, 0.066], hair);
    for (let i = 0; i < 9; i++) { const a = -1.25 + i * 0.3125, q = Math.sin(a), z = -Math.cos(a) * 0.075 - 0.02, end = o.long ? 1.6 - Math.cos(a) * 0.06 : 1.7; c.limb(B.head, [q * 0.076, 1.83, z], [q * 0.088, end, z - 0.012], 0.024, 0.011, hair); }
    // Combed back from the brow.
    for (let i = 0; i < 7; i++) { const q = -0.057 + i * 0.019; c.limb(B.head, [q, 1.868 - Math.abs(q) * 0.5, 0.068 - Math.abs(q) * 0.35], [q * 1.25, 1.9 - Math.abs(q) * 0.4, -0.01], 0.0085, 0.016, { ...hair, k: 0.008 }); }
  }
  for (const q of [-1, 1]) c.limb(B.head, [q * 0.017, 1.796, 0.094], [q * 0.05, 1.8, 0.079], 0.0055, 0.004, { ...hair, k: 0.004 });
  if (o.beard) {
    const n = 11, len = o.beard;
    for (let i = 0; i < n; i++) { const a = ((i / (n - 1)) * 2 - 1) * 1.35, q = Math.sin(a), z = Math.cos(a) * 0.058 + 0.022; c.limb(B.head, [q * 0.062, 1.722 - Math.cos(a) * 0.028, z], [q * 0.044, 1.70 - len * (0.35 + 0.65 * Math.cos(a)), z + 0.018 + len * 0.1], 0.019, 0.007, { ...hair, k: 0.012 }); }
    for (const q of [-1, 1]) c.limb(B.head, [q * 0.006, 1.7315, 0.103], [q * 0.036, 1.716, 0.084], 0.0085, 0.006, { ...hair, k: 0.006 });
  }
  r.clay(c);
  const eye = new THREE.SphereGeometry(1, 10, 8);
  r.pair(eye, B.head, { c: o.eyes ? '#1a1014' : '#9c9288', layer: Skin.bone, at: [0.0325, 1.776, 0.0745], scale: 0.0128 });
  r.pair(eye, B.head, { c: o.eyes ?? '#2c2018', glow: o.eyes ? 1.6 : 0, layer: Skin.bone, at: [0.032, 1.7755, 0.0835], scale: o.eyes ? [0.0085, 0.006, 0.005] : [0.0066, 0.0066, 0.0048] });
}

// ---------------------------------------------------------------- weapons

export const along = (z: number, x = 0, y = 0): V3 => [HAND[0] + x, HAND[1] + y, HAND[2] + z];

// ---------------------------------------------------------------- armour

/** Belt, buckle and pouches, which hide the seam between coat and trousers. */
export function belt(r: RigBuilder, w: number, d: number, trim: string, y = 1.055) {
  shell(r, B.hips, [[y - 0.032, w, d], [y + 0.032, w * 0.985, d * 0.985]], -PI, PI, { c: BELT, layer: Skin.leather }, { rim: 0 });
  r.add(new THREE.TorusGeometry(0.034, 0.008, 6, 4).rotateZ(PI / 4), B.hips, { c: trim, metal: 0.9, at: [0, y, d + 0.006], scale: [1.15, 1, 1] });
  r.add(P.ball, B.hips, { c: '#4a3322', layer: Skin.leather, at: [w * 0.82, y - 0.055, d * 0.55], rot: [0, 0.9, 0], scale: [0.1, 0.12, 0.065] });
}

/** Overlapping shoulder plates. */
export function pauldrons(r: RigBuilder, m: Look, size: number, lames: number, o: { y?: number; x?: number; one?: boolean } = {}) {
  const x = o.x ?? 0.298, y = o.y ?? 1.47;
  for (let i = lames - 1; i >= 0; i--) {
    const d = i * 0.052 * size, s = size * (1 - i * 0.055);
    const rings: Ring[] = i ? [[y - 0.035 * size - d, 0.128 * s, 0.13 * s, 0, x + 0.02 + i * 0.008], [y + 0.03 * size - d, 0.116 * s, 0.12 * s, 0, x + 0.012 + i * 0.008]]
      : [[y - 0.02 * size, 0.137 * s, 0.14 * s, 0, x + 0.012], [y + 0.055 * size, 0.122 * s, 0.126 * s, 0, x + 0.004], [y + 0.105 * size, 0.078 * s, 0.085 * s, 0, x - 0.012], [y + 0.124 * size, 0.012, 0.012, 0, x - 0.022]];
    shell(r, B.armL, rings, -0.75, PI + 0.75, m, { inner: true, seg: 14, keel: 0 }, !o.one);
  }
}

/** Shin plates and knee cops. */
export function greaves(r: RigBuilder, m: Look, k = 1) {
  shell(r, B.shinL, [[0.1, 0.053 * k, 0.057 * k, -0.008, 0.152], [0.22, 0.056 * k, 0.062 * k, -0.008, 0.152], [0.38, 0.07 * k, 0.082 * k, -0.012, 0.15], [0.49, 0.068 * k, 0.076 * k, 0, 0.147]], -PI, PI, m, { keel: 0.09, seg: 14 }, true);
  shell(r, B.shinL, [[0.468, 0.066 * k, 0.078 * k, 0.004, 0.147], [0.545, 0.076 * k, 0.092 * k, 0.006, 0.145], [0.615, 0.058 * k, 0.066 * k, 0.004, 0.142]], -1.75, 1.75, m, { keel: 0.2, inner: true }, true);
}
/** Plates along the front and outside of the thighs. */
export const cuisses = (r: RigBuilder, m: Look, k = 1) =>
  shell(r, B.legL, [[0.6, 0.076 * k, 0.082 * k, 0.004, 0.139], [0.74, 0.088 * k, 0.098 * k, 0.008, 0.128], [0.88, 0.094 * k, 0.106 * k, 0.004, 0.118]], -2.1, 2.1, m, { keel: 0.06, inner: true }, true);
/** Forearm plates, gauntlet cuffs and elbow cops, with a small wing on the outside of the elbow when `full`. */
export function vambraces(r: RigBuilder, m: Look, k = 1, full = true) {
  shell(r, B.foreL, [[0.925, 0.042 * k, 0.044 * k, 0.008, 0.39], [1.0, 0.047 * k, 0.05 * k, 0.005, 0.385], [1.1, 0.061 * k, 0.064 * k, 0.002, 0.377], [1.145, 0.063 * k, 0.066 * k, 0, 0.373]], -PI, PI, m, { seg: 12 }, true);
  shell(r, B.foreL, [[0.895, 0.046 * k, 0.05 * k, 0.018, 0.392], [0.965, 0.066 * k, 0.07 * k, 0.012, 0.387]], -PI, PI, m, { seg: 12, sub: 1, inner: true }, true);
  r.pair(P.ball, B.foreL, { ...m, c: m.c, at: [0.374, 1.175, -0.012], scale: [0.128 * k, 0.118 * k, 0.135 * k] });
  if (full) shell(r, B.foreL, [[1.115, 0.05, 0.075, -0.01, 0.41], [1.175, 0.066, 0.098, -0.014, 0.4], [1.235, 0.048, 0.07, -0.01, 0.395]], 0.35, PI - 0.35, m, { inner: true, seg: 8 }, true);
}
/** Spines that rise from the back of the hand and the shin on the higher sets. */
export function spines(r: RigBuilder, tier: number, m: Look, arm: boolean, leg: boolean) {
  const o = { ...m, c: m.trim!, trim: undefined, metal: 0.92, layer: Skin.plate };
  for (let i = 0; i < Math.min(4, tier - 2); i++) {
    if (arm) r.pair(tube([[0.425, 1.03 + i * 0.045, -0.01], [0.468, 1.075 + i * 0.05, -0.035], [0.487, 1.15 + i * 0.052 + tier * 0.006, -0.075]], [0.017, 0.012, 0.002], { seg: 5, steps: 6 }), B.foreL, o);
    if (leg) r.pair(tube([[0.2, 0.42 + i * 0.055, -0.01], [0.238, 0.47 + i * 0.058, -0.03], [0.25, 0.55 + i * 0.06, -0.07]], [0.018, 0.012, 0.002], { seg: 5, steps: 6 }), B.shinL, o);
  }
}

export function sabatons(r: RigBuilder, m: Look, k = 1) {
  for (let i = 0; i < 4; i++) shell(r, B.shinL, [[0.015, 0.051 * k, 0.045, 0.02 + i * 0.034, 0.16], [0.052 - i * 0.004, 0.046 * k, 0.04, 0.014 + i * 0.034, 0.16], [0.082 - i * 0.011, 0.018, 0.018, 0.0 + i * 0.034, 0.16]], -1.9, 1.9, { ...m, trim: undefined }, { seg: 8, rim: 0 }, true);
}

/** Closed helms: a skull bowl, a visor with a slit, and a crest that grows with the tier. */
export function greathelm(r: RigBuilder, h: number, m: Look, k: { trim: string }) {
  const trim = { ...m, c: k.trim, trim: undefined, layer: Skin.plate };
  r.add(P.ball, B.head, { c: '#050406', at: [0, 1.765, 0.0], scale: [0.19, 0.23, 0.2] });
  shell(r, B.head, [[1.775, 0.111, 0.124, -0.008], [1.84, 0.11, 0.123, -0.01], [1.905, 0.08, 0.09, -0.014], [1.938, 0.008, 0.008, -0.018]], -PI, PI, m, { seg: 22, keel: 0.03 });
  shell(r, B.head, [[1.615, 0.098, 0.1, -0.012], [1.68, 0.103, 0.114, -0.01], [1.79, 0.112, 0.125, -0.008]], 0.98, 2 * PI - 0.98, m, { seg: 20 });
  // Visor: two cheek plates meeting in a prow, with breaths punched through.
  shell(r, B.head, [[1.632, 0.082, 0.1, 0.006], [1.69, 0.1, 0.126, 0.006], [1.752, 0.112, 0.133, -0.002]], -1.12, 1.12, m, { keel: 0.24, seg: 14, inner: true });
  shell(r, B.head, [[1.782, 0.115, 0.131, -0.005], [1.812, 0.113, 0.13, -0.007]], -1.25, 1.25, { ...trim, trim: undefined }, { keel: 0.14, seg: 14, rim: 0.007 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) r.add(P.ball, B.head, { c: '#050406', at: [s * (0.032 + (i % 3) * 0.017), 1.715 - Math.floor(i / 3) * 0.024, 0.143 - (i % 3) * 0.0135], scale: [0.007, 0.013, 0.01] });
  if (h >= 4) r.pair(P.ball, B.head, { c: h === 4 ? '#7ab4ff' : h === 5 ? '#ff5a3a' : GEMS[h - 1], glow: 1.3, at: [0.037, 1.768, 0.092], scale: [0.026, 0.012, 0.014] });
  if (h === 2) r.add(tube([[0, 1.81, 0.128], [0, 1.925, 0.05], [0, 1.955, -0.03], [0, 1.88, -0.122], [0, 1.72, -0.128]], [0.008, 0.013, 0.013, 0.008], { seg: 6, steps: 16 }), B.head, trim);
  if (h === 3) {
    r.add(tube([[0, 1.9, 0.09], [0, 1.985, 0.02], [0, 1.985, -0.08], [0, 1.88, -0.155]], [0.009, 0.034, 0.036, 0.006], { seg: 8, steps: 14, squash: 1 }), B.head, { ...trim, c: '#8a2a18', metal: 0, layer: Skin.hair });
    r.pair(tube([[0.1, 1.83, 0.04], [0.155, 1.88, -0.02], [0.17, 1.96, -0.09]], [0.024, 0.016, 0.002], { seg: 6, squash: 0.5 }), B.head, trim);
  }
  if (h > 5) return crest(r, h, trim, GEMS[h - 1]);
  if (h >= 4) {
    const e = h - 4;
    r.pair(tube([[0.088, 1.86, 0.02], [0.17, 1.9, 0.02], [0.225 + e * 0.02, 1.99, 0.0], [0.205 + e * 0.05, 2.12 + e * 0.07, -0.05 - e * 0.03]], [0.031, 0.027, 0.018, 0.002], { seg: 8, steps: 12 }), B.head, trim);
    r.add(tube([[0, 1.82, 0.13], [0, 1.94, 0.07], [0, 2.0 + e * 0.05, -0.05]], [0.012, 0.018, 0.002], { seg: 6, squash: 1.8 }), B.head, trim);
    if (e) for (const s of [-1, 1]) r.add(tube([[s * 0.05, 1.9, 0.07], [s * 0.075, 1.985, 0.03], [s * 0.08, 2.06, -0.03]], [0.014, 0.011, 0.002], { seg: 5 }), B.head, trim);
  }
}

/** A fin: spines from root to tip with a thin skin stretched between them. */
export function web(r: RigBuilder, bone: B, ribs: [V3, V3][], spine: PartOpts, skin: PartOpts, w = 0.011, both = false) {
  const put = (g: THREE.BufferGeometry | THREE.BufferGeometry[], o: PartOpts) => (both ? r.pair(g, bone, o) : r.add(g, bone, o)), pos: number[] = [], idx: number[] = [], n = ribs.length;
  for (const [a, b] of ribs) put(tube([a, b], [w, w * 0.2], { seg: 5, steps: 2 }), spine);
  // Three points along each spine, the outer edge drawn in between them so that it hangs like a sail.
  const at = ([a, b]: [V3, V3], t: number) => a.map((v, i) => mid(v, b[i], t));
  ribs.forEach((s, i) => {
    pos.push(...at(s, 0), ...at(s, 0.5), ...at(s, 0.97));
    if (i === n - 1) return;
    const e = ribs[i + 1], half: [V3, V3] = [at([s[0], e[0]], 0.5) as V3, at([s[1], e[1]], 0.5) as V3];
    pos.push(...at(half, 0), ...at(half, 0.42), ...at(half, 0.8));
  });
  for (let i = 0; i < n * 2 - 2; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  const k = pos.length / 3, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3));
  g.setIndex([...idx, ...idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]] + k)]);
  g.computeVertexNormals();
  put(g, skin);
}

/** Slivers of a star: they hang in the air by whatever they belong to, touching nothing. */
export const sliver = (r: RigBuilder, bone: B, at: V3, l: number, tilt: number, c: string, slot = 0, pair = false, glow = 1.15) => { const o: PartOpts = { c, glow, slot, layer: Skin.bone, at, rot: [0, 0.4, tilt], scale: [l * 0.26, l, l * 0.2] }; if (pair) r.pair(P.gem, bone, o); else r.add(P.gem, bone, o); };
/** What the last four sets wear on the head: a barrow king's crown, the fins of the deep, the rays of the sun, a broken star. */
export function crest(r: RigBuilder, h: number, trim: PartOpts, gem: string) {
  if (h === 6) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 3.6, l = 0.19 - Math.abs(i - 4) * 0.018 + (i % 2 ? 0 : 0.05);
      r.add(tube([[Math.sin(a) * 0.108, 1.87, Math.cos(a) * 0.118 - 0.012], [Math.sin(a) * 0.13, 1.88 + l * 0.6, Math.cos(a) * 0.138 - 0.012], [Math.sin(a) * 0.118, 1.88 + l, Math.cos(a) * 0.126 - 0.012]], [0.02, 0.015, 0.002], { seg: 5, steps: 6, squash: 0.45 }), B.head, trim);
    }
    r.add(P.gem, B.head, { c: gem, glow: 1, slot: 2, at: [0, 1.905, 0.142], scale: [0.034, 0.056, 0.024] });
  } else if (h === 7) {
    // A sail down the middle and one swept back from each temple, thin enough to let the light through.
    const fin = (x: number, y: number, z: number, n: number, len: number, lean: number) => web(r, B.head, Array.from({ length: n }, (_, i): [V3, V3] => {
      const a: V3 = [x + lean * 0.02, y + Math.cos((i / (n - 1)) * 2.1 - 0.5) * 0.1, z - i * (0.2 / n)], l = len * (1 - Math.abs(i - 1.6) * 0.13);
      return [a, [a[0] + lean * l * 0.75, a[1] + l * (lean ? 0.55 : 0.95), a[2] - l * 0.5]];
    }), trim, { c: '#2a9ab8', glow: 0.16, slot: 2, layer: Skin.scale });
    fin(0, 1.86, 0.06, 6, 0.25, 0); fin(0.095, 1.8, 0.02, 5, 0.27, 1); fin(-0.095, 1.8, 0.02, 5, 0.27, -1);
    r.add(P.gem, B.head, { c: gem, glow: 1, slot: 2, at: [0, 1.88, 0.138], scale: [0.032, 0.05, 0.024] });
  } else if (h === 9) {
    // Two long horns of porcelain sweep back, and the pieces of a halo float between them.
    r.pair(tube([[0.09, 1.86, 0.05], [0.16, 1.94, -0.03], [0.2, 2.07, -0.12], [0.17, 2.24, -0.16]], [0.03, 0.027, 0.018, 0.002], { seg: 7, steps: 12, squash: 0.6 }), B.head, { ...trim, c: '#dfe3f4', metal: 0.7 });
    r.pair(tube([[0.1, 1.81, 0.04], [0.17, 1.83, -0.06], [0.21, 1.9, -0.15]], [0.022, 0.017, 0.002], { seg: 6, steps: 8, squash: 0.6 }), B.head, trim);
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.5; sliver(r, B.head, [Math.sin(a) * 0.2, 1.93 + Math.cos(a) * 0.2, -0.14], 0.13 - Math.abs(i - 3) * 0.014, -a, gem, 2); }
    r.add(P.gem, B.head, { c: gem, glow: 1.3, slot: 2, at: [0, 1.9, 0.135], scale: [0.04, 0.1, 0.026] });
  } else {
    // A half disc stands behind the brow and throws out its rays.
    r.add(new THREE.TorusGeometry(0.155, 0.011, 6, 26, Math.PI), B.head, { ...trim, at: [0, 1.85, -0.07] });
    for (let i = 0; i < 11; i++) {
      const a = (i / 10) * Math.PI, l = i % 2 ? 0.1 : 0.19 - Math.abs(i - 5) * 0.008, c = Math.cos(a), s = Math.sin(a);
      r.add(blade([[0, 0.019, 0.006], [l * 0.4, 0.016, 0.005], [l, 0.002, 0.001]]).rotateZ(PI / 2).rotateX(-PI / 2).rotateZ(a - PI / 2), B.head, { ...trim, at: [c * 0.16, 1.85 + s * 0.16, -0.07] });
    }
    r.add(P.ball, B.head, { c: gem, glow: 0.9, slot: 2, layer: Skin.bone, at: [0, 1.9, 0.128], scale: [0.06, 0.06, 0.03] });
  }
}
/** The same three ideas on the shoulders. */
export function mantle(r: RigBuilder, tier: number, trim: PartOpts, gem: string, x = 0.35, y = 1.58, one = false) {
  const put = (g: THREE.BufferGeometry | THREE.BufferGeometry[], o: PartOpts) => (one ? r.add(g, B.armL, o) : r.pair(g, B.armL, o));
  if (tier === 9) {
    for (let i = 0; i < 3; i++) put(tube([[x - 0.02 + i * 0.05, y + 0.01 - i * 0.025, 0.05 - i * 0.05], [x + 0.03 + i * 0.075, y + 0.1 - i * 0.03, 0.02 - i * 0.06], [x + 0.03 + i * 0.1, y + 0.21 - i * 0.05, -0.04 - i * 0.07]], [0.034, 0.024, 0.002], { seg: 5, steps: 7, squash: 0.4 }), i ? trim : { ...trim, c: '#dfe3f4', metal: 0.7 });
    for (let i = 0; i < 3; i++) put(P.gem, { c: gem, glow: 1.15, slot: trim.slot, layer: Skin.bone, at: [x + 0.1 + i * 0.07, y + 0.27 - i * 0.09, -0.02 - i * 0.05], rot: [0, 0.4, -0.35 - i * 0.35], scale: [0.036, 0.15 - i * 0.025, 0.03] });
  } else if (tier === 6) for (let i = 0; i < 4; i++) put(tube([[x - 0.05 + i * 0.052, y + 0.02 - i * 0.02, 0.03], [x - 0.03 + i * 0.07, y + 0.14 - i * 0.02, 0.0], [x - 0.045 + i * 0.085, y + 0.27 - i * 0.045, -0.03]], [0.03, 0.022, 0.002], { seg: 5, steps: 6, squash: 0.5 }), trim);
  else if (tier === 7) for (let i = 0; i < 5; i++) put(tube([[x + 0.03, y + 0.02 - i * 0.01, 0.07 - i * 0.042], [x + 0.13 + i * 0.012, y + 0.1 - i * 0.012, 0.02 - i * 0.06], [x + 0.2 + i * 0.018, y + 0.24 - i * 0.03, -0.06 - i * 0.075]], [0.034, 0.026, 0.002], { seg: 5, steps: 7, squash: 0.35 }), i % 2 ? { ...trim, c: '#2a9ab8' } : trim);
  else for (let i = 0; i < 7; i++) { const a = 0.15 + (i / 6) * 2.1, l = i % 2 ? 0.13 : 0.22; put(tube([[x - 0.03 + Math.cos(a) * 0.09, y - 0.04 + Math.sin(a) * 0.09, -0.02], [x - 0.03 + Math.cos(a) * (0.09 + l), y - 0.04 + Math.sin(a) * (0.09 + l), -0.05]], [0.024, 0.002], { seg: 4, steps: 2, squash: 0.5 }), trim); }
  if (tier === 8) put(P.ball, { ...trim, c: gem, metal: 0, glow: 0.6, layer: Skin.bone, at: [x - 0.015, y - 0.02, 0.12], scale: [0.07, 0.07, 0.04] });
}
