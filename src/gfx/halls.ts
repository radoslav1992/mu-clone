import * as THREE from 'three';
import { MUSTER_HALVES, MUSTER_WARNING } from '../../shared/events';
import type { EventView } from '../../shared/protocol';
import { rng, type Zone } from '../../shared/world';
import { KEEP_GATE, gate } from './gate';
import { sigil } from './ground';
import { chamferBox, mat4, type Kit } from './kit';
import { brazier, lathe, spots, type Stage } from './lands';
import { npcGeometry } from './models';
import { boulder, pebble, instanced, join, rockMaterial, type Spot } from './nature';
import { lantern } from './props';
import { posed } from './rig';
import { tube } from './sculpt';
import { lit, world } from './shading';
import { surfaceMaterial } from './surfaces';

/** The halls that open by the clock: the Widow's Keep over its gorge, and the slab the Grey Muster fights on. */

const PI = Math.PI, STONE = ['#c4ccd6', '#aeb7c3', '#d2d8e0'], DARK = '#8d97a6', PALL = '#1c1826';

// ---------------------------------------------------------------- weather

/** Rain as short lines, each drop's fall worked out on the GPU. `dry` lets it stop. */
export function rain(count: number, inside: string) {
  const at = new Float32Array(count * 6), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { const p = [Math.random(), Math.random(), Math.random()]; at.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const dry = { value: 0 }, streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: { ...world, dry }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aEnd; uniform float uTime, dry; uniform vec3 uHero; varying float vA;
      void main() { vec3 box = vec3(30.0, 14.0, 30.0); float s = fract(position.x * 91.7 + position.z * 37.3), v = 13.0 + s * 6.0; vec3 fall = vec3(0.13, -1.0, 0.07);
        vec3 p = position * box + fall * uTime * v, o = vec3(uHero.x - 15.0, 0.0, uHero.z - 15.0); p = o + mod(p - o, box); p -= fall * aEnd * (0.42 + s * 0.4);
        vA = (0.34 - aEnd * 0.30) * (0.5 + s * 0.6) * smoothstep(0.0, 0.5, p.y) * (1.0 - dry); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(0.66, 0.76, 0.90, vA);
#include <colorspace_fragment>
      }`,
  }));
  // Where a drop lands it leaves a small crown, for a moment.
  const n = count >> 1, spots = new THREE.BufferGeometry();
  spots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).map(() => Math.random()), 3));
  const splash = new THREE.Points(spots, new THREE.ShaderMaterial({
    uniforms: { ...world, dry }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, dry; uniform vec3 uHero; varying float vT, vA; float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() { float k = uTime * (2.6 + position.y) + position.x * 17.0, n = floor(k); vT = fract(k); vec2 w = uHero.xz + (vec2(hash(vec2(n, position.x * 91.0)), hash(vec2(n, position.z * 57.0))) - 0.5) * 26.0;
        bool on = ${inside}; vA = on ? 1.0 - dry : 0.0; vec4 v = viewMatrix * vec4(w.x, 0.09, w.y, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = on ? clamp((0.05 + vT * 0.17) * 900.0 / -v.z, 2.0, 16.0) : 0.0; }`,
    fragmentShader: `varying float vT, vA; void main() { vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, 3.2); float r = length(q); if (vA <= 0.0) discard;
        gl_FragColor = vec4(0.70, 0.80, 0.94, smoothstep(0.34, 0.0, abs(r - 0.72)) * (1.0 - vT) * 0.3 * vA);
#include <colorspace_fragment>
      }`,
  }));
  for (const o of [streaks, splash]) { o.frustumCulled = false; o.renderOrder = 5; }
  return { parts: [streaks, splash], dry };
}

/** Lightning somewhere behind the clouds: a soft swell of light, never a hard flicker. */
export class Storm {
  flash = 0;
  private wait = 6;
  private age = 9;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  thunder: (() => void) | null = null;
  update(dt: number) {
    this.age += dt;
    if ((this.wait -= dt) < 0) { this.wait = 11 + Math.random() * 16; if (!this.still) this.age = 0; this.thunder?.(); }
    this.flash = this.age < 1.6 ? Math.sin(Math.min(1, this.age / 0.18) * (PI / 2)) * Math.exp(-this.age * 2.6) : 0;
  }
}

const WORLD = 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** What lies under the bridge: a black river with the moon on it, and the mist that hangs over it. */
function gorge() {
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(240, 260).rotateX(-PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...world }, vertexShader: WORLD,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; uniform float uTime;
      void main() { vec2 w = vP.xz; float bend = sin(w.x * 0.055) * 7.0 + 12.0, d = abs(w.y - bend + (texture2D(uNoise, w * 0.03).r - 0.5) * 9.0);
        float a = texture2D(uNoise, vec2(w.x * 0.09 - uTime * 0.05, w.y * 0.16)).r, b = texture2D(uNoise, vec2(w.x * 0.21 - uTime * 0.09, w.y * 0.33)).g, foam = smoothstep(0.60, 0.86, a * 0.6 + b * 0.55), rock = texture2D(uNoise, w * 0.071).b;
        vec3 c = mix(vec3(0.016, 0.024, 0.036), vec3(0.050, 0.062, 0.080), rock * rock); c = mix(c, vec3(0.018, 0.040, 0.066) + vec3(0.34, 0.44, 0.58) * foam, smoothstep(8.0, 5.0, d));
        float k = texture2D(uNoise, w * 0.012 + uTime * 0.0016).r * 0.65 + texture2D(uNoise, w * 0.035 - uTime * 0.0022).g * 0.45; c = mix(c, vec3(0.085, 0.112, 0.150), smoothstep(0.38, 0.85, k) * 0.82);
        gl_FragColor = vec4(mix(c, vec3(0.040, 0.054, 0.078), smoothstep(34.0, 70.0, length(w - cameraPosition.xz))), 1.0);
#include <colorspace_fragment>
      }`,
  }));
  bed.position.y = -17;
  bed.renderOrder = 1;
  return bed;
}

/** Cloth on poles or walls that has been out in the weather for years. */
export function rags(list: { x: number; y: number; z: number; ry: number; w: number; h: number }[], color: string, mark: string) {
  const m = lit(new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.96 }), 'rags', {
    uniforms: { uMark: { value: new THREE.Color(mark) } },
    vPars: 'uniform float uTime; varying vec2 vRag; varying float vSeedR;',
    vBegin: '{ float o = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2]; float d = 1.0 - uv.y; transformed.z += sin(uv.x * 8.0 + o) * 0.06 + sin(uTime * 2.1 + o + d * 3.4) * 0.17 * d; transformed.x += sin(uTime * 1.3 + o + d * 2.0) * 0.05 * d; vRag = uv; vSeedR = o; }',
    fPars: 'varying vec2 vRag; varying float vSeedR; uniform vec3 uMark;',
    // Frayed below, with a pale ring that has lost its lower half.
    map: `{ float torn = texture2D(uNoise, vec2(vRag.x * 0.9 + vSeedR, vSeedR * 0.31)).r * 0.55 + texture2D(uNoise, vec2(vRag.x * 3.1 - vSeedR, 0.2)).g * 0.20; if (vRag.y < torn * 0.62 - 0.10) discard;
      vec2 q = (vRag - vec2(0.5, 0.66)) * vec2(1.0, 2.1); float ring = smoothstep(0.030, 0.012, abs(length(q) - 0.25)) * step(-0.09, q.y); diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * texture2D(uNoise, vRag * 0.7 + vSeedR).b), uMark, ring * 0.8); }`,
    normal: 'normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) * -1.0; if (dot(normal, vViewPosition) < 0.0) normal = -normal;',
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 8, 10).translate(0, -0.5, 0), m, list.length);
  list.forEach((s, i) => mesh.setMatrixAt(i, mat4({ x: s.x, y: s.y, z: s.z, ry: s.ry, sx: s.w, sy: s.h })));
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

// ---------------------------------------------------------------- the Widow's Keep

/** A wall that shows its broken top against the sky. Runs along x, with its face to +z. */
function wall(k: Kit, len: number, h: number, seed: number, broken: number) {
  const r = rng(seed), n = Math.round(len / 1.5), w = len / n;
  k.box('brick', STONE[1], len, 0.5, 1.5);
  let tall = h;
  for (let i = 0; i < n; i++) {
    tall = Math.max(h * (1 - broken), Math.min(h, tall + (r() - 0.5) * h * broken));
    const x = -len / 2 + (i + 0.5) * w, top = broken ? tall : h;
    k.box('brick', STONE[i % 3], w + 0.02, top, 1.1 + r() * 0.06, { x });
    if (broken && r() < 0.6) k.box('brick', STONE[(i + 1) % 3], w * 0.55, 0.34, 0.9, { x: x + (r() - 0.5) * 0.4, y: top - 0.02, ry: (r() - 0.5) * 0.2 });
  }
}
/** Clustered shafts on a square foot, holding up what is left of the vault. */
function shaft(k: Kit, h: number, whole: boolean) {
  k.box('flag', STONE[1], 2.1, 0.3, 2.1); k.box('flag', STONE[2], 1.75, 0.3, 1.75, { y: 0.3 });
  k.drum('brick', STONE[0], 0.62, 0.56, h, { y: 0.55 }, { seg: 12 });
  for (let i = 0; i < 4; i++) { const a = i * (PI / 2) + PI / 4; k.drum('flag', STONE[2], 0.2, 0.18, h * (whole ? 1 : 0.7 + (i % 3) * 0.12), { x: Math.cos(a) * 0.62, z: Math.sin(a) * 0.62, y: 0.55 }, { seg: 8 }); }
  k.add('flag', new THREE.TorusGeometry(0.76, 0.1, 6, 18).rotateX(PI / 2), STONE[1], { y: 0.7 + h * 0.5 });
  if (!whole) return;
  k.add('flag', lathe([[0.6, 0], [0.8, 0.22], [0.86, 0.3], [1.15, 0.72], [1.2, 0.95], [0, 0.95]], 10), STONE[2], { y: h + 0.4 });
  for (let i = 0; i < 4; i++) k.at({ ry: i * (PI / 2) + 0.785 }, () => { for (let j = 0; j < 4 - (i % 3); j++) { const a = 0.2 + j * 0.27; k.box('flag', STONE[(i + j) % 3], 0.4, 0.75, 0.46, { x: 0.7 + (1 - Math.cos(a)) * 3.0, y: h + 1.1 + Math.sin(a) * 2.7 - 0.2, rz: -a }); } });
}
/** The flank of the bridge: spandrel walls over round arches, on piers that go down into the mist. */
function arches(k: Kit, x: number, z0: number, z1: number, bay: number) {
  const n = Math.round((z1 - z0) / bay), w = (z1 - z0) / n, R = w / 2 - 1.3;
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * w, s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, -R - 1.4), new THREE.Vector2(R, -R - 1.4)]);
    s.absarc(0, -R - 1.4, R, 0, PI, false);
    s.lineTo(-w / 2, -R - 1.4);
    k.at({ x, z, ry: PI / 2 }, () => {
      k.add('brick', new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 14 }), STONE[1], { z: -0.8 }, { shade: 0.6 });
      for (let j = 0; j < 13; j++) { const a = ((j + 0.5) / 13) * PI; k.box('flag', STONE[j % 3], 0.95, 0.62, 0.5, { x: Math.cos(a) * (R + 0.28), y: -R - 1.4 + Math.sin(a) * (R + 0.28) - 0.3, z: -0.1, rz: a - PI / 2 }); }
    });
    k.box('brick', DARK, 1.4, 18, 2.6, { x: x - 0.5, y: -18 - R - 1.4 + 0.02, z: z0 + i * w }, { shade: 0.3 }); k.box('flag', STONE[2], 1.9, 0.4, 3, { x: x - 0.5, y: -R - 1.7, z: z0 + i * w });
  }
}

export function keep(s: Stage, zone: Zone) {
  const { kit: k, group, fires, low } = s, r = rng(911);
  group.add(gorge());

  // Two cliffs of masonry with the bridge between them.
  for (const [x, z, w, d] of [[0, 47, 23, 18.6], [0, -33, 42.6, 46.4]]) {
    k.box('brick', DARK, w, 15, d, { x, z, y: -15.2 }, { shade: 0.3 });
    for (let i = 0; i < Math.round(d / 5.5); i++) for (const side of [1]) k.box('brick', STONE[1], 1.6, 12.5, 1.7, { x: x + side * (w / 2 + 0.5), y: -13.4, z: z - d / 2 + 2.6 + i * 5.5 }, { shade: 0.35 });
    if (z > 0) for (let i = 0; i < 4; i++) k.box('brick', STONE[1], 1.7, 12.5, 1.6, { x: -8 + i * 5.4, y: -13.4, z: z + d / 2 + 0.5 }, { shade: 0.35 });
    k.box('flag', STONE[2], w + 0.9, 0.34, d + 0.9, { x, z, y: -0.42 });
  }
  arches(k, 6.5, -8, 38, 11.5);
  k.box('brick', DARK, 12.4, 1.1, 48.4, { y: -1.25, z: 14 }, { shade: 0.5 });
  for (const x of [-6.35, 6.35]) k.box('flag', STONE[2], 0.8, 0.34, 46, { x, y: -0.3, z: 15.4 });

  // Parapets, with pieces gone where something came over the side.
  const low1 = (x: number, z: number, ry: number, len: number, gone: number) => k.at({ x, z, ry }, () => {
    const n = Math.max(1, Math.round(len / 1.9)), w = len / n;
    for (let i = 0; i < n; i++) { if (r() < gone) { if (r() < 0.6) k.box('brick', STONE[i % 3], w * 0.6, 0.26, 0.5, { x: -len / 2 + (i + 0.4) * w, ry: r() * 0.4 }); continue; } const h = 0.72 + r() * 0.1; k.box('brick', STONE[i % 3], w - 0.02, h, 0.46, { x: -len / 2 + (i + 0.5) * w }); k.box('flag', STONE[2], w - 0.04, 0.16, 0.64, { x: -len / 2 + (i + 0.5) * w, y: h }); }
  });
  for (const x of [-6.35, 6.35]) for (let i = 0; i < 4; i++) low1(x, 32.6 - i * 11.4, PI / 2, 9.4, 0.18);
  low1(11.3, 46.4, PI / 2, 16.4, 0.1); low1(0, 54.7, 0, 22, 0.1); low1(8.9, 38.2, 0, 4.4, 0); low1(-8.9, 38.2, 0, 4.4, 0); low1(20.8, -32, PI / 2, 44, 0.14);
  k.at({ x: -11.7, z: 46.4, ry: PI / 2 }, () => wall(k, 17, 3.4, 5, 0.45));

  // Lamp posts along the bridge, and one torn flag on each.
  const flags: Parameters<typeof rags>[0] = [];
  for (let i = 0; i < 5; i++) for (const x of [-6.4, 6.4]) {
    const z = 38 - i * 11.4, tall = 3.1;
    k.box('flag', STONE[1], 0.95, 1.25, 0.95, { x, z, y: -0.1 }); k.box('flag', STONE[2], 1.12, 0.18, 1.12, { x, z, y: 1.15 });
    k.add('iron', new THREE.CylinderGeometry(0.05, 0.07, tall, 8), '#8a8f98', { x, z, y: 1.3 + tall / 2 }); k.add('iron', tube([[x, 4.0, z], [x - Math.sign(x) * 0.3, 4.3, z], [x - Math.sign(x) * 0.62, 4.16, z]], [0.035, 0.03, 0.025], { seg: 5 }), '#8a8f98');
    if ((i + (x > 0 ? 1 : 0)) % 2 === 0) lantern(k, fires, x - Math.sign(x) * 0.62, 3.55, z);
    if (x < 0 && i < 4) { k.add('iron', new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).rotateX(PI / 2), '#8a8f98', { x, z: z - 0.75, y: 3.6 }); flags.push({ x, y: 3.58, z: z - 0.78, ry: PI / 2, w: 1.35, h: 2.2 }); }
  }

  // The gatehouse: two towers, an arch, and the wall they grew out of.
  for (const b of zone.boxes) if (b.prop === 'rampart') k.at({ x: b.x, z: b.z }, () => {
    k.box('brick', STONE[1], b.hw * 2 + 0.5, 0.7, b.hd * 2 + 0.5); k.box('brick', STONE[0], b.hw * 2, b.h + 1.4, b.hd * 2, {}, { shade: 0.7 });
    for (const y of [2.4, b.h - 0.6]) k.box('flag', STONE[2], b.hw * 2 + 0.26, 0.24, b.hd * 2 + 0.26, { y });
    k.box('flag', STONE[2], b.hw * 2 + 0.7, 0.34, b.hd * 2 + 0.7, { y: b.h + 1.3 });
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) k.box('brick', STONE[i % 3], 0.72, 0.86, 0.5, { x: (i - 1) * 1.22, y: b.h + 1.64, z: e * (b.hd + 0.08) });
    for (const e of [-1, 1]) for (const q of [-0.75, 0.75]) k.box('brick', STONE[2], 0.5, 0.86, 0.72, { x: e * (b.hw + 0.08), y: b.h + 1.64, z: q });
    k.box('iron', '#20242c', 0.24, 1.3, 0.1, { y: 3.6, z: b.hd + 0.01 }); k.box('glow', '#ffb060', 0.12, 1.1, 0.06, { y: 3.7, z: b.hd + 0.05 }, { shade: 0.4 });
  });
  for (let i = 0; i < 13; i++) { const a = ((i + 0.5) / 13) * PI; k.box('flag', STONE[i % 3], 0.86, i === 6 ? 1.05 : 0.8, 3.0, { x: Math.cos(a) * 3.5, y: 4.4 + Math.sin(a) * 2.0 - 0.4, z: -8, rz: a - PI / 2 }); }
  k.box('brick', STONE[1], 6.4, 0.9, 2.5, { y: 6.7, z: -8 }); k.box('flag', STONE[2], 6.6, 0.24, 2.9, { y: 7.55, z: -8 });
  for (let i = 0; i < 4; i++) k.box('brick', STONE[i % 3], 0.8, 0.7, 0.5, { x: -2.4 + i * 1.6, y: 7.78, z: -6.9 });
  flags.push({ x: -4.6, y: 5.9, z: -5.86, ry: 0, w: 1.5, h: 3.6 }, { x: 4.6, y: 5.9, z: -5.86, ry: 0, w: 1.5, h: 3.6 });
  for (const e of [-1, 1]) k.at({ x: e * 13.4, z: -10.4 }, () => wall(k, 14.6, e < 0 ? 2.1 : 1.5, 20 + e, 0.5));

  // The hall. Its roof came down long ago, and the rain has the run of it.
  for (let i = 0; i < 8; i++) {
    const z = -12.6 - i * 5.7;
    k.at({ x: -21.2, z, ry: PI / 2 }, () => {
      k.box('brick', STONE[0], 1.7, 9.4, 1.9, {}, { shade: 0.7 }); k.box('flag', STONE[2], 2.0, 0.34, 2.2, { y: 9.3 });
      if (i === 7) return;
      const m = { x: -2.85 };
      k.box('brick', STONE[1], 4.1, 2.6, 1.2, m); k.box('flag', STONE[2], 4.1, 0.26, 1.5, { ...m, y: 2.5 }); k.box('brick', STONE[1], 4.1, 1.6 + (i % 3) * 0.5, 1.2, { ...m, y: 7.4 });
      // A tall window with a pointed head. Moonlight, and no glass to speak of.
      for (const e of [-1, 1]) { k.box('flag', STONE[2], 0.5, 4.7, 1.3, { x: -2.85 + e * 1.8, y: 2.7 }); k.box('flag', STONE[2], 0.36, 2.0, 1.25, { x: -2.85 + e * 0.92, y: 6.05, rz: e * 0.72 }); }
      k.box('flag', STONE[2], 0.16, 4.2, 0.3, { x: -2.85, y: 2.7 }); if (i !== 2 && i !== 5) for (const e of [-1, 1]) k.box('glow', '#6d86b4', 1.32, 3.5, 0.06, { x: -2.85 + e * 0.8, y: 2.8, z: -0.2 }, { shade: 0.16 });
    });
    if (i % 2 === 1 && i < 7) fires.push({ x: -18, y: 2.4, z: z - 2.8, size: 0, power: 0.42, color: '#8fb0f0' });
  }
  k.at({ z: -55.8 }, () => {
    k.box('brick', STONE[1], 42, 3.2, 1.5, {}, { shade: 0.75 }); for (const e of [-1, 1]) { k.box('brick', STONE[0], 14.6, 7.4, 1.4, { x: e * 13.6, y: 3.1 }); k.box('flag', STONE[2], 14.8, 0.3, 1.7, { x: e * 13.6, y: 10.4 }); }
    // The rose above the reliquary, where the light still comes in colours.
    k.at({ y: 7.6 }, () => {
      for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; k.box('flag', STONE[i % 3], 1.36, 1.0, 1.7, { x: Math.cos(a) * 4.85, y: Math.sin(a) * 4.85 - 0.5, rz: a - PI / 2 }); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.box('flag', STONE[2], 0.17, 3.4, 0.3, { x: Math.cos(a) * 2.75, y: Math.sin(a) * 2.75 - 1.7, z: 0.1, rz: a - PI / 2 }); if (i !== 3 && i !== 8) k.add('glow', new THREE.CircleGeometry(0.86, 12), ['#7a5ad0', '#c89040', '#4a70c8'][i % 3], { x: Math.cos(a + 0.262) * 3.35, y: Math.sin(a + 0.262) * 3.35, z: 0.02 }, { shade: 0.3 }); }
      k.add('iron', new THREE.TorusGeometry(1.15, 0.16, 8, 30), '#b89a5a', { z: 0.16 }); k.add('glow', new THREE.CircleGeometry(1.05, 24), '#ffd080', { z: 0.05 }, { shade: 0.6 });
      k.box('brick', STONE[0], 12.6, 1.6, 1.4, { y: 5.1 });
    });
  });
  fires.push({ x: 0, y: 4, z: -51, size: 0, power: 1.5, color: '#c8a0ff' });
  // She had herself carved on both sides of it, waiting.
  const statue = new THREE.InstancedMesh(posed(npcGeometry('widow'), 'guard'), surfaceMaterial('rock', { vertexColors: false, tri: 0.6, gain: 1.2 }), 2);
  [-1, 1].forEach((e, i) => { k.box('flag', STONE[1], 2.4, 1.0, 1.7, { x: e * 9.6, z: -54.6 }); k.box('flag', STONE[2], 2.6, 0.2, 1.9, { x: e * 9.6, z: -54.6, y: 1.0 }); statue.setMatrixAt(i, mat4({ x: e * 9.6, y: 1.2, z: -54.5, ry: -e * 0.35, sx: 1.75 * e, sy: 1.75, sz: 1.75 })); });
  statue.castShadow = statue.receiveShadow = true;
  statue.computeBoundingSphere();
  group.add(statue);
  zone.circles.filter((c) => c.prop === 'column').forEach((c, i) => k.at({ x: c.x, z: c.z, ry: i }, () => shaft(k, i === 1 || i === 4 ? 3.2 : 6.6, i !== 1 && i !== 4)));

  // The carpet that was laid for a wedding.
  k.box('cloth', '#33203c', 3.6, 0.035, 33, { z: -26.4 }); for (const e of [-1, 1]) k.box('cloth', '#8a7440', 0.13, 0.045, 33, { x: e * 1.6, z: -26.4 });
  k.add('iron', new THREE.RingGeometry(3.0, 3.16, 64).rotateX(-PI / 2), '#b89a5a', { y: 0.03, z: -46 }); k.add('iron', new THREE.RingGeometry(2.5, 2.56, 64).rotateX(-PI / 2), '#b89a5a', { y: 0.03, z: -46 });
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) flags.push({ x: -20.45, y: 7.6, z: -15.4 - i * 11.4, ry: PI / 2, w: 1.7, h: 4.2 + e * 0.001 });
  group.add(rags(flags.filter((f, i) => flags.findIndex((g) => Math.abs(g.x - f.x) + Math.abs(g.z - f.z) < 0.1) === i), PALL, '#a89cc8'));

  // Benches thrown over, broken stones, and rubble under the walls.
  const wood = '#6a5240';
  for (const [x, z, ry, tip] of [[-15, -20, 0.2, 0], [-16.4, -31, -0.3, 1.45], [15.2, -21.5, 0.4, 0], [14.6, -29, -0.2, 1.5], [-14.8, -42, 1.2, 0], [15.8, -43, 1.9, 1.4]] as const) k.at({ x, z, ry, y: tip ? 0.24 : 0, rx: tip }, () => { k.box('wood', wood, 2.6, 0.1, 0.5, { y: 0.46 }); for (const e of [-1, 1]) k.box('wood', wood, 0.1, 0.46, 0.46, { x: e * 1.1 }); });
  const rocks = spots(zone, 'rock'), stone = rockMaterial(0.42);
  for (let v = 0; v < 2; v++) instanced(group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.1 })), '#a4adb8', 13 + v);
  const chips: Spot[] = [];
  for (let i = 0; i < (low ? 130 : 320); i++) { const c = i % 3 ? rocks[i % rocks.length] : null, a = r() * 6.28, d = 0.9 + r() * r() * 2.6; chips.push({ x: c ? c.x + Math.cos(a) * d : r() < 0.5 ? -19.5 + r() * 2 : 19.6 - r() * 2, z: c ? c.z + Math.sin(a) * d : -12 - r() * 40, rot: a, s: 0.06 + r() * r() * 0.24, y: 0.01 }); }
  instanced(group, pebble(21, 0.6), stone, chips.filter((c) => Math.abs(c.x) < 5.8 || c.z < -10.5 || (c.z > 38.6 && Math.abs(c.x) < 10.6)), '#98a2ae', 17, false);
  for (const c of zone.circles) if (c.prop === 'brazier') { k.at({ x: c.x, z: c.z }, () => brazier(k)); fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1 }); }
  // Candles for everyone who went in and did not come back.
  const wax: [number, number][] = [];
  for (let i = 0; i < 26; i++) wax.push([5.4 + r() * 4.6, 52.2 + r() * 1.5]);
  for (const [x, z] of wax) { const h = 0.1 + r() * 0.26; k.drum('snow', '#e8dcc0', 0.045, 0.04, h, { x, z }, { seg: 6 }); k.add('glow', new THREE.OctahedronGeometry(0.035), '#ffb648', { x, y: h + 0.05, z, sy: 1.8 }, { shade: 0.6 }); }
  fires.push({ x: 7.6, y: 0.4, z: 52.6, size: 0, power: 0.75, color: '#ffb060' });
  gate(k, group, fires, -10.1, 47.5, PI / 2, KEEP_GATE, STONE[2], 'flag');
}

// ---------------------------------------------------------------- the Grey Muster

const GHOST = '#b69cff', SHELF = 26;
interface Ring { mesh: THREE.InstancedMesh; tiles: { x: number; y: number; z: number; w: number; h: number; d: number; ry: number; wait: number; spin: [number, number]; r: number }[]; outer: number; fellAt: number }

/** The ground of the Grey Muster. It is laid in four rings, and all but the innermost fall away. */
export class Slab {
  private rings: Ring[] = [];
  private half: number = MUSTER_HALVES[0];
  private glow: THREE.ShaderMaterial;
  /** Seconds until the next ring goes, on the server's clock. */
  private left = Infinity;
  private clock = 0;
  private m = new THREE.Matrix4();

  constructor(s: Stage) {
    const { kit: k, group, fires, low } = s, r = rng(77), tint = new THREE.Color(), stone = surfaceMaterial('flag', { vertexColors: false, tri: 0.3, gain: 0.95 });
    MUSTER_HALVES.forEach((outer, n) => {
      const inner = MUSTER_HALVES[n + 1] ?? 0, rows = inner ? 2 : 4, t = (outer - inner) / rows, tiles: Ring['tiles'] = [];
      for (let row = 0; row < rows; row++) {
        const b = outer - row * t, mid = b - t / 2, len = 2 * b - t, count = Math.max(1, Math.round(len / (t * 1.3)));
        if (len <= t * 0.6 && !inner) break;
        for (let side = 0; side < 4; side++) for (let i = 0; i < count; i++) {
          const along = -b + ((i + 0.5) * len) / count, c = Math.cos(side * (PI / 2)), q = Math.sin(side * (PI / 2)), h = 0.9 + r() * (n === 3 ? 1.6 : 1.1);
          // Going round like the blades of a wheel, so no two seams run on.
          tiles.push({ x: along * c + mid * q, y: -h - r() * 0.05, z: -along * q + mid * c, w: len / count - 0.05, h, d: t - 0.05, ry: side * (PI / 2), wait: r() * 0.75, spin: [(r() - 0.5) * 2.4, (r() - 0.5) * 2.4], r: r() });
        }
      }
      const mesh = new THREE.InstancedMesh(chamferBox(1, 1, 1, 0.035).translate(0, 0.5, 0), stone, tiles.length);
      tiles.forEach((q, i) => mesh.setColorAt(i, tint.set(['#c6c2d2', '#b2aec0', '#d6d2de', '#a29eb2'][Math.floor(q.r * 4)])));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      this.rings.push({ mesh, tiles, outer, fellAt: -1 });
      this.lay(this.rings[n], 0, 0);
    });
    // Under it all, the root of whatever mountain this was cut from.
    const root = join([boulder(301, low ? 5 : 7, 0.7).scale(7.6, 5.5, 7.6), boulder(309, 4, 1).scale(4.4, 6, 4.2).translate(1.2, -5.5, -1)]);
    instanced(group, root, rockMaterial(0.16), [{ x: 0, y: -6.9, z: 0, rot: 0.4, s: 1 }], '#7a7290', 5, false, 0);
    this.glow = new THREE.ShaderMaterial({
      uniforms: { ...world, inner: { value: 0 }, outer: { value: 0 }, hot: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: WORLD,
      fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; uniform float uTime, inner, outer, hot;
        void main() { vec2 w = vP.xz; float e = max(abs(w.x), abs(w.y)); if (inner <= 0.0 || e > outer) discard;
          float line = smoothstep(0.10, 0.02, abs(e - inner - 0.06)) * (0.10 + 0.75 * hot), n = texture2D(uNoise, w * 0.13).r, m = texture2D(uNoise, w * 0.31 + 0.4).g;
          float crack = smoothstep(0.035 + hot * 0.03, 0.0, abs(n - 0.5 + (m - 0.5) * 0.35)), beat = 0.7 + 0.3 * sin(uTime * (3.0 + hot * 7.0) - e * 1.2);
          float on = step(inner, e) * hot; vec3 c = mix(vec3(0.42, 0.26, 1.0), vec3(1.0, 0.72, 0.95), hot * crack); gl_FragColor = vec4(c * (line + on * beat * (crack * 2.2 + 0.16 * m)), 1.0);
#include <colorspace_fragment>
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(MUSTER_HALVES[0] * 2, MUSTER_HALVES[0] * 2).rotateX(-PI / 2), this.glow);
    sheet.position.y = 0.035;
    sheet.renderOrder = 2;
    group.add(sheet);
    // A shield with nothing on it.
    const mark = sigil(13, '#a89ce0', 0.34);
    mark.position.y = 0.03;
    group.add(mark);
    // Pikes on broken rocks round about, each with the flag of a company nobody remembers.
    const isles: Spot[] = [], flags: Parameters<typeof rags>[0] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI * 2 + 0.2, back = Math.cos(a) + Math.sin(a) < 0.35, R = SHELF + 3 + r() * 4, x = Math.cos(a) * R * 1.12, z = Math.sin(a) * R * 1.12, y = back ? -1.2 + r() * 1.6 : -4.5 - r() * 2;
      isles.push({ x, z, y: y - 1.4, rot: r() * 6, s: 1.5 + r() * 1.1 });
      k.add('iron', new THREE.CylinderGeometry(0.05, 0.08, 5.6, 7), '#8a8698', { x, y: y + 2.6, z, rz: (r() - 0.5) * 0.2 }); k.add('iron', new THREE.ConeGeometry(0.12, 0.7, 5), '#b0acc0', { x, y: y + 5.7, z });
      k.add('iron', new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6).rotateZ(PI / 2), '#8a8698', { x, y: y + 4.9, z });
      flags.push({ x, y: y + 4.9, z, ry: 0.785 + (r() - 0.5) * 0.7, w: 1.6, h: 3.2 });
      if (i % 2) { const bx = x * 0.93, bz = z * 0.93; k.add('iron', lathe([[0, 0], [0.3, 0.05], [0.46, 0.4], [0.4, 0.42], [0.2, 0.2]], 14), '#8a8698', { x: bx, y: y + 0.4, z: bz }); fires.push({ x: bx, y: y + 0.8, z: bz, size: 1.1, power: 0.8, color: GHOST }); }
    }
    instanced(group, boulder(41, low ? 4 : 6, 1), rockMaterial(0.3), isles, '#857d9c', 44, false);
    group.add(rags(flags, '#7a7884', '#d8d4e4'));
    fires.push({ x: 0, y: 3, z: 0, size: 0, power: 0.7, color: '#a890ff' });
  }

  private lay(ring: Ring, shake: number, fallen: number) {
    ring.tiles.forEach((q, i) => {
      const t = Math.max(0, fallen - q.wait), out = 1 + t * 0.12;
      const y = q.y - 9 * t * t + (shake ? Math.sin(this.clock * (31 + q.r * 18) + q.r * 40) * 0.035 * shake : 0);
      // Tiles turn about their own middle, and their colour and texture go with them.
      this.m.copy(mat4({ x: q.x * out, y: y + q.h / 2, z: q.z * out, ry: q.ry, rx: q.spin[0] * t, rz: q.spin[1] * t + (shake ? Math.sin(this.clock * 23 + q.r * 60) * 0.006 * shake : 0) }));
      ring.mesh.setMatrixAt(i, this.m.multiply(mat4({ y: -q.h / 2, sx: q.w, sy: q.h, sz: q.d })));
    });
    ring.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Follows the server: how wide the ground still is, and when the next edge goes. */
  contest(e: EventView | null, first: boolean, now: number) {
    const half = e?.half ?? MUSTER_HALVES[0];
    for (const g of this.rings) if (g.outer > half && g.fellAt < 0) { g.fellAt = first ? 0 : this.clock; if (first) g.mesh.visible = false; }
    // The warning was for the edge that has just gone, not for the next one.
    if (half !== this.half) this.glow.uniforms.hot.value = 0;
    this.half = half;
    this.left = e?.next && e.phase === 'on' ? (e.next[1] - now) / 1000 : Infinity;
    const u = this.glow.uniforms, on = e?.next && e.phase === 'on';
    u.inner.value = on ? e.next![0] : 0;
    u.outer.value = half;
  }
  update(dt: number) {
    this.clock += dt;
    this.left -= dt;
    const warn = MUSTER_WARNING / 1000, hot = this.left < warn ? Math.min(1, 1 - (this.left / warn) * 0.75) : 0;
    this.glow.uniforms.hot.value += (hot - this.glow.uniforms.hot.value) * Math.min(1, dt * 4);
    for (const g of this.rings) {
      if (!g.mesh.visible) continue;
      if (g.fellAt >= 0) { const t = this.clock - g.fellAt; if (t > 3) g.mesh.visible = false; else this.lay(g, 0, t); }
      else if (g.outer === this.half && hot > 0) this.lay(g, hot, 0);
    }
  }
}
