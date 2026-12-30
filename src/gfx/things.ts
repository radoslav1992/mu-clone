import * as THREE from 'three';
import { lit } from './shading';

/** Scanned objects of the real world (all CC0, see art/README.md), thinned out for phones and painted from one shared picture. */
export type ThingId = 'bull_head' | 'horse_head' | 'lion_head' | 'moon_rock_02' | 'moon_rock_04' | 'moon_rock_06' | 'boulder_01' | 'namaqualand_boulder_03' | 'namaqualand_boulder_05' | 'rock_07' | 'stone_01'
  | 'dead_tree_trunk' | 'dead_tree_trunk_02' | 'tree_stump_01' | 'tree_stump_02' | 'dead_quiver_trunk' | 'wine_barrel_01' | 'wooden_crate_01' | 'wooden_crate_02' | 'wooden_bucket_01' | 'treasure_chest' | 'stone_fire_pit'
  | 'wooden_lantern_01' | 'large_castle_door' | 'large_iron_gate' | 'gothic_statue' | 'kite_shield' | 'antique_estoc' | 'ornate_medieval_dagger' | 'ornate_medieval_mace' | 'ornate_war_hammer' | 'wooden_axe' | 'lambis_shell' | 'fern_02' | 'dry_branches_medium_01' | 'brass_candleholders' | 'wooden_stool_01' | 'wooden_table_02' | 'rock_face_01' | 'rock_moss_set_01' | 'ceramic_pot' | 'brass_pot_01';
interface Entry { v: number; f: number; s: number; size: [number, number, number]; at: number }

let list: Record<string, Entry> = {}, data = new ArrayBuffer(0), pic: THREE.Texture | null = null, dots: { d: Uint8ClampedArray; w: number } | null = null;
const made = new Map<string, THREE.BufferGeometry>();

export async function loadThings() {
  const at = (f: string) => `${import.meta.env.BASE_URL}models/${f}`;
  const bin = async (tries = 3): Promise<ArrayBuffer> => {
    try { const r = await fetch(at('things.bin')); if (!r.ok) throw new Error(`things: ${r.status}`); return await r.arrayBuffer(); } catch (e) { if (tries < 2) throw e; await new Promise((ok) => setTimeout(ok, 700)); return bin(tries - 1); }
  };
  const [raw, tex] = await Promise.all([bin(), new THREE.TextureLoader().loadAsync(at('things.webp')).catch(() => null)]), head = new DataView(raw).getUint32(0, true);
  list = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, head))); data = raw.slice(4 + head);
  if (!tex) return;
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; pic = tex;
  // A small copy to read colours from, for creatures made of scanned stone, horn and wood.
  const c = document.createElement('canvas'), g = ((c.width = c.height = 512), c.getContext('2d', { willReadFrequently: true })); if (g) { g.drawImage(tex.image as CanvasImageSource, 0, 0, 512, 512); dots = { d: g.getImageData(0, 0, 512, 512).data, w: 512 }; }
}

export const sizeOf = (id: ThingId) => list[id]?.size ?? [1, 1, 1];
/** The bare shape, with where on the shared picture each point lies. Standing on the ground, or centred for things that are held or worn. */
export function thing(id: ThingId): THREE.BufferGeometry {
  let g = made.get(id); if (g) return g;
  const e = list[id]; if (!e) { g = new THREE.BoxGeometry(0.4, 0.4, 0.4); made.set(id, g); return g; }
  let o = e.at; const pad = (n: number) => n + (-n & 3), pos = new Float32Array(e.v * 3), nor = new Float32Array(e.v * 3), uv = new Float32Array(e.v * 2);
  const P = new Int16Array(data, o, e.v * 3); o += pad(e.v * 6); const N = new Int8Array(data, o, e.v * 3); o += pad(e.v * 3); const U = new Uint16Array(data, o, e.v * 2); o += pad(e.v * 4);
  for (let i = 0; i < pos.length; i++) { pos[i] = (P[i] / 32767) * e.s; nor[i] = N[i] / 127; } for (let i = 0; i < uv.length; i++) uv[i] = U[i] / 65535;
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(data.slice(o, o + e.f * 6)), 1));
  made.set(id, g); return g;
}
/** The colour of the shared picture at a point, as light and not as stored. */
export function dye(u: number, v: number, out = new THREE.Color()) {
  if (!dots) return out.setRGB(0.4, 0.38, 0.35); const i = (Math.min(dots.w - 1, Math.floor(v * dots.w)) * dots.w + Math.min(dots.w - 1, Math.floor(u * dots.w))) * 4;
  return out.setRGB(dots.d[i] / 255, dots.d[i + 1] / 255, dots.d[i + 2] / 255, THREE.SRGBColorSpace);
}
let mat: THREE.MeshStandardMaterial | null = null;
export function thingMaterial() {
  return (mat ??= lit(new THREE.MeshStandardMaterial({ map: pic, vertexColors: true, roughness: 0.82, metalness: 0, alphaTest: 0.42, side: THREE.DoubleSide, bumpMap: pic, bumpScale: 1.6 }), 'thing') as THREE.MeshStandardMaterial);
}

/** The same shape with fewer corners: all that lie in one cell of a grid become one. */
export function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, at = new Map<string, number>(), sum: number[] = [], n: number[] = [], to = new Uint32Array(p.count), idx: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`; let q = at.get(key);
    if (q === undefined) { at.set(key, (q = n.length)); n.push(0); sum.push(0, 0, 0); } sum[q * 3] += x; sum[q * 3 + 1] += y; sum[q * 3 + 2] += z; n[q]++; to[i] = q;
  }
  const at3 = g.index, count = at3 ? at3.count : p.count;
  for (let i = 0; i < count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => to[at3 ? at3.getX(i + k) : i + k]); if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(sum.map((v, i) => v / n[Math.floor(i / 3)]), 3)); o.setIndex(idx); o.computeVertexNormals();
  o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.length * 2), 2)); return o;
}
