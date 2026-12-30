import * as THREE from 'three';
import { rng, type Portal, type Zone } from '../../shared/world';
import { gateFor, veil } from './gate';
import { lava, shaft, sigil } from './ground';
import type { Kit } from './kit';
import { brazier, lathe, type Stage } from './lands';
import { bone, skull } from './remains';
import { pebble, instanced, rockMaterial, type Spot } from './nature';
import { tube, type V3 } from './sculpt';
import { surfaceMaterial } from './surfaces';

/** The Wyrmgaol: seven round floors on seven towers, standing in fire, tied to each other so that none of them can leave. */

const PI = Math.PI, STONE = ['#a89c98', '#8d827f', '#beb2ac'];
/** Every floor burns something else in its braziers. */
const FLAME: [fire: string, coal: [string, string]][] = [['#ff8a3a', ['#ffa040', '#ff5a14']], ['#ffb450', ['#ffd070', '#ff9020']], ['#b078ff', ['#d0a0ff', '#8a48ff']], ['#6fb4ff', ['#a8d8ff', '#4a90ff']], ['#8dffa0', ['#c0ffc8', '#48e070']], ['#ff5a4a', ['#ff8a70', '#ff2a1c']], ['#ff6a1e', ['#ffb050', '#ff3a08']]];

const link = (seg: number) => new THREE.TorusGeometry(0.5, 0.155, 4, seg).scale(1, 0.68, 1);
/** Links along a sagging line, every other one turned on its side. */
function slung(out: THREE.Matrix4[], a: V3, b: V3, sag: number, size: number) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), at = (t: number) => A.clone().lerp(B, t).add(new THREE.Vector3(0, -Math.sin(t * PI) * sag, 0));
  const n = Math.max(2, Math.round((A.distanceTo(B) + sag * sag * 2.6 / Math.max(1, A.distanceTo(B))) / (size * 0.74))), x = new THREE.Vector3(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; x.copy(at(Math.min(1, t + 0.02))).sub(at(Math.max(0, t - 0.02))).normalize();
    out.push(new THREE.Matrix4().compose(at(t), q.setFromUnitVectors(X, x).clone().multiply(roll.setFromAxisAngle(X, i % 2 ? PI / 2 : 0)), new THREE.Vector3(size, size, size)));
  }
}

function cage(k: Kit, full: boolean) {
  k.drum('iron', '#6a5a50', 1.0, 1.0, 0.12, { y: 0.05 }, { seg: 14 }); k.add('iron', new THREE.TorusGeometry(0.98, 0.06, 5, 20).rotateX(PI / 2), '#7a6a5e', { y: 1.15 });
  for (let i = 0; i < 12; i++) { const a = i * 0.5236, c = Math.cos(a), s = Math.sin(a); k.add('iron', tube([[c * 0.96, 0.1, s * 0.96], [c * 1.0, 1.1, s * 1.0], [c * 0.86, 1.9, s * 0.86], [c * 0.12, 2.45, s * 0.12]], [0.045, 0.04, 0.035, 0.03], { seg: 5, steps: 8 }), i % 3 ? '#5f5048' : '#7a4a30'); }
  k.add('iron', new THREE.TorusGeometry(0.2, 0.05, 5, 12), '#8a7a6c', { y: 2.62 });
  if (full) { k.add('cloth', tube([[-0.5, 0.2, 0.2], [-0.1, 0.25, 0.1], [0.3, 0.2, 0.3]], [0.05], { seg: 6, steps: 5 }), '#d8c8a4'); k.add('cloth', new THREE.SphereGeometry(0.17, 10, 8), '#e0d0ac', { x: 0.42, y: 0.28, z: -0.15 }); for (let i = 0; i < 4; i++) k.add('cloth', new THREE.TorusGeometry(0.2, 0.022, 4, 10, PI * 1.3), '#d0c098', { x: -0.2 + i * 0.11, y: 0.25, z: -0.25, ry: PI / 2 }); }
  else k.box('cloth', '#5a2024', 0.9, 0.06, 0.6, { y: 0.16, ry: 0.5 });
}

/** A squat stone with a ring through it. Everything here is tied to one. */
function post(k: Kit) {
  k.box('crypt', STONE[1], 1.35, 0.34, 1.35); k.drum('crypt', STONE[0], 0.55, 0.44, 1.5, { y: 0.3 }, { seg: 8 }); k.box('crypt', STONE[2], 1.05, 0.26, 1.05, { y: 1.78 }); k.add('crypt', new THREE.ConeGeometry(0.6, 0.55, 4).rotateY(PI / 4), STONE[0], { y: 2.3 });
  k.add('iron', new THREE.TorusGeometry(0.52, 0.07, 6, 18).rotateX(PI / 2), '#7a6a60', { y: 1.32 }); k.add('iron', new THREE.TorusGeometry(0.24, 0.06, 6, 14), '#9a8a7c', { x: 0.62, y: 1.2, ry: PI / 2 });
}

/** Steps at the rim. `k` stands on the spot where a hero takes them, with +x pointing out over the edge. */
function stair(k: Kit, up: boolean, fire: string) {
  if (up) {
    for (let i = 0; i < 6; i++) k.box('crypt', STONE[i % 2 ? 0 : 2], 2.6 - i * 0.12, 0.34 * (i + 1), 2.5, { x: 2.1 + i * 0.36 });
    for (const s of [-1, 1]) {
      k.at({ x: 2.35, z: s * 1.5 }, () => { k.box('crypt', STONE[1], 3.0, 0.5, 0.5); k.box('crypt', STONE[0], 1.9, 1.1, 0.42, { x: 0.55, y: 0.5 }); k.box('crypt', STONE[2], 2.1, 0.2, 0.58, { x: 0.55, y: 1.6 }); });
      k.box('crypt', STONE[1], 0.9, 4.9, 0.8, { x: 4.05, z: s * 1.5 }); k.box('crypt', STONE[2], 1.1, 0.26, 1.0, { x: 4.05, y: 4.6, z: s * 1.5 }); k.add('iron', new THREE.ConeGeometry(0.16, 1.1, 5), '#7a6a5e', { x: 4.05, y: 5.4, z: s * 1.5 });
    }
    for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * PI; k.box('crypt', STONE[i % 3], 0.95, i === 3 ? 0.75 : 0.52, 0.62, { x: 4.05, y: 4.05 + Math.sin(a) * 1.15, z: Math.cos(a) * 1.42, rx: PI / 2 - a }); }
    return;
  }
  // A well cut in the floor, with the first few steps still in the light.
  for (let i = 0; i < 7; i++) k.box('crypt', STONE[i % 2 ? 0 : 2], 0.36, 0.3, 2.3, { x: 0.95 + i * 0.34, y: -0.5 - i * 0.34 }, { shade: 0.9 - i * 0.12 });
  for (const s of [-1, 1]) { k.box('crypt', STONE[1], 2.3, 4, 0.12, { x: 1.9, y: -4, z: s * 1.2 }, { shade: 0.1 }); k.box('crypt', STONE[2], 2.9, 0.62, 0.36, { x: 2.0, z: s * 1.36 }); k.box('crypt', STONE[0], 0.55, 1.15, 0.55, { x: 0.62, z: s * 1.36 }); k.add('crypt', new THREE.SphereGeometry(0.25, 10, 8), STONE[2], { x: 0.62, y: 1.32, z: s * 1.36 }); }
  k.box('crypt', STONE[1], 0.12, 4, 2.4, { x: 3.1, y: -4 }, { shade: 0.1 }); k.box('crypt', STONE[2], 0.4, 0.62, 3.06, { x: 3.26 });
  k.box('glow', fire, 1.4, 0.02, 2.2, { x: 2.3, y: -3.1 }, { shade: 0.3 });
}

export function gaol(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(613), floors = zone.floors!, floorAt = (p: { x: number; z: number }) => floors.findIndex((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.r + 1);
  const rubble: Spot[] = [], bones: Spot[] = [], skulls: Spot[] = [], stairs: [Portal, number][] = zone.portals.map((p) => [p, floorAt(p)]), torn = '#6a1a20';
  floors.forEach((f, i) => {
    const links: THREE.Matrix4[] = [], great: THREE.Matrix4[] = [], [fire] = FLAME[i], last = i === 6, clear = (x: number, z: number, d: number) => stairs.every(([p]) => Math.hypot(p.x * 1.0 - x, p.z - z) > d);
    // The tower under the floor, going down until the heat hides it.
    k.at({ x: f.x, z: f.z }, () => {
      const R = f.r + 0.35;
      k.add('brick', new THREE.CylinderGeometry(R, R + 2.6, 22, 72, 6, true), '#8a7a74', { y: -11 }, { shade: 0.12 });
      k.add('crypt', lathe([[R + 0.0, -1.3], [R + 0.55, -0.9], [R + 0.6, -0.35], [R + 0.35, 0.02], [R - 0.7, 0.02]], 72), STONE[1], {}, { shade: 0.7 });
      const n = Math.round(R * 1.15);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R, near = Math.sin(a) + Math.cos(a) > -0.35;
        if (j % 4 === 0) k.box('crypt', STONE[0], 1.1, 16, 1.5, { x: Math.cos(a) * (R + 0.5), y: -16.2, z: Math.sin(a) * (R + 0.5), ry: -a }, { shade: 0.1 });
        if (j % 4 === 2) k.box('glow', fire, 0.1, 1.5, 0.36, { x: Math.cos(a) * (R + 0.32), y: -5.4, z: Math.sin(a) * (R + 0.32), ry: -a }, { shade: 0.4 });
        if (!clear(f.x + x, f.z + z, 5.2)) continue;
        // A parapet that has lost its teeth, low on the side the light comes from, and the wall of the storey above still up behind.
        if (near) { const h = r() < 0.2 ? 0.28 : 0.5 + r() * 0.45; k.box('crypt', STONE[j % 3], 0.62, h, 0.98 + r() * 0.12, { x, z, ry: -a + (r() - 0.5) * 0.06 }); }
        else {
          const d = Math.abs(Math.atan2(Math.sin(a + (3 * PI) / 4), Math.cos(a + (3 * PI) / 4))), rows = Math.max(1, Math.round((last ? 9 : 7) * (1 - d * 0.52) + (r() - 0.5) * 2.2)), pier = j % 4 === 0;
          for (let y = 0; y < rows; y++) if (!(j % 4 === 2 && (y === 2 || y === 3) && rows > 5)) k.box('crypt', STONE[Math.floor(r() * 3)], pier ? 1.35 : 0.9, 0.8, 1.02, { x: x * 1.01, y: y * 0.8, z: z * 1.01, ry: -a + (y === rows - 1 ? (r() - 0.5) * 0.14 : 0) });
          if (j % 4 === 2 && rows > 5) { k.box('glow', fire, 0.05, 1.6, 0.8, { x: x * 1.02, y: 1.6, z: z * 1.02, ry: -a }, { shade: 0.15 }); for (const q of [-0.22, 0.22]) k.add('iron', new THREE.CylinderGeometry(0.045, 0.045, 1.6, 5), '#5a4c44', { x: x * 0.99 - Math.sin(a) * q, y: 2.4, z: z * 0.99 + Math.cos(a) * q }); }
          if (pier && rows > 5) k.at({ x: x * 0.965, z: z * 0.965, ry: -a - PI / 2 }, () => { k.add('iron', new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6).rotateZ(PI / 2), '#8a7a6c', { y: 4.5 }); for (let q = 0; q < 5; q++) k.box('cloth', q % 2 ? torn : '#7f2228', 0.25, 2.4 + ((q * 7 + i) % 5) * 0.16, 0.03, { x: -0.5 + q * 0.25, y: 1.72 - ((q * 7 + i) % 5) * 0.16, z: Math.sin(q * 1.4) * 0.03 }, { shade: 0.55 }); k.add('iron', new THREE.TorusGeometry(0.24, 0.05, 5, 16), '#c8a45a', { y: 3.4, z: 0.06 }); });
        }
      }
      // A grating over the shaft in the middle. What comes up through it is hot.
      const g = shaft(zone, i); k.add('brick', new THREE.CylinderGeometry(g, g * 1.2, 16, 30, 1, true), '#b0765c', { y: -8, sx: -1 }, { shade: 1.6 });
      for (let j = -5; j <= 5; j++) { const o = (j / 5.6) * g, w = 2 * Math.sqrt(g * g - o * o); k.box('iron', '#5a4a42', 0.11, 0.07, w, { x: o, y: 0.015 }); if (j % 2) k.box('iron', '#5a4a42', w, 0.05, 0.09, { z: o, y: 0.02 }); }
      k.add('iron', new THREE.TorusGeometry(g + 0.1, 0.16, 6, 36).rotateX(PI / 2), '#6f5e54', { y: 0.02 });
    });
    fires.push({ x: f.x, y: 0.6, z: f.z, size: 0, power: last ? 1.6 : 1.1, color: '#ff6a22' });
    if (i === 2 || last) { const mark = sigil(last ? 24 : 13, last ? '#ff4a10' : '#8a4cff', last ? 0.26 : 0.34); mark.position.set(f.x, 0.04, f.z); group.add(mark); }

    const tied = zone.circles.filter((c) => (c.prop === 'post' || c.prop === 'cage') && floorAt(c) === i).sort((a, b) => Math.atan2(a.z - f.z, a.x - f.x) - Math.atan2(b.z - f.z, b.x - f.x));
    tied.forEach((c, j) => {
      k.at({ x: c.x, z: c.z, ry: c.rot }, () => (c.prop === 'cage' ? cage(k, j % 2 === 0) : post(k)));
      const b = tied[(j + 1) % tied.length], gap = Math.hypot(b.x - c.x, b.z - c.z), tip = (p: typeof c, o: typeof c): V3 => { const d = Math.hypot(o.x - p.x, o.z - p.z), q = p.prop === 'cage' ? 0 : 0.55; return [p.x + ((o.x - p.x) / d) * q, p.prop === 'cage' ? 2.6 : 1.3, p.z + ((o.z - p.z) / d) * q]; };
      if (tied.length > 1 && gap < 15 && clear((c.x + b.x) / 2, (c.z + b.z) / 2, 4.6)) slung(links, tip(c, b), tip(b, c), 0.75 + gap * 0.03, 0.3);
      // One end of an old chain, lying where it was dropped.
      if (c.prop === 'post' && !last) { const a = Math.atan2(f.z - c.z, f.x - c.x) + (r() - 0.5) * 0.7, l = 2.4 + r() * 2.2; slung(links, [c.x + Math.cos(a) * 0.62, 0.62, c.z + Math.sin(a) * 0.62], [c.x + Math.cos(a) * 1.35, 0.06, c.z + Math.sin(a) * 1.35], 0.1, 0.26); slung(links, [c.x + Math.cos(a) * 1.45, 0.06, c.z + Math.sin(a) * 1.45], [c.x + Math.cos(a + 0.35) * (1.4 + l), 0.06, c.z + Math.sin(a + 0.35) * (1.4 + l)], 0, 0.26); }
    });
    // The great chains: from each outer tower to the last one, and from its wall to the grating where he is kept.
    if (!last) { const a = Math.atan2(-f.z, -f.x); for (const q of [-0.3, 0.3]) slung(great, [f.x + Math.cos(a + q) * (f.r + 0.5), -0.9, f.z + Math.sin(a + q) * (f.r + 0.5)], [Math.cos(a + PI - q * 0.8) * (floors[6].r + 0.5), -0.9, Math.sin(a + PI - q * 0.8) * (floors[6].r + 0.5)], 2.0, 1.15); }
    else for (let j = 0; j < 4; j++) { const a = (-3 * PI) / 4 + (j - 1.5) * 0.42, c = Math.cos(a), n = Math.sin(a); k.at({ x: c * 20.3, y: 4.2, z: n * 20.3, ry: -a }, () => { k.add('iron', new THREE.TorusGeometry(0.75, 0.17, 7, 20).rotateY(0.5), '#8a786a'); k.box('iron', '#6f5e54', 0.3, 0.9, 0.9, { x: 0.35, y: 0.1 }); }); slung(great, [c * 19.9, 3.5, n * 19.9], [c * 13 + 0.3, 0.14, n * 13], 1.1, 0.62); slung(great, [c * 13, 0.12, n * 13], [c * 4.6, 0.12, n * 4.6], 0, 0.62); }
    // The chains between the towers hang below the floors, where nobody sees a shadow of theirs.
    for (const [list, shadow] of [[links, true], [great, false]] as const) {
      const mesh = new THREE.InstancedMesh(link(low ? 7 : 9), surfaceMaterial('iron', { vertexColors: false, tri: 0.9, metal: 0.8 }), list.length), tone = new THREE.Color();
      list.forEach((m, j) => { mesh.setMatrixAt(j, m); mesh.setColorAt(j, tone.set(j % 5 ? '#8f7d70' : '#a0623c').multiplyScalar(0.85 + ((j * 7) % 5) * 0.07)); });
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh);
    }

    for (let j = 0; j < (low ? 26 : 46); j++) { const a = r() * 6.283, d = f.r * (0.5 + r() * 0.47), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (!clear(x, z, 3.6) || zone.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.3)) continue; const spot = { x, z, rot: r() * 6, s: 0.8 + r() * 0.5 }; if (j % 5 === 0) skulls.push(spot); else if (j % 2) bones.push(spot); else rubble.push({ ...spot, s: 0.12 + r() * 0.24, y: 0.04 }); }
  });
  for (const c of zone.circles) if (c.prop === 'brazier') { const [fire, coal] = FLAME[floorAt(c)]; k.at({ x: c.x, z: c.z }, () => brazier(k, coal, 'crypt')); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 0.95, color: fire }); }
  for (const [p, i] of stairs) if (p.to === zone.id) {
    const f = floors[i], a = Math.atan2(p.z - f.z, p.x - f.x), up = !!p.level, next = FLAME[up ? i + 1 : i - 1][0];
    k.at({ x: p.x, z: p.z, ry: -a }, () => stair(k, up, next)); if (up) { const v = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.5).translate(0, 1.75, 0), veil(next)); v.position.set(p.x + Math.cos(a) * 3.95, 1.95, p.z + Math.sin(a) * 3.95); v.rotation.y = -a - PI / 2; v.renderOrder = 2; group.add(v); }
    fires.push({ x: p.x + Math.cos(a) * 1.5, y: 1.4, z: p.z + Math.sin(a) * 1.5, size: 0, power: up ? 1.2 : 0.7, color: next });
  }
  gateFor(k, group, fires, 'gaol', { ...zone.portals[0] }, '#b0a49e', 'crypt');
  instanced(group, pebble(21, 0.7), rockMaterial(0.7), rubble, '#9a8e8a', 65, false);
  const ivory = surfaceMaterial('plaster', { vertexColors: false, tri: 0.8 }); instanced(group, bone(low), ivory, bones, '#e8d8b4', 66, false); instanced(group, skull(low), ivory, skulls, '#f0e0bc', 67, false);
  const sea = lava(); sea.position.y = -17; group.add(sea);
}
