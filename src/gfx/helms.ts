import * as THREE from 'three';
import type { Figure } from './figures';
import { RAD, bump, lerp, rivets, sheet, through, type Metal, type Surf } from './forge';
import { B, P, Part, type RigBuilder, type V3 } from './rig';
import { dark, type Hand } from './armoury';
import { GEMS, crest } from './parts';
import { tube } from './sculpt';
import { Skin } from './surfaces';

/** Helms. All of them are drawn in slices around the middle of the wearer's skull. */

/** One slice: height from the brow, half width, and how far it reaches forward and back. */
type Slice = [y: number, x: number, front: number, back: number];
const DEG = (a: number) => a * RAD;

export function slices(f: Figure, S: Slice[], a0: number | ((v: number) => number), a1: number | ((v: number) => number), box = 2): Surf {
  const cy = f.eye[1] + 0.022, cz = f.seg.head.a[2] - 0.004, line = [0, 1, 2, 3].map((k) => new THREE.CatmullRomCurve3(S.map((s) => new THREE.Vector3(s[k], 0, 0)), false, 'catmullrom', 0.5)), w = 2 / box;
  const A = typeof a0 === 'number' ? () => a0 : a0, Z = typeof a1 === 'number' ? () => a1 : a1;
  return (u, v, o, out) => {
    const [y, x, fr, bk] = line.map((l) => l.getPoint(Math.max(0, Math.min(1, v))).x), a = lerp(DEG(A(v)), DEG(Z(v)), u), s = Math.sin(a), c = Math.cos(a), z = c > 0 ? fr : bk;
    // Near the crown the surface turns to face up.
    const tip = Math.max(0, Math.min(1, (0.05 - x) / 0.05));
    return out.set(Math.sign(s) * Math.abs(s) ** w * (x + o * (1 - tip)), cy + y + o * tip, cz + Math.sign(c) * Math.abs(c) ** w * (z + o * (1 - tip)));
  };
}
const BOWL: Slice[] = [[0, 0.092, 0.102, 0.113], [0.035, 0.0915, 0.1, 0.114], [0.068, 0.079, 0.084, 0.1], [0.094, 0.052, 0.054, 0.068], [0.109, 0.022, 0.022, 0.03], [0.113, 0.001, 0.001, 0.001]];
const grow = (S: Slice[], k: number, up = 0): Slice[] => S.map(([y, x, a, b]) => [y * (1 + up), x + k, a + k, b + k]);

export function helm(r: RigBuilder, f: Figure, tier: number, m: Metal, h: Hand) {
  const H = B.head, trim = { c: m.trim ?? m.c, metal: 0.92, layer: Skin.plate, slot: Part.helmet }, gem = GEMS[tier - 1], put = (S: Surf, o: Parameters<typeof sheet>[4] = {}, k: Metal = m) => sheet(r, H, S, k, o);
  const comb = (hgt: number, w = 0.05) => (u: number, v: number) => hgt * (bump(u, w) + bump(u - 1, w) + bump(u - 0.5, w)) * Math.min(1, v * 3);
  const bowl = (hgt: number, k = 0, up = 0) => put(slices(f, grow(BOWL, k, up), 0, 360), { wrap: true, nu: 30, nv: 9, band: h.band, edges: [1, 0, 0], d: comb(hgt) });
  const hollow = () => r.add(P.ball, H, { c: '#070508', layer: Skin.cloth, fit: true, at: [0, f.eye[1] - 0.012, f.seg.head.a[2] - 0.004], scale: [0.158, 0.21, 0.176] });
  if (tier === 1) {
    // A cap of boiled leather, seamed and studded, with flaps over the ears.
    put(slices(f, BOWL, 0, 360), { wrap: true, nu: 26, nv: 8, band: 0.016, edges: [1, 0, 0], lip: 0.002 }, { ...m, trim: '#4a3423' });
    for (const s of [0, 90, 180, 270]) put(slices(f, grow(BOWL, 0.0025), s - 8, s + 8), { nu: 3, nv: 8, th: 0.002, d: (u) => 0.0015 * bump(u - 0.5, 0.3) }, { c: '#8f8a80', metal: 0.85, layer: Skin.plate, slot: Part.helmet });
    for (const s of [1, -1]) put(slices(f, [[-0.1, 0.072, 0.07, 0.08], [-0.05, 0.086, 0.092, 0.1], [0.004, 0.0935, 0.102, 0.113]], (v) => s * 90 - lerp(12, 34, v), (v) => s * 90 + lerp(8, 30, v)), { nu: 7, nv: 5, band: 0.007, lining: true }, { ...m, trim: '#4a3423' });
    return;
  }
  if (tier === 2) {
    // Four plates in a riveted frame, a bar over the nose, and mail to the shoulders.
    bowl(0, 0, 0.06);
    const rib = (a: number) => { const S = slices(f, grow(BOWL, 0.003, 0.06), a - 9, a + 9); put(S, { nu: 3, nv: 9, th: 0.003 }, trim); rivets(r, H, S, [0.2, 0.34, 0.48, 0.62].map((v) => [0.5, v]), { ...trim, c: '#77736a' }, 0.0045); };
    for (const a of [0, 90, 180, 270]) rib(a);
    const band = slices(f, [[-0.006, 0.0965, 0.106, 0.117], [0.024, 0.0965, 0.106, 0.118]], 0, 360); put(band, { wrap: true, nu: 30, nv: 1, th: 0.004 }, trim); rivets(r, H, band, Array.from({ length: 18 }, (_, i) => [(i + 0.5) / 18, 0.5]), { ...trim, c: '#77736a' }, 0.005);
    put(slices(f, [[-0.075, 0.08, 0.128, 0.1], [-0.05, 0.085, 0.13, 0.1], [-0.02, 0.09, 0.113, 0.1], [0.012, 0.096, 0.107, 0.1]], (v) => -lerp(8.5, 5.5, v), (v) => lerp(8.5, 5.5, v)), { nu: 5, nv: 6, band: 0.004, d: (u) => 0.005 * bump(u - 0.5, 0.2) });
    put(slices(f, [[-0.23, 0.155, 0.13, 0.155], [-0.18, 0.112, 0.108, 0.125], [-0.11, 0.09, 0.104, 0.112], [0, 0.0925, 0.1, 0.112]], (v) => lerp(18, 52, Math.min(1, v * 1.7)), (v) => 360 - lerp(18, 52, Math.min(1, v * 1.7))), { nu: 26, nv: 8, th: 0.003, d: (u, v) => 0.006 * Math.cos(u * 44) * (1 - v) }, { c: '#7a7a82', metal: 0.78, layer: Skin.mail, slot: Part.helmet });
    return;
  }
  if (tier === 3) {
    // Drawn from one sheet, down over the cheeks, open only for eyes and breath.
    const open = through([0, 13], [0.3, 7], [0.63, 7], [0.72, 45], [0.86, 50], [0.95, 38], [1, 16]);
    bowl(0.012);
    put(slices(f, [[-0.15, 0.088, 0.112, 0.094], [-0.12, 0.09, 0.119, 0.092], [-0.05, 0.0925, 0.118, 0.103], [0.006, 0.0935, 0.105, 0.1145]], (v) => open(v), (v) => 360 - open(v)), { nu: 34, nv: 14, band: h.band, edges: [1, 0, 1] });
    const crestAt: V3[] = [[0, 0.088, 0.098], [0, 0.145, 0.05], [0, 0.155, -0.02], [0, 0.12, -0.1], [0, 0.03, -0.142], [0, -0.05, -0.145]], at = (p: V3): V3 => [p[0], f.eye[1] + 0.022 + p[1], f.seg.head.a[2] + p[2]];
    plume(r, crestAt.map(at), 0.075, '#7e2016');
    return;
  }
  const mask = tier === 6 || tier >= 8;
  bowl(tier === 5 ? 0.016 : 0.011, 0.001, tier === 4 ? 0.05 : 0);
  // Back and cheeks down to the collar.
  const wide = mask ? 62 : 58;
  put(slices(f, [[-0.165, 0.098, 0.1, 0.122], [-0.135, 0.084, 0.104, 0.102], [-0.07, 0.09, 0.108, 0.106], [0.006, 0.0945, 0.105, 0.1155]], wide, 360 - wide), { nu: 24, nv: 9, band: h.band, edges: [1, 0, 1], d: (u) => 0.004 * bump(u - 0.5, 0.05) });
  if (mask) {
    // A mask cast from the wearer's own face, under a heavy brow.
    put(slices(f, [[-0.012, 0.099, 0.110, 0.1], [0.012, 0.1, 0.120, 0.1], [0.04, 0.098, 0.111, 0.1]], -70, 70), { nu: 20, nv: 4, band: h.band * 0.8, d: (u, v) => 0.006 * bump(u - 0.5, 0.07) + 0.004 * Math.cos((u - 0.5) * Math.PI * 14) * (v > 0.3 ? 1 : 0) * 0.6 });
    put(slices(f, [[-0.17, 0.082, 0.098, 0.1], [-0.135, 0.087, 0.121, 0.1], [-0.112, 0.089, 0.112, 0.1]], -66, 66), { nu: 18, nv: 4, band: h.band * 0.8, d: (u) => 0.006 * bump(u - 0.5, 0.06) });
  } else {
    hollow();
    // The visor comes to a prow. Sight above, breaths below.
    const prow = (u: number, v: number) => (tier === 5 ? 0.030 : 0.036) * bump(u - 0.5, 0.17) * bump(v - 0.52, 0.42), V = slices(f, [[-0.15, 0.08, 0.098, 0.1], [-0.11, 0.09, 0.110, 0.1], [-0.05, 0.0965, 0.116, 0.1], [-0.026, 0.098, 0.113, 0.1]], -68, 68);
    put(V, { nu: 26, nv: 9, band: h.band, d: (u, v) => prow(u, v) + 0.0035 * bump(u - 0.5, 0.02) });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) rivets(r, H, V, [[0.5 + s * (0.1 + i * 0.05), 0.42 + j * 0.16 + i * 0.03]], { c: '#050406', layer: Skin.cloth, slot: 0 }, 0.0062, prow(0.5 + s * (0.1 + i * 0.05), 0.42 + j * 0.16 + i * 0.03) + 0.0002);
    put(slices(f, [[-0.004, 0.0985, 0.116, 0.1], [0.012, 0.101, 0.124, 0.1], [0.044, 0.097, 0.108, 0.1]], -72, 72), { nu: 24, nv: 4, band: h.band * 0.8, d: (u, v) => 0.009 * bump(u - 0.5, 0.1) - (tier === 5 ? 0.011 * bump(u - 0.5, 0.055) * (1 - v) : 0) });
    const eye = tier === 4 ? '#7ab4ff' : tier === 5 ? '#ff5a3a' : gem;
    r.pair(P.ball, H, { c: eye, glow: 1.4, fit: true, slot: Part.helmet, at: [f.eye[0], f.eye[1] + 0.004, f.eye[2] + 0.021], scale: [0.024, 0.0075, 0.01] });
  }
  if (tier === 4) {
    // Swept vanes at the temples.
    for (let i = 0; i < 3; i++) r.pair(tube([[0.094, f.eye[1] + 0.03 - i * 0.026, 0.07], [0.118 + i * 0.004, f.eye[1] + 0.062 - i * 0.02, 0.0], [0.128, f.eye[1] + 0.128 - i * 0.026, -0.085 - i * 0.012]], [0.017, 0.015, 0.002], { seg: 6, steps: 9, squash: 0.35 }), H, { ...trim, fit: true });
    r.add(tube([[0, f.eye[1] + 0.05, 0.178], [0, f.top + 0.035, 0.11], [0, f.top + 0.075, 0.0], [0, f.top + 0.05, -0.09]], [0.004, 0.024, 0.026, 0.002], { seg: 6, steps: 14, squash: 0.28 }), H, { ...trim, fit: true });
  } else if (tier === 5) {
    horn(r, f, [[0.074, 0.058, 0.09], [0.128, 0.09, 0.085], [0.186, 0.16, 0.055], [0.196, 0.262, 0.035], [0.158, 0.342, 0.055]], 0.025, '#1c1416', trim.c);
    horn(r, f, [[0.088, 0.022, 0.045], [0.13, 0.022, -0.01], [0.158, 0.065, -0.07], [0.156, 0.115, -0.115]], 0.015, '#1c1416', trim.c);
    r.add(tube([[0, f.eye[1] + 0.046, 0.186], [0, f.top + 0.03, 0.125], [0, f.top + 0.05, 0.02], [0, f.top + 0.012, -0.09]], [0.007, 0.018, 0.016, 0.002], { seg: 6, steps: 14, squash: 0.45 }), H, { ...trim, fit: true });
    r.add(P.gem, H, { c: gem, glow: 1.1, slot: Part.helmet, fit: true, at: [0, f.eye[1] + 0.05, f.eye[2] + 0.055], scale: [0.026, 0.042, 0.02] });
  } else crest(r, tier, trim, gem);
}

/** Bone rings along a horn, narrowing to a point. Heights are measured from the eyes, depths from the middle of the skull. */
export function horn(r: RigBuilder, f: Figure, path: V3[], w: number, c: string | number, cap: string | number, slot: Part = Part.helmet) {
  const P3 = path.map(([x, y, z]) => new THREE.Vector3(x, f.eye[1] + y, f.seg.head.a[2] - 0.069 + z)), line = new THREE.CatmullRomCurve3(P3), n = 26, pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = line.getPoint(t); pts.push([p.x, p.y, p.z]); rad.push(Math.max(0.0012, w * (1 - t) ** 0.72 * (1 + (i % 2 && t < 0.72 ? 0.10 : 0)))); }
  r.pair(tube(pts, rad, { seg: 9, steps: n }), B.head, { c, layer: Skin.bone, metal: 0.1, slot, fit: true });
  const a = line.getPoint(0), b = line.getPoint(0.09), tip = [0.74, 0.86, 1].map((t) => line.getPoint(t)).map((p): V3 => [p.x, p.y, p.z]);
  r.pair(tube([[a.x, a.y, a.z], [b.x, b.y, b.z]], [w * 1.32, w * 1.16], { seg: 10, steps: 2 }), B.head, { c: cap, metal: 0.92, layer: Skin.plate, slot, fit: true });
  r.pair(tube(tip, [w * 0.44, w * 0.32, 0.001], { seg: 8, steps: 6 }), B.head, { c: cap, metal: 0.92, layer: Skin.plate, slot, fit: true });
}

/** A stiff brush of horsehair along a line over the helm. */
export function plume(r: RigBuilder, line: V3[], high: number, c: string, slot: Part = Part.helmet) {
  const L = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p))), n = 20, cards: { p: V3[]; n: V3[] }[] = [], t = new THREE.Vector3();
  for (const side of [-0.011, 0, 0.011]) {
    const p: V3[] = [], q: V3[] = [];
    for (let i = 0; i <= n; i++) { const a = L.getPoint(i / n); L.getTangent(i / n, t); const up = new THREE.Vector3(0, -t.z, t.y).multiplyScalar(t.z < 0 || t.y < 0 ? 1 : 1); if (up.y < 0 && i < n / 2) up.negate(); if (i >= n / 2 && up.z > 0) up.negate(); const k = high * (0.86 + 0.14 * Math.sin(i * 2.1)) * Math.min(1, 0.55 + i / 6); p.push([side, a.y, a.z], [side * 2.4, a.y + up.y * k, a.z + up.z * k]); q.push([Math.sign(side) * 0.8, up.y, up.z], [Math.sign(side) * 0.8, up.y, up.z]); }
    cards.push({ p, n: q });
  }
  for (const k of cards) r.cards(k.p, k.n, B.head, { c, slot }, 5);
  r.add(tube(line, [0.009, 0.013, 0.013, 0.008], { seg: 6, steps: 18 }), B.head, { c: '#2b1c14', layer: Skin.leather, slot, fit: true });
}
export { dark };
