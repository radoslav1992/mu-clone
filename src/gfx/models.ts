import * as THREE from 'three';
import { CLASSES, type ArmsId, type ClassId, type EquipSlot } from '../../shared/data';
import type { Appearance } from '../../shared/protocol';
import { B, P, Part, RigBuilder, type PartOpts } from './rig';
import { chamferBox } from './kit';
import { BELT, FLESH, GEMS, PI, TIERS, along, belt, cape, crest, cuisses, greathelm, greaves, head, human, lathe, mantle, mid, pauldrons, robeSkin, sabatons, shell, smooth, spines, vambraces, type Look } from './parts';
import { pitmaster, rollkeeper } from './keepers';
import { stablehand } from './mates';
import { greyFighter, herald, widow } from './oathless';
import { RIFT_LOOK, keeper, riftAxe, riftBow, riftStaff } from './riftwork';
import { Clay, blade, detail, drape, plate, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';

const cache = new Map<string, THREE.BufferGeometry>();
/** Puts a weapon in the hands: one of nine tiers, or one of the three made at the crucible. */
export const arm = (r: RigBuilder, cls: ArmsId, tier: number) => (cls === 'knight' ? (tier === RIFT_LOOK ? riftAxe(r) : greatsword(r, tier)) : cls === 'warlock' ? (tier === RIFT_LOOK ? riftStaff(r) : staff(r, tier)) : tier === RIFT_LOOK ? riftBow(r) : bow(r, tier));

export function greatsword(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1], o = { slot: 1 }, steel = ['#a59a8e', '#d2d6dc', '#e0c4a4', '#b6c6ee', '#e6a8ae', '#a9c2b0', '#9fdcea', '#ffe0a0', '#e4e0ff'][tier - 1], n = Math.min(6, tier), gem = GEMS[tier - 1];
  const trim = { c: t.trim, metal: 0.92, layer: Skin.plate, ...o };
  r.add(tube([along(-0.27), along(0.12)], [0.017, 0.02, 0.018], { seg: 8, steps: 4 }), B.main, { c: '#33221a', layer: Skin.leather, ...o });
  for (let i = 0; i < 5; i++) r.add(P.ring, B.main, { ...trim, at: along(-0.24 + i * 0.075), scale: [0.043, 0.043, 0.05] });
  r.add(P.ball, B.main, { ...trim, at: along(-0.3), scale: [0.05, 0.066, 0.06] });
  if (tier > 2) r.add(P.gem, B.main, { c: gem, glow: 0.7, at: along(-0.34), scale: [0.045, 0.045, 0.06], ...o });
  // Cross-guard: a straight bar at first, then quillons that sweep toward the point.
  const g = 0.17 + n * 0.022, sweep = [0, 0.03, 0.09, 0.15, 0.2, 0.06, 0.22, 0.12, 0.26][tier - 1];
  for (const s of [-1, 1]) {
    r.add(tube([along(0.13), along(0.135, 0, s * g * 0.55), along(0.13 + sweep, 0, s * g)], [0.028, 0.021, tier > 2 ? 0.006 : 0.017], { seg: 8, steps: 7 }), B.main, trim);
    if (tier > 3) r.add(tube([along(0.13, 0, s * 0.06), along(0.06, 0, s * 0.15), along(-0.04, 0, s * 0.17)], [0.018, 0.013, 0.003], { seg: 6 }), B.main, trim);
  }
  r.add(P.ball, B.main, { ...trim, at: along(0.13), scale: [0.075, 0.1, 0.085] });
  if (tier === 8) for (let i = 0; i < 12; i++) { const a = i * 0.5236, q = i % 2 ? 0.13 : 0.19; r.add(tube([along(0.13 + Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), along(0.13 + Math.cos(a) * q, 0, Math.sin(a) * q)], [0.02, 0.002], { seg: 4, steps: 2, squash: 0.5 }), B.main, trim); }
  if (tier > 2) r.add(P.gem, B.main, { c: gem, glow: 1, at: along(0.13), scale: [0.09, 0.05, 0.05], ...o });
  const L = 1.22 + n * 0.075, w = 0.052 + n * 0.007;
  const cut: V3[] = [
    [[0, w, 0.014], [0.06, w, 0.014], [L * 0.6, w * 0.88, 0.011], [L * 0.86, w * 0.7, 0.009], [L, 0.003, 0.002]],
    [[0, w * 0.8, 0.015], [0.1, w, 0.015], [L * 0.7, w * 0.9, 0.011], [L * 0.88, w * 0.72, 0.009], [L, 0.003, 0.002]],
    [[0, w * 0.75, 0.017], [0.09, w * 1.15, 0.016], [0.2, w * 0.85, 0.015], [L * 0.62, w * 1.12, 0.012], [L * 0.8, w * 1.02, 0.01], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.019], [0.1, w * 1.3, 0.017], [0.2, w * 0.8, 0.016], [L * 0.5, w * 0.92, 0.014], [L * 0.76, w * 1.28, 0.011], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.02], [0.08, w * 1.5, 0.018], [0.17, w * 0.85, 0.017], [L * 0.32, w * 1.02, 0.015], [L * 0.36, w * 1.28, 0.014], [L * 0.44, w * 0.95, 0.014], [L * 0.72, w * 1.3, 0.011], [L, 0.003, 0.002]],
    // Cut like a coffin lid, toothed like a jaw, flared like a flame.
    [[0, w * 0.75, 0.021], [0.1, w * 1.5, 0.019], [0.2, w * 0.95, 0.018], [L * 0.6, w * 1.12, 0.014], [L * 0.86, w * 1.5, 0.012], [L * 0.95, w * 0.9, 0.009], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.021], [0.08, w * 1.35, 0.019], ...Array.from({ length: 12 }, (_, i): V3 => [0.16 + ((L - 0.42) * i) / 11, w * (i % 2 ? 1.42 : 0.86) * (1 - i * 0.018), 0.017 - i * 0.0006]), [L - 0.12, w * 0.8, 0.008], [L, 0.003, 0.002]],
    [[0, w * 0.7, 0.022], [0.07, w * 1.25, 0.02], [0.2, w * 0.9, 0.019], [L * 0.42, w * 1.05, 0.016], [L * 0.62, w * 1.6, 0.013], [L * 0.72, w * 1.5, 0.012], [L * 0.8, w * 0.95, 0.011], [L, 0.003, 0.002]],
    [[0, w * 0.6, 0.022], [0.09, w * 1.1, 0.02], [0.24, w * 0.7, 0.018], [L * 0.5, w * 0.95, 0.015], [L * 0.8, w * 1.25, 0.012], [L * 1.06, 0.003, 0.002]],
  ][tier - 1] as V3[];
  r.add(blade(cut), B.main, { c: steel, metal: 0.96, layer: Skin.plate, at: along(0.17), ...o });
  if (tier === 9) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) r.add(P.gem, B.main, { c: gem, glow: 1.3, layer: Skin.bone, at: along(0.42 + i * 0.165, 0, s * (0.125 + (i % 2) * 0.03 - i * 0.004)), rot: [s * 0.22, 0, 0], scale: [0.022, 0.04, 0.17 - i * 0.012], ...o });
  if (tier > 2) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.add(P.gem, B.main, { c: gem, glow: 0.75, at: along(0.32 + i * 0.13, s * 0.0065), scale: [0.012, 0.03, 0.075], ...o });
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
  r.add(new THREE.IcosahedronGeometry(0.5, 1), B.main, { c: orb, glow: 1.15, layer: Skin.bone, at: along(top), scale: [0.105 + big * 0.009, 0.105 + big * 0.009, 0.14 + big * 0.014], ...o });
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
    if (tier > 1) for (let i = 0; i < Math.min(tier > 6 ? 5 : 3, tier - 1); i++) { const z = s * R * (0.3 + i * (tier > 6 ? 0.13 : 0.17)); r.add(tube([p(z, -0.075 + i * 0.012), p(z + s * 0.05, -0.15), p(z + s * 0.14, -0.19 + i * 0.03)], [0.017, 0.012, 0.002], { seg: 5, steps: 6, squash: 1.6 }), B.off, trim); }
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
  put(b.face, { c: tier === 1 ? '#6a4a2e' : t.main, metal: tier === 1 ? 0.05 : t.metal, layer: tier === 1 ? Skin.leather : Skin.plate, ...o });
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
export function quiver(r: RigBuilder, tier: number) {
  const t = pal(tier), o = { slot: tier ? Part.offhand : 0 }, k = 1 + Math.min(6, tier) * 0.055, rot = [0.12, 0, 0.42] as V3;
  const trim = { c: tier ? t.trim : '#b08c58', metal: 0.85, layer: Skin.plate, ...o }, hide = { c: ['#5b3a22', '#6a4527', '#7a7462', '#5a2a1e', '#2a3458', '#5a1226', '#1f4236', '#14506a', '#9a5e18', '#c0c4de'][tier], metal: tier > 2 ? 0.55 : 0, layer: tier > 2 ? Skin.plate : Skin.leather, ...o };
  r.add(tube([[-0.02, 1.2, -0.35], [-0.21, 1.64, -0.34]], [0.05 * k, 0.062 * k, 0.066 * k], { seg: 10, steps: 4 }), B.torso, hide);
  for (const q of tier > 1 ? [0.12, 0.5, 0.9] : [0.12, 0.9]) r.add(P.ring, B.torso, { ...trim, at: [mid(-0.02, -0.21, q), mid(1.2, 1.64, q), mid(-0.35, -0.34, q)], rot: [PI / 2 + 0.05, -0.41, 0], scale: [0.125 * k, 0.125 * k, 0.14] });
  if (tier > 2) for (const s of [-1, 1]) for (let i = 0; i < Math.min(4, tier - 2); i++) r.add(tube([[-0.19 + s * 0.055, 1.58 - i * 0.07, -0.335], [-0.2 + s * 0.12, 1.65 - i * 0.07, -0.365], [-0.23 + s * 0.15, 1.75 - i * 0.075, -0.385]], [0.018, 0.013, 0.002], { seg: 5, steps: 6, squash: 0.5 }), B.torso, trim);
  if (tier > 2) r.add(P.gem, B.torso, { c: GEMS[tier - 1], glow: 1, at: [-0.115, 1.42, -0.416], scale: [0.05, 0.08, 0.03], ...o });
  const feather = ['#e4dcc8', '#e4dcc8', '#f0e8d0', '#ff9a4a', '#8fc8ff', '#ff6a8a', '#7affb8', '#8af0ff', '#ffdc7a', '#d0b4ff'][tier], dark = ['#a8382c', '#7a8a3a', '#8a7f68', '#5a1a10', '#2a3a78', '#4a0a1a', '#0e3a2a', '#0e4a66', '#8a3a10', '#3a2a7a'][tier];
  for (let i = 0; i < 7 + Math.max(0, Math.min(5, tier) - 1); i++) {
    const x = Math.cos(i * 2.4) * 0.011 * i ** 0.6 * 2, z = Math.sin(i * 2.4) * 0.011 * i ** 0.6 * 2;
    r.add(P.cyl, B.torso, { c: '#a88a5c', at: [-0.235 + x, 1.7, -0.343 + z], rot, scale: [0.009, 0.16, 0.009], ...o });
    for (const y of [0, 1.05, 2.1]) r.add(P.box, B.torso, { c: i % 3 ? feather : dark, glow: tier > 3 && i % 3 ? 0.5 : 0, at: [-0.258 + x, 1.752 + (i % 3) * 0.012, -0.347 + z], rot: [0.12, y, 0.42], scale: [0.034, 0.075, 0.0025], ...o });
  }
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
    const w = 1 + Math.min(6, at) * 0.008;
    shell(r, B.torso, [[1.085, 0.158 * w, 0.124], [1.17, 0.156 * w, 0.126, 0.004], [1.3, 0.196 * w, 0.158, 0.008], [1.4, 0.212 * w, 0.166, 0.008], [1.475, 0.19 * w, 0.142, 0.002], [1.528, 0.125, 0.104, 0]], -PI, PI, m, { keel: hard ? 0.07 : 0.02, box: 2.25, seg: 24 });
    if (hard) {
      shell(r, B.torso, [[1.505, 0.132, 0.118], [1.555, 0.1, 0.098], [1.605, 0.094, 0.093], [1.622, 0.104, 0.103]], -PI, PI, m, { seg: 18 });
      for (const s of [-1, 1]) r.add(tube([[s * 0.02, 1.2, 0.137], [s * 0.1, 1.29, 0.143], [s * 0.15, 1.42, 0.118], [s * 0.1, 1.5, 0.098]], [0.007, 0.009, 0.009, 0.006], { seg: 5, steps: 10 }), B.torso, { ...m, c: t.trim });
      if (at >= 3) { r.add(P.gem, B.torso, { c: GEMS[at - 1], glow: 0.9, slot: 3, at: [0, 1.375, 0.183], scale: [0.058, 0.085, 0.03] }); r.add(new THREE.TorusGeometry(0.036, 0.008, 6, 16), B.torso, { ...m, c: t.trim, at: [0, 1.375, 0.178], scale: [1, 1.35, 1] }); }
    } else {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) r.add(P.dome, B.torso, { c: '#a8a096', metal: 0.8, slot: 3, at: [s * (0.075 + i * 0.012), 1.17 + i * 0.075, 0.133 + i * 0.008], rot: [PI / 2, 0, 0], scale: 0.022 });
      r.add(tube([[-0.19, 1.47, 0.03], [-0.06, 1.35, 0.177], [0.12, 1.17, 0.15], [0.165, 1.1, 0.05], [0.1, 1.12, -0.125], [-0.1, 1.4, -0.155], [-0.19, 1.47, 0.03]], [0.021], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
    }
    pauldrons(r, m, 0.98 + Math.min(6, at) * 0.062, hard ? 3 : 2);
    if (at > 5) mantle(r, at, { c: t.trim, metal: 0.92, layer: Skin.plate, slot: 3 }, GEMS[at - 1]);
    else if (at >= 3) for (let i = 0; i < at - 1; i++) r.pair(tube([[0.33 + i * 0.03, 1.585 - i * 0.022, 0.05 - i * 0.05], [0.375 + i * 0.045, 1.665 - i * 0.018 + at * 0.01, 0.04 - i * 0.055], [0.375 + i * 0.075, 1.75 - i * 0.03 + at * 0.018, 0.0 - i * 0.07]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: t.trim, metal: 0.92, slot: 3 });
  } else {
    // A recruit's padded jerkin.
    const vest: Look = { c: '#5d4432', layer: Skin.leather, trim: '#8a7658' };
    shell(r, B.torso, [[1.08, 0.163, 0.13], [1.18, 0.16, 0.132, 0.004], [1.3, 0.2, 0.162, 0.008], [1.41, 0.21, 0.166, 0.006], [1.49, 0.165, 0.128], [1.52, 0.12, 0.1]], 0.16, 2 * PI - 0.16, vest, { seg: 24, box: 2.2, rim: 0.006 });
    for (let i = 0; i < 4; i++) r.add(tube([[-0.034, 1.16 + i * 0.075, 0.148 + i * 0.009], [0.034, 1.185 + i * 0.075, 0.15 + i * 0.009]], [0.005], { seg: 5, steps: 1 }), B.torso, { c: '#b09a78', layer: Skin.leather });
  }
  if (pt) {
    // A skirt of lames, plates over the thighs, and a tabard that softens the metal.
    const w = 1 + Math.min(6, pt) * 0.008, full = pt >= 2, cloth = { c: pal(pt).cloth, slot: Part.pants };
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

const glowOf = (tier: number) => ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98', '#4dffa8', '#5ae0ff', '#ffcf5a', '#c49aff'][Math.max(0, tier - 1)];
const ROBES = ['#4a3f5c', '#6b6450', '#6e2f22', '#2a2f62', '#54142a', '#1d4a3a', '#134e6c', '#7c2616', '#4a3c8c'];
function warlock(r: RigBuilder, a: Appearance, o: { hat?: boolean } = {}) {
  const at = Math.max(1, tierOf(a, 'armor')), pt = Math.max(1, tierOf(a, 'pants')), gt = tierOf(a, 'gloves'), bt = tierOf(a, 'boots'), t = TIERS[at - 1], cloth = ROBES[at - 1], s = { slot: Part.armor };
  const low = ROBES[pt - 1], sp = { slot: Part.pants }, edge = { c: pt === 1 ? '#a88a54' : TIERS[pt - 1].trim, metal: 0.88, layer: Skin.plate, ...sp };
  const robe: ClayOpts = { c: cloth, layer: Skin.cloth, ...s }, trim = { c: at === 1 ? '#a88a54' : t.trim, metal: 0.88, layer: Skin.plate, ...s }, skin: ClayOpts = { c: FLESH, layer: Skin.flesh };
  const boot: ClayOpts = bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots } : { c: '#2a1f18', layer: Skin.leather, slot: bt ? Part.boots : 0 };
  const glove: ClayOpts = gt ? { c: ['#3a2a20', '#4a4436', '#4a2018', '#1f2448', '#3c0e20', '#14302a', '#0e3446', '#6a3412', '#2a2150'][gt - 1], layer: Skin.leather, slot: Part.gloves } : skin;
  human(r, { torso: robe, arm: robe, fore: gt ? glove : skin, hand: glove, leg: { c: '#2c2622' }, shin: boot, foot: boot, bulk: 0.98, waist: 0.96 });
  const inner = new THREE.Color(low).multiplyScalar(0.45).getHex();
  // Under-robe, then a darker over-robe that opens at the front.
  r.add(skirt([[0.05, 0.31, 0.29, 0.0], [0.4, 0.25, 0.225, 0.0], [0.8, 0.19, 0.155], [1.08, 0.158, 0.122]], 9, 0.13), B.skirt, { c: inner, ...sp, skin: robeSkin });
  r.add(skirt([[0.09, 0.4, 0.38, -0.03], [0.42, 0.31, 0.285, -0.02], [0.8, 0.222, 0.19, -0.004], [1.09, 0.168, 0.132]], 11, 0.12, 0.34), B.skirt, { c: low, ...sp, skin: robeSkin });
  const hem = (y: number, w: number, d: number, z: number) => r.add(tube(Array.from({ length: 41 }, (_, i) => { const q = 0.34 + (i / 40) * (2 * PI - 0.68), f = 1 + 0.12 * (Math.cos(q * 11 + Math.sin(q) * 0.7) * 0.7 + Math.cos(q * 4.73 + 1.3) * 0.5); return [Math.sin(q) * w * f, y - Math.max(0, Math.cos(q * 11)) * 0.012, z + Math.cos(q) * d * f] as V3; }), [0.012], { seg: 5, steps: 40 }), B.skirt, { ...edge, skin: robeSkin });
  hem(0.09, 0.402, 0.382, -0.03);
  // From the third tier on, plates hang from the belt over the robe, more of them on each set.
  if (pt >= 3) for (let i = 0; i < Math.min(4, pt - 1); i++) { const q = 0.62 + i * 0.52; r.pair(blade([[0, 0.045, 0.012], [0.1, 0.05, 0.012], [0.24, 0.038, 0.009], [0.33, 0.003, 0.003]]).rotateX(PI / 2).rotateY(q), B.skirt, { ...edge, c: i % 2 ? edge.c : TIERS[pt - 1].main, at: [Math.sin(q) * 0.19, 1.03, Math.cos(q) * 0.16], skin: robeSkin }); }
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
    for (let i = 0; i < (at > 5 ? 0 : Math.min(3, at - 1)); i++) r.pair(tube([[0.29 + i * 0.03, 1.53 - i * 0.035, -0.02], [0.37 + i * 0.03, 1.6 - i * 0.02, -0.04], [0.4 + i * 0.05, 1.7 - i * 0.03 + at * 0.012, -0.1]], [0.024, 0.017, 0.002], { seg: 6 }), B.torso, trim);
  }
  if (at > 5) mantle(r, at, trim, GEMS[at - 1], 0.3, 1.55);
  if (at >= 4) r.pair(tube([[0.09, 1.52, -0.115], [0.16, 1.66, -0.16], [0.17, 1.82, -0.18], [0.1, 1.94 + Math.min(6, at) * 0.01, -0.17]], [0.036, 0.04, 0.03, 0.003], { seg: 6, steps: 10, squash: 0.35 }), B.torso, trim);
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
  if (h > 5) crest(r, h, brow, glow);
  else if (h >= 4) for (const q of [-1, 1]) for (let i = 0; i < h - 2; i++) r.add(tube([[q * (0.045 + i * 0.035), 1.89 - i * 0.022, 0.11 - i * 0.02], [q * (0.062 + i * 0.05), 1.97 - i * 0.02, 0.09 - i * 0.04], [q * (0.06 + i * 0.066), 2.05 - i * 0.035 + (h - 4) * 0.03, 0.04 - i * 0.055]], [0.013, 0.01, 0.002], { seg: 6 }), B.head, brow);
}

const LEAF = ['#4d5a34', '#5f6c46', '#7c472a', '#2f5168', '#6a2240', '#2b5a44', '#19607e', '#8f3218', '#453a86'];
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
  if (hard) pauldrons(r, m, 0.78 + Math.min(6, at) * 0.05, 2, { x: 0.288, y: 1.462 });
  if (at > 5) mantle(r, at, { c: t.trim, metal: 0.92, layer: Skin.plate, slot: Part.armor }, GEMS[at - 1], 0.315, 1.55);
  else if (at >= 4) r.pair(tube([[0.33, 1.545, 0.02], [0.41, 1.6, 0], [0.47, 1.69 + at * 0.01, -0.05]], [0.03, 0.021, 0.002], { seg: 6, squash: 0.5 }), B.armL, { ...m, c: t.trim, metal: 0.92 });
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
  if (h > 5) crest(r, h, brow, GEMS[h - 1]);
  if (h >= 3 && h < 6) r.pair(tube([[0.112, 1.83, 0.0], [0.15, 1.9, -0.05], [0.16, 2.0 + h * 0.012, -0.15]], [0.026, 0.024, 0.002], { seg: 6, squash: 0.35, steps: 8 }), B.head, brow);
  if (h === 4 || h === 5) { r.pair(tube([[0.112, 1.8, -0.02], [0.17, 1.84, -0.08], [0.2, 1.91, -0.18]], [0.022, 0.02, 0.002], { seg: 6, squash: 0.35 }), B.head, brow); r.add(P.gem, B.head, { c: h === 5 ? '#ff6a92' : '#8ae0ff', glow: 1, slot: 2, at: [0, 1.848, 0.112], scale: [0.026, 0.05, 0.022] }); }
}

const RIFT = '#12b89a', COATS = ['#3f4a48', '#37474a', '#5c5d50', '#4a2723', '#1f2f4c', '#321326', '#15291f', '#123447', '#6a2c14', '#2a2158'];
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
  if (pt >= 2) { cuisses(r, mp, 1.0); for (let i = 0; i < Math.min(4, pt - 1); i++) { const q = -0.75 - i * 0.42; r.add(blade([[0, 0.04, 0.011], [0.12, 0.046, 0.011], [0.26, 0.034, 0.009], [0.36, 0.003, 0.003]]).rotateX(PI / 2).rotateY(q), B.skirt, { ...mp, c: i % 2 ? mp.trim : mp.c, trim: undefined, at: [Math.sin(q) * 0.185, 1.03, Math.cos(q) * 0.15], skin: robeSkin } as PartOpts); } }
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
  pauldrons(r, big, 0.98 + Math.min(6, at) * 0.055, hard ? 4 : 2, { one: true });
  if (hard) shell(r, B.armL, [[1.5, 0.07, 0.09, 0.0, 0.2], [1.6, 0.03, 0.115, 0.0, 0.225], [1.68 + at * 0.012, 0.012, 0.1, 0.0, 0.235]], 0, PI, m, { inner: true, seg: 9 });
  if (at > 5) mantle(r, at, trim, GEMS[at - 1], 0.36, 1.6, true);
  else for (let i = 0; i < at - 2; i++) r.add(tube([[0.335 + i * 0.034, 1.6 - i * 0.026, 0.05 - i * 0.05], [0.4 + i * 0.05, 1.68 - i * 0.02 + at * 0.01, 0.035 - i * 0.055], [0.41 + i * 0.08, 1.79 - i * 0.03 + at * 0.02, -0.01 - i * 0.07]], [0.032, 0.021, 0.002], { seg: 6 }), B.armL, trim);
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

const WORN = ['helmet', 'armor', 'weapon', 'gloves', 'pants', 'boots', 'offhand'] as const;
export function heroGeometry(cls: ClassId, a: Appearance) {
  const [arms, held] = [a.wc ?? CLASSES[cls].arms[0], a.oc ?? CLASSES[cls].arms[0]], key = `${cls}|${WORN.map((s) => a[s]?.[0] ?? 0).join()}|${arms}|${held}|${a.g ?? 0}|${a.veil ?? 0}`;
  let g = cache.get(key);
  if (g) cache.delete(key);
  else {
    const r = new RigBuilder();
    if (a.veil) greyFighter(r); else if (cls === 'knight') knight(r, a); else if (cls === 'warlock') warlock(r, a); else if (cls === 'ranger') ranger(r, a); else riftblade(r, a);
    if (a.g) raised(r, cls, a);
    const w = a.weapon?.[0], o = a.offhand?.[0];
    if (w) arm(r, arms, w);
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

    if (id === 'forge' || id === 'rootwright') {
      // Two smiths: one built like his own anvil, and one who learned the trade from tree roots.
      const root = id === 'rootwright', skin: ClayOpts = { c: root ? '#c49a78' : '#b08468', layer: Skin.flesh }, hide: ClayOpts = { c: '#33241a', layer: Skin.leather }, apron: Look = { c: root ? '#3c5030' : '#5a3a24', layer: Skin.leather }, sleeve: ClayOpts = root ? { c: '#8a7a58', layer: Skin.cloth } : skin;
      human(r, { torso: sleeve, arm: sleeve, fore: skin, hand: { c: '#4a3322', layer: Skin.leather }, leg: { c: root ? '#5a5138' : '#4a3b2e' }, shin: hide, foot: hide, bulk: root ? 1.02 : 1.24, waist: root ? 1 : 1.18 });
      shell(r, B.torso, [[1.02, 0.186, 0.158], [1.2, 0.2, 0.172, 0.004], [1.34, 0.19, 0.182, 0.006], [1.45, 0.13, 0.15, 0.012]], -1.25, 1.25, apron, { inner: true, rim: 0.007, seg: 14 });
      shell(r, B.skirt, [[0.48, 0.225, 0.215, 0.02], [0.75, 0.215, 0.2, 0.01], [1.03, 0.186, 0.16]], -1.25, 1.25, { ...apron, skin: robeSkin }, { inner: true, seg: 14 });
      for (const s of [-1, 1]) r.add(tube([[s * 0.1, 1.44, 0.155], [s * 0.125, 1.54, 0.06], [s * 0.1, 1.5, -0.12], [-s * 0.02, 1.3, -0.165]], [0.016], { seg: 6, steps: 14, squash: 0.4 }), B.torso, apron as PartOpts);
      belt(r, 0.192, 0.166, '#a8925c', 1.03);
      shell(r, B.foreL, [[0.93, 0.05, 0.052, 0.008, 0.39], [1.06, 0.064, 0.067, 0.004, 0.38]], -PI, PI, { c: '#4a3322', layer: Skin.leather, trim: '#8a7a62' }, { seg: 12, sub: 1 }, true);
      head(r, root ? { skin: '#c49a78', hair: '#b8642a' } : { skin: '#b08468', hair: '#8a3a1c', beard: 0.15 });
      if (root) { for (const s of [-1, 1]) r.add(tube([[s * 0.07, 1.86, -0.08], [s * 0.13, 1.72, -0.06], [s * 0.12, 1.52, 0.06], [s * 0.1, 1.34, 0.17]], [0.03, 0.034, 0.03, 0.012], { seg: 7, steps: 12 }), B.torso, { c: '#a85a26', layer: Skin.leather }); r.add(tube([[-0.11, 1.8, 0.05], [0, 1.85, 0.115], [0.11, 1.8, 0.05]], [0.012, 0.018, 0.012], { seg: 6, steps: 10 }), B.head, { c: '#6a8a3a', layer: Skin.leather }); }
      r.add(tube([along(-0.16), along(0.5)], [0.02, 0.022], { seg: 8, steps: 3 }), B.main, { c: '#6a4a30', layer: Skin.leather });
      r.add(P.box, B.main, { c: '#a4a8b2', metal: 0.92, layer: Skin.plate, at: along(0.52), scale: [0.12, 0.27, 0.12] }); for (const s of [-1, 1]) r.add(P.box, B.main, { c: '#c4c8d2', metal: 0.92, layer: Skin.plate, at: along(0.52, 0, s * 0.13), scale: [0.135, 0.05, 0.135] });
    } else if (id === 'shop') warlock(r, outfit(2), { hat: true });
    else if (id === 'alder') ranger(r, outfit(3, { helmet: null, weapon: null }));
    else if (id === 'greywarden') knight(r, outfit(6, { helmet: [3, 0], weapon: [5, 0] }));
    else if (id === 'oath') sister(r);
    else if (id === 'herald') herald(r);
    else if (id === 'widow') widow(r);
    else if (id === 'stable') stablehand(r);
    else if (id === 'pit') pitmaster(r);
    else if (id === 'guild') rollkeeper(r);
    else if (id === 'crucible' || id === 'fenwick') keeper(r, id === 'crucible');
    else knight(r, outfit(4, { helmet: [4, 0] }));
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
