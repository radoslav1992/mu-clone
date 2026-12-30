import * as THREE from 'three';
import type { Skin } from './surfaces';

/**
 * The modelling tools. Bodies are clay: soft shapes blended through a distance field and turned
 * into one continuous skin whose bone weights follow from which shape is nearest. Armour, blades,
 * horns and capes are lofted on top with crisp edges and rolled rims.
 */

/** Phones get coarser clay and fewer facets. Set once, before any model is built. */
export const detail = { low: false };

export type V3 = [number, number, number];
type Pt = V3 | THREE.Vector3;
const vec = (p: Pt) => (Array.isArray(p) ? new THREE.Vector3(...p) : p);

// ---------------------------------------------------------------- clay

export interface ClayOpts {
  c?: string;
  layer?: Skin;
  metal?: number;
  glow?: number;
  slot?: number;
  /** Radius of the blend with whatever is already there. */
  k?: number;
  /** cut carves the shape away, paint only recolours the surface inside it. */
  mode?: 'cut' | 'paint';
}
interface Blob { bone: number; col: THREE.Color; o: ClayOpts; k: number; lo: V3; hi: V3; d: (x: number, y: number, z: number) => number }

export class Clay {
  private blobs: Blob[] = [];
  /** cell is the size of a surface facet in metres. */
  cell: number;
  constructor(cell: number, private base: ClayOpts) { this.cell = detail.low ? cell * 1.5 : cell; }

  private push(bone: number, o: ClayOpts, lo: V3, hi: V3, d: Blob['d']) {
    const all = { ...this.base, ...o };
    this.blobs.push({ bone, col: new THREE.Color(all.c), o: all, k: all.k ?? 0.03, lo, hi, d });
    return this;
  }
  /** A limb segment: a capsule whose ends differ in thickness. */
  limb(bone: number, a: V3, b: V3, ra: number, rb: number, o: ClayOpts = {}) {
    const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az;
    const l2 = bx * bx + by * by + bz * bz, rr = ra - rb, a2 = Math.max(1e-9, l2 - rr * rr), il2 = 1 / l2, m = Math.max(ra, rb);
    return this.push(bone, o, [Math.min(ax, b[0]) - m, Math.min(ay, b[1]) - m, Math.min(az, b[2]) - m], [Math.max(ax, b[0]) + m, Math.max(ay, b[1]) + m, Math.max(az, b[2]) + m], (x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az, t = px * bx + py * by + pz * bz, u = t - l2;
      const qx = px * l2 - bx * t, qy = py * l2 - by * t, qz = pz * l2 - bz * t, x2 = qx * qx + qy * qy + qz * qz;
      const y2 = t * t * l2, z2 = u * u * l2, k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(u) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
      if (Math.sign(t) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
      return (Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - ra;
    });
  }
  /** An ellipsoid, optionally turned. */
  ball(bone: number, at: V3, r: V3 | number, o: ClayOpts & { rot?: V3 } = {}) {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r, m = Math.max(rx, ry, rz);
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))).transpose().elements;
    return this.push(bone, o, [at[0] - m, at[1] - m, at[2] - m], [at[0] + m, at[1] + m, at[2] + m], (x, y, z) => {
      const a = x - at[0], b = y - at[1], c = z - at[2];
      const px = (e[0] * a + e[4] * b + e[8] * c) / rx, py = (e[1] * a + e[5] * b + e[9] * c) / ry, pz = (e[2] * a + e[6] * b + e[10] * c) / rz;
      const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / rx, py / ry, pz / rz);
      return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    });
  }
  /** The same shape on both sides of the body. */
  pair(l: number, r: number, add: (bone: number, s: 1 | -1) => void) { add(l, 1); add(r, -1); return this; }

  /** Lays points given as x and y onto the front of the sculpture, for scars and burning cracks. */
  drapeOver(points: [number, number][], lift = 0): V3[] {
    const solid = this.blobs.filter((b) => !b.o.mode), at = (x: number, y: number, z: number) => solid.reduce((m, b) => { const d = b.d(x, y, z), e = Math.max(b.k - Math.abs(m - d), 0) / b.k; return Math.min(m, d) - e * e * b.k * 0.25; }, 9);
    return points.map(([x, y]) => { let z = 0.5; for (let i = 0; i < 40; i++) { const d = at(x, y, z); if (d < 0.002) break; z -= d * 0.8; } return [x, y, z + lift]; });
  }

  /** Turns the clay into a skinned surface. */
  mesh() {
    const h = this.cell, solid = this.blobs.filter((b) => !b.o.mode);
    const lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
    for (const b of solid) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], b.lo[i]); hi[i] = Math.max(hi[i], b.hi[i]); }
    const pad = h * 2.5, n = lo.map((v, i) => Math.ceil((hi[i] - v + pad * 2) / h) + 1) as V3, [nx, ny, nz] = n;
    const o = lo.map((v) => v - pad) as V3, f = new Float32Array(nx * ny * nz).fill(1);
    for (const b of this.blobs) {
      if (b.o.mode === 'paint') continue;
      const m = b.k + h * 3, from = b.lo.map((v, i) => Math.max(0, Math.floor((v - m - o[i]) / h))), to = b.hi.map((v, i) => Math.min(n[i] - 1, Math.ceil((v + m - o[i]) / h)));
      for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0], q = i + nx * (j + ny * k); i <= to[0]; i++, q++) {
        const d = b.d(o[0] + i * h, o[1] + j * h, o[2] + k * h), v = f[q];
        if (b.o.mode === 'cut') { const e = Math.max(b.k - Math.abs(v + d), 0) / b.k; f[q] = Math.max(v, -d) + e * e * b.k * 0.25; }
        else { const e = Math.max(b.k - Math.abs(v - d), 0) / b.k; f[q] = Math.min(v, d) - e * e * b.k * 0.25; }
      }
    }
    // Surface nets: one vertex per cell that the surface passes through.
    const id = new Int32Array(f.length).fill(-1), pos: number[] = [], nor: number[] = [], idx: number[] = [];
    const step = [1, nx, nx * ny], g = new THREE.Vector3();
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = i + nx * (j + ny * k), c = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => f[q + (b & 1) + (b & 2 ? nx : 0) + (b & 4 ? nx * ny : 0)]);
      let inside = 0;
      for (const v of c) if (v < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let a = 0; a < 8; a++) for (const e of [1, 2, 4]) {
        const b = a | e;
        if (b === a || (c[a] < 0) === (c[b] < 0)) continue;
        const t = c[a] / (c[a] - c[b]);
        sx += (a & 1) + (e === 1 ? t : 0); sy += ((a >> 1) & 1) + (e === 2 ? t : 0); sz += ((a >> 2) & 1) + (e === 4 ? t : 0);
        cnt++;
      }
      const x = sx / cnt, y = sy / cnt, z = sz / cnt;
      id[q] = pos.length / 3;
      pos.push(o[0] + (i + x) * h, o[1] + (j + y) * h, o[2] + (k + z) * h);
      const m = (a: number, b: number, u: number, v: number, s: number, t: number) => (a * (1 - s) + b * s) * (1 - t) + (u * (1 - s) + v * s) * t;
      g.set(m(c[1] - c[0], c[3] - c[2], c[5] - c[4], c[7] - c[6], y, z), m(c[2] - c[0], c[3] - c[1], c[6] - c[4], c[7] - c[5], x, z), m(c[4] - c[0], c[5] - c[1], c[6] - c[2], c[7] - c[3], x, y)).normalize();
      nor.push(g.x, g.y, g.z);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = i + nx * (j + ny * k);
      for (let a = 0; a < 3; a++) {
        const s = f[q] < 0;
        if (s === f[q + step[a]] < 0) continue;
        const u = step[(a + 1) % 3], v = step[(a + 2) % 3], A = id[q], B = id[q - u], C = id[q - u - v], D = id[q - v];
        if (A < 0 || B < 0 || C < 0 || D < 0) continue;
        if (s) idx.push(A, B, C, A, C, D); else idx.push(A, C, B, A, D, C);
      }
    }
    return { pos, nor, idx, at: (i: number) => this.sample(solid, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) };
  }

  private paintCol = new THREE.Color();
  /** Colour, material and bone weights at a point on the surface. */
  private sample(solid: Blob[], x: number, y: number, z: number) {
    const ds = solid.map((b) => (x < b.lo[0] - 0.2 || x > b.hi[0] + 0.2 || y < b.lo[1] - 0.2 || y > b.hi[1] + 0.2 || z < b.lo[2] - 0.2 || z > b.hi[2] + 0.2 ? 9 : b.d(x, y, z)));
    const dm = Math.min(...ds), near = solid[ds.indexOf(dm)], col = this.paintCol.setRGB(0, 0, 0), bones = new Map<number, number>();
    let sum = 0, glow = 0, metal = 0;
    ds.forEach((d, i) => {
      if (d > dm + 0.18) return;
      const b = solid[i], w = Math.exp((dm - d) * 70);
      col.r += b.col.r * w; col.g += b.col.g * w; col.b += b.col.b * w; sum += w;
      glow += (b.o.glow ?? 0) * w; metal += (b.o.metal ?? 0) * w;
      bones.set(b.bone, Math.max(bones.get(b.bone) ?? 0, Math.exp((dm - d) * 24)));
    });
    col.multiplyScalar(1 / sum);
    let layer = near.o.layer ?? 0;
    for (const b of this.blobs) if (b.o.mode === 'paint') {
      const w = THREE.MathUtils.smoothstep(-b.d(x, y, z), -b.k * 0.5, b.k * 0.5);
      if (w > 0) { col.lerp(b.col, w); if (w > 0.5 && b.o.layer !== this.base.layer) layer = b.o.layer ?? layer; glow = Math.max(glow, (b.o.glow ?? 0) * w); }
    }
    return { col, layer, glow: glow / sum, metal: metal / sum, slot: near.o.slot ?? 0, bones: [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4) };
  }
}

// ---------------------------------------------------------------- lofted forms

const spline = (pts: THREE.Vector3[], n: number) => (pts.length < 3 ? pts : new THREE.CatmullRomCurve3(pts).getPoints(n));

/** A tapered tube through points. radii has one entry per point. squash flattens it along its second axis. */
export function tube(points: Pt[], radii: number[], o: { seg?: number; steps?: number; squash?: number; loop?: boolean } = {}) {
  const seg = Math.max(3, (o.seg ?? 7) - (detail.low ? 2 : 0)), P = spline(points.map(vec), o.steps ?? (points.length - 1) * 3), n = P.length;
  const R = P.map((_, i) => { const t = (i / (n - 1)) * (radii.length - 1), a = Math.min(radii.length - 2, Math.floor(t)); return radii.length < 2 ? radii[0] : radii[a] + (radii[a + 1] - radii[a]) * (t - a); });
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  let len = 0;
  for (let i = 0; i < n; i++) {
    T.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    if (o.loop && (i === 0 || i === n - 1)) T.subVectors(P[1], P[n - 2]).normalize();
    if (!i) N.set(0, 1, 0).addScaledVector(T, -T.y); else N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x);
    N.normalize(); B.crossVectors(T, N);
    if (i) len += P[i].distanceTo(P[i - 1]);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a) * R[i] * (o.squash ?? 1), s = Math.sin(a) * R[i];
      pos.push(P[i].x + N.x * c + B.x * s, P[i].y + N.y * c + B.y * s, P[i].z + N.z * c + B.z * s);
      uv.push((j / seg) * Math.max(0.25, Math.round(R[0] * 8) / 1.6), len);
      if (i && j) { const q = i * (seg + 1) + j; idx.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1); }
    }
  }
  if (!o.loop) for (const [i, w] of [[0, 1], [n - 1, -1]] as const) if (R[i] > 0.004) {
    const c = pos.length / 3, q = i * (seg + 1);
    pos.push(P[i].x, P[i].y, P[i].z); uv.push(0, i ? len : 0);
    for (let j = 0; j < seg; j++) if (w < 0) idx.push(c, q + j, q + j + 1); else idx.push(c, q + j + 1, q + j);
  }
  return finish(pos, uv, idx, seg + 1, n);
}

/** Builds geometry with smooth normals. Columns 0 and last of a wrapped grid share their normal. */
function finish(pos: number[], uv: number[], idx: number[], cols = 0, rows = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  if (cols) for (let r = 0; r < rows; r++) {
    const a = r * cols, b = a + cols - 1, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** One horizontal slice of a plate: height, half-widths, and centre. */
export type Ring = [y: number, rx: number, rz: number, cz?: number, cx?: number];
export interface PlateOpts {
  /** Facets around and per ring span. */
  seg?: number; sub?: number; thick?: number;
  /** Raises a crease down the middle. */
  keel?: number;
  /** Exponent of the outline. 2 is an ellipse, higher is boxier. */
  box?: number;
  /** Radius of the rolled rim, 0 for none. */
  rim?: number;
  /** Adds the inside surface, for plates that hang free. */
  inner?: boolean;
  /** Scallops the lower edge by this much. */
  point?: number;
}

/** A sheet of armour bent around the body from angle a0 to a1, where 0 faces forward. */
export function plate(rings: Ring[], a0: number, a1: number, o: PlateOpts = {}) {
  const full = a1 - a0 > 6.2, seg = Math.round((o.seg ?? (full ? 20 : 12)) * (detail.low ? 0.6 : 1)), sub = o.sub ?? (detail.low ? 1 : 2), rows = (rings.length - 1) * sub + 1, pw = 2 / (o.box ?? 2), th = o.thick ?? 0.012;
  const line = [0, 1, 2, 3, 4].map((k) => new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[k] ?? 0, 0, 0))));
  const at = (u: number, v: number, inset: number) => {
    const [y, rx, rz, cz, cx] = line.map((c) => c.getPoint(v).x), a = a0 + (a1 - a0) * u, s = Math.sin(a), c = Math.cos(a);
    const keel = 1 + (o.keel ?? 0) * Math.exp(-((a / 0.2) ** 2)) * Math.sin(Math.min(1, v * 1.1) * Math.PI);
    const dip = (o.point ?? 0) * (1 - Math.abs(u * 2 - 1)) * (1 - v) ** 2;
    return new THREE.Vector3(cx + Math.sign(s) * Math.abs(s) ** pw * (rx - inset), y - dip, cz + Math.sign(c) * Math.abs(c) ** pw * (rz - inset) * keel);
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], P = (v: THREE.Vector3) => { pos.push(v.x, v.y, v.z); uv.push(0, 0); };
  const grid = (inset: number, flip: boolean) => {
    const b = pos.length / 3;
    for (let r = 0; r < rows; r++) for (let i = 0; i <= seg; i++) {
      P(at(i / seg, r / (rows - 1), inset));
      if (r && i) { const q = b + r * (seg + 1) + i; if (flip) idx.push(q, q - seg - 2, q - 1, q, q - seg - 1, q - seg - 2); else idx.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1); }
    }
  };
  grid(0, false);
  const body = finish(pos, uv, idx, full ? seg + 1 : 0, rows);
  const parts = [body];
  if (o.inner) { pos.length = uv.length = idx.length = 0; grid(th, true); parts.push(finish(pos, uv, idx)); }
  // The cut edge, so plates have visible thickness.
  const edge: [number, number][] = [];
  if (full) for (let i = 0; i <= seg; i++) edge.push([i / seg, 0]);
  else { for (let i = 0; i <= seg; i++) edge.push([i / seg, 0]); for (let r = 1; r < rows; r++) edge.push([1, r / (rows - 1)]); for (let i = seg - 1; i >= 0; i--) edge.push([i / seg, 1]); for (let r = rows - 2; r >= 0; r--) edge.push([0, r / (rows - 1)]); }
  let rim: THREE.BufferGeometry | null = null;
  if (o.rim) {
    const every = full ? 1 : 2, path = edge.filter((_, i) => i % every === 0 || i === edge.length - 1).map(([u, v]) => at(u, v, o.rim! * 0.3));
    rim = tube(path, [o.rim], { seg: 5, steps: path.length - 1, loop: true });
  } else {
    pos.length = uv.length = idx.length = 0;
    edge.forEach(([u, v], i) => { P(at(u, v, 0)); P(at(u, v, th)); if (i) { const q = i * 2; idx.push(q, q - 2, q - 1, q, q - 1, q + 1); } });
    parts.push(finish(pos, uv, idx));
  }
  return { parts, rim };
}

/** A double-edged blade along +z with a ridge and a fuller. sections: distance, half-width, half-thickness. */
export function blade(sections: V3[], fuller = 0.34) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const s of [1, -1]) for (const h of [1, -1]) for (const strip of [0, 1]) {
    const b = pos.length / 3;
    sections.forEach(([z, w, t], i) => {
      const groove = i > 0 && i < sections.length - 2 ? 0.35 : 0.95;
      const pts = strip ? [[w * fuller, t], [0, t * groove]] : [[w, 0], [w * fuller, t]];
      for (const [x, y] of pts) { pos.push(s * y, h * x, z); uv.push(0, 0); }
      if (i) { const q = b + i * 2; if (s * h > 0) idx.push(q, q - 1, q - 2, q, q + 1, q - 1); else idx.push(q, q - 2, q - 1, q, q - 1, q + 1); }
    });
  }
  return finish(pos, uv, idx);
}

/** Hanging cloth from y = 0 to y = -len with deepening folds. Both sides are drawn. */
export function drape(w0: number, w1: number, len: number, bow: number, o: { folds?: number; cols?: number; rows?: number; wrap?: number; tatter?: number } = {}) {
  const cols = o.cols ?? (detail.low ? 10 : 18), rows = o.rows ?? (detail.low ? 7 : 11), folds = o.folds ?? 5, wrap = o.wrap ?? 0.3;
  const make = (side: 1 | -1) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) {
      const t = r / rows, x = (i / cols) * 2 - 1, w = w0 + (w1 - w0) * t ** 0.8, f = Math.cos(x * folds * 3.1416 + Math.sin(t * 2.2) * 0.8);
      const hem = 1 + (o.tatter ?? 0) * (0.5 + 0.5 * Math.sin(x * 23.7) * Math.cos(x * 9.1)) * -t * t;
      pos.push(x * w * 0.5 + Math.sin(x * folds * 3.1416) * 0.014 * t, -t * len * hem + Math.abs(x) ** 3 * 0.05 * (1 - t), -Math.sin(t * 1.9) * bow + f * (0.008 + 0.042 * t) + x * x * wrap * (1 - t * 0.35) + side * 0.006);
      uv.push(0, 0);
      if (r && i) { const q = r * (cols + 1) + i; if (side < 0) idx.push(q, q - 1, q - cols - 2, q, q - cols - 2, q - cols - 1); else idx.push(q, q - cols - 2, q - 1, q, q - cols - 1, q - cols - 2); }
    }
    return finish(pos, uv, idx);
  };
  return [make(1), make(-1)];
}

/** A gathered skirt or robe: a tube of cloth whose folds open toward the hem. */
export function skirt(rings: Ring[], folds: number, depth: number, open = 0) {
  const cols = detail.low ? 24 : 44, rows = detail.low ? 6 : 10, line = [0, 1, 2, 3].map((k) => new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[k] ?? 0, 0, 0))));
  const make = (side: 1 | -1) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) {
      const v = r / rows, [y, rx, rz, cz] = line.map((c) => c.getPoint(v).x), a = open + (i / cols) * (Math.PI * 2 - open * 2), drop = 1 - v;
      const f = 1 + depth * drop * (Math.cos(a * folds + Math.sin(v * 3 + a) * 0.7) * 0.7 + Math.cos(a * folds * 0.43 + 1.3) * 0.5) - (side < 0 ? 0.03 : 0);
      pos.push(Math.sin(a) * rx * f, y - Math.max(0, Math.cos(a * folds)) * 0.012 * drop, cz + Math.cos(a) * rz * f); uv.push(0, 0);
      if (r && i) { const q = r * (cols + 1) + i; if (side < 0) idx.push(q, q - cols - 2, q - 1, q, q - cols - 1, q - cols - 2); else idx.push(q, q - 1, q - cols - 2, q, q - cols - 2, q - cols - 1); }
    }
    return finish(pos, uv, idx, open ? 0 : cols + 1, rows + 1);
  };
  return [make(1), make(-1)];
}

/**
 * A sword's blade: ground edges, flats, and a hollow down the middle. Runs along +z with its width along y.
 * Rows are [along, half width, half thickness], and a third value may shift the middle for blades that are not alike on both sides.
 * Returned in two parts, so that the ground edge can shine more than the rest.
 */
export function steel(rows: [z: number, w: number, t: number, shift?: number][], o: { fuller?: number; reach?: number; edge?: number } = {}) {
  const F = o.fuller ?? 0.26, E = o.edge ?? 0.6, end = o.reach ?? 0.78, L = rows[rows.length - 1][0], flat: number[] = [], bevel: number[] = [], A = new THREE.Vector3(), Bv = new THREE.Vector3();
  // One side from edge to edge: [across, height] in units of the half width and half thickness.
  const cut = (z: number): [number, number][] => { const k = F * Math.max(0, Math.min(1, (end - z / L) * 9)); return [[-1, 0.04], [-E, 1], [-Math.max(k, 0.001), 1], [-Math.max(k * 0.6, 0.0005), 1 - 0.62 * Math.min(1, k * 5)], [Math.max(k * 0.6, 0.0005), 1 - 0.62 * Math.min(1, k * 5)], [Math.max(k, 0.001), 1], [E, 1], [1, 0.04]]; };
  const at = (i: number, j: number, s: number, v: THREE.Vector3) => { const [z, w, t, m] = rows[i], [y, x] = cut(z)[j]; return v.set(s * x * t, y * w + (m ?? 0), z); };
  const tri = (list: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => list.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z), q = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (const s of [1, -1]) for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 7; j++) {
    at(i, j, s, q[0]); at(i, j + 1, s, q[1]); at(i + 1, j, s, q[2]); at(i + 1, j + 1, s, q[3]); const list = j === 0 || j === 6 ? bevel : flat;
    // Facing outwards on either side.
    A.subVectors(q[1], q[0]); Bv.subVectors(q[2], q[0]); if (A.cross(Bv).x * s > 0) { tri(list, q[0], q[1], q[3]); tri(list, q[0], q[3], q[2]); } else { tri(list, q[0], q[3], q[1]); tri(list, q[0], q[2], q[3]); }
  }
  return [flat, bevel].map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(Array.from({ length: p.length / 3 }, (_, i) => i)); g.computeVertexNormals(); return g; });
}

/** A flat blade cut from an outline: thin, and ground on both sides to an edge that follows the outline. */
export function honed(s: THREE.Shape, thick = 0.018, ground = 0.03) {
  return new THREE.ExtrudeGeometry(s, { depth: thick * 0.24, bevelEnabled: true, bevelThickness: thick * 0.38, bevelSize: ground, bevelOffset: -ground, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, -thick * 0.12);
}
