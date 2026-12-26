import * as THREE from 'three';
import { lit, world } from './shading';
import { detail, tube, type V3 } from './sculpt';

/** Feathers, or one of the four shapes that only the crucible makes: a wyrm's hide, hovering glass, a moth's veil and the black blades of an eclipse. */
type Form = 'hide' | 'glass' | 'veil' | 'blade';
interface WingStyle { root: string; mid: string; tip: string; span: number; energy: boolean; ragged: number; sheen: number; form?: Form; /** Light that gathers in it. */ glow?: string }

export const WING_STYLES: Record<string, WingStyle> = {
  wings_dusk: { root: '#17121f', mid: '#3a2d52', tip: '#8a74b4', span: 1.35, energy: false, ragged: 0.12, sheen: 0.5 },
  wings_seraph: { root: '#8f7c56', mid: '#e6dcc0', tip: '#fffaf0', span: 1.6, energy: false, ragged: 0.04, sheen: 0.25 },
  wings_wyrm: { root: '#2c0c0c', mid: '#8a2318', tip: '#e07038', span: 1.7, energy: false, ragged: 0, sheen: 0, form: 'hide', glow: '#ff7a30' },
  wings_soul: { root: '#2a48c8', mid: '#5aa8ff', tip: '#e4f6ff', span: 1.72, energy: false, ragged: 0, sheen: 0, form: 'glass', glow: '#7fc8ff' },
  wings_moon: { root: '#0f4a4a', mid: '#3fae92', tip: '#e6ffdc', span: 1.6, energy: false, ragged: 0, sheen: 0, form: 'veil', glow: '#a8ffd8' },
  wings_eclipse: { root: '#15121a', mid: '#26222e', tip: '#3a3440', span: 1.66, energy: false, ragged: 0, sheen: 0, form: 'blade', glow: '#ff7a2a' },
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
  if (s.form) { const g = FORMS[s.form](s); geoCache.set(id, g); return g; }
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

/** Collects the parts of one wing. `at` is where along the span a vertex lies, what it is made of, and a seed. */
class Sheet {
  pos: number[] = []; col: number[] = []; uv: number[] = []; at: number[] = []; idx: number[] = [];
  private c = new THREE.Color();
  add(p: THREE.Vector3, c: THREE.Color, tone: number, u: number, v: number, t: number, kind: number, seed: number) {
    this.pos.push(p.x, p.y, p.z); this.col.push(c.r * tone, c.g * tone, c.b * tone); this.uv.push(u, v); this.at.push(t, kind, seed);
    return this.pos.length / 3 - 1;
  }
  /** A sheet of rows by columns, with a colour that runs from root to tip. */
  grid(rows: number, cols: number, at: (u: number, v: number) => THREE.Vector3, tint: (u: number, v: number) => THREE.Color, kind: number, seed: number, S: number) {
    const b = this.pos.length / 3;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const u = i / rows, v = j / cols, p = at(u, v);
      this.add(p, tint(u, v), 1, u, v * 2 - 1, p.x / S, kind, seed);
      if (i && j) { const q = b + i * (cols + 1) + j; this.idx.push(q, q - cols - 2, q - 1, q, q - cols - 1, q - cols - 2); }
    }
  }
  /** A solid made elsewhere, in one colour. */
  solid(g: THREE.BufferGeometry, color: string, kind: number, seed: number, S: number) {
    const b = this.pos.length / 3, p = g.attributes.position, v = new THREE.Vector3();
    this.c.set(color);
    for (let i = 0; i < p.count; i++) this.add(v.fromBufferAttribute(p, i), this.c, 1, 0, 0, v.x / S, kind, seed);
    for (let i = 0; i < g.index!.count; i++) this.idx.push(b + g.index!.getX(i));
  }
  build(flat = false) {
    let g: THREE.BufferGeometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(this.at, 3));
    g.setIndex(this.idx);
    if (flat) g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }
}
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const bent = (pts: THREE.Vector3[]) => new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);

/** Four long fingers from the wrist and skin between them, as on the thing it was cut from. */
function hide(s: WingStyle) {
  const g = new Sheet(), S = s.span / 1.7, low = detail.low, W = V(0.6 * S, 0.7 * S, -0.02), E = V(0.36 * S, 0.34 * S, -0.06), O = V(0, 0.02, 0);
  const c0 = new THREE.Color(s.root), c1 = new THREE.Color(s.mid), c2 = new THREE.Color(s.tip);
  // Each finger: where it starts, a point it bows through, and its tip.
  const F = [[W, V(1.12, 1.12, -0.03), V(1.68, 0.72, -0.16)], [W, V(1.2, 0.72, -0.05), V(1.52, -0.04, -0.2)], [W, V(1.0, 0.34, -0.06), V(1.12, -0.62, -0.22)], [W, V(0.72, 0.1, -0.06), V(0.66, -0.9, -0.2)], [E, V(0.3, -0.02, -0.06), V(0.2, -0.78, -0.12)], [O, V(0.02, -0.2, -0.02), V(0.0, -0.52, -0.03)]]
    .map((f, i) => bent(f.map((p, k) => (k ? p.clone().multiply(V(S, S, 1)) : p))));
  for (let i = 0; i < F.length - 1; i++) g.grid(low ? 7 : 12, low ? 5 : 8, (u, v) => {
    const k = 1 - Math.sin(v * Math.PI) * (0.13 + 0.05 * (i % 2)) * u, q = u * k, a = F[i].getPoint(q), b = F[i + 1].getPoint(q), p = a.lerp(b, v);
    p.z -= Math.sin(v * Math.PI) * u * 0.13;
    return p;
  }, (u, v) => new THREE.Color().lerpColors(c0, c1, Math.min(1, u * 1.7)).lerp(c2, Math.max(0, u - 0.55) * 1.6 * (0.45 + 0.55 * Math.sin(v * Math.PI))), 0, i * 3.1, s.span);
  const bone = '#3a2622', claw = '#d8c096', tb = (p: THREE.Vector3[], r: number[], c: string, kind = 1) => g.solid(tube(p.map((q) => q.toArray() as V3), r, { seg: 7, steps: low ? 6 : 12 }), c, kind, 0, s.span);
  tb([O, V(0.2 * S, 0.14 * S, -0.03), E, V(0.5 * S, 0.56 * S, -0.03), W], [0.075, 0.062, 0.058, 0.05, 0.056], bone);
  F.slice(0, 5).forEach((f, i) => {
    tb([0, 0.25, 0.5, 0.75, 1].map((t) => f.getPoint(t)), [i < 4 ? 0.042 : 0.034, 0.03, 0.022, 0.014, 0.007], bone);
    const t = f.getPoint(1), d = f.getTangent(1).multiplyScalar(0.13);
    if (i < 4) tb([t, t.clone().add(d.clone().multiplyScalar(0.5)), t.clone().add(d).add(V(-0.03, -0.01, 0.02))], [0.017, 0.012, 0.002], claw, 2);
  });
  // The thumb, hooked over the top.
  tb([W, W.clone().add(V(-0.03, 0.13, 0.03)), W.clone().add(V(0.05, 0.25, 0.07)), W.clone().add(V(0.14, 0.24, 0.1))], [0.04, 0.034, 0.018, 0.002], claw, 2);
  for (let i = 0; i < 5; i++) { const p = V(0.12 + i * 0.1, 0.12 + i * 0.13, 0.0).multiplyScalar(S); tb([p, p.clone().add(V(-0.05, 0.07, 0.03)), p.clone().add(V(-0.05, 0.14, 0.02))], [0.022, 0.014, 0.002], claw, 2); }
  return g.build();
}

/** Blades of glass that hang in the air where feathers would be, each in its own time. */
function glass(s: WingStyle) {
  const g = new Sheet(), S = s.span, c = [s.root, s.mid, s.tip, '#9a7aff'].map((x) => new THREE.Color(x)), low = detail.low;
  const arm = new THREE.QuadraticBezierCurve3(V(0.1, 0.02), V(0.22 * S, 0.44 * S), V(0.56 * S, 0.4 * S));
  const shard = (root: THREE.Vector3, ang: number, len: number, w: number, seed: number, hue: THREE.Color, t: number) => {
    const d = V(Math.cos(ang), Math.sin(ang)), n = V(-d.y, d.x), at = (l: number, x: number, z: number) => root.clone().addScaledVector(d, l * len).addScaledVector(n, x * w).add(V(0, 0, z * w * 0.62 - l * l * 0.13));
    const ring = [at(0.3, 1, 0), at(0.34, 0.25, 1), at(0.42, -0.85, 0), at(0.34, 0.25, -1)], a = at(0, 0.1, 0), b = at(1, -0.35, 0), T = (p: THREE.Vector3, q: number) => g.add(p, hue, q, q, 0, t, 0, seed);
    for (let i = 0; i < 4; i++) { const p = ring[i], q = ring[(i + 1) % 4]; g.idx.push(T(a, 0.4), T(q, 0.8), T(p, 0.8), T(b, 1.7), T(p, 0.8), T(q, 0.8)); }
  };
  const rows: [n: number, len: number, w: number, gap: number, z: number][] = [[low ? 9 : 12, 0.92, 0.062, 0.1, 0], [low ? 7 : 10, 0.52, 0.05, 0.05, 0.07], [low ? 6 : 8, 0.27, 0.04, 0.02, 0.12]];
  rows.forEach(([n, len, w, gap, z], r) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), ang = -1.75 + 2.35 * t ** 1.25, p = arm.getPoint(0.1 + t * 0.9), L = len * S * (0.42 + 0.72 * Math.sin(Math.PI * (0.18 + t * 0.66))) * (i % 2 ? 0.82 : 1);
      p.add(V(Math.cos(ang) * gap * S, Math.sin(ang) * gap * S, z - i * 0.004));
      shard(p, ang, L, w * S * (0.8 + 0.3 * Math.sin(i * 2.3)), i * 1.7 + r * 5.1, i % 4 === 2 ? c[3] : new THREE.Color().lerpColors(c[r === 2 ? 2 : 0], c[r === 0 ? 1 : 2], 0.35 + 0.4 * t), t);
    }
  });
  return g.build(true);
}

/** Three lobes of a moon moth, thin enough to see the light through. */
function veil(s: WingStyle) {
  const g = new Sheet(), S = s.span / 1.6, c0 = new THREE.Color(s.root), c1 = new THREE.Color(s.mid), c2 = new THREE.Color(s.tip), low = detail.low;
  const lobe = (root: THREE.Vector3, bend: THREE.Vector3, tip: THREE.Vector3, wide: number, peak: number, z: number, seed: number) => {
    const line = new THREE.QuadraticBezierCurve3(root.multiplyScalar(S), bend.multiplyScalar(S), tip.multiplyScalar(S));
    g.grid(low ? 12 : 22, low ? 8 : 12, (u, v) => {
      const p = line.getPoint(u), d = line.getTangent(u), x = v * 2 - 1, k = Math.sin(Math.PI * u ** peak) ** 0.72 + 0.012, frill = 1 + Math.sin(u * 34 + seed) * 0.022 * Math.abs(x) ** 3;
      return p.add(V(-d.y, d.x).multiplyScalar(x * wide * S * k * frill * (x > 0 ? 1 : 0.86))).add(V(0, 0, z - x * x * 0.09 - u * u * 0.12));
    }, (u, v) => new THREE.Color().lerpColors(c0, c1, Math.min(1, u * 1.5)).lerp(c2, Math.max(0, u - 0.45) * 0.8 + Math.abs(v * 2 - 1) ** 3 * 0.25), 0, seed, s.span);
  };
  lobe(V(0.02, 0.0), V(0.05, 0.42), V(0.34, -1.24), 0.15, 0.55, -0.09, 7.7);
  lobe(V(0.02, 0.02), V(0.62, 0.0), V(1.04, -0.72), 0.36, 0.8, -0.05, 3.3);
  lobe(V(0.02, 0.08), V(0.56, 0.9), V(1.52, 0.86), 0.46, 1.25, 0, 1.1);
  // Two feelers of light along the leading edge.
  for (const [a, b, c, r] of [[V(0.02, 0.1), V(0.4, 0.94), V(1.3, 1.24), 0.016], [V(0.02, 0.06), V(0.62, 0.5), V(1.44, 0.84), 0.009]] as const) g.solid(tube([a, b, c].map((p) => p.multiplyScalar(S).toArray() as V3), [r * 1.5, r, 0.002], { seg: 5, steps: low ? 10 : 20 }), '#eafff0', 1, 0, s.span);
  return g.build();
}

/** Black blades set in the rim of a dead sun. Each wing carries half of the ring. */
function eclipse(s: WingStyle) {
  const g = new Sheet(), S = s.span / 1.66, dark = new THREE.Color(s.mid), pale = new THREE.Color(s.tip), low = detail.low, R = 0.46 * S, hub = V(-0.07, 0.02);
  const rim = (q: number, w: number, z: number) => g.solid(tube(Array.from({ length: 15 }, (_, i): V3 => { const a = -1.36 + (i / 14) * 2.72; return [hub.x + Math.cos(a) * q, hub.y + Math.sin(a) * q, z]; }), [0.004, w, w * 1.25, w, 0.004], { seg: 7, steps: low ? 18 : 34 }), s.root, 1, 0, s.span);
  rim(R, 0.05, 0); rim(R * 0.84, 0.014, 0.02);
  const sword = (ang: number, from: number, len: number, w: number, z: number, seed: number) => {
    const d = V(Math.cos(ang), Math.sin(ang)), n = V(-d.y, d.x), at = (l: number, x: number, h: number) => hub.clone().addScaledVector(d, from + l * len).addScaledVector(n, x * w - l * l * 0.09 * S).add(V(0, 0, z + h * w * 0.3 - l * l * 0.16));
    const cut: [number, number][] = [[0, 0.5], [0.1, 1], [0.2, 0.62], [0.52, 0.86], [0.66, 0.78], [0.72, 1.12], [1, 0.02]];
    for (const h of [1, -1]) for (let i = 0; i + 1 < cut.length; i++) for (const e of [1, -1]) {
      const [l0, w0] = cut[i], [l1, w1] = cut[i + 1], t = (l: number) => (from + l * len) / s.span;
      // The ridge is dark and the edge is where the light gets out.
      const a = g.add(at(l0, 0, h), dark, 1, l0, 0, t(l0), 0, seed), b = g.add(at(l1, 0, h), dark, 1, l1, 0, t(l1), 0, seed), c = g.add(at(l0, w0 * e, 0), pale, 1, l0, 1, t(l0), 0, seed), q = g.add(at(l1, w1 * e, 0), pale, 1, l1, 1, t(l1), 0, seed);
      if (h * e > 0) g.idx.push(a, b, c, b, q, c); else g.idx.push(a, c, b, b, c, q);
    }
  };
  const n = low ? 7 : 9;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), ang = 1.12 - 2.3 * t; sword(ang, R * 0.98, S * (0.6 + 0.62 * Math.sin(Math.PI * (0.12 + t * 0.6))) * (i % 2 ? 0.74 : 1), 0.082 * S, i % 2 ? 0.035 : 0, i * 1.9); }
  for (let i = 0; i < 6; i++) sword(1.0 - i * 0.4, R * 0.66, 0.16 * S, 0.03 * S, 0.03, i * 3.3 + 1);
  return g.build(true);
}
const FORMS: Record<Form, (s: WingStyle) => THREE.BufferGeometry> = { hide, glass, veil, blade: eclipse };

// Feathers lag behind the flap, so the wing bends instead of hinging.
const BEND = 'float far = clamp(position.x * 0.42, 0.0, 1.0); PV.z += sin(uTime * 3.2 - far * 2.4) * far * far * 0.24; PV.y += sin(uTime * 3.2 - far * 2.0 - 1.2) * far * 0.05;';

/** From +7 light runs through a pair, stronger at +9 and +11. */
export const wingStep = (up: number) => (up >= 11 ? 3 : up >= 9 ? 2 : up >= 7 ? 1 : 0);
const RUN = 'float run = texture2D(uNoise, vec2(vAt.x * 0.55 - uTime * 0.09, vF.y * 0.12 + vAt.z * 0.05)).r; vec3 lift = uGlow * uUp * (pow(smoothstep(0.42, 0.86, run), 2.0) * 1.1 + 0.05);';
const SOLID = 'attribute vec3 aAt; varying vec2 vF; varying vec3 vAt; uniform float uTime;', FSOLID = 'varying vec2 vF; varying vec3 vAt; uniform vec3 uGlow; uniform float uUp;';

/** The four great pairs. All of them are lit like the rest of the hero, and each adds a light of its own. */
function greatMaterial(s: WingStyle, step: number) {
  const o = { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1 }, uniforms = { uGlow: { value: new THREE.Color(s.glow) }, uUp: { value: step / 3 } };
  const bend = `vF = uv; vAt = aAt; { vec3 PV = transformed; ${BEND} transformed = PV; }`, view = 'vec3 look = normalize(vViewPosition); float rim = pow(1.0 - abs(dot(normal, look)), 2.5);';
  if (s.form === 'hide') return lit(new THREE.MeshStandardMaterial(o), 'wing-hide', {
    uniforms, vPars: SOLID, vBegin: bend, fPars: FSOLID,
    // Veins branch away from the fingers, and the hem has been through some fights.
    map: `float skin = step(vAt.y, 0.5), across = abs(vF.y);
      float n1 = texture2D(uNoise, vec2(vF.x * 0.34 + across * 0.16 + vAt.z, vF.y * 0.21 + vAt.z * 0.7)).r, n2 = texture2D(uNoise, vec2(vF.x * 1.1 + vAt.z, vF.y * 0.7)).b;
      if (skin > 0.5 && vF.x > 0.9 + 0.35 * smoothstep(0.52, 0.30, n2)) discard;
      float vein = skin * (1.0 - smoothstep(0.0, 0.035, abs(n1 - 0.5))) * smoothstep(1.0, 0.3, vF.x);
      diffuseColor.rgb *= mix(1.0, 0.74 + 0.5 * n2, skin) * (1.0 - vein * 0.55) * mix(1.0, 0.62 + 0.38 * smoothstep(1.0, 0.55, across), skin);`,
    rough: 'float roughnessFactor = mix(mix(0.62, 0.34, step(1.5, vAt.y)), 0.5 + 0.25 * n2, skin);', metal: 'float metalnessFactor = 0.0;',
    normal: 'normal = normalize(normal + skin * vec3(dFdx(n1), dFdy(n1), 0.0) * 2.2);',
    // The sun shines through skin and not through bone.
    ao: `${RUN} reflectedLight.directDiffuse += diffuseColor.rgb * skin * (0.20 + 0.16 * n1) + lift * mix(0.3, 1.0, skin) + uGlow * vein * (0.05 + 0.5 * uUp);`,
  });
  if (s.form === 'glass') return lit(new THREE.MeshStandardMaterial({ ...o, envMapIntensity: 2.6 }), 'wing-glass', {
    uniforms, vPars: SOLID, fPars: FSOLID,
    vBegin: `vF = uv; vAt = aAt; { vec3 PV = transformed; float w = sin(uTime * 1.7 + aAt.z); PV.xy += normalize(position.xy + 0.001) * (0.018 + 0.022 * w); PV.z += 0.03 * cos(uTime * 1.3 + aAt.z * 1.7); ${BEND} transformed = PV; }`,
    map: 'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.35)) * 0.62;', rough: 'float roughnessFactor = 0.06;', metal: 'float metalnessFactor = 0.35;', normal: '',
    ao: `${view} ${RUN} float wink = pow(0.5 + 0.5 * sin(uTime * 1.1 + vAt.z * 2.3), 14.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * (0.10 + 0.42 * vF.x * vF.x) + mix(diffuseColor.rgb, vec3(1.0), 0.3) * (rim * 0.7 + wink * 0.55) + lift;`,
  });
  if (s.form === 'veil') return lit(new THREE.MeshStandardMaterial({ ...o, transparent: true, depthWrite: false }), 'wing-veil', {
    uniforms, vPars: SOLID, vBegin: bend, fPars: FSOLID,
    map: `float x = abs(vF.y), u = vF.x, solid = step(0.5, vAt.y);
      float ribs = abs(fract((u - x * 0.30) * 9.0 + vAt.z) - 0.5) * 2.0, vein = max(smoothstep(0.86, 0.99, ribs) * smoothstep(0.03, 0.2, x), smoothstep(0.05, 0.0, x)) * smoothstep(1.0, 0.7, u);
      float hem = max(smoothstep(0.76, 0.90, x), smoothstep(0.88, 0.97, u)), dust = texture2D(uNoise, vec2(u * 1.7 + vAt.z, vF.y * 0.9)).r;
      vec2 dq = vec2(fract(u * 13.0) - 0.5, (x - 0.90) * 7.0); float dots = smoothstep(0.30, 0.16, length(dq)) * step(0.12, u);
      vec2 eq = vec2((u - 0.66) * 3.2, vF.y * 1.05); float er = length(eq), eye = step(vAt.z, 1.5) * smoothstep(0.34, 0.30, er);
      diffuseColor.rgb *= 0.72 + 0.5 * dust; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015, 0.05, 0.07), max(hem * 0.86, vein * 0.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.95, 0.96, 0.78), vec3(0.03, 0.10, 0.16), smoothstep(0.20, 0.17, er)), eye);
      diffuseColor.a = mix(0.58 + 0.24 * dust + 0.35 * hem + 0.3 * eye + 0.25 * vein, 1.0, solid);`,
    rough: 'float roughnessFactor = 0.42;', metal: 'float metalnessFactor = 0.0;', normal: '',
    ao: `${RUN} reflectedLight.directDiffuse += diffuseColor.rgb * 0.34 * (1.0 - hem) + uGlow * (dots * (0.9 + 0.5 * sin(uTime * 1.6 + u * 9.0)) + eye * smoothstep(0.10, 0.05, er) * 1.2 + solid * 0.45) * (1.0 - solid * 0.4) + lift * 0.9;`,
  });
  return lit(new THREE.MeshStandardMaterial(o), 'wing-blade', {
    uniforms, vPars: SOLID, vBegin: bend, fPars: FSOLID,
    map: 'float grain = texture2D(uNoise, vec2(vF.x * 2.2 + vAt.z, vF.y * 0.35)).r; diffuseColor.rgb *= 0.8 + 0.4 * grain;',
    rough: 'float roughnessFactor = 0.30 + 0.2 * grain;', metal: 'float metalnessFactor = 0.78;', normal: '',
    ao: `${RUN} float burn = texture2D(uNoise, vec2(vF.x * 0.6 - uTime * 0.13, vAt.z * 0.37)).r, edge = (1.0 - vAt.y) * smoothstep(0.70, 1.0, vF.y), ring = vAt.y;
      reflectedLight.directDiffuse += uGlow * uGlow * (edge * (0.35 + 1.7 * smoothstep(0.35, 0.75, burn)) + pow(max(edge, 0.0), 4.0) * 0.9) + uGlow * ring * 0.10 + lift * 1.2;`,
  });
}

const matCache = new Map<string, THREE.Material>();
function wingMaterial(id: string, s: WingStyle, step: number) {
  const key = `${id}|${s.energy ? 0 : step}`;
  let m = matCache.get(key);
  if (m) return m;
  if (s.form) { m = greatMaterial(s, step); matCache.set(key, m); return m; }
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
      uniforms: { uGlow: { value: new THREE.Color(s.tip) }, uUp: { value: step / 3 } },
      vPars: 'attribute vec3 aAt; varying vec2 vF; varying vec3 vAt; uniform float uTime;',
      vBegin: `vF = uv; vAt = aAt; { vec3 PV = transformed; ${BEND} transformed = PV; }`,
      fPars: 'varying vec2 vF; varying vec3 vAt; uniform vec3 uGlow; uniform float uUp;',
      // Barbs run back from the shaft at an angle and split near the tip.
      map: `float bv = abs(vF.y), barb = vF.x * 5.0 - bv * 1.1, bw = sin(barb * 38.0 + vAt.z * 3.0);
        float split = texture2D(uNoise, vec2(floor(barb * 6.0) * 0.137 + vAt.z * 0.31, 0.37)).r;
        if (bv > 1.0 - smoothstep(0.60, 0.72, split) * 0.55 * smoothstep(0.25, 0.9, vF.x)) discard;
        float shaftK = smoothstep(0.11, 0.03, bv);
        diffuseColor.rgb *= (0.80 + 0.20 * bw) * mix(1.0, 0.52, smoothstep(0.25, 1.0, bv)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.8 + 0.03, shaftK);`,
      rough: `float roughnessFactor = ${(0.72 - s.sheen * 0.45).toFixed(2)} + bv * 0.12;`, metal: `float metalnessFactor = ${(s.sheen * 0.25).toFixed(2)};`,
      normal: 'normal = normalize(normal + (vec4(0.0, bw * 0.16, 0.0, 0.0) * viewMatrix).xyz);',
      // Feather roots sit in shade under the row above.
      ao: `${RUN} float root = mix(0.4, 1.0, smoothstep(0.0, 0.42, vF.x + vAt.y)); reflectedLight.indirectDiffuse *= root; reflectedLight.directDiffuse *= mix(0.65, 1.0, root); reflectedLight.directDiffuse += diffuseColor.rgb * 0.05 + lift;`,
    });
  }
  matCache.set(key, m);
  return m;
}

export class Wings {
  group = new THREE.Group();
  private left: THREE.Mesh;
  private right: THREE.Mesh;
  private phase = Math.random() * 6;
  private calm: boolean;
  step: number;
  constructor(public id: string, up = 0) {
    this.step = wingStep(up);
    const s = WING_STYLES[id] ?? WING_STYLES.wings_dusk;
    this.calm = s.form === 'glass' || s.form === 'blade';
    const g = wingGeometry(id, s), m = wingMaterial(id, s, this.step);
    this.left = new THREE.Mesh(g, m);
    this.right = new THREE.Mesh(g, m);
    this.left.position.set(0.07, 0.34, -0.2);
    this.right.position.set(-0.07, 0.34, -0.2);
    this.right.scale.x = -1;
    for (const w of [this.left, this.right]) w.castShadow = w.receiveShadow = !s.energy;
    this.group.add(this.left, this.right);
  }
  update(dt: number, moving: boolean) {
    // Hide and feathers beat. Glass and blades only drift.
    const calm = this.calm ? 0.45 : 1;
    this.phase += dt * (moving ? 5.2 : 2.4) * (0.5 + calm * 0.5);
    const flap = 0.46 + Math.sin(this.phase) * (moving ? 0.34 : 0.17) * calm, lift = Math.sin(this.phase + 0.6) * (moving ? 0.1 : 0.05);
    this.left.rotation.set(0.06, flap, 0.05 + lift);
    this.right.rotation.set(0.06, -flap, -0.05 - lift);
  }
}
