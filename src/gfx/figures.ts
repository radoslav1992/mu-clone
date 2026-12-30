import * as THREE from 'three';
import { detail } from './sculpt';
import type { Bones } from './rig';

/**
 * Real bodies. One thinned human mesh was shaped offline into every build the game needs (see `art/`), and with
 * each comes a table of how far out its surface lies along every limb. Armour is cut from those tables, so it
 * fits whoever wears it.
 */

export type BodyId = 'knight' | 'rift' | 'warlock' | 'ranger' | 'stout' | 'dame' | 'goblin' | 'brute' | 'fiend';
export type HairId = 'short01' | 'short02' | 'short04' | 'long01' | 'ponytail01' | 'braid01' | 'bob02';
export type SegId = 'torso' | 'arm' | 'fore' | 'thigh' | 'shin' | 'neck' | 'head' | 'foot';
export type Piece = 'head' | 'fist' | 'palm' | 'trunk' | 'bare' | 'feet' | 'skeleton' | `hair:${HairId}`;
/** Pages of the picture faces and hair are cut from, four to a row. */
export const enum Page { weathered, young, old, maid, dark, crone, woman, pale, strands = 14 }

interface Region { n: number; f: number; idx: number; uv: number; bone?: number; weight?: number; tile?: number }
type P3 = [number, number, number];
interface Seg { a: P3; d: P3; f: P3; o: P3; L: number; t0: number; t1: number }
interface Meta { nt: number; na: number; regions: Record<string, Region>; bodies: Record<string, { bones: Bones; seg: Record<SegId, Seg>; eye: number[]; top: number; ankle: P3; wrist: P3; chin: P3; mouth: P3; parts: Record<string, [number, number]>; fit: number }> }

export interface Mesh { n: number; pos: Float32Array; nor: Float32Array; idx: Uint16Array; uv: Float32Array; bone?: Uint8Array; weight?: Uint8Array; tile: number }

let meta: Meta, data: ArrayBuffer, page: THREE.Texture | null = null;
const figures = new Map<BodyId, Figure>();

/** Has to finish before anybody is drawn. */
export async function loadFigures() {
  const at = (f: string) => `${import.meta.env.BASE_URL}models/${f}`;
  const bin = async (tries = 3): Promise<ArrayBuffer> => {
    try { const r = await fetch(at('figures.bin')); if (!r.ok) throw new Error(`figures: ${r.status}`); return await r.arrayBuffer(); } catch (e) { if (tries < 2) throw e; await new Promise((ok) => setTimeout(ok, 700)); return bin(tries - 1); }
  };
  const [raw, tex] = await Promise.all([bin(), new THREE.TextureLoader().loadAsync(at('faces.webp')).catch(() => null)]);
  const head = new DataView(raw).getUint32(0, true);
  meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, head)));
  data = raw.slice(4 + head);
  if (tex) { tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; page = tex; }
}
/** The page of faces. A single pale dot stands in if it could not be had. */
export const facePage = () => (page ??= new THREE.DataTexture(new Uint8Array([200, 160, 140, 255]), 1, 1));

/** For phones: of all corners within one cell of a grid only the most central stays, and the triangles between them. */
function fewer(m: Mesh, cell: number) {
  const cells = new Map<string, number[]>(), to = new Uint16Array(m.n), out: number[] = [], P = m.pos;
  for (let i = 0; i < m.n; i++) { const k = `${Math.round(P[i * 3] / cell)},${Math.round(P[i * 3 + 1] / cell)},${Math.round(P[i * 3 + 2] / cell)}`, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  for (const l of cells.values()) {
    const c = [0, 1, 2].map((a) => l.reduce((q, i) => q + P[i * 3 + a], 0) / l.length); let best = l[0], bd = 9;
    for (const i of l) { const d = (P[i * 3] - c[0]) ** 2 + (P[i * 3 + 1] - c[1]) ** 2 + (P[i * 3 + 2] - c[2]) ** 2; if (d < bd) { bd = d; best = i; } } for (const i of l) to[i] = best;
  }
  for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [to[m.idx[i]], to[m.idx[i + 1]], to[m.idx[i + 2]]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return Uint16Array.from(out);
}

export class Figure {
  bones: Bones; seg: Record<SegId, Seg>; eye: number[]; top: number; ankle: P3; wrist: P3; chin: P3; mouth: P3;
  private fit: Uint16Array; private order: SegId[]; private meshes = new Map<string, Mesh>();
  constructor(public id: BodyId) {
    const b = meta.bodies[id];
    // The middle turns a little below the hip joints, where every walk expects it.
    this.bones = b.bones.map((j, i) => (i ? [...j] : [-1, 0, 1, 0])) as Bones;
    this.seg = b.seg; this.eye = b.eye; this.top = b.top; this.ankle = b.ankle; this.wrist = b.wrist; this.chin = b.chin; this.mouth = b.mouth;
    this.order = Object.keys(b.seg) as SegId[];
    this.fit = new Uint16Array(data, b.fit, this.order.length * 2 * meta.nt * meta.na);
  }
  /** Distance of the surface from the middle of a limb, `t` along it and `a` around it, 0 facing forward. `taut` spans the hollows. */
  radius(id: SegId, t: number, a: number, taut = 0) {
    const s = this.seg[id], { nt, na } = meta, k = this.order.indexOf(id) * 2 * nt * na, v = Math.max(0, Math.min(nt - 1.001, ((t - s.t0) / (s.t1 - s.t0)) * (nt - 1))), u = ((a / (Math.PI * 2)) * na + na * 8) % na;
    const i = Math.floor(v), j = Math.floor(u), fv = v - i, fu = u - j, j1 = (j + 1) % na;
    const g = (o: number) => { const q = k + o * nt * na, F = this.fit; return ((F[q + i * na + j] * (1 - fu) + F[q + i * na + j1] * fu) * (1 - fv) + (F[q + (i + 1) * na + j] * (1 - fu) + F[q + (i + 1) * na + j1] * fu) * fv) * (0.6 / 65535); };
    return taut <= 0 ? g(0) : taut >= 1 ? g(1) : g(0) * (1 - taut) + g(1) * taut;
  }
  /** A point `off` outside the surface. Lies on the left side for limbs. */
  at(id: SegId, t: number, a: number, off = 0, taut = 0, out = new THREE.Vector3()) {
    const s = this.seg[id], r = this.radius(id, t, a, taut) + off, c = Math.cos(a) * r, q = Math.sin(a) * r, l = s.L * t;
    return out.set(s.a[0] + s.d[0] * l + s.f[0] * c + s.o[0] * q, s.a[1] + s.d[1] * l + s.f[1] * c + s.o[1] * q, s.a[2] + s.d[2] * l + s.f[2] * c + s.o[2] * q);
  }
  /** Height along the body at which a limb's `t` lies. */
  y(id: SegId, t: number) { const s = this.seg[id]; return s.a[1] + s.d[1] * s.L * t; }
  t(id: SegId, y: number) { const s = this.seg[id]; return (y - s.a[1]) / (s.d[1] * s.L); }

  mesh(piece: Piece): Mesh {
    let m = this.meshes.get(piece);
    if (m) return m;
    const rid = piece === 'fist' || piece === 'palm' ? 'handL' : piece === 'bare' ? 'trunk' : piece, r = meta.regions[rid], [po, no] = meta.bodies[this.id].parts[piece];
    const p = new Uint16Array(data, po, r.n * 3), n = new Int8Array(data, no, r.n * 3), uv = new Uint16Array(data, r.uv, r.n * 2);
    m = { n: r.n, pos: Float32Array.from(p, (v) => (v / 65535) * 3.5 - 1.5), nor: Float32Array.from(n, (v) => v / 127), idx: new Uint16Array(data, r.idx, r.f * 3), uv: Float32Array.from(uv, (v) => v / 65535), tile: r.tile ?? 0, ...(r.bone !== undefined && { bone: new Uint8Array(data, r.bone, r.n * 4), weight: new Uint8Array(data, r.weight!, r.n * 4) }) };
    const cell = detail.low ? { trunk: 0.034, bare: 0.034, fist: 0.0135, palm: 0.0135, feet: 0.018 }[piece as string] : 0;
    if (cell) m = { ...m, idx: fewer(m, cell) };
    this.meshes.set(piece, m);
    return m;
  }
  has(piece: Piece) { return piece in meta.bodies[this.id].parts; }
}

export function figure(id: BodyId) { let f = figures.get(id); if (!f) figures.set(id, (f = new Figure(id))); return f; }
