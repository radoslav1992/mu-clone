import * as THREE from 'three';
import { CLASSES, type ArmsId, type ClassId, type EquipSlot } from '../../shared/data';
import type { Appearance } from '../../shared/protocol';
import { B, P, Part, RigBuilder, type PartOpts } from './rig';
import { chamferBox } from './kit';
import { GEMS, PI, TIERS, along, cape, lathe, mid } from './parts';
import { girdle, skirtOf, tabard } from './armoury';
import { Page } from './figures';
import { apron, bootTop, bracer, cloth, fleshOf, frontOf, hide, person, rolled, vest } from './folk';
import { RAD, bump, lerp, sheet } from './forge';
import { slices } from './helms';
import { beard, bell, collar, hood, mantlet } from './tailor';
import { knightKit, rangerKit, riftKit, warlockKit } from './outfits';
import { pitmaster, rollkeeper } from './keepers';
import { stablehand } from './mates';
import { sizeOf } from './things';
import { greyFighter, herald, widow } from './oathless';
import { RIFT_LOOK, keeper, riftAxe, riftBow, riftStaff } from './riftwork';
import { Clay, blade, detail, plate, steel, tube, type V3 } from './sculpt';
import { Skin } from './surfaces';

const cache = new Map<string, THREE.BufferGeometry>();
/** Puts a weapon in the hands: one of nine tiers, or one of the three made at the crucible. */
export const arm = (r: RigBuilder, cls: ArmsId, tier: number) => (cls === 'knight' ? (tier === RIFT_LOOK ? riftAxe(r) : greatsword(r, tier)) : cls === 'warlock' ? (tier === RIFT_LOOK ? riftStaff(r) : staff(r, tier)) : tier === RIFT_LOOK ? riftBow(r) : bow(r, tier));

export function greatsword(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, bright = ['#b9b2a8', '#dfe3ea', '#ecd4b8', '#cfdcf8', '#f2c0c4', '#cfe4d4', '#c4f0f6', '#fff0c8', '#f2f0ff'][tier - 1], body = ['#7d756c', '#8f959e', '#8a5a40', '#46568a', '#7a1c30', '#2f5a4a', '#1f6f8e', '#b8781e', '#a9b0d6'][tier - 1], n = Math.min(6, tier), gem = GEMS[tier - 1];
  const trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o }, deep = { ...trim, c: t.main, layer: tier >= 5 ? Skin.etched : Skin.plate };
  // Grip bound in leather, with a cord wound over it.
  r.add(tube([along(-0.26), along(-0.08), along(0.11)], [0.0155, 0.0185, 0.0165], { seg: 9, steps: 6 }), B.main, { c: '#2e1f17', layer: Skin.leather, ...o });
  r.add(tube(Array.from({ length: 64 }, (_, i): V3 => { const a = i * 0.9, z = -0.24 + (i / 63) * 0.33; return along(z, Math.cos(a) * 0.0185, Math.sin(a) * 0.0185); }), [0.0028], { seg: 4, steps: 126 }), B.main, { c: '#6a4a30', layer: Skin.leather, ...o });
  for (const z of [-0.255, 0.1]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.045, 0.045, 0.07] });
  // Pommel: a wheel with a face on either side.
  r.add(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 20, 1).rotateZ(PI / 2), B.main, { ...trim, at: along(-0.3) }); r.add(new THREE.CylinderGeometry(0.02, 0.028, 0.044, 16, 1).rotateZ(PI / 2), B.main, { ...deep, at: along(-0.3) });
  if (tier > 2) for (const s of [-1, 1]) r.add(P.ball, B.main, { c: gem, glow: 0.7, at: along(-0.3, s * 0.02), scale: [0.012, 0.03, 0.03], ...o });
  // Cross-guard: a straight bar at first, then quillons that sweep toward the point.
  const g = 0.125 + n * 0.014, sweep = [0, 0.02, 0.05, 0.09, 0.12, 0.05, 0.13, 0.07, 0.16][tier - 1], z0 = 0.125;
  for (const s of [-1, 1]) {
    r.add(tube([along(z0, 0, s * 0.012), along(z0 + 0.004, 0, s * g * 0.55), along(z0 + sweep * 0.55, 0, s * g * 0.88), along(z0 + sweep, 0, s * g)], [0.019, 0.0135, 0.0125, tier > 3 ? 0.002 : 0.015], { seg: 8, steps: 14, squash: 0.8 }), B.main, trim);
    if (tier < 4) r.add(P.ball, B.main, { ...trim, at: along(z0 + sweep, 0, s * g), scale: [0.036, 0.036, 0.036] });
    if (tier > 3) r.add(tube([along(z0, 0, s * 0.03), along(z0 - 0.035, 0, s * 0.075), along(z0 - 0.1, 0, s * 0.082)], [0.012, 0.0085, 0.001], { seg: 7, steps: 9 }), B.main, trim);
    // Lugs that hold the shoulders of the blade.
    r.add(blade([[0, 0.02, 0.012], [0.05, 0.016, 0.011], [0.115 + n * 0.008, 0.002, 0.004]]), B.main, { ...deep, at: along(z0 + 0.008, 0, s * 0.014) });
  }
  r.add(chamferBox(0.036, 0.07, 0.046, 0.007), B.main, { ...deep, at: along(z0) });
  if (tier === 8) for (let i = 0; i < 12; i++) { const a = i * 0.5236, q = i % 2 ? 0.075 : 0.12; r.add(tube([along(z0 + Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03), along(z0 + Math.cos(a) * q, 0, Math.sin(a) * q)], [0.012, 0.001], { seg: 4, steps: 2, squash: 0.5 }), B.main, trim); }
  if (tier > 2) for (const s of [-1, 1]) { r.add(new THREE.TorusGeometry(0.016, 0.004, 6, 18).rotateY(PI / 2), B.main, { ...trim, at: along(z0, s * 0.019) }); r.add(P.gem, B.main, { c: gem, glow: 1, at: along(z0, s * 0.02), scale: [0.012, 0.028, 0.034], ...o }); }
  const L = 1.06 + n * 0.055, w = 0.034 + n * 0.005, T = 0.0075 + n * 0.0006, smoothly = (p: [number, number, number][], m = 22) => { const c = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)), false, 'centripetal'); return Array.from({ length: m + 1 }, (_, i) => c.getPoint(i / m)).map((v): [number, number, number] => [v.x, Math.max(0.0015, v.y), Math.max(0.001, v.z)]); };
  const cut: [number, number, number][] = [
    [[0, w, T], [L * 0.5, w * 0.86, T * 0.85], [L * 0.86, w * 0.66, T * 0.65], [L * 0.95, w * 0.4, T * 0.5], [L, 0.0015, 0.001]],
    [[0, w, T], [L * 0.6, w * 0.9, T * 0.85], [L * 0.88, w * 0.72, T * 0.65], [L, 0.0015, 0.001]],
    smoothly([[0, w * 0.8, T], [0.06, w * 1.12, T], [0.18, w * 0.86, T], [L * 0.6, w * 1.08, T * 0.85], [L * 0.8, w, T * 0.75], [L, 0.0015, 0.001]]),
    smoothly([[0, w * 0.72, T], [0.08, w * 1.25, T], [0.18, w * 0.8, T], [L * 0.5, w * 0.92, T * 0.9], [L * 0.78, w * 1.25, T * 0.75], [L, 0.0015, 0.001]]),
    [[0, w * 0.72, T], [0.07, w * 1.5, T], [0.11, w * 0.95, T], [0.17, w * 0.85, T], [L * 0.36, w * 1.0, T * 0.95], [L * 0.4, w * 1.34, T * 0.95], [L * 0.46, w * 0.96, T * 0.9], [L * 0.76, w * 1.3, T * 0.75], [L * 0.84, w * 1.14, T * 0.7], [L, 0.0015, 0.001]],
    // Cut like a coffin lid, toothed like a jaw, flared like a flame.
    [[0, w * 0.76, T], [0.09, w * 1.45, T], [0.18, w * 0.95, T], [L * 0.6, w * 1.1, T * 0.9], [L * 0.86, w * 1.5, T * 0.75], [L * 0.94, w * 0.9, T * 0.6], [L, 0.0015, 0.001]],
    [[0, w * 0.7, T], [0.08, w * 1.3, T], ...Array.from({ length: 14 }, (_, i): [number, number, number] => [0.15 + ((L - 0.36) * i) / 13, w * (i % 2 ? 1.42 : 0.92) * (1 - i * 0.018), T * (1 - i * 0.02)]), [L - 0.12, w * 0.85, T * 0.6], [L, 0.0015, 0.001]],
    smoothly([[0, w * 0.72, T], [0.07, w * 1.2, T], [0.2, w * 0.9, T], [L * 0.42, w * 1.05, T * 0.9], [L * 0.62, w * 1.5, T * 0.8], [L * 0.76, w * 1.35, T * 0.75], [L * 0.86, w * 0.8, T * 0.6], [L, 0.0015, 0.001]], 26),
    smoothly([[0, w * 0.6, T], [0.09, w * 1.1, T], [0.24, w * 0.72, T], [L * 0.5, w * 0.98, T * 0.9], [L * 0.8, w * 1.25, T * 0.75], [L * 1.05, 0.0015, 0.001]], 24),
  ][tier - 1] as [number, number, number][];
  const [flat, bevel] = steel(cut, { fuller: tier > 2 ? 0.34 : 0.24, reach: tier < 3 ? 0.62 : 0.82 });
  r.add(flat, B.main, { c: tier < 3 ? bright : body, metal: 0.96, layer: tier >= 4 ? Skin.etched : Skin.plate, at: along(0.145), ...o });
  r.add(bevel, B.main, { c: bright, metal: 0.98, layer: Skin.plate, at: along(0.145), ...o });
  if (tier === 9) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) r.add(P.gem, B.main, { c: gem, glow: 1.3, layer: Skin.bone, at: along(0.36 + i * 0.145, 0, s * (0.095 + (i % 2) * 0.026 - i * 0.003)), rot: [s * 0.22, 0, 0], scale: [0.017, 0.03, 0.13 - i * 0.01], ...o });
  // Runes in the hollow of the blade.
  if (tier > 2) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) r.add(P.gem, B.main, { c: gem, glow: 0.8, at: along(0.26 + i * 0.085, s * T * 0.42), scale: [0.006, 0.011 + (i % 2) * 0.006, 0.05 - (i % 3) * 0.012], ...o });
}

function staff(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, orb = ['#ffa844', '#6cf0a0', '#ff6020', '#8a66ff', '#ff3f86', '#2cf08a', '#2cc8ff', '#ffb42a', '#b48aff'][tier - 1], big = Math.min(5, tier);
  const wood = tier < 3, trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o }, k = wood ? 0.018 : 0.004;
  r.add(tube([along(-0.86), along(-0.4, k, -k), along(0, 0, 0), along(0.45, -k, k * 1.4), along(0.95, k * 0.5, 0)], [0.015, 0.02, 0.0225, 0.021, 0.026], { seg: 8, steps: 18 }), B.main, { c: ['#5d432c', '#cbbd98', '#3c2820', '#262a40', '#2e1018', '#16261f', '#12364a', '#5a2a14', '#c4c8e0'][tier - 1], metal: wood ? 0 : 0.5, layer: tier === 1 ? Skin.leather : tier === 2 ? Skin.bone : Skin.plate, ...o });
  for (const z of [-0.84, -0.14, 0.15, 0.55, 0.92]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.06, 0.06, 0.1] });
  const top = 1.1, n = tier === 1 ? 3 : tier === 6 ? 4 : tier === 7 ? 5 : tier === 9 ? 3 : 2 + Math.min(7, tier), wide = 0.085 + big * 0.014;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), up = 0.14 + big * 0.035;
    r.add(tube([along(0.93, c * 0.018, s * 0.018), along(0.99, c * wide, s * wide), along(top + 0.04, c * wide * 1.12, s * wide * 1.12), along(top + up, c * wide * 0.4, s * wide * 0.4)], [0.02, 0.017, 0.013, 0.002], { seg: 6, steps: 9 }), B.main, tier < 3 ? { c: tier === 1 ? '#5d432c' : '#d8cba8', layer: tier === 1 ? Skin.leather : Skin.bone, ...o } : trim);
    if (tier > 3) r.add(tube([along(0.96, c * wide * 0.8, s * wide * 0.8), along(0.98, c * wide * 1.9, s * wide * 1.9), along(1.12, c * wide * 2.25, s * wide * 2.25)], [0.014, 0.01, 0.002], { seg: 5, steps: 6 }), B.main, trim);
  }
  r.add(new THREE.IcosahedronGeometry(0.5, 0), B.main, { c: orb, glow: 0.75, layer: Skin.bone, at: along(top), scale: [0.105 + big * 0.009, 0.105 + big * 0.009, 0.14 + big * 0.014], ...o });
  // A shepherd's crook for the dead, a ring of drowned bells, a sun on a pole.
  if (tier === 6) r.add(tube([along(0.9, 0, -0.03), along(1.05, 0, -0.2), along(1.32, 0, -0.24), along(1.5, 0, -0.08), along(1.46, 0, 0.12), along(1.3, 0, 0.15), along(1.24, 0, 0.06)], [0.024, 0.026, 0.024, 0.021, 0.016, 0.01, 0.002], { seg: 7, steps: 24 }), B.main, trim);
  if (tier === 7) for (let i = 0; i < 9; i++) { const a = i * 0.698, q = 0.2; r.add(tube([along(top + Math.cos(a) * 0.06, 0.12 * Math.sin(a * 2), Math.sin(a) * 0.1), along(top + Math.cos(a) * q, 0.05 * Math.sin(a * 2), Math.sin(a) * q), along(top + 0.06 + Math.cos(a) * 0.29, 0, Math.sin(a) * 0.27)], [0.016, 0.012, 0.002], { seg: 5, steps: 6, squash: 0.5 }), B.main, i % 2 ? trim : { ...trim, c: '#2a9ab8' }); }
  if (tier === 8) for (let i = 0; i < 16; i++) { const a = i * 0.3927, q = i % 2 ? 0.27 : 0.36; r.add(tube([along(top + Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19), along(top + Math.cos(a) * q, 0, Math.sin(a) * q)], [0.018, 0.002], { seg: 4, steps: 2, squash: 0.5 }), B.main, trim); }
  if (tier === 9) {
    for (const [q, x, y] of [[0.24, 0.2, 0], [0.3, 1.2, 0.5]]) r.add(new THREE.TorusGeometry(q, 0.008, 6, 34), B.main, { ...trim, at: along(top), rot: [x, y, 0.4] });
    for (let i = 0; i < 8; i++) { const a = i * 0.785, q = i % 2 ? 0.3 : 0.4; r.add(P.gem, B.main, { c: orb, glow: 1.3, layer: Skin.bone, at: along(top + Math.cos(a) * q, 0, Math.sin(a) * q), rot: [-a, 0, 0], scale: [0.03, 0.045, i % 2 ? 0.13 : 0.22], ...o }); }
  }
  if (tier === 5 || tier === 8) r.add(new THREE.TorusGeometry(0.2, 0.009, 6, 28), B.main, { ...trim, at: along(top), rot: [0.3, 0.2, 0] });
}

function bow(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, X = 0.39, Y = 0.86, Z = 0.04, R = 0.68 + Math.min(6, tier) * 0.03;
  const p = (z: number, y: number, x = 0): V3 => [X + x, Y + y, Z + z], trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const body = { c: ['#6a4526', '#8a7f68', '#8a4426', '#3c4a74', '#7a1a2c', '#2c5546', '#1c6a8a', '#b06e1c', '#c9cee6'][tier - 1], metal: tier > 2 ? 0.8 : 0, layer: tier > 2 ? Skin.plate : tier === 2 ? Skin.bone : Skin.leather, ...o };
  for (const s of [-1, 1]) {
    r.add(tube([p(0, -0.035), p(s * R * 0.22, -0.085), p(s * R * 0.55, -0.055), p(s * R * 0.85, 0.075), p(s * R, 0.155), p(s * R * 1.06, 0.12)], [0.026, 0.029, 0.023, 0.016, 0.011, 0.007], { seg: 8, steps: 16, squash: 1.35 }), B.off, body);
    for (const k of [0.15, 0.5, 0.94]) r.add(P.ring, B.off, { ...trim, at: p(s * R * k, k < 0.3 ? -0.075 : k < 0.7 ? -0.06 : 0.128), rot: [k > 0.9 ? s * 0.9 : 0, 0, 0], scale: [0.066 - k * 0.032, 0.076 - k * 0.032, 0.1] });
    // Thorns that lie along the limb and sweep to its tip, each smaller than the last.
    const line = new THREE.CatmullRomCurve3([p(0, -0.035), p(s * R * 0.22, -0.085), p(s * R * 0.55, -0.055), p(s * R * 0.85, 0.075), p(s * R, 0.155), p(s * R * 1.06, 0.12)].map((q) => new THREE.Vector3(...q)));
    if (tier > 1) for (let i = 0; i < Math.min(tier > 6 ? 5 : 4, tier); i++) { const u = 0.24 + i * (tier > 6 ? 0.095 : 0.12), l = 0.17 - i * 0.02, a = line.getPoint(u), b = line.getPoint(Math.min(0.99, u + l * 0.7)), d = line.getPoint(Math.min(0.99, u + l * 1.35)); r.add(tube([[a.x, a.y - 0.006, a.z], [b.x, b.y - 0.042 + i * 0.004, b.z], [d.x, d.y - 0.075 + i * 0.008, d.z]], [0.017, 0.0125, 0.0008], { seg: 7, steps: 9, squash: 1.7 }), B.off, trim); }
    if (tier > 3) r.add(P.gem, B.off, { c: GEMS[tier - 1], glow: 1, at: p(s * R * 0.55, -0.055), scale: [0.055, 0.05, 0.09], ...o });
  }
  r.add(tube([p(-R, 0.155), p(R, 0.155)], [0.0032, 0.0032], { seg: 4, steps: 1 }), B.off, { c: '#e8e0cc', glow: tier >= 4 ? 0.5 : 0.05, ...o });
  // The last bows open like a fin, like the rising sun, and like a comet with its pieces still following.
  if (tier === 9) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.add(P.gem, B.off, { c: GEMS[8], glow: 1.3, layer: Skin.bone, at: p(s * R * (0.24 + i * 0.17), -0.17 - Math.sin(i * 0.9) * 0.04 + i * 0.03), rot: [s * (0.15 + i * 0.16), 0, 0], scale: [0.03, 0.045, 0.16 - i * 0.012], ...o });
  if (tier > 6 && tier < 9) for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4, l = tier === 8 ? (i % 2 ? 0.16 : 0.24) : 0.21 - Math.abs(i - 4) * 0.012; r.add(tube([p(Math.sin(a) * 0.06, -0.08 - Math.cos(a) * 0.02), p(Math.sin(a) * (0.06 + l), -0.08 - Math.cos(a) * l)], [0.013, 0.002], { seg: 4, steps: 2, squash: 0.5 }), B.off, tier === 7 && i % 2 ? { ...trim, c: '#2a9ab8' } : trim); }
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

/** Knights carry a shield on the left forearm: a buckler, a kite, a heater, two that grow horns, a coffin lid, a shell, a sun and a falling star. */
function shield(r: RigBuilder, tier: number, turn = 0.5) {
  const t = pal(tier), o = { slot: Part.offhand }, trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const prof: [number, number][] = [
    [[-0.22, 0.01], [-0.19, 0.11], [-0.11, 0.19], [0, 0.22], [0.11, 0.19], [0.19, 0.11], [0.22, 0.01]],
    [[-0.44, 0.006], [-0.3, 0.09], [-0.1, 0.18], [0.1, 0.225], [0.22, 0.19], [0.29, 0.09], [0.31, 0.01]],
    [[-0.42, 0.006], [-0.32, 0.12], [-0.14, 0.215], [0.08, 0.25], [0.24, 0.255], [0.275, 0.14], [0.31, 0.01]],
    [[-0.5, 0.006], [-0.36, 0.1], [-0.18, 0.235], [0.02, 0.225], [0.2, 0.275], [0.27, 0.15], [0.36, 0.01]],
    [[-0.56, 0.006], [-0.42, 0.1], [-0.24, 0.25], [-0.06, 0.225], [0.16, 0.29], [0.28, 0.17], [0.42, 0.01]],
    [[-0.56, 0.12], [-0.5, 0.15], [-0.2, 0.2], [0.12, 0.26], [0.24, 0.28], [0.36, 0.2], [0.42, 0.14]],
    [[-0.4, 0.05], [-0.34, 0.1], [-0.2, 0.22], [0, 0.31], [0.2, 0.32], [0.33, 0.22], [0.4, 0.02]],
    [[-0.36, 0.01], [-0.31, 0.16], [-0.18, 0.29], [0, 0.34], [0.18, 0.29], [0.31, 0.16], [0.36, 0.01]],
    [[-0.62, 0.004], [-0.42, 0.09], [-0.2, 0.15], [-0.02, 0.25], [0.12, 0.33], [0.22, 0.2], [0.46, 0.01]],
  ][tier - 1] as [number, number][];
  const b = board(prof, 0.075 + tier * 0.006), put = holder(r, B.foreL, [0.465, 1.03, 0.03], turn);
  put(b.face, { c: tier === 1 ? '#6a4a2e' : t.main, metal: tier === 1 ? 0.05 : t.metal, layer: tier === 1 ? Skin.leather : tier >= 4 ? Skin.etched : Skin.plate, ...o });
  put(tube(b.edge, [0.015 + tier * 0.001], { seg: 6, steps: 60, loop: true }), trim);
  // A raised spine, with a boss where a blow lands.
  const top = prof[prof.length - 1][0], low = prof[0][0], front = (u: number, y: number, w: number): V3 => [b.x(u, y) + 0.006, y, u * w];
  if (tier > 1) {
    put(tube([front(0, low + 0.03, 0), front(0, (low + top) / 2, 0), front(0, top - 0.02, 0)], [0.006, 0.02, 0.008], { seg: 6, steps: 14, squash: 0.7 }), trim);
    for (const s of [-1, 1]) put(tube([front(0, 0.02, 0), front(s * 0.45, 0.09, 0.24), front(s * 0.88, 0.14, 0.24)], [0.017, 0.012, 0.004], { seg: 5, steps: 8, squash: 0.7 }), trim);
  } else for (let i = 0; i < 8; i++) { const q = (i / 8) * PI * 2; put(P.dome, { ...trim, c: '#a8a096' }, 0.03, Math.sin(q) * 0.165, Math.cos(q) * 0.165, 0.03, -PI / 2); }
  put(P.dome, trim, b.x(0, 0) - 0.006, 0.02, 0, [0.12, 0.09, 0.12], -PI / 2);
  if (tier > 2) put(P.gem, { c: GEMS[tier - 1], glow: 0.7, ...o }, b.x(0, 0) + 0.036, 0.02, 0, [0.045, 0.085, 0.065]);
  // Ribs of a shell, or rays of a sun that reach past the rim.
  if (tier === 7) for (let i = 0; i < 7; i++) { const u = (i / 6 - 0.5) * 1.5; put(tube([front(0, -0.36, 0), front(u * 0.7, -0.05, 0.3), front(u, 0.24, 0.29)], [0.006, 0.014, 0.005], { seg: 5, steps: 8, squash: 0.7 }), trim); }
  if (tier === 8) for (let i = 0; i < 16; i++) { const a = i * 0.3927, q = i % 2 ? 0.42 : 0.5; put(tube([[0.0, Math.sin(a) * 0.33, Math.cos(a) * 0.31], [0.0, Math.sin(a) * q, Math.cos(a) * q * 0.95]], [0.026, 0.002], { seg: 4, steps: 2, squash: 0.45 }), trim); }
  if (tier === 9) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(P.gem, { c: GEMS[8], glow: 1.2, layer: Skin.bone, ...o }, 0.03, 0.27 - i * 0.17, s * (0.33 - i * 0.045), [0.03, 0.19 - i * 0.02, 0.05], 0);
  if (tier > 3 && tier < 7) for (const s of [-1, 1]) for (let i = 0; i < Math.min(3, tier - 2); i++) {
    const y = 0.21 - i * 0.12, w = 0.255 - i * 0.012;
    put(tube([[0, y, s * w], [0.01, y + 0.05, s * (w + 0.07)], [-0.01, y + 0.13 - i * 0.02, s * (w + 0.1)]], [0.022, 0.016, 0.002], { seg: 6, steps: 8, squash: 0.6 }), trim);
  }
}

/** Warlocks hold a heavy book, bound tighter the more it knows. */
function tome(r: RigBuilder, tier: number, turn = 0.85) {
  const t = pal(tier), o = { slot: Part.offhand }, k = 1 + Math.min(6, tier) * 0.05, W = 0.215 * k, H = 0.29 * k, D = 0.075 + tier * 0.006;
  const cover = { c: ['#5a3a26', '#6b6450', '#6e2f22', '#262a58', '#4a0f22', '#16332a', '#0e3a52', '#7a3a12', '#2a2058'][tier - 1], layer: Skin.leather, ...o }, trim = { c: tier === 1 ? '#a88a54' : t.trim, metal: 0.92, layer: Skin.plate, ...o };
  const put = holder(r, B.off, [0.43, 0.8, 0.075], turn);
  put(P.box, { c: '#d8ccaa', layer: Skin.cloth, ...o }, 0, 0, 0.004, [D * 0.72, H * 0.93, W * 0.94]);
  for (const s of [-1, 1]) {
    put(P.box, cover, s * D * 0.42, 0, 0, [D * 0.16, H, W]);
    for (const y of [-1, 1]) for (const z of [-1, 1]) put(P.box, trim, s * D * 0.45, y * H * 0.42, z * W * 0.4, [D * 0.2, H * 0.17, W * 0.21]);
  }
  put(P.cyl, cover, 0, 0, -W * 0.5, [D * 1.02, H, 0.035]);
  for (const y of [-0.3, 0, 0.3]) put(P.box, trim, 0, y * H, -W * 0.5, [D * 1.1, 0.018, 0.05]);
  const glow = glowOf(tier);
  put(P.gem, { c: glow, glow: tier > 1 ? 0.6 : 0.2, ...o }, D * 0.52, 0, 0, [0.03, 0.08 + tier * 0.006, 0.06 + tier * 0.005]);
  if (tier > 2) put(new THREE.TorusGeometry(0.062, 0.006, 6, 24).rotateY(PI / 2), trim, D * 0.52);
  if (tier > 3) for (let i = 0; i < 4; i++) { const q = PI / 4 + (i * PI) / 2; put(tube([[D * 0.5, Math.sin(q) * 0.07, Math.cos(q) * 0.07], [D * 0.56, Math.sin(q) * 0.12, Math.cos(q) * 0.1], [D * 0.5, Math.sin(q) * 0.18, Math.cos(q) * 0.13]], [0.009, 0.007, 0.002], { seg: 5, steps: 6 }), trim); }
}

/** Every ranger has arrows. A quiver from the off-hand place replaces the plain one. */
export function quiver(r0: RigBuilder, tier: number) {
  // Hangs close to the back of whoever carries it.
  const near = 0.055, r = { add: (g: THREE.BufferGeometry | THREE.BufferGeometry[], b: B, m: PartOpts) => { for (const x of Array.isArray(g) ? g : [g]) { if (m.at) r0.add(x, b, { ...m, at: [m.at[0], m.at[1], m.at[2] + near] }); else r0.add(x.clone().translate(0, 0, near), b, m); } } };
  const t = pal(tier), o = { slot: tier ? Part.offhand : 0 }, k = 1 + Math.min(6, tier) * 0.055, rot = [0.12, 0, 0.42] as V3;
  const trim = { c: tier ? t.trim : '#b08c58', metal: 0.85, layer: Skin.plate, ...o }, hide = { c: ['#5b3a22', '#6a4527', '#7a7462', '#5a2a1e', '#2a3458', '#5a1226', '#1f4236', '#14506a', '#9a5e18', '#c0c4de'][tier], metal: tier > 2 ? 0.55 : 0, layer: tier > 2 ? Skin.plate : Skin.leather, ...o };
  r.add(tube([[-0.02, 1.2, -0.35], [-0.21, 1.64, -0.34]], [0.05 * k, 0.062 * k, 0.066 * k], { seg: 10, steps: 4 }), B.torso, hide);
  for (const q of tier > 1 ? [0.12, 0.5, 0.9] : [0.12, 0.9]) r.add(P.ring, B.torso, { ...trim, at: [mid(-0.02, -0.21, q), mid(1.2, 1.64, q), mid(-0.35, -0.34, q)], rot: [PI / 2 + 0.05, -0.41, 0], scale: [0.125 * k, 0.125 * k, 0.14] });
  if (tier > 2) r.add(P.gem, B.torso, { c: GEMS[tier - 1], glow: 1, at: [-0.115, 1.42, -0.416], scale: [0.05, 0.08, 0.03], ...o });
  const feather = ['#e4dcc8', '#e4dcc8', '#f0e8d0', '#ff9a4a', '#8fc8ff', '#ff6a8a', '#7affb8', '#8af0ff', '#ffdc7a', '#d0b4ff'][tier], dark = ['#a8382c', '#7a8a3a', '#8a7f68', '#5a1a10', '#2a3a78', '#4a0a1a', '#0e3a2a', '#0e4a66', '#8a3a10', '#3a2a7a'][tier];
  for (let i = 0; i < 7 + Math.max(0, Math.min(5, tier) - 1); i++) {
    const x = Math.cos(i * 2.4) * 0.011 * i ** 0.6 * 2, z = Math.sin(i * 2.4) * 0.011 * i ** 0.6 * 2;
    r.add(P.cyl, B.torso, { c: '#a88a5c', at: [-0.235 + x, 1.7, -0.343 + z], rot, scale: [0.009, 0.16, 0.009], ...o });
    for (const y of [0, 1.05, 2.1]) r.add(P.box, B.torso, { c: i % 3 ? feather : dark, glow: tier > 3 && i % 3 ? 0.5 : 0, at: [-0.258 + x, 1.752 + (i % 3) * 0.012, -0.347 + z], rot: [0.12, y, 0.42], scale: [0.034, 0.075, 0.0025], ...o });
  }
}

const pal = (tier: number) => TIERS[Math.max(0, tier - 1)];
const tierOf = (a: Appearance, s: 'helmet' | 'armor' | 'gloves' | 'pants' | 'boots' | 'offhand') => a[s]?.[0] ?? 0;
/** A hero dressed in one tier, for people who never change. */
export const outfit = (tier: number, o: Partial<Appearance> = {}): Appearance => ({ helmet: null, armor: [tier, 0], weapon: null, gloves: [tier, 0], pants: [tier, 0], boots: [tier, 0], offhand: null, wings: null, wingUp: 0, aura: null, pet: false, ...o });

const glowOf = (tier: number) => ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98', '#4dffa8', '#5ae0ff', '#ffcf5a', '#c49aff'][Math.max(0, tier - 1)];
/** What the second class adds: each one is told from afar by what it wears on its back. */
function raised(r: RigBuilder, cls: ClassId, a: Appearance) {
  const at = tierOf(a, 'armor'), i = Math.max(0, at - 1);
  if (cls === 'knight') {
    const gold = { c: '#d3a04a', metal: 0.95, layer: Skin.plate }, fur = new Clay(0.021, { c: ['#5a4634', '#4a3c30', '#6b6358', '#3b2620', '#332824', '#2c2c26', '#4a5a62', '#6a4a2a', '#5a5a78'][i], layer: Skin.hair, k: 0.03 });
    // A war cloak under a mantle of fur, held by two gold clasps and a chain.
    cape(r, ['#5a2422', '#64231f', '#6d1f1c', '#631417', '#7a1020', '#1c4434', '#12506c', '#8a1c10', '#33266e'][i], { w0: 0.56, w1: 1.04, len: 1.38, trim: gold.c, y: 1.52 });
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
    cape(r, ['#22264a', '#2b3258', '#3a1e3c', '#161b46', '#33102c', '#10291f', '#0c2f46', '#5a2010', '#2c2160'][i], { w0: 0.5, w1: 1.0, len: 1.4, trim: gold.c });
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
    cape(r, ['#2c4a4c', '#3a5458', '#4a2f2c', '#1f3a5c', '#432040', '#1c4034', '#144a62', '#7a3414', '#352a72'][i], { w0: 0.48, w1: 0.96, len: 1.34, z: -0.2, trim: silver.c });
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

/** The tier of every piece somebody wears, 0 for none. */
const worn = (a: Appearance) => ({ helmet: tierOf(a, 'helmet'), armor: tierOf(a, 'armor'), gloves: tierOf(a, 'gloves'), pants: tierOf(a, 'pants'), boots: tierOf(a, 'boots'), offhand: tierOf(a, 'offhand') });
const WORN = ['helmet', 'armor', 'weapon', 'gloves', 'pants', 'boots', 'offhand'] as const;
export function heroGeometry(cls: ClassId, a: Appearance) {
  const [arms, held] = [a.wc ?? CLASSES[cls].arms[0], a.oc ?? CLASSES[cls].arms[0]], key = `${cls}|${WORN.map((s) => a[s]?.[0] ?? 0).join()}|${arms}|${held}|${a.g ?? 0}|${a.veil ?? 0}`;
  let g = cache.get(key);
  if (g) cache.delete(key);
  else {
    const r = new RigBuilder();
    if (a.veil) greyFighter(r); else ({ knight: knightKit, warlock: warlockKit, ranger: rangerKit, riftblade: riftKit })[cls](r, worn(a), !!a.g);
    if (a.g) raised(r, cls, a);
    const w = a.weapon?.[0], o = a.offhand?.[0];
    if (w) arm(r, arms, w);
    if (cls === 'ranger') quiver(r, o ?? 0);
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
  if (slot === 'weapon') arm(r, cls, tier);
  else if (slot === 'offhand') { if (cls === 'ranger') quiver(r, tier); else (cls === 'knight' ? shield : tome)(r, tier, 0); }
  else knightKit(r, { ...worn(a), [slot]: tier }, false);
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

/** Sister Averil, who hears the oaths: white wool, a gold circlet, a book of names and a staff of candles. */
function sister(r: RigBuilder) {
  const wool = '#d6cebd', gold = { c: '#c9a052', metal: 0.92, layer: Skin.plate }, green = '#3f6f64', f = person(r, 'dame', { page: Page.crone, chest: cloth(wool, 0.005), fore: cloth(green), leg: cloth('#2c2622'), shin: hide('#3a2c20'), feet: hide('#3a2c20', 0.006), waist: 0.1 }), sh = f.bones[B.armL][2], hip = f.bones[B.legL][2];
  skirtOf(r, f, { c: green, layer: Skin.cloth }, 0.03, { folds: 10, depth: 0.018, flare: 0.13 });
  skirtOf(r, f, { c: wool, layer: Skin.cloth, trim: gold.c }, 0.07, { folds: 12, depth: 0.024, flare: 0.18, open: 15, off: 0.028, band: 0.014, lining: '#8d8676' });
  bell(r, f, { c: wool, trim: gold.c }, { wide: 0.07, drop: 0.11 });
  girdle(r, f, { c: green, trim: gold.c, wide: 0.09, off: 0.024, y: hip + 0.115, pouches: 0, plain: true });
  tabard(r, f, { c: '#7a1f26', trim: gold.c }, 0.11, 0.14, 0.2);
  for (const q of [-1, 1]) sheet(r, B.torso, (u, v, o, w) => f.at('torso', lerp(f.t('torso', hip + 0.1), f.t('torso', sh - 0.04), v), q * (lerp(12, 36, v) + (u - 0.5) * 15) * RAD, 0.014 + o, 0.9, w), { c: '#7a1f26', trim: gold.c, layer: Skin.cloth }, { nu: 4, nv: 12, th: 0.004, band: 0.007, lip: 0.002 });
  mantlet(r, f, { c: '#e6e0d2', trim: gold.c }, sh - 0.09, { off: 0.018, folds: 9, band: 0.009 });
  r.add(P.gem, B.torso, { c: '#ffd890', glow: 0.7, at: frontOf(f, sh - 0.01, 0, null, 0.036), scale: [0.034, 0.05, 0.02], fit: true });
  cape(r, '#c4bca9', { w0: 0.44, w1: 0.86, len: 1.34, trim: gold.c, z: -0.18 });
  hood(r, f, { c: '#e6e0d2', trim: '#cfc6b2' }, { off: 0.002, point: 0.01 });
  sheet(r, B.head, slices(f, [[0.016, 0.121, 0.132, 0.15], [0.032, 0.121, 0.133, 0.151]], -80, 80), { c: gold.c, metal: 0.92, layer: Skin.plate }, { nu: 22, nv: 1, th: 0.004, d: (u) => 0.006 * bump(u - 0.5, 0.06) });
  r.add(P.gem, B.head, { c: '#ffd890', glow: 0.8, at: [0, f.eye[1] + 0.048, f.seg.head.a[2] + 0.139], scale: [0.022, 0.036, 0.016], fit: true });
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

/** Old Mirelle, who will sell anybody anything: a shawl, a hat with a history and every pocket full. */
function shopkeeper(r: RigBuilder) {
  const plum = '#5a3548', moss = '#5c6340', brass = { c: '#c9a052', metal: 0.92, layer: Skin.plate }, f = person(r, 'dame', { page: Page.crone, hair: 'long01', dye: '#b9b2a6', chest: cloth('#cbbfa4'), leg: cloth('#2c2622'), shin: hide('#3a2c20'), feet: hide('#3a2c20', 0.006), waist: 0.1 }), hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  skirtOf(r, f, { c: '#8d7f68', layer: Skin.cloth }, 0.05, { folds: 11, depth: 0.02, flare: 0.16 });
  skirtOf(r, f, { c: plum, layer: Skin.cloth, trim: brass.c }, 0.1, { folds: 12, depth: 0.026, flare: 0.2, open: 20, off: 0.026, band: 0.012 });
  vest(r, f, plum, brass.c, { gap: 12, layer: Skin.cloth }); bell(r, f, { c: '#cbbfa4', trim: '#9a8a66' }, { wide: 0.045, drop: 0.05 });
  apron(r, f, '#8a7a5e', undefined, 0.42);
  girdle(r, f, { trim: brass.c, off: 0.034, pouches: 3, y: hip + 0.08 });
  mantlet(r, f, { c: moss, trim: '#a08a58' }, sh - 0.17, { off: 0.02, folds: 13, grow: 0.006, band: 0.02, open: 14 });
  r.add(P.gem, B.torso, { c: '#e08a4a', glow: 0.3, layer: Skin.bone, at: frontOf(f, sh + 0.0, 0, null, 0.04), scale: [0.05, 0.05, 0.02], fit: true });
  // A broad felt hat, pushed back, with a feather nobody has ever identified.
  const felt = { c: '#4a3040', layer: Skin.cloth };
  r.add(lathe([[0.0, 0.235], [0.03, 0.23], [0.062, 0.17], [0.092, 0.07], [0.106, 0.012], [0.15, -0.006], [0.215, -0.004], [0.245, 0.014], [0.24, 0.005], [0.21, -0.016], [0.15, -0.018], [0.104, 0.0]], 30).rotateX(-0.2), B.head, { ...felt, at: [0, 1.862, -0.022] });
  r.add(new THREE.TorusGeometry(0.105, 0.011, 6, 28).rotateX(PI / 2 - 0.2), B.head, { c: brass.c, layer: Skin.leather, at: [0, 1.882, -0.026] });
  r.add(tube([[0.09, 1.9, 0.0], [0.17, 2.0, -0.05], [0.2, 2.09, -0.16], [0.15, 2.1, -0.28]], [0.008, 0.032, 0.034, 0.003], { seg: 6, steps: 14, squash: 0.25 }), B.head, { c: '#7fa08a', layer: Skin.hair });
}

/** Townsfolk reuse the hero parts with a few tools of their trade. */
export function npcGeometry(id: string) {
  const key = `npc|${id}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();

    if (id === 'forge' || id === 'rootwright') {
      // Two smiths: one built like his own anvil, and one who learned the trade from tree roots.
      const root = id === 'rootwright', skin = fleshOf(root ? Page.woman : Page.weathered), dye = root ? '#9a5426' : '#8a3a1c';
      const f = person(r, root ? 'ranger' : 'stout', { page: root ? Page.woman : Page.weathered, hair: root ? 'ponytail01' : 'short01', dye, chest: root ? cloth('#8a7a58') : cloth('#6a5f4c'), arm: root ? cloth('#8a7a58') : skin, fore: skin, hands: hide('#4a3322', 0.004), leg: cloth(root ? '#5a5138' : '#4a3b2e'), shin: hide('#33241a', 0.007) });
      if (root) rolled(r, f, 'arm', 0.74, '#8a7a58'); else rolled(r, f, 'arm', 0.08, '#6a5f4c', { wide: 0.2 });
      apron(r, f, root ? '#3c5030' : '#5a3a24', root ? '#8aa05a' : '#8a6238', f.bones[B.shinL][2] + 0.04);
      girdle(r, f, { trim: '#a8925c', off: 0.03, pouches: 2, y: f.bones[B.legL][2] + 0.075 });
      bracer(r, f, '#4a3322', '#8a7a62', { from: 0.45 }); bootTop(r, f, '#3e2c1e');
      if (root) r.add(tube([[-0.11, 1.8, 0.05], [0, 1.85, 0.115], [0.11, 1.8, 0.05]], [0.012, 0.018, 0.012], { seg: 6, steps: 10 }), B.head, { c: '#6a8a3a', layer: Skin.leather }); else beard(r, f, dye, 0.15);
      // A smith's own hammer.
      const [, hh] = sizeOf('ornate_war_hammer'), hk = 0.82 / hh; r.thing('ornate_war_hammer', B.main, { c: '#ffffff', metal: 0.75, layer: Skin.plate, at: along(0.2), rot: [Math.PI / 2, 0, 0], scale: [hk * 1.25, hk, hk * 1.25] });
      collar(r, f, { c: root ? '#8a7a58' : '#6a5f4c' }, 0.055, { open: 14, flare: 0.006 });
    } else if (id === 'shop') shopkeeper(r);
    else if (id === 'alder') rangerKit(r, worn(outfit(3)), false, { page: Page.woman, hair: 'ponytail01', dye: '#2c2018' });
    else if (id === 'greywarden') { knightKit(r, worn(outfit(6, { helmet: [3, 0] }))); greatsword(r, 5); }
    else if (id === 'oath') sister(r);
    else if (id === 'herald') herald(r);
    else if (id === 'widow') widow(r);
    else if (id === 'stable') stablehand(r);
    else if (id === 'pit') pitmaster(r);
    else if (id === 'guild') rollkeeper(r);
    else if (id === 'crucible' || id === 'fenwick') keeper(r, id === 'crucible');
    else knightKit(r, worn(outfit(4, { helmet: [4, 0] })));
    cache.set(key, (g = r.build()));
  }
  return g;
}

/** What raiders carry off: a chest with a barrel lid, plainer or prouder by the land it was filled in. */
export function casketGeometry(tier: number, hue: string) {
  const r = new RigBuilder(), i = tier - 1, W = 0.86, D = 0.54, H = 0.36, L = 0.27, NZ = 0.0;
  const wood = [{ c: '#4a3222', layer: Skin.leather }, { c: '#3a4454', metal: 0.7, layer: Skin.plate }, { c: '#8a5a1e', metal: 0.95, layer: Skin.plate }, { c: '#2a2c36', metal: 0.85, layer: Skin.plate }, { c: '#1e1c4a', metal: 0.6, layer: Skin.plate }][i];
  const band = { c: ['#a8683a', '#c8d2e0', '#ffd070', '#7a8498', '#e0c890'][i], metal: 0.95, layer: Skin.plate }, light = { c: hue, glow: tier > 3 ? 0.42 : 0.16, layer: Skin.bone };
  // The box, and a lid turned on a lathe and cut in half.
  r.add(chamferBox(W, H, D, 0.02), B.torso, { ...wood, at: [0, -0.18, NZ] });
  r.add(new THREE.CylinderGeometry(D / 2, D / 2, W - 0.02, 26, 1, false, 0, PI).rotateZ(PI / 2), B.torso, { ...wood, at: [0, 0.015, 0], rot: [-PI / 2, 0, 0], scale: [1, L / (D / 2), 1] });
  for (const x of [-0.4, -0.2, 0.2, 0.4]) {
    const w = Math.abs(x) > 0.3 ? 0.075 : 0.05;
    r.add(chamferBox(w, H + 0.02, D + 0.035, 0.008), B.torso, { ...band, at: [x, -0.18, 0] });
    r.add(tube(Array.from({ length: 13 }, (_, k): V3 => { const q = (k / 12) * PI; return [x, 0.01 + Math.sin(q) * (L + 0.008), Math.cos(q) * (D / 2 + 0.012)]; }), [w * 0.34], { seg: 6, steps: 22 }), B.torso, band);
    for (const y of [-0.3, -0.18, -0.06]) for (const z of [-1, 1]) r.add(P.ball, B.torso, { ...band, at: [x, y, z * (D / 2 + 0.02)], scale: 0.034 });
  }
  for (const y of [-0.345, -0.012]) r.add(chamferBox(W + 0.03, 0.045, D + 0.04, 0.01), B.torso, { ...band, at: [0, y, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) r.add(P.ball, B.torso, { ...band, at: [x * 0.38, -0.4, z * 0.22], scale: [0.11, 0.09, 0.11] });
  for (const x of [-1, 1]) r.add(tube([[x * 0.44, -0.1, 0.1], [x * 0.52, -0.16, 0.08], [x * 0.52, -0.16, -0.08], [x * 0.44, -0.1, -0.1]], [0.016], { seg: 6, steps: 14 }), B.torso, band);
  // The lock: a boss with a stone in it, and a hasp over the lip of the lid.
  r.add(P.cyl, B.torso, { ...band, at: [0, -0.07, D / 2 + 0.03], rot: [PI / 2, 0, 0], scale: [0.25, 0.05, 0.25] }).add(new THREE.TorusGeometry(0.1, 0.018, 7, 26), B.torso, { ...band, at: [0, -0.07, D / 2 + 0.055] }).add(P.gem, B.torso, { ...light, at: [0, -0.07, D / 2 + 0.06], scale: [0.13, 0.17, 0.08] });
  r.add(chamferBox(0.1, 0.17, 0.03, 0.01), B.torso, { ...band, at: [0, 0.07, D / 2 + 0.012], rot: [-0.18, 0, 0] });
  if (tier === 3) for (let k = 0; k < 9; k++) { const q = (k / 9) * PI * 2; for (const x of [-0.3, 0.3]) r.add(P.spike, B.torso, { ...band, at: [x + Math.sin(q) * 0.055, -0.18 + Math.cos(q) * 0.055, D / 2 + 0.012], rot: [0, 0, -q], scale: [0.02, 0.05, 0.02] }); }
  // Runes cut into the iron, lit from inside.
  if (tier === 4) for (const x of [-0.3, 0.3]) for (const [a, b] of [[[-0.035, -0.28], [0.0, -0.1]], [[0.0, -0.1], [0.035, -0.2]], [[-0.04, -0.2], [0.04, -0.27]]] as const) r.add(tube([[x + a[0], a[1], D / 2 + 0.006], [x + b[0], b[1], D / 2 + 0.006]], [0.011], { seg: 5, steps: 3 }), B.torso, light);
  if (tier === 5) {
    for (const [x, y] of [[-0.31, -0.1], [-0.27, -0.27], [0.3, -0.13], [0.33, -0.28], [0.26, -0.24], [-0.34, -0.2]]) r.add(P.gem, B.torso, { ...light, at: [x, y, D / 2 + 0.004], scale: [0.036, 0.05, 0.016] });
    r.add(tube(Array.from({ length: 13 }, (_, k): V3 => { const q = PI * 1.5 + ((k / 12) * 2 - 1) * 2.0; return [Math.cos(q) * 0.13, 0.42 + Math.sin(q) * 0.13, 0]; }), [0.003, 0.026, 0.036, 0.026, 0.003], { seg: 7, steps: 26 }), B.torso, band).add(P.gem, B.torso, { ...light, at: [0, 0.42, 0], scale: [0.08, 0.11, 0.06] });
  }
  return r.build();
}
