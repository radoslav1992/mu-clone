import * as THREE from 'three';
import { lit, world } from './shading';
import { detail } from './sculpt';

interface WingStyle { root: string; mid: string; tip: string; span: number; energy: boolean; ragged: number; sheen: number }

export const WING_STYLES: Record<string, WingStyle> = {
  wings_dusk: { root: '#17121f', mid: '#3a2d52', tip: '#8a74b4', span: 1.35, energy: false, ragged: 0.12, sheen: 0.5 },
  wings_seraph: { root: '#8f7c56', mid: '#e6dcc0', tip: '#fffaf0', span: 1.6, energy: false, ragged: 0.04, sheen: 0.25 },
  skin_wings_cinder: { root: '#ff2a06', mid: '#ff7a16', tip: '#ffd070', span: 1.65, energy: true, ragged: 0.35, sheen: 0 },
  skin_wings_frost: { root: '#1c56b8', mid: '#4ab4ff', tip: '#d8f6ff', span: 1.62, energy: true, ragged: 0.08, sheen: 0 },
  skin_wings_void: { root: '#3a10a0', mid: '#7a2aff', tip: '#e090ff', span: 1.75, energy: true, ragged: 0.45, sheen: 0 },
};

const geoCache = new Map<string, THREE.BufferGeometry>();

/**
 * One wing, x pointing away from the spine. Flight feathers fan from the wrist, secondaries hang
 * along the forearm, and two rows of coverts lie over their roots like slates on a roof.
 */
function wingGeometry(id: string, s: WingStyle) {
  const hit = geoCache.get(id);
  if (hit) return hit;
  const pos: number[] = [], col: number[] = [], uv: number[] = [], at: number[] = [], idx: number[] = [];
  const c0 = new THREE.Color(s.root), c1 = new THREE.Color(s.mid), c2 = new THREE.Color(s.tip), c = new THREE.Color();
  const seg = detail.low ? 4 : 7, S = s.span;
  const arm = new THREE.CatmullRomCurve3([[0, 0], [0.2, 0.24], [0.46, 0.44], [0.72, 0.42], [0.92, 0.3]].map(([x, y]) => new THREE.Vector3(x * S, y * S, 0)));
  const rows = [
    { n: 23, len: 1, z: 0, w: 1, over: 0 }, { n: 20, len: 0.5, z: 0.03, w: 1.15, over: 0.15 }, { n: 17, len: 0.27, z: 0.055, w: 1.2, over: 0.3 }, { n: 14, len: 0.14, z: 0.072, w: 1.25, over: 0.4 },
  ];
  for (const R of rows) for (let i = 0; i < R.n; i++) {
    const t = i / (R.n - 1), p = arm.getPoint(t), out = THREE.MathUtils.smoothstep(t, 0.35, 1);
    const ang = -1.72 + t * 0.35 + out * 1.62, wob = 1 - s.ragged * Math.abs(Math.sin(i * 7.3 + R.len * 5));
    const len = R.len * S * (0.44 + 0.62 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.78)) - 0.16 * out) * wob, w = 0.052 * S * R.w * (0.75 + 0.45 * Math.sqrt(R.len));
    const dx = Math.cos(ang), dy = Math.sin(ang), base = pos.length / 3, curve = 0.13 + 0.1 * out;
    for (let k = 0; k <= seg; k++) {
      const u = k / seg, half = w * Math.min(1, 0.45 + u * 2.4) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.62) / 0.38) ** 2.2)) + 0.001;
      const px = p.x + dx * len * u - dy * -curve * len * u * u, py = p.y + dy * len * u + dx * -curve * len * u * u, pz = R.z - u * u * 0.16 * (0.5 + out) - i * 0.0035;
      if (u < 0.45) c.lerpColors(c0, c1, u / 0.45); else c.lerpColors(c1, c2, ((u - 0.45) / 0.55) ** 1.5);
      const tone = 0.86 + 0.28 * Math.abs(Math.sin(i * 12.9 + R.n));
      for (const v of [-1, 0, 1]) {
        // The leading vane is narrower, and the shaft stands proud of both.
        const h = half * (v > 0 ? 0.62 : 1) * v;
        pos.push(px - dy * h, py + dx * h, pz + (v ? 0 : 0.011 * R.w) - (v < 0 ? 0.012 : 0));
        col.push(c.r * tone, c.g * tone, c.b * tone); uv.push(u, v); at.push(t, R.over, i * 0.37 + R.n);
      }
      if (k < seg) { const a = base + k * 3; for (const o of [0, 1]) idx.push(a + o, a + o + 1, a + o + 3, a + o + 1, a + o + 4, a + o + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  geoCache.set(id, g);
  return g;
}

// Feathers lag behind the flap, so the wing bends instead of hinging.
const BEND = 'float far = clamp(position.x * 0.42, 0.0, 1.0); PV.z += sin(uTime * 3.2 - far * 2.4) * far * far * 0.24; PV.y += sin(uTime * 3.2 - far * 2.0 - 1.2) * far * 0.05;';

const matCache = new Map<string, THREE.Material>();
function wingMaterial(id: string, s: WingStyle) {
  let m = matCache.get(id);
  if (m) return m;
  if (s.energy) {
    m = new THREE.ShaderMaterial({
      uniforms: { ...world, ice: { value: id.includes('frost') ? 1 : 0 } },
      vertexShader: `attribute vec3 aAt; varying vec3 vCol; varying vec2 vF; varying vec3 vAt; varying vec2 vP; uniform float uTime;
        void main() { vCol = color; vF = uv; vAt = aAt; vP = position.xy; vec3 PV = position; ${BEND} gl_Position = projectionMatrix * modelViewMatrix * vec4(PV, 1.0); }`,
      fragmentShader: `varying vec3 vCol; varying vec2 vF; varying vec3 vAt; varying vec2 vP; uniform sampler2D uNoise; uniform float uTime, ice;
        void main() {
          float u = vF.x, v = abs(vF.y);
          float n = texture2D(uNoise, vec2(vF.y * 0.10 + vAt.z * 0.17, u * 0.42 - uTime * mix(0.26, 0.05, ice))).r;
          float vane = smoothstep(1.0, mix(0.15, 0.75, ice), v + (n - 0.5) * mix(1.1, 0.25, ice));
          float shaft = exp(-v * v * 60.0) * (1.0 - u * 0.6), edge = smoothstep(0.72, 0.95, v) * ice;
          float flow = 0.5 + smoothstep(0.35, 0.8, n) * 1.0;
          float tip = 1.0 - smoothstep(0.55, 1.0, u + (n - 0.5) * 0.7) * mix(1.0, 0.35, ice);
          vec3 c = vCol * vCol * (vane * flow * 0.34 + edge * 0.55) + mix(vCol, vec3(1.0), 0.3) * shaft * 0.75;
          c *= tip * (1.0 - vAt.y * 0.8) * (0.85 + 0.15 * sin(uTime * 2.4 - vAt.x * 7.0));
          gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
        }`,
      vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  } else {
    m = lit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 }), `wing${s.sheen}`, {
      vPars: 'attribute vec3 aAt; varying vec2 vF; varying vec3 vAt; uniform float uTime;',
      vBegin: `vF = uv; vAt = aAt; { vec3 PV = transformed; ${BEND} transformed = PV; }`,
      fPars: 'varying vec2 vF; varying vec3 vAt;',
      // Barbs run back from the shaft at an angle and split near the tip.
      map: `float bv = abs(vF.y), barb = vF.x * 5.0 - bv * 1.1, bw = sin(barb * 38.0 + vAt.z * 3.0);
        float split = texture2D(uNoise, vec2(floor(barb * 6.0) * 0.137 + vAt.z * 0.31, 0.37)).r;
        if (bv > 1.0 - smoothstep(0.60, 0.72, split) * 0.55 * smoothstep(0.25, 0.9, vF.x)) discard;
        float shaftK = smoothstep(0.11, 0.03, bv);
        diffuseColor.rgb *= (0.80 + 0.20 * bw) * mix(1.0, 0.52, smoothstep(0.25, 1.0, bv)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.8 + 0.03, shaftK);`,
      rough: `float roughnessFactor = ${(0.72 - s.sheen * 0.45).toFixed(2)} + bv * 0.12;`, metal: `float metalnessFactor = ${(s.sheen * 0.25).toFixed(2)};`,
      normal: 'normal = normalize(normal + (vec4(0.0, bw * 0.16, 0.0, 0.0) * viewMatrix).xyz);',
      // Feather roots sit in shade under the row above.
      ao: 'float root = mix(0.4, 1.0, smoothstep(0.0, 0.42, vF.x + vAt.y)); reflectedLight.indirectDiffuse *= root; reflectedLight.directDiffuse *= mix(0.65, 1.0, root); reflectedLight.directDiffuse += diffuseColor.rgb * 0.05;',
    });
  }
  matCache.set(id, m);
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
    this.left.position.set(0.07, 0.34, -0.2);
    this.right.position.set(-0.07, 0.34, -0.2);
    this.right.scale.x = -1;
    for (const w of [this.left, this.right]) w.castShadow = w.receiveShadow = !s.energy;
    this.group.add(this.left, this.right);
  }
  update(dt: number, moving: boolean) {
    this.phase += dt * (moving ? 5.2 : 2.4);
    const flap = 0.46 + Math.sin(this.phase) * (moving ? 0.34 : 0.17), lift = Math.sin(this.phase + 0.6) * (moving ? 0.1 : 0.05);
    this.left.rotation.set(0.06, flap, 0.05 + lift);
    this.right.rotation.set(0.06, -flap, -0.05 - lift);
  }
}
