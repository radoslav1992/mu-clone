import * as THREE from 'three';
import type { Particles } from './fx';
import { Kit } from './kit';
import { detail, tube, type V3 } from './sculpt';
import { world, type Fire } from './shading';

/**
 * The Rift Crucible: a bronze bowl of light on three clawed feet, with a splinter of the rift turning in a
 * cage of rings above it. Everything that does not move goes into the town's own kit.
 */
const PI = Math.PI, RIFT = '#0c9c84', BRONZE = '#b98a4c', IRON = '#6d6a74', LIP = 1.86, HEART = 3.45;
const turned = (pts: [number, number][], seg: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

function body(k: Kit) {
  // Eight-sided steps, with channels cut into them that carry the light in.
  k.drum('flag', '#a8a2a6', 2.42, 2.3, 0.2, { ry: PI / 8 }, { seg: 8 }); k.drum('flag', '#c6c0c0', 1.98, 1.9, 0.2, { y: 0.2, ry: PI / 8 }, { seg: 8 });
  for (let i = 0; i < 8; i++) k.at({ ry: (i * PI) / 4 }, () => {
    k.box('glow', '#0a6a5a', 0.05, 0.02, 0.75, { y: 0.395, z: 1.42 }, { shade: 0.6 }); k.box('glow', '#0a6a5a', 0.34, 0.02, 0.045, { y: 0.395, z: 1.3 + (i % 2) * 0.22 }, { shade: 0.6 });
    k.box('iron', IRON, 0.2, 0.1, 0.2, { y: 0.36, z: 1.86, ry: PI / 4 }); k.add('iron', new THREE.OctahedronGeometry(0.075), BRONZE, { y: 0.52, z: 1.86, sy: 1.5 });
  });
  // The bowl: turned bronze with a beaded belly and a lip thick enough to rest an arm on.
  k.add('iron', turned([[0, 0.86], [0.34, 0.86], [0.42, 0.94], [0.74, 1.04], [1.08, 1.24], [1.25, 1.5], [1.24, 1.66], [1.38, 1.74], [1.44, 1.83], [1.4, 1.92], [1.28, 1.93], [1.2, 1.84], [1.14, 1.62], [0.9, 1.4]], detail.low ? 26 : 44), BRONZE, {}, { shade: 0.62 });
  for (const [y, q] of [[1.33, 1.17], [1.6, 1.27]]) k.add('iron', new THREE.TorusGeometry(q, 0.034, 6, detail.low ? 24 : 40).rotateX(PI / 2), '#e0b468', { y });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; k.add('iron', new THREE.SphereGeometry(0.052, 8, 6), '#e6bc74', { x: Math.cos(a) * 1.245, z: Math.sin(a) * 1.245, y: 1.465 }); }
  for (let i = 0; i < 6; i++) k.at({ ry: (i * PI) / 3 + PI / 6 }, () => { k.add('iron', new THREE.OctahedronGeometry(0.1), '#8a6434', { y: 1.27, z: 1.13, sx: 0.9, sy: 1.5, sz: 0.6 }); k.add('glow', new THREE.OctahedronGeometry(0.05), RIFT, { y: 1.27, z: 1.19, sy: 1.5 }, { shade: 0.5 }); });
  for (let i = 0; i < 3; i++) k.at({ ry: (i * PI * 2) / 3 }, () => {
    // A clawed foot, and behind it a horn that rises to hold the cage.
    k.add('iron', tube([[0, 1.24, 1.04], [0, 1.02, 1.36], [0, 0.66, 1.28], [0, 0.44, 1.42]], [0.17, 0.15, 0.1, 0.15], { seg: 8, steps: 14 }), BRONZE);
    for (const s of [-1, 0, 1]) k.add('iron', tube([[s * 0.05, 0.5, 1.44], [s * 0.14, 0.52, 1.6], [s * 0.18, 0.41, 1.74]], [0.07, 0.06, 0.008], { seg: 6, steps: 8 }), '#d8c49a');
    k.at({ ry: PI / 3 }, () => {
      k.box('iron', IRON, 0.62, 0.34, 0.5, { y: 0.38, z: 1.6 });
      k.add('iron', tube([[0, 0.62, 1.62], [0, 1.5, 1.94], [0, 2.7, 2.02], [0, 3.8, 1.66], [0, 4.6, 0.94], [0, 4.86, 0.4]], [0.2, 0.19, 0.15, 0.12, 0.08, 0.012], { seg: 8, steps: 30 }), '#4e4c58');
      for (const [y, z, w, t] of [[1.02, 1.79, 0.225, -0.34], [2.1, 2.01, 0.2, -0.1], [3.2, 1.9, 0.165, 0.3], [4.16, 1.4, 0.125, 0.75]]) k.add('iron', new THREE.TorusGeometry(w, 0.042, 6, 18).rotateX(PI / 2), BRONZE, { y, z, rx: t });
      for (const [y, z, l] of [[2.62, 2.1, 0.42], [3.46, 1.86, 0.36], [4.05, 1.52, 0.28]]) k.add('iron', tube([[0, y, z], [0, y + l * 0.35, z + l * 0.55], [0, y + l, z + l * 0.62]], [0.09, 0.06, 0.006], { seg: 6, steps: 8 }), '#5c5866');
      for (const [y, z] of [[1.54, 2.14], [2.36, 2.2]]) k.add('glow', new THREE.OctahedronGeometry(0.1), RIFT, { y, z: z - 0.02, sx: 0.7, sy: 1.7, sz: 0.5 }, { shade: 0.45 });
      // The arm that carries the cage, and a chain down to the lip.
      k.add('iron', tube([[0, HEART - 0.1, 1.83], [0, HEART + 0.05, 1.52], [0, HEART, 1.2]], [0.075, 0.06, 0.07], { seg: 6, steps: 8 }), BRONZE);
      for (let j = 0; j < 9; j++) { const t = j / 8; k.add('iron', new THREE.TorusGeometry(0.066, 0.018, 5, 10), '#8a8690', { y: 2.95 - t * 1.05 - Math.sin(t * PI) * 0.2, z: 1.98 - t * 0.6, ry: (j % 2) * (PI / 2), rx: -0.4 }); }
    });
  });
  // The keeper's things: a still, its coil, and what came out of it.
  k.at({ x: 1.72, z: 1.0, ry: -0.5 }, () => {
    k.box('wood', '#8a705a', 0.95, 0.52, 0.46, { y: 0.2 }); k.box('wood', '#b0927a', 1.08, 0.07, 0.56, { y: 0.72 });
    k.add('iron', new THREE.SphereGeometry(0.19, 14, 10), '#d08a54', { x: -0.28, y: 0.98 }); k.add('iron', tube([[-0.28, 1.14, 0], [-0.22, 1.38, 0], [0.0, 1.36, 0.02], [0.14, 1.08, 0.04]], [0.06, 0.035, 0.028, 0.02], { seg: 7, steps: 14 }), '#d08a54');
    k.add('iron', tube(Array.from({ length: 22 }, (_, j): V3 => [0.2 + Math.cos(j * 0.9) * 0.085, 1.1 - j * 0.014, Math.sin(j * 0.9) * 0.085]), [0.014], { seg: 5, steps: 44 }), '#e0a068');
    for (const [x, z, c, s] of [[0.4, 0.1, RIFT, 1], [0.32, -0.14, '#8a5cff', 0.8], [0.02, 0.15, '#ff9a3a', 0.7]] as const) { k.add('glow', new THREE.SphereGeometry(0.09, 10, 8), `#${new THREE.Color(c).multiplyScalar(0.28).getHexString()}`, { x, y: 0.76 + 0.09 * s, z, sx: s, sy: s, sz: s }, { shade: 0.2 }); k.drum('iron', '#c8d0d8', 0.03 * s, 0.024 * s, 0.12 * s, { x, y: 0.76 + 0.16 * s, z }, { seg: 7 }); }
  });
}

/** The two rings of the cage, notched like the wheels of a clock. */
function ring(q: number, w: number, color: string, notches: number) {
  const k = new Kit(), g = new THREE.Group();
  k.add('iron', new THREE.TorusGeometry(q, w, 7, detail.low ? 34 : 54), color); k.add('iron', new THREE.TorusGeometry(q + w * 1.1, w * 0.45, 5, detail.low ? 34 : 54), '#e0b468');
  for (let i = 0; i < notches; i++) { const a = (i / notches) * PI * 2, x = Math.cos(a), y = Math.sin(a); if (i % 3) k.box('iron', '#e0b468', 0.035, w * 2.4, w * 2.6, { x: x * q, y: y * q - w * 1.2, rz: a + PI / 2 }); else k.add('glow', new THREE.OctahedronGeometry(w * 1.25), RIFT, { x: x * q, y: y * q, sz: 1.5 }, { shade: 0.6 }); }
  k.build(g);
  return g;
}

const POOL = `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime, flare; uniform vec3 hot;
  void main() {
    vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
    float a = atan(p.y, p.x), l = log(r + 0.12), t = uTime * (0.10 + flare * 0.25);
    vec2 s = vec2(a * 0.3183 + l * 0.55 + t * 0.5, l * 0.5 + t);
    float n = texture2D(uNoise, s).r * 0.6 + texture2D(uNoise, s * 2.1 - vec2(t, 0.0)).b * 0.5, core = exp(-r * r * 9.0);
    vec3 deep = vec3(0.003, 0.016, 0.028), rift = mix(vec3(0.0, 0.34, 0.26), hot, flare * 0.8), far = vec3(0.07, 0.025, 0.24);
    vec3 c = mix(deep, mix(far, rift, smoothstep(0.35, 0.75, n)), smoothstep(0.42, 0.88, n)) + rift * pow(smoothstep(0.52, 0.98, n), 3.0) * 1.5;
    c += mix(rift, vec3(1.0), 0.35) * core * (0.75 + flare * 3.0) + rift * smoothstep(0.86, 1.0, r) * 0.5;
    gl_FragColor = vec4(c * (1.0 + flare * 1.4), 1.0);
#include <colorspace_fragment>
  }`;
const BEAM = `varying vec2 vUv; varying float vEdge; uniform sampler2D uNoise; uniform float uTime, flare; uniform vec3 hot;
  void main() {
    float n = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.10, vUv.y * 0.55 - uTime * (0.35 + flare))).r, soft = pow(vEdge, 2.2);
    vec3 c = mix(vec3(0.05, 0.70, 0.58), hot, flare * 0.8);
    float k = smoothstep(0.42, 0.85, n) * soft * (1.0 - vUv.y * mix(0.85, 0.15, flare)) * (0.38 + flare * 1.9) + soft * soft * flare * 0.5;
    gl_FragColor = vec4(c * k, 1.0);
#include <colorspace_fragment>
  }`;

export class Crucible {
  private rings: [THREE.Group, THREE.Group, THREE.Group];
  private u = { ...world, flare: { value: 0 }, hot: { value: new THREE.Color('#ffffff') } };
  private spin = 0;
  private at = 0;
  constructor(k: Kit, group: THREE.Group, fires: Fire[], public x: number, public z: number, ry: number) {
    k.at({ x, z, ry }, () => body(k));
    const vertex = 'varying vec2 vUv; varying float vEdge; void main() { vUv = uv; vEdge = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.19, 40).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: POOL }));
    pool.position.set(x, LIP - 0.1, z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.95, HEART - LIP + 0.9, 26, 1, true).translate(0, (HEART - LIP + 0.9) / 2, 0), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: BEAM, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.position.set(x, LIP - 0.08, z);
    beam.renderOrder = 2;
    // The splinter itself: a handful of crystals around one long one.
    const h = new Kit(), heart = new THREE.Group();
    for (const [px, py, pz, s, t] of [[0, 0, 0, 1, 0], [0.13, -0.12, 0.05, 0.55, -0.5], [-0.14, 0.08, 0.02, 0.5, 0.45], [0.02, -0.05, -0.14, 0.6, 0.15], [-0.03, 0.2, 0.12, 0.4, -0.2]]) h.add('glow', new THREE.OctahedronGeometry(0.17), s === 1 ? '#1fc0a4' : '#0a7a68', { x: px, y: py, z: pz, rz: t, sx: s, sy: s * 2.6, sz: s }, { shade: 0.35 });
    h.build(heart);
    this.rings = [ring(1.12, 0.062, '#7d7a88', 24), ring(0.84, 0.05, BRONZE, 18), heart];
    for (const g of this.rings) g.position.set(x, HEART, z);
    group.add(pool, beam, ...this.rings);
    fires.push({ x: x + 0.9, y: 2.0, z: z + 0.9, size: 0, power: 2.4, color: '#2ee6c8' }, { x, y: 0.42, z, size: 0.75, power: 0.8 });
  }
  /** Something is burning in it. The colour says how it is going. */
  blaze(color: string, power = 1) { this.u.hot.value.set(color); this.u.flare.value = Math.max(this.u.flare.value, power); }
  update(dt: number, p: Particles, near: boolean) {
    const f = this.u.flare;
    f.value = Math.max(0, f.value - dt * (f.value > 0.6 ? 0.35 : 0.8));
    this.spin += dt * (0.5 + f.value * 7);
    const [a, b, c] = this.rings, s = this.spin;
    a.rotation.set(1.15 + Math.sin(s * 0.31) * 0.28, s * 0.42, 0.2);
    b.rotation.set(s * 0.7, 0.5, Math.cos(s * 0.27) * 0.5);
    c.rotation.set(0.12, -s * 0.9, 0);
    c.position.y = HEART + Math.sin(s * 1.3) * 0.06;
    for (const g of this.rings) g.updateMatrix();
    if (!near) return;
    this.at += dt * (9 + f.value * 90);
    for (; this.at > 1; this.at--) {
      const o = Math.random() * PI * 2, q = 0.35 + Math.random() * 0.75;
      p.emit({ x: this.x + Math.cos(o) * q, y: LIP, z: this.z + Math.sin(o) * q, vx: -Math.sin(o) * 0.9 - Math.cos(o) * 0.35, vz: Math.cos(o) * 0.9 - Math.sin(o) * 0.35, vy: 0.9 + Math.random() * (1.1 + f.value * 3), life: 1.1, size: 0.1 + Math.random() * 0.09, color: f.value > 0.15 ? this.u.hot.value : MOTE });
    }
  }
}
const MOTE = new THREE.Color('#2ee6c8').multiplyScalar(1.4);
