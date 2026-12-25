import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../shared/world';
import { chamferBox, mat4 } from './kit';
import { tube } from './sculpt';
import { lit } from './shading';
import { surfaceMaterial } from './surfaces';
import { tex } from './textures';

const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
export const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(flat));

/** A bare, wind-bent tree: every limb is one curved, tapering tube. */
export function deadTree(seed: number, low: boolean) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [from.clone()], d = dir.clone(), n = depth > 1 ? 5 : 4;
    for (let i = 1; i < n; i++) {
      d.x += (r() - 0.5) * 0.62; d.z += (r() - 0.5) * 0.62; d.y += (r() - 0.42) * 0.4;
      d.normalize();
      pts.push(pts[i - 1].clone().addScaledVector(d, len / (n - 1)));
    }
    parts.push(tube(pts, depth === 3 ? [rad * 1.75, rad * 1.08, rad * 0.9, rad * 0.74, rad * 0.5] : [rad, rad * 0.8, rad * 0.55, rad * 0.16], { seg: [3, 4, 6, 9][depth], steps: [3, 4, 6, 8][depth] }));
    if (!depth) return;
    const kids = depth === 3 ? 5 : depth === 2 ? 4 : low ? 2 : 3;
    for (let i = 0; i < kids; i++) {
      const at = depth === 3 ? 0.42 + (i / kids) * 0.58 : 0.3 + (i / kids) * 0.7, k = at * (n - 1), a = Math.min(n - 2, Math.floor(k));
      const p = pts[a].clone().lerp(pts[a + 1], k - a), turn = i * 2.4 + r() * 1.4 + seed, spread = 0.75 + r() * 0.6;
      const q = dir.clone().multiplyScalar(0.75).add(new THREE.Vector3(Math.cos(turn) * spread, 0.12 + r() * 0.45, Math.sin(turn) * spread)).normalize();
      grow(p, q, len * (0.5 + r() * 0.28) * (1.15 - at * 0.35), rad * (depth === 3 ? 0.46 : 0.5), depth - 1);
    }
  };
  grow(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3((r() - 0.5) * 0.35, 1, (r() - 0.5) * 0.35).normalize(), 3.3, 0.19, 3);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.5, l = 0.75 + r() * 0.5, c = Math.cos(a), s = Math.sin(a);
    parts.push(tube([[c * 0.1, 0.42, s * 0.1], [c * 0.3, 0.13, s * 0.3], [c * l, -0.06, s * l]], [0.13, 0.095, 0.02], { seg: 5, steps: 4 }));
  }
  return join(parts);
}

/** Whorls of drooping boughs on a straight trunk. */
export function conifer(seed: number, low: boolean) {
  const r = rng(seed), cards: THREE.BufferGeometry[] = [], tiers = low ? 6 : 8;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1), y = 0.95 + k * 4.0, reach = 2.0 * (1 - k * 0.80) * (0.9 + r() * 0.2), n = t > tiers - 3 ? 5 : low ? 6 : 7;
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(reach * 0.95, reach, 2, 3), p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv;
      const a = (i / n) * 6.283 + t * 0.9 + r() * 0.4, tilt = 0.55 - k * 0.15 + r() * 0.2;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v), out = uv.getY(v) * reach, drop = -out * tilt - out * out * 0.09 / reach - Math.abs(x) * 0.34;
        p.setXYZ(v, x, drop, out * 0.86);
        // Normals lean outward and up, so the whole tree shades as one soft mass.
        const m = new THREE.Vector3(x * 0.5, 0.85, out * 0.55 + 0.25).normalize();
        nn.setXYZ(v, m.x, m.y, m.z);
      }
      cards.push(g.applyMatrix4(mat4({ y: y + r() * 0.15, ry: a })));
    }
  }
  const top = new THREE.PlaneGeometry(0.5, 1.1).translate(0, 5.0, 0);
  return { boughs: join([...cards, top, top.clone().rotateY(1.57)]), trunk: tube([[0, -0.1, 0], [0.02, 1.2, 0], [0, 5.1, 0]], [0.24, 0.16, 0.03], { seg: 7, steps: 4 }) };
}

/** A boulder: a sphere split along random planes, then weathered. */
export function boulder(seed: number, detail: number, tall = 0.72) {
  const g0 = new THREE.IcosahedronGeometry(1, detail);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0, 1e-4), p = g.attributes.position, r = rng(seed), v = new THREE.Vector3();
  const cuts = Array.from({ length: 13 }, () => ({ n: new THREE.Vector3(r() * 2 - 1, r() * 1.7 - 0.6, r() * 2 - 1).normalize(), d: 0.60 + r() * 0.3 }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const c of cuts) { const e = v.dot(c.n) - c.d; if (e > 0) v.addScaledVector(c.n, -e * 0.93); }
    v.multiplyScalar(1 + Math.sin(v.x * 7 + seed) * Math.cos(v.z * 6.1 - seed) * 0.035 + Math.sin(v.y * 13 + v.x * 9) * 0.018);
    p.setXYZ(i, v.x, v.y * tall, v.z);
  }
  g.computeVertexNormals();
  return flat(g);
}

export function headstone(kind: number) {
  const slab = (s: THREE.Shape, depth: number) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 8 }); return g.translate(0, 0, -depth / 2); };
  const s = new THREE.Shape(), base = chamferBox(1.05, 0.2, 0.5, 0.05).translate(0, 0.08, 0);
  if (kind === 0) { s.moveTo(-0.36, 0); s.lineTo(-0.36, 0.78); s.absarc(0, 0.78, 0.36, Math.PI, 0, true); s.lineTo(0.36, 0); return join([slab(s, 0.14), base]); }
  if (kind === 1) { for (const [x, y] of [[-0.1, 0], [-0.1, 0.72], [-0.38, 0.72], [-0.38, 0.93], [-0.1, 0.93], [-0.1, 1.28], [0.1, 1.28], [0.1, 0.93], [0.38, 0.93], [0.38, 0.72], [0.1, 0.72], [0.1, 0]]) s.lineTo(x, y); return join([slab(s, 0.15), base]); }
  s.moveTo(-0.4, 0); s.lineTo(-0.38, 0.62); s.lineTo(-0.14, 0.74); s.lineTo(0.02, 0.58); s.lineTo(0.2, 0.68); s.lineTo(0.38, 0.44); s.lineTo(0.4, 0);
  return join([slab(s, 0.16), base]);
}

/** A fluted column snapped off part-way up. */
export function brokenColumn() {
  const h = 3.7, seg = 32, g = new THREE.CylinderGeometry(0.5, 0.56, h, seg, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), top = y > h / 2 - 0.01, rad = Math.hypot(x, z);
    const f = rad > 0.1 ? 1 - 0.055 * (0.5 + 0.5 * Math.cos(a * 16)) : 1;
    p.setXYZ(i, x * f, top ? y - 0.35 - Math.sin(a * 2 + 1) * 0.3 - Math.cos(a * 5) * 0.12 : y, z * f);
  }
  g.computeVertexNormals();
  return join([g.translate(0, h / 2 + 0.42, 0), chamferBox(1.5, 0.26, 1.5, 0.05).translate(0, 0.13, 0), new THREE.TorusGeometry(0.56, 0.1, 7, 24).rotateX(Math.PI / 2).translate(0, 0.36, 0)]);
}

export interface Spot { x: number; z: number; rot: number; s: number; y?: number; tilt?: number }

export function instanced(group: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, items: Spot[], tint: string, seed: number, shadow = true, spread = 0.4) {
  // Split into squares, so everything outside the view or the shadow map costs nothing.
  const tiles = new Map<string, Spot[]>(), r = rng(seed), c = new THREE.Color(), size = 26;
  for (const it of items) {
    const k = `${Math.floor(it.x / size)},${Math.floor(it.z / size)}`, t = tiles.get(k);
    if (t) t.push(it); else tiles.set(k, [it]);
  }
  for (const list of tiles.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => {
      mesh.setMatrixAt(i, mat4({ x: it.x, y: it.y ?? 0, z: it.z, ry: it.rot, rz: it.tilt ?? 0, sx: it.s, sy: it.s * (0.9 + r() * 0.25), sz: it.s }));
      mesh.setColorAt(i, c.set(tint).multiplyScalar(1 - spread / 2 + r() * spread));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

/** Leaves and grass: cut-out cards lit from above on both sides, swaying in the wind. */
function foliage(map: THREE.Texture, key: string, cut: number, sway: string, through: number) {
  return lit(new THREE.MeshLambertMaterial({ map, alphaTest: cut, side: THREE.DoubleSide }), key, {
    vPars: 'uniform float uTime;',
    vBegin: `{
      #ifdef USE_INSTANCING
        vec3 o = instanceMatrix[3].xyz;
      #else
        vec3 o = vec3(0.0);
      #endif
      float g = 0.6 + 0.4 * sin(uTime * 0.7 + o.x * 0.13 + o.z * 0.09); ${sway} }`,
    normal: 'normal = normalize(vNormal);',
    // A little moonlight passes through thin leaves.
    ao: `reflectedLight.directDiffuse += diffuseColor.rgb * ${through.toFixed(2)};`,
  });
}
export const grassMaterial = () => foliage(tex.grass(), 'grass', 0.4, 'float b = uv.y * uv.y; transformed.x += sin(uTime * 2.1 + o.x * 0.8 + o.z * 0.6) * 0.09 * b * g; transformed.z += cos(uTime * 1.7 + o.z * 0.9) * 0.06 * b * g;', 0.05);
export const boughMaterial = () => foliage(tex.bough(), 'bough', 0.42, 'float b = uv.y * 0.6 + position.y * 0.05; transformed.y += sin(uTime * 1.3 + position.x * 2.0 + o.x + position.z) * 0.05 * b * g; transformed.x += sin(uTime * 0.8 + o.z) * 0.012 * position.y * g;', 0.03);
export const barkMaterial = () => surfaceMaterial('bark', { vertexColors: false, relief: 1.2 });
export const rockMaterial = (scale: number) => surfaceMaterial('rock', { vertexColors: false, tri: scale, relief: 1.2 });

/** Three crossed cards. Normals point up so clumps blend into the ground. */
export function grassClump() {
  const g = join([0, 1.05, 2.1].map((a) => new THREE.PlaneGeometry(1, 0.8).translate(0, 0.38, 0.05).rotateY(a))), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
