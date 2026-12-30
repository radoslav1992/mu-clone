import * as THREE from 'three';
import { FRAME, PEEK, lit, world, type Hooks } from './shading';

/**
 * Every surface in the world is a small GLSL recipe: a height field, then a colour, roughness and
 * cavity value that follow from it. The GPU renders each recipe once into two tiling textures:
 *   A: colour (rgb) and height (a)      B: normal.xy (rg), roughness (b), cavity (a)
 */

const LIB = `
varying vec2 vUv;
uniform float texel, depth;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Gradient noise that repeats every per cells, so textures tile.
float grad(vec2 i, vec2 f, vec2 per) { vec2 g = hash2(mod(i, per)) * 2.0 - 1.0; return dot(g, f); }
float noise(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 0.5 + 0.75 * mix(mix(grad(i, f, per), grad(i + vec2(1, 0), f - vec2(1, 0), per), u.x), mix(grad(i + vec2(0, 1), f - vec2(0, 1), per), grad(i + vec2(1, 1), f - vec2(1, 1), per), u.x), u.y);
}
float fbm(vec2 uv, float n) { float s = 0.0, a = 0.5; vec2 per = vec2(n), p = uv * n; for (int i = 0; i < 5; i++) { s += a * noise(p + float(i) * 11.0, per); p *= 2.0; per *= 2.0; a *= 0.5; } return s * 1.03; }
float fbm2(vec2 uv, vec2 n) { float s = 0.0, a = 0.5; vec2 per = n, p = uv * n; for (int i = 0; i < 4; i++) { s += a * noise(p + float(i) * 7.0, per); p *= 2.0; per *= 2.0; a *= 0.5; } return s * 1.06; }
float ridge(vec2 uv, vec2 n) { float s = 0.0, a = 0.5; vec2 per = n, p = uv * n; for (int i = 0; i < 4; i++) { s += a * (1.0 - abs(noise(p + float(i) * 5.0, per) * 2.0 - 1.0)); p *= 2.0; per *= 2.0; a *= 0.5; } return s; }
// x: distance to the nearest edge, y: distance to the centre, zw: two random values per cell.
vec4 cells(vec2 p, vec2 per, float jit) {
  vec2 n = floor(p), f = fract(p), mg, mr; float md = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + 0.5 + jit * (hash2(mod(n + g, per)) - 0.5) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float e = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + 0.5 + jit * (hash2(mod(n + g, per)) - 0.5) - f; vec2 d = r - mr; if (dot(d, d) > 1e-5) e = min(e, dot(0.5 * (mr + r), normalize(d))); }
  vec2 id = mod(n + mg, per);
  return vec4(e, sqrt(md), hash(id + 7.0), hash(id + 19.0));
}
// Courses of rectangular blocks. size is one block in the units edges are measured in.
vec4 blocks(vec2 p, vec2 per, vec2 size, float split) {
  float row = floor(p.y); p.x += 0.5 * mod(row, 2.0) + (hash(vec2(mod(row, per.y), 3.0)) - 0.5) * 0.3;
  vec2 id = mod(vec2(floor(p.x), row), per), f = fract(p);
  if (hash(id + 31.0) < split) { f.x *= 2.0; id.x += step(1.0, f.x) * 0.5; f.x = fract(f.x); size.x *= 0.5; }
  vec2 d = min(f, 1.0 - f) * size;
  float k = 0.045, e = min(d.x, d.y);
  e = min(e, length(max(vec2(k * 2.4) - d, 0.0)) > k * 2.4 ? 0.0 : k * 2.4 - length(max(vec2(k * 2.4) - d, 0.0)));
  return vec4(e, 0.0, hash(id + 7.0), hash(id + 19.0));
}
`;

interface Recipe { depth: number; size?: number; code: string }

/** Loose strokes scattered at random angles: x is height, y a random tone per blade. */
const BLADES = `
    vec2 blades(vec2 uv, float n, float seed) {
      vec2 p = uv * n, i = floor(p), f = fract(p), best = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(x, y), id = mod(i + g, vec2(n)), o = g + hash2(id + seed) - f; float a = hash(id + seed + 5.0) * 6.283; o = mat2(cos(a), -sin(a), sin(a), cos(a)) * o;
        float t = o.x / (0.45 + 0.5 * hash(id + seed + 8.0)); o.y += o.x * o.x * (hash(id + seed + 2.0) - 0.5) * 0.9;
        float k = smoothstep(0.13 * (1.0 - t * t), 0.0, abs(o.y)) * step(abs(t), 1.0) * (0.55 + 0.45 * hash(id + seed + 14.0)); if (k > best.x) best = vec2(k, hash(id + seed + 11.0));
      } return best; }`;

const RECIPES = {
  // River stones set by hand, no two alike, with trodden sand and moss in the gaps.
  cobble: { depth: 24, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 7.0, vec2(7)), noise(uv * 7.0 + 4.0, vec2(7))) - 0.5; vec4 c = cells(uv * 15.0 + w * 0.8, vec2(15), 0.62); c.x = min(c.x, 0.60 + 0.12 * c.z - c.y) + (fbm(uv, 26.0) - 0.5) * 0.09; return c; }
    float H(vec2 uv) { vec4 c = st(uv); float d = smoothstep(0.0, 0.30, c.x); return d * (2.0 - d) * (0.50 + 0.24 * c.z) + (fbm(uv, 34.0) - 0.5) * 0.24 + (fbm(uv, 9.0) - 0.5) * 0.18 + 0.08; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(-0.01, 0.05, s.x), n = fbm(uv, 10.0), g = fbm(uv, 38.0);
      vec3 stone = mix(vec3(0.135, 0.133, 0.127), vec3(0.222, 0.214, 0.198), s.w); stone = mix(stone, vec3(0.215, 0.176, 0.138), step(0.80, s.z) * 0.6); stone = mix(stone, vec3(0.140, 0.150, 0.160), step(s.z, 0.17) * 0.8);
      stone *= (0.62 + 0.76 * n) * (0.78 + 0.44 * g); stone *= 0.80 + 0.26 * smoothstep(0.03, 0.26, s.x);
      vec3 dirt = mix(vec3(0.098, 0.084, 0.064), vec3(0.072, 0.084, 0.042), smoothstep(0.46, 0.60, fbm(uv + 0.3, 5.0))) * (0.6 + 0.8 * g);
      c = mix(dirt, stone, k); r = mix(0.97, 0.70 + 0.22 * g, k); ao = mix(0.58, 1.0, smoothstep(-0.04, 0.16, s.x)); }` },
  // Broad paving slabs with chipped corners and hairline cracks.
  flag: { depth: 20, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 12.0, vec2(12)), noise(uv * 12.0 + 5.0, vec2(12))) - 0.5; return blocks(uv * vec2(5, 8) + w * 0.08, vec2(5, 8), vec2(1.6, 1.0), 0.4); }
    float crack(vec2 uv) { vec4 c = cells(uv * 6.0 + (fbm(uv, 14.0) - 0.5) * 1.1, vec2(6), 0.95); return smoothstep(0.014, 0.0, c.x) * step(0.72, c.z) * smoothstep(0.42, 0.62, fbm(uv + 0.2, 7.0)); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.012, 0.085, s.x + (fbm(uv, 30.0) - 0.5) * 0.05); return d * (0.66 + 0.16 * s.z) + (fbm(uv, 18.0) - 0.5) * 0.3 + (fbm(uv, 60.0) - 0.5) * 0.1 - crack(uv) * 0.3; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.015, 0.05, s.x), n = fbm(uv, 7.0), cr = crack(uv);
      vec3 stone = mix(vec3(0.170, 0.163, 0.155), vec3(0.272, 0.256, 0.234), s.w); stone *= 0.55 + 0.9 * n; stone *= 0.86 + 0.28 * fbm(uv, 44.0);
      vec3 dirt = mix(vec3(0.066, 0.056, 0.046), vec3(0.062, 0.074, 0.038), smoothstep(0.48, 0.6, fbm(uv + 0.6, 6.0)));
      c = mix(dirt, stone, k) * (1.0 - cr * 0.5); r = mix(0.95, 0.52 + 0.34 * fbm(uv, 16.0), k); ao = mix(0.35, 1.0, smoothstep(0.0, 0.1, s.x)) * (1.0 - cr * 0.5); }` },
  // Coursed ashlar for walls.
  brick: { depth: 22, size: 0.5, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 10.0, vec2(10)), noise(uv * 10.0 + 5.0, vec2(10))) - 0.5; return blocks(uv * vec2(3, 6) + w * 0.09, vec2(3, 6), vec2(2.0, 1.0), 0.3); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.02, 0.12, s.x + (fbm(uv, 22.0) - 0.5) * 0.07); return d * (0.5 + 0.36 * s.z) + (fbm(uv, 14.0) - 0.5) * 0.4 + (fbm(uv, 46.0) - 0.5) * 0.14; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.02, 0.07, s.x), n = fbm(uv, 6.0);
      vec3 stone = mix(vec3(0.225, 0.210, 0.195), vec3(0.385, 0.350, 0.305), s.w); stone = mix(stone, vec3(0.27, 0.228, 0.192), step(0.85, s.z) * 0.7);
      stone *= 0.5 + 1.0 * n; stone *= 0.8 + 0.4 * fbm2(uv, vec2(22.0, 5.0));
      c = mix(vec3(0.085, 0.074, 0.062), stone, k); r = mix(0.97, 0.72 + 0.2 * n, k); ao = mix(0.35, 1.0, smoothstep(0.0, 0.11, s.x)); }` },
  // Split slate, each course overlapping the one below.
  roof: { depth: 20, size: 0.5, code: `
    vec4 st(vec2 uv, out vec2 f) { vec2 p = uv * vec2(7, 9); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0) + (hash(vec2(mod(row, 9.0), 5.0)) - 0.5) * 0.25; vec2 id = mod(vec2(floor(p.x), row), vec2(7, 9)); f = fract(p); float j = hash(id + 3.0) * 0.16; f.y = f.y - j * step(0.0, f.y - j); return vec4(min(f.x, 1.0 - f.x), f.y, hash(id + 7.0), hash(id + 19.0)); }
    float H(vec2 uv) { vec2 f; vec4 s = st(uv, f); return (1.0 - f.y) * 0.66 * smoothstep(0.0, 0.05, s.x) * smoothstep(0.0, 0.04, f.y) + s.z * 0.18 + (fbm2(uv, vec2(26.0, 9.0)) - 0.5) * 0.3; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec2 f; vec4 s = st(uv, f); float n = fbm(uv, 8.0);
      vec3 t = mix(vec3(0.115, 0.080, 0.080), vec3(0.200, 0.128, 0.115), s.w); t = mix(t, vec3(0.10, 0.105, 0.125), step(0.72, s.z) * 0.8); t *= 0.55 + 0.9 * n;
      t = mix(t, vec3(0.075, 0.092, 0.040), smoothstep(0.56, 0.70, fbm(uv + 0.2, 5.0)) * 0.75);
      float e = smoothstep(0.0, 0.05, s.x) * smoothstep(0.0, 0.07, f.y); c = t * mix(0.22, 1.0, e); r = 0.62 + 0.28 * n; ao = mix(0.3, 1.0, e) * mix(0.55, 1.0, smoothstep(1.0, 0.62, f.y)); }` },
  // Sawn boards running along v.
  wood: { depth: 15, size: 0.5, code: `
    float grain(vec2 uv, float id) { float w = fbm2(uv + id * 0.37, vec2(6.0, 2.0)); return fbm2(vec2(uv.x + w * 0.05, uv.y) + id * 0.21, vec2(56.0, 3.0)); }
    vec3 st(vec2 uv) { float x = uv.x * 5.0; return vec3(min(fract(x), 1.0 - fract(x)), hash(vec2(floor(x), 2.0)), hash(vec2(floor(x), 9.0))); }
    float H(vec2 uv) { vec3 s = st(uv); return smoothstep(0.0, 0.045, s.x) * (0.62 + 0.2 * s.y) + (grain(uv, floor(uv.x * 5.0)) - 0.5) * 0.75; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec3 s = st(uv); float g = grain(uv, floor(uv.x * 5.0)), k = smoothstep(0.0, 0.03, s.x), n = fbm(uv, 5.0);
      vec3 w = mix(vec3(0.105, 0.064, 0.036), vec3(0.245, 0.158, 0.092), smoothstep(0.25, 0.75, g)); w *= 0.72 + 0.56 * s.z; w = mix(w, vec3(dot(w, vec3(0.4))) * vec3(1.05, 1.0, 0.95), 0.32 * n);
      c = w * mix(0.12, 1.0, k) * (0.62 + 0.76 * n); r = 0.72 + 0.2 * g; ao = mix(0.3, 1.0, smoothstep(0.0, 0.05, s.x)); }` },
  // Limewash over rubble, stained by rain.
  plaster: { depth: 9, size: 0.5, code: `
    float bare(vec2 uv) { return smoothstep(0.56, 0.63, fbm(uv, 4.0)); }
    float H(vec2 uv) { float b = bare(uv); vec4 s = cells(uv * 9.0, vec2(9), 0.8); return mix(0.7 + (fbm(uv, 16.0) - 0.5) * 0.5, smoothstep(0.02, 0.22, s.x) * 0.5, b); }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float b = bare(uv), n = fbm(uv, 7.0); vec4 s = cells(uv * 9.0, vec2(9), 0.8);
      vec3 p = mix(vec3(0.26, 0.225, 0.175), vec3(0.42, 0.375, 0.300), n) * (0.62 + 0.62 * fbm2(uv, vec2(18.0, 3.0)));
      c = mix(p, mix(vec3(0.06, 0.05, 0.042), vec3(0.20, 0.175, 0.150) * (0.7 + 0.5 * s.w), smoothstep(0.03, 0.1, s.x)), b); r = 0.9; ao = mix(1.0, mix(0.5, 0.9, smoothstep(0.0, 0.2, s.x)), b); }` },
  bark: { depth: 26, size: 0.5, code: `
    float H(vec2 uv) { float w = fbm2(uv, vec2(5.0, 3.0)) * 0.10; float a = ridge(vec2(uv.x + w, uv.y), vec2(11.0, 2.0)); return a * a * 1.0 + (fbm(uv, 28.0) - 0.5) * 0.3; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float k = smoothstep(0.2, 0.75, h), n = fbm(uv, 6.0); c = mix(vec3(0.030, 0.025, 0.022), vec3(0.175, 0.150, 0.125), k) * (0.6 + 0.8 * n);
      c = mix(c, vec3(0.115, 0.135, 0.090), smoothstep(0.58, 0.72, fbm(uv + 0.4, 7.0)) * k * 0.7); r = 0.92; ao = mix(0.3, 1.0, k); }` },
  // Fractured field stone with lichen.
  rock: { depth: 30, size: 0.5, code: `
    float H(vec2 uv) { float a = ridge(uv, vec2(3.0, 5.0)), b = fbm(uv, 7.0); vec4 s = cells(uv * 4.0 + (b - 0.5) * 1.4, vec2(4), 0.9); return a * 0.45 + b * 0.4 + smoothstep(0.0, 0.16, s.x) * 0.2 + (fbm(uv, 40.0) - 0.5) * 0.16; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 5.0), d = fbm(uv, 34.0); c = mix(vec3(0.120, 0.115, 0.110), vec3(0.310, 0.292, 0.265), smoothstep(0.35, 0.85, h)) * (0.65 + 0.7 * d);
      c = mix(c, vec3(0.200, 0.205, 0.130), smoothstep(0.55, 0.66, n) * 0.6); r = 0.84 + 0.12 * d; ao = mix(0.45, 1.0, smoothstep(0.25, 0.7, h)); }` },
  // Heath: matted dead grass, bare earth, fallen leaves.
  ash: { depth: 13, code: `${BLADES}
    float leaf(vec2 uv) { vec2 b = blades(uv, 17.0, 71.0); return smoothstep(0.1, 0.4, b.x) * step(0.74, b.y); }
    float H(vec2 uv) { return fbm(uv, 7.0) * 0.5 + max(blades(uv, 38.0, 1.0).x * 0.34, max(blades(uv, 30.0, 33.0).x * 0.42, blades(uv, 23.0, 57.0).x * 0.5)) + leaf(uv) * 0.1; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec2 a = blades(uv, 38.0, 1.0), b = blades(uv, 30.0, 33.0), d = blades(uv, 23.0, 57.0), m = d.x * 0.5 > max(a.x * 0.34, b.x * 0.42) ? d : b.x * 0.42 > a.x * 0.34 ? b : a; float n = fbm(uv, 6.0);
      vec3 soil = mix(vec3(0.030, 0.025, 0.020), vec3(0.090, 0.072, 0.052), fbm(uv, 30.0)), g = mix(vec3(0.062, 0.070, 0.034), vec3(0.200, 0.175, 0.105), m.y * 0.55 + n * 0.5);
      c = mix(soil, g, smoothstep(0.05, 0.5, m.x) * smoothstep(0.75, 0.5, fbm(uv + 0.7, 5.0))); c = mix(c, vec3(0.135, 0.072, 0.036) * (0.7 + 0.6 * n), leaf(uv) * 0.75);
      r = 0.94; ao = mix(0.4, 1.0, smoothstep(0.25, 0.7, h)); }` },
  // The soil and stubble under living grass. The blades themselves are real, see `lawn`.
  turf: { depth: 9, code: `${BLADES}
    float H(vec2 uv) { return fbm(uv, 7.0) * 0.6 + max(blades(uv, 44.0, 3.0).x * 0.30, blades(uv, 34.0, 21.0).x * 0.34) + (fbm(uv, 40.0) - 0.5) * 0.2; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec2 a = blades(uv, 44.0, 3.0), b = blades(uv, 34.0, 21.0), m = b.x > a.x ? b : a; float n = fbm(uv, 5.0), g = fbm(uv, 30.0);
      vec3 grass = mix(vec3(0.050, 0.080, 0.028), vec3(0.108, 0.142, 0.052), m.y * 0.45 + n * 0.55);
      c = mix(vec3(0.050, 0.066, 0.027) * (0.6 + 0.8 * g), grass, 0.35 + 0.65 * smoothstep(0.05, 0.5, m.x)); c = mix(c, vec3(0.150, 0.118, 0.078) * (0.6 + 0.8 * g), smoothstep(0.58, 0.72, fbm(uv + 0.7, 4.0)) * 0.75);
      r = 0.95; ao = mix(0.66, 1.0, smoothstep(0.2, 0.7, h)); }` },
  // Wind-packed snow: long low drifts, a rippled crust, a few buried stones.
  snow: { depth: 9, code: `
    float H(vec2 uv) { float w = fbm(uv, 4.0); return fbm(uv, 3.0) * 0.55 + ridge(vec2(uv.x + w * 0.10, uv.y * 1.0 + w * 0.05), vec2(5.0, 13.0)) * 0.17 + (fbm(uv, 48.0) - 0.5) * 0.12 + 0.12; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 6.0), f = fbm(uv, 40.0); c = mix(vec3(0.300, 0.365, 0.460), vec3(0.560, 0.605, 0.665), smoothstep(0.32, 0.72, h * 0.75 + n * 0.3)) * (0.9 + 0.2 * f);
      r = 0.80 + 0.12 * f; ao = mix(0.78, 1.0, smoothstep(0.3, 0.65, h)); }` },
  // A road through it: boot prints frozen into grey slush, with the earth showing.
  slush: { depth: 20, code: `
    float boot(vec2 uv) { vec2 p = uv * 13.0, i = floor(p), f = fract(p) - 0.5; vec2 o = (hash2(mod(i, 13.0)) - 0.5) * 0.4; float a = (hash(mod(i, 13.0) + 4.0) - 0.5) * 1.4; f -= o; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; return smoothstep(0.10, 0.02, length(vec2(f.x * 1.9, f.y)) - 0.20) * step(0.35, hash(mod(i, 13.0) + 9.0)); }
    float H(vec2 uv) { return fbm(uv, 6.0) * 0.6 + fbm(uv, 24.0) * 0.32 - boot(uv) * 0.17 + 0.12; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 7.0), f = fbm(uv, 34.0), b = boot(uv), mud = smoothstep(0.50, 0.64, n + (f - 0.5) * 0.35 + b * 0.10);
      c = mix(mix(vec3(0.225, 0.262, 0.318), vec3(0.420, 0.452, 0.495), h), mix(vec3(0.070, 0.058, 0.048), vec3(0.165, 0.140, 0.115), f), mud); r = mix(0.62, 0.86, mud); ao = mix(1.0, 0.62, b); }` },
  // Trodden earth: ruts, clods and half-buried stones.
  dirt: { depth: 20, code: `
    float peb(vec2 uv, float n, float keep, float sz, out float tone) { vec4 a = cells(uv * n, vec2(n), 0.8); tone = a.w; return smoothstep(sz, sz * 0.45, a.y + (fbm(uv, 26.0) - 0.5) * 0.35) * step(keep, a.z); }
    float H(vec2 uv) { float t; return fbm(uv, 6.0) * 0.55 + fbm(uv, 26.0) * 0.28 + peb(uv, 26.0, 0.66, 0.42, t) * 0.14 + peb(uv, 9.0, 0.80, 0.46, t) * 0.32; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 9.0), t, u, p = peb(uv, 26.0, 0.66, 0.42, t), b = peb(uv, 9.0, 0.80, 0.46, u); c = mix(vec3(0.066, 0.050, 0.037), vec3(0.185, 0.142, 0.102), n) * (0.6 + 0.8 * fbm(uv, 34.0));
      c = mix(c, mix(vec3(0.085, 0.076, 0.066), vec3(0.165, 0.150, 0.130), t), smoothstep(0.2, 0.5, p)); c = mix(c, mix(vec3(0.095, 0.089, 0.081), vec3(0.170, 0.160, 0.143), u) * (0.7 + 0.6 * fbm(uv, 20.0)), smoothstep(0.15, 0.4, b));
      r = 0.9 - 0.18 * smoothstep(0.2, 0.5, b); ao = 0.6 + 0.4 * smoothstep(0.3, 0.75, h); }` },
  // The floor of the crypt: big worn slabs, swept by centuries of feet, with bone dust in the joints.
  crypt: { depth: 20, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 9.0, vec2(9)), noise(uv * 9.0 + 5.0, vec2(9))) - 0.5; return blocks(uv * vec2(4, 6) + w * 0.16, vec2(4, 6), vec2(1.5, 1.0), 0.45); }
    float crack(vec2 uv) { vec4 c = cells(uv * 5.0 + (fbm(uv, 12.0) - 0.5) * 1.2, vec2(5), 0.95); return smoothstep(0.016, 0.0, c.x) * step(0.6, c.z) * smoothstep(0.4, 0.6, fbm(uv + 0.2, 6.0)); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.01, 0.10, s.x + (fbm(uv, 26.0) - 0.5) * 0.06); return d * (0.6 + 0.22 * s.z) + (fbm(uv, 15.0) - 0.5) * 0.34 + (fbm(uv, 52.0) - 0.5) * 0.1 - crack(uv) * 0.32; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.012, 0.05, s.x), n = fbm(uv, 6.0), g = fbm(uv, 40.0), cr = crack(uv);
      vec3 stone = mix(vec3(0.112, 0.116, 0.120), vec3(0.205, 0.198, 0.184), s.w); stone = mix(stone, vec3(0.150, 0.128, 0.102), step(0.8, s.z) * 0.6); stone *= (0.5 + 1.0 * n) * (0.84 + 0.32 * g);
      stone = mix(stone, vec3(0.070, 0.100, 0.074), smoothstep(0.55, 0.70, fbm(uv + 0.4, 5.0)) * 0.65);
      vec3 dust = mix(vec3(0.074, 0.068, 0.060), vec3(0.165, 0.152, 0.128), smoothstep(0.40, 0.65, fbm(uv + 0.1, 8.0)));
      float lie = smoothstep(0.50, 0.66, fbm(uv + 0.15, 7.0) + (g - 0.5) * 0.25 - s.x * 0.25);
      c = mix(dust, stone, k) * (1.0 - cr * 0.6); c = mix(c, dust, lie * 0.8); r = mix(0.95, 0.46 + 0.40 * g, k * (1.0 - lie)); ao = mix(mix(0.5, 1.0, smoothstep(0.0, 0.1, s.x)), 0.95, lie) * (1.0 - cr * 0.5); }` },
  // Sea bed: silt combed into ripples, broken shell, a little weed.
  silt: { depth: 12, code: `
    float bits(vec2 uv, out float tone) { vec4 a = cells(uv * 30.0, vec2(30), 0.85); tone = a.w; return smoothstep(0.24, 0.12, a.y + (fbm(uv, 30.0) - 0.5) * 0.4) * step(0.93, a.z); }
    float H(vec2 uv) { float w = fbm(uv, 4.0), t; return fbm(uv, 4.0) * 0.45 + (0.5 + 0.5 * sin((uv.y * 11.0 + w * 2.6 + sin(uv.x * 6.2832) * 0.35) * 6.2832)) * 0.17 * smoothstep(0.35, 0.6, fbm(uv + 0.3, 5.0)) + (fbm(uv, 46.0) - 0.5) * 0.16 + bits(uv, t) * 0.24 + 0.14; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 5.0), g = fbm(uv, 40.0), t, b = bits(uv, t); c = mix(vec3(0.082, 0.112, 0.100), vec3(0.205, 0.218, 0.172), h * 0.7 + n * 0.35) * (0.72 + 0.56 * g);
      c = mix(c, vec3(0.050, 0.105, 0.062), smoothstep(0.55, 0.70, fbm(uv + 0.6, 6.0)) * 0.7); c = mix(c, mix(vec3(0.27, 0.21, 0.17), vec3(0.33, 0.33, 0.28), t), b);
      r = 0.88; ao = mix(0.62, 1.0, smoothstep(0.25, 0.7, h)); }` },
  // Streets of the drowned city: rings of small tiles, half of them gone.
  mosaic: { depth: 16, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 8.0, vec2(8)), noise(uv * 8.0 + 5.0, vec2(8))) - 0.5; return blocks(uv * vec2(12, 16) + w * 0.12, vec2(12, 16), vec2(1.3, 1.0), 0.2); }
    float gone(vec2 uv) { return smoothstep(0.50, 0.60, fbm(uv + 0.2, 5.0) + (fbm(uv, 22.0) - 0.5) * 0.2); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.02, 0.12, s.x + (fbm(uv, 30.0) - 0.5) * 0.05); return mix(d * (0.6 + 0.14 * s.z), 0.42 + fbm(uv, 9.0) * 0.4, gone(uv)) + (fbm(uv, 40.0) - 0.5) * 0.12; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.02, 0.07, s.x), n = fbm(uv, 6.0), e = gone(uv); vec2 q = fract(uv * 2.0) - 0.5; float ring = step(0.5, fract(length(q) * 3.0));
      vec3 t = mix(vec3(0.200, 0.205, 0.175), vec3(0.060, 0.120, 0.135), ring); t = mix(t, vec3(0.20, 0.13, 0.07), step(0.88, s.z)); t *= (0.45 + 0.95 * n) * (0.82 + 0.36 * s.w);
      t = mix(t, vec3(0.052, 0.105, 0.068), smoothstep(0.50, 0.68, fbm(uv + 0.7, 7.0)) * 0.6); vec3 silt = mix(vec3(0.082, 0.112, 0.100), vec3(0.195, 0.208, 0.165), fbm(uv, 12.0));
      c = mix(mix(silt * 0.6, t, k), silt, e); r = mix(mix(0.9, 0.42 + 0.3 * n, k), 0.9, e); ao = mix(mix(0.5, 1.0, smoothstep(0.0, 0.1, s.x)), 0.95, e); }` },
  // Wind-combed sand: long ripples that split and join.
  sand: { depth: 13, code: `
    float rip(vec2 uv) { float w = fbm(uv, 3.0) * 1.7 + fbm(uv + 0.4, 7.0) * 0.5, x = fract(uv.y * 14.0 + w + sin(uv.x * 6.2832) * 0.3); return x < 0.68 ? x / 0.68 : (1.0 - x) / 0.32; }
    float H(vec2 uv) { float k = smoothstep(0.30, 0.55, fbm(uv + 0.5, 3.0)); return 0.30 + fbm(uv, 3.0) * 0.3 + rip(uv) * mix(0.10, 0.30, k) + (fbm(uv, 60.0) - 0.5) * 0.12; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 4.0), g = fbm(uv, 64.0), p = rip(uv); c = mix(vec3(0.215, 0.140, 0.072), vec3(0.385, 0.272, 0.152), h * 0.75 + n * 0.3) * (0.80 + 0.4 * g);
      c = mix(c, vec3(0.24, 0.15, 0.085), smoothstep(0.62, 0.74, fbm(uv, 34.0)) * 0.35); r = 0.90; ao = mix(0.70, 1.0, smoothstep(0.0, 0.5, p)); }` },
  // Blocks of the same sand, turned to stone and worn round by it.
  sandstone: { depth: 22, size: 0.5, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 8.0, vec2(8)), noise(uv * 8.0 + 5.0, vec2(8))) - 0.5; return blocks(uv * vec2(3, 5) + w * 0.08, vec2(3, 5), vec2(1.7, 1.0), 0.25); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.015, 0.14, s.x + (fbm(uv, 20.0) - 0.5) * 0.08); return d * (0.56 + 0.26 * s.z) + (fbm2(uv, vec2(3.0, 26.0)) - 0.5) * 0.28 + (fbm(uv, 12.0) - 0.5) * 0.26; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.015, 0.07, s.x), n = fbm(uv, 6.0), b = fbm2(uv, vec2(2.0, 18.0));
      vec3 stone = mix(vec3(0.275, 0.190, 0.112), vec3(0.420, 0.318, 0.200), s.w * 0.6 + b * 0.4); stone *= (0.58 + 0.8 * n) * (0.86 + 0.28 * fbm(uv, 40.0));
      c = mix(vec3(0.190, 0.126, 0.068), stone, k); r = 0.86 + 0.08 * n; ao = mix(0.62, 1.0, smoothstep(0.0, 0.12, s.x)); }` },
  // Palace marble: pale, veined with violet, and mended in places with gold.
  marble: { depth: 7, code: `
    float vein(vec2 uv, float n, float w) { vec2 q = uv + (vec2(fbm(uv, 4.0), fbm(uv + 0.37, 4.0)) - 0.5) * 0.34; return smoothstep(w, 0.0, abs(fbm(q, n) - 0.5)); }
    float H(vec2 uv) { return 0.62 + (fbm(uv, 7.0) - 0.5) * 0.16 - 0.16 * smoothstep(0.62, 0.72, fbm(uv, 15.0)) - 0.10 * vein(uv + 0.5, 3.0, 0.005); }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      float n = fbm(uv, 5.0), a = vein(uv, 4.0, 0.035), b = vein(uv + 0.2, 9.0, 0.02), g = vein(uv + 0.5, 3.0, 0.005);
      c = mix(vec3(0.420, 0.385, 0.415), vec3(0.560, 0.520, 0.500), n) * (0.92 + 0.16 * fbm(uv, 40.0)); c = mix(c, vec3(0.225, 0.190, 0.290), a * 0.6 + b * 0.25);
      c = mix(c, vec3(0.62, 0.40, 0.13), g * 0.9); r = mix(0.34 + 0.22 * n, 0.24, g); ao = mix(0.75, 1.0, smoothstep(0.35, 0.6, h)); }` },
  // A road under that sand, showing only where the wind has swept it.
  causeway: { depth: 15, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 9.0, vec2(9)), noise(uv * 9.0 + 5.0, vec2(9))) - 0.5; return blocks(uv * vec2(5, 7) + w * 0.14, vec2(5, 7), vec2(1.5, 1.0), 0.45); }
    float bury(vec2 uv, vec4 s) { return smoothstep(0.44, 0.60, fbm(uv + 0.2, 4.0) + (fbm(uv, 18.0) - 0.5) * 0.3 - min(s.x, 0.25) * 0.35 + (s.z - 0.5) * 0.12); }
    float H(vec2 uv) { vec4 s = st(uv); float d = smoothstep(0.015, 0.10, s.x + (fbm(uv, 24.0) - 0.5) * 0.07); return mix(d * (0.46 + 0.16 * s.z) + (fbm(uv, 14.0) - 0.5) * 0.2, 0.52 + (fbm(uv, 5.0) - 0.5) * 0.25, bury(uv, s)) + (fbm(uv, 58.0) - 0.5) * 0.1; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.015, 0.06, s.x), n = fbm(uv, 6.0), g = fbm(uv, 50.0), e = bury(uv, s); vec3 sand = mix(vec3(0.225, 0.148, 0.078), vec3(0.370, 0.262, 0.148), fbm(uv, 7.0)) * (0.8 + 0.4 * g);
      vec3 stone = mix(vec3(0.250, 0.190, 0.130), vec3(0.385, 0.312, 0.222), s.w) * (0.55 + 0.9 * n) * (0.85 + 0.3 * g); c = mix(mix(sand * 0.72, stone, k), sand, e); r = 0.88; ao = mix(mix(0.6, 1.0, smoothstep(0.0, 0.1, s.x)), 1.0, e); }` },
  // Obsidian slabs over a live furnace. Height drives the glow in the cracks.
  crimson: { depth: 24, code: `
    vec4 st(vec2 uv) { vec2 w = vec2(noise(uv * 7.0, vec2(7)), noise(uv * 7.0 + 5.0, vec2(7))) - 0.5; return cells(uv * 6.0 + w * 0.35, vec2(6), 0.72); }
    float fine(vec2 uv) { vec4 c = cells(uv * 15.0 + (fbm(uv, 20.0) - 0.5) * 0.9, vec2(15), 0.95); return smoothstep(0.03, 0.0, c.x) * step(0.66, c.z); }
    float H(vec2 uv) { vec4 s = st(uv); return smoothstep(0.02, 0.10, s.x) * (0.62 + 0.2 * s.z) + (ridge(uv, vec2(9.0)) - 0.5) * 0.24 + (fbm(uv, 40.0) - 0.5) * 0.12 - fine(uv) * 0.22; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) {
      vec4 s = st(uv); float k = smoothstep(0.015, 0.06, s.x), n = fbm(uv, 8.0); c = mix(vec3(0.062, 0.050, 0.052), vec3(0.128, 0.092, 0.090), s.w) * (0.5 + 1.0 * n);
      c = mix(vec3(0.05, 0.012, 0.008), c, k) * (1.0 - fine(uv) * 0.6); r = mix(0.95, 0.30 + 0.4 * fbm(uv, 18.0), k); ao = mix(0.35, 1.0, k); }` },
  // Wrought iron, bronze and other plain worked metal.
  iron: { depth: 7, size: 0.25, code: `
    float H(vec2 uv) { vec4 s = cells(uv * 9.0, vec2(9), 0.9); return 0.3 + s.y * 0.6 + (fbm(uv, 24.0) - 0.5) * 0.3; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) { float n = fbm(uv, 6.0), rust = smoothstep(0.55, 0.7, fbm(uv + 0.3, 9.0)); c = mix(vec3(0.33, 0.33, 0.35) * (0.55 + 0.75 * n), vec3(0.34, 0.20, 0.13), rust * 0.55); r = 0.42 + 0.3 * n + rust * 0.3; ao = 0.8 + 0.2 * h; }` },
  // Heavy woven cloth for banners, awnings and sacks.
  cloth: { depth: 8, size: 0.25, code: `
    float H(vec2 uv) { vec2 p = uv * 48.0; float o = step(0.5, fract((floor(p.x) + floor(p.y)) * 0.5)); return mix(abs(sin(p.x * 3.1416)), abs(sin(p.y * 3.1416)), o) * 0.4 + fbm(uv, 5.0) * 0.7; }
    void L(vec2 uv, float h, out vec3 c, out float r, out float ao) { c = vec3(0.34) * (0.55 + 0.9 * fbm(uv, 6.0)) * (0.8 + 0.3 * h); r = 0.95; ao = 1.0; }` },
} satisfies Record<string, Recipe>;
export type SurfaceId = keyof typeof RECIPES;

// ---------------------------------------------------------------- character materials

/** Layers of the texture array that characters sample. Stored as normal.xy, tone, roughness. */
export const enum Skin { cloth, plate, leather, flesh, bone, mail, hair, scale, etched, bark }
const LAYERS: [depth: number, code: string][] = [
  [10, `float H(vec2 uv) { vec2 p = uv * 40.0; float o = step(0.5, fract((floor(p.x) + floor(p.y)) * 0.5)); return mix(abs(sin(p.x * 3.1416)), abs(sin(p.y * 3.1416)), o) * 0.22 + fbm2(uv, vec2(7.0, 3.0)) * 0.9; }
    void L(vec2 uv, float h, out float t, out float r) { t = 0.55 + 0.75 * fbm(uv, 5.0) * (0.75 + 0.35 * h); r = 0.93; }`],
  [9, `float scr(vec2 uv, float s) { vec2 p = uv * 7.0 + vec2(fract(s * 0.618), fract(s * 0.377)); vec2 id = mod(floor(p), vec2(7)); vec2 f = fract(p) - 0.5; float a = hash(id + s) * 6.283; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; return smoothstep(0.012, 0.0, abs(f.y)) * smoothstep(0.42, 0.2, abs(f.x)) * step(0.35, hash(id + s + 4.0)); }
    float H(vec2 uv) { vec4 s = cells(uv * 10.0, vec2(10), 0.95); return 0.5 + s.y * 0.20 + (fbm(uv, 7.0) - 0.5) * 0.45 - (scr(uv, 1.0) + scr(uv, 23.0) + scr(uv, 57.0)) * 0.05; }
    void L(vec2 uv, float h, out float t, out float r) { float n = fbm(uv, 5.0), s = scr(uv, 1.0) + scr(uv, 23.0) + scr(uv, 57.0); t = 0.72 + 0.42 * n + s * 0.12; r = 0.27 + 0.3 * smoothstep(0.35, 0.72, fbm(uv + 0.4, 9.0)) - s * 0.1; }`],
  [15, `float H(vec2 uv) { vec4 s = cells(uv * 24.0 + (fbm(uv, 9.0) - 0.5) * 1.2, vec2(24), 0.9); return smoothstep(0.0, 0.2, s.x) * 0.35 + ridge(uv, vec2(4.0, 6.0)) * 0.5; }
    void L(vec2 uv, float h, out float t, out float r) { t = 0.45 + 0.6 * h + 0.35 * fbm(uv, 6.0); r = 0.62 + 0.2 * fbm(uv, 12.0); }`],
  [7, `float H(vec2 uv) { vec4 s = cells(uv * 40.0, vec2(40), 0.9); return smoothstep(0.0, 0.3, s.x) * 0.2 + fbm(uv, 6.0) * 0.8; }
    void L(vec2 uv, float h, out float t, out float r) { t = 0.74 + 0.46 * fbm(uv, 5.0); r = 0.56 + 0.12 * fbm(uv, 16.0); }`],
  [13, `float crk(vec2 uv) { vec4 c = cells(uv * vec2(5.0, 3.0) + (fbm(uv, 10.0) - 0.5) * 1.1, vec2(5, 3), 0.95); return smoothstep(0.03, 0.0, c.x) * step(0.4, c.z); }
    float H(vec2 uv) { return fbm2(uv, vec2(16.0, 4.0)) * 0.7 + (fbm(uv, 32.0) - 0.5) * 0.2 - crk(uv) * 0.3; }
    void L(vec2 uv, float h, out float t, out float r) { t = (0.42 + 0.95 * fbm(uv, 6.0)) * (1.0 - crk(uv) * 0.55); r = 0.74; }`],
  [30, `float ring(vec2 p) { return smoothstep(0.17, 0.05, abs(length(p) - 0.34)); }
    float H(vec2 uv) { vec2 p = uv * 20.0; vec2 a = fract(p) - 0.5, b = fract(p + 0.5) - 0.5; return max(ring(a), ring(b) * 0.85); }
    void L(vec2 uv, float h, out float t, out float r) { t = 0.22 + 0.95 * h; r = 0.42 + 0.2 * fbm(uv, 8.0); }`],
  [18, `float H(vec2 uv) { float w = fbm(uv, 4.0); return fbm2(vec2(uv.x + w * 0.1, uv.y), vec2(60.0, 3.0)); }
    void L(vec2 uv, float h, out float t, out float r) { t = 0.4 + 1.1 * h; r = 0.6; }`],
  [26, `vec3 sc(vec2 uv) { vec2 p = uv * vec2(12, 16); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); vec2 f = fract(p) - vec2(0.5, 0.0); vec2 id = mod(vec2(floor(p.x), row), vec2(12, 16)); float d = length(vec2(f.x, max(0.0, f.y - 0.45) * 0.9)); return vec3(smoothstep(0.52, 0.28, d) * (0.35 + 0.65 * f.y), hash(id), f.y); }
    float H(vec2 uv) { vec3 s = sc(uv); return s.x * 0.8 + s.y * 0.15 + fbm(uv, 20.0) * 0.12; }
    void L(vec2 uv, float h, out float t, out float r) { vec3 s = sc(uv); t = 0.38 + 0.75 * s.x + 0.25 * (s.y - 0.5); r = 0.4 + 0.3 * fbm(uv, 10.0); }`],
  // Plate with vines cut into it: spirals that turn by turns left and right, each with its leaves.
  [7, `float vine(vec2 uv) { vec2 p = uv * 6.0, id = floor(p), f = fract(p) - 0.5; float w = mod(id.x + id.y, 2.0) * 2.0 - 1.0, d = length(f) + 1e-4, a = atan(f.y * w, f.x), t = log(d * 2.0) * 0.62 + a / 6.2832, l = abs(fract(t) - 0.5), lf = smoothstep(0.24, 0.0, abs(fract(a * 0.95493 + log(d) * 2.2) - 0.5)) * smoothstep(0.10, 0.2, d) * smoothstep(0.5, 0.42, d); return max(smoothstep(0.16, 0.06, l) * smoothstep(0.05, 0.10, d) * smoothstep(0.53, 0.47, d), lf * 0.7 * step(0.12, l)) + smoothstep(0.055, 0.035, d); }
    float H(vec2 uv) { return 0.5 - vine(uv) * 0.16 + (fbm(uv, 7.0) - 0.5) * 0.3; }
    void L(vec2 uv, float h, out float t, out float r) { float v = vine(uv); t = 0.80 + 0.40 * fbm(uv, 5.0) - v * 0.42; r = 0.25 + 0.22 * smoothstep(0.35, 0.72, fbm(uv + 0.4, 9.0)) + v * 0.18; }`],
  // Old bark: long plates with deep cracks between them.
  [34, `float H(vec2 uv) { float w = fbm2(uv, vec2(5.0, 3.0)) * 0.10; float a = ridge(vec2(uv.x + w, uv.y), vec2(9.0, 2.0)); vec4 c = cells(vec2(uv.x + w, uv.y) * vec2(9.0, 3.0), vec2(9, 3), 0.8); return a * a * 0.8 + smoothstep(0.0, 0.12, c.x) * 0.35 + (fbm(uv, 28.0) - 0.5) * 0.25; }
    void L(vec2 uv, float h, out float t, out float r) { float k = smoothstep(0.25, 0.95, h); t = mix(0.16, 1.0, k) * (0.65 + 0.75 * fbm(uv, 6.0)); r = 0.92; }`],
];

// ---------------------------------------------------------------- rendering the recipes

let gpu: THREE.WebGLRenderer, small = false;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const stage = new THREE.Scene().add(quad);

function bake(target: THREE.WebGLRenderTarget, frag: string, depth: number, layer = 0, height: THREE.Texture | null = null) {
  const m = new THREE.ShaderMaterial({
    uniforms: { texel: { value: 1 / target.width }, depth: { value: depth }, hT: { value: height } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${LIB}\nuniform sampler2D hT;\n${frag.replace('void main()', `#define TALL(p) ${height ? 'texture2D(hT, p).r' : 'H(p)'}\nvoid main()`)}`, depthTest: false, depthWrite: false,
  });
  quad.material = m;
  gpu.setRenderTarget(target, layer);
  gpu.render(stage, cam);
  gpu.setRenderTarget(null);
  m.dispose();
}
const tiling = (srgb: boolean) => ({
  colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
  minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: small ? 2 : 4,
});
const NORMAL = 'float h = TALL(vUv); vec2 n = vec2(TALL(vUv - vec2(texel, 0)) - TALL(vUv + vec2(texel, 0)), TALL(vUv - vec2(0, texel)) - TALL(vUv + vec2(0, texel))) * depth; n = normalize(vec3(n, 1.0)).xy * 0.5 + 0.5;';

export interface Surface { a: THREE.Texture; b: THREE.Texture }
const surfaces = new Map<SurfaceId, Surface>();
export function surface(id: SurfaceId): Surface {
  let s = surfaces.get(id);
  if (!s) {
    const r: Recipe = RECIPES[id], size = (small ? 512 : 1024) * (r.size ?? 1);
    // Relief is written for 1024 texels, so smaller maps need proportionally less.
    const a = new THREE.WebGLRenderTarget(size, size, tiling(true)), b = new THREE.WebGLRenderTarget(size, size, tiling(false));
    // Relief costs the most to work out, so it is drawn once and the other two maps read it back.
    const deep = gpu.extensions.has('EXT_color_buffer_float') || gpu.extensions.has('EXT_color_buffer_half_float');
    const tall = deep ? new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }) : null, h = tall?.texture ?? null;
    if (tall) bake(tall, `${r.code}\nvoid main() { gl_FragColor = vec4(H(vUv)); }`, 0);
    bake(a, `${r.code}\nvoid main() { float h = TALL(vUv), r, ao; vec3 c; L(vUv, h, c, r, ao); gl_FragColor = vec4(c, clamp(h, 0.0, 1.0)); }`, 0, 0, h);
    bake(b, `${r.code}\nvoid main() { ${NORMAL} float r, ao; vec3 c; L(vUv, h, c, r, ao); gl_FragColor = vec4(n, r, ao); }`, r.depth * (size / 1024) * 0.32, 0, h);
    tall?.dispose();
    surfaces.set(id, (s = { a: a.texture, b: b.texture }));
  }
  return s;
}

let layers: THREE.Texture;
export const skinLayers = () => layers;
export const renderer = () => gpu;

/** Must run before anything is drawn: later materials pull their textures from here. */
export function initSurfaces(renderer: THREE.WebGLRenderer, low: boolean) {
  gpu = renderer;
  small = low;
  const n = new THREE.WebGLRenderTarget(256, 256, tiling(false));
  bake(n, 'void main() { gl_FragColor = vec4(fbm(vUv, 4.0), fbm(vUv + 0.37, 6.0), ridge(vUv, vec2(5.0)) * 0.9, noise(vUv * 9.0, vec2(9.0))); }', 0);
  world.uNoise.value = n.texture;
  const size = low ? 128 : 256, arr = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length, tiling(false));
  LAYERS.forEach(([depth, code], i) => bake(arr, `${code}\nvoid main() { ${NORMAL} float t, r; L(vUv, h, t, r); gl_FragColor = vec4(n, t * 0.7, r); }`, depth * (size / 1024), i));
  layers = arr.texture;
}

/** A lit scenery material: a surface tinted by vertex colour and, for instances, by instance colour. */
export function surfaceMaterial(id: SurfaceId, o: { gain?: number; metal?: number; relief?: number; wind?: boolean; tri?: number; side?: THREE.Side; vertexColors?: boolean } = {}) {
  const s = surface(id), tri = o.tri;
  const m = new THREE.MeshStandardMaterial({ vertexColors: o.vertexColors ?? true, side: o.side ?? THREE.FrontSide, color: new THREE.Color().setScalar(o.gain ?? 1) });
  // Every surface runs the same program, so only its textures and these numbers differ.
  // Boxes carry UVs in metres. Boulders have none, so they project the texture from their dominant side.
  const hooks: Hooks = {
    uniforms: { sA: { value: s.a }, sB: { value: s.b }, sK: { value: new THREE.Vector3(o.metal ?? 0, o.relief ?? 1, tri ?? 0) } },
    vPars: `varying vec2 vSuv;${tri ? 'varying vec3 vTri; varying vec3 vTriN;' : ''}\nuniform float uTime; uniform vec3 sK;`,
    vBegin: `vSuv = uv;${tri ? `
      #ifdef USE_INSTANCING
        vTri = (instanceMatrix * vec4(position, 1.0)).xyz * sK.z; vTriN = mat3(instanceMatrix) * normal;
      #else
        vTri = position * sK.z; vTriN = normal;
      #endif` : ''}`,
    fPars: `uniform sampler2D sA, sB; uniform vec3 sK, uHero;\nvarying vec2 vSuv;${tri ? 'varying vec3 vTri; varying vec3 vTriN;' : ''}\nvec4 sN;\n${FRAME}`,
    map: `${tri ? 'vec3 tw = abs(vTriN); vec2 suv = tw.y > max(tw.x, tw.z) ? vTri.xz : tw.x > tw.z ? vTri.zy : vTri.xy;' : 'vec2 suv = vSuv;'}
      #ifdef USE_FOG
        ${PEEK}
      #endif
      vec4 sC = texture2D(sA, suv); sN = texture2D(sB, suv); diffuseColor.rgb *= sC.rgb;`,
    // Snow settles on whatever faces the sky, and drifts up against whatever stands on the ground.
    rough: `float snow = 0.0;
      #ifdef USE_FOG
        if (uSnow > 0.0) {
          float lie = dot(normalize(vNormal), viewMatrix[1].xyz) + (texture2D(uNoise, vWorldP.xz * 0.31 + vWorldP.y * 0.17).r - 0.5) * 0.7 + (sC.a - 0.5) * 0.25 + 0.62 * exp(-max(vWorldP.y, 0.0) * 11.0);
          snow = uSnow * smoothstep(0.42, 0.66, lie);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.375, 0.435), snow);
        }
      #endif
      float roughnessFactor = mix(sN.b, 0.86, snow);`,
    metal: 'float metalnessFactor = sK.x * (1.0 - snow);',
    normal: `{ vec2 q = (sN.xy * 2.0 - 1.0) * sK.y * (1.0 - snow * 0.75); normal = normalize(surfaceFrame(-vViewPosition, normal, suv) * vec3(q, 1.0)); }`,
    ao: `{ float cav = mix(sN.a, 1.0, snow * 0.7);
      #ifdef USE_FOG
        cav *= 1.0 - 0.45 * exp(-max(vWorldP.y, 0.0) * 1.9);
      #endif
      reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= cav; reflectedLight.directDiffuse *= mix(0.6, 1.0, cav); }`,
  };
  return lit(m, `surface${tri ? 1 : 0}`, hooks);
}
