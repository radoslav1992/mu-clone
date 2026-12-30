import * as THREE from 'three';
import type { Figure, SegId } from './figures';
import { RAD, bump, lerp, sheet, through, type Surf } from './forge';
import { slices } from './helms';
import { B, type PartOpts, type RigBuilder, type V3, type Weights } from './rig';
import { tube } from './sculpt';
import { Skin } from './surfaces';
import { ragged } from './armoury';

/** Everything soft: hoods, mantles, sleeves, collars, beards. Cut to the wearer like the plates are. */

export interface Cloth { c: string; trim?: string; slot?: number; lining?: string; layer?: Skin }
const smooth = THREE.MathUtils.smoothstep;
export const tint = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

/** A short cape that lies over both shoulders. */
export function mantlet(r: RigBuilder, f: Figure, c: Cloth, low: number, o: { band?: number; open?: number; folds?: number; off?: number; grow?: number; tatter?: number } = {}) {
  const J = f.bones[B.armL], y = J[2], k = o.off ?? 0.012, g = o.grow ?? 0, R = f.radius('arm', 0.1, Math.PI / 2), dF = f.radius('torso', f.t('torso', y - 0.1), 0, 1), dB = f.radius('torso', f.t('torso', y - 0.05), Math.PI, 1), nr = f.radius('neck', 0.8, 0) + 0.012, cz = f.seg.torso.a[2], ny = y + 0.105;
  r.tuck(low + 0.03, y + 0.1, J[1] + 0.09, 0.016);
  const rx = through([0, J[1] + R + 0.034 + g], [0.34, J[1] + R + 0.016 + g * 0.5], [0.56, J[1] + R * 0.72], [0.72, J[1] * 0.82], [0.88, 0.108], [1, nr + 0.006]), fr = through([0, dF + 0.036 + g], [0.5, dF + 0.012], [0.8, 0.098], [1, nr + 0.004]), bk = through([0, dB + 0.032 + g], [0.5, dB + 0.014], [0.8, 0.104], [1, nr + 0.012]), hy = through([0, low], [0.34, y - 0.045], [0.56, y + 0.026], [0.72, y + 0.058], [0.88, y + 0.084], [1, ny]), op = (o.open ?? 0) * RAD, n = o.folds ?? 7;
  const S: Surf = (u, v, off, w) => {
    const a = lerp(op, Math.PI * 2 - op, u), s = Math.sin(a), q = Math.cos(a), fold = 0.0125 * (1 - v) ** 1.3 * Math.cos(a * n + 1.2 * Math.sin(a * 2)), box = 2 / 2.2, e = k + off + fold;
    return w.set(Math.sign(s) * Math.abs(s) ** box * (rx(v) + e * (v > 0.5 ? 0.5 : 1)), hy(v) + (v > 0.4 ? off + k : 0) + ragged(a, 1 - v, o.tatter) * 0.3 - 0.03 * (1 - v) * q ** 2 * (q > 0 ? 1 : 0.6), cz - 0.004 + Math.sign(q) * Math.abs(q) ** box * ((q > 0 ? fr(v) : bk(v)) + e * (v > 0.5 ? 0.5 : 1)));
  };
  const skin: Weights = (x, yy) => { const t = smooth(Math.abs(x), 0.14, J[1] + R) * (1 - smooth(yy, y + 0.02, y + 0.1)) * 0.5; return t > 0.01 ? [[B.torso, 1 - t], [x > 0 ? B.armL : B.armR, t]] : [[B.torso, 1]]; };
  sheet(r, B.torso, S, { c: c.c, trim: c.trim, slot: c.slot, layer: c.layer ?? Skin.cloth }, { wrap: !op, nu: 36, nv: 10, th: 0.005, band: c.trim ? o.band ?? 0.012 : 0, edges: [1, 0, 1], lip: 0.002, lining: c.lining ?? tint(c.c, 0.5), skin });
}

/** A deep hood with its point at the back. */
export function hood(r: RigBuilder, f: Figure, c: Cloth, o: { deep?: number; point?: number; off?: number } = {}) {
  const d = o.deep ?? 0, p = o.point ?? 0.03, k = o.off ?? 0;
  const S = slices(f, [[-0.262, 0.125 + k, 0.085, 0.125], [-0.2, 0.108 + k, 0.09, 0.13], [-0.12, 0.112 + k, 0.112 + d, 0.142 + k], [-0.03, 0.119 + k, 0.122 + d, 0.152 + k], [0.05, 0.113 + k, 0.118 + d, 0.158 + k + p * 0.5], [0.105, 0.08 + k, 0.098 + d, 0.148 + p], [0.135, 0.036, 0.05 + d * 0.5, 0.11 + p * 1.6], [0.143, 0.002, 0.002, 0.07 + p * 1.6]], (v) => 0.4 + open(v), (v) => 359.6 - open(v)), open = through([0, 15], [0.14, 27], [0.29, 42], [0.44, 43], [0.55, 33], [0.625, 14], [0.665, 1], [1, 0]);
  sheet(r, B.head, S, { c: c.c, trim: c.trim, slot: c.slot, layer: c.layer ?? Skin.cloth }, { nu: 34, nv: 18, th: 0.007, band: c.trim ? 0.010 : 0, edges: [0, 0, 1], lip: 0.002, lining: c.lining ?? tint(c.c, 0.45), d: (u, v) => 0.004 * Math.cos(u * 30 + v * 5) * (1 - v) + 0.005 * bump(u - 0.5, 0.03) * v });
}

/** A sleeve that widens below the elbow and falls open. */
export function bell(r: RigBuilder, f: Figure, c: Cloth, o: { from?: number; to?: number; wide?: number; drop?: number } = {}) {
  const t0 = o.from ?? 0.15, t1 = o.to ?? 1.0, W = o.wide ?? 0.075, D = o.drop ?? 0.1, s = f.seg.fore;
  const S: Surf = (u, v, off, w) => { const q = 1 - v, a = u * Math.PI * 2, back = 0.5 - 0.5 * Math.cos(a); f.at('fore', lerp(t0, t1, q), a, 0.014 + W * q ** 1.6 * (0.6 + 0.55 * back) + 0.006 * q * Math.cos(a * 6 + 1) + off, 1, w); w.y -= D * back * q ** 2.2; return w; };
  sheet(r, B.foreL, S, { c: c.c, trim: c.trim, slot: c.slot, layer: c.layer ?? Skin.cloth }, { wrap: true, nu: 24, nv: 9, th: 0.005, band: c.trim ? 0.014 : 0, edges: [1, 0, 0], lip: 0.002, lining: c.lining ?? tint(c.c, 0.5) });
  void s;
}

/** A collar that stands up, open at the throat. */
export function collar(r: RigBuilder, f: Figure, c: Cloth, high = 0.13, o: { open?: number; flare?: number } = {}) {
  const y = f.bones[B.armL][2] + 0.062, z = f.seg.neck.a[2], n = f.radius('neck', 0.75, Math.PI / 2) + 0.022, op = o.open ?? 38, fl = o.flare ?? 0.04;
  const S: Surf = (u, v, off, w) => { const a = lerp(op + 10 * v, 360 - op - 10 * v, u) * RAD, ri = n + 0.030 * (1 - v) ** 2 + fl * v * v + off, tall = high * (0.62 + 0.38 * Math.cos((u - 0.5) * Math.PI)); return w.set(Math.sin(a) * ri * 1.04, y + tall * v, z - 0.004 + Math.cos(a) * (ri + 0.012)); };
  sheet(r, B.torso, S, { c: c.c, trim: c.trim, slot: c.slot, layer: c.layer ?? Skin.cloth }, { nu: 24, nv: 6, th: 0.007, band: c.trim ? 0.010 : 0, edges: [0, 1, 1], lip: 0.002, lining: c.lining ?? tint(c.c, 0.55) });
}

/** A strap across the chest from one shoulder to the other hip. */
export function baldric(r: RigBuilder, f: Figure, c: string, o: { off?: number; wide?: number; left?: boolean; slot?: number; trim?: string } = {}) {
  const y1 = f.bones[B.armL][2] + 0.03, y0 = f.bones[B.legL][2] + 0.06, s = o.left ? -1 : 1, off = o.off ?? 0.012, ty = (y: number) => f.t('torso', y);
  const S: Surf = (u, v, e, w) => { const a = v * Math.PI * 2, y = lerp((y1 + y0) / 2, y1, Math.cos(a - 0.0)) + (u - 0.5) * (o.wide ?? 0.045) * 1.15, b = s * -0.72 * Math.cos(a) + (Math.sin(a) >= 0 ? 0 : 0); const ang = Math.sin(a) >= 0 ? b : Math.PI - b; return f.at('torso', ty(y), ang, off + e + 0.02 * bump(((v + 0.5) % 1) - 0.5, 0.1), 1, w); };
  sheet(r, B.torso, (u, v, e, w) => S(u, (v * 0.96 + 0.02) % 1, e, w), { c, layer: Skin.leather, slot: o.slot, trim: o.trim }, { nu: 3, nv: 26, th: 0.004, band: o.trim ? 0.005 : 0, edges: [0, 0, 1], lip: 0.0015 });
}

/** A beard hung in locks from the jaw, with a moustache over it. */
export function beard(r: RigBuilder, f: Figure, c: string, long = 0.1, o: { full?: number } = {}) {
  const z0 = f.seg.head.a[2], my = f.mouth[1], w = new THREE.Vector3(), full = o.full ?? 78;
  for (const [layer, lift, k] of [[0, 0.003, 1], [1, 0.008, 0.86], [2, 0.014, 0.66]] as const) {
    const p: V3[] = [], n: V3[] = [], m = 18;
    for (let i = 0; i <= m; i++) {
      const u = i / m, d = lerp(-full, full, u), a = d * RAD, e = Math.abs(d) / full, yr = my - 0.014 - layer * 0.010 + 0.062 * e ** 1.7; f.at('head', f.t('head', yr), a, lift, 0.3, w);
      const root: V3 = [w.x, w.y, w.z], l = (long * k * (0.42 + 0.58 * Math.cos(a) ** 2) + 0.018) * (0.9 + 0.2 * Math.abs(Math.sin(i * 3.7 + layer))), out = 0.012 + 0.05 * (1 - e) * Math.min(1, long * 5);
      p.push(root, [root[0] * (1 - 0.3 * Math.min(1, long * 3) * (1 - e * 0.5)), root[1] - l - 0.022, z0 + (root[2] - z0) * 0.86 + out * Math.cos(a) * 0.8]); const q: V3 = [Math.sin(a), 0.1, Math.cos(a)]; n.push(q, [q[0], 0.35, q[2]]);
    }
    r.cards(p, n, B.head, { c }, 3 + layer);
  }
  for (const s of [-1, 1]) { const p: V3[] = [], n: V3[] = []; for (let i = 0; i <= 5; i++) { const u = i / 5, a = s * u * 30 * RAD; f.at('head', f.t('head', my + 0.017 - 0.010 * u * u), a, 0.004, 0.2, w); p.push([w.x, w.y, w.z], [w.x * 1.12 + s * 0.008, w.y - 0.024 - 0.03 * u * Math.min(1, long * 8), w.z + 0.005 - 0.006 * u]); n.push([s * 0.3, 0.2, 1], [s * 0.4, 0.3, 1]); } r.cards(p, n, B.head, { c }, 1); }
}

/** A jagged line of light along the surface of the body, as if it had cracked. Points are [along, around in degrees]. */
export function crackOn(r: RigBuilder, f: Figure, id: SegId, bone: B, pts: [number, number][], w: number, c: string, o: { off?: number | ((t: number, a: number) => number); right?: boolean; slot?: number; glow?: number } = {}) {
  const v = new THREE.Vector3(), g = tube(pts.map(([t, a]): V3 => { f.at(id, t, a * RAD, (typeof o.off === 'function' ? o.off(t, a * RAD) : o.off ?? 0.003) + w * 0.1, id === 'torso' ? 1 : 0.6, v); return [v.x * (o.right ? -1 : 1), v.y, v.z]; }), [w * 0.25, w, w * 0.7, w, w * 0.15], { seg: 5, steps: pts.length * 2, squash: 0.5 });
  r.add(g, bone, { c, glow: o.glow ?? 0.75, layer: Skin.bone, slot: o.slot, fit: true } as PartOpts);
}

/** Hair that falls forward out of a hood, one lock on either side of the face. */
export function locks(r: RigBuilder, f: Figure, c: string, low: number, o: { x?: number } = {}) {
  const [, ey] = f.eye, z = f.seg.head.a[2], x = o.x ?? 0.082, skin: Weights = (_x, y) => { const k = smooth(y, f.chin[1] - 0.05, f.chin[1] + 0.05); return [[B.head, k], [B.torso, 1 - k]]; };
  for (const s of [-1, 1]) for (const [dz, dx] of [[0, 0], [0.012, -0.012]]) {
    // Drawn from the side: rows run across the lock, each strand from the temple to the breast in four lengths.
    const line = new THREE.CatmullRomCurve3([[x - 0.012 + dx, ey + 0.045, z + 0.062], [x + dx, ey - 0.03, z + 0.066 + dz], [x - 0.008 + dx, f.chin[1] - 0.02, z + 0.05 + dz], [x - 0.002 + dx, low, z + 0.066 + dz]].map((p) => new THREE.Vector3(...(p as V3)))), n = 8, p: V3[] = [], q: V3[] = [];
    for (let i = 0; i <= n; i++) { const a = line.getPoint(i / n), w = 0.024 * Math.sin(Math.min(1, 0.25 + i / n) * Math.PI * 0.86 + 0.2) + 0.004; p.push([s * (a.x + w * 0.55), a.y, a.z - w], [s * (a.x - w * 0.55), a.y, a.z + w]); q.push([s, 0.1, 0.4], [s * 0.3, 0.1, 1]); }
    r.cards(p, q, B.head, { c }, 1, skin, false, true);
  }
}
