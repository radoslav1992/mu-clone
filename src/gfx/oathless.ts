import * as THREE from 'three';
import { chamferBox } from './kit';
import { PI, along, cape, lathe, shell } from './parts';
import { ground } from './riftwork';
import { B, P, RigBuilder, type Bones, type PartOpts, type Weights } from './rig';
import { blade, drape, skirt, tube, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { Figure, Page } from './figures';
import { RAD, bump, lerp, over, sheet, through, type Surf } from './forge';
import { baldric, bell, collar, hood, mantlet } from './tailor';
import { girdle, gorget, proud, skirtOf, spaulders, type Hand } from './armoury';
import { bootTop, bracer, cloth, fleshOf, frontOf, harness, hide, mail, metal, person, smith } from './folk';
import { slices } from './helms';

/**
 * The garrison of the Widow's Keep, which let its lord die and has stood guard over his sword ever since,
 * the two who open the way to a timed fight, and what the crucible needs to make a ticket.
 */
const IRON = '#6a7484', SILVER = '#c0cde0', NIGHT = '#40567f', PALE = '#6c98ff';
const steel = (c: string, metal = 0.92): PartOpts => ({ c, metal, layer: Skin.plate });

/** A coat of arms over the armour: chest and back, then cloth to the knee. A second colour splits it down the middle. */
export function tabard(r: RigBuilder, f: Figure, c: string, trim: string, o: { len?: number; half?: string; tatter?: number; badge?: boolean; h?: Hand; off?: number } = {}) {
  const hip = f.bones[B.legL][2], sh = f.bones[B.armL][2], low = hip + 0.05 - (o.len ?? 0.6), y0 = hip + 0.06, t0 = f.t('torso', y0), t1 = f.t('torso', sh + 0.055), h = o.h ?? null, wide = through([0, 74], [0.4, 74], [0.68, 58], [1, 40]);
  const cz = f.seg.torso.a[2], w = new THREE.Vector3(), skin: Weights = (x, y) => { const k = (1 - THREE.MathUtils.smoothstep(y, low, hip)) * 0.55, l = THREE.MathUtils.smoothstep(x, -0.12, 0.12); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };
  const seam = f.at('torso', t0, 0, (h ? proud(f, h, t0, 0) : 0.012) + (o.off ?? 0.008), 1, w).z - cz;
  for (const back of [false, true]) {
    const s = back ? -1 : 1, off = (t: number, a: number) => (h && !back ? proud(f, h, t, a) : 0.014) + (o.off ?? 0.008) + 0.0035 * Math.cos(a * 13 + t * 6);
    const chest = (u0: number, u1: number, hue: string) => sheet(r, B.torso, (u, v, e, q) => { const g = lerp(u0, u1, u), a = g * wide(v) * RAD, t = lerp(t0, t1, v) + (back ? 0 : 0.05 * bump(g, 0.42) * v); return f.at('torso', t, back ? Math.PI + a : a, off(t, a) + e, 0.95, q); }, { c: hue, trim, layer: Skin.cloth }, { nu: 14, nv: 12, th: 0.004, band: 0.010, lip: 0.0015, edges: [0, 1, 1] });
    const z0 = back ? f.radius('torso', t0, Math.PI, 1) + 0.036 : seam, x0 = f.radius('torso', t0, PI / 2, 1);
    const fall = (u0: number, u1: number, hue: string) => sheet(r, B.skirt, (u, v, e, q) => {
      const g = lerp(u0, u1, u), k = 1 - v, x = g * lerp(x0 * 0.94, x0 * 1.16, k ** 0.8), rag = o.tatter ? o.tatter * 0.13 * (Math.sin(g * 23 + s) * 0.5 + Math.sin(g * 9.7 + s * 2) * 0.5) * k ** 5 : 0, wave = 0.013 * k * Math.sin(g * 9 + k * 1.3) + 0.007 * k * Math.cos(g * 17);
      return q.set(x * s, y0 - (y0 - low + rag) * k, cz + s * (z0 + e + wave + 0.075 * k - 0.055 * Math.abs(g) ** 2.2 * (1 - 0.6 * k)));
    }, { c: hue, trim, layer: Skin.cloth }, { nu: 14, nv: 10, th: 0.004, lining: true, skin, band: 0.011, lip: 0.0015, edges: [1, 0, 1] });
    if (o.half) { const p = back ? o.half : c, q = back ? c : o.half; chest(0, 1, back ? q : p); chest(-1, 0, back ? p : q); fall(0, 1, back ? q : p); fall(-1, 0, back ? p : q); } else { chest(-1, 1, c); fall(-1, 1, c); }
  }
  // Two rings that used to be one.
  if (o.badge) { const p = frontOf(f, sh - 0.1, 0, h, 0.02); for (const s of [-1, 1]) r.add(new THREE.TorusGeometry(0.056, 0.0085, 6, 16, PI * 0.86).rotateZ(s > 0 ? -PI * 0.43 : PI * 0.57), B.torso, { ...steel(trim), at: [s * 0.012, p[1] + s * 0.012, p[2] + 0.013], rot: [-0.1, 0, 0], fit: true }); }
}

/** A lantern jaw of a hat, a coat in the keep's colours and a pole with an axe on it. */
export function halberdier(r: RigBuilder) {
  const f = r.fig!, m = metal(IRON, SILVER), h = smith({ bulk: 0.98, band: 0.009, plackart: false }), hy = f.eye[1] + 0.05;
  r.add(lathe([[0.1, 0.0], [0.2, -0.05], [0.212, -0.052], [0.206, -0.043], [0.118, 0.01], [0.103, 0.03], [0.09, 0.09], [0.046, 0.132], [0.002, 0.14]], 30), B.head, { ...steel(IRON), at: [0, hy, f.seg.head.a[2] + 0.002], fit: true });
  r.add(new THREE.TorusGeometry(0.208, 0.0065, 6, 34).rotateX(PI / 2), B.head, { ...steel(SILVER), at: [0, hy - 0.048, f.seg.head.a[2] + 0.002], fit: true }).add(new THREE.TorusGeometry(0.105, 0.007, 6, 28).rotateX(PI / 2), B.head, { ...steel(SILVER), at: [0, hy + 0.026, f.seg.head.a[2] + 0.002], fit: true });
  sheet(r, B.head, slices(f, [[-0.24, 0.12, 0.09, 0.115], [-0.17, 0.1, 0.09, 0.118], [-0.06, 0.092, 0.1, 0.116], [0.04, 0.094, 0.104, 0.116]], 62, 298), { c: '#7a808a', metal: 0.7, layer: Skin.mail }, { nu: 24, nv: 7, th: 0.005, lining: true });
  // Mail over the ribs, and the coat of the keep over the mail.
  sheet(r, B.torso, over(f, 'torso', f.t('torso', f.bones[B.legL][2] + 0.04), f.t('torso', f.bones[B.armL][2] + 0.05), 0, PI * 2, 0.002, 1), { c: '#6c727c', metal: 0.75, layer: Skin.mail }, { wrap: true, nu: 26, nv: 8, th: 0.004, lining: true });
  harness(r, f, m, h, ['neck', 'shoulders', 'shins', 'knees']); bracer(r, f, IRON, SILVER, { layer: Skin.plate, metal: 0.9, from: 0.3 });
  tabard(r, f, NIGHT, SILVER, { len: 0.56, tatter: 0.6, badge: true });
  girdle(r, f, { trim: SILVER, off: 0.034, pouches: 0 });
  r.add(tube([along(-0.78), along(0.1), along(1.18)], [0.016, 0.018, 0.018], { seg: 7, steps: 5 }), B.main, { c: '#3a2a20', layer: Skin.leather }).add(P.cone, B.main, { ...steel(IRON), at: along(-0.83), rot: [-PI / 2, 0, 0], scale: [0.04, 0.12, 0.04] });
  for (const x of [-0.02, 0.02]) r.add(chamferBox(0.006, 0.02, 0.5, 0.002), B.main, { ...steel(IRON), at: along(0.72, x) });
  const edge = steel('#9aa4b2');
  r.add(ground((s) => { s.moveTo(1.12, 0.0); s.lineTo(1.14, 0.11); s.quadraticCurveTo(1.21, 0.21, 1.27, 0.27); s.quadraticCurveTo(1.05, 0.36, 0.8, 0.27); s.quadraticCurveTo(0.9, 0.19, 0.93, 0.11); s.lineTo(0.94, 0.0); s.closePath(); }, null, 0.036, 0.024), B.main, { ...edge, at: along(0) });
  r.add(ground((s) => { s.moveTo(1.1, 0.0); s.quadraticCurveTo(1.09, -0.11, 0.98, -0.25); s.quadraticCurveTo(1.0, -0.1, 0.97, 0.0); s.closePath(); }, null, 0.036, 0.016), B.main, { ...edge, at: along(0) });
  r.add(blade([[0, 0.02, 0.014], [0.07, 0.036, 0.014], [0.2, 0.022, 0.01], [0.46, 0.002, 0.002]]), B.main, { ...edge, at: along(1.14) });
}

/** A crossbow's job done with a longbow. The hood is empty except for the eyes. */
export function bowman(r: RigBuilder) {
  const m = metal(IRON, SILVER), h = smith({ lames: 2, bulk: 0.9, band: 0.008, plackart: false });
  const f = person(r, 'rift', { page: Page.pale, tone: '#8d97a4', eyes: { c: PALE, glow: 1.9 }, chest: mail('#8a92a0'), fore: hide('#2c2a30', 0.006), hands: hide('#26242a', 0.003), leg: cloth('#3a4152'), shin: hide('#2c2a30', 0.007) });
  skirtOf(r, f, mail('#767e8c') as { c: string; layer: Skin }, 0.66, { folds: 8, depth: 0.01, flare: 0.12 });
  tabard(r, f, NIGHT, SILVER, { len: 0.52, tatter: 0.6 });
  spaulders(r, f, m, h); bracer(r, f, '#33313a', SILVER); bootTop(r, f, '#33313a', 0.12);
  girdle(r, f, { trim: SILVER, off: 0.036, pouches: 2 }); baldric(r, f, '#211f25', { off: 0.034, wide: 0.036, left: true });
  hood(r, f, { c: '#37496c', trim: '#55688c' }, { deep: 0.02, point: 0.06 }); mantlet(r, f, { c: '#37496c' }, f.bones[B.armL][2] - 0.08, { off: 0.024, folds: 9 });
  cape(r, '#33425f', { w0: 0.42, w1: 0.66, len: 0.9, y: 1.5, z: -0.2, tatter: 0.55 });
}

/** The man who had the keys. His crown is a battlement, his visor is the gate, and he fights with the key to it. */
export function castellan(r: RigBuilder) {
  const m = metal('#5c6675', '#c4d2e6', 0.8), trim = steel('#b4c2d6'), dark = steel('#23282f');
  const h = smith({ bulk: 1.5, lames: 5, band: 0.016, ridge: 0.012, guard: 0 }), f = person(r, 'stout', { page: Page.pale, headless: true, chest: mail('#767d89'), leg: mail('#767d89'), hands: { ...m, puff: 0.003 }, feet: { ...m, puff: 0.003 } }), hip = f.bones[B.legL][2];
  harness(r, f, m, h); skirtOf(r, f, mail('#5f6671') as { c: string; layer: Skin }, 0.72, { folds: 7, depth: 0.008, flare: 0.12, off: 0.03 });
  tabard(r, f, NIGHT, '#b4c2d6', { len: 0.72, tatter: 0.45, h, off: 0.012 });
  gorget(r, f, m, { ...h, band: 0.012 });
  girdle(r, f, { trim: '#b4c2d6', off: 0.066, wide: 0.07, pouches: 0, y: hip + 0.075 });
  // On his chest, a tower with its door standing open.
  for (const s of [-1, 1]) r.add(chamferBox(0.03, 0.17, 0.02, 0.004), B.torso, { ...trim, at: [s * 0.05, 1.33, 0.236] });
  r.add(chamferBox(0.13, 0.05, 0.02, 0.004), B.torso, { ...trim, at: [0, 1.41, 0.236] }).add(chamferBox(0.055, 0.12, 0.012, 0.003), B.torso, { c: PALE, glow: 1.1, at: [0, 1.31, 0.234] });
  for (const x of [-0.052, 0, 0.052]) r.add(P.box, B.torso, { ...trim, at: [x, 1.447, 0.236], scale: [0.028, 0.032, 0.018] });
  // A wall runs along each shoulder.
  for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.2; r.pair(chamferBox(0.062, 0.115, 0.05, 0.01), B.armL, { ...trim, at: [0.38 + Math.cos(a) * 0.125, 1.65 - Math.cos(a) * 0.03, Math.sin(a) * 0.17], rot: [Math.sin(a) * 0.3, -a, -0.35] }); }
  // The helm: a tower of its own, with a gate where the face should be.
  shell(r, B.head, [[1.6, 0.124, 0.13], [1.69, 0.126, 0.138], [1.72, 0.126, 0.138]], -PI, PI, m, { seg: 24 });
  shell(r, B.head, [[1.715, 0.126, 0.138], [1.84, 0.128, 0.139]], 0.74, 2 * PI - 0.74, m, { seg: 20 });
  shell(r, B.head, [[1.835, 0.128, 0.139], [1.905, 0.135, 0.146], [1.935, 0.14, 0.15]], -PI, PI, m, { seg: 24 });
  r.add(P.ball, B.head, { c: '#06070a', at: [0, 1.78, 0.0], scale: [0.2, 0.26, 0.21] }).add(P.cyl, B.head, { ...dark, at: [0, 1.925, 0], scale: [0.26, 0.02, 0.28] });
  for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 1.35; r.add(P.box, B.head, { ...trim, at: [Math.sin(a) * 0.126, 1.778, Math.cos(a) * 0.137], rot: [0, a, 0], scale: [0.012, 0.13, 0.012] }); }
  r.pair(P.ball, B.head, { c: PALE, glow: 2.4, at: [0.042, 1.79, 0.103], scale: [0.042, 0.022, 0.02] });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + 0.35; r.add(chamferBox(0.058, 0.085, 0.034, 0.007), B.head, { ...trim, at: [Math.sin(a) * 0.134, 1.975, Math.cos(a) * 0.144], rot: [0, a, 0] }); }
  // Fur that was white once, and a cloak the damp has got into.
  r.add(skirt([[1.4, 0.4, 0.29, -0.05], [1.5, 0.345, 0.25, -0.04], [1.6, 0.2, 0.18, -0.02]], 17, 0.12, 0.62), B.torso, { c: '#a9adb0', layer: Skin.hair });
  cape(r, '#2c3a58', { w0: 0.78, w1: 1.3, len: 1.4, y: 1.52, z: -0.29, tatter: 0.4, trim: '#8a98ac' });
  // The household's keys, which open nothing now.
  r.add(new THREE.TorusGeometry(0.07, 0.008, 6, 22).rotateY(0.6), B.hips, { ...trim, at: [0.215, 0.94, 0.15] });
  for (const [i, a] of [-0.35, 0, 0.32].entries()) key(r, B.hips, { ...trim, c: ['#b4c2d6', '#8a7a5a', '#7a8494'][i] }, [0.2 + i * 0.018, 0.87, 0.165 + i * 0.01], a, 0.2 - i * 0.02);
  // The great key.
  const iron = steel('#6f7a8c'), edge = steel('#b4c2d6'), light: PartOpts = { c: PALE, glow: 1.5, layer: Skin.bone };
  r.add(tube([along(-0.52), along(0.3), along(1.2)], [0.034, 0.036, 0.04], { seg: 10, steps: 6 }), B.main, iron);
  for (const z of [-0.5, -0.2, 0.28, 0.66, 1.18]) r.add(P.ring, B.main, { ...trim, at: along(z), scale: [0.1, 0.1, 0.2] });
  r.add(tube([along(-0.18), along(0.24)], [0.043, 0.043], { seg: 10, steps: 3 }), B.main, { c: '#1e1a20', layer: Skin.leather });
  for (const [z, y] of [[-0.62, 0.095], [-0.62, -0.095], [-0.76, 0]]) r.add(new THREE.TorusGeometry(0.095, 0.024, 7, 24).rotateY(PI / 2), B.main, { ...iron, at: along(z, 0, y) });
  r.add(P.gem, B.main, { ...light, at: along(-0.655), scale: [0.05, 0.09, 0.12] });
  // Its bit, cut like battlements, is what he hits people with.
  const ward = new THREE.Path(); ward.moveTo(0.86, 0.2); ward.lineTo(1.0, 0.2); ward.lineTo(1.0, 0.27); ward.lineTo(0.86, 0.27);
  r.add(ground((s) => { s.moveTo(0.74, 0.0); s.lineTo(0.74, 0.44); s.lineTo(0.8, 0.44); s.lineTo(0.8, 0.36); s.lineTo(0.87, 0.36); s.lineTo(0.87, 0.47); s.lineTo(0.97, 0.47); s.lineTo(0.97, 0.36); s.lineTo(1.04, 0.36); s.lineTo(1.04, 0.44); s.lineTo(1.13, 0.44); s.lineTo(1.13, 0.0); s.closePath(); }, ward, 0.11, 0.018), B.main, { ...edge, at: along(0) });
  r.add(ground((s) => { s.moveTo(0.82, 0.0); s.lineTo(0.8, -0.2); s.lineTo(0.88, -0.17); s.lineTo(0.94, -0.24); s.lineTo(1.0, -0.17); s.lineTo(1.08, -0.2); s.lineTo(1.05, 0.0); s.closePath(); }, null, 0.09, 0.016), B.main, { ...iron, at: along(0) });
  r.add(P.box, B.main, { ...light, at: along(0.93, 0, 0.235), scale: [0.04, 0.05, 0.12] }).add(P.gem, B.main, { ...edge, at: along(1.27), scale: [0.1, 0.1, 0.2] });
}
/** A small key hanging by its bow. */
function key(r: RigBuilder, bone: B, o: PartOpts, at: V3, tilt: number, l: number) {
  const put = (g: THREE.BufferGeometry) => r.add(g.rotateZ(tilt), bone, { ...o, at });
  put(new THREE.TorusGeometry(l * 0.16, l * 0.045, 5, 14).translate(0, -l * 0.1, 0));
  put(new THREE.CylinderGeometry(l * 0.045, l * 0.045, l * 0.75, 6).translate(0, -l * 0.6, 0));
  for (const y of [0.78, 0.92]) put(new THREE.BoxGeometry(l * 0.2, l * 0.07, l * 0.06).translate(l * 0.1, -l * y, 0));
}

// ---------------------------------------------------------------- the two things in the keep that have to be broken

const own = (at: Partial<Record<B, Bones[number]>>): Bones => Array.from({ length: 17 }, (_, i) => at[i as B] ?? (i ? [0, 0, 0, 0] : [-1, 0, 0, 0]));

/** Four tons of oak and iron, let down on a wedding night. */
export function portcullis(r: RigBuilder) {
  r.bones = own({ [B.hips]: [-1, 0, 0, 0] });
  r.bound = [2.4, 4.2];
  const wide = 6.3, tall = 4.7, iron = steel('#6b7585'), worn = steel('#a9b6c8'), oak: PartOpts = { c: '#54402f', layer: Skin.leather }, n = 11;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * wide;
    r.add(chamferBox(0.17, tall - 0.42, 0.15, 0.02), B.hips, { ...oak, at: [x, 0.42 + (tall - 0.42) / 2, 0] });
    for (const z of [-1, 1]) r.add(chamferBox(0.07, tall - 0.45, 0.025, 0.008), B.hips, { ...iron, at: [x, 0.42 + (tall - 0.42) / 2, z * 0.085] });
    r.add(P.spike, B.hips, { ...worn, at: [x, 0.24, 0], rot: [PI, PI / 4, 0], scale: [0.24, 0.46, 0.22] });
  }
  for (let j = 0; j < 6; j++) {
    const y = 0.72 + j * 0.74;
    for (const z of [-1, 1]) {
      r.add(chamferBox(wide, 0.13, 0.05, 0.014), B.hips, { ...iron, at: [0, y, z * 0.115] });
      for (let i = 0; i < n; i++) r.add(P.gem, B.hips, { ...worn, at: [((i + 0.5) / n - 0.5) * wide, y, z * 0.145], rot: [0, 0, PI / 4], scale: [0.1, 0.1, 0.05] });
    }
  }
  // The broken ring of the house, as big as a shield, with the light of whatever is behind it.
  for (const z of [-1, 1]) {
    r.add(new THREE.CylinderGeometry(0.74, 0.74, 0.07, 30).rotateX(PI / 2), B.hips, { ...iron, at: [0, 2.6, z * 0.17] });
    for (const s of [-1, 1]) r.add(new THREE.TorusGeometry(0.46, 0.07, 8, 26, PI * 0.88).rotateZ(s > 0 ? -PI * 0.44 : PI * 0.56), B.hips, { ...worn, at: [s * 0.05, 2.6 + s * 0.06, z * 0.225] });
    r.add(tube([[-0.05, 3.12, z * 0.21], [0.07, 2.85, z * 0.215], [-0.06, 2.62, z * 0.215], [0.06, 2.34, z * 0.215], [-0.03, 2.08, z * 0.21]], [0.004, 0.026, 0.03, 0.024, 0.004], { seg: 5, steps: 12 }), B.hips, { c: PALE, glow: 1.4, layer: Skin.bone });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; r.add(P.gem, B.hips, { ...worn, at: [Math.sin(a) * 0.65, 2.6 + Math.cos(a) * 0.65, z * 0.21], scale: 0.075 }); }
  }
}

/** A cage on a plinth, and in it the one thing in the keep that is still warm. */
export function reliquary(r: RigBuilder) {
  r.bones = own({ [B.hips]: [-1, 0, 0, 0], [B.armL]: [B.hips, 0.12, 1.2, -0.66], [B.armR]: [B.hips, -0.12, 1.2, -0.66], [B.main]: [B.hips, 0, 1.75, 0] });
  r.bound = [1.9, 2.4];
  const stone: PartOpts = { c: '#5d6474', layer: Skin.bone }, pale: PartOpts = { c: '#8b94a6', layer: Skin.bone }, iron = steel('#5a6474'), silver = steel('#c4d2e6');
  r.add(lathe([[0, 0], [1.02, 0], [1.02, 0.16], [0.94, 0.2], [0.86, 0.26], [0.72, 0.34], [0.68, 0.86], [0.78, 0.94], [0.9, 1.0], [0.92, 1.1], [0, 1.1]], 8).rotateY(PI / 8), B.hips, stone);
  for (const [y, q] of [[0.17, 1.03], [1.05, 0.93]]) r.add(new THREE.TorusGeometry(q, 0.03, 5, 8).rotateX(PI / 2).rotateY(PI / 8), B.hips, { ...pale, at: [0, y, 0] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; r.add(blade([[0, 0.05, 0.02], [0.3, 0.09, 0.02], [0.44, 0.003, 0.003]]).rotateX(-PI / 2).rotateY(PI / 2), B.hips, { ...pale, at: [Math.sin(a) * 0.655, 0.38, Math.cos(a) * 0.655], rot: [0, a, 0] }); }
  // A bed of candles burned down to nothing.
  for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.76 + (i % 2) * 0.09, l = 0.07 + (i % 4) * 0.045; r.add(P.cyl, B.hips, { c: '#d8ccb0', layer: Skin.bone, at: [Math.sin(a) * q, 1.1 + l / 2, Math.cos(a) * q], scale: [0.055, l, 0.055] }); if (i % 3) r.add(P.ball, B.hips, { c: '#ffc060', glow: 1.9, at: [Math.sin(a) * q, 1.13 + l, Math.cos(a) * q], scale: [0.022, 0.06, 0.022] }); }
  // Two halves of a cage, hinged at the back.
  for (const s of [-1, 1]) {
    const bone = s > 0 ? B.armL : B.armR, bar = (a: number, w: number): V3[] => [[0, 1.12], [0.05, 1.8], [0.0, 2.5], [-0.24, 2.95], [-0.5, 3.12]].map(([d, y]) => [Math.sin(a) * (0.62 + d) * w, y, Math.cos(a) * (0.62 + d) * w]);
    for (let i = 0; i < 6; i++) r.add(tube(bar(s * (0.09 + (i / 5) * (PI - 0.2)), 1), [0.024, 0.028, 0.026, 0.024, 0.02], { seg: 6, steps: 16 }), bone, i === 0 ? silver : iron);
    for (const [y, q] of [[1.16, 0.625], [1.85, 0.675], [2.5, 0.625]]) r.add(tube(Array.from({ length: 12 }, (_, i): V3 => { const a = s * (0.05 + (i / 11) * (PI - 0.1)); return [Math.sin(a) * q, y, Math.cos(a) * q]; }), [0.022], { seg: 6, steps: 22 }), bone, silver);
    for (let i = 0; i < 5; i++) { const a = s * (0.3 + i * 0.6); r.add(P.gem, bone, { ...silver, at: [Math.sin(a) * 0.7, 1.85, Math.cos(a) * 0.7], scale: [0.09, 0.13, 0.09] }); }
  }
  r.add(P.ball, B.armL, { ...silver, at: [0.02, 1.85, 0.7], scale: [0.16, 0.2, 0.07] }).add(P.gem, B.armL, { c: PALE, glow: 1.2, at: [0.02, 1.85, 0.735], scale: [0.05, 0.09, 0.03] });
  dawnbrand(r, B.main, new THREE.Matrix4().makeScale(1.35, 1.12, 1.35).premultiply(new THREE.Matrix4().makeRotationZ(PI)).setPosition(0, 2.76, 0));
}

/** The sword the garrison was sworn to: a sunrise for a guard, and the sun is still in it. */
export function dawnbrand(r: RigBuilder, bone: B, m: THREE.Matrix4) {
  const put = (g: THREE.BufferGeometry, c: PartOpts) => r.add(g.clone().applyMatrix4(m), bone, c), gold = steel('#e6b450'), sun: PartOpts = { c: '#ffb840', glow: 1.0, layer: Skin.bone };
  put(blade([[0, 0.062, 0.018], [0.5, 0.056, 0.017], [0.95, 0.05, 0.015], [1.16, 0.034, 0.012], [1.28, 0.002, 0.002]]).rotateX(-PI / 2).rotateY(PI / 2), { c: '#ffdf9a', metal: 0.75, glow: 0.2, layer: Skin.plate });
  put(new THREE.BoxGeometry(0.016, 0.98, 0.036).translate(0, 0.52, 0), sun);
  put(tube([[0, -0.34, 0], [0, -0.17, 0], [0, -0.03, 0]], [0.02, 0.025, 0.021], { seg: 8, steps: 4 }), { c: '#efe6d2', layer: Skin.leather });
  for (let i = 0; i < 6; i++) put(new THREE.TorusGeometry(0.025, 0.004, 4, 14).rotateX(PI / 2 - 0.25).translate(0, -0.31 + i * 0.05, 0), gold);
  put(new THREE.CylinderGeometry(0.088, 0.088, 0.034, 20, 1, false, 0, PI).rotateX(PI / 2).rotateZ(PI / 2).translate(0, -0.03, 0), gold);
  put(tube([[-0.21, 0.03, 0], [-0.12, -0.035, 0], [0, -0.045, 0], [0.12, -0.035, 0], [0.21, 0.03, 0]], [0.01, 0.022, 0.026, 0.022, 0.01], { seg: 7, steps: 16 }), gold);
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.5, l = i % 2 ? 0.075 : 0.12; put(new THREE.ConeGeometry(0.016, l, 4).translate(0, 0.082 + l / 2, 0).rotateZ(-a).translate(0, -0.03, 0), i % 2 ? sun : gold); }
  put(new THREE.OctahedronGeometry(0.036).scale(1, 1, 0.75).translate(0, 0.005, 0.014), { ...sun, glow: 2 });
  put(new THREE.SphereGeometry(0.036, 12, 9).translate(0, -0.375, 0), gold); put(new THREE.OctahedronGeometry(0.02).translate(0, -0.375, 0.03), sun);
}

// ---------------------------------------------------------------- people

/** Whoever puts on a tabard at the muster. There is no telling who, which is the point of it. */
export function greyFighter(r: RigBuilder) {
  const m = metal('#5c5e6a', '#a4a6b4'), h = smith({ bulk: 0.96, band: 0.009, plackart: false });
  const f = person(r, 'rift', { page: Page.pale, headless: true, mask: { c: '#c4c6d2', metal: 0.86, layer: Skin.plate, puff: 0.006 }, chest: mail('#6c6e78'), hands: hide('#35333c', 0.003), leg: cloth('#3e3c46'), shin: hide('#35333c', 0.007) }), sh = f.bones[B.armL][2];
  skirtOf(r, f, mail('#5a5c66') as { c: string; layer: Skin }, 0.7, { folds: 8, depth: 0.01, flare: 0.12 });
  harness(r, f, m, h, ['shoulders', 'shins', 'knees']); bracer(r, f, '#5c5e6a', '#a4a6b4', { layer: Skin.plate, metal: 0.88 });
  tabard(r, f, '#8d8b96', '#d4d2de', { len: 0.62 });
  girdle(r, f, { trim: '#a4a6b4', off: 0.036, pouches: 1 });
  // A smooth face. Everyone gets the same one.
  const [ex, ey, ez] = f.eye; r.pair(P.ball, B.head, { c: '#08080c', at: [ex, ey, ez + 0.012], rot: [0, 0.3, -0.08], scale: [0.036, 0.014, 0.018], fit: true });
  hood(r, f, { c: '#74727e', trim: '#94929e' }, { deep: 0.012, point: 0.03 }); mantlet(r, f, { c: '#74727e' }, sh - 0.09, { off: 0.026, folds: 9 });
}

/** Tamsin Larke, who calls the hours: a coat in two colours, a feather that has seen weather, and a horn. */
export function herald(r: RigBuilder) {
  const gold = steel('#c9a052'), red = '#74202a', grey = '#8b8994';
  const f = person(r, 'dame', { page: Page.maid, hair: 'braid01', dye: '#b05a2a', chest: cloth('#d8ccb4', 0.005), hands: hide('#4a3626', 0.003), leg: cloth('#4a444c'), shin: hide('#3a2a20', 0.007) }), sh = f.bones[B.armL][2];
  bootTop(r, f, '#4e3928', 0.1);
  // Sleeves in two colours, full at the shoulder.
  { const S = over(f, 'arm', 0.92, -0.06, 0, PI * 2, (v) => 0.012 + 0.042 * Math.sin(Math.min(1, v * 1.02) * PI) ** 0.7, 0.8), puff: Surf = (u, v, e, w) => S(u, v, e + 0.007 * Math.cos(u * PI * 16) * Math.sin(v * PI), w), o = { wrap: true, one: true, nu: 34, nv: 9, th: 0.004 }; sheet(r, B.armL, puff, { c: red, layer: Skin.cloth }, o); sheet(r, B.armR, (u, v, e, w) => { puff(u, v, e, w); w.x *= -1; return w; }, { c: grey, layer: Skin.cloth }, o); }
  bracer(r, f, '#d8ccb4', '#c9a052', { from: 0.6, layer: Skin.cloth });
  tabard(r, f, red, '#c9a052', { half: grey, len: 0.6 });
  girdle(r, f, { trim: '#c9a052', off: 0.03, pouches: 1 });
  collar(r, f, { c: '#d8ccb4', trim: '#c9a052' }, 0.05, { open: 18, flare: 0.02 }); mantlet(r, f, { c: '#d8ccb4', trim: '#c9a052' }, sh - 0.0, { off: 0.016, folds: 14, band: 0.007 });
  r.add(lathe([[0.1, 1.83], [0.108, 1.852], [0.165, 1.875], [0.2, 1.905], [0.185, 1.94], [0.1, 1.978], [0, 1.99]], 24).translate(0, -1.86, 0).rotateZ(-0.2).rotateX(-0.12), B.head, { c: red, layer: Skin.cloth, at: [0.02, 1.86, -0.02] });
  r.add(new THREE.TorusGeometry(0.103, 0.012, 6, 24).rotateX(PI / 2 - 0.1).rotateZ(-0.14), B.head, { ...gold, at: [0.004, 1.852, -0.012] });
  for (const [l, c, y] of [[1, '#d8d4e0', 0], [0.75, '#8b8994', -0.03]] as const) r.add(tube([[-0.11, 1.88 + y, 0.02], [-0.19, 2.0 + y, -0.06 * l], [-0.2, 2.1 + y, -0.24 * l], [-0.13, 2.08 + y, -0.4 * l]], [0.012, 0.045, 0.05, 0.004], { seg: 7, steps: 16, squash: 0.3 }), B.head, { c, layer: Skin.hair });
  // The banner of whatever begins next.
  r.add(tube([along(-0.86), along(1.42)], [0.014, 0.015], { seg: 8, steps: 5 }), B.main, { c: '#5a4030', layer: Skin.leather }).add(tube([along(1.26, -0.3), along(1.28), along(1.26, 0.3)], [0.011], { seg: 6, steps: 8 }), B.main, gold);
  r.add(blade([[0, 0.012, 0.012], [0.06, 0.036, 0.01], [0.22, 0.002, 0.002]]).rotateZ(PI / 2), B.main, { ...gold, at: along(1.42) });
  for (const [s, c] of [[-1, grey], [1, red]] as const) r.add(drape(0.27, 0.27, 0.86, 0.02, { folds: 1, cols: 8, wrap: 0, tatter: 0.22 }).map((g) => g.rotateX(PI / 2)), B.main, { c, layer: Skin.cloth, at: along(1.26, s * 0.136, -0.015) });
  r.add(tube(Array.from({ length: 16 }, (_, i): V3 => { const a = i * 0.46; return along(0.92 + Math.sin(a) * (0.05 + i * 0.0035), Math.cos(a) * (0.05 + i * 0.0035), -0.07); }), [0.004, 0.012, 0.024], { seg: 6, steps: 44, squash: 0.6 }), B.main, gold);
  // Her horn, held by its bell.
  const at = (x: number, y: number, z: number): V3 => [0.4 + x, 0.82 + y, 0.06 + z];
  r.add(tube(Array.from({ length: 14 }, (_, i): V3 => { const a = 0.4 + i * 0.4; return at(0.02, -0.1 + Math.cos(a) * 0.13, 0.05 + Math.sin(a) * 0.13); }), [0.009, 0.014, 0.02, 0.03], { seg: 8, steps: 40 }), B.off, gold);
  r.add(lathe([[0.03, 0], [0.036, 0.05], [0.06, 0.1], [0.105, 0.125], [0.1, 0.13], [0.05, 0.1]], 20).rotateX(1.2), B.off, { ...gold, at: at(0.02, 0.01, 0.1) });
}

/** Lady Corisande, in black for longer than anybody has been alive. */
export function widow(r: RigBuilder) {
  const silver = steel('#aab4c4'), lace = '#8d8f9c', gown = '#15131a';
  const f = person(r, 'dame', { page: Page.woman, tone: '#e6e0e8', hair: 'long01', dye: '#2a2430', chest: { c: '#1d1b24', layer: Skin.cloth, puff: 0.004 }, hands: fleshOf(Page.woman, '#e6e0e8'), leg: cloth('#17151c'), feet: hide('#100e12', 0.006), waist: 0.12 }), hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  // A gown with a train, over a petticoat of the colour she wore before.
  skirtOf(r, f, { c: '#4a3a62', layer: Skin.cloth }, 0.03, { folds: 10, depth: 0.022, flare: 0.18, from: hip + 0.13 });
  skirtOf(r, f, { c: gown, layer: Skin.cloth, trim: '#7d8290' }, 0.03, { folds: 13, depth: 0.034, flare: 0.27, open: 20, off: 0.026, band: 0.012, from: hip + 0.13, lining: '#0c0b10' });
  sheet(r, B.torso, over(f, 'torso', (u) => f.t('torso', hip + 0.12 - 0.07 * bump(u - 0.5, 0.12)), f.t('torso', sh - 0.05), -112 * RAD, 112 * RAD, 0.012, 1), { c: '#1d1b24', trim: '#aab4c4', layer: Skin.cloth }, { nu: 26, nv: 10, th: 0.005, band: 0.007, lip: 0.002, d: (u) => 0.0022 * (bump(Math.abs(u - 0.5) - 0.12, 0.008) + bump(Math.abs(u - 0.5) - 0.22, 0.008)) });
  for (let i = 0; i < 7; i++) r.add(P.gem, B.torso, { ...silver, at: frontOf(f, lerp(hip + 0.09, sh - 0.07, i / 6), 0, null, 0.018), scale: [0.018, 0.022, 0.012], fit: true });
  collar(r, f, { c: '#1d1b24', trim: '#aab4c4' }, 0.2, { open: 62, flare: 0.075 });
  bell(r, f, { c: gown, trim: '#7d8290' }, { wide: 0.09, drop: 0.2 }); bracer(r, f, lace, '#c8c9d4', { from: 0.84, to: 1.02, layer: Skin.cloth });
  // A comb as tall as a crown, and the veil that hangs from it.
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.9, l = 0.23 - Math.abs(i - 3) * 0.03; r.add(tube([[Math.sin(a) * 0.075, 1.86, -0.045], [Math.sin(a) * 0.13, 1.86 + l * 0.55, -0.06], [Math.sin(a) * 0.155, 1.86 + l, -0.075]], [0.013, 0.012, 0.003], { seg: 6, steps: 8 }), B.head, silver); }
  r.add(tube(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8 - 0.5) * 1.9; return [Math.sin(a) * 0.125, 1.86 + Math.cos(a) * 0.115, -0.06]; }), [0.008], { seg: 5, steps: 18 }), B.head, silver);
  hood(r, f, { c: '#131118', trim: '#3a3844' }, { off: 0.004, point: 0.02 });
  cape(r, '#110f16', { w0: 0.25, w1: 0.94, len: 1.76, y: 1.96, z: -0.165, trim: '#7d8290', folds: 6, wrap: 0.05 });
  // A lantern with one candle in it, for somebody coming home late.
  const at = (y: number): V3 => [0.39, 0.86 + y, 0.05];
  r.add(new THREE.TorusGeometry(0.042, 0.006, 5, 18), B.off, { ...silver, at: at(-0.06) }).add(P.cone, B.off, { ...steel('#3a3e48'), at: at(-0.13), scale: [0.17, 0.08, 0.17] }).add(P.cyl, B.off, { ...steel('#3a3e48'), at: at(-0.37), scale: [0.16, 0.025, 0.16] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; r.add(P.cyl, B.off, { ...silver, at: [0.39 + Math.sin(a) * 0.066, 0.86 - 0.265, 0.05 + Math.cos(a) * 0.066], scale: [0.011, 0.2, 0.011] }); }
  r.add(P.cyl, B.off, { c: '#e8dcc0', layer: Skin.bone, at: at(-0.32), scale: [0.045, 0.09, 0.045] }).add(P.ball, B.off, { c: '#ffc060', glow: 2.4, at: at(-0.235), scale: [0.04, 0.09, 0.04] });
  // One white rose, kept.
  r.add(tube([along(-0.1), along(0.1, 0.01, 0.01), along(0.27)], [0.006, 0.006, 0.007], { seg: 5, steps: 6 }), B.main, { c: '#3c4a30', layer: Skin.leather });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.012 + i * 0.0034; r.add(P.ball, B.main, { c: i < 3 ? '#f4eee6' : '#ddd4cc', layer: Skin.cloth, at: along(0.3 - i * 0.004, Math.cos(a) * q, Math.sin(a) * q), rot: [Math.sin(a) * 0.5, -Math.cos(a) * 0.5, 0], scale: [0.046, 0.046, 0.05] }); }
}

// ---------------------------------------------------------------- tickets, and what they are made of

const THINGS = new Set(['part_elegy', 'part_clasp', 'part_thread', 'part_seal', 'ticket_keep', 'ticket_muster', 'dawnbrand']);
export const isHallThing = (id: string) => THINGS.has(id);

export function hallGeometry(id: string, hue: string) {
  const r = new RigBuilder(), silver = steel('#b4bccc'), brass = steel('#c8a058'), ink: PartOpts = { c: '#2a2030', layer: Skin.cloth };
  if (id === 'dawnbrand') dawnbrand(r, B.torso, new THREE.Matrix4());
  else if (id === 'part_elegy') {
    // Half a page of verse. Somebody tore it across the last line.
    const top = [0.44, 0.4, 0.46, 0.37, 0.45, 0.39, 0.42], s = new THREE.Shape();
    s.moveTo(-0.33, -0.46); s.lineTo(0.33, -0.46); s.lineTo(0.35, 0.3); top.forEach((y, i) => s.lineTo(0.32 - i * 0.107, y - i * 0.05)); s.closePath();
    const page = (dz: number, a: number, c: string) => r.add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 1 }).rotateZ(a), B.torso, { c, layer: Skin.cloth, at: [0, 0, dz] });
    page(-0.03, 0.12, '#a89878'); page(0, 0, '#d8caa4');
    for (let i = 0; i < 6; i++) { const y = 0.12 - i * 0.082, w = [0.24, 0.2, 0.26, 0.17, 0.25, 0.12][i]; r.add(tube(Array.from({ length: 9 }, (_, k): V3 => [-w + (k / 8) * w * 2, y + Math.sin(k * 2.1 + i) * 0.009, 0.02]), [0.007, 0.011, 0.006, 0.01, 0.004], { seg: 4, steps: 16 }), B.torso, ink); }
    r.add(tube([[-0.36, -0.28, 0.03], [-0.1, -0.35, 0.05], [0.14, -0.3, 0.05], [0.37, -0.38, 0.02]], [0.03], { seg: 6, steps: 18, squash: 0.4 }), B.torso, { c: hue, layer: Skin.cloth }); r.add(P.ball, B.torso, { c: '#3a2a4a', layer: Skin.bone, at: [0.15, -0.31, 0.06], scale: [0.16, 0.16, 0.05] }).add(P.gem, B.torso, { c: hue, glow: 0.5, at: [0.15, -0.31, 0.085], scale: [0.06, 0.09, 0.03] });
  } else if (id === 'part_clasp') {
    // Two hands of bone that hook into each other.
    for (const s of [-1, 1]) {
      const t = s > 0 ? hue : '#c8b898', bone: PartOpts = { c: t, layer: Skin.bone };
      r.add(tube([[s * 0.5, 0.05, 0], [s * 0.43, 0.27, 0], [s * 0.22, 0.31, 0], [s * 0.06, 0.16, 0.02], [-s * 0.1, 0.04, 0.05], [-s * 0.13, -0.1, 0.05]], [0.05, 0.062, 0.06, 0.052, 0.045, 0.006], { seg: 8, steps: 24 }), B.torso, bone);
      r.add(tube([[s * 0.5, -0.02, 0], [s * 0.44, -0.24, 0], [s * 0.24, -0.29, 0], [s * 0.1, -0.2, 0.0], [s * 0.05, -0.33, 0]], [0.048, 0.058, 0.052, 0.036, 0.004], { seg: 8, steps: 22 }), B.torso, bone);
      r.add(new THREE.TorusGeometry(0.085, 0.034, 8, 20), B.torso, { ...bone, at: [s * 0.52, 0.02, 0] }); for (let i = 0; i < 3; i++) r.add(P.ball, B.torso, { c: '#2a2018', at: [s * (0.42 - i * 0.09), 0.305 - (i === 0 ? 0.06 : 0) + (i === 2 ? -0.03 : 0), 0.052], scale: [0.028, 0.028, 0.02] });
    }
    r.add(P.gem, B.torso, { c: '#9fb4e0', glow: 0.5, layer: Skin.bone, at: [0, 0.0, 0.11], scale: [0.12, 0.17, 0.08] });
  } else if (id === 'part_thread') {
    const wood: PartOpts = { c: '#6a5038', layer: Skin.leather };
    for (const y of [-0.36, 0.36]) r.add(lathe([[0, -0.05], [0.27, -0.05], [0.31, -0.015], [0.31, 0.02], [0.26, 0.05], [0, 0.05]], 24), B.torso, { ...wood, at: [0, y, 0] });
    r.add(P.cyl, B.torso, { ...wood, scale: [0.14, 0.86, 0.14] });
    r.add(tube(Array.from({ length: 100 }, (_, i): V3 => { const t = i / 99, a = t * PI * 2 * 12, y = -0.29 + t * 0.58, q = 0.225 + Math.sin(t * PI) * 0.03; return [Math.cos(a) * q, y, Math.sin(a) * q]; }), [0.03], { seg: 6, steps: 300 }), B.torso, { c: hue, layer: Skin.cloth });
    r.add(P.cyl, B.torso, { c: '#6c7684', layer: Skin.cloth, scale: [0.42, 0.6, 0.42] });
    r.add(tube([[0.2, -0.22, 0.12], [0.36, -0.3, 0.12], [0.42, -0.46, 0.06], [0.56, -0.4, 0], [0.6, -0.24, 0]], [0.016, 0.015, 0.013, 0.012, 0.004], { seg: 5, steps: 22 }), B.torso, { c: hue, layer: Skin.cloth });
    r.add(blade([[0, 0.004, 0.004], [0.1, 0.018, 0.009], [0.7, 0.012, 0.008], [0.84, 0.001, 0.001]]).rotateX(-PI / 2).rotateY(PI / 2), B.torso, { ...silver, at: [-0.14, -0.4, 0.26], rot: [0, 0, -0.42] });
  } else if (id === 'part_seal') {
    r.add(lathe([[0, -0.46], [0.27, -0.46], [0.3, -0.42], [0.3, -0.34], [0.2, -0.28], [0.085, -0.2], [0.07, -0.02], [0.11, 0.1], [0.15, 0.22], [0.13, 0.36], [0, 0.42]], 24), B.torso, brass);
    for (const y of [-0.2, 0.06]) r.add(new THREE.TorusGeometry(0.09, 0.02, 6, 20).rotateX(PI / 2), B.torso, { ...steel('#e6c888'), at: [0, y, 0] });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; r.add(P.ball, B.torso, { ...steel('#e6c888'), at: [Math.sin(a) * 0.295, -0.38, Math.cos(a) * 0.295], scale: 0.05 }); }
    // The wax it was last pressed into.
    r.add(P.ball, B.torso, { c: '#5a5c6c', layer: Skin.bone, at: [0.3, -0.36, 0.28], rot: [0.5, 0.3, 0], scale: [0.44, 0.44, 0.09] }).add(new THREE.TorusGeometry(0.13, 0.018, 6, 22), B.torso, { c: '#8c8ea0', layer: Skin.bone, at: [0.3, -0.34, 0.325], rot: [0.5 - PI, 0.3, 0] });
  } else if (id === 'ticket_keep') {
    // A mourning veil on its comb.
    r.add(drape(0.34, 0.86, 0.78, 0.07, { folds: 5, cols: 26, wrap: 0.1, tatter: 0.12 }), B.torso, { c: '#2a2238', layer: Skin.cloth, at: [0, 0.22, -0.02] });
    const hem = drape(0.34, 0.86, 0.78, 0.07, { folds: 5, cols: 26, rows: 10, wrap: 0.1, tatter: 0.12 })[0].attributes.position, line = (i: number, j: number): V3 => { const q = i * 27 + j; return [hem.getX(q), 0.22 + hem.getY(q), hem.getZ(q)]; };
    r.add(tube(Array.from({ length: 27 }, (_, j) => line(10, j)), [0.013], { seg: 5, steps: 52 }), B.torso, { c: hue, glow: 0.12, layer: Skin.cloth });
    for (const j of [0, 26]) r.add(tube(Array.from({ length: 11 }, (_, i) => line(i, j)), [0.011], { seg: 5, steps: 20 }), B.torso, { c: hue, glow: 0.12, layer: Skin.cloth });
    for (let i = 0; i < 12; i++) { const a = line(4 + (i % 3) * 2, 3 + ((i * 7) % 21)); r.add(P.gem, B.torso, { c: '#d8ccff', glow: 0.7, layer: Skin.bone, at: [a[0], a[1], a[2] + 0.02], scale: [0.026, 0.04, 0.014] }); }
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.066, l = 0.3 - Math.abs(i - 3) * 0.032; r.add(tube([[x * 0.8, 0.2, 0], [x * 1.25, 0.2 + l * 0.6, 0], [x * 1.4, 0.2 + l, -0.02]], [0.022, 0.018, 0.004], { seg: 6, steps: 8 }), B.torso, silver); }
    r.add(tube([[-0.21, 0.2, 0], [0, 0.23, 0.02], [0.21, 0.2, 0]], [0.026], { seg: 7, steps: 12 }), B.torso, silver).add(P.gem, B.torso, { c: hue, glow: 0.9, layer: Skin.bone, at: [0, 0.32, 0.025], scale: [0.08, 0.12, 0.05] });
  } else {
    // A tabard, folded out flat. There is nothing on the shield.
    const s = new THREE.Shape(); s.moveTo(-0.1, 0.46); s.quadraticCurveTo(0, 0.33, 0.1, 0.46); s.lineTo(0.42, 0.42); s.lineTo(0.44, 0.1); s.lineTo(0.27, 0.08); s.lineTo(0.31, -0.5); s.lineTo(0.05, -0.47); s.lineTo(0, -0.4); s.lineTo(-0.05, -0.47); s.lineTo(-0.31, -0.5); s.lineTo(-0.27, 0.08); s.lineTo(-0.44, 0.1); s.lineTo(-0.42, 0.42); s.closePath();
    r.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 8 }), B.torso, { c: hue, layer: Skin.cloth });
    const seam = s.getPoints(8).map(({ x, y }): V3 => [x * 0.94, y * 0.95, 0.045]); r.add(tube([...seam, seam[0]], [0.011], { seg: 5, steps: 150 }), B.torso, { c: '#6a6c7a', layer: Skin.cloth });
    const shield = new THREE.Shape(); shield.moveTo(-0.15, 0.19); shield.lineTo(0.15, 0.19); shield.lineTo(0.15, 0.02); shield.quadraticCurveTo(0.13, -0.12, 0, -0.2); shield.quadraticCurveTo(-0.13, -0.12, -0.15, 0.02); shield.closePath();
    r.add(new THREE.ExtrudeGeometry(shield, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1 }), B.torso, { ...steel('#e4e6f0', 0.7), at: [0, 0.02, 0.04] });
    r.add(P.box, B.torso, { c: '#4a4450', layer: Skin.leather, at: [0, -0.2, 0.045], scale: [0.6, 0.055, 0.03] }).add(new THREE.TorusGeometry(0.04, 0.011, 5, 4).rotateZ(PI / 4), B.torso, { ...brass, at: [0, -0.2, 0.066] });
  }
  return r.build();
}
