import * as THREE from 'three';
import { pathDistance, type PropKind, type Zone, type ZoneId } from '../../shared/world';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit, world, type Fire } from './shading';
import { surface, type SurfaceId } from './surfaces';
import { fbm, tex } from './textures';

/** How far each prop's footprint reaches, for the soft dark contact it leaves on the ground. */
const FOOT: Partial<Record<PropKind, number>> = { elder: 1.5, stump: 0.5, toadstool: 0.45, menhir: 0.6, cage: 0.9, post: 0.6, stair: 1.2, skyrock: 0.9, tree: 0.42, pine: 0.3, rock: 0.85, column: 0.8, grave: 0.45, brazier: 0.4, statue: 3.1, cart: 1.2, pillar: 1.35, crate: 0.95, well: 1.65, oak: 0.5, bush: 0.5, lamp: 0.2, crystal: 0.6, tomb: 1.15, pier: 1.0, idol: 1.9, shell: 0.7, vent: 0.7, coral: 0.45, kelp: 0.15, dune: 0, cactus: 0.3, palm: 0.25, rib: 0.35, obelisk: 0.85, wall: 1 };

/** Red: worn path. Green: large-scale tone. Blue: light that reaches the ground past nearby props. Alpha: ice. */
function groundMask(zone: Zone) {
  const size = 512, extent = zone.half * 2 + 40, px = size / extent;
  const data = new Uint8Array(size * size * 4), shade = new Float32Array(size * size).fill(1);
  const splat = (x: number, z: number, reach: number, dist: (x: number, z: number) => number, soft: number, k: number) => {
    const c = (w: number) => (w / extent + 0.5) * size;
    for (let j = Math.max(0, Math.floor(c(z) - reach * px)); j < Math.min(size, c(z) + reach * px); j++) {
      for (let i = Math.max(0, Math.floor(c(x) - reach * px)); i < Math.min(size, c(x) + reach * px); i++) {
        const d = Math.max(0, dist(((i + 0.5) / size - 0.5) * extent, ((j + 0.5) / size - 0.5) * extent));
        shade[j * size + i] *= 1 - k * Math.exp(-d / soft);
      }
    }
  };
  for (const c of zone.circles) { const r = (FOOT[c.prop] ?? c.r) * c.s; splat(c.x, c.z, r + 2.2, (x, z) => Math.hypot(x - c.x, z - c.z) - r, 0.42, 0.72); }
  for (const b of zone.boxes) if (b.prop !== 'fence') splat(b.x, b.z, Math.max(b.hw, b.hd) + 4, (x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hw + 0.3), Math.max(0, Math.abs(z - b.z) - b.hd + 0.3)), 0.95, 0.72);
  const n = fbm(7, zone.id.length * 13, 4);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const wx = ((x + 0.5) / size - 0.5) * extent, wz = ((y + 0.5) / size - 0.5) * extent;
      let p = 1 - Math.min(1, Math.max(0, (pathDistance(zone, wx, wz) - 1) / 2.6));
      if (zone.id === 'haven') {
        p = Math.max(p, 1 - Math.min(1, Math.max(0, (Math.hypot(wx, wz) - 7.2) / 1.4)));
        // Doorsteps are paved too.
        for (const b of zone.boxes) if (b.prop !== 'fence') p = Math.max(p, 0.92 - Math.max(0, Math.hypot(Math.max(0, Math.abs(wx - b.x) - b.hw), Math.max(0, Math.abs(wz - b.z) - b.hd)) - 0.5) / 1.5);
        shade[i] *= 1 - 0.6 * Math.exp(-Math.max(0, zone.half + 0.4 - Math.max(Math.abs(wx), Math.abs(wz))) / 1.1);
      }
      // Sand inside the rail, flagstones outside it, and dirt in the corners where nobody treads.
      if (zone.pit) { const d = Math.hypot(wx, wz), g = zone.pit.r + 0.5; p = Math.min(1, Math.max(0, (d - g) * 2 + 0.5)); shade[i] *= 1 - 0.62 * Math.exp(-Math.max(0, Math.abs(d - g) - 0.4) / 0.6) * (Math.min(Math.abs(wx), Math.abs(wz)) > 2.3 ? 1 : 0.25) - 0.4 * Math.exp(-Math.max(0, 22.6 - d) / 0.8); }
      // In the sky, clouds keep clear of the round floors.
      if (zone.wings) for (const [x, z, r] of [[...zone.lord!.at[0], 12.5], [zone.spawn.x, zone.spawn.z, 5.5], [0, 0, 6]]) p = Math.max(p, 1 - Math.min(1, Math.max(0, (Math.hypot(wx - x, wz - z) - r) / 3)));
      for (const camp of zone.camps) p = Math.max(p, 0.8 - Math.min(1, Math.hypot(wx - camp.x, wz - camp.z) / (camp.r * 1.35)));
      let ice = 0;
      for (const c of zone.pools ?? []) ice = Math.max(ice, 0.5 + (c.r - Math.hypot(wx - c.x, wz - c.z)) / 5);
      p *= 1 - Math.min(1, Math.max(0, ice * 2.4 - 0.4));
      data.set([p * 255, n(x / size, y / size) * 255, shade[i] * 255, Math.min(1, ice) * 255], i * 4);
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { mask: t, extent };
}

const FLOOR: Record<Exclude<ZoneId, 'sky' | 'muster'>, { a: SurfaceId; b: SurfaceId; sa: number; sb: number; wet: number; gain: number; ember: number; warp: number; tone: number }> = {
  haven: { a: 'turf', b: 'cobble', sa: 0.25, sb: 0.19, wet: 0, gain: 1, ember: 0, warp: 3.4, tone: 0.7 },
  grove: { a: 'turf', b: 'dirt', sa: 0.23, sb: 0.2, wet: 0.08, gain: 0.94, ember: 0, warp: 6, tone: 0.75 },
  ashen: { a: 'ash', b: 'dirt', sa: 0.24, sb: 0.21, wet: 0.05, gain: 1.05, ember: 0, warp: 8, tone: 1 },
  rime: { a: 'snow', b: 'slush', sa: 0.1, sb: 0.17, wet: 0, gain: 0.74, ember: 0, warp: 6, tone: 0.3 },
  gaol: { a: 'crypt', b: 'flag', sa: 0.13, sb: 0.17, wet: 0.1, gain: 1, ember: 0, warp: 2, tone: 0.9 },
  barrow: { a: 'crypt', b: 'crypt', sa: 0.115, sb: 0.15, wet: 0.24, gain: 0.98, ember: 0, warp: 5, tone: 0.8 },
  deep: { a: 'silt', b: 'mosaic', sa: 0.15, sb: 0.2, wet: 0, gain: 0.95, ember: 0, warp: 6, tone: 0.8 },
  sands: { a: 'sand', b: 'causeway', sa: 0.12, sb: 0.16, wet: 0, gain: 0.94, ember: 0, warp: 7, tone: 0.45 },
  keep: { a: 'flag', b: 'crypt', sa: 0.19, sb: 0.14, wet: 0.34, gain: 0.82, ember: 0, warp: 3, tone: 0.8 },
  arena: { a: 'sand', b: 'flag', sa: 0.29, sb: 0.2, wet: 0, gain: 0.6, ember: 0, warp: 0.5, tone: 1 },
  spire: { a: 'crimson', b: 'crimson', sa: 0.165, sb: 0.165, wet: 0.12, gain: 0.8, ember: 1, warp: 1.2, tone: 1 },
};

/** How far the edge of a path strays, which the grass has to follow. */
export const edgeWarp = (id: ZoneId) => (id === 'sky' || id === 'muster' ? 0 : FLOOR[id].warp);

/** Lays the zone's mask out for whatever has to know where its paths run. */
function layMask(zone: Zone) {
  const { mask, extent } = groundMask(zone);
  world.uMask.value?.dispose();
  world.uMask.value = mask;
  world.uMaskExt.value = extent;
  return extent;
}

/** Floors that hang in the air, with a well cut through wherever a stair goes down. */
function floors(zone: Zone) {
  return mergeGeometries(zone.floors!.map((f) => {
    const s = new THREE.Shape().absarc(f.x, -f.z, f.r + 0.35, 0, Math.PI * 2);
    for (const p of zone.portals) if (p.to === zone.id && !p.level && Math.hypot(p.x - f.x, p.z - f.z) < f.r) s.holes.push(new THREE.Path(WELL.map(([d, w]) => { const a = Math.atan2(p.z - f.z, p.x - f.x), c = Math.cos(a), n = Math.sin(a); return new THREE.Vector2(p.x + c * d - n * w, -(p.z + n * d + c * w)); })));
    s.holes.push(new THREE.Path().absarc(f.x, -f.z, shaft(zone, zone.floors!.indexOf(f)), 0, Math.PI * 2));
    return new THREE.ShapeGeometry(s, 72);
  }));
}
/** How wide the grating in the middle of a floor is. The last floor has the largest. */
export const shaft = (zone: Zone, floor: number) => (floor === zone.floors!.length - 1 ? 3.1 : 2.1);
const WELL = [[0.75, -1.15], [3.05, -1.15], [3.05, 1.15], [0.75, 1.15]];

/** Landing, bridge and hall of the Widow's Keep. Between them there is nothing to stand on. */
const DECKS = [[0, 46.6, 22.8, 17], [0, 14.1, 12.8, 48.2], [0, -32.9, 42, 46]];

export function ground(zone: Zone) {
  const extent = layMask(zone);
  if (zone.id === 'sky') return clouds();
  if (zone.id === 'muster') return clouds(STORM);
  const f = FLOOR[zone.id], A = surface(f.a), B = surface(f.b);
  const m = lit(new THREE.MeshStandardMaterial(), 'ground', {
    uniforms: { aA: { value: A.a }, aB: { value: A.b }, bA: { value: B.a }, bB: { value: B.b }, uS: { value: new THREE.Vector4(f.sa, f.sb, extent, f.wet) }, uEmber: { value: f.ember }, uGain: { value: f.gain }, uWarp: { value: f.warp }, uTone: { value: f.tone }, uOpen: { value: zone.id === 'sands' || zone.id === 'grove' ? 1 : 0 } },
    fPars: 'uniform sampler2D aA, aB, bA, bB, uMask;\nuniform vec4 uS;\nuniform float uEmber, uWarp, uGain, uTone, uOpen;\nvec4 gA, gB, gM; float gWet, gPool, gIce;',
    // The two materials meet stone by stone, wherever one stands taller than the other.
    map: `vec2 wp = vWorldP.xz; gM = texture2D(uMask, wp / uS.z + 0.5);
      gM.r = texture2D(uMask, (wp + (texture2D(uNoise, wp * 0.11).rg - 0.5) * uWarp) / uS.z + 0.5).r;
      vec4 mac = texture2D(uNoise, wp * 0.017), mid = texture2D(uNoise, wp * 0.083 + 0.31);
      vec4 a0 = texture2D(aA, wp * uS.x), b0 = texture2D(bA, wp * uS.y);
      float gk = smoothstep(0.42, 0.58, gM.r + (b0.a - a0.a) * 0.32 + (mid.r - 0.5) * 0.25);
      gA = mix(a0, b0, gk); gB = mix(texture2D(aB, wp * uS.x), texture2D(bB, wp * uS.y), gk);
      gA.rgb *= mix(1.0, mix(0.62, 1.34, gM.g) * mix(0.72, 1.28, mid.g) * mix(0.8, 1.2, mac.b), uTone);
      float low = mac.r * 0.75 + mid.r * 0.45 - gA.a * 0.42 + uS.w * 0.5;
      gWet = smoothstep(0.60, 0.95, low); gPool = smoothstep(0.78, 0.86, low) * step(0.2, uS.w);
      diffuseColor.rgb = gA.rgb * uGain * mix(1.0, 0.56, gWet) * mix(1.0, 0.7, gPool);
      // Lake ice: dark and deep in the middle, cracked white, dusted by the wind.
      gIce = 0.0;
      if (gM.a > 0.0 && uOpen > 0.5) {
        // Open water: damp sand at the rim, then clear shallows, then blue-green depth.
        float d = gM.a + (mid.r - 0.5) * 0.16 + sin(uTime * 0.7 + mid.g * 9.0) * 0.006, lap = smoothstep(0.50, 0.512, d); gWet = max(gWet, smoothstep(0.36, 0.49, d));
        diffuseColor.rgb = gA.rgb * uGain * mix(1.0, 0.50, gWet); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(0.55, 1.0, 0.95), vec3(0.012, 0.085, 0.090), smoothstep(0.51, 0.78, d)), lap);
        diffuseColor.rgb += vec3(0.30, 0.34, 0.30) * lap * smoothstep(0.53, 0.512, d) * smoothstep(0.35, 0.65, texture2D(uNoise, wp * 0.7 + uTime * 0.03).r); gPool = lap;
      } else if (gM.a > 0.0) {
        gIce = smoothstep(0.46, 0.54, gM.a + (mid.r - 0.5) * 0.35);
        vec2 cw = wp * 0.055 + (texture2D(uNoise, wp * 0.16).rg - 0.5) * 0.035; float cr = smoothstep(0.016, 0.002, abs(texture2D(uNoise, cw * 0.7).r - 0.5)) + 0.55 * smoothstep(0.022, 0.0, abs(texture2D(uNoise, cw * 1.9 + 0.4).g - 0.52)), dust = smoothstep(0.50, 0.72, texture2D(uNoise, wp * 0.036 + 0.2).r + (mid.b - 0.5) * 0.3);
        vec3 ice = mix(vec3(0.120, 0.215, 0.290), vec3(0.030, 0.085, 0.135), smoothstep(0.55, 1.0, gM.a)) + vec3(0.20, 0.28, 0.33) * min(cr, 1.0) * mix(0.12, 0.42, mac.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(ice, vec3(0.27, 0.32, 0.38), dust * 0.6), gIce); gIce *= 1.0 - dust * 0.8;
      }`,
    rough: 'float roughnessFactor = mix(mix(mix(gB.b, gB.b * 0.72, gWet), 0.09, gPool), 0.13, gIce);',
    metal: 'float metalnessFactor = 0.0;',
    normal: `{ vec2 q = (gB.xy * 2.0 - 1.0) * mix(1.0, 0.04, max(gPool, gIce * 0.95));
      vec2 rip = (texture2D(uNoise, wp * 0.55 + uTime * 0.021).rg - texture2D(uNoise, wp * 0.55 + vec2(0.03, 0.0) - uTime * 0.017).rg) * gPool * 0.16;
      normal = normalize((viewMatrix * vec4(normalize(vec3(q.x + rip.x, 1.0, q.y + rip.y)), 0.0)).xyz); }`,
    emissive: `if (uEmber > 0.0) {
        float heat = smoothstep(0.34, 0.02, gA.a) * smoothstep(0.42, 0.74, texture2D(uNoise, wp * 0.043 + vec2(uTime * 0.006, 0.0)).r + 0.16 * sin(uTime * 0.9 + wp.x * 0.35));
        totalEmissiveRadiance += mix(vec3(0.42, 0.03, 0.01), vec3(1.9, 0.36, 0.06), heat * heat) * heat;
      }
      // Single crystals of snow catch the moon as the view moves.
      if (uSnow > 0.0) {
        vec2 id = floor(wp * 22.0); float s = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
        float tw = sin(s * 900.0 + dot(cameraPosition.xz, vec2(1.3, 1.9)) + uTime * 0.6);
        totalEmissiveRadiance += vec3(0.8, 0.95, 1.15) * step(0.985, s) * pow(max(tw, 0.0), 12.0) * smoothstep(0.35, 0.1, length(fract(wp * 22.0) - 0.5)) * (1.0 - gk) * gM.b * 1.4;
      }`,
    ao: 'reflectedLight.indirectDiffuse *= gB.a * gM.b; reflectedLight.indirectSpecular *= mix(gB.a * gB.a, 0.8, gPool) * gM.b; reflectedLight.directDiffuse *= mix(0.55, 1.0, gB.a) * mix(0.45, 1.0, gM.b);',
  });
  const g = zone.id === 'keep' ? mergeGeometries(DECKS.map(([x, z, w, d]) => new THREE.PlaneGeometry(w, d).translate(x, -z, 0))) : zone.floors ? floors(zone) : zone.shape === 'circle' ? new THREE.CircleGeometry(zone.half + 1, 96) : new THREE.PlaneGeometry(zone.half * 2 + 60, zone.half * 2 + 60);
  const mesh = new THREE.Mesh(g.rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  // Drawn after everything standing on it, so hidden ground is never shaded.
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * The top of the weather: a sheet of cloud that heaps up, sinks and drifts, and thins out under the old roads.
 * One grid of points follows the hero in whole steps, so the heaps stay put while they walk.
 */
const FAIR = { y: -5.15, deep: ['0.006, 0.010, 0.050', '0.050, 0.045, 0.150'], lit: ['0.075, 0.075, 0.210', '0.460, 0.330, 0.370'], rim: '0.55, 0.28, 0.12', far: '0.050, 0.045, 0.145', bolts: 0.8, haste: 1 };
/** The same sheet over the Grey Muster: lower, darker, quicker and never quiet. */
const STORM: typeof FAIR = { y: -12.5, deep: ['0.008, 0.006, 0.022', '0.040, 0.030, 0.085'], lit: ['0.062, 0.050, 0.120', '0.250, 0.215, 0.370'], rim: '0.22, 0.17, 0.40', far: '0.038, 0.030, 0.082', bolts: 0.55, haste: 3.4 };
function clouds(o = FAIR) {
  const span = 88, n = 150, step = span / n;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world },
    vertexShader: `uniform sampler2D uNoise, uMask; uniform float uTime, uMaskExt; uniform vec3 uHero; varying vec3 vP, vN; varying float vH;
      float heap(vec2 w) { vec2 t = uTime * vec2(0.0016, 0.0009) * ${o.haste.toFixed(1)}; float a = texture2D(uNoise, w * 0.013 + t).r, b = texture2D(uNoise, w * 0.037 - t * 1.7).g, c = texture2D(uNoise, w * 0.093 + t * 2.6).b;
        // Folding the noise about its middle leaves round heaps with sharp creases between them, as cumulus has.
        float h = a * 1.05 + sqrt(abs(b * 2.0 - 1.0)) * 0.36 + sqrt(abs(c * 2.0 - 1.0)) * 0.13; h = smoothstep(0.42, 1.12, h); return h * (1.0 - 0.62 * texture2D(uMask, w / uMaskExt + 0.5).r); }
      void main() { vec2 w = position.xz + floor(uHero.xz / ${step.toFixed(4)} + 0.5) * ${step.toFixed(4)}; float e = 0.55, h = heap(w), k = 5.2;
        vH = h; vN = normalize(vec3((h - heap(w + vec2(e, 0.0))) * k / e, 1.0, (h - heap(w + vec2(0.0, e))) * k / e)); vP = vec3(w.x, ${o.y.toFixed(2)} + h * k, w.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `varying vec3 vP, vN; varying float vH; uniform sampler2D uNoise, uBounce; uniform float uTime, uBounceExt;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float puff(vec2 p) { vec2 d = vec2(texture2D(uNoise, p).r, texture2D(uNoise, p * 2.3 + 0.4).g) * 2.0 - 1.0; return dot(sqrt(sqrt(d * d + 0.006)), vec2(0.7, 0.3)); }
      void main() {
        vec2 w = vP.xz; vec2 u = w * 0.085 + uTime * 0.0025; float p0 = puff(u); vec2 q = vec2(p0 - puff(u + vec2(0.030, 0.0)), p0 - puff(u + vec2(0.0, 0.030))); vec3 N = normalize(vN + vec3(q.x, 0.0, q.y) * 0.9);
        float s = dot(N, normalize(vec3(-18.0, 26.0, 13.0))) * 0.5 + 0.5, wisp = texture2D(uNoise, w * 0.31 - uTime * 0.006).b, top = smoothstep(0.10, 0.95, vH + (wisp - 0.5) * 0.12 + (p0 - 0.45) * 0.42);
        vec3 deep = mix(vec3(${o.deep[0]}), vec3(${o.deep[1]}), smoothstep(0.0, 0.4, vH)), lit = mix(vec3(${o.lit[0]}), vec3(${o.lit[1]}), pow(s, 3.0));
        vec3 c = mix(deep, lit, top) + vec3(${o.rim}) * pow(s, 12.0) * top * 0.6;
        // Weather under the weather: a cell lights up from inside, twice, and goes dark again.
        for (int i = 0; i < 2; i++) { vec2 cell = floor(w / 17.0 + float(i) * 0.5), at = (cell + 0.5 - float(i) * 0.5) * 17.0; float beat = uTime * 0.37 + hash(cell) * 31.0, t = fract(beat), on = step(${o.bolts.toFixed(2)}, hash(cell + floor(beat)));
          float f = on * (exp(-t * 26.0) + 0.7 * exp(-abs(t - 0.11) * 60.0)); float r = max(0.0, 1.0 - dot(w - at, w - at) / 72.0); c += vec3(0.30, 0.34, 1.10) * f * r * r * (0.2 + 0.9 * (1.0 - top)); }
        c += texture2D(uBounce, w / uBounceExt + 0.5).rgb * 0.45 * top;
        float d = length(vP - cameraPosition); c = mix(c, vec3(${o.far}), smoothstep(26.0, 52.0, d) * 0.85);
        gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, span, n, n).rotateX(-Math.PI / 2), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/** Rippling water that mirrors the sky and the braziers. */
export function water(radius: number, inner: number) {
  const m = lit(new THREE.MeshStandardMaterial({ color: '#0a1a22' }), 'water', {
    rough: 'float roughnessFactor = 0.06;', metal: 'float metalnessFactor = 0.0;',
    normal: `{ vec2 w = vWorldP.xz; float t = uTime * 0.05;
      vec2 q = texture2D(uNoise, w * 0.30 + t).rg - texture2D(uNoise, w * 0.30 + vec2(0.02, 0.013) + t).rg + texture2D(uNoise, w * 0.61 - t * 1.4).gb - texture2D(uNoise, w * 0.61 + vec2(0.013, 0.02) - t * 1.4).gb;
      normal = normalize((viewMatrix * vec4(normalize(vec3(q.x * 1.6, 1.0, q.y * 1.6)), 0.0)).xyz); }`,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, radius, 40).rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  return mesh;
}

/** A rune circle burnt into the floor, with light running round it. */
export function sigil(size: number, color: string, strength: number) {
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...world, map: { value: tex.rune() }, c: { value: new THREE.Color(color).multiplyScalar(strength) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float uTime; uniform vec3 c; void main() { vec2 p = vUv - 0.5; float a = atan(p.y, p.x); float k = texture2D(map, vUv).a * (0.35 + 0.65 * smoothstep(-0.6, 1.0, sin(a * 2.0 - uTime * 0.7 + length(p) * 7.0)));
      gl_FragColor = vec4(c * k, 1.0);
#include <colorspace_fragment>
    }`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

const VERT_WORLD = 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

/** Knee-high mist, drifting. Follows the camera target, so one quad covers any zone. */
export function mist(color: string, density: number) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, c: { value: new THREE.Color(color) }, d: { value: density } },
    vertexShader: VERT_WORLD,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise, uBounce; uniform float uTime, uBounceExt, d; uniform vec3 c;
      void main() {
        vec2 w = vP.xz; float a = texture2D(uNoise, w * 0.021 + uTime * vec2(0.0042, 0.0019)).r, b = texture2D(uNoise, w * 0.052 - uTime * vec2(0.0051, -0.0033)).g;
        float k = smoothstep(0.42, 0.85, a * 0.62 + b * 0.5) * d;
        vec3 l = c + texture2D(uBounce, w / uBounceExt + 0.5).rgb * 0.10;
        gl_FragColor = vec4(l, k);
#include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), m);
  // Low enough that it only covers the soles: higher up it drew a hard line across boots and trunks.
  mesh.position.y = 0.04;
  mesh.renderOrder = 3;
  return mesh;
}

/** Falling snow in a box that travels with the hero. Every flake's path is worked out on the GPU. */
export function snowfall(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box + vec3(uTime * (0.9 + s * 0.8) + sin(uTime * (0.6 + s) + position.z * 40.0) * 0.45, -uTime * (1.15 + s * 1.1), uTime * 0.5 + cos(uTime * (0.5 + s) + position.x * 40.0) * 0.45);`,
    '0.035 + s * s * 0.055', '14.0', 'float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.72, 0.80, 0.92), smoothstep(0.5, 0.12, r) * vA);');
}
/** Dust that hangs in still air and only shows where light catches it. */
export function dust(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box + vec3(sin(uTime * 0.13 + s * 50.0) * 1.2, -uTime * (0.05 + s * 0.07), cos(uTime * 0.11 + position.x * 40.0) * 1.2); vS.x = s;`,
    '0.03 + s * s * 0.045', '9.0', 'float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(vec3(0.42, 0.34, 0.24), vec3(0.30, 0.42, 0.40), step(0.6, vS.x)), smoothstep(0.5, 0.0, r) * vA * 0.75);');
}
/** Fireflies: each one wanders its own small loop and blinks when it feels like it. */
export function fireflies(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box; p.y = 0.35 + position.y * 2.9 + sin(uTime * (0.5 + s * 0.6) + position.x * 40.0) * 0.4; p.xz += vec2(sin(uTime * (0.31 + s * 0.3) + position.z * 50.0), cos(uTime * (0.27 + s * 0.4) + position.y * 50.0)) * 1.5;
        vS = vec2(step(0.7, s), pow(max(0.0, sin(uTime * (0.7 + s * 1.3) + s * 80.0)), 3.0));`,
    '0.34', '34.0', 'float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(0.75, 1.0, 0.35), vec3(0.35, 1.0, 0.75), vS.x) * (smoothstep(0.24, 0.08, r) * 2.6 + pow(max(0.0, 1.0 - r), 3.0) * 0.55), 1.0) * vS.y * vA;', true);
}
/** Splinters of starlight sinking slowly through the thin air. */
export function stardust(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box + vec3(uTime * 0.35 + sin(uTime * 0.2 + s * 40.0), -uTime * (0.14 + s * 0.22), uTime * 0.18 + cos(uTime * 0.17 + position.x * 40.0));
        vS = vec2(s, 0.35 + 0.65 * pow(abs(sin(uTime * (0.8 + s) + s * 90.0)), 5.0));`,
    '0.16 + s * s * 0.12', '22.0', `vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float star = smoothstep(0.16, 0.0, q.x * q.y * 5.0 + max(q.x, q.y) * 0.14) * smoothstep(1.0, 0.2, length(q));
      gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.60), vec3(0.74, 0.70, 1.0), step(0.5, vS.x)) * star * vS.y * vA * 1.5, 1.0);`, true);
}
/** Bubbles, and the specks that drift down past them. */
export function bubbles(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3), up = step(0.45, s);
        vec3 p = position * box + vec3(sin(uTime * (0.7 + s) + position.z * 40.0) * 0.25, uTime * mix(-0.16, 0.7 + s * 0.6, up), cos(uTime * (0.6 + s) + position.x * 40.0) * 0.25); vS.x = up;`,
    'mix(0.03, 0.05 + s * s * 0.10, up)', '17.0', `float r = length(gl_PointCoord - 0.5), rim = smoothstep(0.26, 0.46, r) * smoothstep(0.5, 0.47, r), spark = smoothstep(0.13, 0.0, length(gl_PointCoord - vec2(0.34, 0.32)));
      gl_FragColor = vS.x > 0.5 ? vec4(vec3(0.62, 0.95, 0.92), (rim * 0.75 + spark + 0.07 * step(r, 0.47)) * vA) : vec4(vec3(0.45, 0.62, 0.50), smoothstep(0.5, 0.1, r) * vA * 0.7);`);
}
/** Strings of bubbles rising from fixed points on the sea bed. */
export function plumes(at: [number, number, number][], each: number) {
  const g = new THREE.BufferGeometry(), n = at.length * each, p = new Float32Array(n * 3), k = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { p.set(at[Math.floor(i / each)], i * 3); k.set([(i % each) / each + Math.random() * 0.04, Math.random()], i * 2); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aRise', new THREE.BufferAttribute(k, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world },
    vertexShader: `attribute vec2 aRise; uniform float uTime; varying float vA;
      void main() { float t = fract(aRise.x + uTime * 0.17); vec3 p = position + vec3(sin(t * 13.0 + aRise.y * 40.0) * 0.16 * (0.3 + t), t * 6.0, cos(t * 11.0 + aRise.y * 30.0) * 0.16 * (0.3 + t));
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp((0.05 + aRise.y * 0.09) * (0.6 + t) * 720.0 / -v.z, 2.0, 18.0); vA = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.7, t); }`,
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5), rim = smoothstep(0.24, 0.46, r) * smoothstep(0.5, 0.47, r), spark = smoothstep(0.13, 0.0, length(gl_PointCoord - vec2(0.34, 0.32)));
      gl_FragColor = vec4(vec3(0.66, 0.97, 0.94), (rim * 0.8 + spark + 0.08 * step(r, 0.47)) * vA);
#include <colorspace_fragment>
    }`, transparent: true, depthWrite: false,
  });
  const o = new THREE.Points(g, m); o.renderOrder = 5; o.frustumCulled = false;
  return o;
}
/** Grains torn off the crests and carried low across the ground. */
export function blownSand(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3), gust = 0.75 + 0.25 * sin(uTime * 0.4);
        vec3 p = position * box; p.y = fract(position.y * position.y) * 4.5 + 0.1 + sin(uTime * 1.7 + s * 40.0) * 0.12; p.xz += vec2(uTime * (6.0 + s * 4.0), uTime * -(2.2 + s * 1.5)); vS.x = gust;`,
    '0.26 + s * 0.2', '34.0', 'vec2 q = gl_PointCoord - 0.5; q = vec2(q.x * 0.94 + q.y * 0.34, q.y * 0.94 - q.x * 0.34); float k = smoothstep(0.5, 0.0, abs(q.x)) * smoothstep(0.035, 0.0, abs(q.y)); gl_FragColor = vec4(vec3(0.80, 0.66, 0.44), k * vA * vS.x * 0.6);');
}
/** Leaves tumbling on a light wind, turning over as they go. */
export function leaves(count: number) {
  return adrift(count, `float s = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box + vec3(uTime * (1.3 + s * 0.6) + sin(uTime * (0.9 + s) + position.z * 40.0) * 0.8, -uTime * (0.42 + s * 0.4), uTime * -0.7 + cos(uTime * (0.8 + s) + position.x * 40.0) * 0.8);
        vS = vec2(s, uTime * (1.4 + s * 2.0) + s * 60.0);`,
    '0.17 + s * 0.07', '28.0', `vec2 q = gl_PointCoord - 0.5; float a = vS.y; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q.y /= 0.22 + 0.62 * abs(cos(a * 1.7));
      float w = 0.20 * (1.0 - 4.0 * q.x * q.x); if (abs(q.y) > w || vA < 0.1) discard;
      vec3 c = mix(mix(vec3(0.17, 0.20, 0.05), vec3(0.42, 0.24, 0.06), smoothstep(0.3, 0.7, vS.x)), vec3(0.36, 0.09, 0.04), step(0.82, vS.x));
      gl_FragColor = vec4(c * (0.7 + 0.5 * abs(cos(a * 1.7))) * (0.75 + 0.25 * step(0.02, abs(q.y))), 1.0);`);
}
function adrift(count: number, path: string, size: string, most: string, paint: string, bright = false) {
  const g = new THREE.BufferGeometry(), at = new Float32Array(count * 3).map(() => Math.random());
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, c: { value: new THREE.Vector3() }, px: { value: 1 } },
    vertexShader: `uniform float uTime, px; uniform vec3 c; varying float vA; varying vec2 vS;
      void main() {
        vec3 box = vec3(34.0, 13.0, 34.0); vS = vec2(0.0); ${path}
        vec3 o = c - vec3(17.0, 0.0, 17.0); p = o + mod(p - o, box);
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp((${size}) * px / -v.z, 1.5, ${most});
        vA = (0.45 + 0.5 * s) * smoothstep(0.0, 0.7, p.y) * smoothstep(13.0, 11.0, p.y);
      }`,
    fragmentShader: `varying float vA; varying vec2 vS; void main() { ${paint}
#include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: bright ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 5;
  return p;
}

/** A loose flock crossing high overhead, now and then. Flight and wingbeat are worked out on the GPU. */
export function birds(count: number, color: string) {
  // Two long bones, a ragged trailing edge, and flight feathers that stand apart at the tip like fingers.
  const wing: number[][] = [[0, 0, 0.15], [0, 0, -0.17], [0.4, 0, 0.14], [0.4, 0, 0.14], [0, 0, -0.17], [0.36, 0, -0.16], [0.4, 0, 0.14], [0.36, 0, -0.16], [0.66, 0, 0.06]];
  for (let i = 0; i < 4; i++) { const x = 0.05 + i * 0.09; wing.push([x, 0, -0.12], [x + 0.045, 0, -0.27 + i * 0.012], [x + 0.09, 0, -0.12]); }
  for (let i = 0; i < 6; i++) { const k = i / 5, x = 0.38 + k * 0.26, z = -0.1 + k * 0.14, a = 0.35 + k * 1.05, l = 0.27 + Math.sin(k * 2.4) * 0.12; wing.push([x, 0, z - 0.03], [x + Math.sin(a) * l, 0, z - Math.cos(a) * l], [x + 0.02, 0, z + 0.035]); }
  const body: number[][] = [];
  const ring = [[0, 0.42], [0.022, 0.33], [0.06, 0.25], [0.045, 0.16], [0.075, 0.02], [0.05, -0.2], [0.035, -0.26]];
  for (let i = 0; i < ring.length - 1; i++) { const [a, za] = ring[i], [b, zb] = ring[i + 1]; body.push([-a, 0.01, za], [a, 0.01, za], [b, 0.01, zb], [-a, 0.01, za], [b, 0.01, zb], [-b, 0.01, zb]); }
  for (let i = -2; i <= 2; i++) body.push([i * 0.012 - 0.02, 0, -0.24], [i * 0.06, 0, -0.5 + Math.abs(i) * 0.025], [i * 0.012 + 0.02, 0, -0.24]);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...wing, ...wing.map(([x, y, z]) => [-x, y, z]), ...body].flat(), 3));
  g.setAttribute('aBird', new THREE.InstancedBufferAttribute(new Float32Array(count * 3).map(() => Math.random()), 3));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, c: { value: new THREE.Color(color) } },
    vertexShader: `attribute vec3 aBird; uniform float uTime; uniform vec3 uHero; varying float vLit;
      void main() {
        // One crossing takes a while, and the sky is empty in between.
        float pass = floor(uTime / 26.0), t = fract(uTime / 26.0) * 26.0, turn = fract(sin(pass * 12.9898) * 43758.5453) * 6.283;
        vec2 ahead = vec2(cos(turn), sin(turn)), side = vec2(-ahead.y, ahead.x);
        vec2 at = uHero.xz + ahead * ((t - 7.0) * 5.2 - aBird.x * 5.0) + side * ((aBird.y - 0.5) * 7.0 + sin(uTime * 0.5 + aBird.z * 6.0) * 0.8);
        // They beat their wings in bursts and glide between.
        float beat = sin(uTime * (8.5 + aBird.z * 2.5) + aBird.x * 30.0) * mix(0.18, 0.75, smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aBird.z * 20.0)));
        vec3 p = position * 0.52; p.y += abs(p.x) * beat;
        vLit = 0.75 + position.x * beat * 0.7 + max(0.0, abs(position.x) - 0.45) * 0.5 - step(position.y, 0.005) * step(abs(position.x), 0.13) * 0.2;
        vec2 w = at - side * p.x + ahead * p.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(w.x, p.y + 4.4 + aBird.y * 1.6, w.y, 1.0);
      }`,
    fragmentShader: `uniform vec3 c; varying float vLit; void main() { gl_FragColor = vec4(c * (0.7 + vLit * 1.3), 1.0);
#include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** The molten sea far beneath the Spire. */
export function lava() {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world },
    vertexShader: VERT_WORLD,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; uniform float uTime;
      void main() {
        vec2 w = vP.xz * 0.011; vec2 q = texture2D(uNoise, w * 0.7 + uTime * 0.0021).rg - 0.5;
        float a = texture2D(uNoise, w + q * 0.24 + uTime * 0.0016).b, b = texture2D(uNoise, w * 2.7 - q * 0.3 - uTime * 0.0027).b;
        float h = smoothstep(0.34, 0.82, a * 0.7 + b * 0.35);
        vec3 c = mix(vec3(0.020, 0.004, 0.004), vec3(0.75, 0.055, 0.012), h) + vec3(2.4, 0.75, 0.16) * pow(h, 7.0);
        gl_FragColor = vec4(c * smoothstep(110.0, 26.0, length(vP.xz - cameraPosition.xz)), 1.0);
#include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), m);
  mesh.position.y = -19;
  return mesh;
}

/** Real flames instead of round sprites: camera-facing sheets shaped by scrolling noise. */
export function flames(fires: Fire[], tint: string) {
  const g = new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0), n = fires.length * 2;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, hot: { value: new THREE.Color('#ffe2a0') } },
    vertexShader: `varying vec2 vUv; varying float vSeed; varying vec3 vCol;
      void main() {
        vUv = uv; vSeed = instanceMatrix[1][0]; vCol = instanceColor;
        vec3 o = instanceMatrix[3].xyz; vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * 0.6 + vec3(0.0, 0.8, 0.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(o + side * position.x * instanceMatrix[0][0] + up * position.y * instanceMatrix[1][1], 1.0);
      }`,
    fragmentShader: `varying vec2 vUv; varying float vSeed; varying vec3 vCol; uniform sampler2D uNoise; uniform float uTime; uniform vec3 hot;
      void main() {
        float y = vUv.y, x = vUv.x * 2.0 - 1.0, t = uTime * 0.62 + vSeed;
        float a = texture2D(uNoise, vec2(vUv.x * 0.34 + vSeed, y * 0.42 - t)).r, b = texture2D(uNoise, vec2(vUv.x * 0.7 - vSeed, y * 0.8 - t * 1.75)).g;
        x += (a - 0.5) * 1.5 * y + (b - 0.5) * 0.5 * y;
        float w = 0.60 * sqrt(max(0.0, 1.0 - y)) * smoothstep(-0.12, 0.16, y) + 0.02;
        float f = smoothstep(w, w * 0.12, abs(x)) * smoothstep(1.0, 0.25, y + (b - 0.5) * 0.9) * smoothstep(0.0, 0.05, y);
        vec3 c = mix(vCol * vec3(1.0, 0.42, 0.18), mix(vCol, hot, 0.45), smoothstep(0.2, 0.85, f)) * f * (1.1 + f * 3.2);
        gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(g, m, n), mat = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const f = fires[i >> 1], s = f.size, back = i & 1;
    mat.makeScale((back ? 0.62 : 0.46) * s, (back ? 1.35 : 1.75) * s, 1);
    mat.elements[4] = i * 0.37;
    mat.setPosition(f.x, f.y - 0.08 * s, f.z);
    mesh.setMatrixAt(i, mat);
    mesh.setColorAt(i, c.set(f.color ?? tint));
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Moon, broken cloud and stars. Only the title and hero screens look high enough to see it. */
export function sky(low: string, high: string, moon: string) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...world, a: { value: new THREE.Color(low) }, b: { value: new THREE.Color(high) }, c: { value: new THREE.Color(moon) } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `varying vec3 vD; uniform vec3 a, b, c; uniform sampler2D uNoise; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vD); float h = max(d.y, 0.0); vec2 q = d.xz / (h + 0.28);
        float n = texture2D(uNoise, q * 0.10 + uTime * 0.0009).r * 0.65 + texture2D(uNoise, q * 0.27 - uTime * 0.0013).g * 0.42, cloud = smoothstep(0.42, 0.78, n);
        vec3 col = mix(a, b, smoothstep(0.0, 0.5, h)); vec3 L = normalize(vec3(-0.80, 0.42, -0.38)); float s = dot(d, L);
        vec2 g = floor(q * 110.0); float st = hash(g); col += step(0.988, st) * smoothstep(0.16, 0.02, length(fract(q * 110.0) - 0.5)) * (st - 0.98) * 70.0 * (1.0 - cloud) * smoothstep(0.05, 0.3, h);
        vec3 pit = vec3(texture2D(uNoise, d.zy * 2.6).b);
        col += c * smoothstep(0.9975, 0.9981, s) * (0.65 + 0.7 * pit) * 2.0 * (1.0 - cloud * 0.8);
        col = mix(col, mix(a, c * 0.10, 0.4) + c * pow(max(s, 0.0), 24.0) * 0.45, cloud * smoothstep(0.02, 0.22, h) * 0.8);
        col += c * (pow(max(s, 0.0), 220.0) * 0.5 + pow(max(s, 0.0), 18.0) * 0.07);
        gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m);
  mesh.frustumCulled = false;
  // Pinned to the far plane and drawn last of the solid things, so only visible sky is shaded.
  mesh.renderOrder = 1;
  return mesh;
}

/** Soft dark discs under everyone's feet, drawn in one call. Cast shadows alone leave people floating. */
export class Contacts {
  mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  constructor(private max: number) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float r = length(vUv * 2.0 - 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, pow(max(0.0, 1.0 - r), 1.6) * 0.72); }',
      transparent: true, depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  begin() { this.n = 0; }
  put(x: number, z: number, size: number) {
    if (this.n >= this.max) return;
    this.m.makeScale(size, 1, size).setPosition(x, 0.025, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
}

