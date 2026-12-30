import * as THREE from 'three';
import type { Clay } from './sculpt';
import { lit } from './shading';
import { Skin, skinLayers } from './surfaces';

/**
 * A character is one geometry skinned to a small skeleton, so each costs one draw call (plus one
 * for its shadow) however much armour it wears.
 */

export const enum B { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, main, off, cape, skirt, cape2, cape3, /** Only what has wings besides four legs goes past here. */ wingL, tipL, wingR, tipR }

/** Models are drawn with their arms held a little away from the body. This brings them in to a natural width. */
const TUCK = 0.045;
const ARM = new Set<number>([B.armL, B.foreL, B.off, B.armR, B.foreR, B.main]);

export type Bones = [parent: number, x: number, y: number, z: number][];
export const HUMAN: Bones = [
  [-1, 0, 1, 0], [B.hips, 0, 1.05, 0], [B.torso, 0, 1.62, 0],
  [B.torso, 0.31 - TUCK, 1.47, 0], [B.armL, 0.37 - TUCK, 1.17, 0], [B.torso, TUCK - 0.31, 1.47, 0], [B.armR, TUCK - 0.37, 1.17, 0],
  [B.hips, 0.12, 0.98, 0], [B.legL, 0.145, 0.53, 0], [B.hips, -0.12, 0.98, 0], [B.legR, -0.145, 0.53, 0],
  [B.foreR, TUCK - 0.39, 0.86, 0.04], [B.foreL, 0.39 - TUCK, 0.86, 0.04], [B.torso, 0, 1.5, -0.17], [B.hips, 0, 1.0, 0],
  [B.cape, 0, 1.06, -0.24], [B.cape2, 0, 0.66, -0.28],
];
const MIRROR: Partial<Record<number, number>> = { [B.armL]: B.armR, [B.foreL]: B.foreR, [B.legL]: B.legR, [B.shinL]: B.shinR, [B.off]: B.main, [B.wingL]: B.wingR, [B.tipL]: B.tipR };

/** The pieces a hero wears, as the shader numbers them. */
export const enum Part { none, weapon, helmet, armor, gloves, pants, boots, offhand }
export const PARTS = 8;

export type Weights = (x: number, y: number, z: number) => [bone: number, weight: number][];
export interface PartOpts {
  c: string | number;
  /** 0 cloth, 1 polished metal. */
  metal?: number;
  /** Constant self-illumination, for eyes and gems. */
  glow?: number;
  /** Which worn piece this part belongs to, and so whose upgrade level lights it. See `Part`. */
  slot?: number;
  /** Surface detail. Defaults to plate for metal and cloth for the rest. */
  layer?: Skin;
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
  /** Spreads the part over several bones. */
  skin?: Weights;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), col = new THREE.Color();
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);

export class RigBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private colr: number[] = [];
  private mat: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private idx: number[] = [];
  /** Where the joints sit, for creatures that are not built like people. */
  bones: Bones | null = null;
  /** Height of the middle and the reach from there. */
  bound: [y: number, r: number] = [1.1, 2.6];

  private bind(list: [number, number][]) {
    const w = list.slice(0, 4), sum = w.reduce((s, b) => s + b[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.bone.push(w[i]?.[0] ?? 0); this.weight.push((w[i]?.[1] ?? 0) / sum); }
  }
  add(g: THREE.BufferGeometry | THREE.BufferGeometry[], bone: B, o: PartOpts, mirror = false) {
    if (Array.isArray(g)) { for (const p of g) this.add(p, bone, o, mirror); return this; }
    const s = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale ?? [1, 1, 1];
    m4.compose(v.set(...(o.at ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.rot ?? [0, 0, 0]))), new THREE.Vector3(...(s as [number, number, number])));
    if (mirror) m4.premultiply(FLIP);
    n3.getNormalMatrix(m4);
    const base = this.pos.length / 3, p = g.attributes.position, nn = g.attributes.normal, layer = o.layer ?? ((o.metal ?? 0) > 0.3 ? Skin.plate : Skin.cloth);
    col.set(o.c);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      this.pos.push(v.x, v.y, v.z);
      if (o.skin) this.bind(o.skin(v.x, v.y, v.z)); else this.bind([[bone, 1]]);
      v.fromBufferAttribute(nn, i).applyMatrix3(n3).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.colr.push(col.r, col.g, col.b);
      this.mat.push(o.metal ?? 0, o.glow ?? 0, o.slot ?? 0, layer);
    }
    const flip = m4.determinant() < 0, ix = g.index, count = ix ? ix.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (ix ? ix.getX(i) : i), b = base + (ix ? ix.getX(i + 1) : i + 1), c = base + (ix ? ix.getX(i + 2) : i + 2);
      if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c);
    }
    return this;
  }
  /** Adds a part on the left and its mirror image on the right. */
  pair(g: THREE.BufferGeometry | THREE.BufferGeometry[], left: B, o: PartOpts) {
    this.add(g, left, o);
    const skin = o.skin, r = MIRROR[left] ?? left;
    return this.add(g, r, { ...o, skin: skin && ((x, y, z) => skin(-x, y, z).map(([b, w]) => [MIRROR[b] ?? b, w])) }, true);
  }
  /** Adds a sculpted body with the bone weights its shapes imply. */
  clay(c: Clay) {
    const base = this.pos.length / 3, m = c.mesh();
    for (let i = 0; i < m.pos.length / 3; i++) {
      const s = m.at(i);
      this.pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
      this.nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
      this.colr.push(s.col.r, s.col.g, s.col.b);
      this.mat.push(s.metal, s.glow, s.slot, s.layer);
      this.bind(s.bones);
    }
    for (const i of m.idx) this.idx.push(base + i);
    return this;
  }

  /** How open each vertex is to the sky, from a coarse voxel copy of the whole figure. */
  private occlusion() {
    const h = 0.05, P = this.pos, lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
    const [nx, ny, nz] = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 8), o = lo.map((l) => l - h * 4);
    let grid = new Float32Array(nx * ny * nz);
    const cell = (x: number, y: number, z: number) => Math.round((x - o[0]) / h) + nx * (Math.round((y - o[1]) / h) + ny * Math.round((z - o[2]) / h));
    for (let t = 0; t < this.idx.length; t += 3) {
      const [a, b, c] = [this.idx[t] * 3, this.idx[t + 1] * 3, this.idx[t + 2] * 3];
      const span = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2])), n = Math.min(12, Math.ceil(span / h));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, k = 1 - u - w; grid[cell(P[a] * k + P[b] * u + P[c] * w, P[a + 1] * k + P[b + 1] * u + P[c + 1] * w, P[a + 2] * k + P[b + 2] * u + P[c + 2] * w)] = 1; }
    }
    for (const s of [1, nx, nx * ny]) { const out = new Float32Array(grid.length); for (let i = s; i < grid.length - s; i++) out[i] = grid[i] * 0.5 + (grid[i - s] + grid[i + s]) * 0.25; grid = out; }
    const at = (x: number, y: number, z: number) => {
      const fx = (x - o[0]) / h, fy = (y - o[1]) / h, fz = (z - o[2]) / h, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, w = fy - j, t = fz - k;
      let s = 0;
      for (let c = 0; c < 8; c++) s += (grid[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + (c >> 2)))] ?? 0) * (c & 1 ? u : 1 - u) * (c & 2 ? w : 1 - w) * (c & 4 ? t : 1 - t);
      return s;
    };
    const ao = new Float32Array(P.length / 3), N = this.nor;
    for (let i = 0; i < ao.length; i++) {
      const j = i * 3, f = (d: number) => at(P[j] + N[j] * d, P[j + 1] + N[j + 1] * d, P[j + 2] + N[j + 2] * d);
      // Sky light comes from above, so undersides start darker.
      ao[i] = Math.max(0.12, 1 - Math.max(0, f(0.085) - 0.10) * 1.15 - f(0.16) * 0.75) * (0.80 + 0.20 * N[j + 1]);
    }
    return ao;
  }

  /** With `only`, keeps just the parts lit by that upgrade slot, and with `floor` only those above it. */
  build(only = 0, floor = -9) {
    const people = !this.bones || this.bones[B.armL] === HUMAN[B.armL];
    if (people) for (let i = 0; i < this.pos.length / 3; i++) {
      let w = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) if (ARM.has(this.bone[k])) w += this.weight[k] * (this.bone[k] === B.armR || this.bone[k] === B.foreR || this.bone[k] === B.main ? 1 : -1);
      this.pos[i * 3] += w * TUCK;
    }
    if (only) {
      const map = new Map<number, number>(), pick = (a: number[], n: number) => { const out: number[] = []; for (const i of map.keys()) for (let k = 0; k < n; k++) out.push(a[i * n + k]); return out; };
      const keep: number[] = [];
      for (let t = 0; t < this.idx.length; t += 3) if (Math.round(this.mat[this.idx[t] * 4 + 2]) === only && this.pos[this.idx[t] * 3 + 1] > floor) for (let k = 0; k < 3; k++) { const i = this.idx[t + k]; if (!map.has(i)) map.set(i, map.size); keep.push(map.get(i)!); }
      [this.pos, this.nor, this.colr, this.mat, this.bone, this.weight, this.idx] = [pick(this.pos, 3), pick(this.nor, 3), pick(this.colr, 3), pick(this.mat, 4), pick(this.bone, 4), pick(this.weight, 4), keep];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aOpen', new THREE.BufferAttribute(this.occlusion(), 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.bound[0], 0), this.bound[1]);
    if (this.bones) g.userData.bones = this.bones;
    return g;
  }
}

/** Simple shapes for gems, pommels, loot and the like. */
export const P = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(0.5, 14, 10),
  dome: new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  spike: new THREE.ConeGeometry(0.5, 1, 4),
  gem: new THREE.OctahedronGeometry(0.5),
  ring: new THREE.TorusGeometry(0.5, 0.09, 6, 18),
};

// ---------------------------------------------------------------- light from the surroundings

const environments = new Map<string, THREE.Texture>();

/** A small lit scene baked into a reflection map. It gives metal something to mirror. */
export function environment(renderer: THREE.WebGLRenderer, id: string, sky: string, ground: string, moon: string, fire: string) {
  let t = environments.get(id);
  if (t) return t;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.ShaderMaterial({
    uniforms: { a: { value: new THREE.Color(sky) }, b: { value: new THREE.Color(ground) } }, side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; uniform vec3 a, b; void main() { float y = normalize(d).y; vec3 c = y > 0.0 ? mix(a * 1.5, a * 0.45, sqrt(y)) : mix(b * 0.9, b * 0.35, sqrt(-y)); gl_FragColor = vec4(c, 1.0); }',
  })));
  const panel = (color: string, k: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // Cold sky light from behind, two fires low in front. Their edges give armour its hard highlights.
  panel(moon, 8, -6, 7, -4, 5, 3); panel(moon, 3.4, 3, 8, 2, 7, 1.2); panel(moon, 1.6, 0, 2, -9, 14, 1.6);
  panel(fire, 13, 8, 1.4, 5, 1.8, 2.6); panel(fire, 9, -7, 0.8, 7, 1.6, 2.2); panel(fire, 5, 7, 1, -7, 1.5, 2);
  const pm = new THREE.PMREMGenerator(renderer);
  environments.set(id, (t = pm.fromScene(scene, 0.02).texture));
  pm.dispose();
  return t;
}

export interface RigUniforms {
  /** Upgrade level of each part, and 1 where it is exalted. */
  uGlow: { value: number[] };
  uGlowCol: { value: THREE.Color[] };
  uRare: { value: number[] };
  uFlash: { value: number };
  uTint: { value: THREE.Color };
  /** 1 turns the whole figure to gold, whatever it is made of. */
  uGild: { value: number };
}

const PARS = 'varying vec4 vMat; varying vec3 vRest; varying vec3 vRestN; varying float vOpen; varying mat3 vFrame;';

export function rigMaterial(): { mat: THREE.MeshStandardMaterial; u: RigUniforms } {
  const u: RigUniforms = {
    uGlow: { value: new Array(PARTS).fill(0) },
    uGlowCol: { value: Array.from({ length: PARTS }, () => new THREE.Color()) },
    uRare: { value: new Array(PARTS).fill(0) },
    uFlash: { value: 0 },
    uTint: { value: new THREE.Color(0, 0, 0) },
    uGild: { value: 0 },
  };
  const mat = lit(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.5 }), 'rig', {
    uniforms: { ...u, uSkin: { value: skinLayers() } },
    vPars: `attribute vec4 aMat; attribute float aOpen; ${PARS}`,
    vBegin: 'vMat = aMat; vRest = position; vRestN = normal; vOpen = aOpen;',
    // The rest pose carries the texture, and this frame turns its relief with the bones.
    vNormal: `#ifdef USE_SKINNING
        vFrame = normalMatrix * mat3(skinMatrix);
      #else
        vFrame = normalMatrix;
      #endif`,
    fPars: `precision mediump sampler2DArray;
      ${PARS}
      uniform sampler2DArray uSkin; uniform float uGlow[8]; uniform vec3 uGlowCol[8]; uniform float uRare[8]; uniform float uFlash; uniform vec3 uTint; uniform float uGild;
      vec3 sRel; vec2 sTone;`,
    map: `{
        vec3 n = normalize(vRestN), w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
        float layer = floor(vMat.w + 0.5); vec3 p = vRest * (layer == 1.0 ? 1.9 : layer == 4.0 ? 3.0 : layer == 7.0 ? 2.6 : layer == 3.0 ? 4.0 : 4.6);
        vec4 x = texture(uSkin, vec3(p.zy, layer)), y = texture(uSkin, vec3(p.xz, layer)), z = texture(uSkin, vec3(p.xy, layer));
        vec2 a = x.xy * 2.0 - 1.0, b = y.xy * 2.0 - 1.0, c = z.xy * 2.0 - 1.0;
        sRel = normalize(n + (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.xy, 0.0) * w.z) * (layer == 3.0 ? 0.35 : 0.85));
        sTone = x.zw * w.x + y.zw * w.y + z.zw * w.z; sTone.x *= 1.43;
        if (uGild > 0.5) {
          // Leaf over everything: pale things take it bright, dark things keep a brown shadow of what they were.
          // The figure's own colour is multiplied in after this, so it is divided out here.
          float l = dot(vColor.rgb, vec3(0.30, 0.59, 0.11));
          diffuseColor.rgb = mix(vec3(0.50, 0.245, 0.045), vec3(1.0, 0.64, 0.18), smoothstep(0.0, 0.18, l)) / max(vColor.rgb, vec3(0.004));
          sTone.y *= 0.55;
        }
        diffuseColor.rgb *= sTone.x;
      }`,
    rough: 'float roughnessFactor = clamp(sTone.y, 0.12, 1.0);',
    metal: 'float metalnessFactor = max(vMat.x, uGild * 0.93);',
    normal: 'normal = normalize(vFrame * sRel);',
    emissive: `
      vec3 eye = normalize(vViewPosition);
      float rim = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 2.6);
      totalEmissiveRadiance += (uGild > 0.5 ? vec3(1.0, 0.80, 0.42) * max(vColor.r, max(vColor.g, vColor.b)) : vColor.rgb) * vMat.y * 3.2;
      if (uGild > 0.5) {
        // Gold is seen by what moves across it: a slow gleam from head to foot, and a warm line at every edge.
        float gleam = pow(0.5 + 0.5 * sin(vRest.y * 3.2 + vRest.x * 1.6 - uTime * 1.9), 22.0);
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.22) * (rim * 0.36 + gleam * 0.42 * sTone.x + 0.045) * mix(0.5, 1.0, vOpen);
      }
      // A thread of moonlight along every outline keeps figures clear of the dark behind them.
      totalEmissiveRadiance += vec3(0.30, 0.38, 0.55) * rim * (0.10 + 0.25 * max(0.0, (vec4(normal, 0.0) * viewMatrix).y)) * vOpen;
      if (vMat.z > 0.5) {
        int part = int(vMat.z + 0.5);
        float lvl = uGlow[part];
        vec3 gc = uGlowCol[part];
        if (uRare[part] > 0.5) {
          // Exalted pieces wear a film like oil on water, whose colours turn with the light and never settle.
          float turn = dot(normal, eye) * 1.5 + normal.y * 0.5 + texture2D(uNoise, vRest.xy * 0.7 + uTime * 0.02).r * 0.9 - uTime * 0.12;
          vec3 film = 0.5 + 0.5 * cos(6.28318 * (turn + vec3(0.0, 0.36, 0.62)));
          film = mix(film, vec3(0.35, 1.0, 0.72), 0.3);
          float sweep = pow(0.5 + 0.5 * sin(vRest.y * 5.0 + vRest.x * 2.0 - uTime * 1.7), 14.0);
          roughnessFactor *= 0.7;
          totalEmissiveRadiance += film * (0.05 + rim * 0.55 + sweep * 0.32) * mix(0.55, 1.0, vOpen) * (lvl > 8.5 ? 0.5 : lvl > 6.5 ? 0.7 : 1.0);
        }
        if (lvl > 6.5) {
          // +7 and up: the piece turns to liquid chrome in its own colour. Bright bands are looked up by the way
          // the surface faces, so they slide over it with every step, and drift on their own when it stands still.
          vec3 own = vColor.rgb / max(max(vColor.r, vColor.g), max(vColor.b, 0.06));
          vec3 shine = mix(mix(own, vec3(1.0), 0.22), gc, lvl > 8.5 ? 0.6 : 0.22);
          float swirl = texture2D(uNoise, normal.xy * 0.33 + vec2(uTime * 0.021, uTime * 0.034)).r;
          float wave = sin(normal.x * 3.4 + normal.y * 5.2 + swirl * 7.5 + uTime * 0.7), band = pow(0.5 + 0.5 * wave, 5.0);
          float s = lvl > 8.5 ? 0.62 : lvl > 7.5 ? 1.0 : 0.72;
          roughnessFactor *= 0.55;
          totalEmissiveRadiance += shine * s * (band * (0.16 + 0.30 * sTone.x * sTone.x) * mix(0.45, 1.0, vOpen) + rim * 0.26 + 0.035);
          if (lvl > 8.5) {
            // +9 and up: heat drifts through the piece, brightest at its edges, and breathes.
            vec2 q = vec2(vRest.x + vRest.z * 0.8, vRest.y - uTime * 0.13) * vec2(1.0, 0.75);
            float n = texture2D(uNoise, q).r, flow = smoothstep(0.42, 0.78, n), pulse = 0.74 + 0.26 * sin(uTime * 3.4 + vRest.y * 2.2);
            float vein = smoothstep(0.045, 0.0, abs(texture2D(uNoise, q * 1.7 + 0.4).g - 0.5));
            float heat = 0.62 + (lvl - 9.0) * 0.26;
            totalEmissiveRadiance += gc * pulse * heat * (rim * 1.25 + flow * 0.27 + vein * 0.30 * vOpen + 0.03);
          }
        }
      }
      totalEmissiveRadiance += uTint * (0.16 + rim * 1.6) + vec3(1.0, 0.86, 0.74) * uFlash * (0.22 + rim * 1.3);`,
    ao: `{ float open = vOpen; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= mix(open, 1.0, 0.25); reflectedLight.directDiffuse *= mix(0.42, 1.0, open); reflectedLight.directSpecular *= open; }`,
  });
  return { mat, u };
}

/** Colour of an upgraded piece. Cold steel, then gold, then ember, then the violet-white of +11. */
export function glowColor(level: number, out = new THREE.Color()) {
  return out.set(level >= 11 ? '#b45cff' : level === 10 ? '#ff4214' : level === 9 ? '#ffa01e' : '#7fa8ff');
}

function skeleton(layout: Bones = HUMAN) {
  const bones = layout.map(() => new THREE.Bone());
  layout.forEach(([p, x, y, z], i) => {
    const b = bones[i];
    if (p < 0) return b.position.set(x, y, z);
    const [, px, py, pz] = layout[p];
    b.position.set(x - px, y - py, z - pz);
    bones[p].add(b);
  });
  return bones;
}

export class Rig {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  u: RigUniforms;
  constructor(geometry: THREE.BufferGeometry) {
    const { mat, u } = rigMaterial();
    this.u = u;
    this.bones = skeleton(geometry.userData.bones);
    this.mesh = new THREE.SkinnedMesh(geometry, mat);
    this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Animated bounds are close enough to the rest pose. Recomputing them every frame is waste.
    this.mesh.boundingSphere = geometry.boundingSphere!.clone();
  }
  setGeometry(g: THREE.BufferGeometry) { this.mesh.geometry = g; }
  /** Lights one part by its upgrade level, or puts it out. */
  setGlow(part: Part, level: number, rare: boolean) {
    this.u.uGlow.value[part] = level;
    this.u.uRare.value[part] = rare ? 1 : 0;
    glowColor(level, this.u.uGlowCol.value[part]);
  }
  dispose() {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
  }
}

/** Freezes a character in a pose as plain geometry, for statues and item pictures. */
export function posed(geometry: THREE.BufferGeometry, pose: 'guard') {
  const bones = skeleton(), mesh = new THREE.SkinnedMesh(geometry);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  if (pose === 'guard') {
    bones[B.armR].rotation.set(-0.42, 0, 0.42); bones[B.foreR].rotation.set(-0.95, 0, 0.72);
    bones[B.armL].rotation.set(-0.42, 0, -0.42); bones[B.foreL].rotation.set(-0.95, 0, -0.72);
    bones[B.main].rotation.set(2.94, 0, 0.3); bones[B.head].rotation.set(0.14, 0, 0);
    bones[B.legL].rotation.set(0, 0, 0.09); bones[B.legR].rotation.set(0, 0, -0.09);
  }
  mesh.updateMatrixWorld(true);
  const g = new THREE.BufferGeometry(), p = geometry.attributes.position, out = new Float32Array(p.count * 3), a = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) mesh.applyBoneTransform(i, a.fromBufferAttribute(p, i)).toArray(out, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.setIndex(geometry.index);
  g.computeVertexNormals();
  return g;
}
