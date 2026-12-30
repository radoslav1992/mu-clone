import * as THREE from 'three';
import { pathDistance, rng, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import { chamferBox, type Kit } from './kit';
import { brazier, carve, open, ruin, spots, type Stage } from './lands';
import { boulder, pebble, brokenColumn, instanced, join, rockMaterial, type Spot } from './nature';
import { tube, type V3 } from './sculpt';
import { bladeMaterial, blades } from './sea';
import { PEEK, lit } from './shading';
import { surfaceMaterial } from './surfaces';
import { fbm } from './textures';

/** Sunscar Wastes. */

const PALE: [string, string] = ['#f0dfc0', '#d8c09a'], GOLD = '#e0a83e', LAPIS = '#24508e';

/** A crescent of sand: a long back to the wind and a steep face in its lee. */
function dune() {
  const n = 28, m = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (i / n) * Math.PI * 2, t = j / m, x = Math.cos(a) * t * 4.1, z = Math.sin(a) * t * 3.2, u = x / 4.1, lee = u > 0.15 ? (u - 0.15) * 2.1 : (0.15 - u) * 0.62, h = Math.max(0, 1 - t * t) ** 1.5 * Math.max(0, 1 - lee * lee * 0.9); pos.push(x, h * 1.65 - 0.05 - t ** 6 * 0.12, z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A ribbed column of cactus with its arms up, and the spines that stand along its ribs. */
function cactus(seed: number, low: boolean, spines = false) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [], ribs = 11, seg = ribs * (low ? 2 : 4), steps = low ? 12 : 26, needles: number[] = [];
  const limb = (pts: V3[], w: number) => {
    const g = tube(pts, [w * 0.8, w * 0.97, w, w * 0.92, w * 0.3], { seg, steps }), p = g.attributes.position, q = g.attributes.normal, P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = ((i % (seg + 1)) / seg) * ribs, rib = Math.abs((u % 1) - 0.5) * 2, dip = (1 - rib ** 1.5) * w * 0.24, row = Math.floor(i / (seg + 1)); P.fromBufferAttribute(p, i); N.fromBufferAttribute(q, i);
      if (spines && rib > 0.99 && i % (seg + 1) < seg && row > 1 && row < steps) for (let k = 0; k < 5; k++) { const a = k * 1.257 + i, l = w * (0.2 + 0.1 * Math.sin(i * 3 + k)); T.set(N.x + Math.sin(a) * 0.75, N.y + Math.cos(a) * 0.75, N.z + Math.cos(a * 1.7) * 0.6).normalize().multiplyScalar(l).add(P); needles.push(P.x - N.z * 0.0035, P.y, P.z + N.x * 0.0035, P.x + N.z * 0.0035, P.y + 0.003, P.z - N.x * 0.0035, T.x, T.y, T.z); }
      p.setXYZ(i, P.x - N.x * dip, P.y - N.y * dip, P.z - N.z * dip);
    }
    g.computeVertexNormals(); parts.push(g);
  };
  const H = 2.5 + r() * 0.5; limb([[0, -0.1, 0], [0.02, H * 0.3, 0], [0, H * 0.6, 0.02], [0.02, H * 0.9, 0], [0.02, H, 0]], 0.27);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + r(), y = H * (0.34 + i * 0.12), c = Math.cos(a), s = Math.sin(a), h = 0.8 + r() * 0.5; limb([[c * 0.1, y, s * 0.1], [c * 0.46, y + 0.06, s * 0.46], [c * 0.62, y + 0.32, s * 0.62], [c * 0.62, y + h * 0.8, s * 0.62], [c * 0.62, y + h, s * 0.62]], 0.165); }
  if (!spines) return join(parts);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(needles, 3)); g.computeVertexNormals(); return join([g]);
}
const blooms = (seed: number) => { const r = rng(seed), H = 2.5 + r() * 0.5; return join(Array.from({ length: 6 }, (_, i) => new THREE.ConeGeometry(0.075, 0.12, 7, 1, true).rotateX(Math.PI).translate(Math.cos(i) * 0.14 * (i ? 1 : 0), H + 0.05 - (i ? 0.05 : 0), Math.sin(i) * 0.14))); };

/** A palm: a leaning, ringed trunk and a head of split leaves. */
function palmTrunk(seed: number) {
  const r = rng(seed), lean = 0.5 + r() * 0.5, at = (t: number): V3 => [t * t * lean, t * 4.6, t * t * lean * 0.3], parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) { const t = i / 15, a = at(t), b = at(t + 1 / 15), w = 0.2 - t * 0.08; parts.push(tube([a, b], [w * 0.88, w * 1.14], { seg: 9, steps: 1 })); }
  for (let i = 0; i < 5; i++) { const p = at(0.97), a = i * 1.26; parts.push(new THREE.SphereGeometry(0.1, 8, 6).translate(p[0] + Math.cos(a) * 0.16, p[1] - 0.1, p[2] + Math.sin(a) * 0.16)); }
  return join(parts);
}
function palmCrown(seed: number, low: boolean) {
  const r = rng(seed), lean = 0.5 + r() * 0.5, top: V3 = [lean, 4.6, lean * 0.3], pos: number[] = [], nor: number[] = [], n = low ? 10 : 15, m = low ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.3, up = 0.75 - (i / n) * 0.8, L = 2.0 + r() * 0.5, c = Math.cos(a), s = Math.sin(a), at = (t: number): V3 => [top[0] + c * L * t * (1 - 0.12 * t), top[1] + up * t * 1.5 - t * t * (1.35 + (1 - up) * 0.4), top[2] + s * L * t * (1 - 0.12 * t)];
    for (let j = 1; j < m; j++) { const t = j / m, p = at(t), q = at(t + 0.03), l = 0.8 * Math.sin((0.12 + t * 0.86) * Math.PI) ** 0.7 * (1 - t * 0.35); for (const e of [-1, 1]) { const tip: V3 = [p[0] - s * e * l * 0.82 + c * l * 0.55, p[1] - l * 0.34, p[2] + c * e * l * 0.82 + s * l * 0.55]; pos.push(...p, q[0] + c * 0.05, q[1], q[2] + s * 0.05, ...tip); for (let v = 0; v < 3; v++) nor.push(c * 0.25 - s * e * 0.25, 0.9, s * 0.25 + c * e * 0.25); } }
    for (let j = 0; j < m; j++) { const p = at(j / m), q = at((j + 1) / m), w = 0.035 * (1 - j / m) + 0.008; pos.push(p[0] - s * w, p[1], p[2] + c * w, p[0] + s * w, p[1], p[2] - c * w, ...q); for (let v = 0; v < 3; v++) nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
const palmLeaf = () => lit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'palm', {
  vPars: 'uniform float uTime;', fPars: 'uniform vec3 uHero;',
  vBegin: `{ vec3 o = vec3(0.0);
    #ifdef USE_INSTANCING
      o = instanceMatrix[3].xyz;
    #endif
    vec2 d = position.xz - vec2(0.7, 0.2); float k = dot(d, d); transformed.y += sin(uTime * 1.5 + o.x + d.x * 1.4 + d.y) * 0.035 * k; transformed.xz += vec2(sin(uTime * 0.9 + o.z), cos(uTime * 0.8 + o.x)) * 0.05 * (0.4 + k * 0.4); }`,
  normal: `normal = normalize(vNormal);
    ${PEEK}`,
  ao: 'reflectedLight.directDiffuse += diffuseColor.rgb * 0.16;',
});

/** A jackal in black stone, lying with its paws out and its ears up. */
const jackal = () => carve(0.036, 0.06, (c) => {
  c.ball(0, [0, 0.52, -0.1], [0.34, 0.4, 0.85]).ball(0, [0, 0.72, 0.62], [0.32, 0.44, 0.34]).limb(0, [0, 0.95, 0.66], [0, 1.52, 0.86], 0.24, 0.15).ball(0, [0, 1.66, 0.94], [0.17, 0.17, 0.21]).limb(0, [0, 1.62, 1.04], [0, 1.54, 1.52], 0.11, 0.06, { k: 0.04 });
  for (const s of [-1, 1]) c.limb(0, [s * 0.09, 1.76, 0.86], [s * 0.15, 2.22, 0.8], 0.075, 0.018, { k: 0.03 }).limb(0, [s * 0.22, 0.42, 0.62], [s * 0.23, 0.12, 0.86], 0.13, 0.1).limb(0, [s * 0.23, 0.11, 0.8], [s * 0.23, 0.1, 1.6], 0.1, 0.09, { k: 0.03 }).ball(0, [s * 0.32, 0.38, -0.62], [0.17, 0.36, 0.34]).limb(0, [s * 0.36, 0.1, -0.7], [s * 0.37, 0.1, -0.05], 0.1, 0.08);
  c.limb(0, [0, 0.4, -0.9], [0.06, 0.1, -1.4], 0.09, 0.06);
});

function obelisk(k: Kit, x: number, z: number, i: number) {
  k.at({ x, z, rz: i % 4 === 3 ? 0.07 : 0, ry: i % 4 === 3 ? 0.2 : 0 }, () => {
    k.box('sandstone', PALE[1], 1.7, 0.4, 1.7); k.box('sandstone', PALE[0], 1.35, 0.35, 1.35, { y: 0.4 });
    const h = i % 5 === 2 ? 3.4 : 6.4, w = 0.62, t = h === 6.4 ? 0.42 : 0.52;
    k.add('plaster', new THREE.CylinderGeometry(t * 1.414, w * 1.414, h, 4, 1).rotateY(Math.PI / 4), '#f0d2a0', { y: 0.75 + h / 2 });
    if (h > 4) { k.add('iron', new THREE.ConeGeometry(t * 1.414, 0.85, 4).rotateY(Math.PI / 4), GOLD, { y: 0.75 + h + 0.42 }); } else k.box('plaster', '#d8ba88', 0.95, 0.5, 0.85, { x: 0.15, y: 0.6 + h, rz: 0.3, ry: 0.2 });
    // Carved signs down the two faces that are seen.
    for (let j = 0; j < (h > 4 ? 8 : 4); j++) { const y = 1.3 + j * 0.66, d = w - ((y - 0.75) / h) * (w - t) + 0.012; for (const f of [0, 1]) k.at({ y, ry: f ? Math.PI / 2 : 0 }, () => { const g = (j * 3 + f + i) % 4; k.box('iron', '#5a3c1c', 0.36, 0.05, 0.03, { z: d }); if (g === 0) k.add('iron', new THREE.TorusGeometry(0.11, 0.03, 5, 14), '#5a3c1c', { y: 0.26, z: d }); else if (g === 1) for (const q of [-0.1, 0.1]) k.box('iron', '#5a3c1c', 0.05, 0.3, 0.03, { x: q, y: 0.12, z: d }); else if (g === 2) k.box('iron', '#5a3c1c', 0.24, 0.24, 0.03, { y: 0.12, z: d, rz: 0.785 }); else for (const q of [0.12, 0.24, 0.36]) k.box('iron', '#5a3c1c', 0.32 - q * 0.4, 0.05, 0.03, { y: q, z: d }); }); }
  });
}

/** The temple front: two sloping towers, a court of columns, and a door with the sun over it. */
function temple(k: Kit, w: number, d: number) {
  const front = d / 2, tower = 8.6;
  k.box('sandstone', PALE[1], w, 0.5, d); 
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 - tower / 2 + 0.2);
    for (let i = 0; i < 9; i++) k.box('sandstone', i % 2 ? PALE[0] : PALE[1], tower - i * 0.26, 1.02, 4.6 - i * 0.2, { x: cx, y: 0.4 + i, z: 0 });
    k.box('sandstone', PALE[0], tower - 1.7, 0.5, 3.5, { x: cx, y: 9.4 }); k.box('sandstone', PALE[1], tower - 1.1, 0.4, 3.9, { x: cx, y: 9.9 });
    // A king twice cut into the wall, and the flags before it.
    for (const q of [-1.9, 1.9]) { k.at({ x: cx + q, y: 0.9, z: front - 1.62 }, () => { k.box('sandstone', '#b8966a', 1.5, 0.5, 0.9); k.box('sandstone', PALE[0], 1.05, 1.5, 0.75, { y: 0.5 }); k.box('sandstone', PALE[0], 1.25, 1.5, 0.6, { y: 2.0, z: -0.1 }); k.add('sandstone', new THREE.SphereGeometry(0.42, 14, 10), PALE[0], { y: 4.0, z: 0 }); k.box('iron', LAPIS, 1.15, 0.9, 0.42, { y: 3.55, z: -0.2 }); k.box('iron', GOLD, 0.62, 0.12, 0.3, { y: 4.25, z: 0.18 }); for (const e of [-1, 1]) k.box('sandstone', PALE[0], 0.32, 1.3, 0.4, { x: e * 0.72, y: 2.1 }); k.box('sandstone', PALE[1], 1.1, 0.35, 0.95, { y: 2.0, z: 0.25 }); }); }
    k.box('cloth', '#8a2a1c', 1.1, 3.6, 0.06, { x: cx, y: 4.6, z: 1.92, rx: -0.05 }); k.box('cloth', GOLD, 1.1, 0.16, 0.08, { x: cx, y: 4.8, z: 1.96, rx: -0.05 }); k.box('iron', GOLD, 1.5, 0.1, 0.1, { x: cx, y: 8.15, z: 1.86 });
    for (const y of [2.6, 7.8]) k.box('iron', LAPIS, tower - 1.6, 0.22, 0.08, { x: cx, y, z: 2.18 - (y - 0.4) * 0.1 });
  }
  const gate = 5.4;
  for (const s of [-1, 1]) k.box('sandstone', PALE[0], 1.3, 6.2, 3.2, { x: s * (gate / 2 + 0.4), y: 0.4 });
  k.box('sandstone', PALE[1], gate + 2.4, 1.2, 3.4, { y: 6.4 }); k.box('sandstone', PALE[0], gate + 3, 0.5, 3.8, { y: 7.5 });
  k.box('rock', '#0c0804', gate - 0.4, 6, 0.3, { y: 0.4, z: -0.4 }, { shade: 1 }); k.box('glow', '#ff8a1c', 0.16, 5, 0.08, { x: 0, y: 0.6, z: -0.2 }, { shade: 0.6 });
  for (const s of [-1, 1]) k.box('sandstone', '#c8a878', (gate - 0.7) / 2, 5.8, 0.24, { x: s * (gate / 4), y: 0.4, z: 0.0, ry: s * 0.12 });
  k.at({ y: 7.0, z: 1.8 }, () => { k.add('glow', new THREE.CylinderGeometry(0.62, 0.62, 0.08, 28).rotateX(Math.PI / 2), '#ffa428'); k.add('iron', new THREE.TorusGeometry(0.72, 0.1, 8, 30), GOLD); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box('iron', i % 2 ? GOLD : LAPIS, 1.9 - i * 0.22, 0.13, 0.06, { x: s * (1.6 - i * 0.1), y: 0.2 - i * 0.15, z: -0.02, rz: s * (0.1 + i * 0.03) }); });
  for (const [i, y] of [[0, 0], [1, 0.16], [2, 0.32]] as const) k.box('sandstone', PALE[i % 2], gate + 3 - i * 0.5, 0.18, 1.4 - i * 0.4, { y, z: front + 0.3 - i * 0.2 });
}

export function sands(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(97);
  zone.boxes.forEach((b, i) => { if (b.prop === 'temple') k.at({ x: b.x, z: b.z }, () => temple(k, b.hw * 2, b.hd * 2)); else ruin(k, b, 'sandstone', PALE, i + 3); });
  fires.push({ x: 0, y: 3, z: -63, size: 0, power: 2, color: '#ffa030' });
  spots(zone, 'obelisk').forEach((c, i) => obelisk(k, c.x, c.z, i));
  for (const c of spots(zone, 'brazier')) { k.at({ x: c.x, z: c.z }, () => brazier(k, undefined, 'sandstone')); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1.2 }); }

  const loose = surfaceMaterial('sand', { vertexColors: false, tri: 0.12, gain: 0.94 }), hill = dune(), drifts: Spot[] = [], rim: Spot[] = [], mesas: Spot[] = [];
  const wind = 0.3, lie = (c: Spot): Spot => ({ ...c, rot: wind + (r() - 0.5) * 0.5, s: c.s * 0.95 });
  // Sand banks up against whatever stands still long enough.
  for (const b of zone.boxes) for (let i = 0; i < 4; i++) { const long = b.hw > b.hd, u = (r() * 2 - 1) * Math.max(b.hw, b.hd) * 0.9, v = (Math.min(b.hw, b.hd) + 0.1) * (i % 2 ? 1 : -1); if (b.prop === 'temple' && Math.abs(u) < 5) continue; drifts.push({ x: b.x + (long ? u : v), z: b.z + (long ? v : u), rot: wind + r(), s: 0.32 + r() * 0.25, y: -0.03 }); }
  for (const c of [...spots(zone, 'column'), ...spots(zone, 'obelisk'), ...spots(zone, 'rib')]) drifts.push({ x: c.x - 0.3, z: c.z + 0.2, rot: wind + r(), s: 0.2 + r() * 0.12, y: -0.02 });
  for (let i = 0; i < (low ? 90 : 150); i++) { const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 14), out = zone.half + 3 + r() * 13, [x, z] = [[along, -out - 3], [-out, along], [along, out + 3], [out + 3, along]][side]; if (Math.hypot(x, z - 66) < 9 || (z < -60 && Math.abs(x) < 20)) continue; if (i % 4) rim.push({ x, z, rot: wind + (r() - 0.5), s: 1.4 + r() * 1.5 }); else mesas.push({ x, z, rot: r() * 6, s: 2.2 + r() * 2.8, y: 0.2 }); }
  instanced(group, hill, loose, [...spots(zone, 'dune').map(lie), ...drifts, ...rim], '#ffffff', 111, true, 0.06);
  const stone = rockMaterial(0.36), rocks = spots(zone, 'rock');
  for (let v = 0; v < 2; v++) instanced(group, boulder(5 + v * 9, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.02 })), '#e8b078', 112 + v);
  instanced(group, boulder(41, low ? 4 : 7, 1.25), stone, mesas, '#d89a64', 114, false);
  const chips: Spot[] = []; for (let i = 0; i < (low ? 240 : 700); i++) { const c = rocks[i % rocks.length], a = r() * 6.283, d = 0.9 + r() * r() * 3.2; chips.push({ x: c.x + Math.cos(a) * d * c.s, z: c.z + Math.sin(a) * d * c.s, rot: a, s: 0.05 + r() * r() * 0.18, y: 0.01 }); }
  instanced(group, pebble(21, 0.6), stone, chips, '#e0ac78', 115, false);
  instanced(group, brokenColumn(), surfaceMaterial('sandstone', { vertexColors: false, tri: 0.34 }), spots(zone, 'column').map((c, i) => ({ ...c, tilt: i % 3 === 0 ? 0.18 : 0 })), '#f8e8cc', 116, true, 0.15);

  const plant = surfaceMaterial('cloth', { vertexColors: false, tri: 1.1, gain: 1.5, relief: 0.5 }), spiny = spots(zone, 'cactus');
  for (let v = 0; v < 2; v++) { const at = spiny.filter((_, i) => i % 2 === v); instanced(group, cactus(4 + v * 7, low), plant, at, ['#5c7348', '#6a7748'][v], 117 + v, true, 0.3); if (!low) instanced(group, cactus(4 + v * 7, low, true), surfaceMaterial('cloth', { vertexColors: false, tri: 1, gain: 1.4, side: THREE.DoubleSide }), at, '#e8dcb4', 117 + v, false, 0.3); instanced(group, blooms(4 + v * 7), surfaceMaterial('cloth', { vertexColors: false, tri: 1, gain: 2.4, side: THREE.DoubleSide }), v ? at : [], '#e0486a', 117 + v, false, 0.2); }
  const palms = spots(zone, 'palm'), leaf = palmLeaf(), trunk = surfaceMaterial('bark', { vertexColors: false, tri: 0.8, gain: 1.5 });
  for (let v = 0; v < 2; v++) { const at = palms.filter((_, i) => i % 2 === v); instanced(group, palmTrunk(8 + v * 5), trunk, at, '#c8a880', 120 + v, true, 0.2); instanced(group, palmCrown(8 + v * 5, low), leaf, at, ['#3c5a1e', '#4c5e20'][v], 120 + v, true, 0.2); }
  // Reeds and flowers around the water.
  const reeds: Spot[] = [], dry: Spot[] = [], patch = fbm(9, 71, 3);
  for (const p of zone.pools!) for (let i = 0; i < (low ? 70 : 150); i++) { const a = r() * 6.28, d = p.r + 0.1 + r() * r() * 3.4, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (pathDistance(zone, x, z) > 1.8) reeds.push({ x, z, rot: r() * 6, s: 0.5 + r() * 0.6 }); }
  for (let tries = 0; dry.length < (low ? 160 : 420) && tries < 9000; tries++) { const x = (r() * 2 - 1) * 72, z = (r() * 2 - 1) * 72; if (r() < (patch(x / 150 + 0.5, z / 150 + 0.5) - 0.5) * 5 && pathDistance(zone, x, z) > 2.4 && open(zone, x, z, 0.3) && zone.pools!.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 1)) dry.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.4 }); }
  instanced(group, blades(15, low ? 7 : 12, 1.5, 0.032, 0.26), bladeMaterial('reed', 0.8, 0.05), reeds, '#5c7a2a', 122, true, 0.4); instanced(group, blades(18, low ? 8 : 14, 0.6, 0.016, 0.42), bladeMaterial('dry', 2, 0.12), dry, '#b08a48', 123, false, 0.3);

  // What is left of something that swam here when this was sea.
  const ivory = surfaceMaterial('cloth', { vertexColors: false, tri: 0.5, gain: 1.7 }), ribs = spots(zone, 'rib');
  instanced(group, tube([[0, -0.4, 0], [0, 1.6, -0.5], [0, 3.4, 0.0], [0, 4.5, 1.5], [0, 4.7, 2.9]], [0.3, 0.27, 0.22, 0.14, 0.02], { seg: 9, steps: 18 }), ivory, ribs, '#f4e2b8', 124, true, 0.15);
  if (ribs.length) { const spine: Spot[] = []; for (let i = 0; i < 12; i++) spine.push({ x: 20 + i * 2.0, z: 0.6 - i * 0.38, rot: 0.2, s: 0.95 - Math.abs(i - 5) * 0.07, y: -0.12 }); instanced(group, join([new THREE.CylinderGeometry(0.32, 0.36, 0.95, 10).rotateZ(Math.PI / 2), ...[-1, 1].map((q) => chamferBox(0.36, 0.14, 0.7, 0.04).translate(0, 0.02, q * 0.5)), chamferBox(0.3, 0.42, 0.14, 0.03).translate(0, 0.32, 0)]), ivory, spine.filter((c) => Math.abs(c.x) < 70), '#e8d4a8', 125, true, 0.15); }

  const basalt = surfaceMaterial('rock', { vertexColors: false, tri: 0.8, gain: 0.2 }), guard = jackal();
  spots(zone, 'idol').forEach((c) => {
    k.at({ x: c.x, z: c.z, ry: c.rot }, () => { k.box('sandstone', PALE[1], 2.5, 0.4, 3.7); k.box('sandstone', PALE[0], 2.1, 1.0, 3.3, { y: 0.4 }); k.box('sandstone', PALE[1], 2.4, 0.22, 3.6, { y: 1.4 }); for (const e of [-1, 1]) k.box('iron', LAPIS, 0.05, 0.3, 2.8, { x: e * 1.06, y: 0.75 }); k.add('iron', new THREE.TorusGeometry(0.26, 0.075, 7, 20).rotateX(1.25), GOLD, { y: 1.62 + 1.28, z: 0.74 }); });
    const m = new THREE.Mesh(guard, basalt); m.position.set(c.x, 1.6, c.z); m.rotation.y = c.rot; m.castShadow = m.receiveShadow = true; group.add(m);
  });
  for (const p of zone.portals) gateFor(k, group, fires, 'sands', p, PALE[0], 'sandstone');
}
