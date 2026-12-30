import * as THREE from 'three';
import { rng, type Circle, type PropKind } from '../../shared/world';
import type { Kit } from './kit';
import { brazier } from './lands';
import { tube } from './sculpt';
import type { Fire } from './shading';
import { sizeOf } from './things';

/** Everything that people build: houses, workshops, carts, lamps, and the oath stone. */

export const glass = '#ffa53c';

/** Two slated slopes over plastered gable ends. The ridge runs along z. */
export function gable(k: Kit, w: number, h: number, d: number, y: number, over = 0.45) {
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

export function windowPane(k: Kit, lit: boolean, w = 0.72, h = 0.95) {
  if (lit) k.box('glow', glass, w, h, 0.04, { z: -0.03 }, { shade: 0.35 });
  else k.box('iron', '#1b2230', w, h, 0.04, { z: -0.03 });
  for (const x of [-1, 1]) k.box('wood', '#7d6a58', 0.1, h + 0.2, 0.14, { x: x * (w / 2 + 0.03), y: -0.1 });
  k.box('wood', '#7d6a58', w + 0.3, 0.12, 0.2, { y: h }); k.box('brick', '#d8cfc4', w + 0.42, 0.13, 0.26, { y: -0.16 });
  for (const x of [-w / 6, w / 6]) k.box('iron', '#4a4440', 0.03, h, 0.03, { x });
  for (const y of [0.33, 0.66]) k.box('iron', '#4a4440', w, 0.03, 0.03, { y: y * h });
  // Shutters, folded back.
  for (const x of [-1, 1]) k.box('wood', '#6a5a50', w * 0.5, h, 0.06, { x: x * (w * 0.8), z: 0.03, ry: x * 0.12 });
}

export function house(k: Kit, w: number, d: number, h: number, seed: number) {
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

export const barrel = (k: Kit, p: { x: number; y?: number; z: number }, s = 1) => k.thing('wine_barrel_01', { ...p, ry: p.x * 7 + p.z * 3, sx: 1.1 * s, sy: 1.14 * s, sz: 1.1 * s });
/** Two long boxes side by side and one or two across them, to fill a cube of the size asked for. */
export const crate = (k: Kit, s: number, p: { x?: number; y?: number; z?: number; ry?: number }) => k.at(p, () => {
  const h = 0.52 * s, box = (x: number, y: number, z: number, ry: number, tint: string) => k.thing('wooden_crate_02', { x, y, z, ry, sx: 0.93 * s, sy: h / 0.461, sz: 0.9 * s }, tint);
  box(-0.25 * s, 0, 0, 0.03, '#ffffff'); box(0.26 * s, 0, 0.02 * s, -0.04, '#e8dccc'); box(0, h, -0.2 * s, Math.PI / 2 + 0.05, '#f4e8d8'); k.thing('wooden_crate_01', { x: 0.05 * s, y: h, z: 0.3 * s, ry: 0.12, sx: 1.02 * s, sy: 1.35 * s, sz: 1.0 * s });
});
export const sack = (k: Kit, x: number, z: number, s: number, y = 0) => { k.add('cloth', new THREE.SphereGeometry(0.4, 12, 9), '#d8bd92', { x, z, y: y + 0.3 * s, sx: s, sy: s * 0.95, sz: s * 0.85, ry: x * 3 }, { shade: 0.6 }); k.add('cloth', new THREE.CylinderGeometry(0.13, 0.05, 0.16, 8), '#c0a57c', { x, z, y: y + 0.72 * s, sx: s, sy: s, sz: s }); };

/** Where the candles stand on the shrine, and how tall each one is. */
const CANDLES: [x: number, z: number, y: number, h: number][] = [[-0.45, 0.1, 1.24, 0.2], [0.46, 0.05, 1.24, 0.26], [-0.62, 0.85, 0.4, 0.3], [-0.82, 0.68, 0.4, 0.2], [0.7, 0.9, 0.4, 0.24], [0.92, 0.62, 0.4, 0.34], [-1.55, 0.95, 0.2, 0.2], [1.3, 1.25, 0.2, 0.26], [1.62, 0.7, 0.2, 0.16], [-1.2, 1.3, 0.2, 0.32], [0.35, 1.72, 0.2, 0.18]];

export const PROP_KIT: Partial<Record<PropKind, (k: Kit, c: Circle) => void>> = {
  brazier: (k) => brazier(k),
  // A street lamp on a turned post, with its lantern hung from an iron arm.
  lamp(k) {
    k.drum('brick', '#cfc5ba', 0.3, 0.26, 0.26, {}, { seg: 8 }); k.box('wood', '#8f7862', 0.17, 2.9, 0.17, { y: 0.2 }); k.box('iron', '#7a7068', 0.24, 0.1, 0.24, { y: 0.9 }); k.box('iron', '#7a7068', 0.22, 0.07, 0.22, { y: 3.08 });
    k.add('iron', tube([[0, 2.86, 0], [0.2, 3.06, 0], [0.44, 3.08, 0], [0.55, 2.98, 0]], [0.035, 0.03, 0.028, 0.02], { seg: 5 }), '#8a7e72'); k.add('iron', tube([[0.06, 2.45, 0], [0.26, 2.66, 0], [0.4, 3.04, 0]], [0.018], { seg: 4 }), '#8a7e72');
  },
  crate(k) { crate(k, 1.05, {}); crate(k, 0.74, { x: 0.12, y: 1.05, z: -0.1, ry: 0.5 }); barrel(k, { x: 1.02, z: 0.3 }, 1.1); sack(k, 0.35, 0.95, 0.9); sack(k, -0.35, 0.9, 0.75); },
  // Two posts and a pole worn smooth by reins, a trough under it and hay for whoever is tied there.
  rail(k) {
    for (const x of [-1.05, 1.05]) { k.box('wood', '#7f6a56', 0.17, 1.2, 0.17, { x, z: 1.28 }); k.box('iron', '#7a7068', 0.2, 0.06, 0.2, { x, y: 1.0, z: 1.28 }); }
    k.add('wood', tube([[-1.3, 1.08, 1.28], [0, 1.03, 1.28], [1.3, 1.08, 1.28]], [0.06, 0.05, 0.06], { seg: 7 }), '#a88f74');
    for (const x of [-0.62, 0.7]) k.add('iron', new THREE.TorusGeometry(0.085, 0.014, 5, 14), '#8a7e72', { x, y: 0.95, z: 1.35 });
    k.box('wood', '#8a735e', 1.5, 0.08, 0.5, { y: 0.1, z: 1.72 }); for (const z of [1.47, 1.97]) k.box('wood', '#a08a74', 1.6, 0.34, 0.07, { y: 0.12, z }); for (const x of [-0.78, 0.78]) k.box('wood', '#947e69', 0.07, 0.4, 0.5, { x, y: 0.1, z: 1.72 });
    k.box('cloth', '#3c5060', 1.46, 0.02, 0.42, { y: 0.36, z: 1.72 });
    k.add('cloth', new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#c4a04c', { x: 1.3, z: -0.6, sx: 0.72, sy: 0.4, sz: 0.62 });
    for (let i = 0; i < 90; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 90) * 1.16, up = Math.sqrt(Math.max(0, 1 - q * q)); k.box('cloth', ['#dcb964', '#b8923e', '#ecd084'][i % 3], 0.34 + (i % 4) * 0.05, 0.014, 0.018, { x: 1.3 + Math.cos(a) * q * 0.72, y: 0.012 + up * 0.4, z: -0.6 + Math.sin(a) * q * 0.62, ry: a * 1.7, rz: (((i * 7) % 9) - 4) * 0.1, rx: (((i * 5) % 7) - 3) * 0.1 }); }
    barrel(k, { x: -1.35, z: 0.55 }, 0.85);
  },
  // Where the companies are written down: an oak desk with a book too big to steal, and the colours of the first three who signed it.
  lectern(k) {
    k.drum('flag', '#d8cec2', 0.95, 0.9, 0.14, {}, { seg: 10 }); k.drum('flag', '#c8beb2', 0.72, 0.68, 0.13, { y: 0.14 }, { seg: 10 });
    k.box('wood', '#6a4a34', 0.4, 0.8, 0.32, { y: 0.27 }); k.box('wood', '#8a6448', 0.56, 0.12, 0.46, { y: 0.27 }); k.box('wood', '#8a6448', 0.5, 0.1, 0.42, { y: 1.02 });
    for (const x of [-1, 1]) k.add('wood', tube([[x * 0.2, 0.5, 0.1], [x * 0.34, 0.72, 0.12], [x * 0.3, 1.0, 0.1], [x * 0.48, 1.14, 0.08]], [0.05, 0.045, 0.04, 0.05], { seg: 6 }), '#7a563c');
    k.at({ y: 1.2, z: 0.02, rx: 0.5 }, () => {
      k.box('wood', '#8a6448', 1.24, 0.07, 0.78, { y: -0.08 }); k.box('wood', '#6a4a34', 1.24, 0.09, 0.05, { y: -0.03, z: 0.4 });
      k.box('cloth', '#5c1820', 1.06, 0.04, 0.66, { y: -0.01 });
      for (const x of [-1, 1]) { const g = new THREE.PlaneGeometry(0.5, 0.6, 10, 1).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) * x + 0.25) / 0.5; p.setY(i, 0.045 + Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.62) * 0.075 * (1 - u * 0.45)); } g.computeVertexNormals(); k.add('plaster', g, '#f4e8cc', { x: x * 0.26 }); for (let i = 0; i < 8; i++) k.box('cloth', '#3a2c28', 0.34 - (i % 3) * 0.05, 0.004, 0.014, { x: x * 0.28 - (i % 3) * 0.02, y: 0.118 - Math.abs(0.02), z: -0.22 + i * 0.058, rz: x * -0.1 }); }
      k.box('cloth', '#a02a2a', 0.035, 0.006, 0.8, { x: 0.02, y: 0.112, z: 0.12 });
    });
    for (const x of [-1, 1]) { k.drum('iron', '#c8a860', 0.05, 0.02, 0.1, { x: x * 0.6, y: 1.36, z: -0.26 }, { seg: 8 }); k.drum('plaster', '#efe4c8', 0.032, 0.028, 0.2, { x: x * 0.6, y: 1.45, z: -0.26 }, { seg: 7 }); k.add('glow', new THREE.IcosahedronGeometry(0.03, 0), '#ffb050', { x: x * 0.6, y: 1.69, z: -0.26, sy: 1.8 }); }
    k.box('wood', '#6a4a34', 0.09, 3.1, 0.09, { z: -0.78 }); k.box('wood', '#6a4a34', 1.7, 0.07, 0.07, { y: 2.86, z: -0.78 }); k.add('iron', new THREE.ConeGeometry(0.07, 0.26, 6), '#c8a860', { y: 3.22, z: -0.78 });
    [['#3f6f8a', '#e0d2a8'], ['#8a2630', '#e0b45c'], ['#3f6a44', '#d8dcc8']].forEach(([field, mark], i) => {
      const x = (i - 1) * 0.55; k.box('cloth', field, 0.44, 0.86, 0.02, { x, y: 1.98, z: -0.73 });
      for (const e of [-1, 1]) k.add('cloth', new THREE.CylinderGeometry(0.125, 0.125, 0.02, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI), field, { x: x + e * 0.11, y: 1.93, z: -0.73 });
      if (i === 0) k.add('cloth', new THREE.TorusGeometry(0.1, 0.025, 4, 18), mark, { x, y: 2.44, z: -0.715, sz: 0.3 }); else if (i === 1) { k.box('cloth', mark, 0.07, 0.44, 0.012, { x, y: 2.22, z: -0.716 }); k.box('cloth', mark, 0.26, 0.07, 0.012, { x, y: 2.48, z: -0.715 }); } else for (const e of [-1, 0, 1]) k.box('cloth', mark, 0.34, 0.05, 0.012, { x, y: 2.42 + e * 0.12, z: -0.716, rz: 0.5 });
    });
    for (const [x, y, a] of [[0.62, 0.34, 0.2], [0.72, 0.28, -0.5], [-0.66, 0.3, 0.9]] as const) k.add('plaster', new THREE.CylinderGeometry(0.05, 0.05, 0.5, 9).rotateZ(Math.PI / 2), '#e4d6b4', { x, y, z: 0.35, ry: a });
  },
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
    k.thing('wooden_bucket_01', { y: 0.94, sx: 0.8, sy: 0.8, sz: 0.8 }); k.thing('wooden_bucket_01', { x: 1.75, z: 0.9, ry: 1 });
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

export function forge(k: Kit) {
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
  (['antique_estoc', 'wooden_axe', 'antique_estoc', 'ornate_war_hammer', 'antique_estoc', 'ornate_medieval_mace'] as const).forEach((id, i) => { const [, h] = sizeOf(id), long = id === 'antique_estoc', q = long ? 1.05 : 1.5; k.thing(id, { x: 1.15 + i * 0.5, y: (long ? 0.32 : 0.62) + (h * q) / 2, z: -2.5, ry: id === 'wooden_axe' ? Math.PI / 2 : 0, rx: -0.07, sx: q, sy: q, sz: q }, '#ffffff', 1); });
  k.thing('kite_shield', { x: 3.35, y: 2.55, z: -2.7, sx: 0.95, sy: 0.95, sz: 0.95 }, '#ffffff', 1); k.thing('kite_shield', { x: 0.7, y: 2.6, z: -2.72, sx: 0.8, sy: 0.8, sz: 0.8 }, '#ffd8c8', 1); k.thing('wooden_bucket_01', { x: -2.35, z: 1.1, ry: 2 }); k.thing('wooden_stool_01', { x: 1.6, z: -0.6, ry: 0.4 });
  barrel(k, { x: 3.5, z: -1.7 }); barrel(k, { x: 3.7, z: -0.8 }, 0.85); crate(k, 0.7, { x: -3.5, z: 2, ry: 0.3 });
}
export function anvil(k: Kit) {
  k.drum('wood', '#a08872', 0.46, 0.42, 0.55, {}, { seg: 12 }); for (const y of [0.12, 0.42]) k.add('iron', new THREE.TorusGeometry(0.45, 0.025, 4, 18).rotateX(Math.PI / 2), '#7a726a', { y });
  k.box('iron', '#a4a8b0', 0.5, 0.12, 0.4, { y: 0.55 }); k.box('iron', '#a4a8b0', 0.28, 0.16, 0.24, { y: 0.67 }); k.box('iron', '#c4c8d0', 0.85, 0.2, 0.34, { y: 0.83 }, { shade: 1 });
  k.add('iron', tube([[0.4, 0.93, 0], [0.72, 0.95, 0], [1.0, 1.0, 0]], [0.13, 0.09, 0.015], { seg: 8, squash: 0.8 }), '#c4c8d0');
  k.box('glow', '#ff7a24', 0.5, 0.035, 0.08, { x: -0.1, y: 1.035, ry: 0.3 }, { shade: 1 });
}
export function stall(k: Kit, cloth = ['#f0e2bc', '#b8323c']) {
  k.box('wood', '#a58c74', 7, 0.95, 1.0, { z: 1.2 }); k.box('wood', '#c2a78c', 7.3, 0.12, 1.35, { y: 0.98, z: 1.2 });
  for (let i = 0; i < 6; i++) k.box('wood', '#8a7360', 0.12, 0.95, 0.08, { x: -3.2 + i * 1.28, z: 1.74 });
  k.box('wood', '#92796a', 7, 2.8, 0.2, { z: -1.7 });
  for (const [x, z] of [[-3.4, 1.7], [3.4, 1.7], [-3.4, -1.7], [3.4, -1.7]]) k.box('wood', '#8a7360', 0.2, z > 0 ? 3 : 3.7, 0.2, { x, z });
  k.box('wood', '#8a7360', 7.4, 0.14, 0.14, { y: 2.76, z: 1.85 }); k.box('wood', '#8a7360', 7.4, 0.14, 0.14, { y: 3.42, z: -1.7 });
  // Striped awning, sagging between its ribs, with a scalloped edge.
  for (let i = 0; i < 8; i++) {
    const c = cloth[(i + 1) % 2], x = -3.22 + i * 0.92, g = new THREE.PlaneGeometry(0.93, 4.5, 4, 6).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let v = 0; v < p.count; v++) p.setY(v, -Math.cos((p.getX(v) / 0.93) * Math.PI) * 0.07 - Math.cos((p.getZ(v) / 4.5) * Math.PI) * 0.12);
    g.computeVertexNormals();
    k.add('cloth', g, c, { x, y: 3.45, z: 0.15, rx: 0.17 }, { shade: 0.9 });
    k.add('cloth', new THREE.CylinderGeometry(0.46, 0.46, 0.03, 16, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(-Math.PI / 2), c, { x, y: 3.09, z: 2.37 }, { shade: 0.7 });
  }
  for (const y of [1.25, 2.1]) { k.box('wood', '#a58c74', 6.4, 0.08, 0.5, { y, z: -1.38 }); for (const x of [-3, 0, 3]) k.box('wood', '#8a7360', 0.08, 0.3, 0.4, { x, y: y - 0.28, z: -1.42 }); }
  const cols = ['#ff2e28', '#2c6cff', '#2cc878', '#ffa22c'];
  const bottle = [[0, 0], [0.09, 0.0], [0.122, 0.03], [0.128, 0.085], [0.1, 0.15], [0.048, 0.195], [0.034, 0.23], [0.034, 0.285], [0.046, 0.292], [0.046, 0.306], [0, 0.306]].map(([x, y]) => new THREE.Vector2(x, y));
  const flask = (x: number, y: number, z: number, c: string, s: number) => { k.add('glass', new THREE.LatheGeometry(bottle, 14), c, { x, y, z, sx: s, sy: s, sz: s }, { shade: 1 }); k.drum('wood', '#b8987a', 0.034 * s, 0.038 * s, 0.05 * s, { x, y: y + 0.3 * s, z }, { seg: 8 }); };
  for (let i = 0; i < 18; i++) flask(-2.9 + (i % 9) * 0.72, i < 9 ? 1.33 : 2.18, -1.38, cols[(i * 7) % 4], 0.9 + (i % 3) * 0.2);
  for (const [x, c] of [[-2.1, '#ff2e28'], [-1.75, '#2c6cff'], [-1.4, '#ff2e28'], [2.2, '#2cc878']] as const) flask(x, 1.1, 1.2, c, 1.1);
  k.box('cloth', '#8a4a52', 1.2, 0.03, 0.9, { x: 0.3, y: 1.1, z: 1.25, ry: 0.1 }); k.box('wood', '#c89a6a', 0.42, 0.09, 0.3, { x: 0.1, y: 1.13, z: 1.2, ry: 0.4 }); k.box('cloth', '#f0e6cc', 0.4, 0.07, 0.28, { x: 0.62, y: 1.13, z: 1.3, ry: -0.3 });
  k.thing('ceramic_pot', { x: 1.45, y: 1.1, z: 1.2, ry: 0.5, sx: 0.9, sy: 0.9, sz: 0.9 }); k.thing('ornate_medieval_dagger', { x: 0.62, y: 1.23, z: 1.32, rx: -Math.PI / 2, rz: 0.7, sx: 1.2, sy: 1.2, sz: 1.2 }, '#ffffff', 1); k.thing('brass_candleholders', { x: -2.55, y: 1.1, z: 1.15, ry: 0.2, sx: 0.5, sy: 0.5, sz: 0.5 }, '#ffffff', 1);
  sack(k, 2.9, 0.1, 1); sack(k, 2.4, -0.4, 0.85); k.thing('treasure_chest', { x: 0.6, z: -0.8, ry: 0.15 }); barrel(k, { x: -2.9, z: -0.3 }); crate(k, 0.6, { x: -2.2, z: -0.7, ry: 0.4 });
}
export function vault(k: Kit) {
  k.box('brick', '#d8cfc4', 6.4, 0.6, 8.4); k.box('brick', '#e2d8cc', 6, 4.6, 8);
  for (const z of [-4, -1.9, 1.9, 4]) k.box('flag', '#efe6da', 0.5, 4.7, 0.6, { x: 2.95, z: z * 0.97 });
  k.box('flag', '#efe6da', 6.7, 0.34, 8.7, { y: 4.6 }); k.box('flag', '#d8cfc4', 6.3, 0.3, 8.3, { y: 4.94 }); k.box('flag', '#e6dccf', 5.2, 0.8, 7, { y: 5.24 });
  k.thing('treasure_chest', { x: 3.7, y: 0.18, z: -1.75, ry: Math.PI / 2 + 0.2, sx: 1.05, sy: 1.05, sz: 1.05 }); k.thing('treasure_chest', { x: 3.75, y: 0.18, z: 1.7, ry: Math.PI / 2 - 0.3, sx: 0.85, sy: 0.85, sz: 0.85 });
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

/** Split rails on rough posts, no two quite upright. */
export function fence(k: Kit, b: { hw: number; hd: number; x: number }, seed: number) {
  const r = rng(Math.round(b.x * 10) + seed + 900), len = Math.max(b.hw, b.hd) * 2, n = Math.round(len / 1.2);
  k.at({ ry: b.hd > b.hw ? Math.PI / 2 : 0 }, () => {
    for (let i = 0; i <= n; i++) k.box('wood', i % 2 ? '#a08a74' : '#8f7a66', 0.13, 1.0 + r() * 0.16, 0.13, { x: -len / 2 + (i * len) / n, rz: (r() - 0.5) * 0.09, rx: (r() - 0.5) * 0.09, ry: r() });
    for (let i = 0; i < n; i++) for (const y of [0.42, 0.8]) k.box('wood', i % 2 ? '#947e69' : '#a8927b', len / n + 0.12, 0.11, 0.055, { x: -len / 2 + ((i + 0.5) * len) / n, y: y + (r() - 0.5) * 0.05, z: y > 0.6 ? 0.07 : -0.07, rz: (r() - 0.5) * 0.06 });
  });
}

/** An iron lantern on a bracket, and the light it gives. */
export function lantern(k: Kit, fires: Fire[], x: number, y: number, z: number) {
  k.thing('wooden_lantern_01', { x, y: y - 0.06, z, ry: x * 3, sx: 1.35, sy: 1.15, sz: 1.35 }, '#ffe8c8', 1);
  k.box('glow', '#ff9a38', 0.24, 0.29, 0.258, { x, y: y + 0.06, z, ry: x * 3 }, { shade: 0.34 });
  fires.push({ x, y: y - 0.7, z, size: 0, power: 0.6, color: '#ffa850' });
}
