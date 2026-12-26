import * as THREE from 'three';
import { mateOf } from '../../shared/companions';
import { isSteed, steedGeometry } from './mates';
import { gemMesh, relicGeometry } from './relics';
import { rigMaterial } from './rig';
import { detail } from './sculpt';
import { sharedTime, world } from './shading';
import { tex } from './textures';

export interface Emit {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number; size: number; color: THREE.Color;
  g?: number; drag?: number;
}

/** Every spark, ember and wisp in the game lives in this one Points object. */
export class Particles {
  points: THREE.Points;
  private n: number;
  private cursor = 0;
  private d: Float32Array; // x y z vx vy vz life max g drag size r g b
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private siz: THREE.BufferAttribute;
  constructor(max: number) {
    this.n = max;
    this.d = new Float32Array(max * 14);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.siz = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aCol', this.col);
    g.setAttribute('aSize', this.siz);
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex.soft() }, uScale: { value: 600 } },
      vertexShader: `attribute vec3 aCol; attribute float aSize; varying vec3 vCol; uniform float uScale;
        void main() { vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / -mv.z; }`,
      fragmentShader: `varying vec3 vCol; uniform sampler2D map;
        void main() { gl_FragColor = vec4(vCol * texture2D(map, gl_PointCoord).a, 1.0);
#include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  setScale(px: number) { (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = px; }

  emit(p: Emit) {
    const i = this.cursor * 14, d = this.d;
    this.cursor = (this.cursor + 1) % this.n;
    d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z;
    d[i + 3] = p.vx ?? 0; d[i + 4] = p.vy ?? 0; d[i + 5] = p.vz ?? 0;
    d[i + 6] = d[i + 7] = p.life;
    d[i + 8] = p.g ?? 0; d[i + 9] = p.drag ?? 0; d[i + 10] = p.size;
    d[i + 11] = p.color.r; d[i + 12] = p.color.g; d[i + 13] = p.color.b;
  }
  burst(x: number, y: number, z: number, n: number, color: THREE.Color, o: { speed: number; life: number; size: number; up?: number; g?: number; drag?: number }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, s = o.speed * (0.4 + Math.random() * 0.6), c = Math.sqrt(1 - e * e);
      this.emit({ x, y, z, vx: Math.cos(a) * c * s, vy: e * s + (o.up ?? 0), vz: Math.sin(a) * c * s, life: o.life * (0.6 + Math.random() * 0.5), size: o.size * (0.6 + Math.random() * 0.7), color, g: o.g, drag: o.drag });
    }
  }
  update(dt: number) {
    const d = this.d, pos = this.pos.array as Float32Array, col = this.col.array as Float32Array, siz = this.siz.array as Float32Array;
    for (let k = 0, i = 0, j = 0; k < this.n; k++, i += 14, j += 3) {
      if (d[i + 6] <= 0) { siz[k] = 0; continue; }
      d[i + 6] -= dt;
      const damp = Math.max(0, 1 - d[i + 9] * dt);
      d[i + 3] *= damp; d[i + 5] *= damp;
      d[i + 4] = d[i + 4] * damp - d[i + 8] * dt;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt;
      if (d[i + 1] < 0.03) { d[i + 1] = 0.03; d[i + 4] *= -0.35; }
      const t = Math.max(0, d[i + 6] / d[i + 7]);
      const fade = t < 0.85 ? t / 0.85 : (1 - t) / 0.15;
      pos[j] = d[i]; pos[j + 1] = d[i + 1]; pos[j + 2] = d[i + 2];
      col[j] = d[i + 11] * fade; col[j + 1] = d[i + 12] * fade; col[j + 2] = d[i + 13] * fade;
      siz[k] = d[i + 10] * (0.5 + t * 0.5);
    }
    this.pos.needsUpdate = this.col.needsUpdate = this.siz.needsUpdate = true;
  }
  clear() { this.d.fill(0); }
}

// ---------------------------------------------------------------- shader meshes

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;

/** Flat ring sector with u along the sweep and v across the band. */
function sector(inner: number, outer: number, angle: number, seg = 28) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg - 0.5) * angle, s = Math.sin(a), c = Math.cos(a);
    pos.push(s * inner, 0, c * inner, s * outer, 0, c * outer);
    uv.push(i / seg, 0, i / seg, 1);
    if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const VERT = 'varying vec2 vUv; varying float vFace; void main() { vUv = uv; vFace = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** `solid` things cover what is behind them, with the alpha the shader writes. Everything else only adds light. */
const shader = (frag: string, solid = false) => () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, c: { value: new THREE.Color() }, uTime: sharedTime, uNoise: world.uNoise, map: { value: tex.rune() } },
  vertexShader: VERT,
  fragmentShader: `varying vec2 vUv; varying float vFace; uniform float k, uTime; uniform vec3 c; uniform sampler2D map, uNoise;\nvoid main() { ${frag}\n#include <colorspace_fragment>\n}`,
  ...additive, ...(solid ? { blending: THREE.NormalBlending, side: THREE.FrontSide, depthWrite: true } : {}),
});

const flat = (s: number) => new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2);
const KINDS = {
  slash: {
    geo: () => sector(0.75, 2.5, 2.7),
    mat: shader(`float head = smoothstep(0.0, 0.45, k) * 1.25;
      float trail = smoothstep(head - 0.75, head, vUv.x) * step(vUv.x, head);
      float band = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
      // Streaks drawn out along the sweep, and a white-hot line where the edge passes.
      float n = texture2D(uNoise, vec2(vUv.x * 0.35 - k * 0.5, vUv.y * 1.6)).r, edge = smoothstep(0.74, 0.88, vUv.y) * (1.0 - smoothstep(0.90, 0.97, vUv.y));
      gl_FragColor = vec4((c * band * smoothstep(0.25, 0.75, n) * 1.3 + mix(c, vec3(1.0), 0.6) * edge * trail * 2.6) * trail * (1.0 - k), 1.0);`),
  },
  spin: {
    geo: () => sector(0.9, 3.7, 6.283, 48),
    mat: shader(`float a = fract(vUv.x + k * 1.9);
      float band = smoothstep(0.1, 0.7, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
      float n = texture2D(uNoise, vec2(vUv.x * 1.0 + k * 0.9, vUv.y * 1.3)).r, edge = smoothstep(0.76, 0.88, vUv.y) * (1.0 - smoothstep(0.90, 0.98, vUv.y));
      gl_FragColor = vec4((c * band * smoothstep(0.28, 0.72, n) * 0.9 + mix(c, vec3(1.0), 0.55) * edge * 1.1) * pow(a, 3.4) * smoothstep(1.0, 0.95, a) * (1.0 - k * k) * 0.8, 1.0);`),
  },
  shock: {
    geo: () => sector(0.02, 1, 6.283, 48),
    mat: shader(`float r = vUv.y, e = 0.15 + k * 0.85;
      float ring = smoothstep(e - 0.22, e, r) * (1.0 - smoothstep(e, e + 0.03, r));
      // The front breaks up as it runs out: a bright lip with torn dust behind it.
      float n = texture2D(uNoise, vec2(vUv.x * 2.0, r * 0.5 - k * 0.4)).r * 0.6 + texture2D(uNoise, vec2(vUv.x * 5.0, r * 1.4 - k)).b * 0.5;
      float lip = smoothstep(e - 0.05, e, r) * (1.0 - smoothstep(e, e + 0.02, r));
      gl_FragColor = vec4(c * (ring * smoothstep(0.35 + k * 0.3, 0.85, n) * 1.1 + lip * (0.4 + n) * 1.8) * (1.0 - k) * (1.0 - k), 1.0);`),
  },
  /** Ground that is about to be struck. It has to read on snow and on ash, so it covers instead of adding light. */
  mark: {
    geo: () => flat(2),
    mat: () => {
      const m = shader(`vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x), n = texture2D(uNoise, p * 0.6 + uTime * 0.08).r;
        float rim = smoothstep(0.90, 0.95, r) * (1.0 - smoothstep(0.97, 1.0, r)), teeth = smoothstep(0.80, 0.84, r) * (1.0 - smoothstep(0.88, 0.90, r)) * step(0.35, fract(a * 3.8197 + k * 1.2));
        float front = smoothstep(k - 0.16, k, r) * (1.0 - smoothstep(k, k + 0.012, r)), fill = 1.0 - smoothstep(k - 0.02, k, r), late = smoothstep(0.7, 1.0, k);
        float glow = rim * 1.0 + teeth * 0.75 + front * 0.9, cover = clamp(glow + fill * (0.30 + n * 0.22 + late * 0.2) + (1.0 - smoothstep(0.96, 1.0, r)) * 0.16, 0.0, 0.95);
        gl_FragColor = vec4(mix(c * 0.30, mix(c, vec3(1.0, 0.92, 0.8), 0.06 + late * 0.12) * (1.35 + late * 0.9), clamp(glow + fill * n * 0.35, 0.0, 1.0)), cover * smoothstep(0.0, 0.08, k));`)();
      m.blending = THREE.NormalBlending;
      return m;
    },
  },
  vortex: {
    geo: () => flat(2),
    mat: shader(`vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
      float s = sin(a * 3.0 + 9.0 * log(r + 0.05) + uTime * 11.0);
      float env = smoothstep(1.0, 0.65, r) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.75, k);
      float l = log(r + 0.05), n = texture2D(uNoise, vec2(a * 0.3183 + l * 0.55 + uTime * 0.9, l * 0.42 + uTime * 0.55)).r, m = texture2D(uNoise, vec2(a * 0.6366 + l * 1.3 + uTime * 1.6, l * 1.1 + uTime)).b;
      float arms = smoothstep(-0.3, 1.0, s) * smoothstep(0.25, 0.8, n * 0.65 + m * 0.5);
      vec3 col = c * (0.04 + arms * 1.0) + mix(c, vec3(1.0), 0.4) * pow(arms, 5.0) * 1.1 + mix(c, vec3(1.0), 0.5) * smoothstep(0.16, 0.05, r) * 1.6;
      gl_FragColor = vec4(col * env, 1.0);`),
  },
  rune: {
    geo: () => flat(2),
    mat: shader(`vec2 p = vUv - 0.5; float a = k * 1.6; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p + 0.5;
      gl_FragColor = vec4(c * texture2D(map, p).a * step(length(vUv - 0.5), 0.5) * smoothstep(0.0, 0.15, k) * smoothstep(1.0, 0.5, k) * (0.45 + 0.9 * texture2D(uNoise, vUv * 0.6 + uTime * 0.06).r), 1.0);`),
  },
  beam: {
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0),
    mat: shader(`float s = 0.25 + 1.3 * smoothstep(0.3, 0.8, texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.05, vUv.y * 0.35 - uTime * 0.45)).r);
      gl_FragColor = vec4(c * pow(1.0 - vUv.y, 1.6) * s * vFace * vFace * smoothstep(0.0, 0.1, k) * (1.0 - k) * 1.3, 1.0);`),
  },
  crack: {
    geo: () => flat(2),
    mat: shader(`vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x), w = texture2D(uNoise, p * 0.35).r - 0.5;
      float spokes = abs(fract(a * 1.2732 + w * 1.6 + sin(r * 9.0) * 0.07) - 0.5) * r, web = abs(texture2D(uNoise, p * 0.55 + 0.3).g - 0.5);
      float line = smoothstep(0.030, 0.0, spokes) + smoothstep(0.018, 0.0, web) * 0.6, reach = smoothstep(min(1.0, k * 7.0), min(1.0, k * 7.0) - 0.35, r + w * 0.4);
      float cool = (1.0 - k) * (1.0 - k);
      gl_FragColor = vec4((mix(c, vec3(1.0, 0.7, 0.3), cool * 0.4) * line * (0.3 + cool) * 1.5 + c * smoothstep(0.7, 0.0, r) * 0.25) * reach * cool, 1.0);`),
  },
  /** A thin band for anything that opens like a hoop. */
  ring: {
    geo: () => sector(0.86, 1, 6.283, 64),
    mat: shader(`float n = texture2D(uNoise, vec2(vUv.x * 3.0 + k * 0.7, vUv.y * 0.3)).r, band = smoothstep(0.0, 0.7, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
      gl_FragColor = vec4((c * band * (0.35 + n) + mix(c, vec3(1.0), 0.6) * smoothstep(0.7, 0.86, vUv.y) * (1.0 - smoothstep(0.88, 0.96, vUv.y)) * 1.3) * smoothstep(0.0, 0.1, k) * (1.0 - k) * 1.3, 1.0);`),
  },
  /** The edge of a wide cut, thrown outwards as one piece. */
  arc: {
    geo: () => sector(0.55, 1, 2.3, 40),
    mat: shader(`float ends = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x), v = vUv.y / (0.78 + 0.22 * ends), n = texture2D(uNoise, vec2(vUv.x * 1.6, v * 0.5 - k * 0.6)).r;
      float band = smoothstep(0.1, 0.92, v) * (1.0 - smoothstep(0.93, 1.0, v)), edge = smoothstep(0.8, 0.92, v) * (1.0 - smoothstep(0.93, 1.0, v));
      gl_FragColor = vec4((c * band * smoothstep(0.25, 0.75, n) * 1.0 + mix(c, vec3(1.0), 0.45) * edge * 1.5) * ends * smoothstep(0.0, 0.08, k) * (1.0 - k * k), 1.0);`),
  },
  /** Fire standing on a circle. The noise repeats a whole number of times around it, so there is no seam. */
  flames: {
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 56, 1, true).translate(0, 0.5, 0),
    mat: shader(`float y = vUv.y, n = texture2D(uNoise, vec2(vUv.x * 4.0, y * 0.42 - uTime * 0.75)).r * 0.62 + texture2D(uNoise, vec2(vUv.x * 9.0 + 0.3, y * 0.8 - uTime * 1.4)).b * 0.5;
      float cut = y * (0.78 + k * 0.5) + 0.16 + k * 0.18, body = smoothstep(cut, cut + 0.24, n), core = smoothstep(cut + 0.14, cut + 0.5, n);
      gl_FragColor = vec4((c * body * 1.1 + vec3(1.0, 0.78, 0.36) * core * 1.5) * (1.0 - k) * smoothstep(0.0, 0.08, k) * (1.0 - y * 0.5), 1.0);`),
  },
  /** One tongue of fire: two crossed sheets. */
  flame: {
    geo: () => crossed(),
    mat: shader(`float x = vUv.x * 2.0 - 1.0, y = vUv.y, sway = (texture2D(uNoise, vec2(y * 0.4 - uTime * 0.8, uTime * 0.13)).r - 0.5) * y * 1.3;
      float n = texture2D(uNoise, vec2(vUv.x * 0.8, y * 0.7 - uTime * 1.3)).r, w = (1.0 - y) * (0.55 + 0.45 * smoothstep(0.0, 0.18, y)) * smoothstep(1.0, 0.6, k);
      float d = 1.0 - smoothstep(w * 0.35, w + 0.02, abs(x + sway) + (n - 0.45) * 0.55);
      gl_FragColor = vec4((c * d * 0.62 + vec3(1.0, 0.62, 0.2) * d * d * d * (1.0 - y) * 0.5) * smoothstep(0.0, 0.12, k), 1.0);`),
  },
  /** Black rock with fire showing through the cracks. */
  fireball: {
    geo: () => new THREE.IcosahedronGeometry(0.5, 2),
    mat: shader(`float n = texture2D(uNoise, vUv * vec2(2.0, 1.0)).r, m = texture2D(uNoise, vUv * vec2(5.0, 2.5) + uTime * 0.1).b, seam = smoothstep(0.1, 0.0, abs(n - 0.5)) + smoothstep(0.06, 0.0, abs(m - 0.5)) * 0.6;
      gl_FragColor = vec4(vec3(0.05, 0.028, 0.02) * (0.6 + vFace) + (c * 1.5 + vec3(0.4, 0.22, 0.02)) * seam + c * pow(1.0 - vFace, 1.6) * 1.3, 1.0);`, true),
  },
  /** Crystal: clear where it faces you, bright along its edges. */
  ice: {
    geo: () => crystal(),
    mat: shader(`float rim = 1.0 - vFace, vein = texture2D(uNoise, vec2(vUv.x * 1.4, vUv.y * 0.7)).r;
      gl_FragColor = vec4(c * (0.16 + 0.34 * vUv.y + smoothstep(0.5, 0.8, vein) * 0.22) + mix(c, vec3(1.0), 0.45) * pow(rim, 2.2) * 0.85, (0.62 + rim * 0.36) * smoothstep(1.0, 0.72, k));`, true),
  },
  /** A lost soul: a bright head with a tail that tatters. */
  wisp: {
    geo: () => new THREE.LatheGeometry([[0, 0.34], [0.12, 0.31], [0.2, 0.2], [0.22, 0.04], [0.18, -0.2], [0.12, -0.6], [0.06, -1.1], [0.001, -1.6]].map(([x, y]) => new THREE.Vector2(x, y)), 14).rotateX(Math.PI / 2),
    mat: shader(`float n = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.9 - uTime * 1.6)).r, tail = 1.0 - vUv.y;
      gl_FragColor = vec4((c * smoothstep(0.75 - tail * 0.7, 1.0 - tail * 0.5, n + 0.2) * 0.34 + mix(c, vec3(1.0), 0.35) * pow(tail, 5.0) * vFace * 0.55) * smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.82, k), 1.0);`),
  },
  mist: {
    geo: () => new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 0, 1.5708),
    mat: shader(`float n = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.05, vUv.y * 0.8 - uTime * 0.09)).r * 0.6 + texture2D(uNoise, vec2(vUv.x * 4.0 - uTime * 0.07, vUv.y * 1.7 + uTime * 0.05)).b * 0.5;
      gl_FragColor = vec4(c * smoothstep(0.42, 0.92, n) * vFace * vFace * smoothstep(0.0, 0.14, k) * smoothstep(1.0, 0.4, k) * 0.75, 1.0);`),
  },
  /** A bowed wall that rolls forward. */
  wall: {
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -0.95, 1.9).translate(0, 0.5, -0.8),
    mat: shader(`float x = abs(vUv.x * 2.0 - 1.0), y = vUv.y, n = texture2D(uNoise, vec2(vUv.x * 1.3, y * 0.5 - uTime * 0.9)).r;
      float top = 0.55 + 0.3 * n - x * x * 0.45, lip = smoothstep(top - 0.22, top, y) * (1.0 - smoothstep(top, top + 0.05, y)), body = (1.0 - smoothstep(top - 0.05, top, y)) * (0.18 + smoothstep(0.35, 0.8, n) * 0.6);
      gl_FragColor = vec4((c * body * 0.8 + mix(c, vec3(1.0), 0.3) * lip * 0.95) * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.55, k) * (1.0 - x * 0.5), 1.0);`),
  },
  /** A streak from one point to another, brightest where it is going. */
  lance: {
    geo: () => new THREE.CylinderGeometry(0.5, 0.18, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
    mat: shader(`float n = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.6 - uTime * 2.2)).r;
      gl_FragColor = vec4((c * smoothstep(0.3, 0.8, n) * 1.2 + mix(c, vec3(1.0), 0.6) * pow(vFace, 3.0) * 1.1) * smoothstep(k * 1.3 - 0.35, k * 1.3 + 0.1, vUv.y) * (1.0 - k) * vFace, 1.0);`),
  },
  orb: { geo: () => new THREE.SphereGeometry(0.5, 10, 8), mat: shader('float f = clamp(vFace, 0.0, 1.0); gl_FragColor = vec4(c * pow(f, 1.6) * 0.7 + mix(c, vec3(1.0), 0.6) * pow(f, 12.0) * 1.2, 1.0);') },
  arrow: { geo: () => new THREE.CylinderGeometry(0.012, 0.035, 1, 5).rotateX(Math.PI / 2), mat: shader('gl_FragColor = vec4(mix(c, vec3(1.0), 0.5 * vUv.y) * (0.25 + 1.5 * vUv.y * vUv.y), 1.0);') },
  bolt: { geo: () => boltGeometry(), mat: shader('float e = 1.0 - abs(vUv.x * 2.0 - 1.0); gl_FragColor = vec4((c * pow(e, 2.6) * 1.3 + mix(c, vec3(1.0), 0.7) * smoothstep(0.80, 0.94, e) * 4.0) * (1.0 - k), 1.0);') },
};
type Kind = keyof typeof KINDS;

function crossed() {
  const a = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), b = a.clone().rotateY(Math.PI / 2), g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...a.attributes[k].array, ...b.attributes[k].array]), a.attributes[k].itemSize));
  g.setIndex([...a.index!.array, ...[...b.index!.array].map((i) => i + 4)]);
  return g;
}
/** A shard with a broken point, standing on its foot. */
function crystal() {
  const g = new THREE.CylinderGeometry(0.13, 0.2, 0.72, 5, 1).translate(0, 0.36, 0).toNonIndexed(), t = new THREE.ConeGeometry(0.13, 0.28, 5, 1).translate(0, 0.86, 0).toNonIndexed(), out = new THREE.BufferGeometry();
  for (const k of ['position', 'uv']) out.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...g.attributes[k].array, ...t.attributes[k].array]), g.attributes[k].itemSize));
  out.computeVertexNormals();
  return out;
}

const BOLT_SEG = 12;
function boltGeometry() {
  const g = new THREE.BufferGeometry();
  const n = (BOLT_SEG + 1) * 2;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [i % 2, (i >> 1) / BOLT_SEG]).flat(), 2));
  const idx: number[] = [];
  for (let i = 0; i < BOLT_SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setIndex(idx);
  return g;
}

interface Item { kind: Kind; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; dur: number; tick?: (k: number, m: THREE.Mesh) => void; done?: () => void }

const tmp = new THREE.Vector3(), WHITE = new THREE.Color('#fff');

export class Fx {
  group = new THREE.Group();
  private live: Item[] = [];
  private free = new Map<Kind, Item[]>();
  private geos = new Map<Kind, THREE.BufferGeometry>();
  /** Skills light up whatever stands near them. One lamp is enough, and it is always in the scene so nothing recompiles. */
  lamp = new THREE.PointLight('#ffffff', 0, 13, 1.7);
  private dim = 1;
  constructor(public particles: Particles, private camera: THREE.Camera) { if (!detail.low) this.group.add(this.lamp); }

  flash(x: number, y: number, z: number, color: THREE.ColorRepresentation, power: number, dur: number) {
    if (this.lamp.intensity > power) return;
    this.lamp.color.set(color).lerp(WHITE, 0.2);
    this.lamp.position.set(x, y, z);
    this.lamp.intensity = power;
    this.dim = power / dur;
  }

  private spawn(kind: Kind, color: THREE.ColorRepresentation, dur: number): Item {
    let it = this.free.get(kind)?.pop();
    if (!it) {
      // Bolts reshape themselves, so each needs its own buffer. Everything else shares one.
      let g = this.geos.get(kind);
      if (!g || kind === 'bolt') this.geos.set(kind, (g = KINDS[kind].geo()));
      const mesh = new THREE.Mesh(g, KINDS[kind].mat());
      mesh.frustumCulled = kind !== 'bolt';
      mesh.renderOrder = 4;
      it = { kind, mesh, t: 0, dur };
    }
    it.t = 0;
    it.dur = dur;
    it.tick = it.done = undefined;
    it.mesh.position.set(0, 0, 0);
    it.mesh.rotation.set(0, 0, 0);
    it.mesh.scale.setScalar(1);
    it.mesh.material.uniforms.c.value.set(color);
    it.mesh.material.uniforms.k.value = 0;
    this.group.add(it.mesh);
    this.live.push(it);
    return it;
  }
  update(dt: number) {
    this.lamp.intensity = Math.max(0, this.lamp.intensity - this.dim * dt);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const it = this.live[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.dur);
      it.mesh.material.uniforms.k.value = k;
      it.tick?.(k, it.mesh);
      if (k >= 1) {
        this.live.splice(i, 1);
        this.group.remove(it.mesh);
        const list = this.free.get(it.kind);
        if (list) list.push(it); else this.free.set(it.kind, [it]);
        it.done?.();
      }
    }
  }
  clear() {
    for (const it of this.live) { it.done = undefined; it.t = it.dur; }
    this.update(0);
    this.particles.clear();
  }

  slash(x: number, z: number, rot: number, color: THREE.ColorRepresentation, scale = 1) {
    const m = this.spawn('slash', color, 0.3).mesh;
    m.position.set(x, 1.05 * scale, z);
    m.rotation.set(0.12, rot, (Math.random() - 0.5) * 0.7);
    m.scale.setScalar(scale);
  }
  spin(x: number, z: number, color: THREE.ColorRepresentation) {
    for (const y of [0.7, 1.15]) this.spawn('spin', color, 0.5).mesh.position.set(x, y, z);
  }
  shock(x: number, z: number, r: number, color: THREE.ColorRepresentation, dur = 0.55) {
    const m = this.spawn('shock', color, dur).mesh;
    m.position.set(x, 0.08, z);
    m.scale.set(r, 1, r);
  }
  crack(x: number, z: number, r: number, color: THREE.ColorRepresentation, dur = 2.2) {
    const m = this.spawn('crack', color, dur).mesh;
    m.position.set(x, 0.05, z);
    m.rotation.y = Math.random() * 6;
    m.scale.set(r, 1, r);
  }
  rune(x: number, z: number, r: number, color: THREE.ColorRepresentation, dur: number) {
    const m = this.spawn('rune', color, dur).mesh;
    m.position.set(x, 0.06, z);
    m.scale.set(r, 1, r);
  }
  mark(x: number, z: number, r: number, color: THREE.ColorRepresentation, dur: number) {
    const m = this.spawn('mark', color, dur).mesh;
    // Above most of the grass, so blades do not eat the ring.
    m.position.set(x, 0.17, z);
    m.scale.set(r, 1, r);
  }
  vortex(x: number, z: number, r: number, color: THREE.ColorRepresentation) {
    const m = this.spawn('vortex', color, 1.45).mesh;
    m.position.set(x, 0.12, z);
    m.scale.set(r, 1, r);
  }
  beam(x: number, z: number, r: number, h: number, color: THREE.ColorRepresentation, dur: number) {
    const m = this.spawn('beam', color, dur).mesh;
    m.position.set(x, 0, z);
    m.scale.set(r, h, r);
  }
  /** A hoop that opens from one radius to another while it moves from one height to another. */
  ring(x: number, z: number, r0: number, r1: number, y0: number, y1: number, color: THREE.ColorRepresentation, dur: number) {
    const it = this.spawn('ring', color, dur);
    it.tick = (k, m) => { const e = 1 - (1 - k) * (1 - k), r = r0 + (r1 - r0) * e; m.position.set(x, y0 + (y1 - y0) * e, z); m.scale.set(r, 1, r); };
    it.tick(0, it.mesh);
  }
  /** The same hoop, standing upright around something that flies through it. */
  halo(x: number, y: number, z: number, facing: number, r: number, color: THREE.ColorRepresentation, dur: number) {
    const it = this.spawn('ring', color, dur);
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.set(Math.PI / 2, facing, 0, 'YXZ');
    it.tick = (k, m) => m.scale.setScalar(r * (0.4 + k * 0.8));
    it.tick(0, it.mesh);
  }
  arc(x: number, z: number, facing: number, r0: number, r1: number, color: THREE.ColorRepresentation, dur: number, y = 0.95) {
    const it = this.spawn('arc', color, dur);
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.set(0.06, facing, 0, 'YXZ');
    it.tick = (k, m) => m.scale.setScalar(r0 + (r1 - r0) * (1 - (1 - k) ** 2));
    it.tick(0, it.mesh);
  }
  flames(x: number, z: number, r0: number, r1: number, h: number, color: THREE.ColorRepresentation, dur: number) {
    const it = this.spawn('flames', color, dur);
    it.mesh.position.set(x, 0, z);
    it.tick = (k, m) => { const e = 1 - (1 - k) ** 3, r = r0 + (r1 - r0) * e; m.scale.set(r, h * (0.5 + 0.5 * Math.sin(Math.min(1, k * 1.4) * Math.PI)), r); };
    it.tick(0, it.mesh);
  }
  flame(x: number, z: number, h: number, color: THREE.ColorRepresentation, dur: number, y = 0) {
    const m = this.spawn('flame', color, dur).mesh;
    m.position.set(x, y, z);
    m.rotation.y = Math.random() * 3;
    m.scale.set(h * 0.8, h * 1.4, h * 0.8);
  }
  /** Crystal or burning stone that bursts out of the ground. `away` leans it from the middle of the blast. */
  spike(x: number, z: number, h: number, color: THREE.ColorRepresentation, dur: number, away?: number) {
    const it = this.spawn('ice', color, dur), lean = away === undefined ? (Math.random() - 0.5) * 0.5 : 0.45;
    it.mesh.position.set(x, -0.05, z);
    it.mesh.rotation.set(0, away === undefined ? Math.random() * 6 : -away, -lean, 'YXZ');
    it.tick = (k, m) => m.scale.set(h * 1.1, h * 1.3 * Math.min(1, k * 9) * (1 - Math.max(0, k - 0.75) * 2), h * 1.1);
    it.tick(0, it.mesh);
  }
  mist(x: number, z: number, r: number, h: number, color: THREE.ColorRepresentation, dur: number) {
    const it = this.spawn('mist', color, dur), turn = Math.random() * 6;
    it.mesh.position.set(x, 0, z);
    it.tick = (k, m) => { const e = 0.55 + 0.45 * (1 - (1 - k) ** 3); m.scale.set(r * e, h * e, r * e); m.rotation.y = turn + k * 0.5; };
    it.tick(0, it.mesh);
  }
  wall(x0: number, z0: number, x1: number, z1: number, w: number, h: number, color: THREE.ColorRepresentation, dur: number) {
    const it = this.spawn('wall', color, dur);
    it.mesh.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    it.tick = (k, m) => { const e = 1 - (1 - k) ** 1.6, s = w * (0.7 + e * 0.6); m.position.set(x0 + (x1 - x0) * e, 0, z0 + (z1 - z0) * e); m.scale.set(s, h, s); };
    it.tick(0, it.mesh);
  }
  lance(x0: number, y: number, z0: number, x1: number, z1: number, w: number, color: THREE.ColorRepresentation, dur: number) {
    const m = this.spawn('lance', color, dur).mesh;
    m.position.set(x0, y, z0);
    m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    m.scale.set(w, w, Math.hypot(x1 - x0, z1 - z0));
  }
  /** A blade's path drawn upwards, for an uppercut. */
  crescent(x: number, z: number, facing: number, color: THREE.ColorRepresentation, scale: number) {
    const m = this.spawn('slash', color, 0.36).mesh;
    m.position.set(x - Math.sin(facing) * scale, 1.1, z - Math.cos(facing) * scale);
    m.rotation.set(0, facing, Math.PI / 2, 'YXZ');
    m.scale.setScalar(scale);
  }
  /** Something that comes down out of the sky. */
  fall(kind: 'fireball' | 'ice' | 'arrow', x0: number, y0: number, z0: number, x1: number, z1: number, size: number, color: THREE.ColorRepresentation, dur: number, trail?: (p: THREE.Vector3) => void, land?: () => void) {
    const it = this.spawn(kind, color, dur), a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, 0.1, z1);
    it.mesh.position.copy(a);
    it.mesh.lookAt(b);
    // A shard is modelled standing up, so it is turned to fall point first.
    if (kind === 'ice') it.mesh.rotateX(Math.PI / 2);
    it.mesh.scale.setScalar(size);
    it.tick = (k, m) => { m.position.lerpVectors(a, b, k * k * 0.35 + k * 0.65); if (kind === 'fireball') m.rotation.x += 0.2; trail?.(m.position); };
    it.done = land;
  }
  /** Follows any path, facing the way it goes. */
  wisp(path: (k: number, out: THREE.Vector3) => void, color: THREE.ColorRepresentation, size: number, dur: number) {
    const it = this.spawn('wisp', color, dur), next = new THREE.Vector3(), c = new THREE.Color(color);
    it.mesh.scale.setScalar(size);
    it.tick = (k, m) => {
      path(k, m.position);
      path(k + 0.02, next);
      m.lookAt(next);
      if (Math.random() < 0.6) this.particles.emit({ x: m.position.x, y: m.position.y, z: m.position.z, vy: 0.3, life: 0.5, size: 0.24 * size, color: c });
    };
    it.tick(0, it.mesh);
  }
  bolt(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, width = 0.34) {
    const it = this.spawn('bolt', color, 0.34);
    const a = from.clone(), b = to.clone(), len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    const side = dir.clone().cross(this.camera.getWorldDirection(tmp)).normalize();
    let next = 0;
    it.tick = (k, mesh) => {
      if (k < next) return;
      next = k + 0.2;
      const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= BOLT_SEG; i++) {
        const u = i / BOLT_SEG, off = Math.sin(u * Math.PI) * (Math.random() - 0.5) * Math.min(1.5, len * 0.2);
        for (const s of [-1, 1]) {
          tmp.copy(a).addScaledVector(dir, u * len).addScaledVector(side, off + s * width * 0.5);
          p.setXYZ(i * 2 + (s > 0 ? 1 : 0), tmp.x, tmp.y, tmp.z);
        }
      }
      p.needsUpdate = true;
    };
    it.tick(0, it.mesh);
  }
  /** Flies from a point to a moving target and calls back on impact. */
  projectile(kind: 'orb' | 'arrow', from: THREE.Vector3, target: () => THREE.Vector3, color: THREE.ColorRepresentation, size: number, dur: number, hit?: () => void) {
    const it = this.spawn(kind, color, dur);
    const a = from.clone(), c = new THREE.Color(color);
    it.mesh.position.copy(a);
    it.mesh.scale.setScalar(size);
    it.tick = (k, mesh) => {
      const b = target();
      mesh.position.lerpVectors(a, b, k);
      mesh.lookAt(b);
      this.particles.emit({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, vz: (Math.random() - 0.5) * 0.7, life: 0.32, size: size * (kind === 'orb' ? 0.9 : 0.28), color: c });
    };
    it.done = hit;
  }
  levelUp(x: number, z: number) {
    this.beam(x, z, 1.15, 7, '#ffd27a', 1.7);
    this.beam(x, z, 0.55, 9, '#fff2c8', 1.4);
    this.rune(x, z, 2.2, '#ffb43c', 1.8);
    this.shock(x, z, 4.5, '#ffcf70', 0.8);
    this.flash(x, 1.6, z, '#ffc070', 90, 1.6);
    const c = new THREE.Color('#ffc65a');
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.283, r = 0.3 + Math.random();
      this.particles.emit({ x: x + Math.cos(a) * r, y: 0.1, z: z + Math.sin(a) * r, vy: 2 + Math.random() * 4, life: 0.9 + Math.random() * 0.8, size: 0.16, color: c });
    }
  }
}

// ---------------------------------------------------------------- persistent shells

const shells = {
  bubble: new THREE.SphereGeometry(1, 20, 14),
  sigil: flat(2),
  ray: new THREE.CylinderGeometry(0.02, 0.13, 1, 8, 1, true).translate(0, 0.5, 0),
};

export function shieldBubble() {
  const m = new THREE.Mesh(shells.bubble, new THREE.ShaderMaterial({
    uniforms: { uTime: sharedTime },
    vertexShader: 'varying vec3 n, v, p; void main() { p = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 n, v, p; uniform float uTime;
      void main() { float f = pow(1.0 - abs(dot(n, v)), 2.4); float w = 0.6 + 0.4 * sin(p.y * 14.0 - uTime * 5.0 + sin(p.x * 9.0));
        gl_FragColor = vec4(vec3(0.35, 0.5, 1.0) * (f * 1.3 + 0.05) * w, 1.0);
#include <colorspace_fragment>
      }`,
    ...additive, side: THREE.FrontSide,
  }));
  m.scale.set(0.95, 1.3, 0.95);
  m.position.y = 1.1;
  return m;
}

export function sigil(color: string) {
  const m = new THREE.Mesh(shells.sigil, new THREE.MeshBasicMaterial({ map: tex.rune(), color: new THREE.Color(color).multiplyScalar(1.4), ...additive }));
  m.position.y = 0.05;
  m.scale.setScalar(1.45);
  m.renderOrder = 2;
  return m;
}

const dropMats = new Map<string, THREE.Material>();
const cached = <T extends THREE.Material>(key: string, make: () => T) => {
  let m = dropMats.get(key);
  if (!m) dropMats.set(key, (m = make()));
  return m as T;
};
const coin = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10);

export function dropMesh(kind: 'gold' | 'jewel' | 'gear', color: string, id = '', rare = false) {
  const g = new THREE.Group();
  if (kind === 'gold') {
    const mat = cached('gold', () => new THREE.MeshStandardMaterial({ color: '#e0a83a', metalness: 0.7, roughness: 0.35, emissive: '#5a3a08' }));
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(coin, mat);
      c.position.set((Math.random() - 0.5) * 0.34, 0.03 + i * 0.018, (Math.random() - 0.5) * 0.34);
      c.rotation.set((Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7);
      g.add(c);
    }
    return g;
  }
  const ray = new THREE.Mesh(shells.ray, cached(`ray${kind}${color}`, () => {
    const m = shader('gl_FragColor = vec4(c * pow(1.0 - vUv.y, 1.8) * smoothstep(0.0, 0.16, vUv.y) * vFace * vFace * (0.75 + 0.25 * sin(uTime * 4.0)) * 1.1, 1.0);')();
    m.uniforms.c.value.set(color);
    return m;
  }));
  ray.scale.set(1.3, kind === 'jewel' || rare ? 3.6 : 1.3, 1.3);
  g.add(ray);
  if (kind === 'jewel') {
    const j = gemMesh(id);
    j.position.y = 0.4;
    j.scale.setScalar(0.34);
    j.name = 'spin';
    g.add(j);
  } else {
    // The piece itself, dropped where its owner fell.
    const wings = id.startsWith('wings'), m = new THREE.Mesh(relicGeometry(wings ? 'armor_4' : id), cached(rare ? 'rare' : 'gear', () => { const r = rigMaterial(); if (rare) r.u.uRare.value.fill(1); return r.mat; }));
    m.castShadow = true;
    const weapon = id.startsWith('weapon'), helm = id.startsWith('helmet'), feather = id.startsWith('feather'), small = /^(ring|pendant|orb|token|fruit|part|ticket)/.test(id), sword = id === 'dawnbrand', chest = id.startsWith('casket'), off = id.startsWith('offhand');
    m.scale.setScalar(weapon ? 1.25 : sword ? 1.7 : feather ? 0.75 : small ? 0.34 : helm || /^(gloves|boots)/.test(id) ? 0.62 : 0.95);
    if (weapon) m.rotation.set(0, Math.random() * 6, id.includes('ranger') ? 0 : Math.PI / 2 - 0.08, 'YXZ'); else m.rotation.set(helm ? 0.35 : -Math.PI / 2 + 0.25, Math.random() * 6, helm ? 0.4 : 0, 'YXZ');
    if (weapon && id.includes('ranger')) m.rotation.x = Math.PI / 2;
    // Shields lie on their backs, face up.
    if (off && !id.includes('ranger')) m.rotation.set(0, Math.random() * 6, Math.PI / 2 - 0.12, 'YXZ');
    if (chest) { m.scale.setScalar(0.62); m.rotation.set(0, 0.5 + Math.random() * 0.8, 0); }
    m.position.y = chest ? 0.24 : weapon || off || feather ? 0.07 : small ? 0.1 : helm ? 0.22 : 0.2;
    // A companion waits on its feet, looking about for somebody to follow.
    if (id.startsWith('mate_')) {
      const kind = mateOf(id)!.id;
      if (isSteed(kind)) { m.geometry = steedGeometry(kind); m.scale.setScalar(0.42); }
      m.geometry.computeBoundingBox();
      m.rotation.set(0, (isSteed(kind) ? -0.9 : 0.2) + Math.random() * 1.1, 0);
      m.position.y = 0.03 - m.geometry.boundingBox!.min.y * m.scale.y;
    }
    g.add(m);
  }
  return g;
}
