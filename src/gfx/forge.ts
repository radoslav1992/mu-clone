import * as THREE from 'three';
import type { Figure, SegId } from './figures';
import { B, type Hide, type PartOpts, type RigBuilder, type V3, type Weights } from './rig';
import { detail } from './sculpt';
import { Skin } from './surfaces';

/**
 * Cuts plates to the measure of a body. A plate is a stretch of some surface, given as a function of how far across
 * and how far up, with a turned border, a thickness, and whatever ridges and flutes are beaten into it.
 */

/** A point across (0..1) and up (0..1) a surface, lifted off it by `off`. */
export type Surf = (u: number, v: number, off: number, out: THREE.Vector3) => THREE.Vector3;
type Num = number | ((k: number) => number);
const val = (n: Num, k: number) => (typeof n === 'number' ? n : n(k));
export const RAD = Math.PI / 180;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));
/** Straight lines through a list of [at, value], eased at the corners. */
export const through = (...p: [number, number][]) => (x: number) => { let i = 0; while (i < p.length - 2 && x > p[i + 1][0]) i++; const [a, b] = p[i], [c, d] = p[i + 1], t = Math.max(0, Math.min(1, (x - a) / (c - a))); return b + (d - b) * t * t * (3 - 2 * t); };

export type Metal = Pick<PartOpts, 'c' | 'metal' | 'slot' | 'layer' | 'glow'> & { trim?: string };
export interface Cut {
  nu?: number; nv?: number;
  /** Runs all the way round. */
  wrap?: boolean;
  /** Width of the border, 0 for a plain edge, and how far it stands proud. */
  band?: number; lip?: number;
  /** Which borders are turned: bottom, top, and the two sides. */
  edges?: [number, number, number];
  th?: number;
  /** Beaten relief, in metres. */
  d?: (u: number, v: number) => number;
  /** Shows a leather inside, or this colour of cloth, for plates that stand away from the body. */
  lining?: boolean | string;
  skin?: Weights;
  /** Only on the left, without its mirror image. */
  one?: boolean;
}

const A = new THREE.Vector3(), D1 = new THREE.Vector3(), D2 = new THREE.Vector3(), Q = new THREE.Vector3(), UP = new THREE.Vector3();

function geo(pos: number[], nor: number[] | null, idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** Cuts one plate and hangs it on a bone. Limbs get their mirror image too. */
export function sheet(r: RigBuilder, bone: B, S: Surf, m: Metal, o: Cut = {}) {
  const k = detail.low ? 0.52 : 1, nu = Math.max(3, Math.round((o.nu ?? (o.wrap ? 22 : 14)) * k)), nv = Math.max(1, Math.round((o.nv ?? 6) * k)), th = o.th ?? 0.006, d = o.d ?? (() => 0);
  const P = (u: number, v: number, off: number, out: THREE.Vector3) => S(o.wrap ? u - Math.floor(u) : u, v, off + d(o.wrap ? u - Math.floor(u) : u, v), out);
  const N = (u: number, v: number, out: THREE.Vector3) => {
    const e = 0.012, ua = o.wrap ? u - e : Math.max(0, u - e), ub = o.wrap ? u + e : Math.min(1, u + e), va = Math.max(0, v - e), vb = Math.min(1, v + e);
    P(ub, v, 0, D1).sub(P(ua, v, 0, Q)); P(u, vb, 0, D2).sub(P(u, va, 0, Q));
    out.crossVectors(D1, D2); if (out.lengthSq() < 1e-16) out.copy(P(u, v, 0.01, Q)).sub(P(u, v, 0, D1)); out.normalize();
    // Whichever way the surface was drawn, it faces away from the body.
    P(u, v, 0.01, Q).sub(P(u, v, 0, UP)); return Q.dot(out) < 0 ? out.negate() : out;
  };
  // Is the drawing order already anticlockwise from outside?
  P(0.52, 0.5, 0, A); const e1 = P(0.54, 0.5, 0, new THREE.Vector3()).sub(A), e2 = P(0.52, 0.52, 0, new THREE.Vector3()).sub(A), out = P(0.52, 0.5, 0.01, new THREE.Vector3()).sub(A), ccw = e1.cross(e2).dot(out) > 0;
  const { trim, ...body } = m, opt: PartOpts = { ...body, fit: true, skin: o.skin }, put = (g: THREE.BufferGeometry, q: PartOpts) => (o.one || bone === B.torso || bone === B.head || bone === B.hips || bone === B.skirt || bone === B.cape ? r.add(g, bone, q) : r.pair(g, bone, q));
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], cols = nu + 1;
  const quad = (a: number, b: number, c: number, e: number, list = idx) => { if (ccw) list.push(a, b, e, a, e, c); else list.push(a, e, b, a, c, e); };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    P(i / nu, j / nv, 0, A); pos.push(A.x, A.y, A.z); N(i / nu, j / nv, A); nor.push(A.x, A.y, A.z);
    if (i && j) { const q = j * cols + i; quad(q - cols - 1, q - cols, q - 1, q); }
  }
  put(geo(pos, nor, idx), opt);
  if (o.lining) {
    const p2: number[] = [], n2: number[] = [], i2: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P(i / nu, j / nv, -th, A); p2.push(A.x, A.y, A.z); const q = (j * cols + i) * 3; n2.push(-nor[q], -nor[q + 1], -nor[q + 2]); }
    for (let i = 0; i < idx.length; i += 3) i2.push(idx[i], idx[i + 2], idx[i + 1]);
    put(geo(p2, n2, i2), { ...opt, c: typeof o.lining === 'string' ? o.lining : '#2a1f18', metal: 0, layer: typeof o.lining === 'string' ? Skin.cloth : Skin.leather, glow: 0 });
  }
  // The border: a step up, a rounded face, and over the edge to the inside.
  const band = trim ? o.band ?? 0.011 : 0, lip = o.lip ?? 0.0032, [eb, et, es] = o.edges ?? [1, 1, 1];
  const run = (path: [number, number][], loop: boolean, w: number) => {
    const p3: number[] = [], i3: number[] = [], prof: [number, number][] = w > 0.0125 && !detail.low ? [[w, -0.0008], [w * 0.92, lip * 0.8], [w * 0.7, lip * 0.8], [w * 0.6, lip * 0.2], [w * 0.45, lip * 1.3], [w * 0.14, lip * 1.5], [0, lip * 0.5], [0, -th]] : w && detail.low ? [[w, -0.0008], [w * 0.45, lip * 1.2], [0, -th]] : w ? [[w, -0.0008], [w * 0.9, lip], [w * 0.3, lip * 1.15], [0.0002, lip * 0.5], [0, -th]] : detail.low ? [[0.003, 0.0004], [0, -th]] : [[0.0035, 0.0004], [0.0006, -0.0008], [0, -th]], c = prof.length;
    path.forEach(([u, v], s) => {
      // Walks inwards from the edge until the border is as wide as asked for.
      const walk = (du: number, dv: number) => { const at: number[] = [], w0 = prof[0][0]; let k = 0, len = 0; P(u, v, 0, Q); D1.copy(Q); at.push(0); while (k < 0.45 && len < w0) { k += 0.015; P(u + du * k, v + dv * k, 0, D2); len += D2.distanceTo(D1); D1.copy(D2); at.push(len); } return (w2: number) => { if (!w2) return 0; let i = 1; while (i < at.length - 1 && at[i] < w2) i++; return Math.min(0.45, (i - 1 + Math.min(1, (w2 - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]))) * 0.015); }; };
      const su = o.wrap ? 0 : u < 1e-6 ? 1 : u > 1 - 1e-6 ? -1 : 0, sv = v < 1e-6 ? 1 : v > 1 - 1e-6 ? -1 : 0, wu = su ? walk(su, 0) : null, wv = sv ? walk(0, sv) : null;
      // Near a corner the border keeps clear of the one that comes to meet it.
      for (const [inw, h] of prof) { const near = (x: number, f: ((k: number) => number) | null) => (f ? f(inw) : x); const iu = wu ? near(0, wu) : 0, iv = wv ? near(0, wv) : 0, lim = (x: number, k: number) => Math.max(k, Math.min(1 - k, x)), ku = !o.wrap && !su ? corner(0, inw) : 0, kv = !sv ? corner(1, inw) : 0; P(su > 0 ? iu : su < 0 ? 1 - iu : o.wrap ? u : lim(u, ku), sv > 0 ? iv : sv < 0 ? 1 - iv : lim(v, kv), h, A); p3.push(A.x, A.y, A.z); }
      if (s) for (let q = 0; q < c - 1; q++) { const a = (s - 1) * c + q; quad(a, a + c, a + 1, a + c + 1, i3); }
    });
    // Walking round the edge anticlockwise keeps the inside on the left.
    for (let i = 0; i < i3.length; i += 3) [i3[i + 1], i3[i + 2]] = [i3[i + 2], i3[i + 1]];
    const g = geo(p3, null, i3);
    if (loop) { const n = g.attributes.normal, last = (path.length - 1) * c; for (let q = 0; q < c; q++) { A.set(n.getX(q) + n.getX(last + q), n.getY(q) + n.getY(last + q), n.getZ(q) + n.getZ(last + q)).normalize(); n.setXYZ(q, A.x, A.y, A.z); n.setXYZ(last + q, A.x, A.y, A.z); } }
    put(g, w ? { ...opt, c: trim!, metal: Math.max(0.8, m.metal ?? 0), layer: Skin.plate } : opt);
  };
  /** How much of the way across (0) or up (1) a border takes, measured at the middle. */
  const corner = (axis: number, w: number) => { if (!loopAll) return 0; const l = axis ? P(0.5, 0, 0, D1).distanceTo(P(0.5, 0.5, 0, D2)) : P(0, 0.5, 0, D1).distanceTo(P(0.5, 0.5, 0, D2)); return Math.min(0.4, (w / Math.max(0.001, l)) * 0.5); };
  const loopAll = !o.wrap && band > 0 && eb && et && es;
  const across = Array.from({ length: nu + 1 }, (_, i) => i / nu), up = Array.from({ length: nv + 1 }, (_, i) => i / nv);
  if (o.wrap) { run(across.map((u) => [u, 0]), true, eb ? band : 0); run(across.map((u) => [1 - u, 1]), true, et ? band : 0); }
  else if (band && eb && et && es) run([...across.map((u) => [u, 0] as [number, number]), ...up.slice(1).map((v) => [1, v] as [number, number]), ...across.slice(1).map((u) => [1 - u, 1] as [number, number]), ...up.slice(1).map((v) => [0, 1 - v] as [number, number])], true, band);
  else { run(across.map((u) => [u, 0]), false, eb ? band : 0); run(up.map((v) => [1, v]), false, es ? band : 0); run(across.map((u) => [1 - u, 1]), false, et ? band : 0); run(up.map((v) => [0, 1 - v]), false, es ? band : 0); }
}

/** A stretch of a limb or the trunk. `t` runs from the lower edge to the upper one and may depend on how far across; `a` is the angle, 0 facing forward. */
export const over = (f: Figure, id: SegId, t0: Num, t1: Num, a0: Num, a1: Num, off: Num = 0.01, taut = 0.6): Surf => (u, v, o, out) => f.at(id, lerp(val(t0, u), val(t1, u), v), lerp(val(a0, v), val(a1, v), u), val(off, v) + o, taut, out);

/**
 * Lames that turn about a joint: each spans some of the arc over it and all of them meet at the pivots on either side.
 * `out` points from the joint to the middle of the cup, `up` along the limb, `side` to a pivot.
 */
export const cop = (c: V3, out: V3, up: V3, side: V3, rad: V3, p0: number, p1: number, a0: number, a1: number, down?: V3): Surf => (u, v, o, w) => {
  const p = lerp(p0, p1, v), a = lerp(a0, a1, u), q = Math.max(0, p), slide = down ? Math.max(0, -p) * rad[1] : 0, cp = down ? Math.cos(q) : Math.cos(p), sp = down ? Math.sin(q) : Math.sin(p), ca = Math.cos(a), sa = Math.sin(a), x = ca * cp * (rad[0] + o), y = ca * sp * (rad[1] + o), z = sa * (rad[2] + o);
  return w.set(c[0] + out[0] * x + up[0] * y + side[0] * z + (down?.[0] ?? 0) * slide, c[1] + out[1] * x + up[1] * y + side[1] * z + (down?.[1] ?? 0) * slide, c[2] + out[2] * x + up[2] * y + side[2] * z + (down?.[2] ?? 0) * slide);
};
/** Part of an egg: `a` the bearing, 0 forward, and `p` the height above its middle as an angle. */
export const egg = (c: V3, rx: number, ry: number, front: number, back: number, p0: Num, p1: Num, a0: Num, a1: Num): Surf => (u, v, o, w) => {
  const p = lerp(val(p0, u), val(p1, u), v), a = lerp(val(a0, v), val(a1, v), u), cp = Math.cos(p), ca = Math.cos(a), z = ca > 0 ? front : back;
  return w.set(c[0] + Math.sin(a) * cp * (rx + o), c[1] + Math.sin(p) * (ry + o), c[2] + ca * cp * (z + o));
};

/** Round heads of rivets along a line on a surface. */
const STUD = new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);
export function rivets(r: RigBuilder, bone: B, S: Surf, at: [number, number][], c: PartOpts, size = 0.006, off = 0) {
  const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), mid = bone === B.torso || bone === B.head || bone === B.hips;
  if (detail.low && size < 0.008) return;
  for (const [u, v] of at) {
    S(u, v, off, p); S(u, v, off + 0.01, n).sub(p).normalize(); q.setFromUnitVectors(UP.set(0, 1, 0), n); e.setFromQuaternion(q);
    const o: PartOpts = { ...c, fit: true, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], scale: [size, size * 0.62, size] };
    if (mid) r.add(STUD, bone, o); else r.pair(STUD, bone, o);
  }
}

/** Sews a hide to the trunk: `cut` says what each stretch of the body wears. */
export const sewn = (o: { chest: Hide; arm: Hide; fore?: Hide; leg: Hide; shin?: Hide; /** Where the hose begin, somewhere under the belt. */ waist?: number }) => (_x: number, y: number, _z: number, b: B): Hide => (b === B.torso && y < (o.waist ?? 0) ? o.leg : b === B.hips && y > (o.waist ?? 9) ? o.chest : b === B.armL || b === B.armR ? o.arm : b === B.foreL || b === B.foreR ? o.fore ?? o.arm : b === B.legL || b === B.legR || b === B.hips ? o.leg : b === B.shinL || b === B.shinR ? o.shin ?? o.leg : o.chest);
