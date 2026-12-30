import * as THREE from 'three';
import { lit } from './shading';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceMaterial, type SurfaceId } from './surfaces';
import { thing, thingMaterial, type ThingId } from './things';

export type Place = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number };
export const mat4 = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 }: Place) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

type SetId = SurfaceId | 'glow' | 'thing' | 'glass';
interface Opts {
  /** Brightness at the bottom of the part. */
  shade?: number;
  /** Texture direction: which local axis runs up the texture, and its sign. Defaults to y, or to the grain for wood. */
  up?: [0 | 1 | 2, 1 | -1];
}

/** Texture repeats per metre, chosen so that bricks, boards and slates come out life-sized. */
const DENSITY: Record<SetId, number> = { thing: 1, glass: 1, cobble: 0.22, flag: 0.24, brick: 0.44, roof: 0.4, wood: 1, plaster: 0.34, bark: 0.6, rock: 0.4, ash: 0.25, turf: 0.25, snow: 0.2, slush: 0.24, dirt: 0.25, crimson: 0.24, crypt: 0.3, silt: 0.25, mosaic: 0.25, sand: 0.25, sandstone: 0.4, marble: 0.28, causeway: 0.25, iron: 0.9, cloth: 1.1, glow: 1 };

/**
 * A box whose edges are cut at 45 degrees. Corner normals follow the flat faces, so the cut
 * shades as a rounded edge and catches light, as worn stone and timber do.
 */
export function chamferBox(w: number, h: number, d: number, b: number) {
  const X = w / 2, Y = h / 2, Z = d / 2, pos: number[] = [], nor: number[] = [], idx: number[] = [], id = new Map<string, number>();
  const axes = [X, Y, Z];
  for (let i = 0; i < 8; i++) {
    const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
    for (let a = 0; a < 3; a++) {
      id.set(`${i}${a}`, pos.length / 3);
      for (let k = 0; k < 3; k++) { pos.push(s[k] * (axes[k] - (k === a ? 0 : b))); nor.push(k === a ? s[k] : 0); }
    }
  }
  const at = (i: number, a: number) => id.get(`${i}${a}`)!;
  const p = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, c: number, e: number) => {
    const n = p(c).sub(p(a)).cross(p(e).sub(p(a)));
    if (n.dot(p(a).add(p(c)).add(p(e))) < 0) idx.push(a, e, c); else idx.push(a, c, e);
  };
  for (let a = 0; a < 3; a++) {
    const u = 1 << ((a + 1) % 3), v = 1 << ((a + 2) % 3), bit = 1 << a;
    for (const s of [0, bit]) { tri(at(s, a), at(s | u, a), at(s | u | v, a)); tri(at(s, a), at(s | u | v, a), at(s | v, a)); }
    // Edges parallel to axis a, between the faces of the other two axes.
    const f = (a + 1) % 3, g = (a + 2) % 3;
    for (const i of [0, u, v, u | v]) { tri(at(i, f), at(i, g), at(i | bit, g)); tri(at(i, f), at(i | bit, g), at(i | bit, f)); }
  }
  for (let i = 0; i < 8; i++) tri(at(i, 0), at(i, 1), at(i, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Collects static geometry by material and merges it, so a whole town is a handful of draw calls. */
export class Kit {
  private sets = new Map<SetId, THREE.BufferGeometry[]>();
  private parent = new THREE.Matrix4();
  at(p: Place, build: () => void) {
    const old = this.parent;
    this.parent = old.clone().multiply(mat4(p));
    build();
    this.parent = old;
  }
  add(set: SetId, geo: THREE.BufferGeometry, color: string, p: Place = {}, o: Opts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color(color);
    const s = [p.sx ?? 1, p.sy ?? 1, p.sz ?? 1], den = DENSITY[set];
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!, dims = [(max.x - min.x) * s[0], (max.y - min.y) * s[1], (max.z - min.z) * s[2]];
    let up = o.up?.[0] ?? 1;
    if (!o.up && set === 'wood') up = dims.indexOf(Math.max(...dims)) as 0 | 1 | 2;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
    // Every part gets its own offset, so neighbouring blocks never show the same patch of texture.
    const off = (this.parent.elements[12] + (p.x ?? 0)) * 0.37 + (this.parent.elements[14] + (p.z ?? 0)) * 0.61;
    for (let t = 0; t < n; t += 3) {
      A.fromBufferAttribute(pos, t); B.fromBufferAttribute(pos, t + 1).sub(A); D.fromBufferAttribute(pos, t + 2).sub(A);
      B.set(B.x * s[0], B.y * s[1], B.z * s[2]); D.set(D.x * s[0], D.y * s[1], D.z * s[2]);
      const f = B.cross(D).toArray().map(Math.abs), face = f.indexOf(Math.max(...f));
      const v = face === up ? (up === 1 ? 2 : (up + 1) % 3) : up, u = 3 - face - v;
      for (let i = t; i < t + 3; i++) {
        const q = [pos.getX(i) * s[0], pos.getY(i) * s[1], pos.getZ(i) * s[2]];
        uv[i * 2] = q[u] * den + off;
        uv[i * 2 + 1] = q[v] * den * (v === up ? (o.up?.[1] ?? 1) : 1) + off * 0.7;
        const k = THREE.MathUtils.lerp(o.shade ?? 0.78, 1.04, (pos.getY(i) - min.y) / (max.y - min.y || 1));
        col.set([c.r * k, c.g * k, c.b * k], i * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.applyMatrix4(this.parent.clone().multiply(mat4(p)));
    const list = this.sets.get(set);
    if (list) list.push(g); else this.sets.set(set, [g]);
  }
  /** A box standing on its base, with worn edges. */
  box(set: SetId, color: string, w: number, h: number, d: number, p: Place = {}, o: Opts = {}) {
    const m = Math.min(w, h, d), g = set === 'glow' || m < 0.05 ? new THREE.BoxGeometry(w, h, d) : chamferBox(w, h, d, Math.min(0.06, m * 0.16));
    this.add(set, g, color, { ...p, y: (p.y ?? 0) + h / 2 }, o);
  }
  /** A round post or drum standing on its base. */
  drum(set: SetId, color: string, r0: number, r1: number, h: number, p: Place = {}, o: Opts & { seg?: number; open?: boolean } = {}) {
    this.add(set, new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 14, 1, o.open), color, { ...p, y: (p.y ?? 0) + h / 2 }, o);
  }
  /** A scanned object, with its own colours. */
  thing(id: ThingId, p: Place = {}, tint = '#ffffff', shade = 0.8) {
    const g = thing(id).toNonIndexed(), n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(tint); g.computeBoundingBox(); const { min, max } = g.boundingBox!;
    for (let i = 0; i < n; i++) { const k = THREE.MathUtils.lerp(shade, 1.05, (g.attributes.position.getY(i) - min.y) / (max.y - min.y || 1)); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(this.parent.clone().multiply(mat4(p)));
    const list = this.sets.get('thing'); if (list) list.push(g); else this.sets.set('thing', [g]);
  }
  /** With `tile`, everything is split into squares of that many metres, so what is out of view costs nothing. */
  build(group: THREE.Group, tile = 0) {
    for (const [set, all] of this.sets) {
      const tiles = new Map<string, THREE.BufferGeometry[]>();
      for (const g of all) {
        const p = g.attributes.position, k = tile ? `${Math.floor(p.getX(0) / tile)},${Math.floor(p.getZ(0) / tile)}` : '', t = tiles.get(k);
        if (t) t.push(g); else tiles.set(k, [g]);
      }
      for (const list of tiles.values()) {
        const m = new THREE.Mesh(mergeGeometries(list), setMaterial(set));
        m.castShadow = m.receiveShadow = set !== 'glow';
        group.add(m);
      }
      all.forEach((g) => g.dispose());
    }
  }
}

/** Blown glass with something in it: dark at the heart, bright where the light comes through its edge. */
const glassMaterial = () => lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 }), 'glass', { emissive: '{ float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); totalEmissiveRadiance += vColor.rgb * (0.05 + 0.4 * edge * edge * edge); }' });
const mats = new Map<string, THREE.Material>();
export function setMaterial(set: SetId) {
  let m = mats.get(set);
  if (!m) {
    // Lamps and windows are several times brighter than white, so they bloom.
    m = set === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(2.6) }) : set === 'thing' ? thingMaterial() : set === 'glass' ? glassMaterial() : surfaceMaterial(set, { metal: set === 'iron' ? 0.82 : 0 });
    mats.set(set, m);
  }
  return m;
}
