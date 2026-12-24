import * as THREE from 'three';
import { tex } from './textures';

/**
 * Characters are rigid parts skinned to a small skeleton and merged into one geometry, so each
 * character costs one draw call (plus one for its shadow) however much armour it wears.
 */

export const enum B { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, main, off, cape, skirt }

const BONES: [parent: number, x: number, y: number, z: number][] = [
  [-1, 0, 1, 0], [B.hips, 0, 1.05, 0], [B.torso, 0, 1.62, 0],
  [B.torso, 0.33, 1.5, 0], [B.armL, 0.37, 1.17, 0], [B.torso, -0.33, 1.5, 0], [B.armR, -0.37, 1.17, 0],
  [B.hips, 0.14, 0.98, 0], [B.legL, 0.15, 0.52, 0], [B.hips, -0.14, 0.98, 0], [B.legR, -0.15, 0.52, 0],
  [B.foreR, -0.39, 0.86, 0.04], [B.foreL, 0.39, 0.86, 0.04], [B.torso, 0, 1.52, -0.16], [B.hips, 0, 1.0, 0],
];

export interface PartOpts {
  c: string | number;
  /** 0 cloth, 1 polished metal. */
  metal?: number;
  /** Constant self-illumination, for eyes and gems. */
  glow?: number;
  /** Which upgrade level lights this part: 1 weapon, 2 helmet, 3 armour. */
  slot?: number;
  /** Colour multiplier at the bottom of the part. Fakes ambient occlusion. */
  shade?: number;
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), col = new THREE.Color();

export class RigBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private colr: number[] = [];
  private mat: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private idx: number[] = [];

  add(g: THREE.BufferGeometry, bone: B, o: PartOpts) {
    const s = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale ?? [1, 1, 1];
    m4.compose(v.set(...(o.at ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.rot ?? [0, 0, 0]))), new THREE.Vector3(...(s as [number, number, number])));
    n3.getNormalMatrix(m4);
    const base = this.pos.length / 3;
    const p = g.attributes.position, nn = g.attributes.normal, t = g.attributes.uv;
    g.computeBoundingBox();
    const y0 = g.boundingBox!.min.y, y1 = g.boundingBox!.max.y;
    col.set(o.c);
    for (let i = 0; i < p.count; i++) {
      const k = THREE.MathUtils.lerp(o.shade ?? 0.72, 1.08, y1 > y0 ? (p.getY(i) - y0) / (y1 - y0) : 1);
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nn, i).applyMatrix3(n3).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
      this.colr.push(col.r * k, col.g * k, col.b * k);
      this.mat.push(o.metal ?? 0, o.glow ?? 0, o.slot ?? 0);
      this.bone.push(bone, 0, 0, 0);
      this.weight.push(1, 0, 0, 0);
    }
    const flip = m4.determinant() < 0;
    const ix = g.index;
    const count = ix ? ix.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (ix ? ix.getX(i) : i), b = base + (ix ? ix.getX(i + 1) : i + 1), c = base + (ix ? ix.getX(i + 2) : i + 2);
      if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c);
    }
    return this;
  }
  /** Adds a part and its mirror image on the other side. */
  pair(g: THREE.BufferGeometry, left: B, right: B, o: PartOpts) {
    this.add(g, left, o);
    const [x, y, z] = o.at ?? [0, 0, 0];
    const [rx, ry, rz] = o.rot ?? [0, 0, 0];
    this.add(g, right, { ...o, at: [-x, y, z], rot: [rx, -ry, -rz] });
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.6);
    return g;
  }
}

// Shared primitives. Low segment counts keep a full character near 2,000 triangles.
export const P = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(0.5, 12, 9),
  dome: new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  taper: new THREE.CylinderGeometry(0.36, 0.5, 1, 10),
  taperUp: new THREE.CylinderGeometry(0.5, 0.36, 1, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  spike: new THREE.ConeGeometry(0.5, 1, 4),
  gem: new THREE.OctahedronGeometry(0.5),
  ring: new THREE.TorusGeometry(0.5, 0.09, 6, 14),
  arc: new THREE.TorusGeometry(0.5, 0.05, 6, 14, Math.PI),
};

// ---------------------------------------------------------------- material

export const sharedTime = { value: 0 };
let envMap: THREE.Texture | null = null;

/** A tiny lit scene baked into an environment map. It is what makes the metal read as metal. */
export function initEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0c12');
  const panel = (color: string, k: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel('#9fb4d8', 5, -2, 6, -3, 5, 4);
  panel('#ffb066', 6, 5, 1.5, 3, 2.4, 2.4);
  panel('#ff8a3a', 3, -5, 0.5, 4, 2, 2);
  panel('#53607a', 1.6, 0, 1, -7, 12, 5);
  panel('#2a241e', 1, 0, -5, 0, 14, 14);
  const pm = new THREE.PMREMGenerator(renderer);
  envMap = pm.fromScene(scene, 0.03).texture;
  pm.dispose();
}

export interface RigUniforms {
  uGlow: { value: THREE.Vector3 };
  uGlowCol: { value: THREE.Color[] };
  uFlash: { value: number };
  uTint: { value: THREE.Color };
}

export function rigMaterial(): { mat: THREE.MeshStandardMaterial; u: RigUniforms } {
  const u: RigUniforms = {
    uGlow: { value: new THREE.Vector3() },
    uGlowCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uFlash: { value: 0 },
    uTint: { value: new THREE.Color(0, 0, 0) },
  };
  const mat = new THREE.MeshStandardMaterial({ map: tex.grime(), vertexColors: true, envMap, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uTime: sharedTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMat;\nvarying vec3 vMat;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;\nvRest = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMat;
        varying vec3 vRest;
        uniform float uTime;
        uniform vec3 uGlow;
        uniform vec3 uGlowCol[3];
        uniform float uFlash;
        uniform vec3 uTint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.36, vMat.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x * 0.85;')
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vColor.rgb * vMat.y * 2.4;
        float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        if (vMat.z > 0.5) {
          float lvl = vMat.z < 1.5 ? uGlow.x : vMat.z < 2.5 ? uGlow.y : uGlow.z;
          vec3 gc = vMat.z < 1.5 ? uGlowCol[0] : vMat.z < 2.5 ? uGlowCol[1] : uGlowCol[2];
          if (lvl > 6.5) {
            // +7 and +8: a bright band slides over the metal.
            float band = smoothstep(0.72, 1.0, sin(vRest.y * 4.5 + vRest.z * 3.5 + vRest.x * 2.0 - uTime * 2.4));
            float sheen = lvl > 8.5 ? 0.34 : lvl > 7.5 ? 0.55 : 0.36;
            totalEmissiveRadiance += gc * (rim * sheen * 1.3 + band * sheen);
            if (lvl > 8.5) {
              // +9 and up: the piece itself burns, and breathes.
              float pulse = 0.62 + 0.38 * sin(uTime * 4.2 + vRest.y * 2.0);
              float heat = 0.3 + (lvl - 9.0) * 0.14;
              // Weighted by surface and facing, so plates and folds stay readable inside the glow.
              float form = (0.35 + 1.5 * dot(diffuseColor.rgb, vec3(0.33))) * (0.6 + 0.4 * normal.y);
              totalEmissiveRadiance += gc * pulse * (heat * form + rim * 0.95);
            }
          }
        }
        totalEmissiveRadiance += uTint * (0.25 + rim) + vec3(uFlash) * (0.35 + rim * 0.6);`);
  };
  mat.customProgramCacheKey = () => 'rig';
  return { mat, u };
}

/** Colour of an upgraded piece. Cold steel, then gold, then ember, then the violet-white of +11. */
export function glowColor(level: number, out = new THREE.Color()) {
  return out.set(level >= 11 ? '#d58bff' : level === 10 ? '#ff5a24' : level === 9 ? '#ffb02e' : '#7fa8ff');
}

export class Rig {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  u: RigUniforms;
  constructor(geometry: THREE.BufferGeometry) {
    const { mat, u } = rigMaterial();
    this.u = u;
    this.bones = BONES.map(() => new THREE.Bone());
    BONES.forEach(([p, x, y, z], i) => {
      const b = this.bones[i];
      if (p < 0) b.position.set(x, y, z);
      else {
        const [, px, py, pz] = BONES[p];
        b.position.set(x - px, y - py, z - pz);
        this.bones[p].add(b);
      }
    });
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
  setGlow(weapon: number, helmet: number, armor: number) {
    this.u.uGlow.value.set(weapon, helmet, armor);
    [weapon, helmet, armor].forEach((l, i) => glowColor(l, this.u.uGlowCol.value[i]));
  }
  dispose() {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
  }
}
