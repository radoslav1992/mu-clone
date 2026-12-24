import * as THREE from 'three';
import { sharedTime } from './rig';

interface WingStyle { root: string; mid: string; tip: string; count: number; span: number; energy: boolean; ragged: number; glow: number }

export const WING_STYLES: Record<string, WingStyle> = {
  wings_dusk: { root: '#2c2438', mid: '#5d4a78', tip: '#a58cc8', count: 11, span: 1.35, energy: false, ragged: 0.15, glow: 0.25 },
  wings_seraph: { root: '#8a7a58', mid: '#e8dcb8', tip: '#fff6d8', count: 14, span: 1.65, energy: false, ragged: 0.05, glow: 0.5 },
  skin_wings_cinder: { root: '#ff3a0a', mid: '#ff8a1e', tip: '#ffe08a', count: 13, span: 1.7, energy: true, ragged: 0.35, glow: 1 },
  skin_wings_frost: { root: '#1e5aa8', mid: '#5ac0ff', tip: '#e8fbff', count: 12, span: 1.65, energy: true, ragged: 0.08, glow: 1 },
  skin_wings_void: { root: '#1a0638', mid: '#6a1ed8', tip: '#e08aff', count: 12, span: 1.8, energy: true, ragged: 0.5, glow: 1 },
};

const geoCache = new Map<string, THREE.BufferGeometry>();

/** One wing as a fan of overlapping feathers along a raised arm. x points away from the spine. */
function wingGeometry(id: string, s: WingStyle) {
  const hit = geoCache.get(id);
  if (hit) return hit;
  const pos: number[] = [], col: number[] = [], along: number[] = [], idx: number[] = [];
  const c0 = new THREE.Color(s.root), c1 = new THREE.Color(s.mid), c2 = new THREE.Color(s.tip), c = new THREE.Color();
  const SEG = 5;
  const layers = [{ n: s.count, len: 1, z: 0, w: 1 }, { n: Math.round(s.count * 0.8), len: 0.58, z: 0.035, w: 1.15 }, { n: Math.round(s.count * 0.6), len: 0.3, z: 0.06, w: 1.2 }];
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const t = i / (L.n - 1);
      // The arm rises from the shoulder blade, peaks, then sweeps out.
      const ax = t * s.span * 0.62, ay = Math.sin(t * 2.1) * 0.52 * s.span * 0.6;
      const ang = -1.75 + t * 1.55;
      const wob = 1 - s.ragged * Math.abs(Math.sin(i * 7.3));
      const len = L.len * s.span * (0.55 + Math.sin(t * 2.4 + 0.35) * 0.45) * wob;
      const w = 0.105 * L.w * s.span * 0.75;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const base = pos.length / 3;
      for (let k = 0; k <= SEG; k++) {
        const u = k / SEG;
        const half = w * Math.sin(Math.min(1, u * 1.35 + 0.22) * Math.PI * 0.5) * (u > 0.72 ? 1 - ((u - 0.72) / 0.28) ** 1.6 : 1);
        const curl = u * u * 0.16;
        const px = ax + dx * len * u + dy * curl * len, py = ay + dy * len * u - dx * curl * len;
        const pz = L.z - u * u * 0.12 - i * 0.004;
        for (const side of [-1, 1]) {
          pos.push(px - dy * half * side, py + dx * half * side, pz + side * 0.008);
          if (u < 0.5) c.lerpColors(c0, c1, u * 2); else c.lerpColors(c1, c2, u * 2 - 1);
          const k2 = side > 0 ? 1.12 : 0.78;
          col.push(c.r * k2, c.g * k2, c.b * k2);
          along.push(t * 0.6 + u * 0.4);
        }
        if (k < SEG) {
          const a = base + k * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  geoCache.set(id, g);
  return g;
}

const matCache = new Map<string, THREE.ShaderMaterial>();
function wingMaterial(id: string, s: WingStyle) {
  let m = matCache.get(id);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { uTime: sharedTime, uGlow: { value: s.glow }, uEnergy: { value: s.energy ? 1 : 0 } },
      vertexShader: `
        attribute float aAlong; varying vec3 vCol; varying float vAlong; uniform float uTime;
        void main() {
          vCol = color; vAlong = aAlong;
          vec3 p = position;
          // Feathers lag behind the flap, so the wing bends instead of hinging.
          p.z += sin(uTime * 3.2 - aAlong * 2.2) * aAlong * aAlong * 0.22;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vAlong; uniform float uTime, uGlow, uEnergy;
        void main() {
          float shimmer = 0.8 + 0.2 * sin(uTime * 5.0 - vAlong * 14.0);
          vec3 c = vCol * mix(0.62 + uGlow * 0.3, 1.0, uEnergy) * mix(1.0, shimmer * 1.15, uEnergy);
          float a = mix(0.93, 0.62 * (1.0 - vAlong * 0.35), uEnergy);
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
      vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: !s.energy,
      blending: s.energy ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    matCache.set(id, m);
  }
  return m;
}

export class Wings {
  group = new THREE.Group();
  private left: THREE.Mesh;
  private right: THREE.Mesh;
  private phase = Math.random() * 6;
  constructor(public id: string) {
    const s = WING_STYLES[id] ?? WING_STYLES.wings_dusk;
    const g = wingGeometry(id, s), m = wingMaterial(id, s);
    this.left = new THREE.Mesh(g, m);
    this.right = new THREE.Mesh(g, m);
    this.left.position.set(0.06, 0.36, -0.2);
    this.right.position.set(-0.06, 0.36, -0.2);
    this.right.scale.x = -1;
    this.group.add(this.left, this.right);
  }
  update(dt: number, moving: boolean) {
    this.phase += dt * (moving ? 5.2 : 2.4);
    const flap = 0.42 + Math.sin(this.phase) * (moving ? 0.34 : 0.2);
    this.left.rotation.set(0.06, flap, 0.05);
    this.right.rotation.set(0.06, -flap, -0.05);
  }
}
