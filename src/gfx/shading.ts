import * as THREE from 'three';

/** Seconds since start. Every animated shader reads this one value. */
export const sharedTime = { value: 0 };

/** Uniforms that belong to the current zone and are shared by every lit material. */
export const world = {
  uTime: sharedTime,
  /** Warm light thrown around by every fire in the zone, seen from above. */
  uBounce: { value: null as THREE.Texture | null },
  uBounceExt: { value: 100 },
  /** Four channels of tiling noise. */
  uNoise: { value: null as THREE.Texture | null },
  /** What covers the ground where. See `groundMask`. */
  uMask: { value: null as THREE.Texture | null },
  uMaskExt: { value: 100 },
  /** 1 where snow lies on everything that faces the sky. */
  uSnow: { value: 0 },
  /** How much wider than usual the window onto the hero is. */
  uPeek: { value: 1 },
  /** 1 under water, where the light comes down in a moving net. */
  uSea: { value: 0 },
  /** Chest of the hero the camera follows. Leaves thin out in front of it. */
  uHero: { value: new THREE.Vector3() },
};

// Fog is the one chunk every material includes, so it also carries the world position to the
// fragment stage, and thickens near the ground the way night mist does.
const C = THREE.ShaderChunk as Record<string, string>;
C.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth;
varying vec3 vWorldP;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z;
vWorldP = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
varying float vFogDepth;
varying vec3 vWorldP;
uniform float fogNear;
uniform float fogFar;
#endif`;
C.fog_fragment = `#ifdef USE_FOG
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
fogFactor += (1.0 - fogFactor) * 0.42 * exp(-max(vWorldP.y, 0.0) * 0.8) * smoothstep(fogNear * 0.5, fogFar * 0.85, vFogDepth);
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor, 0.0, 1.0));
#endif`;

export interface Hooks {
  /** Declarations for the vertex stage, and code that runs after `transformed` exists. */
  vPars?: string; vBegin?: string;
  /** Code that runs once normals are known, for skinned frames. */
  vNormal?: string;
  fPars?: string; map?: string; rough?: string; metal?: string; normal?: string; emissive?: string; ao?: string;
  uniforms?: Record<string, THREE.IUniform>;
}

/** Patches a built-in lit material with zone bounce light and any of the hooks above. */
export function lit<T extends THREE.Material>(m: T, key: string, h: Hooks = {}): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, world, h.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${h.vPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${h.vBegin ?? ''}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n${h.vNormal ?? ''}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uBounce, uNoise;\nuniform float uBounceExt, uTime, uSnow, uSea, uPeek;\n${h.fPars ?? ''}`);
    const put = (chunk: string, code?: string) => { if (code !== undefined) f = f.replace(`#include <${chunk}>`, code); };
    put('map_fragment', h.map);
    put('roughnessmap_fragment', h.rough);
    put('metalnessmap_fragment', h.metal);
    put('normal_fragment_maps', h.normal);
    put('emissivemap_fragment', h.emissive);
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      #ifdef USE_FOG
      if (uSea > 0.0) {
        // Follow the light back up to one level, so the net lies unbroken over whatever it falls on.
        vec2 sw = vWorldP.xz + vWorldP.y * vec2(0.62, -0.45); float st = uTime * 0.035;
        float s1 = texture2D(uNoise, sw * 0.105 + vec2(st, st * 0.6)).r, s2 = texture2D(uNoise, sw * 0.127 - vec2(st * 0.7, st)).r;
        float net = pow(1.0 - min(1.0, abs(s1 - s2) * 6.5), 4.0);
        reflectedLight.directDiffuse *= 0.70 + 1.35 * net;
      }
      {
        vec3 bounce = texture2D(uBounce, vWorldP.xz / uBounceExt + 0.5).rgb * exp(-max(vWorldP.y - 0.5, 0.0) * 0.24);
        #ifdef STANDARD
          reflectedLight.indirectDiffuse += bounce * material.diffuseContribution;
          reflectedLight.indirectSpecular += bounce * 0.22 * material.specularColorBlended * (1.0 - material.roughness * 0.6);
        #else
          reflectedLight.indirectDiffuse += bounce * diffuseColor.rgb;
        #endif
      }
      #endif
      ${h.ao ?? ''}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** Opens a dithered window, `wide` metres across, in whatever stands between the camera and the hero. What lies flat on the floor hides nobody. Needs `uHero`. */
export const peek = (wide: number) => `{ vec3 eye = uHero - cameraPosition; float along = dot(vWorldP - cameraPosition, eye) / dot(eye, eye);
  if (along < 0.97 && vWorldP.y > 0.12) {
    float off = length(vWorldP - cameraPosition - eye * along) / along / uPeek; vec2 px = mod(floor(gl_FragCoord.xy), 4.0);
    if (off < ${wide.toFixed(1)} && fract(px.x * 0.75 + px.y * 0.3125 + 0.03) > smoothstep(${(wide * 0.43).toFixed(2)}, ${wide.toFixed(1)}, off) + 0.06) discard;
  } }`;
export const PEEK = peek(2.1);

/** Tangent frame from screen-space derivatives, for surfaces with plain UVs. */
export const FRAME = `
mat3 surfaceFrame(vec3 p, vec3 n, vec2 uv) {
  vec3 dx = dFdx(p), dy = dFdy(p); vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(dy, n), b = cross(n, dx);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-12));
  return mat3(t * k, s * k, n);
}`;

export interface Fire { x: number; y: number; z: number; size: number; power: number; color?: string }

const WHITE = new THREE.Color('#fff');
/** What a flame casts is paler than the flame itself. */
export const fireLight = (color: string, out: THREE.Color) => out.set(color).lerp(WHITE, 0.07);

/** Bakes every fire into a small top-down light map: cheap indirect light that never pops. */
export function bakeBounce(fires: Fire[], extent: number, tint: string) {
  const n = 128, data = new Uint16Array(n * n * 4), acc = new Float32Array(n * n * 3), c = new THREE.Color();
  for (const f of fires) {
    fireLight(f.color ?? tint, c);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d2 = (((x + 0.5) / n - 0.5) * extent - f.x) ** 2 + (((y + 0.5) / n - 0.5) * extent - f.z) ** 2;
      if (d2 > 520) continue;
      const k = (1.15 * f.power) / (1 + d2 / 13) ** 1.7, i = (y * n + x) * 3;
      acc[i] += c.r * k; acc[i + 1] += c.g * k; acc[i + 2] += c.b * k;
    }
  }
  for (let i = 0; i < n * n; i++) {
    for (let k = 0; k < 3; k++) data[i * 4 + k] = THREE.DataUtils.toHalfFloat(acc[i * 3 + k]);
    data[i * 4 + 3] = 15360;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  world.uBounce.value?.dispose();
  world.uBounce.value = t;
  world.uBounceExt.value = extent;
}
