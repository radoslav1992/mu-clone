import * as THREE from 'three';
import { pathDistance, rng, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import type { Kit } from './kit';
import { lathe, open, spots, type Stage } from './lands';
import { barkMaterial, boulder, broadleaf, crown, flowerMaterial, grassClump, grassMaterial, instanced, join, leafMaterial, rockMaterial, shrub, type Spot } from './nature';
import { PROP_KIT, anvil, barrel, crate, fence, lantern, sack, stall } from './props';
import { tube, type V3 } from './sculpt';
import { shafts } from './sea';
import { surfaceMaterial } from './surfaces';
import { leaf } from './wilds';

/** Elmhallow. The folk here never cut a living tree, so everything they own is bent, woven or borrowed. */

const PI = Math.PI, PALE = '#c9b48f', LAMP = '#ffc46a', GHOST = '#6dffb8';

/** An elm as wide as a house: roots like walls, limbs like trees, and a crown that weeps. */
function elder(seed: number, low: boolean) {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: [number, number, number, number][] = [[0.2, 7.1, -0.2, 2.0], [-1.3, 6.6, 0.9, 1.5], [1.2, 6.7, -1.1, 1.5]];
  wood.push(tube([[0, -0.2, 0], [0.05, 0.9, 0], [0.16, 2.2, 0.05], [0.05, 3.7, -0.08], [0.2, 5.2, -0.1]], [1.62, 1.28, 1.05, 1.0, 0.45], { seg: low ? 12 : 18, steps: low ? 8 : 14 }));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + (r() - 0.5) * 0.4, c = Math.cos(a), s = Math.sin(a), out = 2.2 + r() * 0.9, w = 0.36 + r() * 0.16, b = a + (r() - 0.5) * 0.7;
    // Buttress roots, and ribs of old growth running up out of them.
    wood.push(tube([[c * 0.85, 3.2 + r(), s * 0.85], [c * 1.05, 1.5, s * 1.05], [c * 1.45, 0.45, s * 1.45], [Math.cos(b) * out, -0.12, Math.sin(b) * out]], [0.14, w * 0.95, w, 0.07], { seg: low ? 5 : 8, steps: low ? 7 : 11 }));
    if (i % 3 === 0) wood.push(tube([[Math.cos(b) * 1.5, 0.3, Math.sin(b) * 1.5], [Math.cos(b + 0.5) * 2.1, 0.16, Math.sin(b + 0.5) * 2.1], [Math.cos(b + 0.7) * 2.8, -0.08, Math.sin(b + 0.7) * 2.8]], [0.2, 0.15, 0.04], { seg: 6, steps: 6 }));
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + r() * 0.5, c = Math.cos(a), s = Math.sin(a), out = 3.0 + r() * 0.9, y = 5.4 + r() * 0.8, from = 3.5 + (i % 3) * 0.55, elbow: V3 = [c * out * 0.5, from + 1.25, s * out * 0.5];
    wood.push(tube([[c * 0.4, from, s * 0.4], elbow, [c * out, y, s * out]], [0.4, 0.26, 0.07], { seg: low ? 6 : 8, steps: low ? 6 : 9 }));
    blobs.push([c * out, y + 0.2, s * out, 1.25 + r() * 0.35], [c * (out + 0.7), y - 0.95, s * (out + 0.7), 0.72 + r() * 0.25]);
    if (i % 2) { const b = a + 0.5; wood.push(tube([elbow, [Math.cos(b) * out * 0.8, y + 0.2, Math.sin(b) * out * 0.8]], [0.2, 0.05], { seg: 5, steps: 4 })); blobs.push([Math.cos(b) * out * 0.8, y + 0.5, Math.sin(b) * out * 0.8, 1.05]); }
  }
  return { leaves: crown(r, blobs, low ? 9 : 16, 1.5, new THREE.Vector3(0, 4.6, 0)), trunk: join(wood) };
}

const stump = () => {
  const list: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.42, 0.55, 0.62, 14, 3).translate(0, 0.3, 0)], p = list[0].attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.2, c = Math.cos(a), s = Math.sin(a); list.push(tube([[c * 0.4, 0.34, s * 0.4], [c * 0.62, 0.1, s * 0.62], [c * (0.9 + (i % 2) * 0.25), -0.06, s * 0.95]], [0.13, 0.1, 0.02], { seg: 5, steps: 4 })); }
  list[0].computeVertexNormals();
  return join(list);
};

/** Caps as wide as a table. The light under them is the only lamp some corners of the forest have. */
function toadstools(k: Kit, c: { x: number; z: number; rot: number; s: number }, fires: Stage['fires']) {
  const r = rng(Math.round(c.x * 31 + c.z * 7) + 5000), hue = r() < 0.72;
  k.at({ x: c.x, z: c.z, ry: c.rot, sx: c.s, sy: c.s, sz: c.s }, () => {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + r(), d = i ? 0.5 + r() * 0.4 : 0, h = i ? 0.3 + r() * 0.35 : 0.95, w = i ? 0.18 + r() * 0.12 : 0.46, x = Math.cos(a) * d, z = Math.sin(a) * d, bend = (r() - 0.5) * 0.2;
      k.add('cloth', tube([[x, -0.03, z], [x + bend, h * 0.5, z], [x + bend * 0.7, h, z]], [w * 0.3, w * 0.2, w * 0.17], { seg: 8, steps: 5 }), '#d8d0b4', {}, { shade: 0.6 });
      k.add('cloth', lathe([[0.0, 0.44], [0.4, 0.36], [0.78, 0.14], [1.0, -0.08], [0.94, -0.12], [0.86, -0.06]], 18), hue ? '#2f7a6c' : '#a8442c', { x: x + bend * 0.7, y: h, z, sx: w, sy: w, sz: w, rx: (r() - 0.5) * 0.2 }, { shade: 0.6 });
      k.add('glow', lathe([[0.86, -0.06], [0.2, 0.0]], 18), hue ? '#1f8a62' : '#a8541c', { x: x + bend * 0.7, y: h, z, sx: w, sy: w, sz: w }, { shade: 1 });
      for (let j = 0; j < 7; j++) { const q = j * 2.4, e = 0.28 + (j / 7) * 0.5; k.add('glow', new THREE.SphereGeometry(0.075 - e * 0.03, 6, 4), hue ? '#4dffb0' : '#ffc88a', { x: x + bend * 0.7 + Math.cos(q) * e * w, y: h + w * (0.42 - e * e * 0.46), z: z + Math.sin(q) * e * w, sx: w * 2, sy: w * 0.9, sz: w * 2 }, { shade: 0.4 }); }
    }
  });
  fires.push({ x: c.x, y: 0.7, z: c.z, size: 0, power: 0.9 * c.s, color: hue ? GHOST : '#ffb060' });
}

/** A stone somebody stood on end, with a line of writing nobody can read any more. */
function menhir(k: Kit, c: { x: number; z: number; rot: number; s: number }, i: number) {
  k.at({ x: c.x, z: c.z, ry: PI / 4 + (i % 2 ? 0.2 : -0.15), rz: ((i * 7) % 5 - 2) * 0.03, sx: c.s, sy: c.s, sz: c.s }, () => {
    k.add('rock', boulder(140 + i, 3, 0.9).scale(0.62, 2.0, 0.4), '#d4d8cc', { y: 1.15 });
    for (let j = 0; j < 5; j++) { const y = 2.35 - j * 0.42, w = 0.13; k.add('glow', new THREE.TorusGeometry(w, 0.02, 4, 12, PI * (0.8 + ((i + j) % 3) * 0.5)), '#2fc27c', { y, z: 0.37 - Math.abs(y - 1.2) * 0.05, rz: j * 1.7 + i }, { shade: 1 }); if (j % 2) k.box('glow', '#2fc27c', 0.024, 0.3, 0.03, { y: y - 0.16, z: 0.38 - Math.abs(y - 1.2) * 0.05 }, { shade: 1 }); }
  });
}

/** A roof held up by four trees that are still growing. */
function bower(k: Kit, w: number, d: number, h: number, posts: Spot[], at: { x: number; z: number }) {
  k.drum('flag', '#c8cabc', Math.max(w, d) * 0.76, Math.max(w, d) * 0.72, 0.16, { sx: w > d ? 1 : w / d, sz: w > d ? d / w : 1 }, { seg: 26 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * w) / 2, z = (sz * d) / 2;
    k.add('bark', tube([[x * 1.04, -0.1, z * 1.04], [x, h * 0.35, z * 0.97], [x * 0.93, h * 0.75, z * 0.95], [x * 0.98, h + 0.5, z], [x * 1.12, h + 1.5, z * 1.1]], [0.3, 0.19, 0.17, 0.15, 0.05], { seg: 9, steps: 12 }), PALE);
    k.add('bark', tube([[x * 0.94, h * 0.72, z * 0.95], [x * 0.7, h * 0.98, z * 0.92], [x * 0.3, h * 1.12, z * 0.9]], [0.11, 0.09, 0.05], { seg: 6, steps: 7 }), PALE); k.add('bark', tube([[x * 0.94, h * 0.72, z * 0.95], [x * 0.93, h * 0.96, z * 0.62], [x * 0.92, h * 1.05, z * 0.2]], [0.1, 0.08, 0.04], { seg: 6, steps: 7 }), PALE);
    posts.push({ x: at.x + x * 1.12, y: h + 1.0, z: at.z + z * 1.1, rot: sx + sz * 2, s: 0.95 });
  }
  // Shingles laid in curved courses, lifted at the ends like the keel of a boat.
  const rows = 7, run = d / 2 + 0.75, rise = 1.75, cols = 9;
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
    const t = i / rows, z = s * run * (1 - t), y = h + rise * t ** 0.8 - 0.05, a = Math.atan2(rise * ((t + 1 / rows) ** 0.8 - t ** 0.8), run / rows);
    for (let j = 0; j < cols; j++) { const u = ((j + 0.5) / cols) * 2 - 1; k.box('roof', ['#a9b884', '#93a86e', '#b8c08e'][(i * 5 + j * 3) % 3], (w + 1.5) / cols + 0.02, 0.1, run / rows + 0.24, { x: (u * (w + 1.5)) / 2, y: y + Math.abs(u) ** 3 * 0.75, z, rx: s * a, rz: u * Math.abs(u) * 0.28 }, { shade: 0.85, up: [2, s < 0 ? 1 : -1] }); }
  }
  k.add('wood', tube([[-w / 2 - 1.35, h + rise + 1.75, 0], [-w / 2 - 0.9, h + rise + 0.85, 0], [-w * 0.25, h + rise + 0.12, 0], [w * 0.25, h + rise + 0.12, 0], [w / 2 + 0.9, h + rise + 0.85, 0], [w / 2 + 1.35, h + rise + 1.75, 0]], [0.04, 0.13, 0.15, 0.15, 0.13, 0.04], { seg: 7, steps: 22 }), '#b89a74');
}

function smithy(k: Kit, fires: Stage['fires'], at: { x: number; z: number }, posts: Spot[]) {
  bower(k, 6.6, 5.4, 3.2, posts, at);
  // The hearth is a boulder that split, and has been kept warm ever since.
  k.add('rock', boulder(31, 4, 0.8).scale(1.6, 1.15, 1.2), '#b8bcae', { x: -1.4, y: 0.55, z: -1.1 }); k.add('rock', boulder(32, 3, 0.8).scale(0.8, 1.7, 0.9), '#a8ac9e', { x: -2.6, y: 0.9, z: -1.5 }); k.add('rock', boulder(33, 3, 0.8).scale(0.7, 1.5, 0.8), '#b0b4a6', { x: -0.4, y: 0.8, z: -1.9 });
  for (let i = 0; i < 20; i++) k.add('glow', new THREE.IcosahedronGeometry(0.15, 0), ['#ff3a08', '#ff6a18', '#ffa440'][i % 3], { x: -1.35 + Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), y: 1.62 + (i % 3) * 0.03, z: -1.0 + Math.sin(i * 2.4) * 0.11 * Math.sqrt(i), rx: i, ry: i }, { shade: 0.2 });
  fires.push({ x: at.x - 1.35, y: 1.6, z: at.z - 1, size: 1.1, power: 1.7 });
  k.at({ x: 1.7, z: 0.3, ry: 0.5 }, () => anvil(k));
  k.box('wood', '#b89a74', 2.6, 0.1, 0.75, { x: 1.9, y: 0.9, z: -1.9 }); for (const x of [0.8, 3.0]) k.box('wood', '#8f7862', 0.14, 0.9, 0.6, { x, z: -1.9 });
  for (let i = 0; i < 5; i++) k.box('iron', i % 2 ? '#c8ccd6' : '#a8b0b8', 0.09, 0.02, 0.9 + (i % 3) * 0.2, { x: 1.0 + i * 0.42, y: 1.0, z: -1.9, ry: 0.2 - i * 0.08 });
  k.box('wood', '#a58c74', 0.12, 2.0, 0.12, { x: -2.9, z: 1.4 }); k.box('wood', '#a58c74', 0.12, 2.0, 0.12, { x: -2.9, z: 2.6 }); for (const y of [0.8, 1.7]) k.box('wood', '#a58c74', 0.1, 0.1, 1.4, { x: -2.9, y, z: 2.0 });
  for (let i = 0; i < 4; i++) k.add('wood', tube([[-2.75, 0.45, 1.55 + i * 0.3], [-2.55, 1.2, 1.55 + i * 0.3], [-2.75, 1.95, 1.55 + i * 0.3]], [0.012, 0.03, 0.012], { seg: 5, steps: 8 }), '#8a5a2e');
  barrel(k, { x: 2.7, z: 1.9 }); barrel(k, { x: -2.9, z: 0.2 }, 0.85);
}

/** The vault is a barrow with a very good door. */
function barrow(k: Kit, fires: Stage['fires'], at: { x: number; z: number }) {
  k.add('turf', new THREE.SphereGeometry(1, 30, 14, 0, PI * 2, 0, PI / 2).scale(3.5, 3.4, 3.9), '#9ab070', { x: -0.35, y: -0.05 }, { shade: 0.62 });
  for (let i = 0; i < 26; i++) { const a = i * 0.2417, c = Math.cos(a), s = Math.sin(a); if (c > 0.72) continue; k.add('rock', boulder(200 + (i % 5), 2, 0.7).scale(0.55, 0.42, 0.45), i % 2 ? '#c0c4b4' : '#a8ac9c', { x: -0.35 + c * 3.55, y: 0.16, z: s * 3.95, ry: i }); }
  k.box('flag', '#d4d2c4', 1.7, 3.1, 3.9, { x: 2.2 }); k.box('flag', '#c0bfb0', 2.0, 0.34, 4.3, { x: 2.2, y: 3.05 }); k.box('turf', '#9ab070', 1.9, 0.2, 4.1, { x: 2.15, y: 3.38 });
  for (const z of [-2.0, 2.0]) { k.add('rock', boulder(210 + Math.round(z), 3, 0.9).scale(0.5, 1.95, 0.5), '#ccd0c0', { x: 3.0, y: 1.2, z }); }
  k.at({ x: 3.06, y: 1.5, rz: -PI / 2 }, () => {
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; k.box('flag', i % 2 ? '#dedccc' : '#bcbaa8', 0.5, 0.26, 0.42, { x: Math.cos(a) * 1.34, z: Math.sin(a) * 1.34, ry: -a }); }
    k.add('wood', new THREE.CylinderGeometry(1.2, 1.2, 0.16, 32), '#4f7a4a', { y: 0.06 }); k.add('iron', new THREE.TorusGeometry(1.12, 0.05, 6, 36).rotateX(PI / 2), '#c8a45a', { y: 0.15 });
    for (const z of [-0.5, 0.5]) k.add('iron', tube([[-0.2, 0.17, z * 1.9], [-0.1, 0.17, z * 1.2], [0, 0.17, z * 0.3]], [0.05, 0.045, 0.02], { seg: 5, steps: 6 }), '#c8a45a');
    k.add('iron', new THREE.SphereGeometry(0.15, 12, 9), '#e0c07a', { y: 0.18 }); for (let i = 0; i < 12; i++) { const a = i * 0.5236; k.add('iron', new THREE.SphereGeometry(0.045, 6, 5), '#c8a45a', { x: Math.cos(a) * 0.9, y: 0.15, z: Math.sin(a) * 0.9 }); }
  });
  for (const z of [-1.75, 1.75]) lantern(k, fires, at.x + 3.55, 2.2, at.z + z);
}

export function grove(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(83), bark = barkMaterial(), foliage = leafMaterial(), of = (p: Zone['circles'][number]['prop']) => spots(zone, p);
  for (const c of zone.circles) if (c.prop === 'lamp' || c.prop === 'crate' || c.prop === 'cart') { k.at({ x: c.x, z: c.z, ry: c.rot }, () => PROP_KIT[c.prop]!(k, c)); if (c.prop === 'lamp') lantern(k, fires, c.x + Math.cos(c.rot) * 0.55, 2.42, c.z - Math.sin(c.rot) * 0.55); }
  const posts: Spot[] = [];
  for (const b of zone.boxes) {
    if (b.prop === 'forge') k.at({ x: b.x, z: b.z }, () => smithy(k, fires, b, posts));
    else if (b.prop === 'vault') { k.at({ x: b.x, z: b.z }, () => barrow(k, fires, b)); }
    else if (b.prop === 'stall') {
      k.at({ x: b.x, z: b.z }, () => {
        stall(k, ['#dcd2a4', '#56803f']);
        // Arrows by the bundle, and herbs hung up to dry.
        for (let i = 0; i < 3; i++) k.at({ x: -0.9 - i * 0.42, y: 1.1, z: 1.55, ry: 0.4 + i * 0.3 }, () => { for (let j = 0; j < 7; j++) k.add('wood', new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5).rotateX(PI / 2), '#c8a870', { x: Math.cos(j * 2.4) * 0.045, y: 0.05 + Math.sin(j * 2.4) * 0.045 }); k.box('cloth', '#e8dcc0', 0.15, 0.13, 0.16, { y: 0, z: -0.34 }); });
        for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) k.add('cloth', leaf(0.42, 0.09, 0.1), ['#7a9a4a', '#a8a05a', '#5f7a3a', '#8a5a7a'][(i + j) % 4], { x: -3 + i, y: 2.72, z: 1.86, rx: PI - 0.25 + (j % 3) * 0.22, ry: j * 1.05 }, { shade: 1 });
      });
      for (const x of [-3.4, 3.4]) lantern(k, fires, b.x + x, 2.4, b.z + 1.95);
    } else if (b.prop === 'fence') k.at({ x: b.x, z: b.z }, () => fence(k, b, 7));
  }
  instanced(group, crown(rng(12), [[0, 0, 0, 0.7], [0.5, 0.1, 0.3, 0.45], [-0.4, 0.15, -0.3, 0.45]], low ? 8 : 14, 0.8, new THREE.Vector3(0, -0.6, 0)), foliage, posts, '#e8ffc8', 80);
  // Lights strung from the great elm to the lamps, as they are on the last night of summer and every other night.
  const lamps = of('lamp'), home = zone.circles[0], bulbs = low ? 9 : 13;
  lamps.slice(0, 4).forEach((l, i) => {
    const a: V3 = [home.x + Math.sign(l.x - home.x) * 1.0, 4.6, home.z + Math.sign(l.z - home.z) * 0.9], b: V3 = [l.x, 3.1, l.z], at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * 1.05, a[2] + (b[2] - a[2]) * t];
    k.add('wood', tube([at(0), at(0.25), at(0.5), at(0.75), at(1)], [0.018], { seg: 4, steps: 16 }), '#5a4a38');
    for (let j = 1; j < bulbs; j++) { const p = at(j / bulbs); k.add('glow', new THREE.SphereGeometry(0.07, 8, 6), (i + j) % 4 ? '#ffae48' : '#7dffa8', { x: p[0], y: p[1] - 0.1, z: p[2], sy: 1.35 }, { shade: 0.7 }); }
    const m = at(0.5); fires.push({ x: m[0], y: 2.2, z: m[2], size: 0, power: 0.7, color: LAMP });
  });
  // A hollow at the foot of the elm with candles in it. Whoever leaves the forest leaves one.
  k.at({ x: home.x, z: home.z, ry: PI / 4 }, () => {
    k.add('rock', new THREE.SphereGeometry(0.62, 16, 12), '#0c0a08', { y: 0.95, z: 1.42, sy: 1.5, sz: 0.5 }, { shade: 1 });
    for (let i = 0; i < 12; i++) { const a = -0.5 + (i / 11) * (PI + 1); k.add('bark', new THREE.SphereGeometry(0.17, 8, 6), PALE, { x: Math.cos(a) * 0.66, y: 0.95 + Math.sin(a) * 0.98, z: 1.62, sy: 1.5 }); }
    for (let i = 0; i < 15; i++) { const x = (i / 14 - 0.5) * 2.4, h = 0.14 + ((i * 7) % 5) * 0.055, z = 2.05 + ((i * 3) % 4) * 0.13 - Math.abs(x) * 0.25; k.add('cloth', new THREE.CylinderGeometry(0.045, 0.055, h, 7).translate(0, h / 2, 0), '#f0e6cc', { x, z }); k.add('glow', new THREE.SphereGeometry(0.032, 6, 5), '#ffb040', { x, y: h + 0.05, z, sy: 2 }); }
  });
  fires.push({ x: home.x + 1.7, y: 0.8, z: home.z + 1.7, size: 0, power: 1.4, color: LAMP });

  for (let v = 0; v < 2; v++) { const t = elder(300 + v * 11, low), at = of('elder').filter((_, i) => i % 2 === v); instanced(group, t.leaves, foliage, at, ['#e4f8c4', '#f4f0b8'][v], 41 + v, true, 0.2); instanced(group, t.trunk, bark, at, '#d0c4ac', 41 + v, true, 0.2); }
  const oaks = of('oak'); for (let v = 0; v < 3; v++) { const t = broadleaf(61 + v * 9, low), at = oaks.filter((_, i) => i % 3 === v); instanced(group, t.leaves, foliage, at, ['#d4eeb0', '#e8f4b4', '#f8dca0'][v], 51 + v, true, 0.3); instanced(group, t.trunk, bark, at, '#c4bca4', 51 + v); }
  const hill = zone.boxes.find((b) => b.prop === 'vault')!, tufts: Spot[] = [];
  for (let i = 0; i < (low ? 130 : 260); i++) { const a = r() * 6.283, u = Math.sqrt(r()) * 0.93, x = Math.cos(a) * u * 3.5, z = Math.sin(a) * u * 3.9; if (x < 1.3) tufts.push({ x: hill.x - 0.35 + x, y: Math.sqrt(1 - u * u) * 3.4 - 0.16, z: hill.z + z, rot: r() * 6, s: 0.65 + r() * 0.4 }); }
  instanced(group, grassClump(), grassMaterial(1.35), tufts, '#a8cc70', 65, false, 0.35);
  // The forest goes on past where anyone may walk.
  const rim: Spot[] = [], gateAt = zone.portals[0];
  for (let i = 0; i < (low ? 110 : 190); i++) { const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 10), out = zone.half + 1.5 + r() * 10, [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side]; if (Math.hypot(x - gateAt.x, z - gateAt.z) > 10) rim.push({ x, z, rot: r() * 6, s: 1.3 + r() * 0.8 }); }
  const wild = broadleaf(90, true); instanced(group, wild.leaves, foliage, rim, '#b8d49a', 57, false, 0.35); instanced(group, wild.trunk, bark, rim, '#a89c88', 57, false);
  instanced(group, shrub(6, low), foliage, of('bush'), '#d0eca8', 58, true, 0.35);
  const cut = of('stump'); instanced(group, stump(), bark, cut, '#c4b498', 59); instanced(group, new THREE.CylinderGeometry(0.41, 0.41, 0.03, 16).translate(0, 0.62, 0), surfaceMaterial('wood', { vertexColors: false, tri: 0.7 }), cut, '#e8d0a0', 59);
  const rocks = of('rock'); for (let v = 0; v < 2; v++) instanced(group, boulder(5 + v * 8, low ? 4 : 7), rockMaterial(0.42), rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.1 })), '#aeb4a4', 60 + v);
  for (const c of of('toadstool')) toadstools(k, c, fires);
  of('menhir').forEach((c, i) => { menhir(k, c, i); fires.push({ x: c.x, y: 1, z: c.z, size: 0, power: 0.5, color: GHOST }); });
  // A slab in the middle of the ring, for whatever used to be laid on it.
  const [lx, lz] = zone.lord!.at[0]; k.at({ x: lx, z: lz }, () => { k.drum('rock', '#b8bcae', 2.5, 2.4, 0.14, {}, { seg: 9 }); });

  // Undergrowth: flowers on the verges, ferns where it is dark.
  const bloom: Spot[] = [], fern: Spot[] = [], dry = (x: number, z: number, d: number) => zone.pools!.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + d);
  for (let t = 0; t < 9000 && (bloom.length < (low ? 420 : 900) || fern.length < (low ? 500 : 1300)); t++) {
    const x = (r() * 2 - 1) * 72, z = (r() * 2 - 1) * 72, p = pathDistance(zone, x, z);
    if (p < 2.6 || !dry(x, z, 0.4) || !open(zone, x, z, 0.3)) continue;
    if (p < 6.5 && bloom.length < (low ? 420 : 900)) bloom.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.35 }); else if (p > 4.5 && fern.length < (low ? 500 : 1300)) fern.push({ x, z, rot: r() * 6, s: 0.8 + r() * 0.7 });
  }
  instanced(group, grassClump(), flowerMaterial(), bloom, '#ffffff', 62, false, 0.3); instanced(group, grassClump(), grassMaterial(1.5), fern, '#a4d878', 63, false, 0.5);
  // Reeds and lily pads by the water.
  const reeds: Spot[] = []; for (const c of zone.pools!) { for (let i = 0; i < c.r * 11; i++) { const a = r() * 6.283, d = c.r + (r() - 0.35) * 0.9; reeds.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, rot: r() * 6, s: 0.75 + r() * 0.65 }); }
    for (let i = 0; i < c.r * 3; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (c.r - 1), w = 0.2 + r() * 0.18; k.add('cloth', new THREE.CircleGeometry(w, 12, 0.4, 5.7).rotateX(-PI / 2), i % 2 ? '#5f8a44' : '#7a9a4c', { x: c.x + Math.cos(a) * d, y: 0.03, z: c.z + Math.sin(a) * d, ry: r() * 6 }, { shade: 1 }); if (i % 5 === 0) for (let j = 0; j < 7; j++) k.add('cloth', leaf(0.2, 0.1, -0.5), '#f4dcec', { x: c.x + Math.cos(a) * d, y: 0.04, z: c.z + Math.sin(a) * d, ry: j * 0.9, rx: 0.75 }, { shade: 1 }); } }
  instanced(group, grassClump(), grassMaterial(1.3), reeds, '#c8d890', 64, false, 0.4);
  sack(k, 51.8, 27.6, 0.9); crate(k, 0.8, { x: 57.8, z: 28.4, ry: 0.3 });
  gateFor(k, group, fires, 'grove', gateAt, '#d4d8c4', 'flag');
  group.add(shafts(low ? 12 : 22, [0.42, 0.38, 0.18]));
}
