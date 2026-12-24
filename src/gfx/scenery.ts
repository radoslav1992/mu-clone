import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, rng, type Circle, type PropKind, type Zone, type ZoneId } from '../../shared/world';
import type { Particles } from './fx';
import { heroGeometry } from './models';
import { P, sharedTime } from './rig';
import { groundMask, tex } from './textures';

export interface Mood { fog: string; near: number; far: number; hemi: [string, string, number]; key: [string, number]; fire: string }
export const MOODS: Record<ZoneId, Mood> = {
  haven: { fog: '#14131d', near: 26, far: 62, hemi: ['#7a8bbb', '#4a3829', 1.5], key: ['#aebfe6', 1.7], fire: '#ff9238' },
  ashen: { fog: '#151a1c', near: 24, far: 56, hemi: ['#7d94ae', '#3d3426', 1.75], key: ['#c3d2e0', 2.3], fire: '#ff8a30' },
  spire: { fog: '#1c0709', near: 26, far: 64, hemi: ['#a0505a', '#3a100c', 1.35], key: ['#ffb0a0', 1.7], fire: '#ff4a30' },
};

type Place = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number };
const mat4 = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 }: Place) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Collects static geometry by material and merges it, so a whole town is a handful of draw calls. */
class Kit {
  private sets = new Map<string, THREE.BufferGeometry[]>();
  private parent = new THREE.Matrix4();
  at(p: Place, build: () => void) {
    const old = this.parent;
    this.parent = old.clone().multiply(mat4(p));
    build();
    this.parent = old;
  }
  add(set: string, geo: THREE.BufferGeometry, color: string, p: Place = {}, shade = 0.7) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = THREE.MathUtils.lerp(shade, 1.08, (g.attributes.position.getY(i) - min.y) / (max.y - min.y || 1));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.applyMatrix4(this.parent.clone().multiply(mat4(p)));
    const list = this.sets.get(set);
    if (list) list.push(g); else this.sets.set(set, [g]);
  }
  /** Box with texture coordinates in world units, so bricks keep their size. */
  box(set: string, color: string, w: number, h: number, d: number, p: Place = {}, shade = 0.7, scale = 0.32) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * dims[i >> 2][0] * scale, uv.getY(i) * dims[i >> 2][1] * scale);
    this.add(set, g, color, { ...p, y: (p.y ?? 0) + h / 2 }, shade);
  }
  build(group: THREE.Group) {
    for (const [set, list] of this.sets) {
      const m = new THREE.Mesh(mergeGeometries(list), setMaterial(set));
      m.castShadow = set !== 'glow';
      m.receiveShadow = set !== 'glow';
      group.add(m);
      list.forEach((g) => g.dispose());
    }
  }
}

const mats = new Map<string, THREE.Material>();
function setMaterial(set: string) {
  let m = mats.get(set);
  if (!m) {
    const map = { brick: tex.brick, roof: tex.roof, wood: tex.wood, plain: tex.grime, flag: tex.flag, bark: tex.bark, crimson: tex.crimson }[set];
    m = set === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ map: map!(), vertexColors: true, color: new THREE.Color().setScalar(1.7) });
    mats.set(set, m);
  }
  return m;
}

const prism = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
})();

function gable(k: Kit, w: number, h: number, d: number, y: number) {
  // Two tiled slopes plus plaster ends. The ridge runs along z.
  const len = Math.hypot(w / 2 + 0.4, h), a = Math.atan2(h, w / 2 + 0.4);
  k.add('wood', prism, '#6a5440', { y, sx: w, sy: h * 0.94, sz: d });
  for (const s of [-1, 1]) k.box('roof', '#b08a90', len, 0.16, d + 0.8, { x: (s * (w / 2 + 0.4)) / 2, y: y + h / 2 - 0.05, rz: -s * a }, 0.6, 0.45);
  k.box('wood', '#5a4430', 0.22, 0.22, d + 1, { y: y + h - 0.05 });
}

function house(k: Kit, w: number, d: number, h: number, seed: number) {
  const r = rng(seed);
  const wall = h * 0.62;
  k.box('brick', '#a89a8a', w, wall * 0.5, d);
  k.box('plain', ['#7d6d58', '#6c6256', '#7a5f4c'][seed % 3], w - 0.15, wall * 0.5, d - 0.15, { y: wall * 0.5 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood', '#5f4833', 0.25, wall, 0.25, { x: (x * w) / 2, z: (z * d) / 2 });
  for (const z of [-1, 1]) { k.box('wood', '#5f4833', w, 0.2, 0.2, { y: wall * 0.5, z: (z * d) / 2 }); k.box('wood', '#5f4833', w, 0.2, 0.2, { y: wall - 0.2, z: (z * d) / 2 }); }
  for (const x of [-1, 1]) { k.box('wood', '#5f4833', 0.2, 0.2, d, { y: wall * 0.5, x: (x * w) / 2 }); k.box('wood', '#5f4833', 0.2, 0.2, d, { y: wall - 0.2, x: (x * w) / 2 }); }
  const pane = (x: number, y: number, z: number, ry: number) => k.at({ x, y, z, ry }, () => {
    k.box('glow', r() < 0.8 ? '#ffb04a' : '#5a3a1c', 0.7, 0.9, 0.06, {}, 0.8);
    k.box('wood', '#3b2b1e', 0.08, 0.9, 0.1); k.box('wood', '#3b2b1e', 0.86, 0.1, 0.12, { y: -0.08 }); k.box('wood', '#3b2b1e', 0.86, 0.1, 0.12, { y: 0.88 });
  });
  for (const f of [-0.28, 0.28]) { pane(f * w, wall * 0.58, d / 2, 0); pane(w / 2, wall * 0.58, f * d, Math.PI / 2); }
  k.at({ z: d / 2 + 0.02 }, () => { k.box('wood', '#4b3524', 1.15, 1.9, 0.12); k.box('plain', '#8a7f70', 1.5, 0.22, 0.6); });
  gable(k, w, h - wall, d, wall);
  k.box('brick', '#8a7c70', 0.8, h - wall + 1, 0.8, { x: -w * 0.26, y: wall, z: -d * 0.2 });
}

const PROP_KIT: Partial<Record<PropKind, (k: Kit, c: Circle) => void>> = {
  brazier(k) {
    k.add('plain', P.taper, '#3c3a40', { y: 0.12, sx: 0.8, sy: 0.24, sz: 0.8 });
    k.add('plain', P.cyl, '#4a474c', { y: 0.65, sx: 0.16, sy: 1, sz: 0.16 });
    for (let i = 0; i < 3; i++) k.add('plain', P.box, '#4a474c', { x: Math.cos(i * 2.09) * 0.24, z: Math.sin(i * 2.09) * 0.24, y: 0.5, ry: -i * 2.09, rz: 0.4, sx: 0.07, sy: 1, sz: 0.07 });
    k.add('plain', P.taperUp, '#57525a', { y: 1.28, sx: 1.05, sy: 0.38, sz: 1.05 });
    k.add('glow', P.dome, '#ff7a20', { y: 1.4, sx: 0.8, sy: 0.28, sz: 0.8 }, 0.6);
  },
  crate(k) {
    k.box('wood', '#8a6a48', 1.1, 1.1, 1.1);
    k.box('wood', '#7a5c3e', 0.8, 0.8, 0.8, { x: 0.15, y: 1.1, z: -0.1, ry: 0.5 });
    k.add('wood', P.cyl, '#6d5138', { x: 1.05, y: 0.6, z: 0.35, sx: 0.85, sy: 1.2, sz: 0.85 });
    for (const y of [0.3, 0.9]) k.add('plain', P.ring, '#3a383c', { x: 1.05, y, z: 0.35, rx: Math.PI / 2, sx: 0.88, sy: 0.88, sz: 0.6 });
  },
  well(k) {
    k.add('brick', new THREE.CylinderGeometry(1.5, 1.6, 0.95, 18, 1, true), '#a59a8c', { y: 0.47 });
    k.add('brick', new THREE.CylinderGeometry(1.15, 1.15, 0.95, 18, 1, true).scale(-1, 1, 1), '#6a6258', { y: 0.47 });
    k.add('flag', new THREE.RingGeometry(1.1, 1.65, 18).rotateX(-Math.PI / 2), '#b0a494', { y: 0.95 });
    k.add('plain', new THREE.CircleGeometry(1.15, 18).rotateX(-Math.PI / 2), '#182430', { y: 0.5 });
    for (const s of [-1, 1]) k.box('wood', '#6d5138', 0.18, 2.6, 0.18, { x: s * 1.35 });
    k.at({ ry: Math.PI / 2 }, () => gable(k, 1.8, 0.9, 3, 2.5));
    k.add('wood', P.cyl, '#5a4430', { y: 2.1, rz: Math.PI / 2, sx: 0.16, sy: 2.7, sz: 0.16 });
  },
  pillar(k, c) {
    k.box('crimson', '#d0b0a8', 2.6, 0.7, 2.6);
    k.add('crimson', new THREE.CylinderGeometry(0.85, 1.05, 7, 8), '#c0a09a', { y: 4.1 });
    k.box('crimson', '#d0b0a8', 2.2, 0.5, 2.2, { y: 7.5 });
    for (let i = 0; i < 4; i++) k.add('glow', P.gem, '#ff2f3a', { x: Math.cos(i * 1.57 + c.rot) * 0.98, z: Math.sin(i * 1.57 + c.rot) * 0.98, y: 2.4 + (i % 2) * 2, sx: 0.26, sy: 0.9, sz: 0.26 });
  },
  statue(k) {
    k.add('flag', new THREE.CylinderGeometry(3, 3.1, 0.5, 28), '#b8ac9a', { y: 0.25 });
    k.add('flag', new THREE.CylinderGeometry(2.85, 2.85, 0.55, 28, 1, true), '#a89c8a', { y: 0.55 });
    k.add('glow', new THREE.RingGeometry(1.2, 2.72, 28).rotateX(-Math.PI / 2), '#0b1f2b', { y: 0.62 }, 1);
    k.box('flag', '#c0b4a2', 1.9, 1.6, 1.9, { y: 0.4, ry: 0.78 });
    k.box('flag', '#d0c4b2', 2.2, 0.25, 2.2, { y: 2, ry: 0.78 });
    const none = { helmet: [4, 0], armor: [5, 0], weapon: [5, 0], wings: null, wingUp: 0, aura: null, pet: false } as const;
    const stone = heroGeometry('knight', { ...none, helmet: [4, 0], armor: [5, 0], weapon: [5, 0] });
    k.add('plain', stone, '#b9b2a6', { y: 2.2, ry: 0.78, sx: 1.7, sy: 1.7, sz: 1.7 }, 0.6);
  },
};

function forge(k: Kit) {
  k.box('flag', '#8c8276', 9, 0.18, 6.8);
  k.box('brick', '#a29282', 9, 3.6, 0.6, { z: -3.1 });
  k.box('brick', '#a29282', 0.6, 3.6, 6.8, { x: -4.2 });
  for (const [x, z] of [[4.1, -2.9], [4.1, 3], [-4, 3]]) k.box('wood', '#6d5138', 0.35, 3.6, 0.35, { x, z });
  k.at({ ry: Math.PI / 2 }, () => gable(k, 6.8, 2, 9, 3.6));
  k.box('brick', '#8a7a6c', 3, 2.6, 1.9, { x: -1.6, z: -2 });
  k.box('brick', '#8a7a6c', 1.6, 5.4, 1.3, { x: -1.6, y: 2.4, z: -2.4 });
  k.box('glow', '#ff6a14', 1.5, 0.95, 0.1, { x: -1.6, y: 0.7, z: -1.03 }, 0.7);
  k.box('glow', '#ffcf6a', 1.0, 0.4, 0.12, { x: -1.6, y: 0.72, z: -1.02 }, 1);
  // Rack of blades.
  k.box('wood', '#5a4430', 3, 0.14, 0.4, { x: 2, y: 1.3, z: -2.6 });
  for (let i = 0; i < 5; i++) { k.box('plain', '#9aa2b0', 0.1, 1.5, 0.03, { x: 0.9 + i * 0.52, y: 1.1, z: -2.42 }, 0.6); k.box('plain', '#8a6a34', 0.36, 0.08, 0.08, { x: 0.9 + i * 0.52, y: 1.1, z: -2.42 }); }
}
function anvil(k: Kit) {
  k.box('wood', '#5a4430', 0.7, 0.55, 0.7);
  k.box('plain', '#5b6070', 0.42, 0.2, 0.42, { y: 0.55 }, 0.6);
  k.box('plain', '#7b8294', 0.95, 0.22, 0.4, { y: 0.75 }, 0.7);
  k.add('plain', P.cone, '#7b8294', { x: 0.68, y: 0.87, rz: -Math.PI / 2, sx: 0.28, sy: 0.5, sz: 0.34 });
}
function stall(k: Kit) {
  k.box('wood', '#8a6a48', 7, 1.05, 1.1, { z: 1.2 });
  k.box('wood', '#5a4430', 7.2, 0.12, 1.4, { y: 1.05, z: 1.2 });
  k.box('wood', '#6d5138', 7, 2.8, 0.25, { z: -1.7 });
  for (const [x, z] of [[-3.4, 1.7], [3.4, 1.7], [-3.4, -1.7], [3.4, -1.7]]) k.box('wood', '#5f4833', 0.2, z > 0 ? 3 : 3.7, 0.2, { x, z });
  for (let i = 0; i < 8; i++) k.box('plain', i % 2 ? '#a8935e' : '#7a1f28', 0.92, 0.07, 4.6, { x: -3.22 + i * 0.92, y: 3.25, z: 0.15, rx: 0.17 }, 0.9);
  for (const y of [1.3, 2.1]) k.box('wood', '#5a4430', 6.4, 0.08, 0.45, { y, z: -1.4 });
  const cols = ['#ff3a34', '#3a7aff', '#46d08a', '#ffb43c'];
  for (let i = 0; i < 18; i++) {
    const y = i < 9 ? 1.38 : 2.18, x = -2.9 + (i % 9) * 0.72;
    k.add('glow', P.ball, cols[(i * 7) % 4], { x, y: y + 0.16, z: -1.4, sx: 0.24, sy: 0.28, sz: 0.24 }, 0.35);
    k.add('plain', P.cyl, '#c8b890', { x, y: y + 0.34, z: -1.4, sx: 0.08, sy: 0.12, sz: 0.08 });
  }
  for (const [x, c] of [[-2, '#ff3a34'], [-1.6, '#3a7aff'], [1.9, '#ff3a34']] as const) k.add('glow', P.ball, c, { x, y: 1.3, z: 1.2, sx: 0.26, sy: 0.3, sz: 0.26 }, 0.35);
}
function vault(k: Kit) {
  k.box('brick', '#9a9084', 6, 4.6, 8);
  k.box('flag', '#b0a494', 6.6, 0.5, 8.6, { y: 4.6 });
  k.box('flag', '#b0a494', 5.2, 0.8, 7, { y: 5.1 });
  for (const z of [-3.2, 3.2]) k.add('flag', new THREE.CylinderGeometry(0.42, 0.5, 4.6, 10), '#c0b4a2', { x: 3.1, y: 2.3, z });
  k.at({ x: 3.02, y: 1.95, rz: Math.PI / 2 }, () => {
    k.add('plain', new THREE.CylinderGeometry(1.75, 1.75, 0.3, 24), '#6a6458');
    k.add('plain', new THREE.CylinderGeometry(1.45, 1.45, 0.42, 24), '#8d7a4e');
    k.add('plain', new THREE.TorusGeometry(0.7, 0.09, 6, 20).rotateX(Math.PI / 2), '#c79a4a', { y: -0.26 });
    for (let i = 0; i < 4; i++) k.add('plain', P.box, '#c79a4a', { y: -0.26, ry: i * 0.785, sx: 1.9, sy: 0.08, sz: 0.1 });
  });
}

const gates = new Map<string, THREE.ShaderMaterial>();
function gate(k: Kit, group: THREE.Group, x: number, z: number, ry: number, color: string, stone: string, set: string) {
  k.at({ x, z, ry }, () => {
    k.box(set, stone, 6.4, 0.35, 2.6);
    for (const s of [-1, 1]) {
      k.box(set, stone, 1.1, 4.6, 1.2, { x: s * 2.35, y: 0.3 });
      k.box(set, stone, 1.4, 0.4, 1.5, { x: s * 2.35, y: 4.9 });
      k.add('glow', P.gem, color, { x: s * 2.35, y: 5.9, sx: 0.5, sy: 0.95, sz: 0.5 }, 0.6);
    }
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; k.box(set, stone, 1, 0.7, 1.1, { x: Math.cos(a) * 2.35, y: 4.6 + Math.sin(a) * 1.5, rz: a - Math.PI / 2 }); }
  });
  let m = gates.get(color);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { uTime: sharedTime, c: { value: new THREE.Color(color) }, open: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime, open; uniform vec3 c;
        void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p * vec2(1.0, 0.92)), a = atan(p.y, p.x);
          float s = sin(a * 2.0 + 7.0 * log(r + 0.08) - uTime * 2.2) * 0.5 + 0.5; float t = sin(a * 5.0 - 5.0 * log(r + 0.1) + uTime * 1.4) * 0.5 + 0.5;
          float e = smoothstep(1.0, 0.78, r);
          vec3 col = c * (0.18 + s * 0.65 + t * 0.3) + vec3(1.0) * smoothstep(0.28, 0.0, r) * 0.6;
          gl_FragColor = vec4(col * e * mix(0.18, 1.0, open), 1.0);
#include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    gates.set(color, m);
  }
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(4, 5.2), m);
  disc.position.set(x, 2.9, z);
  disc.rotation.y = ry;
  group.add(disc);
}
export const setGateOpen = (color: string, open: boolean) => { const m = gates.get(color); if (m) m.uniforms.open.value = open ? 1 : 0; };
export const SPIRE_GATE = '#ff2f3f', PLAINS_GATE = '#5aa0ff';

// ---------------------------------------------------------------- instanced nature

function branchy(seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, depth > 1 ? 7 : 5, 1);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.6);
    g.applyMatrix4(new THREE.Matrix4().compose(from.clone().lerp(to, 0.5), new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, 1, 1)));
    parts.push(g);
    if (!depth) return;
    const n = depth === 3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, spread = 0.5 + r() * 0.55;
      const d = dir.clone().add(new THREE.Vector3(Math.cos(a) * spread, (r() - 0.35) * 0.5, Math.sin(a) * spread)).normalize();
      grow(from.clone().lerp(to, 0.72 + r() * 0.28), d, len * (0.55 + r() * 0.25), rad * 0.55, depth - 1);
    }
  };
  grow(new THREE.Vector3(), new THREE.Vector3((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), 2.3, 0.3, 3);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + r();
    const g = new THREE.ConeGeometry(0.16, 0.9, 5);
    g.applyMatrix4(mat4({ x: Math.cos(a) * 0.32, y: 0.12, z: Math.sin(a) * 0.32, ry: -a, rz: -1.25 }));
    parts.push(g);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

function pineGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, c: string, p: Place, shade: number) => {
    const n = g.toNonIndexed();
    n.applyMatrix4(mat4(p));
    n.computeBoundingBox();
    const { min, max } = n.boundingBox!, col = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < a.length / 3; i++) { const k = THREE.MathUtils.lerp(shade, 1.15, (n.attributes.position.getY(i) - min.y) / (max.y - min.y)); a.set([col.r * k, col.g * k, col.b * k], i * 3); }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(n);
  };
  put(new THREE.CylinderGeometry(0.14, 0.24, 1.8, 6), '#4a3a2c', { y: 0.9 }, 0.6);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.ConeGeometry(1.5 - i * 0.26, 1.55, 9, 1);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) if (p.getY(v) < 0) { const w = 1 + Math.sin(v * 2.7 + i) * 0.17; p.setXYZ(v, p.getX(v) * w, p.getY(v) - (w - 1) * 0.7, p.getZ(v) * w); }
    g.computeVertexNormals();
    put(g, '#34453a', { y: 1.55 + i * 0.82, ry: i * 0.7 }, 0.3);
  }
  return mergeGeometries(parts);
}
function rockGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position, r = rng(seed), seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    const k = seen.get(key) ?? 0.72 + r() * 0.5;
    seen.set(key, k);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
function graveGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.38, 0); s.lineTo(-0.38, 0.8); s.absarc(0, 0.8, 0.38, Math.PI, 0, true); s.lineTo(0.38, 0);
  return mergeGeometries([new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false }).translate(0, 0, -0.09), new THREE.BoxGeometry(1, 0.16, 0.45).toNonIndexed().translate(0, 0.08, 0)]);
}
const columnGeometry = () => mergeGeometries([
  new THREE.BoxGeometry(1.5, 0.35, 1.5).translate(0, 0.17, 0), new THREE.CylinderGeometry(0.5, 0.58, 3.4, 10).translate(0, 2, 0), new THREE.CylinderGeometry(0.62, 0.5, 0.3, 10).translate(0.05, 3.75, 0.03),
]);

function instanced(group: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, items: { x: number; z: number; rot: number; s: number; y?: number; tilt?: number }[], tint: string, seed: number, shadow = true) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const r = rng(seed), c = new THREE.Color();
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, mat4({ x: it.x, y: it.y ?? 0, z: it.z, ry: it.rot, rz: it.tilt ?? 0, sx: it.s, sy: it.s * (0.9 + r() * 0.25), sz: it.s }));
    mesh.setColorAt(i, c.set(tint).multiplyScalar(0.75 + r() * 0.5));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

// ---------------------------------------------------------------- ground

function ground(zone: Zone) {
  const [a, b, sa, sb] = zone.id === 'haven' ? [tex.cobble(), tex.flag(), 0.27, 0.2] : zone.id === 'ashen' ? [tex.ash(), tex.dirt(), 0.17, 0.15] : [tex.crimson(), tex.crimson(), 0.12, 0.12];
  const { mask, extent } = groundMask(zone);
  const m = new THREE.MeshLambertMaterial({ map: a });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uB: { value: b }, uMask: { value: mask }, uS: { value: new THREE.Vector3(sa, sb, extent) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;\nuniform sampler2D uB, uMask;\nuniform vec3 uS;')
      .replace('#include <map_fragment>', `
        vec3 ga = texture2D(map, vW * uS.x).rgb, gb = texture2D(uB, vW * uS.y).rgb;
        vec4 gm = texture2D(uMask, vW / uS.z + 0.5);
        float gk = smoothstep(0.32, 0.62, gm.r + (dot(gb, vec3(0.33)) - 0.12) * 0.9);
        diffuseColor.rgb = mix(ga, gb, gk) * mix(0.55, 1.45, gm.g);`);
  };
  m.customProgramCacheKey = () => 'ground';
  const g = zone.shape === 'circle' ? new THREE.CircleGeometry(zone.half + 1, 64) : new THREE.PlaneGeometry(zone.half * 2 + 60, zone.half * 2 + 60);
  const mesh = new THREE.Mesh(g.rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- zones

export interface Fire { x: number; y: number; z: number; size: number; power: number }

export class Scenery {
  group = new THREE.Group();
  fires: Fire[] = [];
  private emberAt = 0;

  constructor(public zoneId: ZoneId, private low: boolean) {
    const zone = ZONES[zoneId];
    this.group.add(ground(zone));
    const kit = new Kit();
    for (const c of zone.circles) {
      const build = PROP_KIT[c.prop];
      if (build) kit.at({ x: c.x, z: c.z, ry: c.rot }, () => build(kit, c));
      if (c.prop === 'brazier') this.fires.push({ x: c.x, y: 1.5, z: c.z, size: 1, power: 1 });
    }
    if (zoneId === 'haven') this.town(kit, zone);
    else if (zoneId === 'ashen') this.plains(kit, zone);
    else this.arena(kit, zone);
    kit.build(this.group);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  private town(k: Kit, zone: Zone) {
    let seed = 3;
    for (const b of zone.boxes) {
      k.at({ x: b.x, z: b.z }, () => {
        if (b.prop === 'forge') forge(k);
        else if (b.prop === 'stall') stall(k);
        else if (b.prop === 'vault') vault(k);
        else house(k, b.hw * 2 - 0.6, b.hd * 2 - 0.6, b.h + 1.2, seed++);
      });
    }
    k.at({ x: -13, z: -12.6, ry: 0.5 }, () => anvil(k));
    this.fires.push({ x: -21.6, y: 1.2, z: -14.8, size: 0.6, power: 1.3 });
    // Lanterns at the stall and the vault door.
    for (const [x, y, z] of [[11.4, 2.3, -17.6], [16.6, 2.3, -17.6], [-16.2, 2.7, 8], [-16.2, 2.7, 16]]) {
      k.box('plain', '#4a474c', 0.34, 0.08, 0.34, { x, y: y + 0.42, z });
      k.box('plain', '#4a474c', 0.34, 0.08, 0.34, { x, y: y - 0.08, z });
      k.box('glow', '#ffb04a', 0.22, 0.42, 0.22, { x, y, z }, 0.9);
      this.fires.push({ x, y: y - 0.6, z, size: 0.22, power: 0.7 });
    }
    const w = zone.half + 1.2;
    // Tall walls behind, low parapets in front, so the camera always sees in.
    for (const [x, z, len, ry, h] of [[0, -w, w * 2, 0, 6.5], [-w, 0, w * 2, Math.PI / 2, 6.5], [0, w, w * 2, 0, 1.3], [w, 0, w * 2, Math.PI / 2, 1.3]] as const) {
      k.at({ x, z, ry }, () => {
        k.box('brick', '#9c9084', len, h, 1.6, {}, 0.55);
        k.box('brick', '#ab9f90', len, 0.35, 2, { y: h });
        for (let i = -len / 2 + 1; i < len / 2; i += 2.2) k.box('brick', '#a4988a', 1.2, h > 3 ? 1 : 0.45, 0.6, { x: i, y: h + 0.35, z: 0.6 }, 0.85);
      });
    }
    for (const [x, z, h] of [[-w, -w, 11], [w, -w, 9], [-w, w, 9], [w, w, 3]]) {
      k.at({ x, z }, () => {
        k.add('brick', scaleUv(new THREE.CylinderGeometry(2.8, 3.1, h, 16), 5, h * 0.32), '#a4988a', { y: h / 2 }, 0.55);
        k.add('brick', scaleUv(new THREE.CylinderGeometry(3.3, 3, 0.9, 16), 5, 0.4), '#b0a494', { y: h + 0.3 });
        if (h > 5) { k.add('roof', scaleUv(new THREE.ConeGeometry(3.7, 5, 16), 5, 2.4), '#b08a90', { y: h + 3.2 }); k.box('glow', '#ffb04a', 0.6, 1.1, 0.1, { y: h * 0.6, z: 3 }); }
      });
    }
    const flag = new THREE.MeshLambertMaterial({ map: tex.banner(), alphaTest: 0.5, side: THREE.DoubleSide });
    const spots: [number, number, number][] = [[-16, -w + 0.95, 0], [-4, -w + 0.95, 0], [8, -w + 0.95, 0], [18, -w + 0.95, 0], [-w + 0.95, -9, 1.57], [-w + 0.95, 17, 1.57], [-w + 0.95, 7, 1.57]];
    const banners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 3.6), flag, spots.length);
    spots.forEach(([x, z, ry], i) => banners.setMatrixAt(i, mat4({ x, y: 4, z, ry })));
    this.group.add(banners);
    gate(k, this.group, 2, -30.4, 0, PLAINS_GATE, '#b0a494', 'flag');
    gate(k, this.group, 30.4, 6, -Math.PI / 2, SPIRE_GATE, '#d0a8a0', 'crimson');
  }

  private plains(k: Kit, zone: Zone) {
    const of = (p: PropKind) => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const r = rng(5);
    const bark = setMaterial('bark').clone() as THREE.MeshLambertMaterial;
    bark.vertexColors = false;
    const stone = new THREE.MeshLambertMaterial({ map: tex.brick() }), plain = new THREE.MeshLambertMaterial({ map: tex.grime() });
    const trees = of('tree');
    for (let v = 0; v < 3; v++) instanced(this.group, branchy(200 + v * 7), bark, trees.filter((_, i) => i % 3 === v), '#a89a8c', v);
    // A dark tree line stands in for the world beyond the playable area.
    const rim: { x: number; z: number; rot: number; s: number }[] = [];
    for (let i = 0; i < (this.low ? 170 : 300); i++) {
      const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12;
      const [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side];
      if (Math.hypot(x - 69, z - 69) > 8) rim.push({ x, z, rot: r() * 6, s: 1 + r() * 0.9 });
    }
    const pineMat = new THREE.MeshLambertMaterial({ map: tex.grime(), vertexColors: true });
    instanced(this.group, pineGeometry(), pineMat, of('pine'), '#ffffff', 11);
    instanced(this.group, pineGeometry(), pineMat, rim, '#c8d0d0', 12, false);
    instanced(this.group, rockGeometry(3), plain, of('rock').map((c) => ({ ...c, y: 0.15 })), '#77736c', 13);
    instanced(this.group, columnGeometry(), stone, of('column').map((c, i) => ({ ...c, tilt: i % 3 === 0 ? 0.12 : 0 })), '#a49a8c', 14);
    instanced(this.group, graveGeometry(), plain, of('grave').map((c) => ({ ...c, tilt: (r() - 0.5) * 0.3 })), '#7d7a74', 15);
    const tufts: typeof rim = [];
    for (let i = 0; i < (this.low ? 700 : 2200); i++) tufts.push({ x: (r() * 2 - 1) * 74, z: (r() * 2 - 1) * 74, rot: r() * 6, s: 0.5 + r() * 0.7 });
    const blade = mergeGeometries([0, 1.05, 2.1].map((a) => new THREE.PlaneGeometry(1, 0.8).translate(0, 0.38, 0).rotateY(a)));
    const nn = blade.attributes.normal;
    for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0);
    const grass = new THREE.MeshLambertMaterial({ map: tex.grass(), alphaTest: 0.4, side: THREE.DoubleSide });
    // Both sides of a blade are lit from above. By default three flips the back side's normal, which turns it black.
    grass.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
    instanced(this.group, blade, grass, tufts, '#ffffff', 16, false);
    gate(k, this.group, 68.2, 68.2, -Math.PI * 0.75, PLAINS_GATE, '#b0a494', 'flag');
  }

  private arena(k: Kit, zone: Zone) {
    const R = zone.half + 1;
    k.add('crimson', scaleUv(new THREE.CylinderGeometry(R, R * 0.55, 16, 48, 1, true), 14, 3), '#8a6a64', { y: -8 });
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const back = Math.cos(a) + Math.sin(a) < 0.2;
      k.box('crimson', '#c0a09a', 2.2, back ? 1.5 : 0.5, 0.9, { x: Math.cos(a) * R, z: Math.sin(a) * R, ry: Math.PI / 2 - a }, 0.7);
      if (i % 5 === 0 && back) k.at({ x: Math.cos(a) * R, z: Math.sin(a) * R, ry: -a }, () => {
        k.add('crimson', new THREE.ConeGeometry(0.8, 7, 5), '#a08078', { y: 4 }); k.add('glow', P.gem, '#ff2f3a', { y: 7.8, sx: 0.5, sy: 1, sz: 0.5 });
      });
    }
    const r = rng(9);
    const rocks = Array.from({ length: 46 }, () => { const a = r() * 6.28, d = 34 + r() * 26; return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: -10 + r() * 8, rot: r() * 6, s: 1 + r() * 3.4 }; });
    instanced(this.group, rockGeometry(8), new THREE.MeshLambertMaterial({ map: tex.grime() }), rocks, '#6a3a38', 21, false);
    const sig = new THREE.Mesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.rune(), color: '#a01c24', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sig.position.y = 0.03;
    this.group.add(sig);
  }

  /** Feeds flames and drifting motes into the shared particle pool around the camera target. */
  update(dt: number, p: Particles, x: number, z: number, fire: THREE.Color) {
    this.emberAt += dt * (this.low ? 22 : 44);
    const near = this.fires.filter((f) => Math.abs(f.x - x) + Math.abs(f.z - z) < 34);
    while (this.emberAt > 1) {
      this.emberAt--;
      for (const f of near) {
        if (Math.random() < 0.55) p.emit({ x: f.x + (Math.random() - 0.5) * 0.45 * f.size, y: f.y, z: f.z + (Math.random() - 0.5) * 0.45 * f.size, vy: 1.3 + Math.random() * 1.1, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, life: 0.5 + Math.random() * 0.3, size: 0.62 * f.size, color: fire });
        if (Math.random() < 0.05) p.emit({ x: f.x, y: f.y + 0.4, z: f.z, vy: 2 + Math.random() * 1.5, vx: (Math.random() - 0.5) * 1.4, vz: (Math.random() - 0.5) * 1.4, life: 1.5, size: 0.07, color: fire });
      }
      if (Math.random() < 0.3) p.emit({ x: x + (Math.random() - 0.5) * 34, y: 0.3 + Math.random() * 5, z: z + (Math.random() - 0.5) * 34, vx: 0.5, vy: this.zoneId === 'spire' ? 0.8 : -0.12, vz: 0.25, life: 4, size: 0.06, color: this.zoneId === 'spire' ? fire : MOTE });
    }
  }
  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
  }
}
const MOTE = new THREE.Color('#5a5548');

function scaleUv(g: THREE.BufferGeometry, u: number, v: number) {
  const a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v);
  return g;
}
