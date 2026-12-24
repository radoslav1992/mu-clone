import * as THREE from 'three';
import { P, sharedTime } from './rig';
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

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const shader = (frag: string) => () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, c: { value: new THREE.Color() }, uTime: sharedTime, map: { value: tex.rune() } },
  vertexShader: VERT,
  fragmentShader: `varying vec2 vUv; uniform float k, uTime; uniform vec3 c; uniform sampler2D map;\nvoid main() { ${frag}\n#include <colorspace_fragment>\n}`,
  ...additive,
});

const flat = (s: number) => new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2);
const KINDS = {
  slash: {
    geo: () => sector(0.75, 2.5, 2.7),
    mat: shader(`float head = smoothstep(0.0, 0.45, k) * 1.25;
      float trail = smoothstep(head - 0.75, head, vUv.x) * step(vUv.x, head);
      float band = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
      gl_FragColor = vec4(mix(c, vec3(1.0), band * trail * 0.55) * trail * band * (1.0 - k) * 1.15, 1.0);`),
  },
  spin: {
    geo: () => sector(0.9, 3.7, 6.283, 48),
    mat: shader(`float a = fract(vUv.x + k * 1.9);
      float band = smoothstep(0.1, 0.7, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
      gl_FragColor = vec4(mix(c, vec3(1.0), pow(a, 14.0) * 0.6) * pow(a, 3.4) * band * (0.35 + 0.65 * vUv.y) * (1.0 - k * k) * 0.95, 1.0);`),
  },
  shock: {
    geo: () => sector(0.02, 1, 6.283, 48),
    mat: shader(`float r = vUv.y, e = 0.15 + k * 0.85;
      float ring = smoothstep(e - 0.22, e, r) * (1.0 - smoothstep(e, e + 0.03, r));
      gl_FragColor = vec4(c * ring * (1.0 - k) * 2.2, 1.0);`),
  },
  vortex: {
    geo: () => flat(2),
    mat: shader(`vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
      float s = sin(a * 3.0 + 9.0 * log(r + 0.05) + uTime * 11.0);
      float env = smoothstep(1.0, 0.65, r) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.75, k);
      vec3 col = c * (0.25 + smoothstep(0.1, 1.0, s) * 1.5) + vec3(1.0, 0.8, 1.0) * smoothstep(0.2, 0.0, r);
      gl_FragColor = vec4(col * env, 1.0);`),
  },
  rune: {
    geo: () => flat(2),
    mat: shader(`vec2 p = vUv - 0.5; float a = k * 1.6; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p + 0.5;
      gl_FragColor = vec4(c * texture2D(map, p).a * step(length(vUv - 0.5), 0.5) * smoothstep(0.0, 0.15, k) * smoothstep(1.0, 0.6, k) * 1.6, 1.0);`),
  },
  beam: {
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0),
    mat: shader(`float s = 0.65 + 0.35 * sin(vUv.x * 60.0 + uTime * 5.0 + vUv.y * 5.0);
      gl_FragColor = vec4(c * pow(1.0 - vUv.y, 1.6) * s * smoothstep(0.0, 0.1, k) * (1.0 - k) * 1.3, 1.0);`),
  },
  orb: { geo: () => new THREE.SphereGeometry(0.5, 10, 8), mat: shader('gl_FragColor = vec4(mix(c, vec3(1.0), 0.45) * 1.3, 1.0);') },
  arrow: { geo: () => new THREE.CylinderGeometry(0.012, 0.035, 1, 5).rotateX(Math.PI / 2), mat: shader('gl_FragColor = vec4(mix(c, vec3(1.0), 0.5) * 1.4, 1.0);') },
  bolt: { geo: () => boltGeometry(), mat: shader('float e = 1.0 - abs(vUv.x * 2.0 - 1.0); gl_FragColor = vec4(mix(c, vec3(1.0), pow(e, 2.0)) * pow(e, 1.3) * (1.0 - k) * 2.4, 1.0);') },
};
type Kind = keyof typeof KINDS;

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

const tmp = new THREE.Vector3();

export class Fx {
  group = new THREE.Group();
  private live: Item[] = [];
  private free = new Map<Kind, Item[]>();
  private geos = new Map<Kind, THREE.BufferGeometry>();
  constructor(public particles: Particles, private camera: THREE.Camera) {}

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
  rune(x: number, z: number, r: number, color: THREE.ColorRepresentation, dur: number) {
    const m = this.spawn('rune', color, dur).mesh;
    m.position.set(x, 0.06, z);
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
  jewel: new THREE.OctahedronGeometry(0.17),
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

export function dropMesh(kind: 'gold' | 'jewel' | 'gear', color: string) {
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
    const m = shader('gl_FragColor = vec4(c * pow(1.0 - vUv.y, 1.5) * (0.75 + 0.25 * sin(uTime * 4.0)) * 0.9, 1.0);')();
    m.uniforms.c.value.set(color);
    return m;
  }));
  ray.scale.set(1.3, kind === 'jewel' ? 3.6 : 1.3, 1.3);
  g.add(ray);
  if (kind === 'jewel') {
    const j = new THREE.Mesh(shells.jewel, cached(`jewel${color}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, metalness: 0.2, roughness: 0.15, flatShading: true })));
    j.position.y = 0.34;
    j.name = 'spin';
    g.add(j);
  } else {
    const mat = cached(`gear${color}`, () => new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4, emissive: color, emissiveIntensity: 0.18 }));
    const blade = new THREE.Mesh(P.box, mat);
    blade.scale.set(0.09, 0.04, 0.8);
    blade.rotation.y = 0.7;
    blade.position.y = 0.07;
    const guard = new THREE.Mesh(P.box, mat);
    guard.scale.set(0.34, 0.06, 0.07);
    guard.rotation.y = 0.7;
    guard.position.set(-0.13, 0.08, -0.16);
    const shield = new THREE.Mesh(P.dome, mat);
    shield.scale.set(0.42, 0.18, 0.42);
    shield.position.set(0.14, 0.03, -0.1);
    g.add(blade, guard, shield);
  }
  return g;
}
