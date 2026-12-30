import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { figure, type BodyId, type Piece } from './figures';
import { coarse } from './things';
import { B } from './rig';
import { tube } from './sculpt';

/** What is left of people: bones on the floor, the wrapped dead on their shelves, and likenesses in stone. */

const pieceOf = (id: BodyId, piece: Piece, pick?: (bone: number) => boolean) => {
  const m = figure(id).mesh(piece), g = new THREE.BufferGeometry(), idx: number[] = [], of = (i: number) => m.bone![i * 4];
  for (let i = 0; i < m.idx.length; i += 3) if (!pick || pick(of(m.idx[i]))) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  g.setAttribute('position', new THREE.BufferAttribute(m.pos.slice(), 3)); g.setIndex(idx); return mergeVertices(g.toNonIndexed(), 1e-4);
};
const kept = new Map<string, THREE.BufferGeometry>(), once = (key: string, make: () => THREE.BufferGeometry) => { let g = kept.get(key); if (!g) kept.set(key, (g = make())); return g.clone(); };
/** Stands it on the ground in the middle, `size` along `axis`. */
const settle = (g: THREE.BufferGeometry, axis: 0 | 1 | 2, size: number) => { g.computeBoundingBox(); const { min, max } = g.boundingBox!, k = size / (max.getComponent(axis) - min.getComponent(axis)); return g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).scale(k, k, k); };

export const skull = (low = false) => once(`skull${low}`, () => settle(coarse(pieceOf('rift', 'skeleton', (b) => b === B.head), low ? 0.052 : 0.024), 1, 0.3));
export const bone = (low = false) => once(`bone${low}`, () => settle(coarse(pieceOf('rift', 'skeleton', (b) => b === B.legL), low ? 0.04 : 0.02).rotateZ(Math.PI / 2 + 0.06), 0, 0.72));
/** Lies on its back, head towards -x. */
const flatOut = (g: THREE.BufferGeometry, long: number) => settle(g.rotateX(-Math.PI / 2).rotateY(Math.PI / 2), 0, long);
export const skeletonLaid = (low = false) => once(`laid${low}`, () => flatOut(coarse(pieceOf('rift', 'skeleton'), low ? 0.062 : 0.03), 2.15));
/** Somebody wound in linen from head to foot: half width and depth along the body, and the turns of the cloth. */
const WOUND: [number, number, number][] = [[0, 0.02, 0.05], [0.02, 0.075, 0.13], [0.06, 0.085, 0.135], [0.1, 0.08, 0.085], [0.2, 0.115, 0.095], [0.3, 0.125, 0.09], [0.42, 0.165, 0.115], [0.52, 0.185, 0.125], [0.6, 0.178, 0.13], [0.7, 0.215, 0.15], [0.79, 0.235, 0.135], [0.835, 0.17, 0.1], [0.865, 0.085, 0.085], [0.9, 0.095, 0.11], [0.95, 0.1, 0.125], [0.985, 0.065, 0.085], [1, 0.01, 0.015]];
export const shrouded = (low = false) => once(`shroud${low}`, () => {
  const n = low ? 20 : 80, m = low ? 8 : 16, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; let k = 1; while (k < WOUND.length - 1 && WOUND[k][0] < t) k++; const [t0, w0, d0] = WOUND[k - 1], [t1, w1, d1] = WOUND[k], q = THREE.MathUtils.smoothstep(t, t0, t1), w = w0 + (w1 - w0) * q, d = d0 + (d1 - d0) * q;
    for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2, turn = (((t * 15 + Math.cos(a) * 0.7 + Math.sin(t * 40) * 0.12) % 1) + 1) % 1, r = low ? 1 : 0.95 + 0.075 * turn, y = Math.sin(a) * d * r; pos.push((0.5 - t) * 2.1, Math.max(0.004, y * (y < 0 ? 0.72 : 1) + 0.1), Math.cos(a) * w * r * 1.15); if (i < n) { const p = i * m + j, e = i * m + ((j + 1) % m); idx.push(p, e, p + m, e, e + m, p + m); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
});
/** A knight in stone for the lid of a tomb: long surcoat, mail hood, hands together, sword at the side. Lies on the back, head towards -z. */
const ROBE: [number, number, number][] = [[0, 0.02, 0.02], [0.015, 0.2, 0.1], [0.2, 0.215, 0.11], [0.42, 0.2, 0.13], [0.54, 0.185, 0.135], [0.6, 0.18, 0.135], [0.72, 0.22, 0.16], [0.86, 0.25, 0.155], [0.93, 0.2, 0.125], [0.975, 0.09, 0.095], [1, 0.02, 0.05]];
export const effigy = (low = false) => once(`effigy${low}`, () => {
  const S = THREE.MathUtils.smoothstep, long = 1.72, parts: THREE.BufferGeometry[] = [], n = low ? 14 : 34, m = low ? 14 : 40, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) {
    const t = i / n, a = (j / m) * Math.PI * 2; let k = 1; while (k < ROBE.length - 1 && ROBE[k][0] < t) k++; const [t0, w0, d0] = ROBE[k - 1], [t1, w1, d1] = ROBE[k], q = S(t, t0, t1), up = Math.sin(a);
    const fold = 1 + (low ? 0.02 : 0.055) * Math.sin(a * 9 + Math.sin(t * 5) * 0.7) * (1 - S(t, 0.42, 0.62)) - 0.05 * Math.exp(-(((t - 0.6) / 0.014) ** 2)); // folds below the belt, and the belt
    pos.push(Math.cos(a) * (w0 + (w1 - w0) * q) * fold * 1.12, Math.max(0, up * (d0 + (d1 - d0) * q) * fold * 1.25 + 0.1), 1.05 - t * long);
    if (i < n) { const p = i * m + j, e = i * m + ((j + 1) % m); idx.push(p, p + m, e, e, p + m, e + m); }
  }
  const robe = new THREE.BufferGeometry(); robe.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); robe.setIndex(idx); parts.push(robe);
  const face = coarse(pieceOf('knight', 'head'), low ? 0.03 : 0.011); face.rotateX(-Math.PI / 2); face.computeBoundingBox(); const f = face.boundingBox!, k = 0.42 / (f.max.z - f.min.z);
  parts.push(face.translate(-(f.min.x + f.max.x) / 2, -f.min.y, -f.min.z).scale(k, k, k).translate(0, 0.06, -1.04));
  parts.push(new THREE.SphereGeometry(1, low ? 10 : 22, low ? 7 : 14).scale(0.148, 0.165, 0.2).translate(0, 0.175, -0.885)); // the hood behind the face
  parts.push(new THREE.TorusGeometry(0.15, 0.05, low ? 5 : 9, low ? 10 : 24).scale(1.12, 0.78, 1.5).translate(0, 0.165, -0.63));
  for (const s of [-1, 1]) {
    parts.push(new THREE.SphereGeometry(1, low ? 8 : 16, low ? 6 : 10).scale(0.1, 0.095, 0.12).translate(s * 0.235, 0.165, -0.49), new THREE.SphereGeometry(0.066, low ? 7 : 12, low ? 5 : 8).translate(s * 0.3, 0.195, -0.11)); // shoulder and elbow caps
    parts.push(tube([[s * 0.24, 0.17, -0.5], [s * 0.315, 0.16, -0.3], [s * 0.3, 0.2, -0.12]], [0.082, 0.072, 0.06], { seg: 11, steps: low ? 4 : 9 }), tube([[s * 0.3, 0.19, -0.1], [s * 0.17, 0.3, -0.2], [s * 0.035, 0.37, -0.3]], [0.068, 0.055, 0.036], { seg: 11, steps: low ? 4 : 9 }));
    parts.push(new THREE.SphereGeometry(1, low ? 6 : 12, low ? 5 : 9).scale(0.024, 0.045, 0.1).rotateX(0.75).translate(s * 0.02, 0.425, -0.37)); // hands together
    parts.push(tube([[s * 0.1, 0.05, 0.98], [s * 0.1, 0.17, 1.03], [s * 0.115, 0.27, 1.08]], [0.075, 0.062, 0.03], { seg: 10, steps: low ? 3 : 7 })); // shoes, toes up
  }
  const z = 0.36, x = 0.36, lie = (g: THREE.BufferGeometry) => parts.push(g.translate(x, 0.04, z));
  lie(new THREE.CylinderGeometry(0.02, 0.055, 1.05, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateX(Math.PI / 2)); lie(new THREE.BoxGeometry(0.3, 0.05, 0.05).translate(0, 0, -0.54)); lie(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 8).rotateX(Math.PI / 2).translate(0, 0, -0.66)); lie(new THREE.SphereGeometry(0.042, 10, 7).translate(0, 0, -0.79));
  return mergeGeometries(parts.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(o.attributes)) if (a !== 'position') o.deleteAttribute(a); const w = mergeVertices(o, 1e-4); w.computeVertexNormals(); return w; }));
});
/** Whoever the spiders caught: upright, narrow at both ends, thread laid over thread, and held to the floor by strands. */
export const cocoon = (low = false) => once(`cocoon${low}`, () => {
  const n = low ? 22 : 56, m = low ? 9 : 16, pos: number[] = [], idx: number[] = [], S = THREE.MathUtils.smoothstep;
  const wide = (t: number) => 0.05 + 0.2 * S(t, 0, 0.3) + 0.07 * S(t, 0.45, 0.68) - 0.13 * S(t, 0.72, 0.83) + 0.02 * S(t, 0.83, 0.89) - 0.19 * S(t, 0.9, 1);
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) {
    const t = i / n, a = (j / m) * Math.PI * 2, turn = t * 11 + Math.sin(a + t * 3) * 0.8, back = t * 8 - Math.sin(a * 1 + 1.4) * 1.1, saw = (v: number) => ((v % 1) + 1) % 1;
    const r = wide(t) * (low ? 1 : 0.94 + 0.07 * saw(turn) + 0.05 * saw(-back));
    pos.push(Math.cos(a) * r * 1.08 + Math.sin(t * 2.6) * 0.07, t * 1.95, Math.sin(a) * r * 0.86);
    if (i < n) { const p = i * m + j, e = i * m + ((j + 1) % m); idx.push(p, p + m, e, e, p + m, e + m); }
  }
  for (let k = 0; k < (low ? 5 : 9); k++) { // Strands from its shoulders and knees down to the stones, thin as a finger at the root.
    const a = k * 2.4, y0 = k % 3 ? 1.5 - (k % 4) * 0.12 : 0.7, d = k % 3 ? 0.62 + (k % 4) * 0.09 : 0.42, c = pos.length / 3, from = wide(y0 / 1.95) * 0.8;
    for (let i = 0; i <= 5; i++) { const t = i / 5, q = 0.03 * (1 - t) ** 2 + 0.007 + 0.02 * S(t, 0.8, 1), R = from + (d - from) * t, y = y0 * (1 - t) ** 1.25; for (let j = 0; j < 3; j++) { const b = (j / 3) * Math.PI * 2; pos.push(Math.cos(a) * R - Math.sin(a) * Math.cos(b) * q, y + Math.sin(b) * q, Math.sin(a) * R + Math.cos(a) * Math.cos(b) * q); if (i < 5) { const p = c + i * 3 + j, e = c + i * 3 + ((j + 1) % 3); idx.push(p, e, p + 3, e, e + 3, p + 3); } } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
});
