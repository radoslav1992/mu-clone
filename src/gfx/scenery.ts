import * as THREE from 'three';
import { ZONES, pathDistance, rng, type Circle, type PropKind, type Zone, type ZoneId } from '../../shared/world';
import type { Particles } from './fx';
import { birds, flames, ground, lava, leaves, mist, sky, snowfall, water } from './ground';
import { Kit, mat4 } from './kit';
import { heroGeometry, outfit } from './models';
import { barkMaterial, boughMaterial, boulder, broadleaf, brokenColumn, conifer, deadTree, flowerMaterial, grassClump, grassMaterial, headstone, iceCluster, iceMaterial, instanced, join, lawn, leafMaterial, rockMaterial, shrub, type Spot } from './nature';
import { posed } from './rig';
import { tube } from './sculpt';
import { bakeBounce, lit, sharedTime, world, type Fire } from './shading';
import { surfaceMaterial } from './surfaces';
import { fbm, tex } from './textures';

export interface Mood { /** The sun is up: fires throw less light, and leaves drift instead of fireflies. */ day?: boolean; fog: string; near: number; far: number; hemi: [string, string, number]; key: [string, number]; fire: string; mist: [string, number]; sky: [string, string, string]; env: [sky: string, ground: string, moon: string, fire: string] }
/** The plaza as the title and hero screens show it, long after dark. */
export const NIGHT: Mood = { fog: '#101722', near: 26, far: 68, hemi: ['#8fb0c8', '#46472e', 1.05], key: ['#d2e4ee', 3.3], fire: '#ff8a32', mist: ['#1c2834', 0.22], sky: ['#141a2c', '#05070f', '#c9d8ff'], env: ['#2c3a64', '#2a1c14', '#a8c0ff', '#ff8a3a'] };
export const MOODS: Record<ZoneId, Mood> = {
  // A hazy, late afternoon.
  haven: { day: true, fog: '#454a42', near: 17, far: 46, hemi: ['#aebfce', '#565340', 1.4], key: ['#ffe9cc', 3.7], fire: '#ff9a48', mist: ['#82826f', 0.1], sky: ['#141a2c', '#05070f', '#c9d8ff'], env: ['#7f8ea2', '#4a402a', '#fff0d2', '#a8683a'] },
  ashen: { fog: '#1a2224', near: 19, far: 48, hemi: ['#8aa2b2', '#3a3426', 1.15], key: ['#c8d4e0', 3.9], fire: '#ff8226', mist: ['#26333a', 0.46], sky: ['#1a2328', '#070a0d', '#c4d6e6'], env: ['#33464e', '#1e1a12', '#bcd4ec', '#c8783a'] },
  rime: { fog: '#6d7f94', near: 18, far: 50, hemi: ['#9db6d6', '#76879a', 1.15], key: ['#f0ecf0', 3.2], fire: '#ff8a32', mist: ['#4c6078', 0.42], sky: ['#33445a', '#0c1422', '#eaf2ff'], env: ['#5a7896', '#76899e', '#e4efff', '#ffb070'] },
  spire: { fog: '#1a0607', near: 24, far: 68, hemi: ['#a0626c', '#5a1a10', 0.8], key: ['#ffc0b0', 2.6], fire: '#ff4a26', mist: ['#2c0a0a', 0.3], sky: ['#2a080a', '#0c0204', '#ff9a84'], env: ['#4a161a', '#5a1608', '#ff9a88', '#ff4a1a'] },
};

const glass = '#ffa53c';
const dim = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

/** Two slated slopes over plastered gable ends. The ridge runs along z. */
function gable(k: Kit, w: number, h: number, d: number, y: number, over = 0.45) {
  const tri = new THREE.Shape();
  tri.moveTo(-0.5, 0); tri.lineTo(0.5, 0); tri.lineTo(0, 1);
  k.add('plaster', new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5), '#cdbfa8', { y, sx: w, sy: h * 0.96, sz: d });
  const run = w / 2 + over, len = Math.hypot(run, h * (run / (w / 2))), a = Math.atan2(h, w / 2);
  for (const s of [-1, 1] as const) {
    const cx = (s * run) / 2, cy = y + h - (h * (run / (w / 2))) / 2;
    k.box('roof', '#f2e6e2', len, 0.13, d + 0.9, { x: cx, y: cy, rz: -s * a }, { shade: 0.8, up: [0, s < 0 ? 1 : -1] });
    // Rafters and bargeboards under the overhang.
    for (const z of [-1, 1]) k.box('wood', '#8f7a66', len, 0.24, 0.12, { x: cx, y: cy - 0.16, z: z * (d / 2 + 0.38), rz: -s * a });
    for (let z = -d / 2 + 0.5; z < d / 2; z += 0.9) k.box('wood', '#7a6654', len, 0.12, 0.12, { x: cx, y: cy - 0.14, z, rz: -s * a });
  }
  k.box('roof', '#c9b4b0', 0.36, 0.16, d + 0.96, { y: y + h - 0.02 });
  for (const z of [-1, 1]) { k.box('wood', '#8f7a66', 0.16, h * 0.8, 0.12, { y, z: z * (d / 2 + 0.05) }); k.box('wood', '#8f7a66', w * 0.5, 0.15, 0.12, { y: y + h * 0.4, z: z * (d / 2 + 0.05) }); }
}

function windowPane(k: Kit, lit: boolean, w = 0.72, h = 0.95) {
  if (lit) k.box('glow', glass, w, h, 0.04, { z: -0.03 }, { shade: 0.35 });
  else k.box('iron', '#1b2230', w, h, 0.04, { z: -0.03 });
  for (const x of [-1, 1]) k.box('wood', '#7d6a58', 0.1, h + 0.2, 0.14, { x: x * (w / 2 + 0.03), y: -0.1 });
  k.box('wood', '#7d6a58', w + 0.3, 0.12, 0.2, { y: h }); k.box('brick', '#d8cfc4', w + 0.42, 0.13, 0.26, { y: -0.16 });
  for (const x of [-w / 6, w / 6]) k.box('iron', '#4a4440', 0.03, h, 0.03, { x });
  for (const y of [0.33, 0.66]) k.box('iron', '#4a4440', w, 0.03, 0.03, { y: y * h });
  // Shutters, folded back.
  for (const x of [-1, 1]) k.box('wood', '#6a5a50', w * 0.5, h, 0.06, { x: x * (w * 0.8), z: 0.03, ry: x * 0.12 });
}

function house(k: Kit, w: number, d: number, h: number, seed: number) {
  const r = rng(seed), wall = h * 0.62, lower = wall * 0.52, W = w + 0.34, D = d + 0.34, beam = '#8a7360';
  k.box('brick', '#c9bfb4', w + 0.16, 0.45, d + 0.16);
  k.box('brick', '#e6dccf', w, lower, d);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 4; i++) k.box('brick', '#f4ebdf', i % 2 ? 0.62 : 0.42, lower / 4 - 0.02, i % 2 ? 0.42 : 0.62, { x: x * (w / 2 - 0.16), y: (i * lower) / 4, z: z * (d / 2 - 0.16) });
  // The timbered upper floor juts out over the street.
  k.box('plaster', ['#e8dcc6', '#d2c6b4', '#e0cbb0'][seed % 3], W - 0.12, wall - lower, D - 0.12, { y: lower });
  for (const y of [lower - 0.02, wall - 0.22]) { for (const z of [-1, 1]) k.box('wood', beam, W + 0.1, 0.24, 0.22, { y, z: (z * D) / 2 }); for (const x of [-1, 1]) k.box('wood', beam, 0.22, 0.24, D + 0.1, { y, x: (x * W) / 2 }); }
  for (let x = -W / 2 + 0.4; x < W / 2; x += 0.8) k.box('wood', '#6d5a4a', 0.14, 0.16, 0.5, { x, y: lower - 0.18, z: d / 2 + 0.02 });
  for (const f of [-0.5, -0.17, 0.17, 0.5]) { for (const z of [-1, 1]) k.box('wood', beam, 0.2, wall - lower, 0.18, { x: f * W, y: lower, z: (z * D) / 2 }); for (const x of [-1, 1]) k.box('wood', beam, 0.18, wall - lower, 0.2, { x: (x * W) / 2, y: lower, z: f * D }); }
  const span = wall - lower - 0.2;
  // Braces lean inside their panel: both ends stop at the beams.
  const brace = (across: number) => { const len = Math.hypot(span, across) - 0.12; return { len, y: lower + 0.1 + (span - len) / 2, a: Math.atan2(across, span) }; }, bx = brace(W * 0.3), bz = brace(D * 0.3);
  for (const s of [-1, 1]) { k.box('wood', beam, 0.15, bx.len, 0.13, { x: s * W * 0.335, y: bx.y, z: D / 2, rz: s * bx.a }); k.box('wood', beam, 0.13, bz.len, 0.15, { x: W / 2, y: bz.y, z: s * D * 0.335, rx: -s * bz.a }); }
  k.at({ y: lower + 0.34, z: D / 2 + 0.05 }, () => windowPane(k, r() < 0.85, Math.min(0.95, W * 0.2), 0.9));
  k.at({ x: W / 2 + 0.05, y: lower + 0.34, ry: Math.PI / 2 }, () => windowPane(k, r() < 0.7, Math.min(0.95, D * 0.2), 0.9));
  for (const s of [-1, 1]) k.at({ x: s * w * 0.32, y: 0.75, z: d / 2 + 0.03 }, () => windowPane(k, r() < 0.6, 0.62, 0.72));
  // Door under a stone arch, with a step and a lantern.
  k.at({ z: d / 2 }, () => {
    k.box('wood', '#8d6f58', 1.02, 1.95, 0.14, { z: 0.02 });
    for (const y of [0.4, 1.35]) k.box('iron', '#5a5450', 0.98, 0.09, 0.05, { y, z: 0.1 });
    k.add('iron', new THREE.TorusGeometry(0.07, 0.018, 6, 12), '#8a7a5a', { x: 0.32, y: 0.95, z: 0.13 });
    for (const x of [-1, 1]) k.box('brick', '#efe6da', 0.28, 1.8, 0.34, { x: x * 0.65 });
    for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * Math.PI; k.box('brick', '#efe6da', 0.42, 0.3, 0.34, { x: Math.cos(a) * 0.66, y: 1.74 + Math.sin(a) * 0.4, rz: a - Math.PI / 2 }); }
    k.box('flag', '#d8d0c6', 1.6, 0.16, 0.7, { z: 0.3 });
  });
  gable(k, W, h - wall, D, wall);
  k.box('brick', '#cfc2b4', 0.86, h - wall + 1.1, 0.86, { x: -w * 0.27, y: wall, z: -d * 0.2 });
  k.box('brick', '#ded2c4', 1.06, 0.2, 1.06, { x: -w * 0.27, y: h + 0.95, z: -d * 0.2 });
  for (const x of [-0.2, 0.2]) k.drum('brick', '#b09a88', 0.13, 0.1, 0.42, { x: -w * 0.27 + x, y: h + 1.15, z: -d * 0.2 });
}

const barrel = (k: Kit, p: { x: number; y?: number; z: number }, s = 1) => k.at({ ...p, sx: s, sy: s, sz: s }, () => {
  k.add('wood', new THREE.LatheGeometry([[0, 0], [0.33, 0], [0.37, 0.12], [0.43, 0.5], [0.37, 0.88], [0.33, 1], [0.3, 0.96], [0, 0.96]].map(([x, y]) => new THREE.Vector2(x, y)), 14), '#a98a70');
  for (const y of [0.14, 0.36, 0.66, 0.86]) k.add('iron', new THREE.TorusGeometry(0.372 + Math.sin(y * Math.PI) * 0.055, 0.02, 4, 18).rotateX(Math.PI / 2), '#6a625c', { y });
});
const crate = (k: Kit, s: number, p: { x?: number; y?: number; z?: number; ry?: number }) => k.at(p, () => {
  k.box('wood', '#b89a7c', s * 0.94, s * 0.94, s * 0.94, { y: s * 0.03 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood', '#8f745c', s * 0.13, s, s * 0.13, { x: x * s * 0.45, z: z * s * 0.45 });
  for (const y of [0, 0.87]) { for (const z of [-1, 1]) k.box('wood', '#8f745c', s * 0.8, s * 0.13, s * 0.09, { y: y * s, z: z * s * 0.47 }); for (const x of [-1, 1]) k.box('wood', '#8f745c', s * 0.09, s * 0.13, s * 0.8, { y: y * s, x: x * s * 0.47 }); }
  for (const f of [0, 1]) k.box('wood', '#8f745c', s * 0.1, s * 1.05, s * 0.06, { x: f ? s * 0.47 : 0, z: f ? 0 : s * 0.47, ry: f ? Math.PI / 2 : 0, y: 0, rz: 0.7 }, {});
});
const sack = (k: Kit, x: number, z: number, s: number, y = 0) => { k.add('cloth', new THREE.SphereGeometry(0.4, 12, 9), '#d8bd92', { x, z, y: y + 0.3 * s, sx: s, sy: s * 0.95, sz: s * 0.85, ry: x * 3 }, { shade: 0.6 }); k.add('cloth', new THREE.CylinderGeometry(0.13, 0.05, 0.16, 8), '#c0a57c', { x, z, y: y + 0.72 * s, sx: s, sy: s, sz: s }); };

/** Where the candles stand on the shrine, and how tall each one is. */
const CANDLES: [x: number, z: number, y: number, h: number][] = [[-0.45, 0.1, 1.24, 0.2], [0.46, 0.05, 1.24, 0.26], [-0.62, 0.85, 0.4, 0.3], [-0.82, 0.68, 0.4, 0.2], [0.7, 0.9, 0.4, 0.24], [0.92, 0.62, 0.4, 0.34], [-1.55, 0.95, 0.2, 0.2], [1.3, 1.25, 0.2, 0.26], [1.62, 0.7, 0.2, 0.16], [-1.2, 1.3, 0.2, 0.32], [0.35, 1.72, 0.2, 0.18]];

const PROP_KIT: Partial<Record<PropKind, (k: Kit, c: Circle) => void>> = {
  brazier(k) {
    k.drum('brick', '#cfc5ba', 0.46, 0.38, 0.2, {}, { seg: 8 });
    for (let i = 0; i < 3; i++) { const a = i * 2.094, c = Math.cos(a), s = Math.sin(a); k.add('iron', tube([[c * 0.44, 0.16, s * 0.44], [c * 0.16, 0.6, s * 0.16], [c * 0.3, 1.02, s * 0.3], [c * 0.47, 1.34, s * 0.47]], [0.04, 0.03, 0.03, 0.02], { seg: 5 }), '#8a8078'); }
    k.add('iron', new THREE.TorusGeometry(0.19, 0.03, 5, 16).rotateX(Math.PI / 2), '#9a8f84', { y: 0.62 });
    k.add('iron', new THREE.LatheGeometry([[0, 1.0], [0.2, 1.02], [0.4, 1.16], [0.5, 1.36], [0.54, 1.38], [0.5, 1.42], [0.42, 1.28]].map(([x, y]) => new THREE.Vector2(x, y)), 18), '#a89a8c');
    for (let i = 0; i < 9; i++) k.add('glow', new THREE.IcosahedronGeometry(0.14, 0), i % 3 ? '#ff4a10' : '#ff8a30', { x: Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), z: Math.sin(i * 2.4) * 0.12 * Math.sqrt(i), y: 1.32, rx: i, ry: i * 2 }, { shade: 0.25 });
  },
  // A street lamp on a turned post, with its lantern hung from an iron arm.
  lamp(k) {
    k.drum('brick', '#cfc5ba', 0.3, 0.26, 0.26, {}, { seg: 8 }); k.box('wood', '#8f7862', 0.17, 2.9, 0.17, { y: 0.2 }); k.box('iron', '#7a7068', 0.24, 0.1, 0.24, { y: 0.9 }); k.box('iron', '#7a7068', 0.22, 0.07, 0.22, { y: 3.08 });
    k.add('iron', tube([[0, 2.86, 0], [0.2, 3.06, 0], [0.44, 3.08, 0], [0.55, 2.98, 0]], [0.035, 0.03, 0.028, 0.02], { seg: 5 }), '#8a7e72'); k.add('iron', tube([[0.06, 2.45, 0], [0.26, 2.66, 0], [0.4, 3.04, 0]], [0.018], { seg: 4 }), '#8a7e72');
  },
  crate(k) { crate(k, 1.05, {}); crate(k, 0.74, { x: 0.12, y: 1.05, z: -0.1, ry: 0.5 }); barrel(k, { x: 1.02, z: 0.3 }, 1.1); sack(k, 0.35, 0.95, 0.9); sack(k, -0.35, 0.9, 0.75); },
  // A hay cart with one bale rolled off the back.
  cart(k) {
    const straw = '#e8c472', hay = (p: { x: number; y: number; z: number; rx?: number; ry?: number }, s = 1) => k.at({ ...p, sx: s, sy: s, sz: s }, () => { k.add('cloth', new THREE.CylinderGeometry(0.52, 0.52, 0.95, 16).rotateZ(Math.PI / 2), straw); });
    k.box('wood', '#a58c74', 1.5, 0.1, 2.5, { y: 0.72 }); for (const x of [-0.72, 0.72]) for (const y of [0.92, 1.16]) k.box('wood', '#8f7862', 0.07, 0.17, 2.5, { x, y });
    for (const x of [-0.72, 0.72]) for (const z of [-1.15, 0, 1.15]) k.box('wood', '#7a6654', 0.1, 0.62, 0.1, { x, y: 0.76, z });
    for (const x of [-0.42, 0.42]) k.box('wood', '#8f7862', 0.09, 0.09, 1.9, { x, y: 0.5, z: 1.9, rx: 0.2 });
    for (const x of [-0.92, 0.92]) k.at({ x, y: 0.62, z: -0.25 }, () => {
      k.add('wood', new THREE.TorusGeometry(0.56, 0.055, 6, 22).rotateY(Math.PI / 2), '#8f7862'); k.add('iron', new THREE.TorusGeometry(0.61, 0.02, 4, 22).rotateY(Math.PI / 2), '#8a8078'); k.add('wood', new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10).rotateZ(Math.PI / 2), '#7a6654');
      for (let i = 0; i < 5; i++) k.add('wood', new THREE.BoxGeometry(0.05, 1.08, 0.06), '#9c836c', { rx: (i / 5) * Math.PI });
    });
    hay({ x: 0, y: 1.3, z: -0.55 }); hay({ x: 0.05, y: 1.3, z: 0.5, ry: 0.1 }); hay({ x: -0.05, y: 2.1, z: -0.05, ry: 0.4 }, 0.9); hay({ x: 0.35, y: 0.5, z: -2.0, ry: 0.7 });
  },
  // The oath stone: an arch of pale stone on two round steps, a bell in it, and candles left by everyone who swore.
  shrine(k) {
    k.drum('flag', '#d8cfc2', 2.05, 2.0, 0.2, {}, { seg: 28 }); k.drum('flag', '#efe6d9', 1.6, 1.55, 0.2, { y: 0.2 }, { seg: 24 });
    for (const s of [-1, 1]) {
      k.box('flag', '#e6dccf', 0.62, 0.3, 0.62, { x: s * 1.02, y: 0.4, z: -0.45 }); k.box('flag', '#f4ecdf', 0.42, 1.75, 0.42, { x: s * 1.02, y: 0.7, z: -0.45 }); k.box('flag', '#e6dccf', 0.6, 0.16, 0.6, { x: s * 1.02, y: 2.45, z: -0.45 });
      for (let i = 0; i < 4; i++) { const a = 0.1 + i * 0.34; k.box('flag', i % 2 ? '#f4ecdf' : '#e2d8ca', 0.4, 0.64, 0.42, { x: s * (1.02 - (1 - Math.cos(a)) * 1.62), y: 2.6 + Math.sin(a) * 1.42 - 0.12, z: -0.45, rz: s * (a * 0.98) }); }
      k.box('cloth', '#3f6f64', 0.34, 1.5, 0.03, { x: s * 1.02, y: 0.9, z: -0.22 }); k.box('cloth', '#c9a052', 0.34, 0.07, 0.035, { x: s * 1.02, y: 0.98, z: -0.22 });
    }
    k.box('flag', '#f4ecdf', 0.34, 0.5, 0.46, { y: 3.98, z: -0.45 }); k.add('iron', new THREE.OctahedronGeometry(0.2), '#d8b45a', { y: 4.72, z: -0.45, sy: 1.6 });
    k.box('iron', '#8a7e72', 1.5, 0.07, 0.07, { y: 3.2, z: -0.45 });
    k.add('iron', new THREE.LatheGeometry([[0, 0.62], [0.1, 0.61], [0.17, 0.5], [0.2, 0.22], [0.31, 0.04], [0.33, 0], [0.28, 0.02], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 18), '#c99a4a', { y: 2.52, z: -0.45 }); k.add('iron', new THREE.SphereGeometry(0.075, 10, 8), '#7a6a50', { y: 2.5, z: -0.45 });
    // The altar and its open book.
    k.box('flag', '#d8cfc2', 0.95, 0.72, 0.55, { y: 0.4, z: 0.1 }); k.box('flag', '#f4ecdf', 1.15, 0.12, 0.72, { y: 1.12, z: 0.1 }); k.box('cloth', '#7a1f26', 0.5, 0.03, 0.76, { y: 1.235, z: 0.1 }); k.box('cloth', '#7a1f26', 0.5, 0.5, 0.03, { y: 0.78, z: 0.48 });
    for (const s of [-1, 1]) k.box('cloth', '#f0e4c4', 0.24, 0.05, 0.34, { x: s * 0.12, y: 1.28, z: 0.1, rz: s * 0.16 });
    CANDLES.forEach(([x, z, y, h], i) => { k.add('cloth', new THREE.CylinderGeometry(0.05, 0.06, h, 8).translate(0, h / 2, 0), i % 3 ? '#f4ead0' : '#e0cfa8', { x, y, z }); k.add('glow', new THREE.SphereGeometry(0.035, 6, 5), '#ffb040', { x, y: y + h + 0.05, z, sy: 2 }); });
  },
  well(k) {
    for (let i = 0; i < 14; i++) for (const [y, o] of [[0, 0], [0.32, 0.5], [0.64, 0]]) { const a = ((i + o) / 14) * 6.283; k.box('brick', i % 3 ? '#e2d8cc' : '#c9bfb4', 0.66, 0.31, 0.34, { x: Math.cos(a) * 1.38, z: Math.sin(a) * 1.38, y, ry: Math.PI / 2 - a }); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.box('flag', '#ece2d4', 0.95, 0.14, 0.5, { x: Math.cos(a) * 1.38, z: Math.sin(a) * 1.38, y: 0.95, ry: Math.PI / 2 - a }); }
    for (const s of [-1, 1]) { k.box('wood', '#9c836c', 0.2, 2.7, 0.2, { x: s * 1.35 }); k.box('wood', '#7f6a58', 0.12, 0.8, 0.12, { x: s * 1.12, y: 2.05, rz: s * 0.7 }); }
    k.at({ ry: Math.PI / 2 }, () => gable(k, 1.8, 0.9, 3, 2.6, 0.3));
    k.add('wood', new THREE.CylinderGeometry(0.1, 0.1, 2.7, 10), '#8f7862', { y: 2.15, rz: Math.PI / 2 });
    k.add('cloth', new THREE.CylinderGeometry(0.14, 0.14, 0.7, 10), '#b59a70', { y: 2.15, rz: Math.PI / 2 }); k.box('cloth', '#b59a70', 0.05, 0.85, 0.05, { y: 1.25 });
    k.drum('wood', '#8f7862', 0.17, 0.21, 0.3, { y: 1.0 });
  },
  pillar(k, c) {
    k.box('crimson', '#d8c4c0', 2.7, 0.4, 2.7); k.box('crimson', '#c4aaa6', 2.3, 0.4, 2.3, { y: 0.4 });
    for (let i = 0; i < 6; i++) k.drum('crimson', i % 2 ? '#d0b4b0' : '#b89a96', 0.98 - i * 0.028, 0.95 - i * 0.028, 1.06, { y: 0.8 + i * 1.08, ry: i * 0.39 + c.rot }, { seg: 8 });
    k.box('crimson', '#d8c4c0', 2.0, 0.34, 2.0, { y: 7.28 }); k.box('crimson', '#c4aaa6', 2.5, 0.42, 2.5, { y: 7.62 });
    for (let i = 0; i < 4; i++) k.add('iron', tube([[0, 8, 0], [0.5, 8.6, 0], [0.42, 9.5, 0]], [0.2, 0.14, 0.02], { seg: 5 }), '#5a4444', { ry: i * 1.571 + 0.785 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + c.rot, y = 2.2 + (i % 2) * 2.2;
      for (const [dy, s, t] of [[0, 1, 0], [-0.28, 0.6, 0.5], [0.24, 0.5, -0.6]]) k.add('glow', new THREE.OctahedronGeometry(0.5), s === 1 ? '#ff2a34' : '#c81822', { x: Math.cos(a + t * 0.24) * 0.95, z: Math.sin(a + t * 0.24) * 0.95, y: y + dy, sx: 0.24 * s, sy: 1.0 * s, sz: 0.24 * s, rz: t * 0.7 }, { shade: 0.25 });
    }
  },
  statue(k) {
    const ring = (r: number, h: number, y: number, n: number, c: string, d: number) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.283; k.box('flag', i % 2 ? c : '#f2e9dc', (r * 6.283) / n + 0.02, h, d, { x: Math.cos(a) * r, z: Math.sin(a) * r, y, ry: Math.PI / 2 - a }); } };
    k.drum('flag', '#cfc6ba', 3.1, 3.1, 0.16, {}, { seg: 40 });
    ring(2.78, 0.46, 0.14, 18, '#ddd3c6', 0.36); ring(2.8, 0.13, 0.6, 18, '#e6dccf', 0.5);
    k.drum('crimson', '#3c4a54', 2.62, 2.62, 0.06, { y: 0.14 }, { seg: 32 });
    k.box('flag', '#d8cfc2', 2.0, 0.5, 2.0, { y: 0.1, ry: 0.785 }); k.box('flag', '#efe6d9', 1.6, 1.15, 1.6, { y: 0.6, ry: 0.785 }); k.box('flag', '#e6dccf', 1.95, 0.2, 1.95, { y: 1.72, ry: 0.785 });
    for (let i = 0; i < 4; i++) { const a = i * 1.571; k.at({ ry: a + 0.785 }, () => { k.add('iron', new THREE.SphereGeometry(0.2, 12, 9), '#8c7c5c', { z: 0.84, y: 1.2, sz: 0.7 }); k.add('iron', tube([[0, 1.16, 0.9], [0, 1.12, 1.04]], [0.06, 0.08], { seg: 7, steps: 1 }), '#8c7c5c'); }); }
  },
};

function forge(k: Kit) {
  k.box('flag', '#c4bab0', 9, 0.18, 6.8);
  k.box('brick', '#ddd2c6', 9, 3.6, 0.6, { z: -3.1 }); k.box('brick', '#ddd2c6', 0.6, 3.6, 6.8, { x: -4.2 });
  for (const [x, z] of [[4.1, -2.9], [4.1, 3], [-4, 3]]) { k.box('wood', '#a08872', 0.36, 3.6, 0.36, { x, z }); k.box('brick', '#d0c6ba', 0.62, 0.4, 0.62, { x, z }); k.box('wood', '#8a7360', 0.16, 1.3, 0.16, { x: x - Math.sign(x) * 0.42, y: 2.4, z, rz: -Math.sign(x) * 0.78 }); }
  for (const z of [3, -2.9]) k.box('wood', '#8a7360', 8.6, 0.3, 0.3, { y: 3.4, z });
  k.at({ ry: Math.PI / 2 }, () => gable(k, 6.8, 2, 9, 3.6));
  // Hearth, hood and chimney.
  k.box('brick', '#cbb8a8', 3, 0.8, 1.9, { x: -1.6, z: -2 }); for (const x of [-1.3, 1.3]) k.box('brick', '#cbb8a8', 0.42, 1.9, 1.9, { x: -1.6 + x, y: 0.8, z: -2 });
  k.box('brick', '#d8c6b6', 3.2, 0.5, 2.1, { x: -1.6, y: 2.4, z: -2 }); k.box('brick', '#c2b0a0', 2.2, 0.7, 1.7, { x: -1.6, y: 2.9, z: -2.1 }); k.box('brick', '#c2b0a0', 1.5, 4.7, 1.3, { x: -1.6, y: 3.3, z: -2.4 }); k.box('brick', '#d8c6b6', 1.8, 0.24, 1.6, { x: -1.6, y: 8, z: -2.4 });
  for (let i = 0; i < 26; i++) k.add('glow', new THREE.IcosahedronGeometry(0.17, 0), ['#ff3a08', '#ff6a18', '#ffa440'][i % 3], { x: -1.6 + Math.sin(i * 2.4) * 0.95, y: 0.86 + (i % 4) * 0.04, z: -1.9 + Math.cos(i * 3.7) * 0.55, rx: i, ry: i }, { shade: 0.2 });
  k.box('glow', '#c83408', 2.1, 1.2, 0.04, { x: -1.6, y: 1.0, z: -2.86 }, { shade: 1.8 });
  // Bellows, quench trough, rack of finished blades.
  k.add('wood', new THREE.SphereGeometry(0.5, 12, 8), '#8f7862', { x: 0.55, y: 0.85, z: -1.8, sx: 1.2, sy: 0.55, sz: 0.8 }); k.add('iron', tube([[0.1, 0.85, -1.8], [-0.35, 0.95, -1.8]], [0.1, 0.05], { seg: 6, steps: 1 }), '#8a8078');
  k.box('wood', '#8f7862', 1.7, 0.55, 0.7, { x: -3, z: 0.4, ry: 1.57 }); k.box('iron', '#1a2a34', 1.5, 0.03, 0.5, { x: -3, z: 0.4, y: 0.5, ry: 1.57 });
  for (const y of [0.75, 1.75]) k.box('wood', '#8f7862', 3, 0.12, 0.2, { x: 2.4, y, z: -2.7 });
  for (let i = 0; i < 6; i++) { const x = 1.15 + i * 0.5; k.box('iron', '#c8ccd6', 0.1, 1.35, 0.025, { x, y: 0.8, z: -2.55 }, { shade: 0.7 }); k.box('iron', '#a8884c', 0.36, 0.07, 0.08, { x, y: 0.78, z: -2.55 }); k.box('wood', '#5a4636', 0.05, 0.3, 0.05, { x, y: 0.48, z: -2.55 }); }
  k.add('iron', new THREE.CylinderGeometry(0.42, 0.42, 0.07, 20).rotateX(Math.PI / 2), '#9a8a70', { x: 3.4, y: 2.5, z: -2.72 }); k.add('iron', new THREE.SphereGeometry(0.14, 10, 8), '#c8a860', { x: 3.4, y: 2.5, z: -2.66 });
  barrel(k, { x: 3.5, z: -1.7 }); barrel(k, { x: 3.7, z: -0.8 }, 0.85); crate(k, 0.7, { x: -3.5, z: 2, ry: 0.3 });
}
function anvil(k: Kit) {
  k.drum('wood', '#a08872', 0.46, 0.42, 0.55, {}, { seg: 12 }); for (const y of [0.12, 0.42]) k.add('iron', new THREE.TorusGeometry(0.45, 0.025, 4, 18).rotateX(Math.PI / 2), '#7a726a', { y });
  k.box('iron', '#a4a8b0', 0.5, 0.12, 0.4, { y: 0.55 }); k.box('iron', '#a4a8b0', 0.28, 0.16, 0.24, { y: 0.67 }); k.box('iron', '#c4c8d0', 0.85, 0.2, 0.34, { y: 0.83 }, { shade: 1 });
  k.add('iron', tube([[0.4, 0.93, 0], [0.72, 0.95, 0], [1.0, 1.0, 0]], [0.13, 0.09, 0.015], { seg: 8, squash: 0.8 }), '#c4c8d0');
  k.box('glow', '#ff7a24', 0.5, 0.035, 0.08, { x: -0.1, y: 1.035, ry: 0.3 }, { shade: 1 });
}
function stall(k: Kit) {
  k.box('wood', '#a58c74', 7, 0.95, 1.0, { z: 1.2 }); k.box('wood', '#c2a78c', 7.3, 0.12, 1.35, { y: 0.98, z: 1.2 });
  for (let i = 0; i < 6; i++) k.box('wood', '#8a7360', 0.12, 0.95, 0.08, { x: -3.2 + i * 1.28, z: 1.74 });
  k.box('wood', '#92796a', 7, 2.8, 0.2, { z: -1.7 });
  for (const [x, z] of [[-3.4, 1.7], [3.4, 1.7], [-3.4, -1.7], [3.4, -1.7]]) k.box('wood', '#8a7360', 0.2, z > 0 ? 3 : 3.7, 0.2, { x, z });
  k.box('wood', '#8a7360', 7.4, 0.14, 0.14, { y: 2.76, z: 1.85 }); k.box('wood', '#8a7360', 7.4, 0.14, 0.14, { y: 3.42, z: -1.7 });
  // Striped awning, sagging between its ribs, with a scalloped edge.
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? '#f0e2bc' : '#b8323c', x = -3.22 + i * 0.92, g = new THREE.PlaneGeometry(0.93, 4.5, 4, 6).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let v = 0; v < p.count; v++) p.setY(v, -Math.cos((p.getX(v) / 0.93) * Math.PI) * 0.07 - Math.cos((p.getZ(v) / 4.5) * Math.PI) * 0.12);
    g.computeVertexNormals();
    k.add('cloth', g, c, { x, y: 3.45, z: 0.15, rx: 0.17 }, { shade: 0.9 });
    k.add('cloth', new THREE.CylinderGeometry(0.46, 0.46, 0.03, 16, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(-Math.PI / 2), c, { x, y: 3.09, z: 2.37 }, { shade: 0.7 });
  }
  for (const y of [1.25, 2.1]) { k.box('wood', '#a58c74', 6.4, 0.08, 0.5, { y, z: -1.38 }); for (const x of [-3, 0, 3]) k.box('wood', '#8a7360', 0.08, 0.3, 0.4, { x, y: y - 0.28, z: -1.42 }); }
  const cols = ['#ff2e28', '#2c6cff', '#2cc878', '#ffa22c'];
  const flask = (x: number, y: number, z: number, c: string, s: number) => { k.add('glow', new THREE.SphereGeometry(0.5, 12, 9), dim(c, 0.2), { x, y: y + 0.13 * s, z, sx: 0.25 * s, sy: 0.25 * s, sz: 0.25 * s }, { shade: 0.12 }); k.drum('iron', '#c8d0d8', 0.035 * s, 0.03 * s, 0.13 * s, { x, y: y + 0.23 * s, z }, { seg: 8 }); k.drum('wood', '#b8987a', 0.038 * s, 0.038 * s, 0.05 * s, { x, y: y + 0.34 * s, z }, { seg: 8 }); };
  for (let i = 0; i < 18; i++) flask(-2.9 + (i % 9) * 0.72, i < 9 ? 1.33 : 2.18, -1.38, cols[(i * 7) % 4], 0.9 + (i % 3) * 0.2);
  for (const [x, c] of [[-2.1, '#ff2e28'], [-1.75, '#2c6cff'], [-1.4, '#ff2e28'], [2.2, '#2cc878']] as const) flask(x, 1.1, 1.2, c, 1.1);
  k.box('cloth', '#8a4a52', 1.2, 0.03, 0.9, { x: 0.3, y: 1.1, z: 1.25, ry: 0.1 }); k.box('wood', '#c89a6a', 0.42, 0.09, 0.3, { x: 0.1, y: 1.13, z: 1.2, ry: 0.4 }); k.box('cloth', '#f0e6cc', 0.4, 0.07, 0.28, { x: 0.62, y: 1.13, z: 1.3, ry: -0.3 });
  sack(k, 2.9, 0.1, 1); sack(k, 2.4, -0.4, 0.85); barrel(k, { x: -2.9, z: -0.3 }); crate(k, 0.6, { x: -2.2, z: -0.7, ry: 0.4 });
}
function vault(k: Kit) {
  k.box('brick', '#d8cfc4', 6.4, 0.6, 8.4); k.box('brick', '#e2d8cc', 6, 4.6, 8);
  for (const z of [-4, -1.9, 1.9, 4]) k.box('flag', '#efe6da', 0.5, 4.7, 0.6, { x: 2.95, z: z * 0.97 });
  k.box('flag', '#efe6da', 6.7, 0.34, 8.7, { y: 4.6 }); k.box('flag', '#d8cfc4', 6.3, 0.3, 8.3, { y: 4.94 }); k.box('flag', '#e6dccf', 5.2, 0.8, 7, { y: 5.24 });
  for (let i = 0; i < 9; i++) k.box('flag', '#d8cfc4', 0.24, 0.22, 0.5, { x: 3.22, y: 4.4, z: -3.8 + i * 0.95 });
  for (const z of [-3.2, 3.2]) { k.drum('flag', '#f4ebdf', 0.44, 0.38, 3.9, { x: 3.35, y: 0.35, z }, { seg: 18 }); for (const [y, s] of [[0.1, 1.1], [4.2, 1]]) k.box('flag', '#e6dccf', s, 0.3, s, { x: 3.35, y, z }); }
  k.box('flag', '#d8cfc4', 1.6, 0.18, 4.2, { x: 3.6 });
  k.at({ x: 3.05, y: 2.15, rz: -Math.PI / 2 }, () => {
    const disc = (r: number, h: number, c: string, y = 0) => k.add('iron', new THREE.CylinderGeometry(r, r + 0.05, h, 36), c, { y });
    disc(1.85, 0.24, '#8a8078'); disc(1.55, 0.4, '#b49a62'); disc(1.2, 0.5, '#8f867c'); disc(0.42, 0.62, '#c8aa66');
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.add('iron', new THREE.SphereGeometry(0.075, 8, 6), '#d8bc7c', { x: Math.cos(a) * 1.7, z: Math.sin(a) * 1.7, y: 0.13 }); }
    k.add('iron', new THREE.TorusGeometry(0.78, 0.055, 7, 28).rotateX(Math.PI / 2), '#e0c07a', { y: 0.42 });
    for (let i = 0; i < 3; i++) k.box('iron', '#e0c07a', 1.75, 0.07, 0.09, { y: 0.38, ry: i * 1.047 });
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; k.box('iron', '#a89c8c', 0.42, 0.14, 0.16, { x: Math.cos(a) * 1.35, z: Math.sin(a) * 1.35, y: 0.2, ry: -a }); }
  });
}

const gates = new Map<string, THREE.ShaderMaterial>();
function gate(k: Kit, group: THREE.Group, fires: Fire[], x: number, z: number, ry: number, color: string, stone: string, set: 'flag' | 'crimson') {
  k.at({ x, z, ry }, () => {
    k.box(set, stone, 7, 0.2, 3.2); k.box(set, stone, 6.4, 0.2, 2.5, { y: 0.2 });
    for (const s of [-1, 1]) {
      k.box(set, stone, 1.5, 0.6, 1.7, { x: s * 2.4, y: 0.4 });
      for (let i = 0; i < 5; i++) k.box(set, i % 2 ? '#d8cec2' : stone, i % 2 ? 1.16 : 1.04, 0.78, i % 2 ? 1.26 : 1.14, { x: s * 2.4, y: 1 + i * 0.78 });
      k.box(set, stone, 1.5, 0.36, 1.6, { x: s * 2.4, y: 4.9 }); k.box(set, stone, 1.1, 0.5, 1.2, { x: s * 2.55, y: 5.26 });
      k.add('iron', tube([[s * 2.6, 5.7, 0.35], [s * 2.95, 6.1, 0.2], [s * 2.7, 6.9, 0]], [0.1, 0.08, 0.02], { seg: 5 }), '#8a7a68'); k.add('iron', tube([[s * 2.6, 5.7, -0.35], [s * 2.95, 6.1, -0.2], [s * 2.7, 6.9, 0]], [0.1, 0.08, 0.02], { seg: 5 }), '#8a7a68');
      k.add('glow', new THREE.OctahedronGeometry(0.5), color, { x: s * 2.6, y: 6.4, sx: 0.4, sy: 0.9, sz: 0.4 }, { shade: 0.3 });
      for (let i = 0; i < 4; i++) k.add('glow', new THREE.OctahedronGeometry(0.5), color, { x: s * 2.4, y: 1.4 + i * 0.95, z: 0.6, sx: 0.16, sy: 0.34, sz: 0.06 }, { shade: 0.5 });
    }
    for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI, key = i === 4; k.box(set, i % 2 ? '#d8cec2' : stone, 0.92, key ? 1.0 : 0.72, key ? 1.3 : 1.05, { x: Math.cos(a) * 2.28, y: 4.72 + Math.sin(a) * 1.55, rz: a - Math.PI / 2 }); }
  });
  let m = gates.get(color);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { ...world, c: { value: new THREE.Color(color) }, open: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime, open; uniform vec3 c;
        void main() { vec2 m = vec2(vUv.x * 4.0 - 2.0, vUv.y * 6.0), p = (m - vec2(0.0, 2.7)) / 2.4; float r = length(p), a = atan(p.y, p.x), t = uTime * 0.12;
          float d = 1.8 - (m.y > 4.3 ? length(vec2(m.x, (m.y - 4.3) * 1.18)) : abs(m.x));
          float l = log(r + 0.08); vec2 s = vec2(a * 0.3183 + l * 0.42, l * 0.36 + t * 1.4);
          float n = texture2D(uNoise, s).r * 0.62 + texture2D(uNoise, s * 2.3 + vec2(t, -t)).b * 0.5;
          float veil = smoothstep(0.36, 0.95, n), core = smoothstep(0.30, 0.0, r), rim = smoothstep(0.42, 0.0, d + (n - 0.5) * 0.35);
          vec3 col = c * (0.05 + veil * veil * 0.85) + mix(c, vec3(1.0), 0.4) * (pow(veil, 7.0) * 1.1 + core * core * 0.7) + c * rim * rim * 1.7;
          gl_FragColor = vec4(col * mix(0.10, 1.0, open), smoothstep(-0.04, 0.05, d) * mix(0.6, 0.94, open));
#include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    gates.set(color, m);
  }
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(4, 6).translate(0, 3, 0), m);
  disc.position.set(x, 0.3, z);
  disc.rotation.y = ry;
  disc.renderOrder = 2;
  group.add(disc);
  // The gate throws its own light on the stones in front of it.
  fires.push({ x: x + Math.sin(ry) * 1.6, y: 2, z: z + Math.cos(ry) * 1.6, size: 0, power: 0.85, color });
}
export const setGateOpen = (color: string, open: boolean) => { const m = gates.get(color); if (m) m.uniforms.open.value = open ? 1 : 0; };
export const SPIRE_GATE = '#ff2f3f', PLAINS_GATE = '#4a92ff', RIME_GATE = '#9fe8ff';

/** An iron lantern on a bracket, and the light it gives. */
/** Split rails on rough posts, no two quite upright. */
function fence(k: Kit, b: { hw: number; hd: number; x: number }, seed: number) {
  const r = rng(Math.round(b.x * 10) + seed + 900), len = Math.max(b.hw, b.hd) * 2, n = Math.round(len / 1.2);
  k.at({ ry: b.hd > b.hw ? Math.PI / 2 : 0 }, () => {
    for (let i = 0; i <= n; i++) k.box('wood', i % 2 ? '#a08a74' : '#8f7a66', 0.13, 1.0 + r() * 0.16, 0.13, { x: -len / 2 + (i * len) / n, rz: (r() - 0.5) * 0.09, rx: (r() - 0.5) * 0.09, ry: r() });
    for (let i = 0; i < n; i++) for (const y of [0.42, 0.8]) k.box('wood', i % 2 ? '#947e69' : '#a8927b', len / n + 0.12, 0.11, 0.055, { x: -len / 2 + ((i + 0.5) * len) / n, y: y + (r() - 0.5) * 0.05, z: y > 0.6 ? 0.07 : -0.07, rz: (r() - 0.5) * 0.06 });
  });
}

function lantern(k: Kit, fires: Fire[], x: number, y: number, z: number) {
  k.add('iron', new THREE.ConeGeometry(0.24, 0.2, 6), '#7a7068', { x, y: y + 0.42, z }); k.drum('iron', '#7a7068', 0.17, 0.17, 0.05, { x, y: y - 0.04, z }, { seg: 6 });
  for (let i = 0; i < 6; i++) k.box('iron', '#7a7068', 0.02, 0.34, 0.02, { x: x + Math.cos(i * 1.047) * 0.15, y, z: z + Math.sin(i * 1.047) * 0.15 });
  k.drum('glow', '#ff9a38', 0.1, 0.1, 0.3, { x, y, z }, { seg: 6, shade: 0.7 });
  fires.push({ x, y: y - 0.7, z, size: 0, power: 0.6, color: '#ffa850' });
}

export class Scenery {
  group = new THREE.Group();
  fires: Fire[] = [];
  private emberAt = 0;
  private day = false;
  private fog: THREE.Mesh;
  private grass: THREE.Mesh | null = null;
  /** Draws half the grass, for machines that cannot keep up. */
  thin() { const g = this.grass?.geometry as THREE.InstancedBufferGeometry | undefined; if (g) g.instanceCount = g.userData.full >> 1; }
  /** Whatever the wind carries here, snow or leaves. */
  private flakes: THREE.Points | null = null;

  constructor(public zoneId: ZoneId, private low: boolean, mood = MOODS[zoneId]) {
    const zone = ZONES[zoneId], kit = new Kit();
    world.uSnow.value = zoneId === 'rime' ? 1 : 0;
    this.day = !!mood.day;
    this.group.add(ground(zone), sky(...mood.sky));
    for (const c of zone.circles) {
      const build = PROP_KIT[c.prop];
      if (build) kit.at({ x: c.x, z: c.z, ry: c.rot }, () => build(kit, c));
      if (c.prop === 'lamp') lantern(kit, this.fires, c.x + Math.cos(c.rot) * 0.55, 2.42, c.z - Math.sin(c.rot) * 0.55);
      if (c.prop === 'shrine') this.fires.push({ x: c.x + 0.5, y: 1.5, z: c.z + 0.5, size: 0, power: 0.8 });
      if (c.prop === 'brazier') this.fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1 });
    }
    if (zoneId === 'haven') this.town(kit, zone);
    else if (zoneId === 'ashen') this.plains(kit, zone);
    else if (zoneId === 'rime') this.rime(kit, zone);
    else this.arena(kit, zone);
    kit.build(this.group);
    if (mood.day) for (const f of this.fires) f.power *= 0.4;
    const burning = this.fires.filter((f) => f.size > 0);
    if (burning.length) this.group.add(flames(burning, mood.fire));
    this.grass = lawn(zoneId, low);
    if (this.grass) this.group.add(this.grass);
    this.group.add((this.fog = mist(...mood.mist)));
    if (mood.day) this.group.add((this.flakes = leaves(low ? 26 : 48)));
    if (zoneId === 'haven' || zoneId === 'ashen') this.group.add(birds(low ? 5 : 9, mood.day ? '#2a2420' : '#0c0d10'));
    bakeBounce(this.fires, zone.half * 2 + 24, mood.fire);
    this.group.traverse((o) => { if (o !== this.fog) o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  private town(k: Kit, zone: Zone) {
    let seed = 3;
    for (const b of zone.boxes) {
      k.at({ x: b.x, z: b.z }, () => {
        if (b.prop === 'forge') forge(k);
        else if (b.prop === 'stall') stall(k);
        else if (b.prop === 'vault') vault(k);
        else if (b.prop === 'fence') fence(k, b, seed);
        else house(k, b.hw * 2 - 0.9, b.hd * 2 - 0.9, b.h + 1.2, seed++);
      });
    }
    k.at({ x: -13, z: -12.6, ry: 0.5 }, () => anvil(k));
    this.fires.push({ x: -21.6, y: 0.95, z: -15.7, size: 1.25, power: 1.5 });
    for (const [x, y, z] of [[10.7, 2.25, -18], [17.3, 2.25, -18], [-16.1, 2.9, 8.8], [-16.1, 2.9, 15.2]]) lantern(k, this.fires, x, y, z);
    // The founder stands over the fountain with both hands on a grounded blade.
    const founder = new THREE.Mesh(posed(heroGeometry('knight', outfit(5, { helmet: [4, 0], weapon: [5, 0] })), 'guard'), surfaceMaterial('rock', { vertexColors: false, tri: 0.55, gain: 1.15 }));
    founder.position.y = 1.92;
    founder.rotation.y = 0.785;
    founder.scale.setScalar(1.7);
    founder.castShadow = founder.receiveShadow = true;
    this.group.add(founder);
    const pool = water(2.6, 0.9);
    pool.position.y = 0.44;
    this.group.add(pool);
    const w = zone.half + 1.2;
    // Tall walls behind, low parapets in front, so the camera always sees in.
    for (const [x, z, len, ry, h] of [[0, -w, w * 2, 0, 6.5], [-w, 0, w * 2, Math.PI / 2, 6.5], [0, w, w * 2, 0, 1.3], [w, 0, w * 2, Math.PI / 2, 1.3]] as const) {
      const tall = h > 3, inward = z === -w || x === -w ? 1 : -1;
      k.at({ x, z, ry }, () => {
        k.box('brick', '#d8cec2', len, h, 1.6, {}, { shade: 0.85 });
        k.box('brick', '#cabfb2', len, 0.6, 2.0); k.box('flag', '#e6dccf', len, 0.3, 2.1, { y: h });
        if (tall) k.box('flag', '#d8cec2', len, 0.22, 1.86, { y: h * 0.55 });
        for (let i = -len / 2 + 1; i < len / 2; i += 2.1) { k.box('brick', '#e2d8cc', 1.15, tall ? 0.95 : 0.4, 0.62, { x: i, y: h + 0.3, z: 0.62 * inward }); if (tall) k.box('flag', '#e6dccf', 1.3, 0.14, 0.76, { x: i, y: h + 1.25, z: 0.62 * inward }); }
        if (tall) for (let i = -len / 2 + 5; i < len / 2 - 3; i += 8.2) { k.box('brick', '#e2d8cc', 1.3, h * 0.72, 1.2, { x: i, z: 1.1 }); k.box('flag', '#e6dccf', 1.45, 0.2, 1.3, { x: i, y: h * 0.72, z: 1.12, rx: 0.25 }); }
      });
    }
    for (const [x, z, h] of [[-w, -w, 11], [w, -w, 9], [-w, w, 9], [w, w, 3]]) {
      k.at({ x, z }, () => {
        k.drum('brick', '#cabfb2', 3.4, 3.15, 0.9, {}, { seg: 24 }); k.drum('brick', '#ddd3c7', 3.05, 2.8, h, {}, { seg: 24 }); k.drum('flag', '#e6dccf', 2.9, 3.3, 0.7, { y: h - 0.3 }, { seg: 24 });
        for (let i = 0; i < 12; i++) { const a = i * 0.5236; k.box('brick', '#e2d8cc', 1.0, 0.85, 0.5, { x: Math.cos(a) * 3.1, z: Math.sin(a) * 3.1, y: h + 0.4, ry: Math.PI / 2 - a }); }
        if (h > 5) {
          k.drum('brick', '#cabfb2', 2.5, 2.5, 1.7, { y: h + 0.3 }, { seg: 24 });
          k.add('roof', new THREE.ConeGeometry(3.5, 5.4, 24, 6), '#efe2de', { y: h + 4.6 }); k.add('iron', new THREE.ConeGeometry(0.1, 1.3, 6), '#b89a5a', { y: h + 7.8 });
          for (const a of [0.2, 1.37]) k.at({ ry: a }, () => { k.box('glow', glass, 0.42, 1.2, 0.1, { y: h * 0.6, z: 2.92 }, { shade: 0.4 }); k.box('flag', '#e6dccf', 0.85, 0.2, 0.4, { y: h * 0.6 - 0.24, z: 2.9 }); });
        }
      });
    }
    // Torches along the inner faces of the tall walls.
    for (const [x, z, dx, dz] of [[-3.4, -31.9, 0, 1], [7.4, -31.9, 0, 1], [19, -31.9, 0, 1], [-18.5, -31.9, 0, 1], [-31.9, -12, 1, 0], [-31.9, 8.4, 1, 0], [-31.9, 17.4, 1, 0]]) {
      k.add('iron', tube([[x - dx * 0.3, 2.3, z - dz * 0.3], [x + dx * 0.25, 2.35, z + dz * 0.25], [x + dx * 0.35, 2.85, z + dz * 0.35]], [0.045, 0.045, 0.05], { seg: 5 }), '#8a7e72');
      k.add('iron', new THREE.CylinderGeometry(0.17, 0.09, 0.26, 8), '#8a7e72', { x: x + dx * 0.35, y: 2.92, z: z + dz * 0.35 }); k.add('glow', new THREE.IcosahedronGeometry(0.11, 0), '#ff5a18', { x: x + dx * 0.35, y: 3.03, z: z + dz * 0.35 });
      this.fires.push({ x: x + dx * 0.35, y: 3.0, z: z + dz * 0.35, size: 0.5, power: 0.75 });
    }
    const flag = lit(new THREE.MeshStandardMaterial({ map: tex.banner(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }), 'banner', {
      vPars: 'uniform float uTime;', vBegin: '{ float o = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2]; float d = 1.0 - uv.y; transformed.z += (sin(uv.x * 9.0 + o) * 0.07 + sin(uTime * 1.6 + o + d * 3.0) * 0.10 * d + 0.05) ; }',
      normal: 'normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) * -1.0; if (dot(normal, vViewPosition) < 0.0) normal = -normal;',
    });
    const spots: [number, number, number][] = [[-15.5, -31.85, 0], [-5.4, -31.85, 0], [9.4, -31.85, 0], [21.2, -31.85, 0], [-31.85, -1.4, 1.571], [-31.85, 19.6, 1.571], [-31.85, 6.4, 1.571]];
    const banners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.75, 3.7, 8, 8), flag, spots.length);
    spots.forEach(([x, z, ry], i) => { banners.setMatrixAt(i, mat4({ x, y: 4.1, z, ry })); k.at({ x, z, ry }, () => { k.add('iron', new THREE.CylinderGeometry(0.045, 0.045, 2.1, 8).rotateZ(Math.PI / 2), '#b89a5a', { y: 5.98, z: 0.06 }); for (const s of [-1, 1]) k.add('iron', new THREE.SphereGeometry(0.09, 8, 6), '#c8aa66', { x: s * 1.07, y: 5.98, z: 0.06 }); }); });
    banners.receiveShadow = true;
    this.group.add(banners);
    gate(k, this.group, this.fires, 2, -30.4, 0, PLAINS_GATE, '#f0e7da', 'flag');
    gate(k, this.group, this.fires, 30.4, 6, -Math.PI / 2, SPIRE_GATE, '#e8d4d0', 'crimson');
    gate(k, this.group, this.fires, -30.4, -7, Math.PI / 2, RIME_GATE, '#e6ecf0', 'flag');
    // Old trees along the walls, hedges by the doors, and grass wherever feet do not go.
    const low = this.low, r = rng(31), of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const leaf = leafMaterial(), bark = barkMaterial();
    for (let v = 0; v < 2; v++) { const t = broadleaf(40 + v * 9, low), at = of('oak').filter((_, i) => i % 2 === v); instanced(this.group, t.leaves, leaf, at, ['#f4ffe0', '#ffeec0'][v], 31 + v, true, 0.3); instanced(this.group, t.trunk, bark, at, '#d8c4ac', 31 + v); }
    instanced(this.group, shrub(5, low), leaf, of('bush'), '#d8f0c0', 33, true, 0.35);
    // Flowers where someone tends them: along the fences and under the house walls.
    const bloom: Spot[] = [];
    for (let i = 0; i < (low ? 260 : 420); i++) {
      const b = zone.boxes[i % zone.boxes.length], yard = b.prop === 'fence' ? 0.9 : 2.6, x = b.x + (r() * 2 - 1) * (b.hw + yard), z = b.z + (r() * 2 - 1) * (b.hd + yard);
      if (b.prop === 'forge' || b.prop === 'stall' || pathDistance(zone, x, z) < 3.3 || Math.max(Math.abs(x), Math.abs(z)) > 31 || zone.boxes.some((o) => o.prop !== 'fence' && Math.abs(x - o.x) < o.hw + 1.5 && Math.abs(z - o.z) < o.hd + 1.5)) continue;
      bloom.push({ x, z, rot: r() * 6, s: 0.42 + r() * 0.3 });
    }
    instanced(this.group, grassClump(), flowerMaterial(), bloom, '#ffffff', 35, false, 0.3);
    const tufts: Spot[] = [], patch = fbm(9, 41, 3);
    for (let tries = 0; tufts.length < (low ? 500 : 1700) && tries < 24000; tries++) {
      const x = (r() * 2 - 1) * 31, z = (r() * 2 - 1) * 31;
      if (r() > (patch(x / 62 + 0.5, z / 62 + 0.5) - 0.36) * 5 || Math.hypot(x, z) < 8.8 || pathDistance(zone, x, z) < 3 || zone.boxes.some((b) => Math.abs(x - b.x) < b.hw + 1.4 && Math.abs(z - b.z) < b.hd + 1.4)) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.45 });
    }
    instanced(this.group, grassClump(), grassMaterial(1.45), tufts, '#c8f0a0', 34, false, 0.5);
  }

  /** Snow country: buried roofs, white firs, blue ice. The snow itself is laid by the materials. */
  private rime(k: Kit, zone: Zone) {
    const of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const r = rng(17), low = this.low, bark = barkMaterial(), hung: THREE.BufferGeometry[] = [];
    zone.boxes.forEach((b, i) => {
      const w = b.hw * 2 - 0.9, d = b.hd * 2 - 0.9, h = b.h + 1.2, wall = h * 0.62, half = (w + 0.34) / 2, eave = h - (h - wall) * ((half + 0.45) / half);
      k.at({ x: b.x, z: b.z }, () => house(k, w, d, h, 11 + i));
      // Icicles along both eaves.
      for (const s of [-1, 1]) for (let z = -d / 2 - 0.4; z < d / 2 + 0.4; z += 0.16 + r() * 0.2) { const l = 0.14 + r() * r() * 0.75; hung.push(new THREE.ConeGeometry(0.035 + l * 0.05, l, 5).rotateX(Math.PI).translate(b.x + s * (half + 0.4), eave - l / 2 + 0.02, b.z + z)); }
    });
    const ice = iceMaterial(), icicles = new THREE.Mesh(join(hung), ice);
    this.group.add(icicles);
    const rim: Spot[] = [];
    for (let i = 0; i < (low ? 150 : 280); i++) {
      const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12;
      const [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side];
      if (Math.hypot(x + 66, z + 66) > 8) rim.push({ x, z, rot: r() * 6, s: 1.1 + r() * 0.9 });
    }
    const boughs = boughMaterial(), near = conifer(3, low), far = conifer(8, true), pines = of('pine');
    instanced(this.group, near.boughs, boughs, pines, '#ffffff', 11); instanced(this.group, near.trunk, bark, pines, '#c8b8a8', 11);
    instanced(this.group, far.boughs, boughs, rim, '#d0dae0', 12, false);
    for (let v = 0; v < 2; v++) instanced(this.group, deadTree(207 + v * 7, low), bark, of('tree').filter((_, i) => i % 2 === v), '#c8c4c4', v);
    const rocks = of('rock'), stone = rockMaterial(0.42);
    for (let v = 0; v < 2; v++) instanced(this.group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.08 })), '#9ba3ac', 13 + v);
    const shards = of('crystal');
    for (let v = 0; v < 2; v++) instanced(this.group, iceCluster(60 + v * 5), ice, shards.filter((_, i) => i % 2 === v), '#ffffff', 18 + v, true, 0.3);
    for (const c of shards) this.fires.push({ x: c.x, y: 1, z: c.z, size: 0, power: 0.22 * c.s, color: '#5cc8ff' });
    instanced(this.group, brokenColumn(), surfaceMaterial('flag', { vertexColors: false, tri: 0.3 }), of('column').map((c, i) => ({ ...c, tilt: i % 4 === 0 ? 0.14 : 0 })), '#e4ecf4', 14);
    // Last summer's grass, standing stiff through the crust.
    const tufts: Spot[] = [], patch = fbm(9, 53, 3);
    for (let tries = 0; tufts.length < (low ? 500 : 1600) && tries < 30000; tries++) {
      const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74;
      if (r() > (patch(x / 150 + 0.5, z / 150 + 0.5) - 0.5) * 5 || pathDistance(zone, x, z) < 2.4 || zone.pools!.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.5)) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.45 + r() * 0.5 });
    }
    instanced(this.group, grassClump(), grassMaterial(2.1), tufts, '#f4d8a4', 16, false, 0.4);
    gate(k, this.group, this.fires, -64.7, -64.7, Math.PI / 4, RIME_GATE, '#e6ecf0', 'flag');
    this.group.add((this.flakes = snowfall(low ? 420 : 900)));
  }

  private plains(k: Kit, zone: Zone) {
    const of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const r = rng(5), bark = barkMaterial(), trees = of('tree'), low = this.low;
    for (let v = 0; v < 3; v++) instanced(this.group, deadTree(200 + v * 7, low), bark, trees.filter((_, i) => i % 3 === v), '#d8cec4', v);
    // A dark tree line stands in for the world beyond the playable area.
    const rim: Spot[] = [];
    for (let i = 0; i < (low ? 150 : 280); i++) {
      const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12;
      const [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side];
      if (Math.hypot(x - 69, z - 69) > 8) rim.push({ x, z, rot: r() * 6, s: 1 + r() * 0.8 });
    }
    const boughs = boughMaterial(), near = conifer(3, low), far = conifer(8, true);
    instanced(this.group, near.boughs, boughs, of('pine'), '#ffffff', 11); instanced(this.group, near.trunk, bark, of('pine'), '#c8b8a8', 11);
    instanced(this.group, far.boughs, boughs, rim, '#b8c4c4', 12, false);
    const rocks = of('rock'), stone = rockMaterial(0.42);
    for (let v = 0; v < 2; v++) instanced(this.group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.12 })), '#aaa59e', 13 + v);
    // Fist-sized stones, thicker along the paths and around the boulders.
    const chips: Spot[] = [];
    for (let i = 0; i < (low ? 350 : 1100); i++) { const c = rocks[i % rocks.length], a = r() * 6.283, d = i % 2 ? 0.9 + r() * r() * 3.4 : 0; chips.push({ x: d ? c.x + Math.cos(a) * d * c.s : (r() * 2 - 1) * 72, z: d ? c.z + Math.sin(a) * d * c.s : (r() * 2 - 1) * 72, rot: a, s: 0.05 + r() * r() * 0.2, y: 0.01 }); }
    instanced(this.group, boulder(21, 1, 0.6), stone, chips, '#968f86', 17, false);
    instanced(this.group, brokenColumn(), surfaceMaterial('flag', { vertexColors: false, tri: 0.3 }), of('column').map((c, i) => ({ ...c, tilt: i % 3 === 0 ? 0.12 : 0 })), '#f0e8dc', 14);
    const graves = of('grave').map((c) => ({ ...c, tilt: (r() - 0.5) * 0.3 })), slab = rockMaterial(0.8);
    for (let v = 0; v < 3; v++) instanced(this.group, headstone(v), slab, graves.filter((_, i) => i % 3 === v), '#e8e4de', 15 + v);
    const tufts: Spot[] = [];
    const patch = fbm(9, 77, 3);
    for (let tries = 0; tufts.length < (low ? 2200 : 7500) && tries < 60000; tries++) {
      const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74, k = patch(x / 150 + 0.5, z / 150 + 0.5) - 0.39;
      if (r() > k * 6 || pathDistance(zone, x, z) < 1.9 + r() * 1.6) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.35 + Math.max(0, k) * r() * 2.4 });
    }
    instanced(this.group, grassClump(), grassMaterial(), tufts, '#ffffff', 16, false, 0.55);
    gate(k, this.group, this.fires, 68.2, 68.2, -Math.PI * 0.75, PLAINS_GATE, '#f0e7da', 'flag');
  }

  private arena(k: Kit, zone: Zone) {
    const R = zone.half + 1;
    // The arena is the flat top of a ruined tower, standing in fire.
    k.drum('crimson', '#b89a96', R * 0.62, R - 0.2, 18, { y: -18.1 }, { seg: 64, open: true, shade: 0.35 });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.283, back = Math.cos(a) + Math.sin(a) < 0.2, c = Math.cos(a), s = Math.sin(a), gone = i % 11 === 4;
      k.box('crimson', i % 2 ? '#e0ccc8' : '#c8aeaa', 3.5, 0.34, 1.5, { x: c * (R - 0.3), z: s * (R - 0.3), ry: Math.PI / 2 - a });
      if (!gone) k.box('crimson', '#d8c0bc', 1.7, back ? 1.25 + (i % 3) * 0.2 : 0.34, 0.7, { x: c * R, z: s * R, y: 0.34, ry: Math.PI / 2 - a });
      if (i % 6 === 0 && back) k.at({ x: c * (R + 0.4), z: s * (R + 0.4), ry: -a }, () => {
        k.add('rock', tube([[0, -1, 0], [0.3, 2.4, 0], [-0.4, 5.6, 0], [-1.6, 8.4, 0]], [1.0, 0.8, 0.45, 0.04], { seg: 7 }), '#8a6a68');
        k.add('glow', new THREE.OctahedronGeometry(0.5), '#ff2a34', { y: 3.4, x: -0.35, sx: 0.4, sy: 1.1, sz: 0.4 }, { shade: 0.25 });
      });
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.52; this.fires.push({ x: Math.cos(a) * 14, y: 3, z: Math.sin(a) * 14, size: 0, power: 0.5, color: '#ff2430' }); }
    const r = rng(9), rocks: Spot[] = Array.from({ length: 40 }, () => { const a = r() * 6.28, d = 36 + r() * 26; return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: -13 + r() * 9, rot: r() * 6, s: 1.2 + r() * 3.4 }; });
    instanced(this.group, boulder(8, 5, 1.1), rockMaterial(0.2), rocks, '#8a5a58', 21, false);
    this.group.add(lava());
    const sig = new THREE.Mesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uTime: sharedTime, map: { value: tex.rune() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float uTime; void main() { vec2 p = vUv - 0.5; float a = atan(p.y, p.x); float k = texture2D(map, vUv).a * (0.35 + 0.65 * smoothstep(-0.6, 1.0, sin(a * 2.0 - uTime * 0.7 + length(p) * 7.0)));
        gl_FragColor = vec4(vec3(0.9, 0.05, 0.03) * k * 0.3, 1.0);
#include <colorspace_fragment>
      }`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sig.position.y = 0.03;
    this.group.add(sig);
  }

  /** Feeds sparks and drifting motes into the shared particle pool around the camera target. */
  update(dt: number, p: Particles, x: number, z: number, fire: THREE.Color, scale: number) {
    this.fog.position.set(x, 0.55, z);
    if (this.flakes) { const u = (this.flakes.material as THREE.ShaderMaterial).uniforms; u.c.value.set(x, 0, z); u.px.value = scale; }
    this.emberAt += dt * (this.low ? 22 : 44);
    const near = this.fires.filter((f) => f.size > 0 && Math.abs(f.x - x) + Math.abs(f.z - z) < 34);
    while (this.emberAt > 1) {
      this.emberAt--;
      for (const f of near) if (Math.random() < 0.085 * f.size) p.emit({ x: f.x + (Math.random() - 0.5) * 0.4 * f.size, y: f.y + 0.3, z: f.z + (Math.random() - 0.5) * 0.4 * f.size, vy: 1.6 + Math.random() * 1.8, vx: (Math.random() - 0.35) * 1.3, vz: (Math.random() - 0.5) * 1.3, life: 1 + Math.random() * 1.1, size: 0.05 + Math.random() * 0.05, color: SPARK });
      if (this.zoneId === 'rime') continue;
      if (this.zoneId === 'haven' && !this.day && Math.random() < 0.05) p.emit({ x: x + (Math.random() - 0.5) * 30, y: 0.4 + Math.random() * 1.8, z: z + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.4) * 0.35, vz: (Math.random() - 0.5) * 0.7, life: 3.5, size: 0.075, color: FIREFLY });
      if (Math.random() < 0.3) p.emit({ x: x + (Math.random() - 0.5) * 34, y: 0.3 + Math.random() * 5, z: z + (Math.random() - 0.5) * 34, vx: 0.5, vy: this.zoneId === 'spire' ? 0.9 : -0.12, vz: 0.25, life: 4, size: this.zoneId === 'spire' ? 0.075 : 0.05, color: this.zoneId === 'spire' ? fire : MOTE });
    }
  }
  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
  }
}
const FIREFLY = new THREE.Color('#d6f070').multiplyScalar(1.8), MOTE = new THREE.Color('#4a4a42'), SPARK = new THREE.Color('#ffa040').multiplyScalar(3);
