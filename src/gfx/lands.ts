import * as THREE from 'three';
import { rng, type Box, type PropKind, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import { sigil } from './ground';
import { chamferBox, type Kit } from './kit';
import { boulder, instanced, join, rockMaterial, type Spot } from './nature';
import { RigBuilder } from './rig';
import { Clay, tube, type V3 } from './sculpt';
import { lit, type Fire } from './shading';
import { surfaceMaterial, type SurfaceId } from './surfaces';
import { tex } from './textures';

export { sands } from './desert';
export { deep } from './sea';

/** What a land's builder gets to work with. */
export interface Stage { kit: Kit; group: THREE.Group; fires: Fire[]; low: boolean }

export const spots = (zone: Zone, p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
export const lathe = (pts: [number, number][], seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** Something modelled in clay and then turned to stone. */
export const carve = (cell: number, k: number, make: (c: Clay) => void) => { const c = new Clay(cell, { c: '#fff', k }); make(c); return new RigBuilder().clay(c).build(); };
/** True where nothing solid stands within `r`. */
export const open = (zone: Zone, x: number, z: number, r: number) => zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + r || Math.abs(z - b.z) > b.hd + r) && zone.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r * c.s + r);

export function brazier(k: Kit, coal: [string, string] = ['#ff8a30', '#ff4a10'], stone: SurfaceId = 'brick') {
  k.drum(stone, '#cfc5ba', 0.46, 0.38, 0.2, {}, { seg: 8 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094, c = Math.cos(a), s = Math.sin(a); k.add('iron', tube([[c * 0.44, 0.16, s * 0.44], [c * 0.16, 0.6, s * 0.16], [c * 0.3, 1.02, s * 0.3], [c * 0.47, 1.34, s * 0.47]], [0.04, 0.03, 0.03, 0.02], { seg: 5 }), '#8a8078'); }
  k.add('iron', new THREE.TorusGeometry(0.19, 0.03, 5, 16).rotateX(Math.PI / 2), '#9a8f84', { y: 0.62 });
  k.add('iron', lathe([[0, 1.0], [0.2, 1.02], [0.4, 1.16], [0.5, 1.36], [0.54, 1.38], [0.5, 1.42], [0.42, 1.28]], 18), '#a89a8c');
  for (let i = 0; i < 9; i++) k.add('glow', new THREE.IcosahedronGeometry(0.14, 0), coal[i % 3 ? 1 : 0], { x: Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), z: Math.sin(i * 2.4) * 0.12 * Math.sqrt(i), y: 1.32, rx: i, ry: i * 2 }, { shade: 0.25 });
}

/** A stretch of wall that has mostly come down. Courses step up and down along its broken top. */
export function ruin(k: Kit, b: Box, set: SurfaceId, tone: [string, string], seed: number) {
  const r = rng(seed * 31 + 7), long = b.hw > b.hd, len = Math.max(b.hw, b.hd) * 2, d = Math.min(b.hw, b.hd) * 2, n = Math.max(3, Math.round(len / 1.25)), w = len / n, H = 0.62;
  let tall = 0.5 + r() * 0.4;
  k.at({ x: b.x, z: b.z, ry: long ? 0 : Math.PI / 2 }, () => {
    k.box(set, tone[1], len + 0.35, 0.34, d + 0.35);
    const gap = 1 + Math.floor(r() * (n - 2));
    for (let i = 0; i < n; i++) {
      tall = Math.max(0.25, Math.min(1, tall + (r() - 0.45) * 0.55));
      const rows = i === gap ? 1 : Math.max(1, Math.round((b.h * tall) / H)), x = -len / 2 + (i + 0.5) * w;
      for (let j = 0; j < rows; j++) k.box(set, r() < 0.5 ? tone[0] : tone[1], w * (0.98 + r() * 0.05), H - 0.015, d * (0.92 + r() * 0.1), { x: x + (j % 2 ? 0.05 : -0.05), y: 0.3 + j * H, z: (r() - 0.5) * 0.06, ry: j === rows - 1 ? (r() - 0.5) * 0.16 : 0 });
    }
    // One end still stands to its full height, with the start of an arch.
    const e = r() < 0.5 ? -1 : 1, top = b.h + 0.5;
    k.box(set, tone[1], 1.25, 0.5, d + 0.5, { x: (e * (len - 1.1)) / 2, y: 0.2 }); k.box(set, tone[0], 1.0, top, d + 0.24, { x: (e * (len - 1.0)) / 2, y: 0.4 }); k.box(set, tone[1], 1.35, 0.3, d + 0.56, { x: (e * (len - 1.1)) / 2, y: top + 0.4 });
    for (let i = 0; i < 3; i++) { const a = 0.25 + i * 0.32; k.box(set, tone[i % 2], 0.52, 0.6, d + 0.1, { x: e * (len / 2 - 0.5 - (1 - Math.cos(a)) * 2.4), y: top + 0.5 + Math.sin(a) * 1.7 - 0.2, rz: e * a }); }
  });
}

// ---------------------------------------------------------------- the Barrowdeep

const GHOST = '#4fffb4', TORCH = '#ff9440';

export const skull = () => carve(0.026, 0.03, (c) => {
  c.ball(0, [0, 0.19, 0], [0.15, 0.155, 0.17]).ball(0, [0, 0.08, 0.1], [0.095, 0.09, 0.085]);
  for (const s of [-1, 1]) c.ball(0, [s * 0.062, 0.16, 0.16], [0.042, 0.045, 0.06], { mode: 'cut', k: 0.012 });
  c.ball(0, [0, 0.1, 0.2], [0.018, 0.03, 0.03], { mode: 'cut', k: 0.01 });
});
export const bone = () => join([tube([[-0.34, 0.05, 0], [0, 0.06, 0.02], [0.34, 0.05, 0]], [0.034, 0.024, 0.034], { seg: 6, steps: 4 }), ...[-1, 1].flatMap((s) => [0.035, -0.035].map((z) => new THREE.IcosahedronGeometry(0.05, 1).translate(s * 0.36, 0.05, z)))]);

/** A cluster of shafts with a leafed head, and the first stones of the vault it used to carry. */
function pier() {
  const parts: THREE.BufferGeometry[] = [chamferBox(2.0, 0.3, 2.0, 0.06).translate(0, 0.15, 0), new THREE.CylinderGeometry(0.86, 0.98, 0.34, 8).rotateY(0.39).translate(0, 0.46, 0), new THREE.CylinderGeometry(0.5, 0.52, 4.1, 16).translate(0, 2.6, 0)];
  for (let i = 0; i < 8; i++) { const a = i * 0.785; parts.push(new THREE.CylinderGeometry(0.13, 0.13, 4.1, 8).translate(Math.cos(a) * 0.55, 2.6, Math.sin(a) * 0.55)); }
  for (const [y, r] of [[0.68, 0.78], [2.7, 0.7], [4.5, 0.72]]) parts.push(new THREE.TorusGeometry(r - 0.02, 0.07, 6, 24).rotateX(Math.PI / 2).translate(0, y, 0));
  parts.push(new THREE.CylinderGeometry(1.0, 0.62, 0.55, 8).rotateY(0.39).translate(0, 4.85, 0), chamferBox(1.75, 0.26, 1.75, 0.05).translate(0, 5.25, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785, l = [1, 0.55, 0.8, 0.4][i], c = Math.cos(a), s = Math.sin(a), at = (t: number): V3 => [c * (0.5 + t * t * 1.9), 5.3 + t * 1.75, s * (0.5 + t * t * 1.9)];
    parts.push(tube([at(0), at(l * 0.5), at(l)], [0.26, 0.23, 0.19], { seg: 6, steps: 6 }));
  }
  return join(parts);
}

/** Stone coffins: one shut under its owner's likeness, one pushed open, one long since emptied. */
function tomb(kind: number) {
  const parts = [chamferBox(1.5, 0.22, 2.7, 0.05).translate(0, 0.11, 0), chamferBox(1.36, 0.12, 2.52, 0.04).translate(0, 0.28, 0)];
  for (const [x, w, d] of [[-0.52, 0.16, 2.3], [0.52, 0.16, 2.3]]) parts.push(chamferBox(w, 0.72, d, 0.03).translate(x, 0.68, 0));
  for (const z of [-1.07, 1.07]) parts.push(chamferBox(1.2, 0.72, 0.16, 0.03).translate(0, 0.68, z));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) parts.push(chamferBox(0.1, 0.6, 0.12, 0.03).translate(s * 0.62, 0.66, -0.9 + i * 0.6));
  const lid = [chamferBox(1.42, 0.2, 2.6, 0.06).translate(0, 0.1, 0), chamferBox(1.16, 0.12, 2.3, 0.05).translate(0, 0.25, 0)];
  if (kind === 0) {
    const p = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => lid.push(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z));
    p(0.17, 0, 0.42, -0.82, 0.95, 1, 1.1); p(0.36, 0, 0.36, -0.28, 0.95, 0.6, 1.1); p(0.32, 0, 0.34, 0.4, 0.9, 0.55, 2.0); p(0.14, 0, 0.42, 1.08, 1.7, 1.1, 0.7);
    lid.push(chamferBox(0.66, 0.12, 0.42, 0.05).translate(0, 0.32, -0.88), chamferBox(0.1, 0.07, 1.35, 0.02).translate(0, 0.62, 0.12), chamferBox(0.42, 0.07, 0.09, 0.02).translate(0, 0.62, -0.34));
    parts.push(join(lid).translate(0, 1.03, 0));
  } else if (kind === 1) parts.push(join(lid).rotateY(0.32).rotateZ(-0.16).translate(0.62, 0.98, 0.1), chamferBox(1.0, 0.05, 2.1, 0.01).translate(0, 0.42, 0));
  else parts.push(join(lid).rotateZ(-1.15).translate(1.02, 0.52, 0.1), chamferBox(1.0, 0.05, 2.1, 0.01).translate(0, 0.42, 0));
  return join(parts);
}

/** One wall of a chamber. The camera never turns, so all of its carving is on the side that is seen. */
function cryptWall(s: Stage, r: () => number, x: number, z: number, ry: number, len: number, h: number, cold: boolean) {
  const k = s.kit, n = Math.max(1, Math.round(len / 3.3)), w = len / n, face = 0.82, dark = '#0b0c0e';
  k.at({ x, z, ry }, () => {
    k.box('crypt', '#d8d0c4', len, 0.5, 2.0); k.box('brick', '#8f8c88', len, h - 0.8, 1.62, { y: 0.4 }); k.box('crypt', '#c8c0b4', len, 0.3, 1.94, { y: h - 0.42 });
    for (let i = 0; i < len / 0.95; i++) if (r() < 0.86) k.box('crypt', r() < 0.5 ? '#a8a298' : '#8f8a82', 0.92, 0.14 + r() * 0.3, 1.5 + r() * 0.2, { x: -len / 2 + 0.48 + i * 0.95, y: h - 0.14, ry: (r() - 0.5) * 0.1 });
    for (let i = 0; i <= n; i++) { const px = Math.max(-len / 2 + 0.3, Math.min(len / 2 - 0.3, -len / 2 + i * w)); k.box('crypt', '#d0c8bc', 0.52, h - 0.5, 0.34, { x: px, y: 0.1, z: face + 0.12 }); k.box('crypt', '#e0d8cc', 0.7, 0.26, 0.5, { x: px, y: h - 0.8, z: face + 0.14 }); }
    let last = r() < 0.5 ? 0 : 2;
    for (let i = 0; i < n; i++) {
      const cx = -len / 2 + (i + 0.5) * w, kind = i % 3 === 1 || n === 1 ? 3 : (last = (last + 1 + Math.floor(r() * 2)) % 3);
      k.at({ x: cx, z: face }, () => {
        if (kind === 3) {
          // A torch in an iron claw.
          k.add('iron', tube([[0, 1.9, 0], [0, 1.95, 0.32], [0, 2.45, 0.42]], [0.05, 0.045, 0.05], { seg: 5 }), '#8a7e72'); k.add('iron', new THREE.CylinderGeometry(0.17, 0.09, 0.26, 8), '#8a7e72', { y: 2.52, z: 0.42 }); k.box('iron', '#6a625a', 0.24, 0.5, 0.06, { y: 1.7, z: 0.02 });
          k.add('glow', new THREE.IcosahedronGeometry(0.11, 0), cold ? '#18a070' : '#ff5a18', { y: 2.63, z: 0.42 });
          const a = ry, fx = x + cx * Math.cos(a) + (face + 0.42) * Math.sin(a), fz = z - cx * Math.sin(a) + (face + 0.42) * Math.cos(a);
          s.fires.push({ x: fx, y: 2.6, z: fz, size: 0.55, power: 0.85, color: cold ? GHOST : TORCH });
        } else if (kind === 0) {
          // Shelves for the dead, two high.
          for (const y of [0.72, 1.92]) {
            k.box('rock', dark, 2.3, 0.86, 0.06, { y }, { shade: 1 }); k.box('crypt', '#d0c8bc', 2.6, 0.16, 0.34, { y: y - 0.14 }); k.box('crypt', '#b8b0a4', 2.5, 0.14, 0.2, { y: y + 0.86 });
            if (r() < 0.72) { k.add('cloth', new THREE.SphereGeometry(0.5, 12, 8), '#b8ac92', { x: 0.12, y: y + 0.2, z: 0.05, sx: 1.7, sy: 0.38, sz: 0.36 }, { shade: 0.55 }); k.add('cloth', new THREE.SphereGeometry(0.16, 10, 8), '#c8bca0', { x: -0.86, y: y + 0.22, z: 0.06 }, { shade: 0.55 }); }
            else for (let j = 0; j < 7; j++) k.add('cloth', new THREE.SphereGeometry(0.13, 9, 7), j % 2 ? '#d8ceb4' : '#bcb096', { x: -0.9 + j * 0.3, y: y + 0.13, z: 0.07, sz: 1.1 }, { shade: 0.5 });
          }
        } else if (kind === 1) {
          // An arched niche, an urn, and candles somebody still lights.
          k.box('rock', dark, 1.5, 1.9, 0.06, { y: 0.75 }, { shade: 1 }); k.add('rock', new THREE.CylinderGeometry(0.75, 0.75, 0.06, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), dark, { y: 2.65, z: 0.03 });
          for (const q of [-1, 1]) k.box('crypt', '#d8d0c4', 0.24, 2.0, 0.26, { x: q * 0.86, y: 0.7 });
          for (let j = 0; j < 7; j++) { const a = ((j + 0.5) / 7) * Math.PI; k.box('crypt', j % 2 ? '#c4bcb0' : '#dcd4c8', 0.42, 0.26, 0.28, { x: Math.cos(a) * 0.88, y: 2.54 + Math.sin(a) * 0.88, rz: a - Math.PI / 2 }); }
          k.box('crypt', '#dcd4c8', 2.0, 0.2, 0.42, { y: 0.58 });
          k.add('iron', lathe([[0, 0], [0.2, 0.02], [0.12, 0.12], [0.3, 0.4], [0.3, 0.6], [0.14, 0.86], [0.2, 0.96], [0, 0.98]], 14), '#a8854a', { y: 0.78, z: 0.14 });
          for (const [px, ph] of [[-0.52, 0.26], [-0.36, 0.16], [0.4, 0.3], [0.56, 0.2]]) { k.drum('cloth', '#e8dcc0', 0.05, 0.045, ph, { x: px, y: 0.78, z: 0.2 }, { seg: 7 }); k.add('glow', new THREE.SphereGeometry(0.032, 6, 5), cold ? '#28c890' : '#ffb040', { x: px, y: 0.83 + ph, z: 0.2, sy: 2 }); }
          const a = ry; s.fires.push({ x: x + cx * Math.cos(a) + (face + 0.6) * Math.sin(a), y: 1.1, z: z - cx * Math.sin(a) + (face + 0.6) * Math.cos(a), size: 0, power: 0.32, color: cold ? GHOST : TORCH });
        } else {
          // What the moths left of a house's colours.
          const c = cold ? '#26453c' : '#5a1c20';
          k.add('iron', new THREE.CylinderGeometry(0.04, 0.04, 1.7, 7).rotateZ(Math.PI / 2), '#a8854a', { y: 3.3, z: 0.14 });
          for (let j = 0; j < 5; j++) k.box('cloth', c, 0.3, 1.3 + r() * 1.1, 0.03, { x: -0.58 + j * 0.29, y: 3.28 - (1.3 + r() * 1.0), z: 0.1 + (j % 2) * 0.03, rz: (r() - 0.5) * 0.05 }, { shade: 0.45 });
          k.box('iron', '#a8854a', 0.5, 0.5, 0.03, { y: 2.3, z: 0.16, rz: 0.785 });
        }
      });
    }
  });
}

export function barrow(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(61), rooms = zone.rooms!, held = new Map(zone.camps.map((c) => [rooms.of(c.x, c.z), c.mob]));
  const cold = (x: number, z: number) => { const m = held.get(rooms.of(x, z)); return rooms.of(x, z) === 16 || m === 'wraith' || m === 'revenant'; };
  for (const b of zone.boxes) {
    if (b.hw === b.hd) { k.at({ x: b.x, z: b.z }, () => { k.box('crypt', '#d8d0c4', 3.2, 0.6, 3.2); k.box('brick', '#a09c96', 2.9, b.h - 0.9, 2.9, { y: 0.5 }); k.box('crypt', '#d0c8bc', 3.3, 0.4, 3.3, { y: b.h - 0.6 }); k.box('crypt', '#a8a298', 2.7, 0.5, 2.7, { y: b.h - 0.2 }); for (const q of [-1, 1]) for (const e of [-1, 1]) k.box('crypt', '#c0b8ac', 0.5, b.h - 0.8, 0.5, { x: q * 1.32, y: 0.3, z: e * 1.32 }); }); continue; }
    const long = b.hw > b.hd;
    cryptWall(s, r, b.x, b.z, long ? 0 : Math.PI / 2, Math.max(b.hw, b.hd) * 2, b.h, long ? cold(b.x, b.z + 3) : cold(b.x + 3, b.z));
  }
  // The rock it was cut from: high at the back, and level with the floor's edge in front.
  const w = zone.half + 1.1;
  for (const [x, z, ry] of [[0, -w, 0], [-w, 0, Math.PI / 2]]) { for (let i = 0; i < 8; i++) { const at = -63 + i * 18; cryptWall(s, r, ry ? x : at, ry ? at : z, ry, 18, 6.4, ry ? cold(x + 4, at) : cold(at, z + 4)); } k.at({ x, z, ry }, () => k.box('rock', '#3a3834', w * 2 + 40, 7.4, 20, { z: -10.8 })); }
  for (const [x, z, ry] of [[0, w, 0], [w, 0, Math.PI / 2]]) k.at({ x, z, ry }, () => { k.box('crypt', '#8f8a82', w * 2, 0.9, 1.2); k.box('rock', '#24221f', w * 2 + 44, 1.05, 30, { z: 15.4 }); });

  for (const c of zone.circles) if (c.prop === 'brazier') { const g = cold(c.x, c.z); k.at({ x: c.x, z: c.z, ry: c.rot }, () => brazier(k, g ? ['#48ffb0', '#0c8a5c'] : undefined, 'crypt')); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1, color: g ? GHOST : TORCH }); }
  const stone = surfaceMaterial('crypt', { vertexColors: false, tri: 0.34, gain: 1.15 }), tombs = spots(zone, 'tomb');
  instanced(group, pier(), stone, spots(zone, 'pier'), '#f0e8dc', 61, true, 0.2);
  for (let v = 0; v < 3; v++) instanced(group, tomb(v), stone, tombs.filter((_, i) => (i * 7) % 5 % 3 === v), '#fff4e4', 62 + v, true, 0.3);
  // Rubble lies along the walls, bones lie anywhere.
  const rubble: Spot[] = [], bones: Spot[] = [], skulls: Spot[] = [], walls = zone.boxes.filter((b) => b.hw !== b.hd);
  for (let i = 0; i < (low ? 260 : 620); i++) { const b = walls[i % walls.length], u = (r() * 2 - 1) * Math.max(b.hw, b.hd), v = (r() < 0.5 ? -1 : 1) * (1.1 + r() * r() * 1.6), long = b.hw > b.hd; rubble.push({ x: b.x + (long ? u : v), z: b.z + (long ? v : u), rot: r() * 6, s: 0.07 + r() * r() * 0.3, y: 0.02 }); }
  for (let i = 0; i < (low ? 170 : 380); i++) { const x = (r() * 2 - 1) * 70, z = (r() * 2 - 1) * 70; if (open(zone, x, z, 0.3)) (i % 3 ? bones : skulls).push({ x, z, rot: r() * 6, s: 0.7 + r() * 0.5, tilt: i % 3 ? 0 : (r() - 0.5) * 0.8, y: i % 3 ? 0 : -0.02 }); }
  const ivory = surfaceMaterial('plaster', { vertexColors: false, tri: 1.4, gain: 1.25 });
  instanced(group, boulder(21, 1, 0.7), rockMaterial(0.7), rubble, '#a8a298', 65, false); instanced(group, bone(), ivory, bones, '#f0e4c8', 66, false); instanced(group, skull(), ivory, skulls, '#f8ecd0', 67, false);
  // Silk: across the floor, in the corners, and wound about whoever came last.
  const floor: Spot[] = [], hung: Spot[] = [], cocoons: Spot[] = [];
  for (const c of zone.camps) if (c.mob === 'weaver' || c.mob === 'matriarch') {
    const X = Math.round((c.x - 18) / 36) * 36 + 18, Z = Math.round((c.z - 18) / 36) * 36 + 18;
    for (let i = 0; i < 5; i++) floor.push({ x: X + (r() * 2 - 1) * 11, z: Z + (r() * 2 - 1) * 11, rot: r() * 6, s: 4 + r() * 5, y: 0.04 + i * 0.006 });
    hung.push({ x: X - 14.6, z: Z - 14.6, rot: Math.PI / 4, s: 5.6, y: 2.5 }, { x: X - 9.6, z: Z - 13.4, rot: 0.2, s: 4.4, y: 2.2 }, { x: X - 13.4, z: Z + 9.6, rot: 1.4, s: 4.4, y: 2.2 }, { x: X + 9.6, z: Z - 13.2, rot: Math.PI / 2 - 0.15, s: 4.2, y: 2.1 });
    for (let i = 0; i < 16; i++) { const p = [[-9.6, -9.6], [9.6, -9.6], [9.6, 9.6], [-9.6, 9.6]][i % 4], a = r() * 6.28, d = 1.15 + r() * 0.7; cocoons.push({ x: X + p[0] + Math.cos(a) * d, z: Z + p[1] + Math.sin(a) * d, rot: r() * 6, s: 0.55 + r() * 0.55, tilt: (r() - 0.5) * 0.5 }); }
    fires.push({ x: X, y: 1, z: Z, size: 0, power: 0.3, color: c.mob === 'weaver' ? '#a8c088' : '#d84a4a' });
  }
  const silk = lit(new THREE.MeshLambertMaterial({ map: tex.web(), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }), 'web');
  instanced(group, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), silk, floor, '#a8b0a4', 68, false, 0.2); instanced(group, new THREE.PlaneGeometry(1, 1), silk, hung, '#d8dcd0', 69, false, 0.2);
  instanced(group, lathe([[0, 0], [0.22, 0.06], [0.42, 0.42], [0.46, 0.9], [0.34, 1.45], [0.14, 1.75], [0.04, 2.1], [0, 2.1]], 12), surfaceMaterial('cloth', { vertexColors: false, tri: 1.2, gain: 1.7 }), cocoons, '#d8d8c8', 70, true, 0.3);
  throne(s, zone);
  const mark = sigil(15, '#1fd890', 0.42); mark.position.set(49, 0.035, -49); group.add(mark);
  gateFor(k, group, fires, 'barrow', zone.portals[0], '#c8c0b4', 'crypt');
}

function throne({ kit: k, fires }: Stage, zone: Zone) {
  const c = zone.circles.find((p) => p.prop === 'idol')!, bone = '#d8ccac', gold = '#c89a48', dark = '#5a5c60';
  k.at({ x: c.x, z: c.z, ry: c.rot }, () => {
    for (let i = 0; i < 3; i++) k.drum('crypt', i % 2 ? '#c4bcb0' : '#dcd4c8', 2.75 - i * 0.42, 2.7 - i * 0.42, 0.3, { y: i * 0.3, ry: 0.39 }, { seg: 8 });
    k.box('crypt', dark, 1.7, 0.75, 1.3, { y: 0.9, z: -0.25 }); k.box('cloth', '#2a6a54', 1.1, 0.1, 1.1, { y: 1.65, z: -0.18 }); for (const s of [-1, 1]) { k.box('crypt', dark, 0.34, 1.25, 1.35, { x: s * 0.98, y: 0.9, z: -0.22 }); k.box('iron', gold, 0.4, 0.12, 1.45, { x: s * 0.98, y: 2.15, z: -0.2 }); }
    // The back rises in three pointed panels with the bones of his line between them.
    for (const [x, h, w] of [[0, 4.6, 1.15], [-0.95, 3.6, 0.75], [0.95, 3.6, 0.75]]) { k.box('crypt', dark, w, h, 0.36, { x, y: 0.9, z: -1.0 }); k.add('crypt', new THREE.ConeGeometry(w * 0.72, w * 1.3, 4).rotateY(Math.PI / 4), dark, { x, y: 0.9 + h + w * 0.62, z: -1.0, sz: 0.36 }); k.box('iron', gold, w * 0.7, 0.07, 0.42, { x, y: 0.9 + h - 0.1, z: -1.0 }); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 2.0 + i * 0.42; k.add('cloth', tube([[s * 0.06, y, -0.78], [s * 0.4, y + 0.18, -0.74], [s * 0.56, y - 0.12, -0.7]], [0.045, 0.045, 0.012], { seg: 5 }), bone); }
    k.add('glow', new THREE.OctahedronGeometry(0.5), '#1fd890', { y: 5.1, z: -0.76, sx: 0.36, sy: 0.8, sz: 0.24 }, { shade: 0.3 });
    // Something larger was built into it: ribs that close over the seat like a hand.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add('cloth', tube([[s * (1.3 + i * 0.22), 0.5, -1.5 + i * 0.5], [s * (2.3 + i * 0.1), 2.6, -1.4 + i * 0.55], [s * (2.0 + i * 0.08), 4.6 - i * 0.25, -1.0 + i * 0.62], [s * (0.9 + i * 0.12), 5.7 - i * 0.4, -0.5 + i * 0.7]], [0.2, 0.18, 0.12, 0.02], { seg: 7, steps: 14 }), bone, {}, { shade: 0.5 });
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 1.55 + (i % 5) * 0.2; k.add('cloth', new THREE.SphereGeometry(0.15, 9, 7), i % 2 ? bone : '#b8ac8c', { x: Math.cos(a) * d, y: 0.92 - (d - 1.5) * 0.75, z: Math.sin(a) * d * 0.9, sz: 1.15, ry: i }, { shade: 0.5 }); }
    for (const s of [-1, 1]) k.at({ x: s * 1.95, y: 0.3, z: 1.0, sx: 0.8, sy: 0.8, sz: 0.8 }, () => brazier(k, ['#48ffb0', '#0c8a5c'], 'crypt'));
  });
  const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
  for (const s of [-1, 1]) fires.push({ x: c.x + s * 1.95 * cr + 1.0 * sr, y: 1.42, z: c.z - s * 1.95 * sr + 1.0 * cr, size: 0.9, power: 1.1, color: GHOST });
}
