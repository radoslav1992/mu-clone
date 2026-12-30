import * as THREE from 'three';
import type { Figure } from './figures';
import { RAD, bump, cop, egg, lerp, over, rivets, sheet, through, type Metal, type Surf } from './forge';
import { B, P, type RigBuilder, type V3, type Weights, shoeAt } from './rig';
import { Skin } from './surfaces';

/** Every piece of a harness, cut to whoever wears it. */

/** How a smith works: what gets beaten into the plates and how much is set on top. */
export interface Hand {
  /** Width of the borders. */
  band: number;
  /** A crease down the middle of the chest, shins and thighs. */
  ridge: number;
  /** Fans of flutes. */
  flutes: number;
  /** Size of the shoulders and how many lames hang below them. */
  bulk: number; lames: number;
  /** Height of the guards that stand up beside the neck. */
  guard: number;
  /** A second plate over the belly. */
  plackart?: boolean;
}

const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const side: V3 = [0, 0, 1];
export const dark = (m: Metal, k = 0.55): Metal => ({ ...m, c: `#${new THREE.Color(m.c).multiplyScalar(k).getHexString()}`, trim: undefined });
const mix2 = (a: B, b: B, lo: number, hi: number): Weights => (_x, y) => { const k = THREE.MathUtils.smoothstep(y, lo, hi); return [[a, k], [b, 1 - k]]; };

/** Flutes that fan out from the middle. */
const fan = (n: number, h: number) => (u: number, v: number) => (n ? h * Math.max(0, Math.cos((u - 0.5) * n * Math.PI * 2)) ** 3 * Math.sin(Math.min(1, Math.max(0, v)) * Math.PI) ** 0.6 : 0);

/** How far a breastplate stands off the body at a point of the trunk. */
export function proud(f: Figure, h: Hand, t: number, a: number) {
  const sh = f.bones[B.armL][2], w = f.t('torso', lerp(1, sh, 0.28)), v = Math.max(0, Math.min(1, (t - w) / (f.t('torso', sh + 0.02) - w))), u = a / (2 * RAD * through([0, 94], [0.42, 96], [0.66, 64], [1, 44])(v));
  return through([0, 0.017], [0.4, 0.022], [1, 0.013])(v) + 0.026 * bump(v - 0.52, 0.3) * bump(u, 0.33) + 0.007 * bump(v, 0.05) + h.ridge * bump(u, 0.035);
}
export function cuirass(r: RigBuilder, f: Figure, m: Metal, h: Hand) {
  const tt = (y: number) => f.t('torso', y), sh = f.bones[B.armL][2], waist = tt(lerp(1, sh, 0.28)), t1 = tt(sh + 0.02), deg = (d: number) => d * RAD;
  const wide = through([0, 94], [0.42, 96], [0.66, 64], [1, 44]), off = through([0, 0.017], [0.4, 0.022], [1, 0.013]);
  r.tuck(lerp(1, sh, 0.28) + 0.015, sh + 0.07, f.bones[B.armL][1] + 0.015, 0.014);
  // Breast and back, laced at the sides under the arms.
  const front = over(f, 'torso', waist, (u) => t1 + 0.055 * bump(u - 0.5, 0.2), (v) => -deg(wide(v)), (v) => deg(wide(v)), off, 1), back = over(f, 'torso', waist, (u) => t1 - 0.03 + 0.03 * bump(u - 0.5, 0.2), (v) => deg(180 - wide(v) * 0.96), (v) => deg(180 + wide(v) * 0.96), 0.015, 0.8);
  sheet(r, B.torso, front, m, { nu: 26, nv: 14, band: h.band, d: (u, v) => h.ridge * bump(u - 0.5, 0.035) * Math.sin(Math.min(1, v * 1.15) * Math.PI) ** 0.7 + 0.026 * bump(v - 0.52, 0.3) * bump(u - 0.5, 0.33) + 0.007 * bump(v, 0.05) + fan(h.flutes, 0.004)(u, v) - 0.004 * bump(v, 0.12), edges: [0, 1, 1] });
  sheet(r, B.torso, back, m, { nu: 20, nv: 10, band: h.band, edges: [0, 1, 1], d: (u, v) => -0.006 * bump(u - 0.5, 0.05) * Math.sin(v * Math.PI) });
  const pin = { c: m.trim ?? m.c, metal: 0.9, slot: m.slot, layer: Skin.plate };
  if (h.plackart) {
    const plack = over(f, 'torso', waist, (u) => lerp(waist, t1, 0.36 + 0.24 * bump(u - 0.5, 0.13)), -deg(82), deg(82), 0.0215, 1);
    sheet(r, B.torso, plack, m, { nu: 26, nv: 6, band: h.band, edges: [0, 1, 1], d: (u, v) => h.ridge * 0.9 * bump(u - 0.5, 0.045) + 0.024 * bump(v - 1, 0.7) * bump(u - 0.5, 0.33) + 0.007 * bump(v, 0.1) });
    rivets(r, B.torso, plack, [[0.13, 0.75], [0.87, 0.75], [0.3, 0.82], [0.7, 0.82]], pin, 0.007, 0.003);
  }
  rivets(r, B.torso, front, [[0.035, 0.16], [0.965, 0.16], [0.035, 0.3], [0.965, 0.3], [0.1, 0.94], [0.9, 0.94]], pin, 0.0075, 0.002);
  // Straps over the shoulders, buckled in front.
  for (const s of [-1, 1]) sheet(r, B.torso, (u, v, o, w) => { const a = lerp(38, 146, v) * RAD * s, t = t1 + 0.04 - 0.07 * Math.sin(v * Math.PI) + (u - 0.5) * 0.045; return f.at('torso', t, a, 0.017 + o, 0.6, w); }, { c: '#3a281b', layer: Skin.leather, slot: m.slot }, { nu: 3, nv: 8, th: 0.003 });
}

/** A collar of two or three rings between helm and breast. */
export function gorget(r: RigBuilder, f: Figure, m: Metal, h: Hand, high = true) {
  const t = f.t('torso', f.bones[B.armL][2] + 0.025);
  sheet(r, B.torso, over(f, 'torso', (u) => t + 0.05 * bump(((u + 0.5) % 1) - 0.5, 0.12) + 0.03 * bump(u - 0.5, 0.12), 0.03, 0, Math.PI * 2, through([0, 0.016], [0.6, 0.012], [1, 0.010]), 1), m, { wrap: true, nv: 4, nu: 26, band: h.band, edges: [1, 0, 0] });
  const N = (a: number, b: number, off: number, flare = 0) => sheet(r, B.torso, over(f, 'neck', b, a, 0, Math.PI * 2, through([0, off], [0.7, off * 0.8], [1, off + flare]), 1), m, { wrap: true, nv: 2, nu: 20, band: h.band * 0.7, edges: [0, 1, 0] });
  N(0.66, 0.96, 0.013); if (high) N(0.42, 0.74, 0.009, 0.004);
}

/** Lames below the waist, and the mail that hangs under them. */
export function fauld(r: RigBuilder, f: Figure, m: Metal, h: Hand, n = 3) {
  const t0 = f.t('torso', lerp(1, f.bones[B.armL][2], 0.31)), step = 0.052;
  for (let i = n - 1; i >= 0; i--) sheet(r, B.hips, over(f, 'torso', t0 + step * (i + 1.35), t0 + step * i, 0, Math.PI * 2, through([0, 0.034 + i * 0.008], [1, 0.017 + i * 0.008]), 1), m, { wrap: true, nv: 2, nu: 26, band: h.band * 0.8, edges: [1, 0, 0], d: (u) => h.ridge * 0.8 * (bump(((u + 0.5) % 1) - 0.5, 0.03)), lining: i === n - 1 });
}

/** Plates that hang from the fauld over the thighs. */
export function tassets(r: RigBuilder, f: Figure, m: Metal, h: Hand, long = 0.44, n = 3) {
  const top = -0.05, S = (a: number, b: number, i: number): Surf => over(f, 'thigh', (u) => b + (i === n - 1 ? 0.05 * bump(u - 0.42, 0.26) - 0.03 : 0), a, -52 * RAD, 104 * RAD, 0.047 - i * 0.004, 1), y = f.bones[B.legL][2], skin = mix2(B.hips, B.legL, y - 0.32, y + 0.02);
  for (let i = n - 1; i >= 0; i--) { const a = lerp(top, long, i / n), b = lerp(top, long, (i + 1.18) / n), s = S(a, b, i); sheet(r, B.legL, s, m, { nu: 14, nv: 3, band: h.band * 0.9, edges: [1, i ? 0 : 1, 1], skin, lining: true, d: (u) => h.ridge * 0.7 * bump(u - 0.42, 0.05) }); rivets(r, B.legL, s, [[0.08, 0.85], [0.92, 0.85]], { c: m.trim ?? m.c, metal: 0.9, slot: m.slot, layer: Skin.plate, skin }, 0.006, 0.002); }
}

/** Shoulders: a cup over the joint and lames that slide down the arm. */
export function spaulders(r: RigBuilder, f: Figure, m: Metal, h: Hand, o: { one?: boolean } = {}) {
  const J = f.bones[B.armL], arm = f.seg.arm, k = h.bulk, c: V3 = [J[1] - 0.012, J[2] - 0.022, J[3] - 0.004], out: V3 = unit([1, 0.12, 0]), up: V3 = unit([-0.12, 1, 0]), down = arm.d, R = f.radius('arm', 0.12, Math.PI / 2) + 0.055, rad: V3 = [R * k, (R - 0.004) * k, (f.radius('arm', 0.12, 0) + 0.034) * k];
  const lame = (p0: number, p1: number, a: number, sh: number, main = false) => {
    const S = cop(c, out, up, side, [rad[0] - sh, rad[1] - sh, rad[2] - sh], p0 * RAD, p1 * RAD, -a * RAD, a * RAD, down);
    sheet(r, B.armL, S, m, { nu: main ? 20 : 16, nv: main ? 9 : 2, band: h.band, edges: [1, main ? 1 : 0, 1], lining: true, one: o.one, skin: main ? undefined : undefined, d: (u, v) => (main ? h.ridge * 1.1 * bump(u - 0.5, 0.05) * Math.sin(v * Math.PI) + 0.012 * bump(v, 0.14) + fan(h.flutes ? h.flutes + 1 : 0, 0.0035)(u, v) : 0.005 * (1 - v)) });
    rivets(r, B.armL, S, [[0.07, 0.5], [0.93, 0.5]], { c: m.trim ?? m.c, metal: 0.9, slot: m.slot, layer: Skin.plate }, main ? 0.008 : 0.006, 0.003);
  };
  for (let i = h.lames - 1; i >= 0; i--) lame(-12 - i * 17, 14 - i * 17, 66 - i * 4, 0.006 + i * 0.0045);
  lame(4, 128, 82, 0, true);
  if (h.guard > 0) {
    // A standing guard that keeps a blade from the neck.
    const G: Surf = (u, v, ofs, w) => { const a = lerp(-62, 62, u) * RAD, p = 100 * RAD, x = Math.cos(a) * Math.cos(p) * rad[0], y = Math.cos(a) * Math.sin(p) * rad[1], z = Math.sin(a) * rad[2]; const lift = h.guard * v * (0.35 + 0.65 * Math.cos(a)); return w.set(c[0] + x - lift * 0.12 - ofs * 0.95, c[1] + y + lift + ofs * 0.2, c[2] + z * (1 + v * 0.06)); };
    sheet(r, B.armL, G, m, { nu: 14, nv: 3, band: h.band, edges: [0, 1, 1], lining: true, one: o.one });
  }
}

/** Upper arm, elbow and forearm. */
export function armHarness(r: RigBuilder, f: Figure, m: Metal, h: Hand) {
  sheet(r, B.armL, over(f, 'arm', 0.86, 0.36, 0, Math.PI * 2, through([0, 0.014], [1, 0.012]), 1), dark(m, 0.8), { wrap: true, nu: 16, nv: 3 });
  const J = f.bones[B.foreL], c: V3 = [J[1], J[2], J[3]], s = f.radius('fore', 0, Math.PI) + 0.016, rad: V3 = [s + 0.012, s + 0.012, f.radius('fore', 0, Math.PI / 2) + 0.015], half: Weights = (_x, y) => { const k = THREE.MathUtils.smoothstep(y, J[2] - 0.05, J[2] + 0.05); return [[B.armL, k], [B.foreL, 1 - k]]; };
  const E = (p0: number, p1: number, a0: number, a1: number, sh: number, main = false) => sheet(r, B.foreL, cop(c, [0, 0, -1], [0, 1, 0], [1, 0, 0], [rad[0] - sh, rad[1] - sh, rad[2] - sh], p0 * RAD, p1 * RAD, a0 * RAD, a1 * RAD), m, { nu: 12, nv: main ? 6 : 2, band: h.band * 0.8, skin: half, d: (u, v) => (main ? 0.012 * bump(v - 0.5, 0.28) * bump(u - 0.45, 0.4) + h.ridge * 0.7 * bump(v - 0.5, 0.06) : 0) });
  E(-78, -38, -62, 76, 0.005); E(38, 78, -62, 76, 0.005); E(-46, 46, -70, 80, 0, true);
  // The wing that covers the inside of the bend.
  const W: Surf = (u, v, o, w) => { const a = u * Math.PI * 2, q = v; return w.set(c[0] + rad[2] - 0.004 + o + 0.020 * (1 - (1 - q) ** 2.2), c[1] + Math.cos(a) * 0.043 * (1 - q), c[2] - 0.010 + Math.sin(a) * 0.056 * (1 - q) * (1 + 0.25 * Math.max(0, Math.sin(a)))); };
  sheet(r, B.foreL, W, m, { wrap: true, nu: 18, nv: 4, band: h.band * 0.7, edges: [1, 0, 0], skin: half, d: (u, v) => 0.003 * Math.cos(u * Math.PI * 2 * 6) * (1 - v) * (h.flutes ? 1 : 0) });
}

export function gauntlets(r: RigBuilder, f: Figure, m: Metal, h: Hand, long = true) {
  if (long) sheet(r, B.foreL, over(f, 'fore', 0.9, 0.12, 0, Math.PI * 2, through([0, 0.012], [1, 0.016]), 1), m, { wrap: true, nu: 18, nv: 6, band: h.band * 0.8, edges: [0, 1, 0], d: (u) => h.ridge * 0.6 * bump(u - 0.25, 0.04) });
  sheet(r, B.foreL, over(f, 'fore', 1.0, 0.58, 0, Math.PI * 2, through([0, 0.013], [0.35, 0.016], [1, 0.036]), 1), m, { wrap: true, nu: 20, nv: 5, band: h.band, edges: [0, 1, 0], lining: true, d: (u) => h.ridge * 0.7 * bump(u - 0.25, 0.04) });
  // Back of the hand and the knuckles.
  const g = f.bones[B.off], w = f.wrist, c: V3 = [(g[1] + w[0]) / 2 + 0.004, lerp(g[2], w[1], 0.5), lerp(g[3], w[2], 0.42)], up = unit([w[0] - g[1], w[1] - g[2], w[2] - g[3] + 0.03]), z: V3 = unit([0, 0.38, 1]);
  sheet(r, B.foreL, cop(c, [1, 0, 0], up, z, [0.037, 0.052, 0.047], -62 * RAD, 66 * RAD, -66 * RAD, 66 * RAD), m, { nu: 10, nv: 6, band: h.band * 0.7, d: (u, v) => 0.003 * Math.max(0, Math.cos((u - 0.5) * Math.PI * 8)) * bump(v - 0.12, 0.2) });
  for (let i = 0; i < 4; i++) { const zz = g[3] - 0.034 + i * 0.0225, y0 = g[2] + 0.018 - Math.abs(i - 1.4) * 0.004; for (const [y, x, s, t] of [[y0, 0.036, 0.0125, 0], [y0 - 0.026, 0.031, 0.0115, 0.35]] as const) r.pair(KNUCKLE, B.foreL, { c: m.c, metal: m.metal, slot: m.slot, layer: Skin.plate, fit: true, at: [g[1] + x, y, zz], rot: [0, 0, -0.2 - t], scale: [0.008, s * 1.15, s] }); }
}
const KNUCKLE = new THREE.SphereGeometry(1, 10, 7);

/** Thigh, knee, shin and foot. */
export function legHarness(r: RigBuilder, f: Figure, m: Metal, h: Hand) {
  sheet(r, B.legL, over(f, 'thigh', 0.86, 0.1, -118 * RAD, 150 * RAD, 0.017, 1), dark(m, 0.82), { nu: 18, nv: 7, d: (u) => h.ridge * 0.6 * bump(u - 0.44, 0.05) });
  knee(r, f, m, h);
}
export function knee(r: RigBuilder, f: Figure, m: Metal, h: Hand) {
  const J = f.bones[B.shinL], c: V3 = [J[1], J[2] + 0.005, J[3] + 0.002], s = f.radius('shin', 0, 0) + 0.022, rad: V3 = [s + 0.008, s + 0.022, f.radius('shin', 0, Math.PI / 2) + 0.022], half: Weights = (_x, y) => { const k = THREE.MathUtils.smoothstep(y, J[2] - 0.07, J[2] + 0.07); return [[B.legL, k], [B.shinL, 1 - k]]; };
  const E = (p0: number, p1: number, a0: number, a1: number, sh: number, main = false) => sheet(r, B.shinL, cop(c, [0, 0, 1], [0, 1, 0], [1, 0, 0], [rad[0] - sh, rad[1] - sh, rad[2] - sh], p0 * RAD, p1 * RAD, a0 * RAD, a1 * RAD), m, { nu: 14, nv: main ? 7 : 2, band: h.band * 0.8, skin: half, d: (u, v) => (main ? 0.010 * bump(v - 0.5, 0.3) * bump(u - 0.48, 0.4) + h.ridge * 1.1 * bump(u - 0.47, 0.06) * bump(v - 0.5, 0.5) : h.ridge * 0.6 * bump(u - 0.47, 0.06)) });
  E(-80, -40, -74, 78, 0.005); E(40, 80, -74, 78, 0.005); E(-48, 48, -76, 82, 0, true);
  const W: Surf = (u, v, o, w) => { const a = u * Math.PI * 2, q = v; return w.set(c[0] + rad[2] - 0.004 + o + 0.024 * (1 - (1 - q) ** 2.2), c[1] + Math.cos(a) * 0.055 * (1 - q), c[2] - 0.006 + Math.sin(a) * 0.062 * (1 - q)); };
  sheet(r, B.shinL, W, m, { wrap: true, nu: 18, nv: 4, band: h.band * 0.7, edges: [1, 0, 0], skin: half, d: (u, v) => 0.003 * Math.cos(u * Math.PI * 2 * 6) * (1 - v) * (h.flutes ? 1 : 0) });
}
export function greave(r: RigBuilder, f: Figure, m: Metal, h: Hand) {
  sheet(r, B.shinL, over(f, 'shin', 0.95, 0.12, 0, Math.PI * 2, through([0, 0.022], [0.14, 0.014], [0.7, 0.019], [1, 0.016]), 0.9), m, { wrap: true, nu: 20, nv: 9, band: h.band, d: (u) => h.ridge * 1.2 * bump(((u + 0.5) % 1) - 0.5, 0.05) + fan(0, 0)(u, 0) });
}
export function sabaton(r: RigBuilder, f: Figure, m: Metal, h: Hand, point = 0) {
  // Lames that ride over one another down to a toe cap, cut to the shoe beneath.
  const n = 4, on = (t0: number, t1: number, a: number, off: number): Surf => (u, v, o, out) => out.set(...shoeAt(f, lerp(t0, t1, v), lerp(-a, a, u) * RAD, off + o));
  sheet(r, B.shinL, on(1.055, 0.74, 97, 0.0045), m, { nu: 14, nv: 6, d: (u) => h.ridge * 0.5 * bump(u - 0.5, 0.06) });
  for (let i = n - 1; i >= 0; i--) { const a = lerp(0.40, 0.76, i / n), b = lerp(0.40, 0.76, (i + 1.35) / n); sheet(r, B.shinL, on(b, a, 100, 0.0115 - i * 0.0012), m, { nu: 12, nv: 2, band: i === n - 1 ? h.band * 0.7 : 0, edges: [1, 0, 0], d: (u, v) => 0.003 * (1 - v) + h.ridge * 0.6 * bump(u - 0.5, 0.06) }); }
  // Ankle and heel.
  sheet(r, B.shinL, over(f, 'shin', 1.08, 0.9, 0, Math.PI * 2, through([0, 0.026], [1, 0.013]), 1), m, { wrap: true, nu: 18, nv: 2, band: h.band * 0.7, edges: [1, 0, 0] });
  sheet(r, B.shinL, over(f, 'foot', 0.42, -0.03, -112 * RAD, 112 * RAD, 0.009, 1), m, { nu: 14, nv: 3 });
  if (point) sheet(r, B.shinL, on(1.05 + point, 0.92, 86, 0.004), m, { nu: 10, nv: 3 });
}

/** How much of the hem is missing. */
export const ragged = (a: number, q: number, k = 0) => (k ? k * 0.16 * q ** 5 * (1 + 0.9 * Math.sin(a * 5.3 + 1) + 0.7 * Math.sin(a * 11.7) + 0.5 * Math.sin(a * 23.1 + 2)) : 0);

/** Mail, cloth or leather that hangs from the waist to `low`, moved by the legs inside it. */
export function skirtOf(r: RigBuilder, f: Figure, c: { c: string; metal?: number; layer: Skin; slot?: number; trim?: string }, low: number, o: { flare?: number; folds?: number; depth?: number; open?: number; off?: number; band?: number; from?: number; lining?: string; tatter?: number } = {}) {
  const hip = f.bones[B.legL][2], y0 = o.from ?? hip + 0.1, w0 = f.radius('torso', f.t('torso', y0), Math.PI / 2) + (o.off ?? 0.016), d0 = f.radius('torso', f.t('torso', y0), 0) + (o.off ?? 0.016), hb = f.radius('torso', 0.98, Math.PI) + 0.03, hw = f.radius('torso', 0.98, Math.PI / 2) + 0.012, cz = f.seg.torso.a[2] - 0.006, op = (o.open ?? 0) * RAD, folds = o.folds ?? 9, depth = o.depth ?? 0.012, L = y0 - low, fl = o.flare ?? 0.12;
  const skin: Weights = (x, y) => { const k = (1 - THREE.MathUtils.smoothstep(y, low, hip)) * 0.72, l = THREE.MathUtils.smoothstep(x, -0.16, 0.16); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };
  const S: Surf = (u, v, off, w) => {
    const a = lerp(op, Math.PI * 2 - op, u), q = 1 - v, y = y0 - L * q, e = THREE.MathUtils.smoothstep(q * L, 0, 0.11), s = Math.sin(a), k = Math.cos(a), fold = depth * q ** 0.8 * (Math.cos(a * folds + Math.sin(q * 3 + a * 2) * 0.6) * 0.75 + 0.45 * Math.cos(a * folds * 0.41 + 1.7)), rx = lerp(w0, hw, e) + fl * q * L + fold + off, rz = lerp(d0, k > 0 ? d0 + 0.012 : hb, e) + fl * q * L * 0.85 + fold + off;
    return w.set(s * rx, y + 0.01 * q * Math.cos(a * folds) + ragged(a, q, o.tatter) * L, cz + k * rz);
  };
  sheet(r, B.skirt, S, { ...c }, { wrap: !o.open, nu: o.open ? 34 : 38, nv: 8, th: 0.004, lining: o.lining ?? true, skin, band: o.band ?? 0, edges: [1, 0, 1], lip: 0.0015 });
}

/** A strip of cloth down the front or the back. */
export function tabard(r: RigBuilder, f: Figure, c: { c: string; trim?: string; slot?: number }, w0: number, w1: number, low: number, back = false, tatter = 0, /** Further out at the waist, to hang over a skirt. */ out = 0) {
  const hip = f.bones[B.legL][2], y0 = hip + 0.07, cz = f.seg.torso.a[2], z0 = f.radius('torso', f.t('torso', y0), back ? Math.PI : 0) + 0.032 + out, s = back ? -1 : 1, skin: Weights = (x, y) => { const k = (1 - THREE.MathUtils.smoothstep(y, low, hip)) * 0.55, l = THREE.MathUtils.smoothstep(x, -0.12, 0.12); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };
  sheet(r, B.skirt, (u, v, o, w) => { const q = 1 - v, x = (u - 0.5) * lerp(w0, w1, q ** 0.7), f2 = 0.011 * q * Math.sin(u * Math.PI * 5 + q * 1.4) + 0.006 * q * Math.cos(u * 21); return w.set(x * s, y0 - (y0 - low) * (q - ragged(u * 5, q, tatter)) - 0.05 * bump(u - 0.5, 0.3) * q ** 6, cz + s * (z0 + o + f2 + (0.05 + out * 2.2) * q - (Math.abs(x) * 0.5) ** 1.2 * (1 - q * 0.5))); }, { c: c.c, trim: c.trim, slot: c.slot, layer: Skin.cloth }, { nu: 14, nv: 9, th: 0.004, lining: true, skin, band: c.trim ? 0.013 : 0, lip: 0.0015, edges: [1, 0, 1] });
}

/** A belt with a buckle, loops and a pouch or two. */
export function girdle(r: RigBuilder, f: Figure, o: { c?: string; trim: string; y?: number; off?: number; pouches?: number; wide?: number; slot?: number; /** Without a buckle, for a sash. */ plain?: boolean }) {
  const y = o.y ?? f.bones[B.legL][2] + 0.085, w = (o.wide ?? 0.05) / 2, t = f.t('torso', y), d = w / f.seg.torso.L, off = o.off ?? 0.014, S = over(f, 'torso', t + d, t - d, 0, Math.PI * 2, off, 1), z = f.seg.torso.a[2] + f.radius('torso', t, 0, 1) + off, metal = { c: o.trim, metal: 0.9, layer: Skin.plate, fit: true, slot: o.slot };
  sheet(r, B.hips, S, { c: o.c ?? '#3a281b', layer: Skin.leather, slot: o.slot, trim: undefined }, { wrap: true, nu: 26, nv: 2, th: 0.005, d: (_u, v) => 0.0015 * bump(v - 0.5, 0.35) });
  if (o.plain) return;
  for (const [x, yy, sx, sy] of [[-0.028, 0, 0.0075, w * 2.5], [0.028, 0, 0.0075, w * 2.5], [0, w * 1.12, 0.062, 0.0075], [0, -w * 1.12, 0.062, 0.0075], [0.004, 0, 0.05, 0.005]] as const) r.add(BAR, B.hips, { ...metal, at: [x, y + yy, z + 0.005], scale: [sx, sy, 0.009] });
  rivets(r, B.hips, S, [0.08, 0.12, 0.16, 0.88, 0.92].map((u) => [u, 0.5]), { ...metal, fit: undefined }, 0.0055, 0.001);
  for (let i = 0; i < (o.pouches ?? 1); i++) {
    const a = [1.18, -1.3, 2.4][i], p = f.at('torso', t + d * 1.5, a, off + 0.02, 1), n: V3 = [Math.sin(a), 0, Math.cos(a)];
    r.add(POUCH, B.hips, { c: '#4c3423', layer: Skin.leather, fit: true, at: [p.x, p.y - 0.028, p.z], rot: [0, a, 0], scale: [0.078, 0.092, 0.046] });
    r.add(POUCH, B.hips, { c: '#3a2618', layer: Skin.leather, fit: true, at: [p.x + n[0] * 0.003, p.y - 0.004, p.z + n[2] * 0.003], rot: [0.06, a, 0], scale: [0.086, 0.052, 0.054] });
    r.add(P.ball, B.hips, { ...metal, at: [p.x + n[0] * 0.031, p.y - 0.022, p.z + n[2] * 0.031], scale: 0.014 });
  }
}
const BAR = new THREE.BoxGeometry(1, 1, 1), POUCH = (() => { const g = new THREE.SphereGeometry(0.62, 12, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, Math.max(-0.5, Math.min(0.5, p.getX(i) * 1.1)), Math.max(-0.5, Math.min(0.5, p.getY(i) * 1.1)), Math.max(-0.5, Math.min(0.5, p.getZ(i) * 1.1))); g.computeVertexNormals(); return g; })();

/** What every helm is drawn around. */
export function skull(f: Figure): { c: V3; rx: number; ry: number; front: number; back: number } {
  const y = f.eye[1] + 0.022, z = f.seg.head.a[2] - 0.004; return { c: [0, y, z], rx: 0.0815, ry: f.top - y + 0.006, front: 0.090, back: 0.104 };
}
export { egg };
