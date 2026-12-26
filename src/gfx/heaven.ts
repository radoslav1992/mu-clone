import * as THREE from 'three';
import { pathDistance, rng, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import { sigil } from './ground';
import type { Kit } from './kit';
import { brazier, lathe, spots, type Stage } from './lands';
import { boulder, brokenColumn, iceCluster, iceMaterial, instanced, join, rockMaterial, type Spot } from './nature';
import { tube } from './sculpt';
import { shafts } from './sea';
import { surfaceMaterial } from './surfaces';

/** The Firmament: what is left of a palace after whatever held it up went away. */

const PI = Math.PI, PALE = ['#fff6ea', '#efe6f4', '#e2d8ee', '#fff0d8'], GOLD = '#e8b860';

/** One paving stone of the old floor, hanging a hand's breadth lower or higher than its neighbours. */
function slab(k: Kit, x: number, z: number, w: number, d: number, ry: number, r: () => number, loose = 0) {
  const y = -0.5 - r() * 0.07 - loose * (0.1 + r() * 0.8);
  k.box('marble', PALE[Math.floor(r() * 4)], w, 0.46, d, { x, y, z, ry: ry + loose * (r() - 0.5) * 0.7, rx: loose * (r() - 0.5) * 0.4, rz: loose * (r() - 0.5) * 0.4 }, { shade: 0.62 });
  const root = 1.1 + r() * 1.3; if (!loose && r() < 0.3) k.add('marble', new THREE.ConeGeometry(w * 0.55, root, 5).rotateX(PI), '#a89cc0', { x: x + (r() - 0.5) * 0.5, y: y - root / 2 + 0.1, z: z + (r() - 0.5) * 0.5, ry: r() * 6 }, { shade: 0.4 });
}

/** A round floor laid in rings, crumbling toward its edge. */
function rotunda(k: Kit, x: number, z: number, radius: number, r: () => number, taken: (x: number, z: number) => boolean) {
  k.drum('marble', PALE[3], 1.15, 1.2, 0.46, { x, y: -0.49, z }, { seg: 20 });
  for (let R = 2.2, row = 0; R < radius; R += 2.02, row++) {
    const n = Math.max(6, Math.round((R * PI * 2) / 2.1)), w = (R * PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) / 2) / n) * PI * 2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R, edge = Math.max(0, (R - radius + 4.4) / 4.4);
      if (taken(px, pz) || r() < edge * 0.62) continue;
      if (row === 1) k.box('iron', GOLD, w * 0.8, 0.012, 0.09, { x: x + Math.cos(a) * (R + 0.7), y: -0.02, z: z + Math.sin(a) * (R + 0.7), ry: PI / 2 - a });
      slab(k, px, pz, w - 0.05, 1.96, PI / 2 - a, r, r() < edge * 0.5 ? 1 : 0);
    }
  }
}

/** Rock with a flat top and a long root, as if somebody had pulled a hill up by the grass. */
function islet(seed: number) {
  const r = rng(seed), parts = [boulder(seed, 4, 0.5).scale(1.35, 0.8, 1.25).translate(0, 0.05, 0)];
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), d = i ? 0.35 + r() * 0.45 : 0, l = i ? 0.7 + r() * 0.8 : 2.2; parts.push(boulder(seed + 3 + i, 2, 1).scale(i ? 0.4 : 0.75, l, i ? 0.42 : 0.7).translate(Math.cos(a) * d, -0.5 - l * 0.55, Math.sin(a) * d)); }
  return join(parts);
}

function throne(k: Kit) {
  for (let i = 0; i < 3; i++) k.box('marble', PALE[i], 6.4 - i * 1.15, 0.42, 5.8 - i * 1.0, { y: -0.1 + i * 0.4, z: -i * 0.14 });
  k.at({ y: 1.12, z: -0.5 }, () => {
    k.box('marble', PALE[0], 2.3, 1.0, 1.7); k.box('cloth', '#5a2a7a', 1.7, 0.16, 1.4, { y: 1.0, z: 0.1 });
    for (const s of [-1, 1]) { k.box('marble', PALE[1], 0.42, 1.7, 1.8, { x: s * 1.25 }); k.add('iron', new THREE.SphereGeometry(0.27, 14, 10), GOLD, { x: s * 1.25, y: 1.85, z: 0.75 }); k.box('marble', PALE[0], 0.55, 4.4, 0.6, { x: s * 1.25, z: -0.75 }); k.add('iron', new THREE.ConeGeometry(0.22, 1.2, 6), GOLD, { x: s * 1.25, y: 5.0, z: -0.75 }); }
    k.box('marble', PALE[1], 2.1, 4.0, 0.4, { z: -0.8 }); k.box('cloth', '#5a2a7a', 1.3, 2.2, 0.1, { y: 1.3, z: -0.56 });
  });
  // The sun that stood behind it, in pieces, still in its place.
  k.at({ y: 5.3, z: -1.9 }, () => {
    k.add('iron', new THREE.TorusGeometry(1.0, 0.1, 8, 40), GOLD); k.add('glow', new THREE.CircleGeometry(0.72, 32), '#ffcf80', { z: 0.02 }, { shade: 0.5 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2, out = i % 2 ? 0.14 : 0, lost = i === 5 || i === 11; if (lost) continue; k.add('iron', lathe([[0, 0], [0.13, 0.35], [0, i % 2 ? 1.7 : 2.6]], 4).scale(1, 1, 0.4), GOLD, { x: Math.cos(a) * (1.25 + out), y: Math.sin(a) * (1.25 + out), rz: a - PI / 2 }, { shade: 1 }); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2 + 0.1; if (i === 4 || i === 10) continue; k.box('marble', PALE[i % 4], 1.62, 0.55, 0.42, { x: Math.cos(a) * 4.2, y: Math.sin(a) * 4.2 - 0.27, z: ((i * 5) % 3) * 0.12 - 0.1, rz: a + PI / 2 }); }
  });
}

export function heaven(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(4471), laid = new Map<string, [number, number][]>(), key = (x: number, z: number) => `${Math.round(x / 3)},${Math.round(z / 3)}`;
  const put = (x: number, z: number) => { const q = key(x, z), t = laid.get(q); if (t) t.push([x, z]); else laid.set(q, [[x, z]]); };
  const near = (x: number, z: number, d: number) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (laid.get(key(x + i * 3, z + j * 3))?.some(([a, b]) => Math.hypot(a - x, b - z) < d)) return true; return false; };
  // Round floors first, and then the roads that ran between them.
  const [lx, lz] = zone.lord!.at[0], rounds: [number, number, number][] = [[lx, lz, 13.5], [zone.spawn.x, zone.spawn.z, 6.5], [0, 0, 7], ...zone.camps.filter((c) => c.mob === 'starknight').map((c): [number, number, number] => [c.x, c.z, 8.5])];
  for (const [x, z, R] of rounds) rotunda(k, x, z, R, r, () => false);
  const onRound = (x: number, z: number) => rounds.some(([a, b, R]) => Math.hypot(a - x, b - z) < R - 0.6);
  for (const path of zone.paths) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 2.06), dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let j = 0; j < n; j++) for (const w of [0, -1, 1]) {
      const t = ((j + 0.5) / n) * len, off = w * 2.08 + (j % 2 ? 0.1 : -0.1), x = ax + dx * t - dz * off, z = az + dz * t + dx * off;
      if (onRound(x, z) || near(x, z, 1.7)) continue;
      put(x, z); if (w && r() < 0.13) continue;
      slab(k, x, z, 2.0, 2.0, Math.atan2(dx, dz), r, w && r() < 0.16 ? 0.7 : 0);
      if (!w && j % 3 === 0) k.add('iron', new THREE.CircleGeometry(0.42, 4).rotateX(-PI / 2), GOLD, { x, y: -0.012, z, ry: Math.atan2(dx, dz) }, { shade: 1 });
    }
  }
  // Pieces that broke away and never fell far.
  for (let i = 0; i < (low ? 160 : 340); i++) { const x = (r() * 2 - 1) * 70, z = (r() * 2 - 1) * 70, p = pathDistance(zone, x, z); if (p < 3.6 || p > 10 || onRound(x, z)) continue; const q = 0.3 + r() * 0.8; k.box('marble', PALE[Math.floor(r() * 4)], q, q * (0.3 + r() * 0.4), q * (0.6 + r() * 0.6), { x, y: -0.9 + r() * 0.5, z, rx: r() * 2, ry: r() * 6, rz: r() * 2 }, { shade: 0.6 }); }

  const cols = spots(zone, 'column').map((c, i) => ({ ...c, tilt: i % 4 === 1 ? 0.13 : 0 })); instanced(group, brokenColumn(), surfaceMaterial('marble', { vertexColors: false, tri: 0.28 }), cols, '#fff2e4', 121, true, 0.12);
  cols.forEach((c, i) => { slab(k, c.x, c.z, 2.3 * c.s, 2.3 * c.s, c.rot, r); k.add('marble', new THREE.ConeGeometry(1.1 * c.s, 2.4, 6).rotateX(PI), '#a89cc0', { x: c.x, y: -1.6, z: c.z }, { shade: 0.35 }); k.add('iron', new THREE.TorusGeometry(0.56 * c.s, 0.07, 6, 24).rotateX(PI / 2), GOLD, { x: c.x, y: 0.62 * c.s, z: c.z }); if (i % 3 === 0) k.add('cloth', tube([[c.x, 3.2 * c.s, c.z], [c.x + 0.6, 2.6 * c.s, c.z + 0.5], [c.x + 1.0, 1.4, c.z + 0.8], [c.x + 0.9, 0.4, c.z + 1.1]], [0.05, 0.16, 0.2, 0.06], { seg: 6, steps: 10 }), '#6a3a92'); });
  const gem = iceMaterial('#8a6ad0', [0.16, 0.08, 0.30]), shards = spots(zone, 'crystal'); for (let v = 0; v < 2; v++) instanced(group, iceCluster(70 + v * 5), gem, shards.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: -0.15 })), '#ffffff', 122 + v, true, 0.3);
  for (const c of shards) fires.push({ x: c.x, y: 1, z: c.z, size: 0, power: 0.45, color: '#b088ff' });
  const rocks = spots(zone, 'skyrock'), stone = rockMaterial(0.4); for (let v = 0; v < 2; v++) instanced(group, islet(151 + v * 20), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.1 })), '#e4d8f0', 124 + v);
  // Crystals root under the crystals, too, or they would seem to float on nothing.
  const under: Spot[] = shards.map((c) => ({ ...c, y: -0.5, s: c.s * 0.75 })); instanced(group, islet(171), stone, under, '#d8ccec', 126);
  for (const c of zone.circles) if (c.prop === 'brazier') { k.at({ x: c.x, z: c.z }, () => brazier(k, ['#ffe0a0', '#ffa850'], 'marble')); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1, color: '#ffc070' }); }
  const seat = zone.boxes[0]; k.at({ x: seat.x, z: seat.z, ry: PI / 4 }, () => throne(k)); fires.push({ x: seat.x + 2.4, y: 3, z: seat.z + 2.4, size: 0, power: 1.6, color: '#ffc878' });
  const star = sigil(20, '#c8a0ff', 0.4); star.position.set(lx, 0.03, lz); group.add(star); const small = sigil(9, '#ffc870', 0.32); small.position.set(0, 0.03, 0); group.add(small);
  gateFor(k, group, fires, 'sky', zone.portals[0], '#fff4e6', 'marble');
  group.add(shafts(low ? 12 : 24, [0.46, 0.34, 0.36]));
}
