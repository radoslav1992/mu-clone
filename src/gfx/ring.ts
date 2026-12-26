import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PIT_GATE, PIT_RAIL, rng, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import { rags } from './halls';
import { brazier, lathe, spots, type Stage } from './lands';
import { tube } from './sculpt';
import { lit } from './shading';

/**
 * Hollowring: a ring of stands around a pit of sand. The camera always looks from the south-east, so the
 * stands there are low and thinly filled, and the ones across the pit rise high enough to be a backdrop.
 */
const PI = Math.PI, ROWS = 9, RUN = 1.15, INNER = 22.6, FIRST = INNER + 0.72, STONE = ['#b8aa98', '#a69884', '#c6b8a4'];
/** 0 across the pit from the camera, 1 right in front of it. */
const near = (a: number) => THREE.MathUtils.smoothstep((Math.cos(a) + Math.sin(a)) * Math.SQRT1_2, -0.25, 0.6);
const wallH = (a: number) => 2.15 - 1.65 * near(a);
const rise = (a: number) => 0.62 - 0.3 * near(a);
const top = (a: number, row: number) => wallH(a) - 0.35 + rise(a) * row;
/** Where the box with the empty chair stands, and how far it reaches to either side. */
const THRONE = -0.75 * PI, WIDE = 0.15;
const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const AISLES = Array.from({ length: 10 }, (_, i) => THRONE + ((i + 0.5) / 10) * PI * 2);

/** One step of the stands all the way round: the tread, the front of it, and a lip that throws a line of shadow. */
function step(row: number, from: number, to: number) {
  const n = 120, r = FIRST + row * RUN, pos: number[] = [];
  const quad = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, c: THREE.Vector3Tuple, d: THREE.Vector3Tuple) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, at = (q: number, d: number, y: number): THREE.Vector3Tuple => [Math.cos(q) * d, y, Math.sin(q) * d], ya = top(a, row), yb = top(b, row);
    quad(at(a, r - 0.07, ya), at(b, r - 0.07, yb), at(b, r + RUN, yb), at(a, r + RUN, ya));
    quad(at(a, r - 0.07, ya - 0.11), at(b, r - 0.07, yb - 0.11), at(b, r - 0.07, yb), at(a, r - 0.07, ya));
    quad(at(a, r, ya - rise(a) - 0.05), at(b, r, yb - rise(b) - 0.05), at(b, r, yb - 0.1), at(a, r, ya - 0.1));
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function arena(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(613), R = zone.pit!.r, mid = R + PIT_RAIL / 2;
  /** Stands something on a circle with its face to the middle. */
  const round = (a: number, d: number, y: number, build: () => void) => k.at({ x: Math.cos(a) * d, y, z: Math.sin(a) * d, ry: -PI / 2 - a }, build);

  // ---- the stands
  for (let row = 0; row < ROWS; row++) k.add('flag', step(row, THRONE, THRONE + PI * 2), STONE[row % 3], {}, { shade: 0.86 });
  const N = 72;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * PI * 2, h = wallH(a), w = (INNER * 2 * PI) / N, far = near(a) < 0.5;
    round(a, INNER + 0.35, 0, () => {
      k.box('brick', STONE[i % 3], w + 0.02, h, 0.7, {}, { shade: 0.55 });
      k.box('flag', '#cabca8', w + 0.04, 0.17, 0.92, { y: h });
      if (far && i % 3 === 0) { k.box('brick', '#c6b8a4', 0.62, h - 0.08, 0.3, { z: 0.42 }, { shade: 0.6 }); k.box('flag', '#cabca8', 0.78, 0.2, 0.42, { y: h - 0.24, z: 0.44 }); }
    });
  }
  for (const a of AISLES) for (let row = 0; row < ROWS; row++) round(a, FIRST + row * RUN - 0.24, top(a, row) - rise(a), () => k.box('flag', '#b8a68c', 1.25, rise(a) * 0.52, 0.5, {}, { shade: 0.9 }));

  // ---- the arcade behind the last row, whole in places
  const back = FIRST + ROWS * RUN + 0.75, bays = 46;
  for (let i = 0; i < bays; i++) {
    const a = (i / bays) * PI * 2, b = ((i + 0.5) / bays) * PI * 2, w = (back * 2 * PI) / bays, y = top(a, ROWS) - 0.7;
    if (near(a) > 0.2) continue;
    const gone = i % 9 === 4, H = 3.7;
    round(a, back, y, () => {
      k.box('brick', STONE[i % 3], 1.0, gone ? 1.9 + (i % 4) * 0.4 : H, 1.0, {}, { shade: 0.7 });
      k.box('flag', '#b8aa98', 1.24, 0.3, 1.24);
      if (!gone) k.box('flag', '#cabca8', 1.3, 0.26, 1.3, { y: H });
    });
    if (gone || i % 9 === 3 || near(b) > 0.2) continue;
    const span = w - 1.05;
    round(b, back, y + H + 0.26, () => {
      for (let q = 0; q < 7; q++) { const t = ((q + 0.5) / 7) * PI, key = q === 3; k.box('brick', STONE[q % 3], 0.66, key ? 0.72 : 0.56, key ? 1.05 : 0.9, { x: Math.cos(t) * (span / 2 + 0.24), y: Math.sin(t) * (span / 2 + 0.24) - 0.28, rz: t - PI / 2 }); }
      k.box('brick', STONE[(i + 1) % 3], w + 0.06, 0.62, 0.86, { y: span / 2 + 0.5 }); k.box('flag', '#cabca8', w + 0.08, 0.2, 1.12, { y: span / 2 + 1.12 });
    });
  }

  // ---- the box. The best seat in the ring, and nobody has sat in it for as long as anyone can remember.
  round(THRONE, INNER + 0.1, 0, () => {
    const H = 2.75, W = 7.2, D = 5.4, gold = '#d0a452';
    k.box('brick', '#c6b8a4', W, H, D, { z: -D / 2 + 0.5 }, { shade: 0.6 }); k.box('flag', '#cabca8', W + 0.3, 0.2, D + 0.3, { y: H, z: -D / 2 + 0.5 });
    for (const x of [-1, 1]) {
      for (const z of [0.2, -4.4]) { k.drum('marble', '#e8dcc8', 0.24, 0.2, 3.5, { x: x * 3.2, y: H + 0.2, z }, { seg: 14 }); k.box('flag', '#cabca8', 0.62, 0.24, 0.62, { x: x * 3.2, y: H + 0.2, z }); k.add('iron', lathe([[0.2, 0], [0.3, 0.16], [0.34, 0.3], [0, 0.3]], 14), gold, { x: x * 3.2, y: H + 3.6, z }); }
      k.box('iron', gold, 0.09, 0.07, 4.6, { x: x * 3.2, y: H + 1.05, z: -2.1 });
      for (let i = 0; i < 9; i++) k.box('iron', '#a88444', 0.05, 0.85, 0.05, { x: x * 3.2, y: H + 0.2, z: -0.25 - i * 0.48 });
    }
    for (const [x, w] of [[-2.35, 1.5], [2.35, 1.5]]) k.box('iron', gold, w, 0.07, 0.09, { x, y: H + 1.05, z: 0.2 });
    // A canopy of heavy cloth, sagging between its poles.
    const cloth = new THREE.PlaneGeometry(W - 0.2, D - 0.2, 18, 12).rotateX(-PI / 2), p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (W / 2), v = p.getZ(i) / (D / 2); p.setY(i, 0.9 * (1 - u * u) - 0.35 * (1 - (2 * Math.abs(u) - 1) ** 2) - 0.12 * (1 - v * v) + Math.sin(v * 9) * 0.03); }
    cloth.computeVertexNormals();
    k.add('cloth', cloth, '#8a2630', { y: H + 3.95, z: -2.1 }); k.add('cloth', cloth.clone().scale(1, -1, 1), '#5c1820', { y: H + 3.93, z: -2.1 });
    for (let i = 0; i < 11; i++) k.add('cloth', new THREE.CylinderGeometry(0.34, 0.34, 0.05, 12, 1, false, 0, PI).rotateX(PI / 2).rotateZ(PI), i % 2 ? '#c8983c' : '#8a2630', { x: -3.3 + i * 0.66, y: H + 4.0 + 0.9 * (1 - ((-3.3 + i * 0.66) / 3.6) ** 2) - 0.35 * (1 - (2 * Math.abs((-3.3 + i * 0.66) / 3.6) - 1) ** 2), z: 0.55 });
    // The chair.
    k.box('flag', '#b8aa98', 2.6, 0.26, 2.2, { y: H + 0.2, z: -2.2 });
    k.box('wood', '#6a3f2c', 1.15, 0.5, 0.95, { y: H + 0.46, z: -2.3 }); k.box('cloth', '#7a1f26', 0.95, 0.12, 0.85, { y: H + 0.95, z: -2.24 }); k.box('wood', '#6a3f2c', 1.15, 1.75, 0.18, { y: H + 0.46, z: -2.76 }); k.box('cloth', '#7a1f26', 0.8, 1.05, 0.06, { y: H + 1.02, z: -2.65 });
    for (const x of [-1, 1]) { k.box('wood', '#6a3f2c', 0.16, 0.82, 0.95, { x: x * 0.58, y: H + 0.46, z: -2.3 }); k.add('iron', new THREE.SphereGeometry(0.12, 12, 10), gold, { x: x * 0.58, y: H + 1.34, z: -1.88 }); k.add('iron', new THREE.ConeGeometry(0.09, 0.5, 8), gold, { x: x * 0.52, y: H + 2.44, z: -2.76 }); }
    k.add('iron', new THREE.TorusGeometry(0.3, 0.045, 8, 26, PI * 1.35).rotateZ(-PI * 0.175), gold, { y: H + 2.45, z: -2.76 });
    for (const x of [-1, 1]) k.at({ x: x * 2.35, y: H + 0.2, z: -1.1 }, () => brazier(k));
  });
  for (const x of [-1, 1]) { const a = THRONE, c = Math.cos(a), n = Math.sin(a), d = INNER + 1.2; fires.push({ x: c * d - n * x * 2.35, y: 4.35, z: n * d + c * x * 2.35, size: 0.95, power: 0.9 }); }

  // ---- the rail and its four gates
  const cut = Math.asin((PIT_GATE + 0.05) / mid), blocks = 11;
  for (let q = 0; q < 4; q++) for (let i = 0; i < blocks; i++) {
    const a = q * (PI / 2) + cut + ((i + 0.5) / blocks) * (PI / 2 - cut * 2), w = ((PI / 2 - cut * 2) / blocks) * (mid + 0.5), far = near(a) < 0.5, h = far ? 1.0 : 0.62;
    round(a, mid, 0, () => {
      k.box('brick', STONE[(i + q) % 3], w - 0.03, h, PIT_RAIL * 0.86, {}, { shade: 0.6 }); k.box('flag', '#cabca8', w + 0.02, 0.15, PIT_RAIL, { y: h });
      if (!far) return;
      if (i % 2) { const dye = ['#a02a34', '#d0a040', '#3a8480', '#4a5a98'][((i >> 1) + q) % 4]; k.add('cloth', new THREE.CylinderGeometry(0.4, 0.4, 0.05, 22).rotateX(PI / 2), dye, { y: 0.52, z: 0.46 }, { shade: 1 }); k.add('iron', new THREE.TorusGeometry(0.4, 0.035, 6, 24), '#c8b088', { y: 0.52, z: 0.47 }); k.add('iron', new THREE.SphereGeometry(0.12, 12, 8), '#d8bc84', { y: 0.52, z: 0.49, sz: 0.7 }); for (let q = 0; q < 4; q++) k.box('iron', '#c8b088', 0.045, 0.27, 0.02, { x: Math.sin(q * PI / 2) * 0.25, y: 0.52 + Math.cos(q * PI / 2) * 0.25 - 0.135, z: 0.49, rz: 0 }); }
      for (const x of [-0.3, 0.3]) k.add('iron', new THREE.ConeGeometry(0.045, 0.42, 6), '#9a8c78', { x: x * w, y: h + 0.34 });
    });
  }
  for (let q = 0; q < 4; q++) for (const e of [-1, 1]) {
    const a = q * (PI / 2) + e * (cut + 0.012), far = near(q * (PI / 2)) < 0.5, h = far ? 2.7 : 1.05;
    round(a, mid, 0, () => {
      k.box('brick', '#a69884', 1.25, 0.34, 1.35); k.box('brick', '#c6b8a4', 0.95, h, 1.05, { y: 0.3 }, { shade: 0.65 }); k.box('flag', '#cabca8', 1.3, 0.24, 1.38, { y: h + 0.3 });
      k.add('iron', lathe([[0.1, 0], [0.16, 0.12], [0.42, 0.26], [0.46, 0.44], [0.38, 0.4], [0.2, 0.3]], 16), '#a08868', { y: h + 0.54 });
      for (let i = 0; i < 5; i++) k.add('glow', new THREE.IcosahedronGeometry(0.13, 0), i % 2 ? '#ff8a30' : '#ff4a10', { x: Math.cos(i * 2.4) * 0.14, z: Math.sin(i * 2.4) * 0.14, y: h + 0.9, ry: i }, { shade: 0.3 });
      if (far) k.box('iron', '#8a7a62', 0.1, 1.5, 0.08, { x: e * 0.42, y: 0.8, z: 0.54 });
    });
    fires.push({ x: Math.cos(a) * mid, y: h + 1.0, z: Math.sin(a) * mid, size: 0.8, power: 0.7 });
  }
  for (const c of spots(zone, 'brazier')) { k.at({ x: c.x, z: c.z, ry: c.rot }, () => brazier(k)); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1.15, power: 1.1 }); }

  // ---- the ring the place is named for: dark slabs, older than the sand, and nothing in the middle of them
  for (let i = 0; i < 34; i++) {
    if (i % 11 === 7) continue;
    const a = (i / 34) * PI * 2, w = (5.3 * 2 * PI) / 34;
    round(a, 5.3, -0.1 + (r() - 0.5) * 0.02, () => k.box('crypt', i % 2 ? '#a89a86' : '#8e806e', w - 0.05, 0.13, 0.92, { rx: (r() - 0.5) * 0.02, rz: (r() - 0.5) * 0.02 }, { shade: 0.9 }));
  }
  // What was dropped by those who did not come back for it, along the foot of the far wall.
  for (let i = 0; i < 9; i++) {
    const a = THRONE + (r() - 0.5) * 2.4, d = R - 0.62 - r() * 0.25;
    round(a, d, 0, () => { if (i % 3) k.add('iron', new THREE.ConeGeometry(0.055, 1.15, 4).rotateX(PI), '#b8b2a8', { y: 0.45, rx: (r() - 0.5) * 0.8, rz: (r() - 0.5) * 0.9 }); else k.box('wood', '#8a6c50', 0.07, 1.5, 0.07, { rx: -0.35, rz: (r() - 0.5) * 0.6 }); });
  }

  // ---- cloth on the wall and flags along the top
  const hung: Parameters<typeof rags>[0] = [], flags: Parameters<typeof rags>[0] = [];
  for (let i = 0; i < N; i += 3) {
    const a = ((i + 2) / N) * PI * 2;
    if (near(a) > 0.12 || off(a, THRONE) < WIDE + 0.06) continue;
    hung.push({ x: Math.cos(a) * (INNER - 0.06), y: wallH(a) + 0.1, z: Math.sin(a) * (INNER - 0.06), ry: -PI / 2 - a, w: 1.5, h: 1.75 });
  }
  for (const x of [-2.6, 2.6]) { const c = Math.cos(THRONE), n = Math.sin(THRONE), d = INNER - 0.55; hung.push({ x: c * d - n * x, y: 2.8, z: n * d + c * x, ry: -PI / 2 - THRONE, w: 1.5, h: 2.5 }); }
  for (let i = 0; i < bays; i += 3) {
    const a = ((i + 0.0) / bays) * PI * 2, y = top(a, ROWS) + 3.3;
    if (near(a) > 0.2 || i % 9 === 4) continue;
    const x = Math.cos(a) * back, z = Math.sin(a) * back;
    k.add('iron', new THREE.CylinderGeometry(0.045, 0.06, 4.4, 7), '#8a7a62', { x, y: y + 2.2, z }); k.add('iron', new THREE.SphereGeometry(0.12, 8, 6), '#c8a050', { x, y: y + 4.45, z });
    flags.push({ x, y: y + 4.25, z, ry: 0.785 + (r() - 0.5) * 0.8, w: 1.3, h: 2.9 });
  }
  group.add(rags(hung, '#5c161e', '#b08a48'), rags(flags, '#8a5a1c', '#4a1218'));
  // Oil lamps at the heads of the stairs.
  for (const a of AISLES) if (near(a) < 0.35) for (const row of low ? [4] : [2, 6]) for (const e of [-1, 1]) {
    const d = FIRST + row * RUN + 0.3, b = a + (e * 0.86) / d, x = Math.cos(b) * d, z = Math.sin(b) * d, y = top(b, row);
    k.drum('iron', '#8a7a62', 0.06, 0.035, 1.35, { x, y, z }, { seg: 6 }); k.add('iron', lathe([[0.03, 0], [0.16, 0.07], [0.18, 0.15], [0.05, 0.1]], 10), '#a08868', { x, y: y + 1.32, z }); k.add('glow', new THREE.IcosahedronGeometry(0.08, 0), '#ff8a30', { x, y: y + 1.44, z });
    fires.push({ x, y: y + 1.45, z, size: 0.42, power: 0.35 });
  }
  gateFor(k, group, fires, 'arena', zone.portals[0], '#cabca8', 'sandstone');
  return new Crowd(group, low, zone);
}

// ---------------------------------------------------------------- the crowd

const DYES = ['#7a2c30', '#8a5a2c', '#4a5a3a', '#3a4a66', '#a8926a', '#5a3a52', '#6a6258', '#b07c34', '#2f5a5a', '#8c4a34', '#c4b594', '#44383a'], HAIR = ['#2a1c14', '#4a3020', '#6a4426', '#8a7a68', '#1a1414', '#a8743a'], SKIN = ['#c49a7c', '#a87a5c', '#d0a88c', '#8a6048'];

/** One onlooker in a cloak. `aUp` says how far each point moves when the arms go up, `aKind` which of the colours it takes. */
function onlooker(plain: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, kind: number, up?: (x: number, y: number, z: number) => [number, number, number]) => {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, lift = new Float32Array(p.count * 3), of = new Float32Array(p.count).fill(kind);
    if (up) for (let i = 0; i < p.count; i++) lift.set(up(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    q.deleteAttribute('uv');
    q.setAttribute('aUp', new THREE.BufferAttribute(lift, 3)).setAttribute('aKind', new THREE.BufferAttribute(of, 1));
    parts.push(q);
  };
  const seg = plain ? 5 : 8;
  put(new THREE.LatheGeometry([[0.27, 0], [0.24, 0.5], [0.19, 0.95], [0.24, 1.3], [0.2, 1.42], [0.07, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)), seg).scale(1, 1, 0.78), 0);
  put(new THREE.SphereGeometry(0.115, plain ? 5 : 8, plain ? 4 : 6).scale(0.9, 1.12, 1).translate(0, 1.61, 0.01), 1);
  put(new THREE.SphereGeometry(0.128, plain ? 5 : 8, plain ? 3 : 5, 0, PI * 2, 0, PI * 0.56).scale(0.95, 1.1, 1.02).rotateX(-0.42).translate(0, 1.625, -0.012), 2);
  // An arm hangs by the side. Raised, every point of it swings about the shoulder.
  for (const e of [-1, 1]) {
    const lift = (x: number, y: number, z: number): [number, number, number] => { const d = Math.max(0, 1.36 - y), tilt = 0.32 * e, sx = e * 0.24; return [sx + e * d * Math.sin(Math.abs(tilt)) + (x - sx) * 0.4 - x, 1.36 + d * 1.02 - y, z * 0.7 + 0.08 - z]; };
    put(tube([[e * 0.22, 1.36, 0], [e * 0.29, 1.12, 0.03], [e * 0.28, 0.9, 0.1]], [0.07, 0.058, 0.045], { seg: plain ? 4 : 5, steps: 2 }), 0, lift);
    put(new THREE.SphereGeometry(0.05, 5, 4).translate(e * 0.28, 0.85, 0.12), 1, lift);
  }
  return mergeGeometries(parts);
}

/** Everyone who came to watch. They mill about, and jump up when somebody falls. */
export class Crowd {
  private loud = { value: 0 };
  constructor(group: THREE.Group, low: boolean, zone: Zone) {
    const r = rng(99), m = lit(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'crowd', {
      uniforms: { uLoud: this.loud },
      vPars: 'attribute vec3 aUp, aDye, aSkin, aHair; attribute float aKind; attribute vec2 aSeed; uniform float uTime, uLoud; varying vec3 vDye;',
      vBegin: `{ float ph = aSeed.x * 6.283, mood = clamp(uLoud * 1.7 - aSeed.y * 0.7, 0.0, 1.0), beat = uTime * (6.0 + aSeed.y * 4.0) + ph;
        float idle = smoothstep(0.93, 1.0, sin(uTime * (0.21 + aSeed.y * 0.2) + ph * 3.0)) * 0.9, up = clamp(max(mood, idle) * (0.78 + 0.22 * sin(beat)), 0.0, 1.0);
        vDye = (aKind < 0.5 ? aDye : aKind < 1.5 ? aSkin : aHair) * mix(0.42, 1.0, smoothstep(0.0, 1.25, position.y));
        transformed += aUp * up; transformed.y += abs(sin(beat * 0.5)) * 0.17 * mood; transformed.x += sin(uTime * 0.8 + ph) * 0.03 * position.y; transformed.z += (sin(uTime * 0.63 + ph * 2.0) * 0.02 + 0.05 * mood) * position.y; }`,
      fPars: 'varying vec3 vDye;', map: 'diffuseColor.rgb = vDye;',
    });
    type Seat = { x: number; y: number; z: number; ry: number; s: number };
    const blocks = new Map<string, { plain: boolean; seats: Seat[] }>(), gate = Math.atan2(zone.portals[0].z, zone.portals[0].x);
    for (let row = 0; row < ROWS; row++) {
      const d = FIRST + row * RUN + 0.62, step = (low ? 1.08 : 0.8) / d;
      for (let a = -PI; a < PI; a += step) {
        const b = a + (r() - 0.5) * step * 0.45, n = near(b);
        // Nobody stands where they would block the view, on the stairs, in the box, or over the gate.
        if ((n > 0.45 && row < 4) || r() > (n > 0.45 ? 0.34 : 0.8 - row * 0.02) || AISLES.some((q) => off(b, q) * d < 1.05) || (row < 5 && off(b, THRONE) < WIDE + 0.02) || (row < 3 && off(b, gate) < 0.14)) continue;
        const plain = low || row > 3, key = `${Math.floor(((b + PI) / (PI * 2)) * 12)}${plain}`, e = blocks.get(key) ?? { plain, seats: [] };
        e.seats.push({ x: Math.cos(b) * d, y: top(b, row), z: Math.sin(b) * d, ry: -PI / 2 - b + (r() - 0.5) * 0.5, s: 0.92 + r() * 0.16 });
        blocks.set(key, e);
      }
    }
    const fine = onlooker(false), rough = onlooker(true), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const { plain, seats } of blocks.values()) {
      const g = (plain ? rough : fine).clone(), mesh = new THREE.InstancedMesh(g, m, seats.length);
      const data = (size: number, of: (i: number) => number[]) => new THREE.InstancedBufferAttribute(Float32Array.from(seats.flatMap((_, i) => of(i))), size), pick = (from: string[]) => c.set(from[Math.floor(r() * from.length)]).multiplyScalar(0.42 + r() * 0.4).toArray();
      g.setAttribute('aDye', data(3, () => pick(DYES)));
      g.setAttribute('aSkin', data(3, () => pick(SKIN)));
      // A third of them keep their hoods up.
      const dye = g.attributes.aDye;
      g.setAttribute('aHair', data(3, (i) => (r() < 0.34 ? [dye.getX(i) * 0.8, dye.getY(i) * 0.8, dye.getZ(i) * 0.8] : pick(HAIR))));
      g.setAttribute('aSeed', data(2, () => [r(), r()]));
      seats.forEach((q, i) => mesh.setMatrixAt(i, M.compose(new THREE.Vector3(q.x, q.y, q.z), Q.setFromAxisAngle(Y, q.ry), new THREE.Vector3(q.s, q.s, q.s))));
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  /** How loud they are at the moment, from 0 to 1. */
  get noise() { return this.loud.value; }
  cheer(k: number) { this.loud.value = Math.min(1.6, Math.max(this.loud.value, k)); }
  update(dt: number) { this.loud.value = Math.max(0, this.loud.value - dt * 0.34); }
}
