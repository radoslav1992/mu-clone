import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { pathDistance, rng, type Zone, type ZoneId } from '../../shared/world';
import { chamferBox, mat4 } from './kit';
import { tube } from './sculpt';
import { lit, peek } from './shading';
import { edgeWarp } from './ground';
import { surfaceMaterial } from './surfaces';
import { tex } from './textures';
import { coarse, thing, thingMaterial, type ThingId } from './things';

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
  // Roots leave the trunk as buttresses and are gone into the ground a pace away.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.5, l = 0.62 + r() * 0.35, c = Math.cos(a), s = Math.sin(a), t = a + (r() - 0.5) * 0.7;
    parts.push(tube([[c * 0.07, 0.62, s * 0.07], [c * 0.2, 0.2, s * 0.2], [c * 0.38, 0.015, s * 0.38], [Math.cos(t) * l, -0.16, Math.sin(t) * l]], [0.15, 0.125, 0.085, 0.04], { seg: 7, steps: 6 }));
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

/** Cards of leaves over a rounded mass. Normals point away from its heart, so it shades as one volume. */
export function crown(r: () => number, blobs: [x: number, y: number, z: number, r: number][], per: number, size: number, heart: THREE.Vector3) {
  const cards: THREE.BufferGeometry[] = [], n = new THREE.Vector3(), q = new THREE.Vector3();
  for (const [x, y, z, rad] of blobs) for (let i = 0; i < per; i++) {
    const u = 1 - ((i + 0.5) / per) * 1.55, a = i * 2.4 + r(), w = Math.sqrt(Math.max(0, 1 - u * u)), s = size * (0.8 + r() * 0.45);
    q.set(x + Math.cos(a) * w * rad, y + u * rad * 0.82, z + Math.sin(a) * w * rad);
    const g = new THREE.PlaneGeometry(s, s, 1, 1).applyMatrix4(mat4({ x: q.x, y: q.y, z: q.z, ry: Math.PI / 2 - a + (r() - 0.5) * 1.3, rx: -Math.asin(Math.max(-1, Math.min(1, u))) * 0.8 + (r() - 0.5) * 0.7, rz: r() * 6 }));
    const p = g.attributes.position, nn = g.attributes.normal;
    for (let v = 0; v < p.count; v++) { n.fromBufferAttribute(p, v).sub(heart).normalize(); n.y += 0.28; n.normalize(); nn.setXYZ(v, n.x, n.y, n.z); }
    cards.push(g);
  }
  return join(cards);
}

/** An old broad-leafed tree: a short leaning trunk under a wide, lumpy crown. */
export function broadleaf(seed: number, low: boolean) {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: [number, number, number, number][] = [[0.1, 4.5, 0, 1.1]];
  const lean = (r() - 0.5) * 0.5, fork: [number, number, number] = [lean, 2.1, (r() - 0.5) * 0.4];
  wood.push(tube([[0, -0.1, 0], [lean * 0.2, 0.7, 0], [lean * 0.7, 1.5, fork[2] * 0.5], fork], [0.36, 0.25, 0.22, 0.2], { seg: 9, steps: 7 }));
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.5, c = Math.cos(a), s = Math.sin(a), out = 1.2 + r() * 0.45, y = 3.25 + r() * 0.85;
    blobs.push([c * out, y, s * out, 0.82 + r() * 0.3]);
    wood.push(tube([fork, [fork[0] + c * out * 0.5, 2.7, fork[2] + s * out * 0.5], [c * out, y, s * out]], [0.15, 0.1, 0.03], { seg: 5, steps: 4 }));
    wood.push(tube([[c * 0.12, 0.4, s * 0.12], [c * 0.38, 0.12, s * 0.38], [c * (0.8 + r() * 0.4), -0.06, s * 0.9]], [0.15, 0.11, 0.02], { seg: 5, steps: 4 }));
  }
  return { leaves: crown(r, blobs, low ? 9 : 15, 1.05, new THREE.Vector3(0, 3.1, 0)), trunk: join(wood) };
}
export const shrub = (seed: number, low: boolean) => crown(rng(seed), [[0, 0.42, 0, 0.5], [0.34, 0.3, 0.2, 0.34], [-0.3, 0.32, -0.16, 0.36]], low ? 7 : 12, 0.55, new THREE.Vector3(0, 0.1, 0));

/** Six-sided shafts of ice, bursting from one root. */
export function iceCluster(seed: number) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const h = i ? 0.55 + r() * 0.95 : 2.1, w = i ? 0.13 + r() * 0.13 : 0.3, a = i * 2.4 + r(), t = i ? 0.35 + r() * 0.5 : 0.08, tip = h * 0.22;
    const g = join([new THREE.CylinderGeometry(w, w * 0.82, h, 6, 1, true).translate(0, h / 2, 0), new THREE.ConeGeometry(w, tip, 6, 1, true).translate(0, h + tip / 2, 0)]);
    g.computeVertexNormals();
    parts.push(g.applyMatrix4(mat4({ x: Math.cos(a) * (i ? 0.26 : 0), z: Math.sin(a) * (i ? 0.26 : 0), y: -0.1, rz: -Math.cos(a) * t, rx: Math.sin(a) * t, ry: 0 })));
  }
  return join(parts);
}
export const iceMaterial = (color = '#5b94b4', heart = [0.03, 0.15, 0.25]) => lit(new THREE.MeshStandardMaterial({ color, roughness: 0.14, metalness: 0 }), 'ice', {
  uniforms: { uHeart: { value: new THREE.Vector3(...heart) } }, fPars: 'uniform vec3 uHeart;',
  // Light gathers at the edges and in cloudy veins inside.
  emissive: `{ float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), vein = texture2D(uNoise, vWorldP.xy * 0.45 + vWorldP.z * 0.3).b;
    totalEmissiveRadiance += uHeart * (0.35 + 1.5 * edge * edge + 0.9 * smoothstep(0.55, 0.85, vein)); }`,
});

const STONES: ThingId[] = ['moon_rock_02', 'moon_rock_04', 'rock_07', 'boulder_01', 'moon_rock_06', 'stone_01', 'namaqualand_boulder_05'];
/** A scanned stone, turned and stretched to about one metre each way. Pebbles, of which there are thousands, are a sphere split along random planes. */
/** Loose stones, a hand to a head across: scans again, with few corners since there are so many. */
export const pebble = (seed: number, tall = 0.72) => { const g = coarse(boulder(seed, 5, 1), 0.36); g.computeBoundingBox(); const h = g.boundingBox!.getSize(new THREE.Vector3()); return flat(g.scale(1.8 / h.x, (1.8 * tall) / h.y, 1.8 / h.z)); };
export function boulder(seed: number, detail: number, tall = 0.72) {
  if (detail > 1) {
    const g = thing(STONES[Math.abs(seed * 3 + (seed >> 3)) % STONES.length]).clone().rotateY(seed * 1.7); g.deleteAttribute('uv'); g.computeBoundingBox(); const { min, max } = g.boundingBox!, h = max.clone().sub(min).multiplyScalar(0.5), c = min.clone().add(h);
    g.translate(-c.x, -c.y, -c.z).scale(0.94 / h.x, (0.94 * tall) / h.y, 0.94 / h.z); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g;
  }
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

/** Scanned objects, many times over, in the colours they were found in. */
export function strewn(group: THREE.Group, id: ThingId, items: Spot[], tint = '#ffffff', seed = 1, shadow = true) {
  if (!items.length) return; const g = thing(id).clone(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); instanced(group, g, thingMaterial(), items, tint, seed, shadow, 0.3);
}
/** What lies about under trees: logs, branches, ferns and stumps, off the paths and never where anything else stands. */
export function litter(group: THREE.Group, zone: Zone, near: Spot[], list: [id: ThingId, n: number, size: number, tint?: string][], seed: number, free: (x: number, z: number, r: number) => boolean) {
  const r = rng(seed), used: Spot[] = [];
  for (const [id, n, size, tint] of list) {
    const got: Spot[] = []; for (let t = 0; t < n * 14 && got.length < n; t++) {
      const c = near[Math.floor(r() * near.length)], a = r() * 6.283, d = 1.1 + r() * 2.6, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (pathDistance(zone, x, z) < 3 || !free(x, z, 0.35) || used.some((u) => Math.hypot(u.x - x, u.z - z) < 1.3)) continue;
      const it = { x, z, rot: r() * 6.283, s: size * (0.75 + r() * 0.5), y: -0.03 }; got.push(it); used.push(it);
    }
    strewn(group, id, got, tint, seed + size * 10);
  }
}

/** Leaves and grass: cut-out cards lit from above on both sides, swaying in the wind. */
function foliage(map: THREE.Texture, key: string, cut: number, sway: string, through: number, gain = 1) {
  return lit(new THREE.MeshLambertMaterial({ map, color: new THREE.Color().setScalar(gain), alphaTest: cut, side: THREE.DoubleSide }), key, {
    vPars: 'uniform float uTime;', fPars: 'uniform vec3 uHero;',
    vBegin: `{
      #ifdef USE_INSTANCING
        vec3 o = instanceMatrix[3].xyz;
      #else
        vec3 o = vec3(0.0);
      #endif
      float g = 0.6 + 0.4 * sin(uTime * 0.7 + o.x * 0.13 + o.z * 0.09); ${sway} }`,
    normal: `normal = normalize(vNormal);
      #ifdef USE_FOG
        // A dithered window, so a crown never hides whoever stands behind it.
        ${peek(key === 'leaf' ? 4.4 : 2.1)}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.365, 0.43), uSnow * ${key === 'grass' ? '0.2' : 'smoothstep(0.40, 0.62, texture2D(uNoise, vWorldP.xz * 0.42 + vWorldP.y * 0.23).r + float(gl_FrontFacing) * 0.12)'});
      #endif`,
    // A little moonlight passes through thin leaves.
    ao: `reflectedLight.directDiffuse += diffuseColor.rgb * ${through.toFixed(2)};`,
  });
}
export const grassMaterial = (gain = 1) => foliage(tex.grass(), 'grass', 0.4, 'float b = uv.y * uv.y; transformed.x += sin(uTime * 2.1 + o.x * 0.8 + o.z * 0.6) * 0.09 * b * g; transformed.z += cos(uTime * 1.7 + o.z * 0.9) * 0.06 * b * g;', 0.05, gain);
/** Dry blades that catch the light on both sides, and never the snow. */
export const strawMaterial = () => lit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'straw', { normal: 'normal = normalize(viewMatrix[1].xyz);' });
export const flowerMaterial = () => foliage(tex.flowers(), 'grass', 0.4, 'float b = uv.y * uv.y; transformed.x += sin(uTime * 2.1 + o.x * 0.8 + o.z * 0.6) * 0.09 * b * g; transformed.z += cos(uTime * 1.7 + o.z * 0.9) * 0.06 * b * g;', 0.05, 1.25);
export const boughMaterial = () => foliage(tex.bough(), 'bough', 0.42, 'float b = uv.y * 0.6 + position.y * 0.05; transformed.y += sin(uTime * 1.3 + position.x * 2.0 + o.x + position.z) * 0.05 * b * g; transformed.x += sin(uTime * 0.8 + o.z) * 0.012 * position.y * g;', 0.03);
export const leafMaterial = () => foliage(tex.leaves(), 'leaf', 0.45, 'float b = 0.35 + position.y * 0.14; transformed.x += sin(uTime * 1.1 + position.y * 1.7 + o.x + position.z * 2.0) * 0.045 * b * g; transformed.y += sin(uTime * 1.6 + position.x * 2.3 + o.z) * 0.035 * b * g;', 0.07);
export const barkMaterial = () => surfaceMaterial('bark', { vertexColors: false, relief: 1.2 });
export const rockMaterial = (scale: number) => surfaceMaterial('rock', { vertexColors: false, tri: scale, relief: 1.2 });

interface Lawn { root: string; tip: string; tall: number; /** Share of the open ground it covers. */ cover: number }
const LAWN: Partial<Record<ZoneId, Lawn>> = {
  haven: { root: '#3d4d30', tip: '#6c7f52', tall: 0.36, cover: 1 },
  grove: { root: '#34482a', tip: '#6f9048', tall: 0.44, cover: 1 },
  ashen: { root: '#4c4834', tip: '#8f8462', tall: 0.4, cover: 0.62 },
};
/**
 * A carpet of swaying grass. The same few thousand cards wrap around whoever the camera follows, and each
 * one looks up what lies beneath it, so paths, floors and doorsteps stay bare and any zone costs the same.
 */
export function lawn(id: ZoneId, low: boolean) {
  const f = LAWN[id];
  if (!f) return null;
  const span = 38, side = low ? 72 : 122, n = side * side, r = rng(19), at = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) at.set([((i % side) + r()) / side, (Math.floor(i / side) + r()) / side, 0.785 + (r() - 0.5) * 0.9, r()], i * 4);
  // In no particular order, so drawing only the first half still covers the whole field.
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = at.slice(i * 4, i * 4 + 4); at.copyWithin(i * 4, j * 4, j * 4 + 4); at.set(t, j * 4); }
  // The camera never turns, so every card can face it, leaning back a little to show its full height.
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(card.index);
  g.setAttribute('position', card.attributes.position); g.setAttribute('normal', card.attributes.normal); g.setAttribute('uv', card.attributes.uv);
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(at, 4));
  g.instanceCount = n;
  g.userData.full = n;
  const m = lit(new THREE.MeshLambertMaterial({ map: tex.lawn(), alphaTest: 0.42, side: THREE.DoubleSide }), 'lawn', {
    uniforms: { uRoot: { value: new THREE.Color(f.root) }, uTip: { value: new THREE.Color(f.tip) }, uLawn: { value: new THREE.Vector4(f.tall, f.cover, edgeWarp(id), low ? 1.05 : 0.86) } },
    vPars: 'attribute vec4 aSpot; uniform sampler2D uMask, uNoise; uniform float uMaskExt, uTime; uniform vec3 uHero; uniform vec4 uLawn; varying float vShade; varying float vDry;',
    vBegin: `{
      // The view reaches further up the screen than down it, so the carpet sits a little beyond the hero.
      vec2 from = uHero.xz - vec2(${(span / 2 + 3.5).toFixed(1)}), wp = from + mod(aSpot.xy * ${span.toFixed(1)} - from, ${span.toFixed(1)});
      vec4 gm = texture2D(uMask, wp / uMaskExt + 0.5), mac = texture2D(uNoise, wp * 0.017), mid = texture2D(uNoise, wp * 0.083 + 0.31);
      float path = texture2D(uMask, (wp + (texture2D(uNoise, wp * 0.11).rg - 0.5) * uLawn.z) / uMaskExt + 0.5).r;
      vec2 rim = min(wp - from, from + ${span.toFixed(1)} - wp);
      float grow = smoothstep(0.47, 0.30, path + (mid.r - 0.5) * 0.25) * smoothstep(0.30, 0.62, gm.b) * (1.0 - smoothstep(0.1, 0.4, gm.a)) * smoothstep(0.0, 2.0, min(rim.x, rim.y));
      grow *= smoothstep(0.0, 0.14, uLawn.y - mac.g * 0.9 + (mid.b - 0.5) * 0.5 + 0.2 * step(1.0, uLawn.y));
      float s = grow * (0.62 + 0.62 * aSpot.w) * (0.8 + 0.5 * mid.g), c = cos(aSpot.z), d = sin(aSpot.z);
      // Towards the edge of a meadow the strips shrink to single tufts, so that no straight line shows.
      vec3 q = position * vec3(uLawn.w * mix(0.22, 1.0, smoothstep(0.12, 0.85, grow)), uLawn.x * s, uLawn.w) * step(0.12, grow);
      q.z = -q.y * 0.42; transformed = vec3(q.x * c + q.z * d, q.y, q.z * c - q.x * d);
      // Gusts cross the field as broad waves, with a shiver on top.
      float gust = sin(wp.x * 0.22 + wp.y * 0.16 - uTime * 1.25) * 0.5 + 0.5, sway = position.y * position.y * s;
      transformed.xz += sway * (vec2(0.13, 0.07) * gust + vec2(sin(uTime * 2.7 + wp.x * 1.9), cos(uTime * 2.3 + wp.y * 1.7)) * 0.028) + wp;
      vShade = mix(0.72, 1.24, gm.g) * mix(0.80, 1.20, mid.g) * mix(0.86, 1.14, mac.b) * (0.86 + 0.28 * aSpot.w) * mix(0.55, 1.0, gm.b); vDry = smoothstep(0.50, 0.72, mid.b * 0.6 + mac.r * 0.5);
    }`,
    fPars: 'uniform vec3 uRoot, uTip; varying float vShade; varying float vDry;',
    map: `vec4 blade = texture2D(map, vMapUv); blade.a *= smoothstep(0.0, 0.03 + 0.3 * pow(fract(sin(floor(vMapUv.x * 26.0) * 12.9898) * 43758.5453), 2.0), vMapUv.y); diffuseColor *= vec4(blade.rgb * 1.5, blade.a);
      diffuseColor.rgb *= mix(uRoot, uTip * mix(vec3(1.0), vec3(1.14, 0.96, 0.70), vDry), smoothstep(0.05, 0.9, vMapUv.y)) * vShade;`,
    normal: 'normal = normalize(viewMatrix[1].xyz);',
    ao: 'reflectedLight.directDiffuse *= mix(0.74, 1.06, vMapUv.y); reflectedLight.indirectDiffuse *= mix(0.72, 1.05, vMapUv.y);',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Three crossed cards. Normals point up so clumps blend into the ground. */
/** A tussock of dry grass, blade by blade, for places where it stands alone and is seen against bare ground. */
export function tussock(seed: number, blades = 22) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4 + r() * 0.6, k = Math.sqrt(i / blades), l = 0.62 + r() * 0.42 - k * 0.2, c = Math.cos(a), s = Math.sin(a), w = 0.013 + r() * 0.007, lean = 0.12 + k * 0.62 + r() * 0.14, at = (t: number): [number, number, number] => { const o = 0.02 + k * 0.05 + lean * l * t * t; return [c * o, l * t * (1 - lean * 0.38 * t) - 0.02, s * o]; }, rows = [0, 0.4, 0.75].map((t) => ({ p: at(t), w: w * (1 - t * 0.55) })), tip = at(1);
    const v = (q: (typeof rows)[0], e: number) => [q.p[0] - s * q.w * e, q.p[1], q.p[2] + c * q.w * e];
    for (let j = 0; j < 2; j++) pos.push(...v(rows[j], -1), ...v(rows[j], 1), ...v(rows[j + 1], -1), ...v(rows[j], 1), ...v(rows[j + 1], 1), ...v(rows[j + 1], -1)); pos.push(...v(rows[2], -1), ...v(rows[2], 1), ...tip);
    for (let j = 0; j < 15; j++) nor.push(c * 0.35, 0.88, s * 0.35);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return flat(g);
}
export function grassClump() {
  // Blades draw together at the foot, so a clump grows out of one spot and shows no straight edge.
  const g = join([0, 1.05, 2.1].map((a) => { const q = new THREE.PlaneGeometry(1, 0.8, 4, 2).translate(0, 0.37, 0), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.max(0, Math.min(1, (p.getY(i) + 0.03) / 0.8)), x = p.getX(i); p.setX(i, x * (0.3 + 0.85 * t ** 0.75)); p.setY(i, p.getY(i) - Math.abs(x) * 0.16 * t); p.setZ(i, 0.05 * t); } return q.rotateY(a); })), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
