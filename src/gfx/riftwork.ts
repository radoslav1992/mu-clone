import * as THREE from 'three';
import { chamferBox } from './kit';
import { PI, along, belt, cape, head, human, lathe, robeSkin, shell, type Look } from './parts';
import { B, P, RigBuilder, type PartOpts } from './rig';
import { Clay, blade, drape, plate, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';

/** What comes out of the crucible, what goes into it, and the two who keep it. */
export const RIFT_LOOK = 10;
const o = { slot: 1 }, GLOW = '#14b89c', DARK = '#3b4150', EDGE = '#a9b8c4', BRASS = '#b98f52';
const iron: PartOpts = { c: DARK, metal: 0.95, layer: Skin.plate, ...o }, trim: PartOpts = { c: BRASS, metal: 0.95, layer: Skin.plate, ...o };
const light = (glow = 1): PartOpts => ({ c: GLOW, glow: glow * 0.62, layer: Skin.bone, ...o });

/** A flat shape with a ground edge, drawn as (along the haft, out from it) and laid in the plane of the blade. */
export function ground(draw: (s: THREE.Shape) => void, hole: THREE.Path | null, thick: number, bevel: number) {
  const s = new THREE.Shape();
  draw(s);
  if (hole) s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: thick * 0.3, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -thick * 0.15).rotateY(-PI / 2);
}

/** Riftmaw Axe: two jaws of iron closed on a splinter that will not be held. */
export function riftAxe(r: RigBuilder) {
  r.add(tube([along(-0.5), along(-0.1, 0, -0.01), along(0.5, 0, 0.012), along(1.36)], [0.021, 0.024, 0.024, 0.03], { seg: 8, steps: 16 }), B.main, { ...iron, c: '#2c3039' });
  r.add(tube([along(-0.28), along(0.16)], [0.027, 0.029, 0.027], { seg: 8, steps: 4 }), B.main, { c: '#2a1c16', layer: Skin.leather, ...o });
  for (const z of [-0.47, -0.29, 0.17, 0.5, 0.78]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.066, 0.066, 0.11] });
  r.add(P.gem, B.main, { ...light(), at: along(-0.57), scale: [0.05, 0.06, 0.15] });
  const eye = new THREE.Path(); eye.absellipse(1.12, 0.215, 0.115, 0.082, 0, PI * 2, true, 0);
  // The great jaw. Its lower horn drops like a beard, the upper one reaches past the haft.
  r.add(ground((s) => { s.moveTo(1.33, 0.02); s.quadraticCurveTo(1.36, 0.2, 1.62, 0.42); s.quadraticCurveTo(1.34, 0.475, 1.17, 0.535); s.quadraticCurveTo(0.92, 0.53, 0.62, 0.5); s.quadraticCurveTo(0.80, 0.37, 0.83, 0.25); s.quadraticCurveTo(0.86, 0.12, 0.92, 0.02); s.closePath(); }, eye, 0.062, 0.05), B.main, { ...iron, c: EDGE, at: along(0) });
  r.add(ground((s) => { s.moveTo(1.31, 0.0); s.quadraticCurveTo(1.33, 0.14, 1.45, 0.27); s.quadraticCurveTo(1.18, 0.40, 0.86, 0.33); s.quadraticCurveTo(0.90, 0.16, 0.94, 0.0); s.closePath(); }, eye, 0.088, 0.016), B.main, { ...iron, at: along(0) });
  // The beak behind it.
  r.add(ground((s) => { s.moveTo(1.27, 0.0); s.quadraticCurveTo(1.28, -0.14, 1.36, -0.23); s.quadraticCurveTo(1.12, -0.20, 0.93, -0.36); s.quadraticCurveTo(0.95, -0.12, 0.98, 0.0); s.closePath(); }, null, 0.06, 0.034), B.main, { ...iron, c: EDGE, at: along(0) });
  r.add(blade([[0, 0.034, 0.024], [0.07, 0.056, 0.02], [0.2, 0.034, 0.013], [0.36, 0.002, 0.002]]), B.main, { ...iron, c: EDGE, at: along(1.34) });
  r.add(P.ball, B.main, { ...trim, at: along(1.12), scale: [0.1, 0.1, 0.34] });
  // Teeth around the eye, and the splinter floating between them.
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a); for (const x of [-0.036, 0.036]) r.add(tube([along(1.12 + c * 0.122, x, 0.215 + s * 0.088), along(1.12 + c * 0.066, x * 0.4, 0.215 + s * 0.046)], [0.014, 0.001], { seg: 5, steps: 2 }), B.main, { ...trim, c: '#d8cbb0' }); }
  r.add(P.gem, B.main, { ...light(1.5), at: along(1.12, 0, 0.215), rot: [0.5, 0, 0], scale: [0.075, 0.07, 0.15] });
  // Cracks run from the eye to the edge and out of it.
  for (const x of [-0.045, 0.045]) for (const [a, b, c] of [[[1.22, 0.26], [1.30, 0.32], [1.37, 0.35]], [[1.14, 0.31], [1.17, 0.40], [1.12, 0.47]], [[1.01, 0.26], [0.93, 0.33], [0.80, 0.41]], [[1.12, -0.04], [1.10, -0.13], [1.05, -0.2]]]) r.add(tube([along(a[0], x, a[1]), along(b[0], x * 0.8, b[1]), along(c[0], x * 0.45, c[1])], [0.009, 0.008, 0.001], { seg: 5, steps: 6 }), B.main, light(1.3));
  for (const [z, y, l] of [[0.72, 0.2, 0.09], [1.52, 0.2, 0.08], [1.46, -0.16, 0.07], [0.86, -0.2, 0.06]]) r.add(P.gem, B.main, { ...light(), at: along(z, 0, y), rot: [0.6 - y, 0, 0], scale: [l * 0.3, l * 0.36, l] });
}

/** Riftcoil Staff: two strands of iron that wind around each other and open into a coil. */
export function riftStaff(r: RigBuilder) {
  r.add(tube([along(-0.88), along(0, 0, 0), along(0.72)], [0.014, 0.02, 0.022], { seg: 8, steps: 8 }), B.main, { ...iron, c: '#242832' });
  for (const s of [0, PI]) r.add(tube(Array.from({ length: 30 }, (_, i): V3 => { const t = i / 29, a = s + t * 15, q = 0.024 + t * t * 0.022; return along(-0.8 + t * 1.6, Math.cos(a) * q, Math.sin(a) * q); }), [0.006, 0.0145, 0.0165], { seg: 6, steps: 90 }), B.main, s ? trim : iron);
  r.add(tube([along(-0.12), along(0.12)], [0.036, 0.036], { seg: 9, steps: 3 }), B.main, { c: '#2a1c16', layer: Skin.leather, ...o });
  for (const z of [-0.84, -0.13, 0.13, 0.78]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.085, 0.085, 0.12] });
  r.add(P.gem, B.main, { ...light(), at: along(-0.93), scale: [0.045, 0.045, 0.13] });
  // The coil: one long horn that turns inward around the light.
  const at = (a: number, q: number, x = 0): V3 => along(1.2 + Math.cos(a) * q, x, Math.sin(a) * q), coil = Array.from({ length: 26 }, (_, i): V3 => { const t = i / 25; return at(PI - t * 9.2, 0.335 - t * 0.2, Math.sin(t * 9.2) * 0.02); });
  r.add(tube(coil, [0.03, 0.036, 0.03, 0.021, 0.003], { seg: 8, steps: 74, squash: 0.75 }), B.main, iron);
  r.add(tube(coil.slice(0, 20).map(([x, y, z], i): V3 => [x + (i % 2 ? 0.012 : -0.012), y, z]), [0.012, 0.009, 0.003], { seg: 5, steps: 56 }), B.main, light(0.8));
  for (let i = 0; i < 9; i++) { const a = PI - 0.4 - i * 0.62, q = 0.33 - i * 0.012, l = 0.13 - (i % 2) * 0.05; r.add(tube([at(a, q), at(a - 0.1, q + l * 0.6), at(a - 0.28, q + l)], [0.022, 0.013, 0.001], { seg: 5, steps: 6, squash: 0.7 }), B.main, i % 3 === 1 ? trim : iron); }
  r.add(P.gem, B.main, { ...light(1.6), at: along(1.2), scale: [0.09, 0.09, 0.2] }).add(P.gem, B.main, { c: '#9ff5e4', glow: 1, layer: Skin.bone, at: along(1.2), rot: [0.8, 0, 0], scale: [0.05, 0.05, 0.13], ...o });
  for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.4; r.add(P.gem, B.main, { ...light(1.2), at: at(a, 0.47 + (i % 2) * 0.05, i % 2 ? 0.03 : -0.03), rot: [-a, 0, 0], scale: [0.024, 0.032, 0.1 - (i % 2) * 0.03] }); }
}

/** Riftbough Bow: grown and forged at once, broken in the middle, and held together by the break. */
export function riftBow(r: RigBuilder) {
  const p = (z: number, y: number, x = 0): V3 => [0.39 + x, 0.86 + y, 0.04 + z], R = 0.9;
  for (const s of [-1, 1]) {
    r.add(tube([p(s * 0.07, -0.05), p(s * 0.2, -0.13), p(s * 0.42, -0.12), p(s * 0.66, -0.01), p(s * R, 0.17), p(s * 1.02, 0.12), p(s * 1.05, 0.03)], [0.022, 0.034, 0.029, 0.024, 0.017, 0.011, 0.002], { seg: 8, steps: 26, squash: 1.35 }), B.off, iron);
    // A second branch leaves the limb and comes back to it.
    r.add(tube([p(s * 0.12, -0.07, 0.01), p(s * 0.3, -0.21), p(s * 0.52, -0.22), p(s * 0.72, -0.09), p(s * 0.86, 0.12)], [0.014, 0.019, 0.016, 0.012, 0.004], { seg: 7, steps: 20 }), B.off, trim);
    for (const [z, y, dz, dy, w] of [[0.3, -0.19, 0.1, -0.13, 0.017], [0.5, -0.21, 0.13, -0.11, 0.016], [0.66, -0.13, 0.15, -0.09, 0.014], [0.8, 0.04, 0.15, -0.07, 0.013]]) r.add(tube([p(s * z, y), p(s * (z + dz * 0.45), y + dy * 0.75), p(s * (z + dz), y + dy)], [w, w * 0.7, 0.001], { seg: 5, steps: 7, squash: 1.5 }), B.off, iron);
    for (const [z, y, l] of [[0.25, -0.155, 0.15], [0.43, -0.165, 0.2], [0.6, -0.1, 0.15]]) r.add(P.gem, B.off, { ...light(1.2), at: p(s * z, y), rot: [s * 0.35, 0, 0], scale: [0.03, 0.045, l] });
    for (const z of [0.17, 0.74]) r.add(P.ring, B.off, { ...trim, at: p(s * z, z < 0.5 ? -0.115 : 0.045), rot: [z < 0.5 ? s * 0.4 : -s * 0.65, 0, 0], scale: [0.09 - z * 0.03, 0.1 - z * 0.03, 0.14] });
  }
  r.add(P.gem, B.off, { ...light(1.6), at: p(0, -0.045), scale: [0.055, 0.06, 0.24] });
  for (const s of [-1, 1]) for (const x of [-1, 1]) r.add(tube([p(s * 0.1, -0.05, x * 0.02), p(s * 0.04, -0.05, x * 0.045), p(-s * 0.03, -0.05, x * 0.03)], [0.018, 0.013, 0.002], { seg: 5, steps: 6 }), B.off, iron);
  r.add(tube([p(-R, 0.17), p(R, 0.17)], [0.004], { seg: 4, steps: 1 }), B.off, { c: GLOW, glow: 0.9, ...o });
}

// ---------------------------------------------------------------- small things

/** Fruit that ripened next to a rift, and the feather a storm leaves behind. */
export function growthGeometry(id: string, hue: string) {
  const r = new RigBuilder(), dark = `#${new THREE.Color(hue).multiplyScalar(0.42).getHexString()}`, skin = { c: hue, glow: 0.07, layer: Skin.bone }, wood = { c: '#5a4230', layer: Skin.leather };
  const leaf = (x: number, y: number, l: number, w: number, a: number, c = '#5f8f3c', tip = 0.35) => r.add(blade([[0, w * 0.12, 0.012], [l * 0.4, w, 0.014], [l * 0.75, w * 0.62, 0.01], [l, 0.002, 0.003]], tip).rotateX(-PI / 2).rotateY(PI / 2).rotateZ(a), B.torso, { c, layer: Skin.leather, at: [x, y, 0.02] });
  /** Cracks full of light that run down the skin from the stem. `q` gives the radius at a height. */
  const veins = (n: number, y0: number, y1: number, q: (y: number) => number, w = 0.013) => { for (let i = 0; i < n; i++) { const a0 = (i / n) * PI * 2 + 0.3; r.add(tube(Array.from({ length: 7 }, (_, j): V3 => { const t = j / 6, y = y0 + (y1 - y0) * t * (i % 2 ? 0.72 : 1), a = a0 + Math.sin(j * 1.9 + i * 2.2) * 0.17, d = q(y) + 0.004; return [Math.sin(a) * d, y, Math.cos(a) * d]; }), [w, w * 0.9, 0.001], { seg: 5, steps: 16 }), B.torso, { c: hue === '#f0b43c' ? '#fff2b0' : hue, glow: 1, layer: Skin.bone }); } };
  if (id === 'feather_storm') {
    const line = (t: number): V3 => [Math.sin(t * 1.7 - 0.5) * 0.15 - 0.04, -0.72 + t * 1.5, Math.sin(t * PI) * 0.06];
    r.add(tube(Array.from({ length: 9 }, (_, i) => line(i / 8)), [0.02, 0.017, 0.011, 0.002], { seg: 6, steps: 22 }), B.torso, { c: '#f2ead8', layer: Skin.bone });
    // Two hundred barbs would be a real feather. Fifty-odd broad ones read the same from here.
    for (const s of [-1, 1]) for (let i = 0; i < 27; i++) {
      const t = 0.2 + (i / 26) * 0.79, [x, y, z] = line(t), wide = (s > 0 ? 0.23 : 0.15) * Math.sin(Math.min(1, (t - 0.14) * 1.35) * PI * 0.86 + 0.16) ** 0.7 * (i % 9 === 5 ? 0.62 : 1), up = 0.13 + t * 0.12;
      r.add(tube([[x, y, z], [x + s * wide * 0.6, y + up * 0.45, z - 0.015], [x + s * wide, y + up, z - 0.05]], [0.02, 0.026, 0.004], { seg: 4, steps: 5, squash: 0.28 }), B.torso, { c: t > 0.78 ? '#4aa8ff' : t < 0.32 ? '#f4f8ff' : i % 5 === 3 ? '#8fcaf2' : '#d8ecfb', glow: t > 0.78 ? 0.3 : 0.04, layer: Skin.leather });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const [x, y, z] = line(0.14 + i * 0.022); r.add(tube([[x, y, z], [x + s * 0.09, y - 0.02 + i * 0.012, z + 0.02], [x + s * 0.13, y - 0.07 + i * 0.02, z + 0.03]], [0.008, 0.008, 0.001], { seg: 4, steps: 6 }), B.torso, { c: '#ffffff', layer: Skin.cloth }); }
    // A bolt that never went out.
    r.add(tube([line(0.42), [0.13, 0.12, 0.05], [0.02, 0.24, 0.06], [0.17, 0.42, 0.04], [0.09, 0.52, 0.03], [0.19, 0.74, 0.0]], [0.004, 0.012, 0.01, 0.011, 0.001], { seg: 4, steps: 5 }), B.torso, { c: '#e8fbff', glow: 1.6, layer: Skin.bone });
  } else if (id === 'fruit_str') {
    // A fig in a coat of bark plates, with a coal inside.
    const q = (y: number) => 0.37 * Math.sin(Math.min(1, Math.max(0, (y + 0.42) / 0.86)) ** 0.62 * PI) ** 0.75 + 0.02;
    r.add(lathe([[0, -0.4], [0.2, -0.37], [0.34, -0.22], [0.36, -0.06], [0.28, 0.12], [0.15, 0.28], [0.075, 0.38], [0.05, 0.42]], 22), B.torso, { c: hue, glow: 0.8, layer: Skin.bone, scale: 0.955 });
    for (let k = 0; k < 4; k++) { const n = [9, 9, 7, 5][k], y0 = [-0.33, -0.14, 0.05, 0.21][k], h = [0.2, 0.2, 0.17, 0.16][k]; for (let i = 0; i < n; i++) { const a = ((i + (k % 2) * 0.5) / n) * PI * 2, w = (PI / n) * 0.88; r.add(plate([[y0, q(y0) * 0.99, q(y0) * 0.99], [y0 + h * 0.5, q(y0 + h * 0.5) + 0.018, q(y0 + h * 0.5) + 0.018], [y0 + h, q(y0 + h) * 0.97, q(y0 + h) * 0.97]], a - w, a + w, { seg: 5, sub: 2, thick: 0.03 }).parts, B.torso, { c: (i + k) % 3 ? '#6a3a30' : '#824a38', layer: Skin.leather }); } }
    r.add(tube([[0, 0.38, 0], [0.02, 0.52, 0], [0.1, 0.62, 0]], [0.05, 0.036, 0.042], { seg: 7, steps: 8 }), B.torso, wood); leaf(0.03, 0.5, 0.42, 0.13, -1.15, '#6a7a34');
  } else if (id === 'fruit_agi') {
    // A plum with leaves that beat like wings.
    r.add(new THREE.SphereGeometry(0.35, 26, 20), B.torso, { ...skin, at: [0, -0.12, 0], scale: [0.92, 1.06, 0.92] });
    r.add(tube(Array.from({ length: 9 }, (_, i): V3 => { const a = 0.12 + (i / 8) * 2.7; return [Math.sin(a) * 0.09, -0.12 + Math.cos(a) * 0.372, Math.sin(a) * 0.318]; }), [0.004, 0.017, 0.004], { seg: 6, steps: 20 }), B.torso, { c: dark, layer: Skin.bone });
    veins(5, 0.2, -0.34, (y) => 0.322 * Math.sqrt(Math.max(0, 1 - ((y + 0.12) / 0.371) ** 2)), 0.01);
    r.add(tube([[0, 0.2, 0], [0, 0.34, 0.01], [-0.04, 0.5, 0]], [0.026, 0.021, 0.028], { seg: 6, steps: 8 }), B.torso, wood);
    for (const s of [-1, 1]) for (const [a, l, w] of [[0.95, 0.5, 0.1], [1.35, 0.4, 0.085], [1.75, 0.28, 0.065]]) leaf(s * 0.02, 0.27, l, w, -s * a, a < 1 ? '#b8f08a' : a < 1.5 ? '#8fd060' : '#6aa844');
  } else if (id === 'fruit_vit') {
    // An apple whose root still beats: gold, with a red heart showing where a bite would be.
    r.add(lathe([[0, -0.3], [0.09, -0.38], [0.2, -0.36], [0.33, -0.22], [0.395, 0], [0.36, 0.2], [0.24, 0.31], [0.11, 0.3], [0, 0.2]], 28), B.torso, skin);
    r.add(P.ball, B.torso, { c: '#e0301c', glow: 0.75, layer: Skin.bone, at: [-0.075, 0.03, 0.335], rot: [0, 0, 0.55], scale: [0.18, 0.25, 0.13] }).add(P.ball, B.torso, { c: '#e0301c', glow: 0.75, layer: Skin.bone, at: [0.075, 0.03, 0.335], rot: [0, 0, -0.55], scale: [0.18, 0.25, 0.13] });
    for (const s of [-1, 1]) for (const [y, x, e] of [[0.08, 0.3, 0.16], [-0.06, 0.29, -0.12], [0.16, 0.16, 0.27]]) r.add(tube([[s * 0.1, y * 0.6, 0.38], [s * (0.1 + x) * 0.6, (y + e) * 0.6, 0.345], [s * x, e, 0.235]], [0.016, 0.012, 0.002], { seg: 5, steps: 8 }), B.torso, { c: '#ff6a3a', glow: 0.7, layer: Skin.bone });
    r.add(tube([[0, 0.2, 0], [0.01, 0.38, 0], [0.08, 0.54, 0]], [0.026, 0.024, 0.034], { seg: 7, steps: 8 }), B.torso, wood); leaf(0.04, 0.42, 0.42, 0.12, -1.2, '#7aa03c'); leaf(0.01, 0.38, 0.26, 0.08, 1.15, '#5f8630');
  } else {
    // A pear with the moon caught on its stem.
    const pts: [number, number][] = [[0, -0.42], [0.18, -0.4], [0.32, -0.27], [0.335, -0.1], [0.25, 0.08], [0.165, 0.22], [0.13, 0.32], [0.07, 0.39], [0, 0.4]];
    r.add(lathe(pts, 26), B.torso, skin); veins(6, 0.3, -0.34, (y) => { const i = pts.findIndex(([, h]) => h > y), [a, b] = pts[i - 1], [c, d] = pts[i]; return a + (c - a) * ((y - b) / (d - b)); });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = -0.28 + (i % 4) * 0.11, d = 0.325 - Math.max(0, y + 0.1) * 0.7; r.add(P.gem, B.torso, { c: '#eaf2ff', glow: 1.1, layer: Skin.bone, at: [Math.sin(a) * d, y, Math.cos(a) * d], scale: 0.035 }); }
    r.add(tube([[0, 0.36, 0], [-0.01, 0.48, 0], [0.05, 0.6, 0]], [0.024, 0.02, 0.026], { seg: 6, steps: 8 }), B.torso, wood);
    r.add(tube(Array.from({ length: 13 }, (_, k): V3 => { const a = -0.4 + ((k / 12) * 2 - 1) * 1.95; return [0.26 + Math.cos(a) * 0.17, 0.52 + Math.sin(a) * 0.17, 0]; }), [0.002, 0.026, 0.038, 0.026, 0.002], { seg: 7, steps: 26 }), B.torso, { c: '#dfe8ff', glow: 0.55, metal: 0.4, layer: Skin.plate });
  }
  return r.build();
}

// ---------------------------------------------------------------- the keepers

/** Goggles, worn on the brow or over the eyes. */
function goggles(r: RigBuilder, y: number, z: number, tilt: number) {
  const brass = { c: '#c89a50', metal: 0.95, layer: Skin.plate };
  for (const s of [-1, 1]) {
    r.add(new THREE.CylinderGeometry(0.029, 0.033, 0.034, 16, 1, true).rotateX(PI / 2), B.head, { ...brass, at: [s * 0.035, y, z], rot: [tilt, s * 0.22, 0] }).add(new THREE.TorusGeometry(0.03, 0.006, 6, 18), B.head, { ...brass, at: [s * 0.036, y, z + 0.018], rot: [tilt, s * 0.22, 0] });
    r.add(P.ball, B.head, { c: GLOW, glow: 0.7, layer: Skin.bone, at: [s * 0.035, y, z + 0.006], rot: [tilt, s * 0.22, 0], scale: [0.05, 0.05, 0.018] });
    r.add(tube([[s * 0.062, y, z - 0.01], [s * 0.096, y + 0.004, 0.02], [s * 0.08, y + 0.008, -0.09]], [0.009], { seg: 5, steps: 8, squash: 0.4 }), B.head, { c: '#3a281b', layer: Skin.leather });
  }
  r.add(tube([[-0.012, y, z + 0.004], [0.012, y, z + 0.004]], [0.008], { seg: 5, steps: 1 }), B.head, brass);
}

/** Ossian Quill in Haven and Isolde Fenwick in Elmhallow: alchemists, burnt at the cuffs, with a still on their backs. */
export function keeper(r: RigBuilder, elder: boolean) {
  const coat = elder ? '#3e3a55' : '#2f5550', lining = elder ? '#8a4a2c' : '#c8a45a', hide = { c: '#5c3c26', layer: Skin.leather }, brass = { c: '#c89a50', metal: 0.95, layer: Skin.plate }, copper = { c: '#c87a48', metal: 0.95, layer: Skin.plate };
  const cloth: ClayOpts = { c: coat, layer: Skin.cloth }, apron: Look = { ...hide, trim: BRASS }, boot: ClayOpts = { c: '#2c2019', layer: Skin.leather };
  human(r, { torso: cloth, arm: cloth, fore: { c: '#4a3120', layer: Skin.leather }, hand: { c: '#4a3120', layer: Skin.leather }, leg: { c: '#2f2a2c' }, shin: boot, foot: boot, bulk: elder ? 1.0 : 0.88, waist: elder ? 1.04 : 0.88 });
  r.add(skirt([[0.24, 0.34, 0.33, -0.05], [0.55, 0.27, 0.25, -0.02], [0.84, 0.205, 0.178], [1.1, 0.165, 0.136]], 9, 0.1, 0.55), B.skirt, { c: coat, skin: robeSkin });
  shell(r, B.torso, [[1.03, 0.172, 0.147], [1.2, 0.186, 0.162, 0.004], [1.36, 0.174, 0.168, 0.006], [1.45, 0.12, 0.142, 0.012]], -1.05, 1.05, apron, { inner: true, rim: 0.006, seg: 14 });
  shell(r, B.skirt, [[0.36, 0.222, 0.225, 0.03], [0.72, 0.2, 0.198, 0.014], [1.03, 0.174, 0.152]], -1.0, 1.0, { ...apron, skin: robeSkin }, { inner: true, seg: 14 });
  // Glass in the loops of a bandolier, a different brew in each.
  r.add(tube([[-0.15, 1.46, 0.09], [-0.03, 1.32, 0.185], [0.1, 1.17, 0.18], [0.17, 1.06, 0.1]], [0.026], { seg: 6, steps: 14, squash: 0.35 }), B.torso, { c: '#33231a', layer: Skin.leather });
  [['#ff8a3a', -0.095, 1.405, 0.155], [GLOW, -0.028, 1.32, 0.2], ['#9a6aff', 0.04, 1.238, 0.203], ['#8ee04a', 0.105, 1.158, 0.187]].forEach(([c, x, y, z]) => { r.add(P.ball, B.torso, { c: c as string, glow: 0.55, layer: Skin.bone, at: [x as number, y as number, z as number], scale: [0.045, 0.062, 0.036] }).add(P.cyl, B.torso, { ...brass, at: [x as number, (y as number) + 0.038, z as number], scale: [0.02, 0.025, 0.02] }); });
  belt(r, 0.178, 0.152, BRASS, 1.03);
  shell(r, B.foreL, [[0.93, 0.056, 0.058, 0.006, 0.386], [1.0, 0.07, 0.072, 0.004, 0.382], [1.1, 0.072, 0.076, 0, 0.376]], -PI, PI, { c: '#4a3120', layer: Skin.leather, trim: BRASS }, { seg: 14, sub: 1 }, true);
  // The still: a copper belly, a swan's neck over the shoulder, and a gauge.
  r.add(P.ball, B.torso, { ...copper, at: [0, 1.26, -0.31], scale: [0.29, 0.33, 0.27] }).add(P.cyl, B.torso, { ...copper, at: [0, 1.45, -0.31], scale: [0.13, 0.1, 0.13] });
  for (const [y, q] of [[1.26, 0.146], [1.16, 0.127], [1.36, 0.123]]) r.add(new THREE.TorusGeometry(q, 0.009, 6, 28).rotateX(PI / 2), B.torso, { ...brass, at: [0, y, -0.31] });
  r.add(tube([[0, 1.48, -0.31], [0.0, 1.66, -0.31], [0.12, 1.7, -0.25], [0.21, 1.58, -0.17], [0.215, 1.36, -0.2]], [0.042, 0.03, 0.024, 0.02, 0.016], { seg: 8, steps: 24 }), B.torso, copper);
  r.add(P.cyl, B.torso, { ...brass, at: [0.2, 1.24, -0.22], scale: [0.09, 0.14, 0.09] }).add(P.cyl, B.torso, { c: GLOW, glow: 0.8, layer: Skin.bone, at: [0.2, 1.33, -0.22], scale: [0.07, 0.06, 0.07] });
  r.add(new THREE.TorusGeometry(0.04, 0.01, 6, 20), B.torso, { ...brass, at: [-0.08, 1.31, -0.435], rot: [0, 0.3, 0] }).add(P.ball, B.torso, { c: '#f2ead8', layer: Skin.bone, at: [-0.08, 1.31, -0.43], rot: [0, 0.3, 0], scale: [0.07, 0.07, 0.015] });
  if (elder) {
    head(r, { skin: '#b78d72', hair: '#cfc8bc', beard: 0.2 });
    goggles(r, 1.783, 0.098, 0);
    // A hood, up against the sparks.
    const c = new Clay(0.0165, { ...cloth, k: 0.04 });
    c.ball(B.head, [0, 1.822, -0.036], [0.117, 0.126, 0.13]).limb(B.head, [0, 1.7, -0.06], [0, 1.5, -0.08], 0.112, 0.15).limb(B.head, [0, 1.9, -0.06], [0, 1.86, -0.2], 0.06, 0.02);
    c.ball(B.head, [0, 1.762, 0.09], [0.086, 0.118, 0.13], { mode: 'cut', k: 0.018 }).limb(B.head, [0, 1.74, 0], [0, 1.48, 0.06], 0.082, 0.1, { mode: 'cut', k: 0.018 });
    r.clay(c);
  } else {
    head(r, { skin: '#d2a78c', hair: '#6a2f1c', soft: true });
    goggles(r, 1.862, 0.074, -0.5);
    r.add(P.ball, B.head, { c: '#6a2f1c', layer: Skin.hair, at: [0, 1.86, -0.14], scale: [0.125, 0.12, 0.11] }).add(tube([[-0.09, 1.9, -0.14], [0.09, 1.82, -0.145]], [0.005], { seg: 5, steps: 1 }), B.head, brass);
    for (const s of [-1, 1]) r.add(tube([[s * 0.076, 1.82, 0.045], [s * 0.093, 1.75, 0.05], [s * 0.08, 1.67, 0.055]], [0.012, 0.01, 0.002], { seg: 5, steps: 8 }), B.head, { c: '#6a2f1c', layer: Skin.hair });
    cape(r, '#7a4a2c', { w0: 0.36, w1: 0.44, len: 0.42, trim: BRASS, z: -0.1 });
  }
  r.add(skirt([[1.4, 0.21, 0.165, -0.012], [1.48, 0.17, 0.135, -0.008], [1.56, 0.1, 0.09]], 8, 0.05), B.torso, { c: lining });
  r.add(drape(0.1, 0.12, 0.5, -0.12, { folds: 1, cols: 5, wrap: 0 }), B.skirt, { c: '#c4b898', at: [0.12, 1.0, 0.17], skin: robeSkin });
  // Long tongs, with a splinter in their jaws.
  const steel = { c: '#8a8e9a', metal: 0.95, layer: Skin.plate };
  for (const s of [-1, 1]) r.add(tube([along(-0.34, 0, s * 0.05), along(-0.05, 0, s * 0.022), along(0.28), along(0.46, 0, -s * 0.06), along(0.62, 0, -s * 0.03)], [0.013, 0.013, 0.013, 0.012, 0.008], { seg: 6, steps: 18 }), B.main, steel).add(new THREE.TorusGeometry(0.03, 0.009, 6, 16).rotateY(PI / 2), B.main, { ...steel, at: along(-0.36, 0, s * 0.06) });
  r.add(P.ball, B.main, { ...brass, at: along(0.28), scale: 0.045 }).add(P.gem, B.main, { c: GLOW, glow: 1.6, layer: Skin.bone, at: along(0.68), scale: [0.07, 0.08, 0.2] }).add(chamferBox(0.05, 0.05, 0.02, 0.008), B.main, { ...brass, at: along(0.1) });
}
