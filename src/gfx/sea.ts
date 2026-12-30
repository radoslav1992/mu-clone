import * as THREE from 'three';
import { pathDistance, rng, type Zone } from '../../shared/world';
import { gateFor } from './gate';
import { plumes } from './ground';
import type { Kit } from './kit';
import { lathe, open, ruin, spots, type Stage } from './lands';
import { heroGeometry, outfit } from './models';
import { boulder, brokenColumn, instanced, join, rockMaterial, type Spot } from './nature';
import { posed } from './rig';
import { tube, type V3 } from './sculpt';
import { PEEK, lit, world } from './shading';
import { surfaceMaterial } from './surfaces';
import { fbm } from './textures';

/** Thalmere, the drowned city. */

/** Antler coral: every branch forks twice. */
function antler(seed: number, low: boolean) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  const grow = (from: V3, dir: V3, len: number, w: number, left: number) => {
    const to: V3 = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len];
    parts.push(tube([from, [(from[0] + to[0]) / 2 + (r() - 0.5) * 0.06, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + (r() - 0.5) * 0.06], to], [w, w * 0.86, w * (left ? 0.74 : 0.55)], { seg: low ? 5 : 6, steps: 3 }));
    if (!left) { parts.push(new THREE.IcosahedronGeometry(w * 0.62, 1).translate(...to)); return; }
    for (const s of [-1, 1]) { const a = r() * 6.28, k = 0.42 + r() * 0.3, d = new THREE.Vector3(dir[0] + Math.cos(a) * k * s, dir[1] + 0.25, dir[2] + Math.sin(a) * k * s).normalize(); grow(to, [d.x, d.y, d.z], len * (0.66 + r() * 0.2), w * 0.72, left - 1); }
  };
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); grow([Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], [Math.cos(a) * 0.5, 0.86, Math.sin(a) * 0.5], 0.34 + r() * 0.12, 0.085, low ? 1 : 2); }
  return join(parts);
}
/** Sponges: a cluster of open pipes. */
function pipes(seed: number) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.1 * Math.sqrt(i) * 1.5, h = 1.15 - i * 0.1 + r() * 0.15, w = 0.13 + r() * 0.04; parts.push(lathe([[w * 0.7, 0], [w, h * 0.5], [w * 0.92, h * 0.9], [w * 1.12, h], [w * 0.8, h - 0.02], [w * 0.6, h * 0.6], [0, h * 0.55]], 10).rotateZ(-Math.cos(a) * d * 0.9).rotateX(Math.sin(a) * d * 0.9).translate(Math.cos(a) * d, 0, Math.sin(a) * d)); }
  return join(parts);
}
/** A sea fan: one flat sheet of twigs. */
function fan(seed: number) {
  const r = rng(seed), parts = [tube([[0, 0, 0], [0.02, 0.2, 0], [0, 0.36, 0]], [0.05, 0.04, 0.035], { seg: 6, steps: 3 })];
  for (let i = 0; i < 11; i++) { const a = -1.15 + i * 0.23 + (r() - 0.5) * 0.08, l = 0.85 + r() * 0.35, at = (t: number, o = 0): V3 => [Math.sin(a + o * t) * l * t, 0.34 + Math.cos(a + o * t) * l * t, Math.sin(t * 2.4 + i) * 0.03]; parts.push(tube([at(0), at(0.5), at(1, 0.06)], [0.03, 0.022, 0.01], { seg: 4, steps: 4 })); for (const t of [0.42, 0.6, 0.78]) for (const o of [-1, 1]) { const b = at(t); parts.push(tube([b, [b[0] + Math.sin(a + o * 0.7) * 0.2, b[1] + Math.cos(a + o * 0.7) * 0.2, b[2]]], [0.016, 0.006], { seg: 3, steps: 1 })); } }
  return join(parts);
}
/** Brain coral. */
function brain(seed: number, low: boolean) {
  const g = new THREE.IcosahedronGeometry(0.62, low ? 8 : 14), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), a = Math.sin(n.x * 9 + Math.sin(n.y * 7 + seed) * 2.2 + Math.sin(n.z * 8) * 1.7) ; v.multiplyScalar(1 + Math.sign(a) * Math.abs(a) ** 0.6 * 0.045 + Math.sin(n.x * 3 + seed) * 0.08); p.setXYZ(i, v.x, v.y * 0.8 + 0.3, v.z); }
  g.computeVertexNormals();
  return g;
}

/** One plant of kelp: a few ropes with long leaves, leaning together. */
function kelpPlant(seed: number, low: boolean) {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], nor: number[] = [], H = 3.4;
  const strip = (pts: V3[], w: number[], side: V3) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], q = (p: V3, k: number): V3 => [p[0] + side[0] * k, p[1] + side[1] * k, p[2] + side[2] * k], v = [q(a, -w[i - 1]), q(a, w[i - 1]), q(b, w[i]), q(a, -w[i - 1]), q(b, w[i]), q(b, -w[i])]; v.forEach((p, j) => { pos.push(...p); uv.push([0, 1, 1, 0, 1, 0][j], p[1] / H); nor.push(-side[2] * 0.5 + 0.2, 0.75, side[0] * 0.5 + 0.2); }); } };
  for (let s = 0; s < (low ? 3 : 4); s++) {
    const a = s * 1.7 + r(), lean = 0.1 + r() * 0.16, h = H * (0.62 + r() * 0.4), at = (t: number): V3 => [Math.cos(a) * (0.12 + lean * t * t * h * 0.6), t * h, Math.sin(a) * (0.12 + lean * t * t * h * 0.6)];
    strip([0, 0.25, 0.5, 0.75, 1].map(at), [0.03, 0.028, 0.024, 0.018, 0.008], [0.7, 0, -0.7]);
    for (let i = 1; i < (low ? 7 : 11); i++) { const t = i / (low ? 7 : 11), b = at(t), d = i * 2.4 + s, l = 0.55 + r() * 0.35, o: V3 = [Math.cos(d), 0, Math.sin(d)], k: V3 = [-o[2] * 0.75 + 0.35, 0.1, o[0] * 0.75 - 0.35]; strip([b, [b[0] + o[0] * l * 0.4, b[1] + l * 0.34, b[2] + o[2] * l * 0.4], [b[0] + o[0] * l * 0.85, b[1] + l * 0.42, b[2] + o[2] * l * 0.85], [b[0] + o[0] * l * 1.15, b[1] + l * 0.2, b[2] + o[2] * l * 1.15]], [0.02, 0.07, 0.075, 0.004], k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** Tall, soft blades that stand up out of the sea bed or the sand. */
export function blades(seed: number, n: number, h: number, w: number, bend: number) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = 0.05 + 0.16 * Math.sqrt(i / n), l = h * (0.6 + r() * 0.5), b = bend * (0.5 + r()), c = Math.cos(a), s = Math.sin(a), f = r() * 6.28, fx = Math.cos(f) * 0.4 + 0.6, fz = Math.sin(f) * 0.4 - 0.6;
    const at = (t: number): V3 => [c * (d + b * t * t), t * l * (1 - 0.18 * bend * t), s * (d + b * t * t)], k = [w * 0.7, w, w * 0.75, 0.003];
    for (let j = 0; j < 3; j++) { const p = at(j / 3), q = at((j + 1) / 3), P = (m: V3, e: number): V3 => [m[0] + fx * e, m[1], m[2] + fz * e]; for (const v of [P(p, -k[j]), P(p, k[j]), P(q, k[j + 1]), P(p, -k[j]), P(q, k[j + 1]), P(q, -k[j + 1])]) { pos.push(...v); nor.push(c * 0.3, 0.9, s * 0.3); uv.push(0, v[1] / h); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** `lit` is how high a blade gets its full colour; `sway` how far its tip wanders. */
export const bladeMaterial = (key: string, full: number, sway: number) => lit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), key, {
  vPars: 'uniform float uTime;',
  vBegin: `{ vec3 o = vec3(0.0);
    #ifdef USE_INSTANCING
      o = instanceMatrix[3].xyz;
    #endif
    float h = position.y, t = uTime * 0.9 + o.x * 0.4 + o.z * 0.3; transformed.x += (sin(t) + 0.5 * sin(t * 2.3 + position.x * 6.0)) * h * h * ${sway.toFixed(2)}; transformed.z += cos(t * 0.8) * h * h * ${sway.toFixed(2)}; }`,
  map: `diffuseColor.rgb *= mix(0.4, 1.25, clamp(vWorldP.y * ${full.toFixed(2)}, 0.0, 1.0));`,
  normal: 'normal = normalize(vNormal);',
});
const kelpMaterial = () => lit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'kelp', {
  vPars: 'uniform float uTime;', fPars: 'uniform vec3 uHero;',
  vBegin: `{ vec3 o = vec3(0.0);
    #ifdef USE_INSTANCING
      o = instanceMatrix[3].xyz;
    #endif
    float h = position.y, k = h * h * 0.055, t = uTime * 0.55 + o.x * 0.21 + o.z * 0.17; transformed.x += (sin(t - h * 0.8) + 0.4 * sin(t * 1.9 - h * 1.7)) * k + sin(uTime * 1.3 + position.x * 5.0 + h * 3.0) * 0.03; transformed.z += cos(t * 0.8 - h * 0.7) * k * 0.8; }`,
  map: 'diffuseColor.rgb *= mix(0.45, 1.25, uv2y);'.replace('uv2y', 'clamp(vWorldP.y * 0.28, 0.0, 1.0)'),
  normal: `normal = normalize(vNormal);
    ${PEEK}`,
  ao: 'reflectedLight.directDiffuse += diffuseColor.rgb * 0.07;',
});

/** A clam as wide as a table, not quite shut. */
function clam() {
  const valve = (up: number, tip: number) => {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], A = 36, R = 7;
    for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) { const a = -1.62 + (i / A) * 3.24, t = j / R, rib = Math.cos(a * 11), d = t * (0.92 + rib * 0.075 * t), y = up * (Math.sin(t * Math.PI * 0.62) * 0.42 * Math.cos(a * 0.55) + rib * 0.05 * t); const c = Math.cos(tip), s = Math.sin(tip), z = Math.cos(a) * d; pos.push(Math.sin(a) * d * 1.08, 0.34 + y * c + z * s * up, z * c - y * s * up - 0.42); nor.push(0, up, 0); }
    for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const q = i * (R + 1) + j; idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  return join([valve(1, 0.62), valve(-1, 0.08)]);
}
const flesh = () => { const parts: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = -1.35 + (i / 11) * 2.7; parts.push(new THREE.SphereGeometry(0.12, 8, 6).scale(1.2, 0.7, 1).translate(Math.sin(a) * 0.82, 0.36 + (s > 0 ? 0.16 + Math.cos(a) * 0.1 : 0) + Math.sin(i * 2.1) * 0.03, Math.cos(a) * 0.72 - 0.42)); } parts.push(new THREE.SphereGeometry(0.5, 14, 9).scale(1.2, 0.35, 0.9).translate(0, 0.33, -0.2)); return join(parts); };

/** Black chimneys that breathe hot water. */
function chimney(seed: number) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + seed, d = i ? 0.42 : 0, h = i ? 0.5 + r() * 0.6 : 1.5, w = i ? 0.24 : 0.42; const g = lathe([[w * 1.5, 0], [w, h * 0.3], [w * 0.8, h * 0.62], [w * 0.52, h * 0.9], [w * 0.6, h], [w * 0.36, h - 0.03], [0, h * 0.8]], 11), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const n = 1 + Math.sin(p.getY(j) * 11 + j * 1.3) * 0.11; p.setX(j, p.getX(j) * n); p.setZ(j, p.getZ(j) * n); } g.computeVertexNormals(); parts.push(g.translate(Math.cos(a) * d, 0, Math.sin(a) * d)); }
  return join(parts);
}

/** The temple behind the court. Its long side keeps a front of columns; the other is down to its steps. */
function temple(k: Kit, w: number, d: number, tall: boolean) {
  const a = '#c8dccc', b = '#a4bfb4';
  for (let i = 0; i < 4; i++) k.box('flag', i % 2 ? a : b, w - i * 0.5, 0.42, d - i * 0.5, { y: i * 0.42 });
  const y0 = 1.68, n = Math.round((w - 3) / 2.3);
  for (let i = 0; i <= n; i++) {
    const x = -(w - 3.4) / 2 + (i * (w - 3.4)) / n, h = tall ? 4.6 : [2.2, 0.9, 1.7, 0.6, 2.6, 1.2, 0.8][i % 7];
    if (tall && i === 1) { k.at({ x: x + 0.5, y: y0 + 0.35, z: d / 2 - 0.2, rz: 1.45, ry: 0.3 }, () => k.drum('flag', a, 0.42, 0.36, 2.6, {}, { seg: 16 })); continue; }
    k.box('flag', b, 1.15, 0.24, 1.15, { x, y: y0, z: d / 2 - 1.15 }); k.drum('flag', a, 0.44, 0.38, h, { x, y: y0 + 0.24, z: d / 2 - 1.15 }, { seg: 18 }); if (tall) { k.drum('flag', b, 0.4, 0.62, 0.3, { x, y: y0 + 0.24 + h, z: d / 2 - 1.15 }, { seg: 18 }); k.box('flag', a, 1.2, 0.2, 1.2, { x, y: y0 + 0.54 + h, z: d / 2 - 1.15 }); }
  }
  if (!tall) { for (let i = 0; i < 9; i++) k.box('flag', i % 2 ? a : b, 0.9 + (i % 3) * 0.3, 0.6, 0.8, { x: -w / 2 + 1.4 + i * ((w - 2.8) / 8), y: y0, z: -d / 2 + 1.4 + (i % 2) * 0.5, ry: i * 0.7, rz: (i % 3) * 0.15 }); return; }
  k.box('flag', b, w - 1.6, 5, 0.9, { y: y0, z: -d / 2 + 1.2 }); k.box('rock', '#0a1618', 2.0, 3.6, 0.2, { y: y0, z: -d / 2 + 1.7 }, { shade: 1 });
  for (const s of [-1, 1]) { k.box('flag', a, 0.5, 3.8, 0.5, { x: s * 1.2, y: y0, z: -d / 2 + 1.75 }); k.box('glow', '#1fa890', 0.12, 2.6, 0.05, { x: s * (w * 0.32), y: y0 + 0.8, z: -d / 2 + 1.68 }, { shade: 0.3 }); }
  k.box('flag', a, 3.2, 0.5, 0.6, { y: y0 + 3.7, z: -d / 2 + 1.75 });
  // Lintel and pediment, broken off past the middle.
  const top = y0 + 5.34; k.box('flag', a, w * 0.62, 0.6, 1.5, { x: w * 0.13, y: top, z: d / 2 - 1.15 }); k.box('flag', b, w * 0.64, 0.24, 1.8, { x: w * 0.13, y: top + 0.6, z: d / 2 - 1.1 });
  for (let i = 0; i < 5; i++) k.box('flag', i % 2 ? a : b, w * (0.56 - i * 0.1), 0.42, 1.2, { x: w * (0.15 + i * 0.02), y: top + 0.84 + i * 0.42, z: d / 2 - 1.15 });
}

/** Small shoals that wheel about whoever is walking, always at the edge of reach. */
function fish(s: Stage) {
  const shoal = s.low ? 14 : 26, n = shoal * 4, g = new THREE.InstancedBufferGeometry(), v: number[] = [];
  const ring: [number, number, number][] = [[0.0, 0.0, 0.26], [0.05, 0.075, 0.1], [0.045, 0.065, -0.06], [0.0, 0.012, -0.2]];
  for (let i = 1; i < ring.length; i++) { const [aw, ah, az] = ring[i - 1], [bw, bh, bz] = ring[i]; for (const x of [-1, 1]) for (const y of [-1, 1]) { const A = [0, y * ah, az], B = [x * aw, 0, az], C = [0, y * bh, bz], D = [x * bw, 0, bz]; v.push(...A, ...B, ...C, ...B, ...D, ...C); } }
  v.push(0, 0, -0.18, 0, 0.1, -0.32, 0, -0.1, -0.32, 0, 0.06, 0.04, 0, 0.14, -0.06, 0, 0.05, -0.1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('aFish', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 3 ? Math.floor(i / 4) % 4 : Math.random())), 4));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, fog: { value: new THREE.Color('#0c3440') } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aFish; uniform float uTime; uniform vec3 uHero; varying vec3 vC;
      vec2 way(float t, float k) { return vec2(cos(t + k * 1.9) * (7.0 + 2.5 * sin(k * 5.0 + t * 0.37)), sin(t * 0.9 + k * 1.9) * (6.0 + 2.0 * cos(k * 3.0 + t * 0.3))); }
      void main() {
        float k = aFish.w, dir = mod(k, 2.0) < 0.5 ? 1.0 : -1.0, t = (uTime * (0.10 + 0.025 * k) - aFish.x * 0.16) * dir + k * 7.0;
        // Shoals keep to their own patch of sea and are only wrapped around the hero.
        vec2 home = vec2(k * 13.0, k * 21.0), from = uHero.xz - 17.0, at = from + mod(home - from, 34.0), p2 = at + way(t, k) + (aFish.yz - 0.5) * vec2(2.2, 2.2), ahead = normalize((way(t + 0.01 * dir, k) - way(t, k)));
        float wag = sin(uTime * 9.0 + aFish.y * 40.0) * 0.35; vec3 p = position * (0.75 + aFish.z * 0.7); p.x += wag * (0.12 - p.z) * step(p.z, 0.1) * 0.5;
        vec3 w = vec3(p2.x + ahead.x * p.z + ahead.y * p.x, 0.9 + aFish.y * 1.5 + 0.6 * sin(t * 2.0 + aFish.z * 3.0) + p.y, p2.y + ahead.y * p.z - ahead.x * p.x);
        float shine = pow(max(0.0, sin(uTime * 2.0 + aFish.x * 30.0 + aFish.y * 12.0)), 12.0);
        vC = mix(mod(k, 3.0) < 0.5 ? vec3(0.62, 0.34, 0.10) : mod(k, 3.0) < 1.5 ? vec3(0.30, 0.46, 0.50) : vec3(0.52, 0.44, 0.14), vec3(0.9, 1.0, 0.95), shine * 0.6) * (0.6 + position.y * 3.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}

/** Shafts of light, standing where the surface happens to let them through. */
export function shafts(count: number, tone = [0.16, 0.4, 0.36]) {
  const g = new THREE.InstancedBufferGeometry(), card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.setIndex(card.index); g.setAttribute('position', card.attributes.position); g.setAttribute('uv', card.attributes.uv);
  g.setAttribute('aRay', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, tone: { value: new THREE.Vector3(...tone) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aRay; uniform float uTime; uniform vec3 uHero; varying vec2 vUv; varying float vK;
      void main() { vUv = uv; vec2 from = uHero.xz - 21.0, at = from + mod(aRay.xy * 42.0 + uTime * 0.05 - from, 42.0), e = min(at - from, from + 42.0 - at);
        vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); float w = 0.7 + aRay.z * 2.0;
        vec3 p = vec3(at.x, 0.0, at.y) + side * position.x * w * (1.0 + 0.5 * (1.0 - uv.y)) + vec3(-0.62, 1.0, 0.45) * position.y * 9.0;
        vK = smoothstep(0.0, 5.0, min(e.x, e.y)) * (0.45 + 0.55 * sin(uTime * (0.2 + aRay.w * 0.3) + aRay.z * 40.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vK; uniform sampler2D uNoise; uniform float uTime; uniform vec3 tone; void main() { float x = abs(vUv.x - 0.5) * 2.0, n = texture2D(uNoise, vec2(vUv.x * 0.5 + vK * 0.1, uTime * 0.02)).r; float a = smoothstep(1.0, 0.0, x) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.45, vUv.y) * max(vK, 0.0) * (0.4 + n); gl_FragColor = vec4(tone * a * 0.30, 1.0);\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return mesh;
}

export function deep(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(83), pale: [string, string] = ['#b8d0c0', '#94b0a4'];
  zone.boxes.forEach((b, i) => { if (b.prop === 'ruin') ruin(k, b, 'flag', pale, i); else k.at({ x: b.x, z: b.z, ry: b.hd > b.hw ? Math.PI / 2 : 0 }, () => temple(k, Math.max(b.hw, b.hd) * 2, Math.min(b.hw, b.hd) * 2, b.hd > b.hw)); });
  fires.push({ x: -62.5, y: 2, z: 48, size: 0, power: 1.2, color: '#2fd0b0' });
  const stone = rockMaterial(0.42), rocks = spots(zone, 'rock');
  for (let v = 0; v < 2; v++) instanced(group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.08 })), '#8fae9c', 81 + v);
  const cut = surfaceMaterial('flag', { vertexColors: false, tri: 0.3 });
  instanced(group, brokenColumn(), cut, spots(zone, 'column').map((c, i) => ({ ...c, tilt: i % 4 === 0 ? 0.16 : 0 })), '#c0dccc', 83, true, 0.25);

  // Coral, in as many colours as the light still lets through.
  const reef = surfaceMaterial('rock', { vertexColors: false, tri: 1.1, gain: 3.1, relief: 0.8 }), all = spots(zone, 'coral');
  const kinds = [antler(5, low), brain(2, low), fan(9), antler(23, low), pipes(4)], tints = ['#c8452f', '#b8863a', '#8a3f86', '#cf6a7e', '#c98a2c'];
  const sprigs: Spot[] = [], near = [...rocks, ...spots(zone, 'column'), ...all, ...spots(zone, 'idol')];
  for (let i = 0; i < (low ? 300 : 760); i++) { const c = near[i % near.length], a = r() * 6.28, d = (0.75 + r() * 0.9) * c.s, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (pathDistance(zone, x, z) > 1.6) sprigs.push({ x, z, rot: r() * 6, s: 0.24 + r() * 0.34 }); }
  for (const b of zone.boxes) for (let i = 0; i < 9; i++) { const long = b.hw > b.hd, u = (r() * 2 - 1) * Math.max(b.hw, b.hd), v = Math.min(b.hw, b.hd) + 0.3 + r() * 0.5; sprigs.push({ x: b.x + (long ? u : v), z: b.z + (long ? v : u), rot: r() * 6, s: 0.3 + r() * 0.45 }); }
  kinds.forEach((g, v) => { const pick = (_: Spot, i: number) => i % 5 === v; instanced(group, g, reef, all.filter(pick).map((c) => ({ ...c, s: c.s * (v === 1 ? 0.85 : 1.1) })), tints[v], 84 + v, true, 0.45); instanced(group, g, reef, sprigs.filter(pick), tints[(v + 2) % 5], 90 + v, false, 0.5); });

  const weed = kelpMaterial(), rim: Spot[] = [], far: Spot[] = [];
  for (let i = 0; i < (low ? 160 : 300); i++) {
    const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12, [x, z] = [[along, -out], [-out, along], [along, out + 2], [out + 2, along]][side];
    if (zone.portals.every((p) => Math.hypot(x - p.x, z - p.z) > 9)) (i % 3 ? rim : far).push({ x, z, rot: r() * 6, s: i % 3 ? 1.1 + r() * 0.8 : 1.6 + r() * 2.2 });
  }
  const kelp = spots(zone, 'kelp');
  for (let v = 0; v < 2; v++) instanced(group, kelpPlant(6 + v * 5, low), weed, [...kelp, ...rim].filter((_, i) => i % 2 === v), ['#4a5f22', '#66601e'][v], 95 + v, true, 0.4);
  instanced(group, boulder(31, low ? 4 : 6, 1.5), stone, far, '#5f8078', 97, false);

  const shells = spots(zone, 'shell');
  instanced(group, clam(), surfaceMaterial('plaster', { vertexColors: false, tri: 0.9, gain: 1.35, side: THREE.DoubleSide }), shells, '#d8d0c0', 98, true, 0.25); instanced(group, flesh(), surfaceMaterial('cloth', { vertexColors: false, tri: 1.5, gain: 1.2 }), shells, '#4a3a6a', 99, false, 0.3);
  for (const c of shells) { k.add('glow', new THREE.SphereGeometry(0.17, 14, 10), '#b8e8dc', { x: c.x, z: c.z, y: 0.56 * c.s, sx: c.s, sy: c.s, sz: c.s }, { shade: 0.3 }); fires.push({ x: c.x, y: 0.7, z: c.z, size: 0, power: 0.3 * c.s, color: '#7fe8d8' }); }
  const vents = spots(zone, 'vent');
  for (let v = 0; v < 2; v++) instanced(group, chimney(3 + v * 4), rockMaterial(0.9), vents.filter((_, i) => i % 2 === v), '#6a6258', 100 + v, true, 0.3);
  for (const c of vents) { k.add('glow', new THREE.CylinderGeometry(0.14, 0.14, 0.02, 10), '#ff6a1c', { x: c.x, z: c.z, y: 1.38 * c.s, sx: c.s, sz: c.s }); fires.push({ x: c.x, y: 1.2, z: c.z, size: 0, power: 0.42, color: '#ff8038' }); }
  group.add(plumes(vents.map((c) => [c.x, 1.45 * c.s, c.z]), low ? 9 : 16));

  // The founders, still at their posts, with a lean to them now.
  const marble = surfaceMaterial('rock', { vertexColors: false, tri: 0.55, gain: 1.25 });
  spots(zone, 'idol').forEach((c, i) => {
    const m = new THREE.Mesh(posed(heroGeometry(i % 2 ? 'warlock' : 'knight', outfit(7, { helmet: [6, 0], weapon: [6, 0] })), i % 2 ? 'staff' : 'guard'), marble);
    m.position.set(c.x, [0.5, -0.4, 0.1, -1.2][i], c.z); m.rotation.set([0.1, -0.16, 0.05, 0.12][i], c.rot, [-0.12, 0.2, -0.28, 0.1][i]); m.scale.setScalar(2.35); m.castShadow = m.receiveShadow = true; group.add(m);
    k.at({ x: c.x, z: c.z, ry: c.rot + 0.2, rz: [0.05, -0.06, 0.1, 0][i] }, () => { k.box('flag', pale[1], 3.0, 0.5, 3.0, { y: -0.1 }); k.box('flag', pale[0], 2.4, 0.4, 2.4, { y: 0.35 }); });
  });
  // Meadows of eelgrass.
  const tufts: Spot[] = [], patch = fbm(9, 61, 3);
  for (let tries = 0; tufts.length < (low ? 900 : 3000) && tries < 40000; tries++) { const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74; if (r() > (patch(x / 150 + 0.5, z / 150 + 0.5) - 0.5) * 9 || pathDistance(zone, x, z) < 2.4 || !open(zone, x, z, 0.2)) continue; tufts.push({ x, z, rot: r() * 6, s: 0.45 + r() * 0.6 }); }
  instanced(group, blades(12, low ? 7 : 11, 0.95, 0.04, 0.3), bladeMaterial('eelgrass', 1.3, 0.16), tufts, '#3f5f26', 102, false, 0.5);
  // Coins and pots nobody came back for.
  const pots: Spot[] = []; for (const b of zone.boxes) for (let i = 0; i < 3; i++) { const long = b.hw > b.hd, u = (r() * 2 - 1) * Math.max(b.hw, b.hd); pots.push({ x: b.x + (long ? u : Math.min(b.hw, b.hd) + 0.6), z: b.z + (long ? Math.min(b.hw, b.hd) + 0.6 : u), rot: r() * 6, s: 0.6 + r() * 0.4, tilt: r() < 0.5 ? 1.4 : 0.1, y: 0.05 }); }
  instanced(group, lathe([[0, 0], [0.16, 0.02], [0.32, 0.34], [0.3, 0.6], [0.13, 0.82], [0.12, 1.0], [0.2, 1.08], [0.14, 1.06], [0, 0.9]], 14), surfaceMaterial('plaster', { vertexColors: false, tri: 0.9 }), pots, '#d8906a', 103, true, 0.3);
  group.add(fish(s), shafts(low ? 14 : 26));
  for (const p of zone.portals) gateFor(k, group, fires, 'deep', p, pale[0], 'flag');
}
