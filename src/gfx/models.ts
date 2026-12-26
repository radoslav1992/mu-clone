import * as THREE from 'three';
import { CLASSES, type ArmsId, type ClassId, type EquipSlot } from '../../shared/data';
import type { Appearance } from '../../shared/protocol';
import { B, P, Part, RigBuilder, type PartOpts, type Weights } from './rig';
import { chamferBox } from './kit';
import { Clay, blade, detail, drape, plate, skirt, tube, type ClayOpts, type PlateOpts, type Ring, type V3 } from './sculpt';
import { boulder } from './nature';
import { Skin } from './surfaces';

interface Tier { main: string; trim: string; cloth: string; metal: number; layer: Skin }
/** One palette per gear tier: worn leather, bone and steel, cinder bronze, dreadsteel, wyrm crimson. */
const TIERS: Tier[] = [
  { main: '#6b4c33', trim: '#9a8468', cloth: '#57493a', metal: 0.06, layer: Skin.leather },
  { main: '#a7a59c', trim: '#d8c79c', cloth: '#4d4a40', metal: 0.86, layer: Skin.plate },
  { main: '#96603e', trim: '#efb060', cloth: '#5d2a1c', metal: 0.88, layer: Skin.plate },
  { main: '#4a5a88', trim: '#b9c9f2', cloth: '#22283f', metal: 0.92, layer: Skin.plate },
  { main: '#8c1a30', trim: '#f6c062', cloth: '#33101a', metal: 0.92, layer: Skin.plate },
];
const FLESH = '#bd937a', BELT = '#3a281b', HAND: V3 = [-0.39, 0.86, 0.04];
const PI = Math.PI;
const cache = new Map<string, THREE.BufferGeometry>();

type Look = Pick<PartOpts, 'c' | 'metal' | 'slot' | 'layer' | 'skin' | 'glow'> & { trim?: string };
/** Adds a plate with a rolled rim in the trim colour. */
function shell(r: RigBuilder, bone: B, rings: Ring[], a0: number, a1: number, m: Look, o: PlateOpts = {}, both = false) {
  const { trim, ...body } = m, p = plate(rings, a0, a1, { rim: trim ? 0.009 : 0, ...o });
  const put = (g: THREE.BufferGeometry | THREE.BufferGeometry[], opt: PartOpts) => (both ? r.pair(g, bone, opt) : r.add(g, bone, opt));
  put(p.parts, body);
  if (p.rim) put(p.rim, { ...body, c: trim!, metal: Math.max(0.75, m.metal ?? 0), layer: Skin.plate });
}
const lathe = (pts: [number, number][], seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const mid = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = THREE.MathUtils.smoothstep;

/** Cape cloth follows three bones, so it swings like a chain. */
const capeSkin: Weights = (_x, y) => { const a = 1 - smooth(y, 0.92, 1.24), b = 1 - smooth(y, 0.5, 0.84); return [[B.cape, 1 - a], [B.cape2, a * (1 - b)], [B.cape3, a * b]]; };
/** Robes hang from the hips and are pushed along by the legs inside them. */
const robeSkin: Weights = (x, y) => { const k = (1 - smooth(y, 0.35, 1.02)) * 0.68, l = smooth(x, -0.2, 0.2); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };

function cape(r: RigBuilder, c: string, o: { w0?: number; w1?: number; len?: number; y?: number; z?: number; tatter?: number; trim?: string; x?: number; folds?: number } = {}) {
  const cols = detail.low ? 10 : 18, rows = detail.low ? 7 : 11, sheet = drape(o.w0 ?? 0.5, o.w1 ?? 0.86, o.len ?? 1.26, 0.13, { folds: o.folds ?? 5, wrap: 0.26, tatter: o.tatter, cols, rows }), at: V3 = [o.x ?? 0, o.y ?? 1.53, o.z ?? -0.215];
  r.add(sheet, B.cape, { c, layer: Skin.cloth, at, skin: capeSkin });
  if (!o.trim) return;
  // A cord sewn along both edges and the hem.
  const p = sheet[0].attributes.position, v = (row: number, col: number): V3 => { const i = row * (cols + 1) + col; return [p.getX(i), p.getY(i), p.getZ(i) - 0.006]; };
  const edge = [...Array.from({ length: rows }, (_, i) => v(i, 0)), ...Array.from({ length: cols + 1 }, (_, i) => v(rows, i)), ...Array.from({ length: rows }, (_, i) => v(rows - 1 - i, cols))];
  r.add(tube(edge, [0.013], { seg: 5, steps: edge.length * 2 }), B.cape, { c: o.trim, metal: 0.85, layer: Skin.plate, at, skin: capeSkin });
}

// ---------------------------------------------------------------- bodies

interface Body { torso: ClayOpts; arm: ClayOpts; fore: ClayOpts; hand: ClayOpts; leg: ClayOpts; shin: ClayOpts; foot: ClayOpts; bulk?: number; waist?: number }

/** A heroic figure of about eight heads. Every muscle is a soft shape blended into the next. */
function human(r: RigBuilder, o: Body) {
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

interface Face { skin?: string; hair?: string; beard?: number; long?: boolean; bald?: boolean; eyes?: string; soft?: boolean }
function head(r: RigBuilder, o: Face) {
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

const along = (z: number, x = 0, y = 0): V3 => [HAND[0] + x, HAND[1] + y, HAND[2] + z];

function greatsword(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, steel = ['#a59a8e', '#d2d6dc', '#e0c4a4', '#b6c6ee', '#e6a8ae'][tier - 1];
  const trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  r.add(tube([along(-0.27), along(0.12)], [0.017, 0.02, 0.018], { seg: 8, steps: 4 }), B.main, { c: '#33221a', layer: Skin.leather, ...o });
  for (let i = 0; i < 5; i++) r.add(P.ring, B.main, { ...trim, at: along(-0.24 + i * 0.075), scale: [0.043, 0.043, 0.05] });
  r.add(P.ball, B.main, { ...trim, at: along(-0.3), scale: [0.05, 0.066, 0.06] });
  if (tier > 2) r.add(P.gem, B.main, { c: tier === 5 ? '#ff4a5a' : tier === 4 ? '#7aa4ff' : '#ff9a3a', glow: 0.7, at: along(-0.34), scale: [0.045, 0.045, 0.06], ...o });
  // Cross-guard: a straight bar at first, then quillons that sweep toward the point.
  const g = 0.17 + tier * 0.022, sweep = [0, 0.03, 0.09, 0.15, 0.2][tier - 1];
  for (const s of [-1, 1]) {
    r.add(tube([along(0.13), along(0.135, 0, s * g * 0.55), along(0.13 + sweep, 0, s * g)], [0.028, 0.021, tier > 2 ? 0.006 : 0.017], { seg: 8, steps: 7 }), B.main, trim);
    if (tier > 3) r.add(tube([along(0.13, 0, s * 0.06), along(0.06, 0, s * 0.15), along(-0.04, 0, s * 0.17)], [0.018, 0.013, 0.003], { seg: 6 }), B.main, trim);
  }
  r.add(P.ball, B.main, { ...trim, at: along(0.13), scale: [0.075, 0.1, 0.085] });
  if (tier > 2) r.add(P.gem, B.main, { c: tier === 5 ? '#ff4a5a' : tier === 4 ? '#7aa4ff' : '#ff9a3a', glow: 1, at: along(0.13), scale: [0.09, 0.05, 0.05], ...o });
  const L = 1.22 + tier * 0.075, w = 0.052 + tier * 0.007;
  const cut: V3[] = [
    [[0, w, 0.014], [0.06, w, 0.014], [L * 0.6, w * 0.88, 0.011], [L * 0.86, w * 0.7, 0.009], [L, 0.003, 0.002]],
    [[0, w * 0.8, 0.015], [0.1, w, 0.015], [L * 0.7, w * 0.9, 0.011], [L * 0.88, w * 0.72, 0.009], [L, 0.003, 0.002]],
    [[0, w * 0.75, 0.017], [0.09, w * 1.15, 0.016], [0.2, w * 0.85, 0.015], [L * 0.62, w * 1.12, 0.012], [L * 0.8, w * 1.02, 0.01], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.019], [0.1, w * 1.3, 0.017], [0.2, w * 0.8, 0.016], [L * 0.5, w * 0.92, 0.014], [L * 0.76, w * 1.28, 0.011], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.02], [0.08, w * 1.5, 0.018], [0.17, w * 0.85, 0.017], [L * 0.32, w * 1.02, 0.015], [L * 0.36, w * 1.28, 0.014], [L * 0.44, w * 0.95, 0.014], [L * 0.72, w * 1.3, 0.011], [L, 0.003, 0.002]],
  ][tier - 1] as V3[];
  r.add(blade(cut), B.main, { c: steel, metal: 0.96, layer: Skin.plate, at: along(0.17), ...o });
  if (tier > 2) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.add(P.gem, B.main, { c: tier === 5 ? '#ff3a4a' : tier === 4 ? '#6a98ff' : '#ff8a2a', glow: 0.75, at: along(0.32 + i * 0.13, s * 0.0065), scale: [0.012, 0.03, 0.075], ...o });
}

function staff(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, orb = ['#ffa844', '#6cf0a0', '#ff6020', '#8a66ff', '#ff3f86'][tier - 1];
  const wood = tier < 3, trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o }, k = wood ? 0.018 : 0.004;
  r.add(tube([along(-0.86), along(-0.4, k, -k), along(0, 0, 0), along(0.45, -k, k * 1.4), along(0.95, k * 0.5, 0)], [0.015, 0.02, 0.0225, 0.021, 0.026], { seg: 8, steps: 18 }), B.main, { c: ['#5d432c', '#cbbd98', '#3c2820', '#262a40', '#2e1018'][tier - 1], metal: wood ? 0 : 0.5, layer: tier === 1 ? Skin.leather : tier === 2 ? Skin.bone : Skin.plate, ...o });
  for (const z of [-0.84, -0.14, 0.15, 0.55, 0.92]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.06, 0.06, 0.1] });
  const top = 1.1, n = tier === 1 ? 3 : 2 + tier, wide = 0.085 + tier * 0.014;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), up = 0.14 + tier * 0.035;
    r.add(tube([along(0.93, c * 0.018, s * 0.018), along(0.99, c * wide, s * wide), along(top + 0.04, c * wide * 1.12, s * wide * 1.12), along(top + up, c * wide * 0.4, s * wide * 0.4)], [0.02, 0.017, 0.013, 0.002], { seg: 6, steps: 9 }), B.main, tier < 3 ? { c: tier === 1 ? '#5d432c' : '#d8cba8', layer: tier === 1 ? Skin.leather : Skin.bone, ...o } : trim);
    if (tier > 3) r.add(tube([along(0.96, c * wide * 0.8, s * wide * 0.8), along(0.98, c * wide * 1.9, s * wide * 1.9), along(1.12, c * wide * 2.25, s * wide * 2.25)], [0.014, 0.01, 0.002], { seg: 5, steps: 6 }), B.main, trim);
  }
  r.add(new THREE.IcosahedronGeometry(0.5, 1), B.main, { c: orb, glow: 1.15, layer: Skin.bone, at: along(top), scale: [0.105 + tier * 0.009, 0.105 + tier * 0.009, 0.14 + tier * 0.014], ...o });
  if (tier === 5) r.add(new THREE.TorusGeometry(0.2, 0.009, 6, 28), B.main, { ...trim, at: along(top), rot: [0.3, 0.2, 0] });
}

function bow(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, X = 0.39, Y = 0.86, Z = 0.04, R = 0.68 + tier * 0.03;
  const p = (z: number, y: number, x = 0): V3 => [X + x, Y + y, Z + z], trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const body = { c: ['#6a4526', '#8a7f68', '#8a4426', '#3c4a74', '#7a1a2c'][tier - 1], metal: tier > 2 ? 0.8 : 0, layer: tier > 2 ? Skin.plate : tier === 2 ? Skin.bone : Skin.leather, ...o };
  for (const s of [-1, 1]) {
    r.add(tube([p(0, -0.035), p(s * R * 0.22, -0.085), p(s * R * 0.55, -0.055), p(s * R * 0.85, 0.075), p(s * R, 0.155), p(s * R * 1.06, 0.12)], [0.026, 0.029, 0.023, 0.016, 0.011, 0.007], { seg: 8, steps: 16, squash: 1.35 }), B.off, body);
    for (const k of [0.15, 0.5, 0.94]) r.add(P.ring, B.off, { ...trim, at: p(s * R * k, k < 0.3 ? -0.075 : k < 0.7 ? -0.06 : 0.128), rot: [k > 0.9 ? s * 0.9 : 0, 0, 0], scale: [0.066 - k * 0.032, 0.076 - k * 0.032, 0.1] });
    if (tier > 1) for (let i = 0; i < Math.min(3, tier - 1); i++) { const z = s * R * (0.3 + i * 0.17); r.add(tube([p(z, -0.075 + i * 0.012), p(z + s * 0.05, -0.15), p(z + s * 0.14, -0.19 + i * 0.03)], [0.017, 0.012, 0.002], { seg: 5, steps: 6, squash: 1.6 }), B.off, trim); }
    if (tier > 3) r.add(P.gem, B.off, { c: tier === 5 ? '#ff4a72' : '#7ab0ff', glow: 1, at: p(s * R * 0.55, -0.055), scale: [0.055, 0.05, 0.09], ...o });
  }
  r.add(tube([p(-R, 0.155), p(R, 0.155)], [0.0032, 0.0032], { seg: 4, steps: 1 }), B.off, { c: '#e8e0cc', glow: tier >= 4 ? 0.5 : 0.05, ...o });
  r.add(tube([p(-0.1, -0.04), p(0.1, -0.04)], [0.03, 0.033, 0.03], { seg: 8, steps: 4 }), B.off, { c: '#2b1c14', layer: Skin.leather, ...o });
}

// ---------------------------------------------------------------- off-hands

/** A curved board facing outward along x, from a list of heights and half widths, with its rim. */
function board(prof: [y: number, half: number][], bulge: number) {
  const rows = 16, cols = 12, line = new THREE.CatmullRomCurve3(prof.map(([y, w]) => new THREE.Vector3(w, y, 0)), false, 'centripetal'), pos: number[] = [], idx: number[] = [];
  const at = Array.from({ length: rows + 1 }, (_, i) => line.getPoint(i / rows)), top = prof[prof.length - 1][0], low = prof[0][0], n = (rows + 1) * (cols + 1);
  const x = (u: number, y: number) => bulge * (1 - u * u) * (0.55 + 0.45 * Math.sin((PI * (y - low)) / (top - low)));
  for (const back of [0, 1]) for (const p of at) for (let c = 0; c <= cols; c++) { const u = (c / cols) * 2 - 1; pos.push(x(u, p.y) - back * 0.016, p.y, u * p.x); }
  for (let b = 0; b < 2; b++) for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) {
    const q = b * n + i * (cols + 1) + c, o = q + cols + 1;
    if (b) idx.push(q, q + 1, o, q + 1, o + 1, o); else idx.push(q, o, q + 1, q + 1, o, o + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const edge: V3[] = [...at.map((p) => [-0.006, p.y, p.x] as V3), ...at.slice().reverse().map((p) => [-0.006, p.y, -p.x] as V3)];
  return { face: g, edge, x };
}

/** Places the parts of something held, all turned towards the front by the same angle. */
const holder = (r: RigBuilder, bone: B, at: V3, turn: number) => (g: THREE.BufferGeometry, m: PartOpts, x = 0, y = 0, z = 0, scale: V3 | number = 1, tip = 0) => {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  r.add(g.clone().scale(s[0], s[1], s[2]).rotateZ(tip).translate(x, y, z).rotateY(-turn), bone, { ...m, at });
};

/** Knights carry a shield on the left forearm: a buckler, a kite, a heater, then two that grow horns. */
function shield(r: RigBuilder, tier: number, turn = 0.5) {
  const t = pal(tier), o = { slot: Part.offhand }, trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const prof: [number, number][] = [
    [[-0.22, 0.01], [-0.19, 0.11], [-0.11, 0.19], [0, 0.22], [0.11, 0.19], [0.19, 0.11], [0.22, 0.01]],
    [[-0.44, 0.006], [-0.3, 0.09], [-0.1, 0.18], [0.1, 0.225], [0.22, 0.19], [0.29, 0.09], [0.31, 0.01]],
    [[-0.42, 0.006], [-0.32, 0.12], [-0.14, 0.215], [0.08, 0.25], [0.24, 0.255], [0.275, 0.14], [0.31, 0.01]],
    [[-0.5, 0.006], [-0.36, 0.1], [-0.18, 0.235], [0.02, 0.225], [0.2, 0.275], [0.27, 0.15], [0.36, 0.01]],
    [[-0.56, 0.006], [-0.42, 0.1], [-0.24, 0.25], [-0.06, 0.225], [0.16, 0.29], [0.28, 0.17], [0.42, 0.01]],
  ][tier - 1] as [number, number][];
  const b = board(prof, 0.075 + tier * 0.006), put = holder(r, B.foreL, [0.465, 1.03, 0.03], turn);
  put(b.face, { c: tier === 1 ? '#6a4a2e' : t.main, metal: tier === 1 ? 0.05 : t.metal, layer: tier === 1 ? Skin.leather : Skin.plate, ...o });
  put(tube(b.edge, [0.015 + tier * 0.001], { seg: 6, steps: 60, loop: true }), trim);
  // A raised spine, with a boss where a blow lands.
  const top = prof[prof.length - 1][0], low = prof[0][0], front = (u: number, y: number, w: number): V3 => [b.x(u, y) + 0.006, y, u * w];
  if (tier > 1) {
    put(tube([front(0, low + 0.03, 0), front(0, (low + top) / 2, 0), front(0, top - 0.02, 0)], [0.006, 0.02, 0.008], { seg: 6, steps: 14, squash: 0.7 }), trim);
    for (const s of [-1, 1]) put(tube([front(0, 0.02, 0), front(s * 0.45, 0.09, 0.24), front(s * 0.88, 0.14, 0.24)], [0.017, 0.012, 0.004], { seg: 5, steps: 8, squash: 0.7 }), trim);
  } else for (let i = 0; i < 8; i++) { const q = (i / 8) * PI * 2; put(P.dome, { ...trim, c: '#a8a096' }, 0.03, Math.sin(q) * 0.165, Math.cos(q) * 0.165, 0.03, -PI / 2); }
  put(P.dome, trim, b.x(0, 0) - 0.006, 0.02, 0, [0.12, 0.09, 0.12], -PI / 2);
  if (tier > 2) put(P.gem, { c: ['#ff8a2a', '#6a98ff', '#ff3a4a'][tier - 3], glow: 0.7, ...o }, b.x(0, 0) + 0.036, 0.02, 0, [0.045, 0.085, 0.065]);
  if (tier > 3) for (const s of [-1, 1]) for (let i = 0; i < tier - 2; i++) {
    const y = 0.21 - i * 0.12, w = 0.255 - i * 0.012;
    put(tube([[0, y, s * w], [0.01, y + 0.05, s * (w + 0.07)], [-0.01, y + 0.13 - i * 0.02, s * (w + 0.1)]], [0.022, 0.016, 0.002], { seg: 6, steps: 8, squash: 0.6 }), trim);
  }
}

/** Warlocks hold a heavy book, bound tighter the more it knows. */
function tome(r: RigBuilder, tier: number, turn = 0.85) {
  const t = pal(tier), o = { slot: Part.offhand }, k = 1 + tier * 0.05, W = 0.215 * k, H = 0.29 * k, D = 0.075 + tier * 0.006;
  const cover = { c: ['#5a3a26', '#6b6450', '#6e2f22', '#262a58', '#4a0f22'][tier - 1], layer: Skin.leather, ...o }, trim = { c: tier === 1 ? '#a88a54' : t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const put = holder(r, B.off, [0.43, 0.8, 0.075], turn);
  put(P.box, { c: '#d8ccaa', layer: Skin.cloth, ...o }, 0, 0, 0.004, [D * 0.72, H * 0.93, W * 0.94]);
  for (const s of [-1, 1]) {
    put(P.box, cover, s * D * 0.42, 0, 0, [D * 0.16, H, W]);
    for (const y of [-1, 1]) for (const z of [-1, 1]) put(P.box, trim, s * D * 0.45, y * H * 0.42, z * W * 0.4, [D * 0.2, H * 0.17, W * 0.21]);
  }
  put(P.cyl, cover, 0, 0, -W * 0.5, [D * 1.02, H, 0.035]);
  for (const y of [-0.3, 0, 0.3]) put(P.box, trim, 0, y * H, -W * 0.5, [D * 1.1, 0.018, 0.05]);
  const glow = ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98'][tier - 1];
  put(P.gem, { c: glow, glow: tier > 1 ? 0.6 : 0.2, ...o }, D * 0.52, 0, 0, [0.03, 0.08 + tier * 0.006, 0.06 + tier * 0.005]);
  if (tier > 2) put(new THREE.TorusGeometry(0.062, 0.006, 6, 24).rotateY(PI / 2), trim, D * 0.52);
  if (tier > 3) for (let i = 0; i < 4; i++) { const q = PI / 4 + (i * PI) / 2; put(tube([[D * 0.5, Math.sin(q) * 0.07, Math.cos(q) * 0.07], [D * 0.56, Math.sin(q) * 0.12, Math.cos(q) * 0.1], [D * 0.5, Math.sin(q) * 0.18, Math.cos(q) * 0.13]], [0.009, 0.007, 0.002], { seg: 5, steps: 6 }), trim); }
}

/** Every ranger has arrows. A quiver from the off-hand place replaces the plain one. */
function quiver(r: RigBuilder, tier: number) {
  const t = pal(tier), o = { slot: tier ? Part.offhand : 0 }, k = 1 + tier * 0.055, rot = [0.12, 0, 0.42] as V3;
  const trim = { c: tier ? t.trim : '#b08c58', metal: 0.85, layer: Skin.plate, ...o }, hide = { c: ['#5b3a22', '#6a4527', '#7a7462', '#5a2a1e', '#2a3458', '#5a1226'][tier], metal: tier > 2 ? 0.55 : 0, layer: tier > 2 ? Skin.plate : Skin.leather, ...o };
  r.add(tube([[-0.02, 1.2, -0.35], [-0.21, 1.64, -0.34]], [0.05 * k, 0.062 * k, 0.066 * k], { seg: 10, steps: 4 }), B.torso, hide);
  for (const q of tier > 1 ? [0.12, 0.5, 0.9] : [0.12, 0.9]) r.add(P.ring, B.torso, { ...trim, at: [mid(-0.02, -0.21, q), mid(1.2, 1.64, q), mid(-0.35, -0.34, q)], rot: [PI / 2 + 0.05, -0.41, 0], scale: [0.125 * k, 0.125 * k, 0.14] });
  if (tier > 2) for (const s of [-1, 1]) for (let i = 0; i < tier - 2; i++) r.add(tube([[-0.19 + s * 0.055, 1.58 - i * 0.07, -0.335], [-0.2 + s * 0.12, 1.65 - i * 0.07, -0.365], [-0.23 + s * 0.15, 1.75 - i * 0.075, -0.385]], [0.018, 0.013, 0.002], { seg: 5, steps: 6, squash: 0.5 }), B.torso, trim);
  if (tier > 2) r.add(P.gem, B.torso, { c: ['#ff8a2a', '#6fc0ff', '#ff4a72'][tier - 3], glow: 1, at: [-0.115, 1.42, -0.416], scale: [0.05, 0.08, 0.03], ...o });
  const feather = ['#e4dcc8', '#e4dcc8', '#f0e8d0', '#ff9a4a', '#8fc8ff', '#ff6a8a'][tier], dark = ['#a8382c', '#7a8a3a', '#8a7f68', '#5a1a10', '#2a3a78', '#4a0a1a'][tier];
  for (let i = 0; i < 7 + Math.max(0, tier - 1); i++) {
    const x = Math.cos(i * 2.4) * 0.011 * i ** 0.6 * 2, z = Math.sin(i * 2.4) * 0.011 * i ** 0.6 * 2;
    r.add(P.cyl, B.torso, { c: '#a88a5c', at: [-0.235 + x, 1.7, -0.343 + z], rot, scale: [0.009, 0.16, 0.009], ...o });
    for (const y of [0, 1.05, 2.1]) r.add(P.box, B.torso, { c: i % 3 ? feather : dark, glow: tier > 3 && i % 3 ? 0.5 : 0, at: [-0.258 + x, 1.752 + (i % 3) * 0.012, -0.347 + z], rot: [0.12, y, 0.42], scale: [0.034, 0.075, 0.0025], ...o });
  }
}

// ---------------------------------------------------------------- armour

/** Belt, buckle and pouches, which hide the seam between coat and trousers. */
function belt(r: RigBuilder, w: number, d: number, trim: string, y = 1.055) {
  shell(r, B.hips, [[y - 0.032, w, d], [y + 0.032, w * 0.985, d * 0.985]], -PI, PI, { c: BELT, layer: Skin.leather }, { rim: 0 });
  r.add(new THREE.TorusGeometry(0.034, 0.008, 6, 4).rotateZ(PI / 4), B.hips, { c: trim, metal: 0.9, at: [0, y, d + 0.006], scale: [1.15, 1, 1] });
  r.add(P.ball, B.hips, { c: '#4a3322', layer: Skin.leather, at: [w * 0.82, y - 0.055, d * 0.55], rot: [0, 0.9, 0], scale: [0.1, 0.12, 0.065] });
}

/** Overlapping shoulder plates. */
function pauldrons(r: RigBuilder, m: Look, size: number, lames: number, o: { y?: number; x?: number; one?: boolean } = {}) {
  const x = o.x ?? 0.298, y = o.y ?? 1.47;
  for (let i = lames - 1; i >= 0; i--) {
    const d = i * 0.052 * size, s = size * (1 - i * 0.055);
    const rings: Ring[] = i ? [[y - 0.035 * size - d, 0.128 * s, 0.13 * s, 0, x + 0.02 + i * 0.008], [y + 0.03 * size - d, 0.116 * s, 0.12 * s, 0, x + 0.012 + i * 0.008]]
      : [[y - 0.02 * size, 0.137 * s, 0.14 * s, 0, x + 0.012], [y + 0.055 * size, 0.122 * s, 0.126 * s, 0, x + 0.004], [y + 0.105 * size, 0.078 * s, 0.085 * s, 0, x - 0.012], [y + 0.124 * size, 0.012, 0.012, 0, x - 0.022]];
    shell(r, B.armL, rings, -0.75, PI + 0.75, m, { inner: true, seg: 14, keel: 0 }, !o.one);
  }
}

/** Shin plates and knee cops. */
function greaves(r: RigBuilder, m: Look, k = 1) {
  shell(r, B.shinL, [[0.1, 0.053 * k, 0.057 * k, -0.008, 0.152], [0.22, 0.056 * k, 0.062 * k, -0.008, 0.152], [0.38, 0.07 * k, 0.082 * k, -0.012, 0.15], [0.49, 0.068 * k, 0.076 * k, 0, 0.147]], -PI, PI, m, { keel: 0.09, seg: 14 }, true);
  shell(r, B.shinL, [[0.468, 0.066 * k, 0.078 * k, 0.004, 0.147], [0.545, 0.076 * k, 0.092 * k, 0.006, 0.145], [0.615, 0.058 * k, 0.066 * k, 0.004, 0.142]], -1.75, 1.75, m, { keel: 0.2, inner: true }, true);
}
/** Plates along the front and outside of the thighs. */
const cuisses = (r: RigBuilder, m: Look, k = 1) =>
  shell(r, B.legL, [[0.6, 0.076 * k, 0.082 * k, 0.004, 0.139], [0.74, 0.088 * k, 0.098 * k, 0.008, 0.128], [0.88, 0.094 * k, 0.106 * k, 0.004, 0.118]], -2.1, 2.1, m, { keel: 0.06, inner: true }, true);
/** Forearm plates, gauntlet cuffs and elbow cops, with a small wing on the outside of the elbow when `full`. */
function vambraces(r: RigBuilder, m: Look, k = 1, full = true) {
  shell(r, B.foreL, [[0.925, 0.042 * k, 0.044 * k, 0.008, 0.39], [1.0, 0.047 * k, 0.05 * k, 0.005, 0.385], [1.1, 0.061 * k, 0.064 * k, 0.002, 0.377], [1.145, 0.063 * k, 0.066 * k, 0, 0.373]], -PI, PI, m, { seg: 12 }, true);
  shell(r, B.foreL, [[0.895, 0.046 * k, 0.05 * k, 0.018, 0.392], [0.965, 0.066 * k, 0.07 * k, 0.012, 0.387]], -PI, PI, m, { seg: 12, sub: 1, inner: true }, true);
  r.pair(P.ball, B.foreL, { ...m, c: m.c, at: [0.374, 1.175, -0.012], scale: [0.128 * k, 0.118 * k, 0.135 * k] });
  if (full) shell(r, B.foreL, [[1.115, 0.05, 0.075, -0.01, 0.41], [1.175, 0.066, 0.098, -0.014, 0.4], [1.235, 0.048, 0.07, -0.01, 0.395]], 0.35, PI - 0.35, m, { inner: true, seg: 8 }, true);
}
/** Spines that rise from the back of the hand and the shin on the higher sets. */
function spines(r: RigBuilder, tier: number, m: Look, arm: boolean, leg: boolean) {
  const o = { ...m, c: m.trim!, trim: undefined, metal: 0.92, layer: Skin.plate };
  for (let i = 0; i < tier - 2; i++) {
    if (arm) r.pair(tube([[0.425, 1.03 + i * 0.045, -0.01], [0.468, 1.075 + i * 0.05, -0.035], [0.487, 1.15 + i * 0.052 + tier * 0.006, -0.075]], [0.017, 0.012, 0.002], { seg: 5, steps: 6 }), B.foreL, o);
    if (leg) r.pair(tube([[0.2, 0.42 + i * 0.055, -0.01], [0.238, 0.47 + i * 0.058, -0.03], [0.25, 0.55 + i * 0.06, -0.07]], [0.018, 0.012, 0.002], { seg: 5, steps: 6 }), B.shinL, o);
  }
}

function sabatons(r: RigBuilder, m: Look, k = 1) {
  for (let i = 0; i < 4; i++) shell(r, B.shinL, [[0.015, 0.051 * k, 0.045, 0.02 + i * 0.034, 0.16], [0.052 - i * 0.004, 0.046 * k, 0.04, 0.014 + i * 0.034, 0.16], [0.082 - i * 0.011, 0.018, 0.018, 0.0 + i * 0.034, 0.16]], -1.9, 1.9, { ...m, trim: undefined }, { seg: 8, rim: 0 }, true);
}

const tierOf = (a: Appearance, s: 'helmet' | 'armor' | 'gloves' | 'pants' | 'boots' | 'offhand') => a[s]?.[0] ?? 0;
const pal = (tier: number) => TIERS[Math.max(0, tier - 1)];
/** How the plates of one piece look. */
const suit = (tier: number, slot: Part) => { const t = pal(tier); return { c: t.main, trim: t.trim, metal: t.metal, layer: t.layer, slot } satisfies Look; };
/** A hero dressed in one tier, for people who never change. */
export const outfit = (tier: number, o: Partial<Appearance> = {}): Appearance => ({ helmet: null, armor: [tier, 0], weapon: null, gloves: [tier, 0], pants: [tier, 0], boots: [tier, 0], offhand: null, wings: null, wingUp: 0, aura: null, pet: false, ...o });

function knight(r: RigBuilder, a: Appearance) {
  const at = tierOf(a, 'armor'), pt = tierOf(a, 'pants'), gt = tierOf(a, 'gloves'), bt = tierOf(a, 'boots'), t = pal(at), hard = at >= 2;
  const m = suit(at, Part.armor), mp = suit(pt, Part.pants), mg = suit(gt, Part.gloves), mb = suit(bt, Part.boots);
  const under: ClayOpts = hard ? { c: '#6a6a70', layer: Skin.mail, metal: 0.7, slot: 0 } : { c: '#6e6150', layer: Skin.cloth };
  const pants: ClayOpts = { c: pt >= 2 ? pal(pt).cloth : pt ? '#4a3d30' : '#6a5d48', layer: pt === 1 ? Skin.leather : Skin.cloth, slot: pt ? Part.pants : 0 };
  const boot: ClayOpts = bt >= 2 ? { c: mb.c, metal: mb.metal, layer: Skin.plate, slot: Part.boots } : { c: bt ? '#3a291c' : '#5d4a36', layer: Skin.leather, slot: bt ? Part.boots : 0 };
  const flesh: ClayOpts = { c: FLESH, layer: Skin.flesh }, glove: ClayOpts = gt >= 2 ? { c: mg.c, metal: mg.metal, layer: Skin.plate, slot: Part.gloves } : gt ? { c: '#4c3523', layer: Skin.leather, slot: Part.gloves } : flesh;
  human(r, { torso: under, arm: under, fore: glove, hand: glove, leg: pants, shin: bt ? boot : { c: '#6a5d48', layer: Skin.cloth }, foot: boot, bulk: 1.1 });
  if (at) {
    // Breastplate, back plate and collar.
    const w = 1 + at * 0.008;
    shell(r, B.torso, [[1.085, 0.158 * w, 0.124], [1.17, 0.156 * w, 0.126, 0.004], [1.3, 0.196 * w, 0.158, 0.008], [1.4, 0.212 * w, 0.166, 0.008], [1.475, 0.19 * w, 0.142, 0.002], [1.528, 0.125, 0.104, 0]], -PI, PI, m, { keel: hard ? 0.07 : 0.02, box: 2.25, seg: 24 });
    if (hard) {
      shell(r, B.torso, [[1.505, 0.132, 0.118], [1.555, 0.1, 0.098], [1.605, 0.094, 0.093], [1.622, 0.104, 0.103]], -PI, PI, m, { seg: 18 });
      for (const s of [-1, 1]) r.add(tube([[s * 0.02, 1.2, 0.137], [s * 0.1, 1.29, 0.143], [s * 0.15, 1.42, 0.118], [s * 0.1, 1.5, 0.098]], [0.007, 0.009, 0.009, 0.006], { seg: 5, steps: 10 }), B.torso, { ...m, c: t.trim });
      if (at >= 3) { r.add(P.gem, B.torso, { c: ['#ff8a2a', '#6a98ff', '#ff3a4a'][at - 3], glow: 0.9, slot: 3, at: [0, 1.375, 0.183], scale: [0.058, 0.085, 0.03] }); r.add(new THREE.TorusGeometry(0.036, 0.008, 6, 16), B.torso, { ...m, c: t.trim, at: [0, 1.375, 0.178], scale: [1, 1.35, 1] }); }
    } else {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) r.add(P.dome, B.torso, { c: '#a8a096', metal: 0.8, slot: 3, at: [s * (0.075 + i * 0.012), 1.17 + i * 0.075, 0.133 + i * 0.008], rot: [PI / 2, 0, 0], scale: 0.022 });
      r.add(tube([[-0.19, 1.47, 0.03], [-0.06, 1.35, 0.177], [0.12, 1.17, 0.15], [0.165, 1.1, 0.05], [0.1, 1.12, -0.125], [-0.1, 1.4, -0.155], [-0.19, 1.47, 0.03]], [0.021], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
    }
    pauldrons(r, m, 0.98 + at * 0.062, hard ? 3 : 2);
    if (at >= 3) for (let i = 0; i < at - 1; i++) r.pair(tube([[0.33 + i * 0.03, 1.585 - i * 0.022, 0.05 - i * 0.05], [0.375 + i * 0.045, 1.665 - i * 0.018 + at * 0.01, 0.04 - i * 0.055], [0.375 + i * 0.075, 1.75 - i * 0.03 + at * 0.018, 0.0 - i * 0.07]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: t.trim, metal: 0.92, slot: 3 });
  } else {
    // A recruit's padded jerkin.
    const vest: Look = { c: '#5d4432', layer: Skin.leather, trim: '#8a7658' };
    shell(r, B.torso, [[1.08, 0.163, 0.13], [1.18, 0.16, 0.132, 0.004], [1.3, 0.2, 0.162, 0.008], [1.41, 0.21, 0.166, 0.006], [1.49, 0.165, 0.128], [1.52, 0.12, 0.1]], 0.16, 2 * PI - 0.16, vest, { seg: 24, box: 2.2, rim: 0.006 });
    for (let i = 0; i < 4; i++) r.add(tube([[-0.034, 1.16 + i * 0.075, 0.148 + i * 0.009], [0.034, 1.185 + i * 0.075, 0.15 + i * 0.009]], [0.005], { seg: 5, steps: 1 }), B.torso, { c: '#b09a78', layer: Skin.leather });
  }
  if (pt) {
    // A skirt of lames, plates over the thighs, and a tabard that softens the metal.
    const w = 1 + pt * 0.008, full = pt >= 2, cloth = { c: pal(pt).cloth, slot: Part.pants };
    for (let i = 0; i < (full ? 3 : 1); i++) shell(r, B.hips, [[0.955 - i * 0.048, (0.187 + i * 0.012) * w, 0.148 + i * 0.01], [1.022 - i * 0.048, (0.172 + i * 0.012) * w, 0.134 + i * 0.01]], -PI, PI, mp, { seg: 20, sub: 1, inner: i === 2 || !full, box: 2.2 });
    shell(r, B.legL, [[0.66, 0.112, 0.13, 0.012, 0.128], [0.78, 0.112, 0.135, 0.012, 0.122], [0.9, 0.105, 0.14, 0.006, 0.108]], -0.95, 1.75, { ...mp, skin: (_x, y) => { const k = smooth(y, 0.72, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.05, inner: true, point: full ? 0.05 : 0 }, true);
    if (full) cuisses(r, mp, 1.06);
    r.add(drape(0.17, 0.22, 0.5, -0.02, { folds: 2, cols: 8, wrap: 0 }), B.skirt, { ...cloth, at: [0, 1.0, 0.158] });
    r.add(drape(0.3, 0.38, 0.52, 0.02, { folds: 3, cols: 10, wrap: 0.1 }), B.skirt, { ...cloth, at: [0, 1.0, -0.15] });
  } else r.add(skirt([[0.7, 0.225, 0.2], [0.88, 0.195, 0.165], [1.06, 0.162, 0.125]], 8, 0.09, 0.2), B.skirt, { c: '#6e6150', skin: robeSkin });
  if (gt) { vambraces(r, mg, 1.06, gt >= 2); spines(r, gt, mg, true, false); }
  if (bt) { greaves(r, mb, 1.06); if (bt >= 2) sabatons(r, mb, 1.06); spines(r, bt, mb, false, true); }
  belt(r, at ? 0.176 : 0.165, at ? 0.14 : 0.122, at ? t.trim : '#8a7a62');
  if (at >= 4 && !a.g) cape(r, t.cloth);

  const h = a.helmet?.[0] ?? 0;
  if (h < 2) head(r, { hair: '#3b291c', beard: 0.03 });
  if (!h) return;
  const k = TIERS[h - 1], hm: Look = { c: k.main, trim: k.trim, metal: k.metal, layer: k.layer, slot: 2 };
  if (h === 1) {
    shell(r, B.head, [[1.755, 0.1, 0.112, -0.012], [1.83, 0.101, 0.114, -0.012], [1.895, 0.072, 0.082, -0.012], [1.922, 0.006, 0.006, -0.012]], -PI, PI, hm, { seg: 20, point: 0 });
    r.add(tube([[0, 1.765, 0.101], [0, 1.86, 0.093], [0, 1.925, -0.012], [0, 1.85, -0.118], [0, 1.77, -0.122]], [0.011], { seg: 5, steps: 16 }), B.head, { ...hm, c: '#a8a096', metal: 0.8, layer: Skin.plate });
    shell(r, B.head, [[1.68, 0.082, 0.09, -0.01], [1.765, 0.098, 0.108, -0.012]], 1.0, 2.1, hm, { inner: true }, true);
    return;
  }
  greathelm(r, h, hm, k);
}

/** Closed helms: a skull bowl, a visor with a slit, and a crest that grows with the tier. */
function greathelm(r: RigBuilder, h: number, m: Look, k: { trim: string }) {
  const trim = { ...m, c: k.trim, trim: undefined, layer: Skin.plate };
  r.add(P.ball, B.head, { c: '#050406', at: [0, 1.765, 0.0], scale: [0.19, 0.23, 0.2] });
  shell(r, B.head, [[1.775, 0.111, 0.124, -0.008], [1.84, 0.11, 0.123, -0.01], [1.905, 0.08, 0.09, -0.014], [1.938, 0.008, 0.008, -0.018]], -PI, PI, m, { seg: 22, keel: 0.03 });
  shell(r, B.head, [[1.615, 0.098, 0.1, -0.012], [1.68, 0.103, 0.114, -0.01], [1.79, 0.112, 0.125, -0.008]], 0.98, 2 * PI - 0.98, m, { seg: 20 });
  // Visor: two cheek plates meeting in a prow, with breaths punched through.
  shell(r, B.head, [[1.632, 0.082, 0.1, 0.006], [1.69, 0.1, 0.126, 0.006], [1.752, 0.112, 0.133, -0.002]], -1.12, 1.12, m, { keel: 0.24, seg: 14, inner: true });
  shell(r, B.head, [[1.782, 0.115, 0.131, -0.005], [1.812, 0.113, 0.13, -0.007]], -1.25, 1.25, { ...trim, trim: undefined }, { keel: 0.14, seg: 14, rim: 0.007 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) r.add(P.ball, B.head, { c: '#050406', at: [s * (0.032 + (i % 3) * 0.017), 1.715 - Math.floor(i / 3) * 0.024, 0.143 - (i % 3) * 0.0135], scale: [0.007, 0.013, 0.01] });
  if (h >= 4) r.pair(P.ball, B.head, { c: h === 5 ? '#ff5a3a' : '#7ab4ff', glow: 1.3, at: [0.037, 1.768, 0.092], scale: [0.026, 0.012, 0.014] });
  if (h === 2) r.add(tube([[0, 1.81, 0.128], [0, 1.925, 0.05], [0, 1.955, -0.03], [0, 1.88, -0.122], [0, 1.72, -0.128]], [0.008, 0.013, 0.013, 0.008], { seg: 6, steps: 16 }), B.head, trim);
  if (h === 3) {
    r.add(tube([[0, 1.9, 0.09], [0, 1.985, 0.02], [0, 1.985, -0.08], [0, 1.88, -0.155]], [0.009, 0.034, 0.036, 0.006], { seg: 8, steps: 14, squash: 1 }), B.head, { ...trim, c: '#8a2a18', metal: 0, layer: Skin.hair });
    r.pair(tube([[0.1, 1.83, 0.04], [0.155, 1.88, -0.02], [0.17, 1.96, -0.09]], [0.024, 0.016, 0.002], { seg: 6, squash: 0.5 }), B.head, trim);
  }
  if (h >= 4) {
    const e = h - 4;
    r.pair(tube([[0.088, 1.86, 0.02], [0.17, 1.9, 0.02], [0.225 + e * 0.02, 1.99, 0.0], [0.205 + e * 0.05, 2.12 + e * 0.07, -0.05 - e * 0.03]], [0.031, 0.027, 0.018, 0.002], { seg: 8, steps: 12 }), B.head, trim);
    r.add(tube([[0, 1.82, 0.13], [0, 1.94, 0.07], [0, 2.0 + e * 0.05, -0.05]], [0.012, 0.018, 0.002], { seg: 6, squash: 1.8 }), B.head, trim);
    if (e) for (const s of [-1, 1]) r.add(tube([[s * 0.05, 1.9, 0.07], [s * 0.075, 1.985, 0.03], [s * 0.08, 2.06, -0.03]], [0.014, 0.011, 0.002], { seg: 5 }), B.head, trim);
  }
}

const glowOf = (tier: number) => ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98'][Math.max(0, tier - 1)];
const ROBES = ['#4a3f5c', '#6b6450', '#6e2f22', '#2a2f62', '#54142a'];
function warlock(r: RigBuilder, a: Appearance, o: { hat?: boolean } = {}) {
  const at = Math.max(1, tierOf(a, 'armor')), pt = Math.max(1, tierOf(a, 'pants')), gt = tierOf(a, 'gloves'), bt = tierOf(a, 'boots'), t = TIERS[at - 1], cloth = ROBES[at - 1], s = { slot: Part.armor };
  const low = ROBES[pt - 1], sp = { slot: Part.pants }, edge = { c: pt === 1 ? '#a88a54' : TIERS[pt - 1].trim, metal: 0.88, layer: Skin.plate, ...sp };
  const robe: ClayOpts = { c: cloth, layer: Skin.cloth, ...s }, trim = { c: at === 1 ? '#a88a54' : t.trim, metal: 0.88, layer: Skin.plate, ...s }, skin: ClayOpts = { c: FLESH, layer: Skin.flesh };
  const boot: ClayOpts = bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots } : { c: '#2a1f18', layer: Skin.leather, slot: bt ? Part.boots : 0 };
  const glove: ClayOpts = gt ? { c: ['#3a2a20', '#4a4436', '#4a2018', '#1f2448', '#3c0e20'][gt - 1], layer: Skin.leather, slot: Part.gloves } : skin;
  human(r, { torso: robe, arm: robe, fore: gt ? glove : skin, hand: glove, leg: { c: '#2c2622' }, shin: boot, foot: boot, bulk: 0.98, waist: 0.96 });
  const inner = new THREE.Color(low).multiplyScalar(0.45).getHex();
  // Under-robe, then a darker over-robe that opens at the front.
  r.add(skirt([[0.05, 0.31, 0.29, 0.0], [0.4, 0.25, 0.225, 0.0], [0.8, 0.19, 0.155], [1.08, 0.158, 0.122]], 9, 0.13), B.skirt, { c: inner, ...sp, skin: robeSkin });
  r.add(skirt([[0.09, 0.4, 0.38, -0.03], [0.42, 0.31, 0.285, -0.02], [0.8, 0.222, 0.19, -0.004], [1.09, 0.168, 0.132]], 11, 0.12, 0.34), B.skirt, { c: low, ...sp, skin: robeSkin });
  const hem = (y: number, w: number, d: number, z: number) => r.add(tube(Array.from({ length: 41 }, (_, i) => { const q = 0.34 + (i / 40) * (2 * PI - 0.68), f = 1 + 0.12 * (Math.cos(q * 11 + Math.sin(q) * 0.7) * 0.7 + Math.cos(q * 4.73 + 1.3) * 0.5); return [Math.sin(q) * w * f, y - Math.max(0, Math.cos(q * 11)) * 0.012, z + Math.cos(q) * d * f] as V3; }), [0.012], { seg: 5, steps: 40 }), B.skirt, { ...edge, skin: robeSkin });
  hem(0.09, 0.402, 0.382, -0.03);
  // From the third tier on, plates hang from the belt over the robe, more of them on each set.
  if (pt >= 3) for (let i = 0; i < pt - 1; i++) { const q = 0.62 + i * 0.52; r.pair(blade([[0, 0.045, 0.012], [0.1, 0.05, 0.012], [0.24, 0.038, 0.009], [0.33, 0.003, 0.003]]).rotateX(PI / 2).rotateY(q), B.skirt, { ...edge, c: i % 2 ? edge.c : TIERS[pt - 1].main, at: [Math.sin(q) * 0.19, 1.03, Math.cos(q) * 0.16], skin: robeSkin }); }
  if (gt >= 2) { const mg = suit(gt, Part.gloves); shell(r, B.foreL, [[0.9, 0.043, 0.047, 0.016, 0.392], [0.955, 0.052, 0.056, 0.01, 0.388], [1.02, 0.06, 0.064, 0.004, 0.383]], -PI, PI, mg, { seg: 12, sub: 1, inner: true }, true); r.pair(P.gem, B.foreL, { c: glowOf(gt), glow: 0.9, slot: Part.gloves, at: [0.424, 0.9, 0.03], scale: [0.018, 0.034, 0.028] }); spines(r, gt, mg, true, false); }
  if (bt >= 2) sabatons(r, suit(bt, Part.boots), 1.08);
  // Embroidered stole down the front, and a sash with a hanging book.
  r.add(drape(0.1, 0.13, 0.84, -0.17, { folds: 1, cols: 5, wrap: 0 }), B.skirt, { c: new THREE.Color(edge.c).multiplyScalar(0.5).getHex(), ...sp, at: [0, 1.02, 0.152], skin: robeSkin });
  for (const q of [-1, 1]) r.add(tube([[q * 0.035, 1.05, 0.128], [q * 0.05, 1.25, 0.138], [q * 0.085, 1.42, 0.128], [q * 0.105, 1.52, 0.055], [q * 0.06, 1.565, -0.07]], [0.018], { seg: 6, steps: 16, squash: 0.45 }), B.torso, trim);
  shell(r, B.hips, [[1.02, 0.172, 0.138], [1.1, 0.158, 0.124]], -PI, PI, { c: new THREE.Color(cloth).multiplyScalar(0.55).getHex(), slot: 3 }, { rim: 0 });
  r.add(P.gem, B.hips, { c: glowOf(at), glow: 0.8, at: [0, 1.06, 0.145], scale: [0.055, 0.055, 0.025], ...s });
  if (!a.offhand) r.add(P.box, B.hips, { c: '#5a2c22', layer: Skin.leather, at: [0.185, 0.92, 0.07], rot: [0, 0.35, 0.1], scale: [0.05, 0.17, 0.125] }).add(P.box, B.hips, { c: '#d8ccaa', layer: Skin.cloth, at: [0.186, 0.92, 0.074], rot: [0, 0.35, 0.1], scale: [0.036, 0.155, 0.13] });
  // Bell sleeves, cut to swing open below the wrist.
  r.pair(skirt([[0.86, 0.105, 0.125, -0.03], [1.0, 0.078, 0.088, -0.014], [1.12, 0.062, 0.066, -0.004], [1.2, 0.062, 0.066]], 7, 0.12).map((g) => g.translate(0.382, 0, 0)), B.foreL, { c: cloth, ...s });
  r.pair(new THREE.TorusGeometry(1, 0.075, 5, 22).rotateX(PI / 2), B.foreL, { ...trim, at: [0.382, 0.866, -0.03], scale: [0.106, 0.12, 0.126] });
  // Shoulder mantle.
  r.add(skirt([[1.36, 0.285, 0.2, -0.01], [1.46, 0.245, 0.17, -0.008], [1.545, 0.14, 0.118], [1.6, 0.085, 0.085]], 12, 0.055), B.torso, { c: new THREE.Color(cloth).multiplyScalar(0.72).getHex(), ...s });
  if (at >= 2) {
    shell(r, B.torso, [[1.4, 0.13, 0.13, 0, 0.255], [1.475, 0.12, 0.122, 0, 0.25], [1.545, 0.075, 0.085, 0, 0.225], [1.565, 0.01, 0.01, 0, 0.215]], -0.5, PI + 0.5, { ...trim, c: at >= 3 ? t.main : '#d8cba4', trim: t.trim, layer: at === 2 ? Skin.bone : Skin.plate, metal: at === 2 ? 0 : 0.9 }, { inner: true }, true);
    for (let i = 0; i < Math.min(3, at - 1); i++) r.pair(tube([[0.29 + i * 0.03, 1.53 - i * 0.035, -0.02], [0.37 + i * 0.03, 1.6 - i * 0.02, -0.04], [0.4 + i * 0.05, 1.7 - i * 0.03 + at * 0.012, -0.1]], [0.024, 0.017, 0.002], { seg: 6 }), B.torso, trim);
  }
  if (at >= 4) r.pair(tube([[0.09, 1.52, -0.115], [0.16, 1.66, -0.16], [0.17, 1.82, -0.18], [0.1, 1.94 + at * 0.01, -0.17]], [0.036, 0.04, 0.03, 0.003], { seg: 6, steps: 10, squash: 0.35 }), B.torso, trim);
  if (at >= 3 && !a.g) cape(r, new THREE.Color(cloth).multiplyScalar(0.62).getHexString().replace(/^/, '#'), { w0: 0.42, w1: 0.8 });

  const h = a.helmet?.[0] ?? 0, ht = TIERS[Math.max(0, h - 1)], glow = glowOf(h);
  head(r, h ? { hair: '#cfc8ba', beard: 0.09, eyes: glow, skin: '#8f6c58' } : o.hat ? { hair: '#8a8278', beard: 0.12 } : { hair: '#1f1a1c', beard: 0.05, long: true });
  if (o.hat) {
    r.add(lathe([[0.235, 1.845], [0.17, 1.853], [0.105, 1.868], [0.098, 1.93], [0.07, 2.0], [0.02, 2.05], [0, 2.055]], 24), B.head, { c: '#5a3a24', layer: Skin.leather, at: [0, 0, -0.012], rot: [-0.05, 0, 0] });
    r.add(P.ring, B.head, { c: '#c99a4a', metal: 0.8, at: [0, 1.79, -0.1], rot: [PI / 2 - 0.05, 0, 0], scale: [0.205, 0.215, 0.25] });
  }
  if (!h) return;
  const hc = new THREE.Color(ROBES[h - 1]), hood: ClayOpts = { c: `#${hc.getHexString()}`, layer: Skin.cloth, slot: 2, k: 0.04 }, c = new Clay(0.0165, hood);
  c.ball(B.head, [0, 1.808, -0.028], [0.124, 0.142, 0.138]).limb(B.head, [0, 1.86, -0.06], [0, 1.93, -0.175], 0.07, 0.022).limb(B.head, [0, 1.7, -0.05], [0, 1.57, -0.045], 0.115, 0.125);
  c.pair(B.head, B.head, (n, q) => { c.limb(n, [q * 0.094, 1.82, 0.05], [q * 0.075, 1.6, 0.075], 0.03, 0.026); });
  c.limb(B.head, [-0.07, 1.89, 0.072], [0.07, 1.89, 0.072], 0.03, 0.03);
  c.ball(B.head, [0, 1.758, 0.075], [0.08, 0.118, 0.135], { mode: 'cut', k: 0.02 }).limb(B.head, [0, 1.74, 0.0], [0, 1.5, 0.03], 0.082, 0.085, { mode: 'cut', k: 0.02 });
  r.clay(c);
  const brow = { c: ht.trim, metal: 0.9, layer: Skin.plate, slot: 2 };
  if (h >= 2) r.add(tube([[-0.095, 1.80, 0.105], [-0.05, 1.862, 0.122], [0, 1.876, 0.128], [0.05, 1.862, 0.122], [0.095, 1.80, 0.105]], [0.005, 0.013, 0.017, 0.013, 0.005], { seg: 6, steps: 14 }), B.head, brow);
  if (h >= 3) r.add(P.gem, B.head, { c: glow, glow: 1, slot: 2, at: [0, 1.882, 0.142], scale: [0.036, 0.054, 0.026] });
  if (h >= 4) for (const q of [-1, 1]) for (let i = 0; i < h - 2; i++) r.add(tube([[q * (0.045 + i * 0.035), 1.89 - i * 0.022, 0.11 - i * 0.02], [q * (0.062 + i * 0.05), 1.97 - i * 0.02, 0.09 - i * 0.04], [q * (0.06 + i * 0.066), 2.05 - i * 0.035 + (h - 4) * 0.03, 0.04 - i * 0.055]], [0.013, 0.01, 0.002], { seg: 6 }), B.head, brow);
}

const LEAF = ['#4d5a34', '#5f6c46', '#7c472a', '#2f5168', '#6a2240'];
function ranger(r: RigBuilder, a: Appearance) {
  const at = Math.max(1, tierOf(a, 'armor')), pt = Math.max(1, tierOf(a, 'pants')), gt = tierOf(a, 'gloves'), bt = tierOf(a, 'boots'), t = TIERS[at - 1], leaf = LEAF[at - 1], hard = at >= 2;
  const made = (tier: number, slot: Part): Look => (tier >= 2 ? suit(tier, slot) : { c: '#7a5636', trim: '#b08c58', metal: 0, layer: Skin.leather, slot });
  const m = made(at, Part.armor), mp = made(pt, Part.pants), mg = made(gt, Part.gloves), mb = made(bt, Part.boots);
  const shirt: ClayOpts = { c: hard ? new THREE.Color(leaf).multiplyScalar(0.8).getHexString().replace(/^/, '#') : '#8a7c5e', layer: Skin.cloth }, flesh: ClayOpts = { c: FLESH, layer: Skin.flesh };
  const hide = (tier: number, slot: Part): ClayOpts => (tier ? { c: '#4b3522', layer: Skin.leather, slot } : { c: '#6a5a40', layer: Skin.cloth });
  human(r, { torso: shirt, arm: shirt, fore: gt ? hide(gt, Part.gloves) : flesh, hand: flesh, leg: { c: '#54442f', layer: Skin.leather }, shin: hide(bt, Part.boots), foot: { c: '#4b3522', layer: Skin.leather, slot: bt ? Part.boots : 0 }, bulk: 0.94, waist: 0.95 });
  // Fitted jerkin with a scale skirt split over the thighs.
  shell(r, B.torso, [[1.075, 0.142, 0.112], [1.17, 0.138, 0.114, 0.004], [1.29, 0.17, 0.14, 0.008], [1.39, 0.184, 0.148, 0.008], [1.46, 0.165, 0.126, 0.002], [1.5, 0.12, 0.1]], -PI, PI, m, { keel: 0.045, seg: 22 });
  r.add(tube([[0.17, 1.48, 0.02], [0.05, 1.36, 0.155], [-0.09, 1.2, 0.135], [-0.15, 1.1, 0.03], [-0.08, 1.16, -0.12], [0.1, 1.4, -0.145], [0.17, 1.48, 0.02]], [0.022], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
  r.add(skirt([[0.66, 0.225, 0.2, -0.004], [0.84, 0.19, 0.16], [1.06, 0.15, 0.118]], 10, 0.1, 0.42), B.skirt, { c: LEAF[pt - 1], slot: Part.pants, skin: robeSkin });
  for (const q of [0, 1, 2]) shell(r, B.legL, [[0.7 + q * 0.075, 0.1, 0.112, 0.004, 0.128 - q * 0.005], [0.79 + q * 0.075, 0.094, 0.108, 0.002, 0.123 - q * 0.005]], 0.25, 2.5, { ...mp, skin: (_x, y) => { const k = smooth(y, 0.76, 1); return [[B.hips, k * 0.7], [B.legL, 1 - k * 0.7]]; } }, { seg: 9, sub: 1, inner: true, point: 0.02 }, true);
  belt(r, 0.158, 0.126, m.trim!);
  if (pt >= 3) cuisses(r, mp, 0.94);
  if (gt) { vambraces(r, mg, 0.94, gt >= 3); spines(r, gt, mg, true, false); }
  if (bt) { greaves(r, mb, 0.94); spines(r, bt, mb, false, true); }
  if (hard) pauldrons(r, m, 0.78 + at * 0.05, 2, { x: 0.288, y: 1.462 });
  if (at >= 4) r.pair(tube([[0.33, 1.545, 0.02], [0.41, 1.6, 0], [0.47, 1.69 + at * 0.01, -0.05]], [0.03, 0.021, 0.002], { seg: 6, squash: 0.5 }), B.armL, { ...m, c: t.trim, metal: 0.92 });
  if (!a.g) cape(r, leaf, { w0: 0.44, w1: 0.84, len: 1.2, z: -0.2 });
  r.add(skirt([[1.4, 0.25, 0.185, -0.01], [1.49, 0.205, 0.155, -0.008], [1.56, 0.115, 0.105]], 9, 0.07), B.torso, { c: leaf });
  quiver(r, tierOf(a, 'offhand'));
  const h = a.helmet?.[0] ?? 0;
  head(r, { hair: '#a8773c', soft: true, long: true });
  if (!h) return;
  const k = TIERS[h - 1], c = new Clay(0.0165, { c: LEAF[h - 1], layer: Skin.cloth, slot: 2, k: 0.04 });
  c.ball(B.head, [0, 1.818, -0.035], [0.114, 0.124, 0.126]).limb(B.head, [0, 1.85, -0.08], [0, 1.86, -0.2], 0.075, 0.018).limb(B.head, [0, 1.7, -0.05], [0, 1.555, -0.04], 0.108, 0.115);
  c.pair(B.head, B.head, (n, q) => { c.limb(n, [q * 0.09, 1.83, 0.03], [q * 0.07, 1.585, 0.05], 0.026, 0.024); });
  c.ball(B.head, [0, 1.758, 0.085], [0.08, 0.12, 0.128], { mode: 'cut', k: 0.018 }).limb(B.head, [0, 1.74, 0.0], [0, 1.5, 0.02], 0.078, 0.08, { mode: 'cut', k: 0.018 });
  r.clay(c);
  const brow = { c: k.trim, metal: Math.max(0.8, k.metal), layer: Skin.plate, slot: 2 };
  r.add(tube([[-0.092, 1.822, 0.058], [-0.045, 1.846, 0.094], [0, 1.835, 0.104], [0.045, 1.846, 0.094], [0.092, 1.822, 0.058]], [0.006, 0.009, 0.013, 0.009, 0.006], { seg: 6, steps: 14 }), B.head, brow);
  if (h >= 2) shell(r, B.head, [[1.79, 0.118, 0.13, -0.038], [1.86, 0.112, 0.124, -0.036], [1.92, 0.075, 0.085, -0.036]], 1.15, 2 * PI - 1.15, { ...brow, c: k.main, trim: k.trim }, { seg: 14, inner: true });
  if (h >= 3) r.pair(tube([[0.112, 1.83, 0.0], [0.15, 1.9, -0.05], [0.16, 2.0 + h * 0.012, -0.15]], [0.026, 0.024, 0.002], { seg: 6, squash: 0.35, steps: 8 }), B.head, brow);
  if (h >= 4) { r.pair(tube([[0.112, 1.8, -0.02], [0.17, 1.84, -0.08], [0.2, 1.91, -0.18]], [0.022, 0.02, 0.002], { seg: 6, squash: 0.35 }), B.head, brow); r.add(P.gem, B.head, { c: h === 5 ? '#ff6a92' : '#8ae0ff', glow: 1, slot: 2, at: [0, 1.848, 0.112], scale: [0.026, 0.05, 0.022] }); }
}

const RIFT = '#12b89a', COATS = ['#3f4a48', '#37474a', '#5c5d50', '#4a2723', '#1f2f4c', '#321326'];
/** A jagged line of light, as if the skin or steel had cracked and something shone through. */
const crack = (r: RigBuilder, bone: B, pts: V3[], w: number) => r.add(tube(pts, [w * 0.25, w, w * 0.7, w, w * 0.15], { seg: 5, steps: pts.length * 2, squash: 0.5 }), bone, { c: RIFT, glow: 0.75, layer: Skin.bone });
/** Plate on the shield side, a long split coat on the other, and no helmet to hide the mark. */
function riftblade(r: RigBuilder, a: Appearance) {
  const at = tierOf(a, 'armor'), pt = tierOf(a, 'pants'), gt = tierOf(a, 'gloves'), bt = tierOf(a, 'boots'), t = pal(at), hard = at >= 2, coat = COATS[at], low = COATS[pt || at];
  const m = suit(at, Part.armor), mp = suit(pt, Part.pants), mg = suit(gt, Part.gloves), mb = suit(bt, Part.boots), s = { slot: at ? Part.armor : 0 }, sp = { slot: pt ? Part.pants : 0 };
  const trim = { c: at >= 2 ? t.trim : '#a88a54', metal: 0.88, layer: Skin.plate, ...s }, dark = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
  const under: ClayOpts = hard ? { c: '#5e6068', layer: Skin.mail, metal: 0.7, slot: 0 } : { c: '#4c463e', layer: Skin.cloth }, sleeve: ClayOpts = { c: coat, layer: Skin.cloth, ...s };
  const hide: ClayOpts = { c: '#33271f', layer: Skin.leather, slot: gt ? Part.gloves : 0 }, boot: ClayOpts = bt >= 2 ? { c: mb.c, metal: mb.metal, layer: Skin.plate, slot: Part.boots } : { c: '#2c211a', layer: Skin.leather, slot: bt ? Part.boots : 0 };
  human(r, { torso: under, arm: sleeve, fore: hide, hand: hide, leg: { c: pt ? '#2d2a2c' : '#3d372f', layer: Skin.leather, ...sp }, shin: boot, foot: boot, bulk: 1.02, waist: 0.95 });
  // The coat: open at the front, cut long at the back.
  r.add(skirt([[0.24, 0.35, 0.36, -0.07], [0.5, 0.285, 0.275, -0.035], [0.82, 0.2, 0.172, -0.008], [1.1, 0.16, 0.128]], 9, 0.11, 0.62), B.skirt, { c: low, ...sp, skin: robeSkin });
  r.add(skirt([[0.27, 0.325, 0.33, -0.065], [0.5, 0.27, 0.258, -0.032], [0.82, 0.19, 0.162, -0.008], [1.1, 0.155, 0.123]], 9, 0.11, 0.66), B.skirt, { c: '#1f6f66', glow: 0.06, ...sp, skin: robeSkin });
  for (const q of [-1, 1]) r.add(tube([[q * 0.094, 1.1, 0.106], [q * 0.12, 0.82, 0.135], [q * 0.17, 0.5, 0.19], [q * 0.208, 0.25, 0.225]], [0.011], { seg: 5, steps: 12 }), B.skirt, { ...trim, ...sp, skin: robeSkin });
  if (pt) shell(r, B.legL, [[0.62, 0.108, 0.126, 0.012, 0.13], [0.76, 0.11, 0.132, 0.012, 0.122], [0.92, 0.1, 0.136, 0.006, 0.106]], -0.85, 1.9, { ...mp, skin: (_x, y) => { const k = smooth(y, 0.72, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.06, inner: true, point: 0.06 });
  if (pt >= 2) { cuisses(r, mp, 1.0); for (let i = 0; i < pt - 1; i++) { const q = -0.75 - i * 0.42; r.add(blade([[0, 0.04, 0.011], [0.12, 0.046, 0.011], [0.26, 0.034, 0.009], [0.36, 0.003, 0.003]]).rotateX(PI / 2).rotateY(q), B.skirt, { ...mp, c: i % 2 ? mp.trim : mp.c, trim: undefined, at: [Math.sin(q) * 0.185, 1.03, Math.cos(q) * 0.15], skin: robeSkin } as PartOpts); } }
  // Breastplate, worn over the coat, split by the rift.
  if (at) shell(r, B.torso, [[1.09, 0.15, 0.119], [1.18, 0.148, 0.122, 0.004], [1.3, 0.184, 0.15, 0.008], [1.4, 0.199, 0.158, 0.008], [1.47, 0.176, 0.135, 0.002], [1.52, 0.122, 0.102]], -PI, PI, m, { keel: hard ? 0.085 : 0.03, box: 2.2, seg: 24 });
  else shell(r, B.torso, [[1.08, 0.158, 0.126], [1.18, 0.154, 0.128, 0.004], [1.3, 0.192, 0.156, 0.008], [1.41, 0.203, 0.16, 0.006], [1.49, 0.16, 0.124], [1.52, 0.12, 0.1]], 0.2, 2 * PI - 0.2, { c: coat, layer: Skin.leather, trim: '#8a7658' }, { seg: 24, box: 2.2, rim: 0.006 });
  crack(r, B.torso, [[-0.085, 1.47, 0.128], [-0.04, 1.41, 0.178], [-0.075, 1.35, 0.172], [-0.015, 1.27, 0.178], [-0.05, 1.18, 0.142]], 0.012 + at * 0.001);
  crack(r, B.torso, [[-0.052, 1.4, 0.177], [0.0, 1.39, 0.186], [0.03, 1.345, 0.176], [0.08, 1.33, 0.163], [0.105, 1.28, 0.143]], 0.008);
  r.add(tube([[-0.18, 1.48, 0.02], [-0.03, 1.33, 0.176], [0.13, 1.14, 0.12], [0.15, 1.08, 0.02], [0.08, 1.14, -0.13], [-0.1, 1.4, -0.152], [-0.18, 1.48, 0.02]], [0.021], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
  // A high collar that stands open at the throat.
  shell(r, B.torso, [[1.5, 0.125, 0.112, -0.01], [1.58, 0.112, 0.112, -0.022], [1.68, 0.138 + at * 0.004, 0.142, -0.034]], 0.95, 2 * PI - 0.95, { c: dark(coat, 1.1), layer: Skin.cloth, ...s, trim: trim.c }, { inner: true, seg: 16 });
  belt(r, 0.166, 0.134, trim.c);
  r.add(tube([[-0.15, 1.06, 0.06], [-0.06, 1.0, 0.148], [0.08, 0.955, 0.14], [0.17, 0.93, 0.03], [0.1, 0.98, -0.12], [-0.08, 1.05, -0.128], [-0.15, 1.06, 0.06]], [0.017], { seg: 6, steps: 28, squash: 0.4, loop: true }), B.hips, { c: BELT, layer: Skin.leather });
  // All the weight sits on the left shoulder.
  const big = at ? m : ({ c: '#5d4432', layer: Skin.leather, trim: '#8a7658' } satisfies Look);
  pauldrons(r, big, 0.98 + at * 0.055, hard ? 4 : 2, { one: true });
  if (hard) shell(r, B.armL, [[1.5, 0.07, 0.09, 0.0, 0.2], [1.6, 0.03, 0.115, 0.0, 0.225], [1.68 + at * 0.012, 0.012, 0.1, 0.0, 0.235]], 0, PI, m, { inner: true, seg: 9 });
  for (let i = 0; i < at - 2; i++) r.add(tube([[0.335 + i * 0.034, 1.6 - i * 0.026, 0.05 - i * 0.05], [0.4 + i * 0.05, 1.68 - i * 0.02 + at * 0.01, 0.035 - i * 0.055], [0.41 + i * 0.08, 1.79 - i * 0.03 + at * 0.02, -0.01 - i * 0.07]], [0.032, 0.021, 0.002], { seg: 6 }), B.armL, trim);
  shell(r, B.armR, [[1.44, 0.112, 0.116, 0, -0.302], [1.5, 0.1, 0.106, 0, -0.294], [1.545, 0.05, 0.058, 0, -0.276]], PI - 0.4, 2 * PI + 0.4, { c: '#4a3626', layer: Skin.leather, trim: trim.c }, { inner: true, seg: 12 });
  // The mark runs down the sword arm.
  crack(r, B.armR, [[-0.335, 1.4, 0.062], [-0.372, 1.35, 0.052], [-0.35, 1.3, 0.066], [-0.39, 1.24, 0.045], [-0.372, 1.19, 0.052]], 0.01);
  crack(r, B.foreR, [[-0.395, 1.15, 0.046], [-0.425, 1.1, 0.03], [-0.402, 1.05, 0.05], [-0.43, 1.0, 0.03], [-0.41, 0.94, 0.04]], 0.01);
  if (gt) { shell(r, B.foreL, [[0.925, 0.043, 0.046, 0.008, 0.39], [1.0, 0.049, 0.053, 0.005, 0.385], [1.1, 0.064, 0.067, 0.002, 0.377], [1.16, 0.07, 0.074, 0, 0.373]], -PI, PI, mg, { seg: 12 }, true); if (gt >= 2) { shell(r, B.foreL, [[1.115, 0.055, 0.08, -0.01, 0.41], [1.18, 0.072, 0.108, -0.014, 0.4], [1.25, 0.05, 0.078, -0.01, 0.395]], 0.35, PI - 0.35, mg, { inner: true, seg: 8 }); spines(r, gt, mg, true, false); } }
  if (bt) { greaves(r, mb, 1.0); if (bt >= 2) sabatons(r, mb, 1.0); spines(r, bt, mb, false, true); }
  if (at >= 3) cape(r, dark(coat, 0.8), { x: 0.14, w0: 0.3, w1: 0.5, len: 1.12, folds: 3, trim: trim.c });
  head(r, { hair: '#6f6c68', skin: '#b28d78', long: true });
  r.add(new THREE.SphereGeometry(1, 8, 6), B.head, { c: RIFT, glow: 1.2, layer: Skin.bone, at: [-0.032, 1.7755, 0.0838], scale: [0.0088, 0.0072, 0.005] });
  // A few strands across the brow, and the mark down one cheek.
  const lock: ClayOpts = { c: '#8a8780', layer: Skin.hair, k: 0.008 }, c = new Clay(0.011, lock);
  c.limb(B.head, [0.03, 1.905, 0.03], [0.062, 1.862, 0.086], 0.015, 0.01).limb(B.head, [0.062, 1.862, 0.086], [0.07, 1.785, 0.088], 0.01, 0.003).limb(B.head, [0.05, 1.895, 0.02], [0.088, 1.84, 0.058], 0.015, 0.01).limb(B.head, [0.088, 1.84, 0.058], [0.092, 1.75, 0.055], 0.01, 0.003);
  r.clay(c);
  crack(r, B.head, [[-0.05, 1.815, 0.083], [-0.043, 1.79, 0.093], [-0.055, 1.762, 0.081], [-0.046, 1.735, 0.081], [-0.052, 1.708, 0.062]], 0.0046);
}

/** What the second class adds: each one is told from afar by what it wears on its back. */
function raised(r: RigBuilder, cls: ClassId, a: Appearance) {
  const at = tierOf(a, 'armor'), i = Math.max(0, at - 1);
  if (cls === 'knight') {
    const gold = { c: '#d3a04a', metal: 0.95, layer: Skin.plate }, fur = new Clay(0.021, { c: ['#5a4634', '#4a3c30', '#6b6358', '#3b2620', '#332824'][i], layer: Skin.hair, k: 0.03 });
    // A war cloak under a mantle of fur, held by two gold clasps and a chain.
    cape(r, ['#5a2422', '#64231f', '#6d1f1c', '#631417', '#7a1020'][i], { w0: 0.56, w1: 1.04, len: 1.38, trim: gold.c, y: 1.52 });
    for (let k = 0; k < 17; k++) {
      const q = 0.62 + (k / 16) * (2 * PI - 1.24), sn = Math.sin(q), cs = Math.cos(q), l = 0.06 + 0.035 * Math.abs(Math.sin(k * 5.3));
      fur.limb(B.torso, [sn * 0.13, 1.555, cs * 0.1 - 0.015], [sn * 0.235, 1.525, cs * 0.165 - 0.02], 0.04, 0.048).limb(B.torso, [sn * 0.235, 1.525, cs * 0.165 - 0.02], [sn * 0.285, 1.49 - l, cs * 0.2 - 0.025], 0.042, 0.011);
    }
    r.clay(fur);
    for (const q of [-1, 1]) {
      r.add(P.cyl, B.torso, { ...gold, at: [q * 0.125, 1.495, 0.14], rot: [PI / 2 - 0.25, 0, 0], scale: [0.085, 0.022, 0.085] }).add(new THREE.TorusGeometry(0.043, 0.008, 6, 20), B.torso, { ...gold, at: [q * 0.125, 1.498, 0.151], rot: [-0.25, 0, 0] });
      r.add(P.gem, B.torso, { c: '#ff3a2a', glow: 0.7, at: [q * 0.125, 1.499, 0.158], scale: [0.034, 0.034, 0.02] });
    }
    for (let k = 0; k < 13; k++) { const x = -0.105 + k * 0.0175, sag = 1 - (x / 0.115) ** 2; r.add(new THREE.TorusGeometry(0.0125, 0.0042, 5, 10), B.torso, { ...gold, at: [x, 1.482 - sag * 0.062, 0.166 + sag * 0.022], rot: [k % 2 ? PI / 2.3 : 0.1, 0, -Math.atan(x * 9)] }); }
  } else if (cls === 'warlock') {
    const gold = { c: '#d9b45e', metal: 0.95, layer: Skin.plate }, glow = { c: '#2f62f0', glow: 0.8, layer: Skin.bone }, C: V3 = [0, 1.72, -0.29];
    cape(r, ['#22264a', '#2b3258', '#3a1e3c', '#161b46', '#33102c'][i], { w0: 0.5, w1: 1.0, len: 1.4, trim: gold.c });
    // An orrery stands behind the head: rings of gold, and the stars that ride on them.
    r.add(new THREE.TorusGeometry(0.35, 0.011, 7, 56), B.torso, { ...gold, at: C }).add(new THREE.TorusGeometry(0.315, 0.005, 5, 56), B.torso, { ...glow, at: C });
    r.add(new THREE.TorusGeometry(0.27, 0.007, 6, 48), B.torso, { ...gold, at: C, rot: [0.95, 0.35, 0] }).add(new THREE.TorusGeometry(0.235, 0.006, 6, 48), B.torso, { ...gold, at: C, rot: [-0.8, 0.6, 0] });
    for (let k = 0; k < 24; k++) { const q = (k / 24) * PI * 2, big = k % 6 === 0; r.add(P.box, B.torso, { ...gold, at: [Math.cos(q) * 0.368, C[1] + Math.sin(q) * 0.368, C[2]], rot: [0, 0, q], scale: [big ? 0.05 : 0.022, 0.007, 0.007] }); }
    for (let k = 0; k < 7; k++) { const q = 0.35 + (k * PI * 2) / 7, d = k % 2 ? 0.315 : 0.35; r.add(P.gem, B.torso, { ...glow, glow: 1.1, at: [Math.cos(q) * d, C[1] + Math.sin(q) * d, C[2] + 0.004], scale: [0.032, 0.055, 0.032] }); }
    r.add(tube([[0, 1.4, -0.2], [0, 1.46, -0.3], C], [0.016, 0.013, 0.006], { seg: 6, steps: 8 }), B.torso, gold);
    // A star at the throat.
    for (let k = 0; k < 4; k++) r.add(P.gem, B.torso, { ...(k % 2 ? gold : glow), at: [0, 1.475, 0.15], rot: [-0.25, 0, (k * PI) / 4], scale: [0.016, k % 2 ? 0.075 : 0.115, 0.012] });
  } else if (cls === 'ranger') {
    const silver = { c: '#cfd8e8', metal: 0.95, layer: Skin.plate }, light = { c: '#5aa8e8', glow: 0.7, layer: Skin.bone };
    cape(r, ['#2c4a4c', '#3a5458', '#4a2f2c', '#1f3a5c', '#432040'][i], { w0: 0.48, w1: 0.96, len: 1.34, z: -0.2, trim: silver.c });
    // The new moon rides behind the shoulders, horns up.
    const moon = (d: number, w: number, z: number) => tube(Array.from({ length: 15 }, (_, k): V3 => { const q = PI * 1.5 + ((k / 14) * 2 - 1) * 2.25; return [Math.cos(q) * d, 1.76 + Math.sin(q) * d, z]; }), [0.002, w * 0.6, w, w * 0.6, 0.002], { seg: 8, steps: 42 });
    r.add(moon(0.36, 0.046, -0.29), B.torso, silver).add(moon(0.306, 0.013, -0.285), B.torso, light);
    r.add(P.gem, B.torso, { ...light, at: [0, 1.4, -0.33], scale: [0.045, 0.075, 0.045] }).add(tube([[0, 1.36, -0.19], [0, 1.4, -0.29]], [0.014, 0.012], { seg: 6, steps: 3 }), B.torso, silver);
    // Long white feathers fan from both shoulders.
    for (let k = 0; k < 6; k++) {
      const u = k / 5, g = blade([[0, 0.012, 0.005], [0.06, 0.03, 0.006], [0.2 + u * 0.05, 0.034, 0.005], [0.3 + u * 0.06, 0.017, 0.003], [0.34 + u * 0.07, 0.002, 0.001]], 0.12).rotateZ(PI / 2).rotateX(0.5 + u * 0.55).rotateY(PI / 2 + (u - 0.35) * 1.5);
      r.pair(g, B.armL, { c: k % 2 ? '#dfe6ee' : '#f4f2ea', layer: Skin.cloth, at: [0.235, 1.535 - u * 0.01, 0.055 - u * 0.12] });
    }
    r.pair(P.gem, B.armL, { ...light, at: [0.25, 1.545, 0.03], scale: [0.04, 0.05, 0.04] });
    r.add(P.gem, B.torso, { ...light, at: [0, 1.5, 0.125], scale: [0.03, 0.05, 0.02] });
  }
}

const WORN = ['helmet', 'armor', 'weapon', 'gloves', 'pants', 'boots', 'offhand'] as const;
export function heroGeometry(cls: ClassId, a: Appearance) {
  const [arms, held] = [a.wc ?? CLASSES[cls].arms[0], a.oc ?? CLASSES[cls].arms[0]], key = `${cls}|${WORN.map((s) => a[s]?.[0] ?? 0).join()}|${arms}|${held}|${a.g ?? 0}`;
  let g = cache.get(key);
  if (g) cache.delete(key);
  else {
    const r = new RigBuilder();
    if (cls === 'knight') knight(r, a); else if (cls === 'warlock') warlock(r, a); else if (cls === 'ranger') ranger(r, a); else riftblade(r, a);
    if (a.g) raised(r, cls, a);
    const w = a.weapon?.[0], o = a.offhand?.[0];
    if (w) (arms === 'knight' ? greatsword : arms === 'warlock' ? staff : bow)(r, w);
    if (o && cls !== 'ranger') (held === 'knight' ? shield : tome)(r, o);
    g = r.build();
  }
  // Five pieces make for many combinations, so only the ones seen last are kept. A hero still on screen holds on to its own.
  cache.set(key, g);
  if (cache.size > 90) {
    // Freed on the card as well. If somebody far away still wears it, it is sent again when next drawn.
    const old = cache.keys().next().value!;
    cache.get(old)!.dispose();
    cache.delete(old);
  }
  return g;
}

const PART: Partial<Record<EquipSlot, Part>> = { weapon: Part.weapon, helmet: Part.helmet, armor: Part.armor, gloves: Part.gloves, pants: Part.pants, boots: Part.boots, offhand: Part.offhand };
/** A single piece of gear without its wearer, at the lighter level of detail. */
export function gearGeometry(slot: EquipSlot, cls: ArmsId, tier: number) {
  const low = detail.low, r = new RigBuilder(), a = outfit(1, { armor: null, gloves: null, pants: null, boots: null });
  detail.low = true;
  if (slot === 'weapon') (cls === 'knight' ? greatsword : cls === 'warlock' ? staff : bow)(r, tier);
  else if (slot === 'offhand') { if (cls === 'ranger') quiver(r, tier); else (cls === 'knight' ? shield : tome)(r, tier, 0); }
  else knight(r, { ...a, [slot]: [tier, 0] });
  detail.low = low;
  const g = r.build(PART[slot]);
  // A pair of gauntlets hangs an arm's span apart. In a picture they lie side by side.
  if (slot === 'gloves') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * 0.22); }
  return g;
}

/** Rings and pendants, which are too small to see on a hero. */
export function trinketGeometry(ring: boolean, stone: string, tier: number) {
  const r = new RigBuilder(), gold = { c: ['#b9b4a8', '#d8b45a', '#c9d2e8', '#a8835a', '#e8cf8a'][(tier - 1) % 5], metal: 0.95, layer: Skin.plate }, gem = { c: stone, glow: 0.18, layer: Skin.bone };
  if (ring) {
    r.add(new THREE.TorusGeometry(0.3, 0.045, 10, 40), B.torso, { ...gold, at: [0, 0, 0], scale: [1, 1, 1.5] });
    r.add(new THREE.TorusGeometry(0.3, 0.014, 6, 40), B.torso, { ...gold, at: [0, 0, 0.066] }).add(new THREE.TorusGeometry(0.3, 0.014, 6, 40), B.torso, { ...gold, at: [0, 0, -0.066] });
    r.add(P.cyl, B.torso, { ...gold, at: [0, 0.335, 0], scale: [0.2, 0.07, 0.2] });
    r.add(new THREE.IcosahedronGeometry(0.5, 0), B.torso, { ...gem, at: [0, 0.42, 0], scale: [0.21, 0.19, 0.21] });
    for (let i = 0; i < 4; i++) { const q = PI / 4 + (i * PI) / 2, c = Math.cos(q), s = Math.sin(q); r.add(tube([[c * 0.09, 0.34, s * 0.09], [c * 0.125, 0.41, s * 0.125], [c * 0.085, 0.48, s * 0.085]], [0.017, 0.014, 0.008], { seg: 5, steps: 6 }), B.torso, gold); }
  } else {
    const chain: V3[] = Array.from({ length: 25 }, (_, i) => { const q = (i / 24) * PI * 2; return [Math.sin(q) * 0.27 * (1 - 0.35 * Math.max(0, -Math.cos(q)) ** 2), 0.2 + Math.cos(q) * 0.3, 0]; });
    chain.forEach(([x, y], i) => { if (i < 24) r.add(new THREE.TorusGeometry(0.026, 0.009, 5, 12), B.torso, { ...gold, at: [x, y, 0], rot: [i % 2 ? PI / 2.4 : 0, i % 2 ? 0.6 : 0, Math.atan2(x, y - 0.2)], scale: [1, 1.35, 1] }); });
    r.add(new THREE.TorusGeometry(0.115, 0.022, 8, 28), B.torso, { ...gold, at: [0, -0.25, 0], scale: [1, 1.2, 1] });
    r.add(new THREE.IcosahedronGeometry(0.5, 0), B.torso, { ...gem, at: [0, -0.25, 0.012], scale: [0.19, 0.24, 0.1] });
    for (const q of [0.8, 2.34, 3.94, 5.48]) r.add(tube([[Math.cos(q) * 0.11, -0.25 + Math.sin(q) * 0.13, 0], [Math.cos(q) * 0.17, -0.25 + Math.sin(q) * 0.2, 0], [Math.cos(q + 0.25) * 0.215, -0.25 + Math.sin(q + 0.25) * 0.25, 0]], [0.018, 0.012, 0.002], { seg: 5, steps: 6 }), B.torso, gold);
    r.add(P.ball, B.torso, { ...gold, at: [0, -0.09, 0], scale: 0.05 });
  }
  return r.build();
}

/** What teaches a skill: for warlocks a rolled scroll with a seal, for the others a glass orb in a bronze claw. */
export function lessonGeometry(scroll: boolean, hue: string) {
  const r = new RigBuilder(), bronze = { c: '#a8834e', metal: 0.95, layer: Skin.plate }, light = { c: hue, glow: 0.3, layer: Skin.bone }, deep = `#${new THREE.Color(hue).multiplyScalar(0.16).getHexString()}`;
  if (scroll) {
    const page = { c: '#d3bd90', layer: Skin.cloth };
    r.add(new THREE.CylinderGeometry(0.16, 0.16, 0.86, 22, 1), B.torso, page);
    // The loose edge of the sheet, and the turns of the roll at each end.
    r.add(tube([[0.13, -0.43, 0.1], [0.2, -0.43, 0.13], [0.26, -0.43, 0.08]], [0.008], { seg: 5 }), B.torso, page).add(chamferBox(0.13, 0.86, 0.014, 0.004), B.torso, { ...page, at: [0.19, 0, 0.115], rot: [0, 0.35, 0] });
    for (const y of [-1, 1]) {
      for (const q of [0.05, 0.085, 0.115, 0.145]) r.add(new THREE.TorusGeometry(q, 0.006, 5, 22), B.torso, { c: '#8a7146', layer: Skin.cloth, at: [0, y * 0.432, 0], rot: [PI / 2, 0, 0] });
      r.add(P.cyl, B.torso, { ...bronze, at: [0, y * 0.47, 0], scale: [0.09, 0.09, 0.09] }).add(P.ball, B.torso, { ...bronze, at: [0, y * 0.545, 0], scale: [0.12, 0.1, 0.12] }).add(new THREE.TorusGeometry(0.052, 0.012, 6, 20), B.torso, { ...bronze, at: [0, y * 0.51, 0], rot: [PI / 2, 0, 0] });
    }
    r.add(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 22, 1, true), B.torso, { c: hue, layer: Skin.cloth });
    for (const x of [-1, 1]) r.add(chamferBox(0.08, 0.27, 0.01, 0.003), B.torso, { c: hue, layer: Skin.cloth, at: [x * 0.055, -0.2, 0.172], rot: [0.05, 0, x * 0.2] });
    r.add(P.cyl, B.torso, { c: '#7a1f26', layer: Skin.bone, at: [0, 0, 0.18], rot: [PI / 2, 0, 0], scale: [0.21, 0.04, 0.21] }).add(new THREE.IcosahedronGeometry(0.5, 0), B.torso, { ...light, at: [0, 0, 0.205], scale: [0.1, 0.1, 0.04] });
  } else {
    r.add(new THREE.SphereGeometry(0.3, 28, 20), B.torso, { c: deep, metal: 0.55, glow: 0.05, layer: Skin.bone, at: [0, 0.08, 0] });
    // The skill turns inside the glass: three arms that wind towards a bright heart.
    for (let k = 0; k < 3; k++) {
      const arm = Array.from({ length: 9 }, (_, i): V3 => { const q = (k / 3) * PI * 2 + i * 0.42, d = 0.05 + i * 0.03; return [Math.cos(q) * d, 0.08 + Math.sin(q) * d, Math.sqrt(Math.max(0, 0.302 * 0.302 - d * d))]; });
      r.add(tube(arm, arm.map((_, i) => 0.026 * (1 - i / 10)), { seg: 6, steps: 24 }), B.torso, light);
    }
    r.add(P.ball, B.torso, { c: '#ffffff', glow: 0.6, layer: Skin.bone, at: [0, 0.08, 0.285], scale: 0.09 });
    r.add(new THREE.TorusGeometry(0.2, 0.026, 8, 32), B.torso, { ...bronze, at: [0, -0.175, 0], rot: [PI / 2, 0, 0] }).add(P.cyl, B.torso, { ...bronze, at: [0, -0.29, 0], scale: [0.2, 0.06, 0.2] }).add(new THREE.CylinderGeometry(0.07, 0.17, 0.1, 18, 1), B.torso, { ...bronze, at: [0, -0.23, 0] });
    for (let i = 0; i < 4; i++) {
      const q = PI / 4 + (i * PI) / 2, c = Math.cos(q), n = Math.sin(q), at = (d: number, y: number): V3 => [c * d, y, n * d];
      r.add(tube([at(0.1, -0.27), at(0.25, -0.2), at(0.335, -0.02), at(0.325, 0.16), at(0.25, 0.29)], [0.036, 0.034, 0.026, 0.018, 0.004], { seg: 7, steps: 14 }), B.torso, bronze);
    }
  }
  return r.build();
}

/** Proofs for the trials: a sealed letter, three broken keepsakes, and what two rulers leave behind. */
export function tokenGeometry(id: string, hue: string) {
  const r = new RigBuilder(), gold = { c: '#c9a052', metal: 0.95, layer: Skin.plate }, light = { c: hue, glow: 0.45, layer: Skin.bone }, dark = `#${new THREE.Color(hue).multiplyScalar(0.3).getHexString()}`;
  const spike = (w: number, h: number, seg = 5) => [new THREE.CylinderGeometry(w * 0.86, w, h * 0.6, seg, 1).translate(0, h * 0.3, 0), new THREE.CylinderGeometry(0, w * 0.86, h * 0.4, seg, 1).translate(0, h * 0.8, 0)];
  if (id === 'token_writ') {
    const page = { c: '#d8c496', layer: Skin.cloth };
    r.add(chamferBox(0.94, 0.62, 0.05, 0.012), B.torso, page);
    for (const x of [-1, 1]) r.add(tube([[x * 0.46, 0.3, 0.03], [x * 0.2, 0.06, 0.036], [0, -0.06, 0.04]], [0.012], { seg: 5, steps: 6 }), B.torso, { c: '#a08850', layer: Skin.cloth });
    r.add(chamferBox(0.1, 0.63, 0.058, 0.005), B.torso, { c: '#7a1f26', layer: Skin.cloth, at: [0.27, 0, 0] }).add(chamferBox(0.95, 0.09, 0.06, 0.005), B.torso, { c: '#7a1f26', layer: Skin.cloth, at: [0, -0.06, 0] });
    r.add(P.cyl, B.torso, { c: '#a02a2a', layer: Skin.bone, at: [0.27, -0.06, 0.045], rot: [PI / 2, 0, 0], scale: [0.28, 0.05, 0.28] }).add(new THREE.TorusGeometry(0.085, 0.016, 6, 24), B.torso, { c: '#c84a40', layer: Skin.bone, at: [0.27, -0.06, 0.072] }).add(P.gem, B.torso, { ...light, at: [0.27, -0.06, 0.075], scale: [0.08, 0.1, 0.03] });
  } else if (id === 'token_knight') {
    // The hilt and a hand's breadth of blade, still hot where it snapped.
    r.add(tube([[0, -0.5, 0], [0, -0.16, 0]], [0.038, 0.042], { seg: 9, steps: 3 }), B.torso, { c: '#3a271c', layer: Skin.leather });
    for (let i = 0; i < 6; i++) r.add(new THREE.TorusGeometry(0.042, 0.007, 5, 16), B.torso, { ...gold, at: [0, -0.46 + i * 0.055, 0], rot: [PI / 2 - 0.25, 0, 0] });
    r.add(P.ball, B.torso, { ...gold, at: [0, -0.55, 0], scale: 0.13 }).add(tube([[-0.29, -0.05, 0], [-0.17, -0.13, 0], [0, -0.13, 0], [0.17, -0.13, 0], [0.29, -0.05, 0]], [0.02, 0.034, 0.05, 0.034, 0.02], { seg: 7, steps: 16 }), B.torso, gold).add(P.gem, B.torso, { ...light, at: [0, -0.13, 0.05], scale: [0.08, 0.08, 0.05] });
    r.add(blade([[0, 0.105, 0.026], [0.3, 0.1, 0.024], [0.42, 0.092, 0.022], [0.47, 0.03, 0.02], [0.58, 0.012, 0.012]]).rotateX(-PI / 2), B.torso, { c: '#b9bec8', metal: 0.95, layer: Skin.plate, at: [0, -0.1, 0] });
    r.add(tube([[-0.1, 0.27, 0], [-0.04, 0.33, 0], [0.0, 0.46, 0], [0.04, 0.36, 0], [0.09, 0.31, 0]], [0.014], { seg: 5, steps: 14 }), B.torso, { ...light, glow: 0.9 });
    r.add(blade([[0, 0.012, 0.01], [0.08, 0.05, 0.018], [0.2, 0.004, 0.004]]).rotateX(-PI / 2).rotateZ(-0.5), B.torso, { c: '#b9bec8', metal: 0.95, layer: Skin.plate, at: [0.2, 0.3, 0] });
  } else if (id === 'token_warlock') {
    r.add(new THREE.SphereGeometry(0.33, 24, 16), B.torso, { c: dark, metal: 0.4, glow: 0.12, layer: Skin.bone, at: [0, 0.06, 0], scale: [1, 1.12, 1] });
    for (const q of [0.1, 1.5, 2.7, 4.0, 5.3]) r.add(tube(Array.from({ length: 6 }, (_, i): V3 => { const p = 0.25 + i * 0.32, w = q + Math.sin(i * 2.6 + q) * 0.24; return [Math.sin(p) * Math.sin(w) * 0.336, 0.06 + Math.cos(p) * 0.375, Math.sin(p) * Math.cos(w) * 0.336]; }), [0.004, 0.015, 0.011, 0.014, 0.003], { seg: 5, steps: 12 }), B.torso, { ...light, glow: 0.95 });
    r.add(P.cyl, B.torso, { ...gold, at: [0, 0.47, 0], scale: [0.2, 0.08, 0.2] }).add(new THREE.TorusGeometry(0.08, 0.02, 7, 20), B.torso, { ...gold, at: [0, 0.57, 0] }).add(P.cyl, B.torso, { ...gold, at: [0, -0.34, 0], scale: [0.24, 0.07, 0.24] });
    for (let i = 0; i < 4; i++) { const q = PI / 4 + (i * PI) / 2, c = Math.cos(q), n = Math.sin(q); r.add(tube([[c * 0.09, 0.45, n * 0.09], [c * 0.34, 0.26, n * 0.34], [c * 0.37, 0.02, n * 0.37], [c * 0.27, -0.24, n * 0.27], [c * 0.1, -0.35, n * 0.1]], [0.016, 0.02, 0.02, 0.02, 0.016], { seg: 6, steps: 16 }), B.torso, gold); }
  } else if (id === 'token_ranger') {
    r.add(lathe([[0, -0.42], [0.14, -0.39], [0.25, -0.28], [0.29, -0.13], [0.25, 0.04], [0.15, 0.22], [0.06, 0.38], [0, 0.5]], 9), B.torso, { c: hue, metal: 0.25, glow: 0.22, layer: Skin.bone });
    r.add(P.ball, B.torso, { c: '#ffffff', glow: 0.8, layer: Skin.bone, at: [-0.05, -0.1, 0.24], scale: [0.09, 0.14, 0.05] });
    r.add(tube(Array.from({ length: 13 }, (_, k): V3 => { const q = PI * 1.5 + ((k / 12) * 2 - 1) * 2.05; return [Math.cos(q) * 0.4, -0.04 + Math.sin(q) * 0.4, 0]; }), [0.003, 0.04, 0.055, 0.04, 0.003], { seg: 7, steps: 32 }), B.torso, { c: '#cfd8e8', metal: 0.95, layer: Skin.plate });
  } else if (id === 'token_crown') {
    const iron = { c: '#5a4a48', metal: 0.92, layer: Skin.plate }, on = (q: number, y: number, d = 0.46): V3 => [Math.sin(q) * d, y, Math.cos(q) * d - 0.3];
    r.add(plate([[-0.3, 0.46, 0.46, -0.3], [-0.16, 0.45, 0.45, -0.3], [-0.04, 0.47, 0.47, -0.3]], -1.05, 0.95, { inner: true, seg: 16 }).parts, B.torso, iron);
    for (const y of [-0.3, -0.04]) r.add(tube([-1.05, -0.5, 0, 0.5, 0.95].map((q) => on(q, y, 0.475)), [0.022], { seg: 6, steps: 18 }), B.torso, { ...iron, c: '#8a6a4a' });
    for (const [q, h] of [[-0.85, 0.34], [-0.42, 0.42], [0.02, 0.62], [0.46, 0.4], [0.82, 0.2]]) r.add(tube([on(q, -0.06), on(q, h * 0.5, 0.5), on(q + 0.05, h, 0.44)], [0.05, 0.034, 0.003], { seg: 6, steps: 8 }), B.torso, iron);
    r.add(P.gem, B.torso, { ...light, glow: 1, at: on(0.02, -0.16, 0.49), scale: [0.14, 0.18, 0.08] });
    r.add(tube([on(0.95, -0.32), on(0.9, -0.22), on(0.98, -0.14), on(0.92, -0.02)], [0.016], { seg: 5, steps: 8 }), B.torso, light).add(tube([on(-1.05, -0.32), on(-1.0, -0.2), on(-1.07, -0.12), on(-1.03, -0.02)], [0.016], { seg: 5, steps: 8 }), B.torso, light);
  } else {
    // A heart of ice, with a colder light in it.
    for (const [x, y, z, w, h, a, b] of [[-0.12, -0.36, 0, 0.17, 0.78, 0.24, 0], [0.13, -0.36, 0.02, 0.16, 0.74, -0.27, 0.05], [0, -0.44, 0.08, 0.14, 0.62, 0, 0.1], [-0.05, -0.38, -0.08, 0.13, 0.7, 0.06, -0.12], [0.24, -0.16, -0.02, 0.08, 0.4, -0.62, 0], [-0.24, -0.14, 0, 0.075, 0.38, 0.66, 0.05]]) r.add(spike(w, h, 6), B.torso, { c: hue, metal: 0.2, glow: 0.2, layer: Skin.bone, at: [x, y, z], rot: [b, x * 3, a] });
    r.add(P.ball, B.torso, { c: '#f2fdff', glow: 1.1, layer: Skin.bone, at: [0, -0.02, 0.17], scale: [0.13, 0.16, 0.1] });
    r.add(tube([[-0.3, -0.2, 0.06], [-0.1, -0.3, 0.2], [0.12, -0.26, 0.2], [0.3, -0.1, 0.05]], [0.012, 0.018, 0.018, 0.004], { seg: 5, steps: 12 }), B.torso, { c: '#c9d2e8', metal: 0.95, layer: Skin.plate });
  }
  return r.build();
}

// ---------------------------------------------------------------- monsters

function skeleton(r: RigBuilder, skin: number) {
  const bone = { c: skin ? '#a8987a' : '#cdbf9c', layer: Skin.bone }, dark = '#1a110b';
  const long = (n: B, a: V3, b: V3, w: number) => { const m: V3 = [mid(a[0], b[0], 0.5), mid(a[1], b[1], 0.5), mid(a[2], b[2], 0.5) + 0.008]; r.pair(tube([a, [mid(a[0], b[0], 0.12), mid(a[1], b[1], 0.12), a[2]], m, [mid(a[0], b[0], 0.88), mid(a[1], b[1], 0.88), b[2]], b], [w * 1.75, w * 1.1, w * 0.85, w * 1.1, w * 1.7], { seg: 7, steps: 10 }), n, bone); };
  long(B.legL, [0.105, 0.95, 0], [0.142, 0.555, 0.005], 0.023);
  long(B.shinL, [0.144, 0.505, 0.005], [0.15, 0.09, -0.005], 0.02); long(B.shinL, [0.168, 0.48, -0.012], [0.168, 0.1, -0.02], 0.0085);
  r.pair(P.ball, B.shinL, { ...bone, at: [0.143, 0.535, 0.038], scale: [0.05, 0.058, 0.036] });
  for (let i = 0; i < 4; i++) r.pair(tube([[0.15, 0.065, -0.01], [0.128 + i * 0.022, 0.045, 0.07], [0.118 + i * 0.028, 0.018, 0.15 - i * 0.012]], [0.021, 0.012, 0.009], { seg: 5 }), B.shinL, bone);
  r.pair(P.ball, B.shinL, { ...bone, at: [0.15, 0.03, -0.045], scale: [0.05, 0.05, 0.075] });
  long(B.armL, [0.3, 1.455, 0], [0.364, 1.19, 0], 0.0185); long(B.foreL, [0.362, 1.165, 0], [0.384, 0.92, 0.012], 0.0125); long(B.foreL, [0.38, 1.17, -0.012], [0.402, 0.925, 0.002], 0.0115);
  for (let i = 0; i < 4; i++) r.pair(tube([[0.388 + (i - 1.5) * 0.004, 0.905, 0.0 + i * 0.018], [0.418, 0.868, i * 0.02], [0.402, 0.832, 0.004 + i * 0.02], [0.378, 0.838, 0.006 + i * 0.02]], [0.009, 0.0085, 0.0075, 0.005], { seg: 5 }), B.foreL, bone);
  // Pelvis, spine and a cage of real ribs.
  const c = new Clay(0.0145, { ...bone, k: 0.022 });
  c.pair(B.hips, B.hips, (n, q) => { c.ball(n, [q * 0.082, 0.985, -0.012], [0.07, 0.07, 0.032], { rot: [0.3, q * 0.55, 0] }).limb(n, [q * 0.07, 0.93, 0.02], [0, 0.925, 0.045], 0.018, 0.016); }).ball(B.hips, [0, 0.975, -0.055], [0.05, 0.07, 0.028]);
  c.pair(B.hips, B.hips, (n, q) => c.ball(n, [q * 0.06, 0.935, 0.0], [0.026, 0.03, 0.04], { mode: 'cut', k: 0.015 }));
  for (let i = 0; i < 11; i++) { const y = 1.03 + i * 0.052, z = -0.055 - Math.sin(i * 0.3) * 0.028; c.ball(i < 1 ? B.hips : B.torso, [0, y, z], [0.026, 0.02, 0.024], { k: 0.008 }).limb(B.torso, [0, y, z - 0.015], [0, y - 0.014, z - 0.045], 0.0085, 0.005, { k: 0.008 }); }
  c.ball(B.torso, [0, 1.37, 0.098], [0.021, 0.085, 0.01]).ball(B.torso, [0, 1.45, 0.082], [0.032, 0.022, 0.012]);
  c.pair(B.torso, B.torso, (n, q) => { c.ball(n, [q * 0.15, 1.405, -0.105], [0.058, 0.082, 0.012], { rot: [0, q * -0.35, q * 0.25] }).limb(n, [q * 0.02, 1.465, 0.083], [q * 0.145, 1.5, 0.045], 0.0125, 0.01).limb(n, [q * 0.145, 1.5, 0.045], [q * 0.285, 1.485, -0.01], 0.01, 0.015); });
  r.clay(c);
  for (let i = 0; i < 8; i++) { const y = 1.465 - i * 0.048, w = [0.088, 0.118, 0.137, 0.147, 0.15, 0.145, 0.13, 0.108][i], f = i < 6 ? 1 : 0.55; r.pair(tube([[0.012, y + 0.02, -0.092], [w * 0.75, y + 0.012, -0.095], [w, y - 0.022, -0.012], [w * mid(1, 0.8, f), y - 0.05, 0.055 * f], ...(f === 1 ? [[0.018, y - 0.05 + i * 0.006, 0.098] as V3] : [])], [0.0095, 0.0105, 0.01, 0.009, 0.007], { seg: 5, steps: 12, squash: 1.35 }), B.torso, bone); }
  // Skull: cranium, sockets, nose, teeth and a hanging jaw.
  const s = new Clay(0.0112, { ...bone, k: 0.02 });
  s.ball(B.head, [0, 1.812, -0.014], [0.081, 0.089, 0.1]).ball(B.head, [0, 1.75, 0.045], [0.05, 0.05, 0.045]).pair(B.head, B.head, (n, q) => { s.limb(n, [q * 0.068, 1.755, 0.0], [q * 0.05, 1.752, 0.066], 0.0105, 0.016); s.ball(n, [q * 0.033, 1.782, 0.092], [0.0235, 0.022, 0.034], { mode: 'cut', k: 0.01 }); s.limb(n, [q * 0.062, 1.73, 0.0], [q * 0.05, 1.672, 0.03], 0.0125, 0.0115).limb(n, [q * 0.05, 1.672, 0.03], [0, 1.655, 0.085], 0.0125, 0.015); });
  s.ball(B.head, [0, 1.75, 0.098], [0.0105, 0.017, 0.02], { mode: 'cut', k: 0.006 });
  r.clay(s);
  for (const [y, o] of [[1.708, 0], [1.683, 0.5]]) for (let i = 0; i < 8; i++) { const a = ((i + 0.5 + o * 0.2) / 8 - 0.5) * 2; r.add(P.box, B.head, { c: '#e0d4b0', layer: Skin.bone, at: [Math.sin(a) * 0.041, y, 0.05 + Math.cos(a) * 0.04], rot: [0, a, 0], scale: [0.0085, 0.017, 0.007] }); }
  r.add(P.ball, B.head, { c: dark, at: [0, 1.775, 0.02], scale: [0.12, 0.12, 0.1] });
  r.pair(P.ball, B.head, { c: skin ? '#5affc8' : '#ff8a3a', glow: 1.8, at: [0.033, 1.782, 0.072], scale: 0.021 });
  const rag = skin ? '#3c4a3c' : '#5a4432', rust = skin ? '#7d9184' : '#8a7060';
  r.add(skirt([[0.55, 0.19, 0.16], [0.8, 0.165, 0.13], [1.02, 0.14, 0.105]], 7, 0.16, 0.5), B.skirt, { c: rag, skin: robeSkin });
  r.add(drape(0.2, 0.16, 0.5, -0.02, { folds: 2, cols: 8, wrap: 0, tatter: 0.3 }), B.skirt, { c: rag, at: [0.02, 1.0, 0.125] });
  belt(r, 0.148, 0.115, rust, 1.025);
  // A scrap of hood left around the neck.
  r.add(skirt([[1.4, 0.17, 0.135, -0.01], [1.5, 0.15, 0.115, -0.01], [1.57, 0.078, 0.078], [1.62, 0.06, 0.062]], 7, 0.13), B.torso, { c: rag });
  // A notched, rusted sword.
  r.add(tube([along(-0.1), along(0.1)], [0.017, 0.017], { seg: 7, steps: 2 }), B.main, { c: '#3a271c', layer: Skin.leather });
  r.add(tube([along(0.1, 0, -0.11), along(0.115), along(0.1, 0, 0.11)], [0.012, 0.018, 0.012], { seg: 6 }), B.main, { c: rust, metal: 0.8 }); r.add(P.ball, B.main, { c: rust, metal: 0.8, at: along(-0.12), scale: 0.045 });
  r.add(blade([[0, 0.034, 0.009], [0.2, 0.036, 0.008], [0.23, 0.027, 0.008], [0.26, 0.036, 0.008], [0.52, 0.034, 0.007], [0.55, 0.026, 0.007], [0.6, 0.034, 0.007], [0.76, 0.028, 0.006], [0.88, 0.003, 0.002]]), B.main, { c: skin ? '#a8bcb0' : '#a08c7c', metal: 0.85, at: along(0.12) });
  if (skin) {
    const m: Look = { c: '#62766a', trim: '#a9bcab', metal: 0.86, layer: Skin.plate };
    shell(r, B.head, [[1.79, 0.1, 0.118, -0.012], [1.86, 0.094, 0.11, -0.014], [1.915, 0.05, 0.06, -0.016], [1.99, 0.004, 0.004, -0.018]], -PI, PI, m, { seg: 20 });
    r.add(tube([[0, 1.81, 0.112], [0, 1.735, 0.116]], [0.011, 0.008], { seg: 6, steps: 2 }), B.head, { ...m, c: m.trim! }); shell(r, B.head, [[1.62, 0.108, 0.115, -0.02], [1.8, 0.1, 0.114, -0.014]], 1.25, 2 * PI - 1.25, { c: '#7a7a78', metal: 0.7, layer: Skin.mail }, { rim: 0 });
    pauldrons(r, m, 0.92, 3);
    shell(r, B.torso, [[1.12, 0.15, 0.115], [1.28, 0.172, 0.14], [1.42, 0.186, 0.146], [1.49, 0.15, 0.11]], -1.3, 1.3, m, { keel: 0.05, inner: true });
    shell(r, B.shinL, [[0.12, 0.05, 0.055, -0.008, 0.155], [0.36, 0.062, 0.07, -0.01, 0.152], [0.5, 0.062, 0.07, 0, 0.147]], -1.9, 1.9, m, { keel: 0.08, inner: true }, true);
    // Round shield, strapped to the left forearm.
    r.add(lathe([[0.3, 0], [0.29, 0.018], [0.2, 0.04], [0.09, 0.052], [0.088, 0.075], [0.05, 0.1], [0, 0.106]], 28), B.off, { c: '#5a4632', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] }); r.add(lathe([[0, -0.004], [0.3, -0.004]], 28).scale(1, -1, 1), B.off, { c: '#3a2c20', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    r.add(new THREE.TorusGeometry(0.297, 0.015, 7, 32).rotateY(PI / 2), B.off, { ...m, c: m.trim!, at: [0.446, 0.98, 0.04] }); r.add(lathe([[0.095, 0.046], [0.092, 0.075], [0.055, 0.105], [0, 0.115]], 18), B.off, { ...m, c: m.trim!, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    for (let i = 0; i < 8; i++) r.add(P.ball, B.off, { ...m, c: m.trim!, at: [0.468, 0.98 + Math.cos(i * 0.785) * 0.235, 0.04 + Math.sin(i * 0.785) * 0.235], scale: [0.022, 0.03, 0.03] });
  }
}

function goblin(r: RigBuilder, skin: number) {
  const hide = ['#6d7f3e', '#97452e', '#6f8fa3'][skin], pale = ['#97a35c', '#b8694a', '#a9c3cf'][skin], cloth = ['#6a4526', '#3a2c3c', '#8d877c'][skin];
  const c = new Clay(0.026, { c: hide, layer: Skin.flesh, k: 0.055 });
  // Pot belly, sloping shoulders, long arms and short bowed legs.
  c.ball(B.hips, [0, 0.96, -0.01], [0.17, 0.12, 0.14]).ball(B.torso, [0, 1.16, 0.05], [0.2, 0.18, 0.18], { c: pale, k: 0.08 }).ball(B.torso, [0, 1.36, -0.02], [0.225, 0.17, 0.155], { k: 0.09 }).ball(B.torso, [0, 1.45, -0.09], [0.17, 0.11, 0.1], { k: 0.07 });
  c.limb(B.head, [0, 1.46, 0.0], [0, 1.66, 0.07], 0.1, 0.082, { k: 0.06 }).pair(B.torso, B.torso, (n, q) => c.ball(n, [q * 0.095, 1.36, 0.105], [0.095, 0.07, 0.05]));
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.3, 1.45, 0], [0.1, 0.105, 0.1]).limb(n, [q * 0.315, 1.42, 0], [q * 0.37, 1.18, 0], 0.074, 0.056).ball(n, [q * 0.345, 1.32, 0.02], [0.062, 0.1, 0.07]));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.37, 1.18, 0], [q * 0.39, 0.92, 0.008], 0.06, 0.046).ball(n, [q * 0.382, 1.07, 0.004], [0.069, 0.105, 0.072]).ball(n, [q * 0.392, 0.87, 0.03], [0.045, 0.056, 0.062], { k: 0.03 }); for (let i = 0; i < 3; i++) c.limb(n, [q * 0.425, 0.868, -0.01 + i * 0.04], [q * 0.394, 0.812, -0.004 + i * 0.038], 0.025, 0.019, { k: 0.012 }); });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.12, 0.93, 0], [q * 0.15, 0.55, 0.01], 0.115, 0.074).ball(n, [q * 0.14, 0.76, 0.03], [0.09, 0.14, 0.09]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.147, 0.53, 0.01], [q * 0.155, 0.1, -0.02], 0.07, 0.045).ball(n, [q * 0.155, 0.37, -0.045], [0.06, 0.12, 0.065]); c.limb(n, [q * 0.155, 0.055, -0.05], [q * 0.165, 0.045, 0.11], 0.055, 0.052, { k: 0.03 }); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.165 + i * 0.03, 0.04, 0.1], [q * 0.17 + i * 0.048, 0.03, 0.2], 0.03, 0.022, { k: 0.015 }); });
  r.clay(c);
  for (const i of [-1, 0, 1]) r.pair(P.cone, B.shinL, { c: '#2e2418', layer: Skin.bone, at: [0.17 + i * 0.05, 0.026, 0.228], rot: [PI / 2, 0, 0], scale: [0.024, 0.05, 0.02] });
  // A wide skull, hooked nose, ragged ears and an underbite.
  const h = new Clay(0.0145, { c: hide, layer: Skin.flesh, k: 0.03 }), z = 0.06;
  h.ball(B.head, [0, 1.8, z], [0.128, 0.112, 0.13]).ball(B.head, [0, 1.71, z + 0.055], [0.1, 0.07, 0.085], { c: pale }).limb(B.head, [-0.07, 1.822, z + 0.105], [0.07, 1.822, z + 0.105], 0.022, 0.022).limb(B.head, [0, 1.56, 0.02], [0, 1.72, 0.05], 0.085, 0.08);
  h.limb(B.head, [0, 1.805, z + 0.115], [0, 1.77, z + 0.2], 0.022, 0.028, { k: 0.02 }).limb(B.head, [0, 1.77, z + 0.2], [0, 1.722, z + 0.205], 0.026, 0.01, { k: 0.015 });
  h.pair(B.head, B.head, (n, q) => {
    h.ball(n, [q * 0.08, 1.752, z + 0.08], [0.042, 0.034, 0.045]).ball(n, [q * 0.052, 1.792, z + 0.135], [0.03, 0.02, 0.026], { mode: 'cut', k: 0.014 });
    h.limb(n, [q * 0.115, 1.79, z - 0.01], [q * 0.25, 1.85, z - 0.055], 0.045, 0.028).limb(n, [q * 0.25, 1.85, z - 0.055], [q * 0.37, 1.93, z - 0.11], 0.026, 0.007).limb(n, [q * 0.17, 1.835, z + 0.03], [q * 0.3, 1.9, z - 0.04], 0.018, 0.012, { mode: 'cut', k: 0.02 });
  });
  h.limb(B.head, [-0.07, 1.695, z + 0.125], [0.07, 1.695, z + 0.125], 0.0095, 0.0095, { mode: 'cut', k: 0.012 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: skin === 2 ? '#7fe4ff' : '#e8a820', glow: skin === 2 ? 1.1 : 0.55, layer: Skin.bone, at: [0.051, 1.79, z + 0.117], scale: [0.037, 0.026, 0.028] }); r.pair(P.ball, B.head, { c: '#120a04', at: [0.052, 1.79, z + 0.1295], scale: [0.009, 0.022, 0.009] });
  for (const [x, l] of [[0.052, 0.062], [0.024, 0.03]]) r.pair(tube([[x, 1.683, z + 0.128], [x * 1.1, 1.695 + l * 0.4, z + 0.146], [x * 1.05, 1.685 + l, z + 0.14]], [0.0125, 0.0095, 0.002], { seg: 6 }), B.head, { c: '#e8dcb4', layer: Skin.bone });
  r.add(skirt([[0.62, 0.25, 0.23], [0.82, 0.225, 0.2], [1.02, 0.185, 0.165]], 7, 0.12), B.skirt, { c: cloth, layer: Skin.leather, skin: robeSkin });
  belt(r, 0.196, 0.178, '#a8925c', 1.02);
  r.add(tube([[-0.24, 1.47, 0.03], [-0.07, 1.34, 0.172], [0.13, 1.14, 0.2], [0.2, 1.06, 0.04], [0.1, 1.15, -0.13], [-0.14, 1.42, -0.17], [-0.24, 1.47, 0.03]], [0.026], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
  for (let i = 0; i < 3; i++) r.add(P.ball, B.torso, { c: '#d8ccaa', layer: Skin.bone, at: [-0.1 + i * 0.075, 1.375 - i * 0.075, 0.172 + i * 0.014], scale: [0.042, 0.05, 0.034] });
  if (skin === 2) {
    // A stolen pelt, tied on against the cold.
    r.add(skirt([[1.3, 0.3, 0.235, -0.02], [1.42, 0.27, 0.21, -0.02], [1.53, 0.19, 0.17, -0.01], [1.6, 0.13, 0.13, 0.02]], 13, 0.12), B.torso, { c: '#cfd3d2', layer: Skin.hair });
    r.pair(skirt([[0.12, 0.1, 0.105, -0.02], [0.26, 0.092, 0.1, -0.02], [0.36, 0.076, 0.082, -0.02]], 9, 0.12).map((g) => g.translate(0.155, 0, 0)), B.shinL, { c: '#c3c8c9', layer: Skin.hair });
  }
  if (skin === 1) {
    const m: Look = { c: '#5a5060', trim: '#a89a88', metal: 0.86, layer: Skin.plate };
    pauldrons(r, m, 1.18, 3, { x: 0.31, y: 1.475 });
    for (const [x, y, zz] of [[0.36, 1.6, 0.04], [0.42, 1.56, -0.03], [0.34, 1.61, -0.06]]) r.pair(tube([[x, y, zz], [x + 0.03, y + 0.09, zz], [x + 0.03, y + 0.19, zz - 0.03]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: '#d6c8a0', layer: Skin.bone });
    shell(r, B.head, [[1.82, 0.142, 0.148, z - 0.004], [1.88, 0.125, 0.13, z - 0.006], [1.93, 0.07, 0.075, z - 0.01], [1.945, 0.008, 0.008, z - 0.01]], -PI, PI, m, { seg: 20 });
    r.pair(tube([[0.1, 1.89, z], [0.18, 1.96, z], [0.17, 2.1, z + 0.02]], [0.032, 0.024, 0.002], { seg: 7 }), B.head, { c: '#d6c8a0', layer: Skin.bone });
    shell(r, B.foreL, [[0.94, 0.056, 0.06, 0.006, 0.388], [1.1, 0.079, 0.083, 0.002, 0.379]], -PI, PI, m, { seg: 12 }, true);
    // Double-bitted axe.
    r.add(tube([along(-0.28), along(0.72)], [0.021, 0.023], { seg: 8, steps: 3 }), B.main, { c: '#4a3222', layer: Skin.leather });
    for (const s of [-1, 1]) { const e = new THREE.Shape(); e.moveTo(-0.055, 0); e.quadraticCurveTo(-0.08, 0.1, -0.17, 0.17); e.quadraticCurveTo(0, 0.27, 0.17, 0.17); e.quadraticCurveTo(0.08, 0.1, 0.055, 0); const g = new THREE.ExtrudeGeometry(e, { depth: 0.012, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.006); r.add(g, B.main, { c: '#b4b6c0', metal: 0.92, at: along(0.6), rot: [s > 0 ? 0 : PI, PI / 2, 0] }); }
    r.add(P.ball, B.main, { c: '#8a8078', metal: 0.9, at: along(0.6), scale: [0.075, 0.075, 0.16] }); r.add(P.spike, B.main, { c: '#b4b6c0', metal: 0.9, at: along(0.78), rot: [PI / 2, 0, 0], scale: [0.04, 0.16, 0.04] });
  } else {
    r.add(tube([along(-0.2), along(0.1), along(0.4), along(0.68), along(0.76)], [0.024, 0.03, 0.062, 0.088, 0.05], { seg: 9, steps: 12 }), B.main, { c: '#6d4a2a', layer: Skin.leather });
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.38 + (i % 4) * 0.095, w = 0.055 + (i % 4) * 0.011; r.add(P.cone, B.main, { c: '#b8b0a4', metal: 0.85, at: along(q, Math.cos(a) * (w + 0.026), Math.sin(a) * (w + 0.026)), rot: [0, 0, a - PI / 2], scale: [0.028, 0.075, 0.028] }); }
    for (const q of [0.33, 0.7]) r.add(P.ring, B.main, { c: '#7d746a', metal: 0.85, at: along(q), scale: [q > 0.5 ? 0.18 : 0.115, q > 0.5 ? 0.18 : 0.115, 0.22] });
  }
}

function darkKnight(r: RigBuilder, skin: number) {
  const m: Look = { c: ['#3c4354', '#5a1c28', '#54788f'][skin], trim: ['#8c9ab8', '#d8953f', '#d4eefb'][skin], metal: 0.92, layer: Skin.plate }, eye = ['#ff2f2a', '#ffae2a', '#7fe8ff'][skin], cloth = ['#231b30', '#54121a', '#1c3246'][skin];
  const mail: ClayOpts = { c: '#3c3c44', layer: Skin.mail, metal: 0.8 }, steel: ClayOpts = { c: m.c as string, metal: 0.92, layer: Skin.plate }, spike = { ...m, c: m.trim!, trim: undefined };
  human(r, { torso: mail, arm: mail, fore: steel, hand: steel, leg: mail, shin: steel, foot: steel, bulk: 1.24, waist: 1.1 });
  shell(r, B.torso, [[1.08, 0.18, 0.142], [1.17, 0.182, 0.146], [1.3, 0.232, 0.184, 0.008], [1.42, 0.252, 0.19, 0.008], [1.5, 0.215, 0.155], [1.55, 0.135, 0.11]], -PI, PI, m, { keel: 0.11, box: 2.3, seg: 24 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) r.add(tube([[s * 0.015, 1.15 + i * 0.08, 0.166 + i * 0.012], [s * 0.1, 1.2 + i * 0.08, 0.158 + i * 0.012], [s * 0.19, 1.25 + i * 0.075, 0.105 + i * 0.01]], [0.01, 0.012, 0.004], { seg: 5 }), B.torso, spike);
  r.add(P.gem, B.torso, { c: eye, glow: 1.5, at: [0, 1.4, 0.215], scale: [0.066, 0.1, 0.04] }); r.add(new THREE.TorusGeometry(0.044, 0.011, 6, 18), B.torso, { ...spike, at: [0, 1.4, 0.206], scale: [1, 1.35, 1] });
  shell(r, B.torso, [[1.52, 0.155, 0.135], [1.58, 0.118, 0.11], [1.64, 0.125, 0.125]], -PI, PI, m, { seg: 18, inner: true });
  for (let i = 0; i < 3; i++) shell(r, B.hips, [[0.945 - i * 0.052, 0.214 + i * 0.016, 0.176 + i * 0.012], [1.03 - i * 0.052, 0.196 + i * 0.016, 0.158 + i * 0.012]], -PI, PI, m, { seg: 20, sub: 1, inner: i === 2 });
  shell(r, B.legL, [[0.58, 0.122, 0.145, 0.014, 0.142], [0.75, 0.125, 0.15, 0.014, 0.135], [0.9, 0.118, 0.155, 0.008, 0.12]], -1, 1.8, { ...m, skin: (_x, y) => { const k = smooth(y, 0.68, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.08, inner: true, point: 0.08 }, true);
  belt(r, 0.2, 0.162, m.trim!);
  pauldrons(r, m, 1.42, 4, { x: 0.325, y: 1.485 });
  for (let i = 0; i < 4; i++) r.pair(tube([[0.33 + i * 0.05, 1.655 - i * 0.03, 0.06 - i * 0.045], [0.38 + i * 0.075, 1.77 - i * 0.045, 0.05 - i * 0.05], [0.375 + i * 0.105, 1.9 - i * 0.075, 0.0 - i * 0.06]], [0.036, 0.025, 0.002], { seg: 6 }), B.armL, spike);
  greaves(r, m, 1.3); cuisses(r, m, 1.3); vambraces(r, m, 1.3); sabatons(r, m, 1.25);
  r.pair(tube([[0.147, 0.55, 0.1], [0.147, 0.6, 0.165], [0.147, 0.69, 0.19]], [0.03, 0.02, 0.002], { seg: 6 }), B.shinL, spike);
  r.pair(tube([[0.42, 1.17, -0.05], [0.47, 1.2, -0.13], [0.48, 1.27, -0.2]], [0.03, 0.02, 0.002], { seg: 6 }), B.foreL, spike);
  // Horned great helm with burning eyes.
  greathelm(r, 2, m, { trim: m.trim! });
  r.pair(P.ball, B.head, { c: eye, glow: 2.2, at: [0.04, 1.768, 0.1], scale: [0.042, 0.017, 0.02] });
  r.pair(tube([[0.09, 1.86, 0.0], [0.2, 1.9, 0.0], [0.275, 2.0, 0.02], [0.255, 2.16, 0.05], [0.2, 2.26, 0.05]], [0.042, 0.038, 0.029, 0.015, 0.002], { seg: 9, steps: 16 }), B.head, { c: ['#8a8478', '#d8b070', '#bfe4f4'][skin], glow: skin === 2 ? 0.12 : 0, layer: Skin.bone });
  cape(r, cloth, { w0: 0.6, w1: 1.02, len: 1.36, y: 1.55, z: -0.25, tatter: 0.25 });
  r.add(drape(0.24, 0.28, 0.62, -0.03, { folds: 2, cols: 9, wrap: 0, tatter: 0.2 }), B.skirt, { c: cloth, at: [0, 1.0, 0.195] });
  greatsword(r, skin === 1 ? 5 : 4);
}

function boss(r: RigBuilder, skin: number) {
  const hide = skin ? '#5c141c' : '#4b423c', fire = skin ? '#ff2a3a' : '#ff7a1e', horn = { c: skin ? '#c8a07a' : '#cbb98e', layer: Skin.bone };
  const m: Look = { c: skin ? '#8a2430' : '#5f564e', trim: skin ? '#e0a050' : '#a8906a', metal: 0.88, layer: Skin.plate }, spike = { ...m, c: m.trim!, trim: undefined };
  // A slab of muscle whose skin has split over the furnace inside.
  const c = new Clay(0.0225, { c: hide, layer: Skin.scale, k: 0.06 });
  c.ball(B.hips, [0, 0.98, -0.01], [0.2, 0.125, 0.155]).ball(B.torso, [0, 1.14, 0.005], [0.185, 0.14, 0.145]).ball(B.torso, [0, 1.36, -0.01], [0.27, 0.205, 0.175], { k: 0.09 }).ball(B.torso, [0, 1.5, -0.08], [0.22, 0.12, 0.13], { k: 0.09 });
  c.pair(B.torso, B.torso, (n, q) => { c.ball(n, [q * 0.12, 1.42, 0.115], [0.13, 0.092, 0.075], { k: 0.035 }).limb(n, [q * 0.06, 1.6, -0.03], [q * 0.3, 1.53, -0.02], 0.09, 0.095); for (let i = 0; i < 3; i++) c.ball(n, [q * 0.052, 1.245 - i * 0.075, 0.13 - i * 0.004], [0.05, 0.036, 0.032], { k: 0.016 }); });
  c.limb(B.head, [0, 1.5, 0.0], [0, 1.72, 0.05], 0.12, 0.1);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.345, 1.48, 0], [0.135, 0.135, 0.13]).limb(n, [q * 0.35, 1.44, 0], [q * 0.385, 1.17, 0], 0.1, 0.076).ball(n, [q * 0.37, 1.33, 0.03], [0.09, 0.115, 0.09]));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.385, 1.17, 0], [q * 0.4, 0.92, 0.01], 0.08, 0.06).ball(n, [q * 0.395, 1.07, 0.004], [0.092, 0.11, 0.092]).ball(n, [q * 0.4, 0.86, 0.03], [0.058, 0.066, 0.075], { k: 0.03 }); for (let i = 0; i < 4; i++) c.limb(n, [q * 0.442, 0.862, -0.03 + i * 0.04], [q * 0.4, 0.796, -0.024 + i * 0.038], 0.028, 0.022, { k: 0.012 }); });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.13, 0.94, 0], [q * 0.16, 0.55, 0.01], 0.145, 0.09).ball(n, [q * 0.155, 0.76, 0.035], [0.11, 0.16, 0.11]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.16, 0.53, 0.01], [q * 0.17, 0.12, -0.02], 0.085, 0.062).ball(n, [q * 0.168, 0.37, -0.05], [0.075, 0.13, 0.08]).limb(n, [q * 0.17, 0.075, -0.07], [q * 0.185, 0.06, 0.17], 0.085, 0.07); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.185 + i * 0.045, 0.05, 0.17], [q * 0.19 + i * 0.07, 0.03, 0.29], 0.045, 0.022, { k: 0.02 }); });
  r.clay(c);
  const cracks: [B, [number, number][], number][] = [
    [B.torso, [[0.0, 1.51], [0.025, 1.43], [-0.012, 1.35], [0.018, 1.27], [-0.01, 1.19], [0.012, 1.1]], 0.017], [B.torso, [[0.02, 1.41], [0.09, 1.385], [0.15, 1.42], [0.215, 1.4]], 0.013], [B.torso, [[-0.01, 1.36], [-0.09, 1.34], [-0.14, 1.385], [-0.22, 1.37]], 0.013],
    [B.torso, [[0.01, 1.265], [0.07, 1.24], [0.11, 1.17]], 0.011], [B.torso, [[-0.005, 1.2], [-0.065, 1.17], [-0.1, 1.1]], 0.011], [B.torso, [[0.13, 1.4], [0.12, 1.33], [0.17, 1.27]], 0.009], [B.torso, [[-0.13, 1.38], [-0.12, 1.3], [-0.16, 1.25]], 0.009],
    [B.armL, [[0.36, 1.43], [0.385, 1.34], [0.37, 1.25]], 0.012], [B.armR, [[-0.36, 1.43], [-0.385, 1.34], [-0.37, 1.25]], 0.012], [B.legL, [[0.13, 0.84], [0.17, 0.75], [0.15, 0.64]], 0.013], [B.legR, [[-0.13, 0.84], [-0.17, 0.75], [-0.15, 0.64]], 0.013],
  ];
  for (const [bone, pts, w] of cracks) r.add(tube(c.drapeOver(pts, w * 0.35), [w * 0.4, w, w * 0.8, w * 0.2], { seg: 6, steps: 14 }), bone, { c: fire, glow: 1.25, layer: Skin.bone });
  // Skull-like head with a heavy brow, a snarl and great swept horns.
  const h = new Clay(0.014, { c: hide, layer: Skin.scale, k: 0.035 }), z = 0.075;
  h.ball(B.head, [0, 1.835, z], [0.115, 0.12, 0.13]).ball(B.head, [0, 1.745, z + 0.06], [0.082, 0.068, 0.085]).limb(B.head, [-0.075, 1.86, z + 0.1], [0.075, 1.86, z + 0.1], 0.03, 0.03).limb(B.head, [0, 1.6, 0.02], [0, 1.76, 0.06], 0.1, 0.09).ball(B.head, [0, 1.79, z + 0.13], [0.026, 0.028, 0.03]);
  h.pair(B.head, B.head, (n, q) => { h.ball(n, [q * 0.074, 1.79, z + 0.085], [0.035, 0.026, 0.036]).ball(n, [q * 0.047, 1.826, z + 0.135], [0.033, 0.02, 0.03], { mode: 'cut', k: 0.014 }); h.limb(n, [q * 0.07, 1.72, z + 0.05], [q * 0.028, 1.685, z + 0.11], 0.03, 0.028); });
  h.limb(B.head, [-0.055, 1.728, z + 0.145], [0.055, 1.728, z + 0.145], 0.019, 0.019, { mode: 'cut', k: 0.01 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: fire, glow: 2.4, at: [0.046, 1.824, z + 0.112], scale: [0.045, 0.024, 0.028] }); r.add(P.ball, B.head, { c: fire, glow: 1.1, at: [0, 1.728, z + 0.105], scale: [0.085, 0.024, 0.04] });
  for (let i = 0; i < 6; i++) { const x = -0.043 + i * 0.0172, l = i === 1 || i === 4 ? 0.032 : 0.019; r.add(P.cone, B.head, { ...horn, at: [x, 1.742, z + 0.138 - Math.abs(x) * 0.35], rot: [PI, 0, 0], scale: [0.012, l, 0.012] }); r.add(P.cone, B.head, { ...horn, at: [x + 0.006, 1.713, z + 0.135 - Math.abs(x) * 0.35], scale: [0.012, l, 0.012] }); }
  r.pair(tube([[0.08, 1.9, z - 0.01], [0.21, 1.97, z - 0.03], [0.34, 2.0, z], [0.41, 2.12, z + 0.05], [0.38, 2.28, z + 0.08], [0.3, 2.38, z + 0.07]], [0.056, 0.055, 0.047, 0.035, 0.018, 0.002], { seg: 11, steps: 24 }), B.head, horn);
  for (let i = 0; i < 7; i++) { const t = i / 7, a: V3 = [0.13 + t * 0.26, 1.935 + t * 0.16, z - 0.02 + t * 0.05]; r.pair(P.ring, B.head, { ...horn, c: '#8a7654', at: a, rot: [0, PI / 2, 0.45 + t * 0.4], scale: [0.122 - t * 0.04, 0.122 - t * 0.04, 0.2] }); }
  r.pair(tube([[0.07, 1.89, z + 0.07], [0.09, 1.97, z + 0.07], [0.08, 2.07, z + 0.02]], [0.024, 0.016, 0.002], { seg: 6 }), B.head, horn);
  // Scorched plate bolted over the shoulders, forearms and shins.
  pauldrons(r, m, 1.72, 4, { x: 0.36, y: 1.5 });
  for (const [x, y, zz, l] of [[0.37, 1.7, 0.08, 0.3], [0.45, 1.67, 0.0, 0.34], [0.4, 1.69, -0.09, 0.28], [0.54, 1.58, 0.03, 0.22]]) r.pair(tube([[x, y, zz], [x + l * 0.25, y + l * 0.5, zz], [x + l * 0.16, y + l, zz - 0.04]], [0.046, 0.032, 0.002], { seg: 8 }), B.armL, horn);
  shell(r, B.foreL, [[0.93, 0.075, 0.08, 0.01, 0.4], [1.02, 0.094, 0.1, 0.004, 0.396], [1.15, 0.106, 0.11, 0, 0.388]], -PI, PI, m, { seg: 14 }, true);
  for (let i = 0; i < 3; i++) r.pair(tube([[0.475, 0.98 + i * 0.065, -0.02], [0.54, 1.01 + i * 0.065, -0.04], [0.57, 1.07 + i * 0.065, -0.07]], [0.024, 0.016, 0.002], { seg: 6 }), B.foreL, spike);
  shell(r, B.shinL, [[0.09, 0.086, 0.095, -0.012, 0.172], [0.3, 0.097, 0.11, -0.014, 0.168], [0.5, 0.104, 0.115, 0, 0.162], [0.6, 0.086, 0.098, 0.01, 0.158]], -PI, PI, m, { keel: 0.12, seg: 16 }, true);
  for (let i = 0; i < 3; i++) shell(r, B.hips, [[0.94 - i * 0.055, 0.236 + i * 0.018, 0.196 + i * 0.016], [1.035 - i * 0.055, 0.216 + i * 0.018, 0.176 + i * 0.016]], -PI, PI, m, { seg: 20, sub: 1, inner: i === 2 });
  shell(r, B.legL, [[0.56, 0.15, 0.175, 0.012, 0.158], [0.74, 0.15, 0.18, 0.012, 0.15], [0.9, 0.14, 0.185, 0.008, 0.13]], -0.6, 1.9, { ...m, skin: (_x, y) => { const k = smooth(y, 0.68, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.05, inner: true, point: 0.09 }, true);
  r.add(P.gem, B.hips, { c: fire, glow: 1.6, at: [0, 1.0, 0.2], scale: [0.1, 0.13, 0.05] }); r.add(new THREE.TorusGeometry(0.07, 0.016, 7, 20), B.hips, { ...spike, at: [0, 1.0, 0.193], scale: [1, 1.25, 1] });
  r.add(drape(0.3, 0.34, 0.66, -0.03, { folds: 3, cols: 10, wrap: 0, tatter: 0.3 }), B.skirt, { c: skin ? '#2a0508' : '#2c1c16', at: [0, 0.96, 0.21] });
  cape(r, skin ? '#3c0a10' : '#2c1d18', { w0: 0.72, w1: 1.24, len: 1.38, y: 1.6, z: -0.265, tatter: 0.4 });
  // A cleaver as long as a man, with fire in its core.
  r.add(tube([along(-0.48), along(1.0)], [0.028, 0.032, 0.03], { seg: 9, steps: 4 }), B.main, { c: '#33241a', layer: Skin.leather }); r.add(P.ball, B.main, { ...spike, at: along(-0.5), scale: 0.1 });
  const e = new THREE.Shape(); e.moveTo(-0.26, 0.02); e.quadraticCurveTo(-0.3, 0.22, -0.42, 0.42); e.quadraticCurveTo(-0.02, 0.62, 0.46, 0.4); e.quadraticCurveTo(0.24, 0.26, 0.2, 0.02);
  const hole = new THREE.Path(); hole.moveTo(-0.17, 0.12); hole.lineTo(0.12, 0.12); hole.lineTo(0.14, 0.2); hole.lineTo(-0.2, 0.22); e.holes.push(hole);
  const ax = new THREE.ExtrudeGeometry(e, { depth: 0.03, bevelEnabled: true, bevelSize: 0.024, bevelThickness: 0.026, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.015);
  r.add(ax, B.main, { ...m, trim: undefined, c: skin ? '#a0525a' : '#8c857e', at: along(0.76), rot: [0, PI / 2, 0] } as PartOpts); r.add(ax, B.main, { ...spike, at: along(0.76), rot: [PI, PI / 2, 0], scale: [0.55, 0.55, 0.9] });
  r.add(P.box, B.main, { c: fire, glow: 1.7, at: along(0.785, 0, 0.165), scale: [0.03, 0.09, 0.31] });
}

/** A horned ape in a coat of ice-clotted fur. */
function mane(r: RigBuilder, skin: number) {
  const fur = skin ? '#6f8193' : '#c9d0d4', deep = skin ? '#4a596b' : '#97a4ae', hide = skin ? '#2c333c' : '#46525c', horn = { c: skin ? '#3b3a42' : '#a89c86', layer: Skin.bone };
  const c = new Clay(0.027, { c: fur, layer: Skin.hair, k: 0.07 });
  c.ball(B.hips, [0, 0.98, -0.01], [0.2, 0.14, 0.16]).ball(B.torso, [0, 1.18, 0.02], [0.225, 0.18, 0.18], { c: deep, k: 0.09 }).ball(B.torso, [0, 1.4, -0.03], [0.31, 0.22, 0.2], { k: 0.1 }).ball(B.torso, [0, 1.55, -0.12], [0.26, 0.15, 0.15], { k: 0.09 });
  c.pair(B.torso, B.torso, (n, q) => c.ball(n, [q * 0.12, 1.37, 0.12], [0.13, 0.1, 0.07], { c: hide, layer: Skin.flesh, k: 0.03 }).limb(n, [q * 0.05, 1.6, -0.06], [q * 0.32, 1.52, -0.02], 0.1, 0.11));
  c.limb(B.head, [0, 1.52, 0.0], [0, 1.7, 0.09], 0.13, 0.11);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.36, 1.48, 0], [0.15, 0.15, 0.145]).limb(n, [q * 0.36, 1.44, 0], [q * 0.4, 1.16, 0.01], 0.115, 0.09).ball(n, [q * 0.385, 1.32, 0.03], [0.1, 0.12, 0.1]));
  c.pair(B.foreL, B.foreR, (n, q) => {
    c.limb(n, [q * 0.4, 1.16, 0.01], [q * 0.415, 0.86, 0.02], 0.1, 0.085).ball(n, [q * 0.412, 1.0, 0.0], [0.115, 0.15, 0.115]).ball(n, [q * 0.415, 0.79, 0.04], [0.068, 0.075, 0.085], { c: hide, layer: Skin.flesh, k: 0.03 });
    for (let i = 0; i < 4; i++) c.limb(n, [q * 0.462, 0.79, -0.025 + i * 0.044], [q * 0.415, 0.71, -0.018 + i * 0.042], 0.031, 0.025, { c: hide, layer: Skin.flesh, k: 0.012 });
  });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.13, 0.94, 0], [q * 0.16, 0.55, 0.02], 0.14, 0.095).ball(n, [q * 0.155, 0.76, 0.03], [0.115, 0.16, 0.115]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.16, 0.53, 0.02], [q * 0.17, 0.13, -0.02], 0.095, 0.09).ball(n, [q * 0.17, 0.2, -0.01], [0.115, 0.13, 0.12]); c.limb(n, [q * 0.17, 0.06, -0.06], [q * 0.185, 0.05, 0.14], 0.075, 0.07, { c: hide, layer: Skin.flesh, k: 0.03 }); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.185 + i * 0.042, 0.045, 0.14], [q * 0.19 + i * 0.06, 0.03, 0.24], 0.036, 0.022, { c: hide, layer: Skin.flesh, k: 0.015 }); });
  r.clay(c);
  // Long guard hair, hanging in clumps from the shoulders, the forearms, the back and the thighs.
  const clump = (bone: B, at: V3, dir: V3, w: number, tint = 0) => r.add(tube([at, [at[0] + dir[0] * 0.5, at[1] + dir[1] * 0.45, at[2] + dir[2] * 0.6], [at[0] + dir[0] * 0.8, at[1] + dir[1], at[2] + dir[2]]], [w, w * 0.72, 0.002], { seg: 6, steps: 5, squash: 0.55 }), bone, { c: tint ? deep : fur, layer: Skin.hair });
  for (const q of [-1, 1] as const) {
    const arm = q > 0 ? B.armL : B.armR, fore = q > 0 ? B.foreL : B.foreR, leg = q > 0 ? B.legL : B.legR, shin = q > 0 ? B.shinL : B.shinR;
    for (let i = 0; i < 9; i++) { const a = i * 0.7 - 0.4, x = Math.cos(a), z = Math.sin(a); clump(arm, [q * (0.37 + x * 0.12), 1.5 - (i % 3) * 0.06, z * 0.12], [q * (0.05 + x * 0.05), -0.2 - (i % 2) * 0.06, z * 0.07], 0.05, i % 3 === 1 ? 1 : 0); }
    for (let i = 0; i < 10; i++) { const a = i * 0.63, x = Math.cos(a), z = Math.sin(a); clump(fore, [q * 0.412 + x * 0.1, 1.06 - (i % 2) * 0.09, z * 0.1], [x * 0.05, -0.19, z * 0.05], 0.042, i % 3 === 0 ? 1 : 0); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, x = Math.cos(a), z = Math.sin(a); clump(leg, [q * 0.15 + x * 0.11, 0.82 - (i % 2) * 0.1, z * 0.11], [x * 0.04, -0.2, z * 0.04], 0.045, i % 2); clump(shin, [q * 0.17 + x * 0.09, 0.32 - (i % 2) * 0.06, z * 0.09], [x * 0.05, -0.2, z * 0.05], 0.042, i % 2); }
  }
  for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.7, x = Math.sin(a), z = -Math.cos(a); clump(B.torso, [x * 0.24, 1.56 - (i % 3) * 0.09, -0.05 + z * 0.15], [x * 0.09, -0.27, z * 0.1], 0.06, i % 3 === 2 ? 1 : 0); }
  for (let i = 0; i < 7; i++) clump(B.torso, [-0.15 + i * 0.05, 1.27 - Math.abs(i - 3) * -0.012, 0.17 - Math.abs(i - 3) * 0.014], [0, -0.22, 0.02], 0.04, i % 2);
  // A flat dark face under a heavy brow, sunk into the mane.
  const h = new Clay(0.0155, { c: fur, layer: Skin.hair, k: 0.03 }), z = 0.1, face: ClayOpts = { c: hide, layer: Skin.flesh };
  h.ball(B.head, [0, 1.8, z], [0.135, 0.13, 0.13]).ball(B.head, [0, 1.75, z + 0.075], [0.098, 0.1, 0.075], face).ball(B.head, [0, 1.7, z + 0.12], [0.072, 0.05, 0.055], face).limb(B.head, [-0.075, 1.822, z + 0.115], [0.075, 1.822, z + 0.115], 0.027, 0.027, { ...face, k: 0.02 });
  h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.045, 1.787, z + 0.145], [0.026, 0.018, 0.028], { ...face, mode: 'cut', k: 0.012 }).ball(n, [q * 0.018, 1.742, z + 0.172], [0.011, 0.009, 0.014], { ...face, mode: 'cut', k: 0.006 }));
  h.limb(B.head, [-0.05, 1.692, z + 0.165], [0.05, 1.692, z + 0.165], 0.011, 0.011, { ...face, mode: 'cut', k: 0.01 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: skin ? '#ffcf5a' : '#8fe9ff', glow: 1.7, at: [0.045, 1.787, z + 0.128], scale: [0.032, 0.02, 0.022] });
  r.pair(tube([[0.036, 1.68, z + 0.155], [0.042, 1.715, z + 0.178], [0.038, 1.755, z + 0.17]], [0.014, 0.011, 0.002], { seg: 6 }), B.head, { c: '#e2dcc4', layer: Skin.bone });
  // Ram's horns, ringed, curling back and round.
  const curl = Array.from({ length: 11 }, (_, i): V3 => { const a = i * (skin ? 0.4 : 0.36) - 0.5, R = 0.15 - i * 0.005; return [0.1 + i * 0.019, 1.87 + Math.cos(a) * R - 0.12, z - 0.05 - Math.sin(a) * R]; });
  r.pair(tube(curl, [0.052, 0.054, 0.05, 0.046, 0.041, 0.036, 0.03, 0.024, 0.017, 0.01, 0.002], { seg: 10, steps: 30 }), B.head, horn);
  for (let i = 1; i < 7; i++) r.pair(P.ball, B.head, { ...horn, c: skin ? '#55535c' : '#c4b89c', at: curl[i], scale: 0.112 - i * 0.012 });
  for (let i = 0; i < 12; i++) { const a = i * 0.52, x = Math.cos(a), y = Math.sin(a); clump(B.head, [x * 0.11, 1.78 + y * 0.1, z + 0.03 - Math.abs(y) * 0.03], [x * 0.08, y * 0.05 - 0.1, -0.02], 0.036, i % 2); }
  // Icicles have grown along the spine.
  for (let i = 0; i < 5; i++) r.add(P.spike, B.torso, { c: '#bfeaff', glow: 0.22, layer: Skin.bone, at: [(i % 2 ? 0.05 : -0.05), 1.68 - i * 0.09, -0.22 - Math.sin(i) * 0.02], rot: [-1.0, 0, i % 2 ? -0.25 : 0.25], scale: [0.04, (skin ? 0.3 : 0.22) - i * 0.02, 0.04] });
}

/** Field stones and old ice, held together by something that hates being woken. */
function golem(r: RigBuilder, skin: number) {
  const rock = { c: skin ? '#5a5f70' : '#8d949a', layer: Skin.bone }, dark = { c: skin ? '#3d4152' : '#666e76', layer: Skin.bone }, ice = { c: skin ? '#6a5cc8' : '#5cb0dc', glow: skin ? 0.3 : 0.16, layer: Skin.bone }, core = skin ? '#8a3cff' : '#2ab4f0';
  const stone = (bone: B, seed: number, at: V3, scale: V3, rot: V3 = [0, 0, 0], o = rock) => r.add(boulder(seed, 3, 1), bone, { ...o, at, scale, rot });
  const both = (bone: B, seed: number, at: V3, scale: V3, rot: V3 = [0, 0, 0], o = rock) => r.pair(boulder(seed, 3, 1), bone, { ...o, at, scale, rot });
  const shard = (bone: B, at: V3, len: number, w: number, rot: V3, pair = false) => { const g = new THREE.CylinderGeometry(0.5, 0.62, 0.7, 5).translate(0, 0.35, 0), t = new THREE.ConeGeometry(0.5, 0.3, 5).translate(0, 0.85, 0), o = { ...ice, at, rot, scale: [w, len, w] as V3 }; if (pair) r.pair([g, t], bone, o); else r.add([g, t], bone, o); };
  stone(B.hips, 3, [0, 0.98, -0.01], [0.23, 0.15, 0.18]); stone(B.torso, 11, [0, 1.16, 0], [0.2, 0.14, 0.17], [0, 0.6, 0], dark);
  stone(B.torso, 5, [0, 1.42, -0.02], [0.38, 0.27, 0.26], [0.1, 0.2, 0]); stone(B.torso, 19, [0.13, 1.34, 0.15], [0.17, 0.15, 0.1], [0, 0.4, 0.3], dark); stone(B.torso, 23, [-0.15, 1.45, 0.13], [0.18, 0.13, 0.11], [0.2, 0, -0.3]);
  // The seam of ice that drives it.
  r.add(P.gem, B.torso, { c: core, glow: 1.0, at: [0, 1.38, 0.235], scale: [0.13, 0.2, 0.08] }); for (const [x, y, a] of [[0.07, 1.47, -0.7], [-0.08, 1.31, -0.8], [0.02, 1.25, 0.2]]) r.add(P.gem, B.torso, { c: core, glow: 0.8, at: [x, y, 0.235], rot: [0, 0, a], scale: [0.05, 0.12, 0.04] });
  stone(B.head, 29, [0, 1.74, 0.07], [0.15, 0.13, 0.14], [0.1, 0, 0]); stone(B.head, 31, [0, 1.67, 0.13], [0.11, 0.07, 0.08], [0, 0.3, 0], dark); stone(B.head, 37, [0, 1.82, 0.13], [0.14, 0.045, 0.07], [0.2, 0, 0]);
  r.pair(P.ball, B.head, { c: core, glow: 2.2, at: [0.052, 1.768, 0.185], scale: [0.045, 0.026, 0.03] });
  both(B.armL, 7, [0.42, 1.5, 0], [0.2, 0.19, 0.19], [0.3, 0.2, 0.2]); both(B.armL, 13, [0.42, 1.27, 0], [0.1, 0.14, 0.1], [0, 0.5, 0], dark);
  both(B.foreL, 17, [0.43, 1.04, 0.01], [0.155, 0.19, 0.155], [0, 0.9, 0.1]); both(B.foreL, 41, [0.43, 0.83, 0.05], [0.145, 0.12, 0.15], [0.3, 0, 0], dark);
  for (let i = 0; i < 3; i++) both(B.foreL, 43 + i, [0.44, 0.75, -0.02 + i * 0.075], [0.06, 0.07, 0.04], [0, 0, 0.2]);
  both(B.legL, 47, [0.16, 0.76, 0.01], [0.14, 0.2, 0.15], [0, 0.4, 0]); both(B.shinL, 53, [0.17, 0.36, 0], [0.135, 0.21, 0.14], [0, 1.2, 0], dark); both(B.shinL, 59, [0.18, 0.09, 0.05], [0.155, 0.1, 0.2], [0, 0, 0]);
  shard(B.armL, [0.42, 1.6, -0.02], skin ? 0.52 : 0.36, 0.09, [-0.2, 0, -0.35], true); shard(B.armL, [0.52, 1.55, 0.04], skin ? 0.36 : 0.26, 0.07, [0.2, 0, -0.8], true); shard(B.armL, [0.37, 1.58, -0.12], 0.3, 0.07, [-0.7, 0, -0.1], true);
  shard(B.torso, [0.1, 1.6, -0.16], skin ? 0.5 : 0.38, 0.1, [-0.6, 0, -0.2]); shard(B.torso, [-0.12, 1.58, -0.17], 0.34, 0.08, [-0.7, 0, 0.3]); shard(B.torso, [0.0, 1.45, -0.24], 0.32, 0.09, [-1.1, 0, 0.05]);
  shard(B.foreL, [0.54, 1.06, 0], 0.24, 0.06, [0, 0, -1.5], true); shard(B.foreL, [0.5, 0.96, -0.08], 0.2, 0.05, [-0.8, 0, -1.2], true);
  if (skin) { shard(B.head, [0.06, 1.85, 0.05], 0.26, 0.05, [-0.2, 0, -0.45], true); shard(B.head, [0, 1.86, 0.08], 0.32, 0.055, [-0.1, 0, 0]); }
}

/** The Pale Queen: a gown of hoarfrost, a crown of icicles and a spear cut from the lake. */
function queen(r: RigBuilder) {
  const flesh: ClayOpts = { c: '#a9c0cf', layer: Skin.flesh }, silk: ClayOpts = { c: '#7fa3bd', layer: Skin.cloth }, ice = { c: '#79bfe2', glow: 0.1, layer: Skin.bone }, silver: Look = { c: '#8fb0c6', trim: '#eaf8ff', metal: 0.9, layer: Skin.plate }, light = '#8ff0ff';
  human(r, { torso: silk, arm: flesh, fore: flesh, hand: flesh, leg: { c: '#5c7c96' }, shin: { c: '#5c7c96' }, foot: { c: '#cfe6f2', layer: Skin.leather }, bulk: 0.86, waist: 0.82 });
  r.add(skirt([[0.02, 0.44, 0.44, -0.05], [0.35, 0.3, 0.29, -0.02], [0.75, 0.19, 0.17], [1.07, 0.135, 0.105]], 12, 0.12), B.skirt, { c: '#a9cbdd', skin: robeSkin });
  r.add(skirt([[0.05, 0.56, 0.56, -0.09], [0.38, 0.37, 0.36, -0.04], [0.78, 0.225, 0.205, -0.006], [1.08, 0.146, 0.116]], 13, 0.14, 0.5), B.skirt, { c: '#e2f0f7', skin: robeSkin });
  for (let i = 0; i < 18; i++) { const a = 0.6 + (i / 17) * (2 * PI - 1.2), w = 0.54 + (i % 2) * 0.03; r.add(P.spike, B.skirt, { ...ice, at: [Math.sin(a) * w, 0.12, -0.08 + Math.cos(a) * w], rot: [PI - Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], scale: [0.035, 0.15 + (i % 3) * 0.05, 0.035], skin: robeSkin }); }
  shell(r, B.torso, [[1.1, 0.138, 0.108], [1.22, 0.142, 0.118, 0.004], [1.34, 0.168, 0.148, 0.01], [1.42, 0.15, 0.132, 0.006]], -PI, PI, silver, { keel: 0.05, seg: 22 });
  belt(r, 0.142, 0.112, '#eaf8ff', 1.07); r.add(P.gem, B.torso, { c: light, glow: 1.8, at: [0, 1.36, 0.165], scale: [0.05, 0.085, 0.03] });
  // Frozen epaulettes and a high collar of blades.
  for (const [x, y, z, l, a] of [[0.27, 1.5, 0.03, 0.26, -0.75], [0.3, 1.49, -0.04, 0.34, -0.95], [0.25, 1.52, -0.08, 0.3, -0.5], [0.33, 1.46, 0.02, 0.2, -1.2]]) r.pair(P.spike, B.armL, { ...ice, at: [x + Math.sin(-a) * l * 0.4, y + Math.cos(a) * l * 0.4, z], rot: [-0.15, 0, a], scale: [0.055, l, 0.055] });
  for (let i = 0; i < 9; i++) { const a = PI * 0.42 + (i / 8) * PI * 1.16, x = Math.sin(a), z = Math.cos(a), l = 0.3 - Math.abs(i - 4) * 0.032; r.add(P.spike, B.torso, { ...ice, at: [x * 0.15, 1.58 + l * 0.42, z * 0.15 - 0.03], rot: [z * 0.42, 0, -x * 0.42], scale: [0.05, l, 0.03] }); }
  shell(r, B.foreL, [[0.93, 0.04, 0.044, 0.008, 0.39], [1.06, 0.054, 0.058, 0.002, 0.38], [1.15, 0.062, 0.066, 0, 0.372]], -PI, PI, silver, { seg: 14, inner: true }, true);
  head(r, { skin: '#b7ccd9', hair: '#eef4f7', long: true, soft: true, eyes: light });
  const hair = { c: '#eef4f7', layer: Skin.hair };
  for (let i = 0; i < 9; i++) { const q = (i - 4) * 0.034; r.add(tube([[q * 1.4, 1.84, -0.09], [q * 2.1, 1.62, -0.14], [q * 2.8, 1.3, -0.17], [q * 2.6, 0.98 + Math.abs(q) * 0.8, -0.2]], [0.026, 0.034, 0.028, 0.004], { seg: 6, steps: 10, squash: 0.6 }), B.torso, hair); }
  r.add(tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * 2 * PI; return [Math.sin(a) * 0.094, 1.868 - Math.cos(a) * 0.012, Math.cos(a) * 0.104 - 0.014]; }), [0.0095], { seg: 6, steps: 36, loop: true }), B.head, { c: '#eaf8ff', metal: 0.92, layer: Skin.plate });
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 2 * PI, front = 0.5 + 0.5 * Math.cos(a), l = 0.1 + front * front * 0.22 + (i % 2) * 0.03; r.add(P.spike, B.head, { ...ice, at: [Math.sin(a) * 0.1, 1.87 + l * 0.46, Math.cos(a) * 0.108 - 0.014], rot: [Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.3], scale: [0.03, l, 0.03] }); }
  r.add(P.gem, B.head, { c: light, glow: 1.7, at: [0, 1.872, 0.1], scale: [0.03, 0.05, 0.02] });
  cape(r, '#c4dbe8', { w0: 0.44, w1: 1.3, len: 1.46, y: 1.54, z: -0.2, tatter: 0.18 });
  r.add(tube([along(-0.75), along(0.0), along(0.95)], [0.014, 0.018, 0.016], { seg: 8, steps: 4 }), B.main, { c: '#6d8ba0', metal: 0.85, layer: Skin.plate });
  r.add(blade([[0, 0.02, 0.016], [0.12, 0.095, 0.03], [0.32, 0.06, 0.024], [0.75, 0.002, 0.002]]), B.main, { c: '#6cc0ec', glow: 0.22, layer: Skin.bone, at: along(0.92) });
  for (const [s, l] of [[1, 0.3], [-1, 0.22]] as const) r.add(P.spike, B.main, { ...ice, at: along(1.0, 0, s * 0.11), rot: [s > 0 ? 0.6 : PI - 0.6, 0, 0], scale: [0.04, l, 0.04] });
  r.add(P.spike, B.main, { ...ice, at: along(-0.85), rot: [-PI / 2, 0, 0], scale: [0.035, 0.26, 0.035] });
}

export function mobGeometry(model: string, skin: number) {
  const key = `${model}|${skin}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();
    ({ skeleton, goblin, darkknight: darkKnight, boss, mane, golem, queen })[model as 'skeleton'](r, skin);
    cache.set(key, (g = r.build()));
  }
  return g;
}

/** Sister Averil, who hears the oaths: white wool, a gold circlet, a book of names and a staff of candles. */
function sister(r: RigBuilder) {
  const wool = '#d6cebd', veil: ClayOpts = { c: '#e6e0d2', layer: Skin.cloth, k: 0.04 }, gold = { c: '#c9a052', metal: 0.92, layer: Skin.plate }, green = '#3f6f64', robe: ClayOpts = { c: wool, layer: Skin.cloth };
  human(r, { torso: robe, arm: robe, fore: { c: green, layer: Skin.cloth }, hand: { c: '#caa48e', layer: Skin.flesh }, leg: { c: '#2c2622' }, shin: { c: '#3a2c20', layer: Skin.leather }, foot: { c: '#3a2c20', layer: Skin.leather }, bulk: 0.86, waist: 0.9 });
  r.add(skirt([[0.03, 0.31, 0.3, -0.01], [0.4, 0.235, 0.215, 0], [0.8, 0.172, 0.145], [1.1, 0.14, 0.11]], 10, 0.12), B.skirt, { c: green, skin: robeSkin });
  r.add(skirt([[0.07, 0.37, 0.36, -0.04], [0.42, 0.28, 0.262, -0.02], [0.8, 0.195, 0.168, -0.004], [1.1, 0.147, 0.117]], 12, 0.11, 0.4), B.skirt, { c: wool, skin: robeSkin });
  for (const q of [-1, 1]) r.add(tube([[q * 0.058, 1.1, 0.108], [q * 0.078, 0.8, 0.154], [q * 0.112, 0.42, 0.24], [q * 0.146, 0.07, 0.3]], [0.011], { seg: 5, steps: 12 }), B.skirt, { ...gold, skin: robeSkin });
  r.pair(skirt([[0.84, 0.115, 0.14, -0.035], [0.98, 0.082, 0.092, -0.016], [1.12, 0.06, 0.064, -0.004], [1.2, 0.058, 0.062]], 7, 0.12).map((g) => g.translate(0.382, 0, 0)), B.foreL, { c: wool });
  r.pair(new THREE.TorusGeometry(1, 0.06, 5, 22).rotateX(PI / 2), B.foreL, { ...gold, at: [0.382, 0.846, -0.035], scale: [0.116, 0.12, 0.141] });
  shell(r, B.hips, [[1.0, 0.152, 0.122], [1.09, 0.142, 0.112]], -PI, PI, { c: green, layer: Skin.cloth, trim: gold.c }, {});
  r.add(drape(0.12, 0.15, 0.82, -0.17, { folds: 1, cols: 5, wrap: 0 }), B.skirt, { c: '#7a1f26', at: [0, 1.02, 0.14], skin: robeSkin });
  r.add(skirt([[1.3, 0.275, 0.2, -0.015], [1.42, 0.24, 0.172, -0.01], [1.53, 0.14, 0.118], [1.59, 0.08, 0.08]], 11, 0.06), B.torso, { c: '#e6e0d2' }).add(P.gem, B.torso, { c: '#ffd890', glow: 0.7, at: [0, 1.49, 0.135], scale: [0.04, 0.06, 0.02] });
  cape(r, '#c4bca9', { w0: 0.44, w1: 0.86, len: 1.34, trim: gold.c, z: -0.18 });
  head(r, { hair: '#cfcac0', soft: true, skin: '#cfa892' });
  const c = new Clay(0.0165, veil);
  c.ball(B.head, [0, 1.815, -0.034], [0.112, 0.124, 0.124]).limb(B.head, [0, 1.7, -0.055], [0, 1.52, -0.09], 0.108, 0.13).pair(B.head, B.head, (n, q) => { c.limb(n, [q * 0.09, 1.82, 0.03], [q * 0.085, 1.56, 0.05], 0.026, 0.03); });
  c.ball(B.head, [0, 1.758, 0.088], [0.079, 0.12, 0.128], { mode: 'cut', k: 0.018 }).limb(B.head, [0, 1.74, 0], [0, 1.5, 0.02], 0.076, 0.078, { mode: 'cut', k: 0.018 });
  r.clay(c);
  r.add(tube([[-0.108, 1.835, 0.03], [-0.06, 1.86, 0.082], [0, 1.85, 0.103], [0.06, 1.86, 0.082], [0.108, 1.835, 0.03]], [0.008], { seg: 6, steps: 14 }), B.head, gold).add(P.gem, B.head, { c: '#ffd890', glow: 0.8, at: [0, 1.852, 0.11], scale: [0.024, 0.04, 0.018] });
  tome(r, 2);
  r.add(tube([along(-0.86), along(0.78)], [0.015, 0.017], { seg: 8, steps: 4 }), B.main, { c: '#5a4030', layer: Skin.leather }).add(P.ball, B.main, { ...gold, at: along(-0.87), scale: 0.05 });
  for (const z of [0.5, 0.74]) r.add(new THREE.TorusGeometry(0.02, 0.008, 6, 16), B.main, { ...gold, at: along(z) });
  // Three candles on a crossbar.
  r.add(tube([along(0.86, 0, -0.17), along(0.76, 0, -0.1), along(0.78), along(0.76, 0, 0.1), along(0.86, 0, 0.17)], [0.011, 0.012, 0.018, 0.012, 0.011], { seg: 6, steps: 20 }), B.main, gold);
  for (const y of [-0.17, 0, 0.17]) {
    const z = y ? 0.86 : 0.8;
    r.add(P.cyl, B.main, { ...gold, at: along(z, 0, y), rot: [PI / 2, 0, 0], scale: [0.066, 0.014, 0.066] }).add(P.cyl, B.main, { c: '#e8dcc0', layer: Skin.bone, at: along(z + 0.07, 0, y), rot: [PI / 2, 0, 0], scale: [0.038, 0.13, 0.038] });
    r.add(P.ball, B.main, { c: '#ffc060', glow: 2, at: along(z + 0.17, 0, y), scale: [0.024, 0.024, 0.07] });
  }
}

/** Townsfolk reuse the hero parts with a few tools of their trade. */
export function npcGeometry(id: string) {
  const key = `npc|${id}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();

    if (id === 'forge') {
      const skin: ClayOpts = { c: '#b08468', layer: Skin.flesh }, hide: ClayOpts = { c: '#33241a', layer: Skin.leather }, apron: Look = { c: '#5a3a24', layer: Skin.leather };
      human(r, { torso: skin, arm: skin, fore: skin, hand: { c: '#4a3322', layer: Skin.leather }, leg: { c: '#4a3b2e' }, shin: hide, foot: hide, bulk: 1.24, waist: 1.18 });
      shell(r, B.torso, [[1.02, 0.186, 0.158], [1.2, 0.2, 0.172, 0.004], [1.34, 0.19, 0.182, 0.006], [1.45, 0.13, 0.15, 0.012]], -1.25, 1.25, apron, { inner: true, rim: 0.007, seg: 14 });
      shell(r, B.skirt, [[0.48, 0.225, 0.215, 0.02], [0.75, 0.215, 0.2, 0.01], [1.03, 0.186, 0.16]], -1.25, 1.25, { ...apron, skin: robeSkin }, { inner: true, seg: 14 });
      for (const s of [-1, 1]) r.add(tube([[s * 0.1, 1.44, 0.155], [s * 0.125, 1.54, 0.06], [s * 0.1, 1.5, -0.12], [-s * 0.02, 1.3, -0.165]], [0.016], { seg: 6, steps: 14, squash: 0.4 }), B.torso, apron as PartOpts);
      belt(r, 0.192, 0.166, '#a8925c', 1.03);
      shell(r, B.foreL, [[0.93, 0.05, 0.052, 0.008, 0.39], [1.06, 0.064, 0.067, 0.004, 0.38]], -PI, PI, { c: '#4a3322', layer: Skin.leather, trim: '#8a7a62' }, { seg: 12, sub: 1 }, true);
      head(r, { skin: '#b08468', hair: '#8a3a1c', beard: 0.15 });
      r.add(tube([along(-0.16), along(0.5)], [0.02, 0.022], { seg: 8, steps: 3 }), B.main, { c: '#6a4a30', layer: Skin.leather });
      r.add(P.box, B.main, { c: '#a4a8b2', metal: 0.92, layer: Skin.plate, at: along(0.52), scale: [0.12, 0.27, 0.12] }); for (const s of [-1, 1]) r.add(P.box, B.main, { c: '#c4c8d2', metal: 0.92, layer: Skin.plate, at: along(0.52, 0, s * 0.13), scale: [0.135, 0.05, 0.135] });
    } else if (id === 'shop') warlock(r, outfit(2), { hat: true });
    else if (id === 'oath') sister(r);
    else knight(r, outfit(4, { helmet: [4, 0] }));
    cache.set(key, (g = r.build()));
  }
  return g;
}
