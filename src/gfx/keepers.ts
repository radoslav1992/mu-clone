import * as THREE from 'three';
import { girdle, greave, skirtOf, spaulders } from './armoury';
import { Page } from './figures';
import { apron, bootTop, bracer, cloth, fleshOf, frontOf, hide, metal, person, smith, vest } from './folk';
import { chamferBox } from './kit';
import { PI, along, lathe, robeSkin } from './parts';
import { B, P, RigBuilder, type PartOpts, type Weights } from './rig';
import { blade, tube, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { baldric, beard, bell, crackOn, mantlet } from './tailor';

const steel = (c: string): PartOpts => ({ c, metal: 0.92, layer: Skin.plate });

/** Odo Bram, who fought in the ring until there was nobody left to fight, and has run it since. */
export function pitmaster(r: RigBuilder) {
  const skin = fleshOf(Page.weathered), leather = { c: '#4a2f20', layer: Skin.leather }, brass = steel('#c39a4e'), red = '#7c222a';
  const f = person(r, 'stout', { page: Page.weathered, chest: skin, hands: hide('#4a2f20', 0.003), leg: cloth('#4a4038'), shin: hide('#33241a', 0.007), waist: 0.06, bare: true }), hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  // Straps across the chest, a boss where they meet, and a scar they do not cover.
  for (const left of [true, false]) baldric(r, f, '#4a2f20', { left, wide: 0.06, off: left ? 0.008 : 0.012, trim: '#8a6238' });
  const boss = frontOf(f, (sh + hip) / 2 + 0.045, 0, null, 0.02); r.add(lathe([[0, 0.03], [0.045, 0.024], [0.06, 0.008], [0.072, 0]], 20).rotateX(PI / 2), B.torso, { ...brass, at: boss, fit: true }).add(new THREE.TorusGeometry(0.03, 0.007, 6, 18), B.torso, { ...brass, at: [boss[0], boss[1], boss[2] + 0.027], fit: true });
  crackOn(r, f, 'torso', B.torso, [[f.t('torso', sh - 0.04), 24], [f.t('torso', sh - 0.1), 30], [f.t('torso', sh - 0.17), 27]], 0.006, '#d8a890', { glow: 0, off: 0.001 });
  // One iron shoulder, dented, from his last season.
  const iron = metal('#7c7a80', '#c39a4e'), h = smith({ bulk: 1.08, lames: 4 });
  spaulders(r, f, iron, h, { one: true });
  for (const q of [-0.7, 0, 0.7]) r.add(P.spike, B.armL, { ...brass, at: [0.415, 1.47, q * 0.08], rot: [q * 0.5, 0, -0.95], scale: [0.034, 0.1, 0.034] });
  bracer(r, f, '#4a2f20', '#c39a4e', { from: 0.3 });
  // A sash, a broad belt, and a skirt of studded straps.
  girdle(r, f, { c: red, trim: '#c39a4e', wide: 0.15, off: 0.014, y: hip + 0.1, pouches: 0, plain: true }); girdle(r, f, { trim: '#c39a4e', wide: 0.066, off: 0.022, y: hip + 0.055, pouches: 0 });
  skirtOf(r, f, cloth('#3a2c24') as { c: string; layer: Skin }, 0.72, { folds: 9, depth: 0.012, flare: 0.14, from: hip + 0.05 });
  const strap = f.radius('torso', 0.98, PI / 2) + 0.05, deep = f.radius('torso', 0.98, 0) + 0.05, sway: Weights = (x, y) => { const k = (1 - THREE.MathUtils.smoothstep(y, 0.66, hip)) * 0.7, l = THREE.MathUtils.smoothstep(x, -0.16, 0.16); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2, c = Math.sin(a), z = Math.cos(a), at = (y: number, o = 0): V3 => [c * (strap + (hip - y) * 0.16 + o), y, z * (deep + (hip - y) * 0.14 + o) + f.seg.torso.a[2]];
    r.add(chamferBox(0.074, 0.32, 0.012, 0.004), B.skirt, { ...leather, at: at(hip - 0.13), rot: [z * -0.15, a, c * 0.15], skin: sway, fit: true });
    for (const y of [0.06, 0.15, 0.24]) r.add(P.ball, B.skirt, { ...brass, at: at(hip - y, 0.008), scale: 0.02, skin: sway, fit: true });
  }
  greave(r, f, iron, smith()); bootTop(r, f, '#33241a', 0.1);
  beard(r, f, '#8c8780', 0.13);
  // A patch over the left eye, and a ring in one ear.
  r.add(P.ball, B.head, { c: '#1c1614', layer: Skin.leather, at: [0.034, 1.777, 0.083], scale: [0.05, 0.044, 0.024] }).add(tube([[0.05, 1.786, 0.08], [0.09, 1.81, 0.0], [0.05, 1.83, -0.1], [-0.05, 1.85, -0.09], [-0.088, 1.845, 0.0], [-0.03, 1.81, 0.092], [0.02, 1.788, 0.092]], [0.005], { seg: 5, steps: 28 }), B.head, { c: '#1c1614', layer: Skin.leather }).add(new THREE.TorusGeometry(0.016, 0.004, 6, 16).rotateY(PI / 2), B.head, { ...brass, at: [-0.094, 1.73, -0.004] });
  // His staff carries the sign of the house: a ring with nothing in it.
  r.add(tube([along(-0.84), along(1.0)], [0.02, 0.021], { seg: 9, steps: 5 }), B.main, { c: '#4c3524', layer: Skin.leather });
  for (const z of [-0.84, -0.2, 0.2, 0.98]) r.add(P.cyl, B.main, { ...brass, at: along(z), rot: [PI / 2, 0, 0], scale: [0.056, 0.05, 0.056] });
  r.add(new THREE.TorusGeometry(0.15, 0.022, 10, 34).rotateX(PI / 2), B.main, { ...brass, at: along(1.17) });
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 3.6; r.add(P.spike, B.main, { ...brass, at: along(1.17 + Math.cos(a) * 0.185, Math.sin(a) * 0.185), rot: [PI / 2, 0, 0], scale: [0.026, 0.06, 0.026] }); }
  for (const x of [-0.05, 0.05]) r.add(tube([along(1.02, x, 0.02), along(0.9, x * 1.6, 0.05), along(0.76, x * 1.4, 0.04)], [0.012, 0.022, 0.006], { seg: 5, steps: 10, squash: 0.4 }), B.main, { c: red, layer: Skin.cloth });
  // The bell he starts a round with.
  const at = (y: number, z = 0): V3 => [0.395, 0.82 + y, 0.06 + z];
  r.add(P.cyl, B.off, { c: '#4c3524', layer: Skin.leather, at: at(0.02), scale: [0.036, 0.13, 0.036] }).add(lathe([[0.02, 0.0], [0.05, -0.02], [0.062, -0.09], [0.076, -0.15], [0.098, -0.19], [0.088, -0.19], [0.05, -0.1]], 22), B.off, { ...brass, at: at(-0.04) }).add(P.ball, B.off, { ...steel('#5a565c'), at: at(-0.22), scale: 0.04 });
}

/** Ysolde Marrick, who has written down the name of every company that ever swore to stand together. */
export function rollkeeper(r: RigBuilder) {
  const gown = '#34465e', under = '#c9bda4', silver = steel('#b4bcc8'), ink = '#1a1c2a', page = { c: '#e2d6b8', layer: Skin.cloth };
  const f = person(r, 'dame', { page: Page.woman, hair: 'bob02', dye: '#a8a6ac', chest: cloth(gown, 0.005), fore: cloth(under), leg: cloth('#26222a'), shin: hide('#2e241c'), feet: hide('#2e241c', 0.006), waist: 0.1 }), hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  skirtOf(r, f, { c: under, layer: Skin.cloth }, 0.04, { folds: 11, depth: 0.018, flare: 0.14 });
  skirtOf(r, f, { c: gown, layer: Skin.cloth, trim: '#8c96a8' }, 0.07, { folds: 12, depth: 0.026, flare: 0.19, open: 24, off: 0.026, band: 0.01, lining: '#1c2634' });
  vest(r, f, '#2a3a50', '#8c96a8', { gap: 9, layer: Skin.cloth });
  // An apron that has met more ink than soap.
  apron(r, f, '#8a7a5e', undefined, 0.36);
  for (const [x, y, q] of [[0.05, 0.72, 0.05], [-0.07, 0.6, 0.035], [0.01, 0.5, 0.045]] as const) r.add(P.ball, B.skirt, { c: ink, layer: Skin.cloth, at: [x, y, 0.2 + (hip - y) * 0.1], scale: [q, q * 1.5, 0.012], skin: robeSkin, fit: true });
  girdle(r, f, { trim: '#b4bcc8', off: 0.034, pouches: 2, y: hip + 0.085 });
  bell(r, f, { c: gown, trim: '#8c96a8' }, { wide: 0.055, drop: 0.09 });
  // A mantle of grey wool, and the chain of her office on it.
  mantlet(r, f, { c: '#8c8a90' }, sh - 0.12, { off: 0.018, folds: 12 });
  const w = new THREE.Vector3();
  for (let i = 0; i < 17; i++) { const a = (i / 16 - 0.5) * 1.9, y = sh - 0.13 + (1 - Math.cos(a)) * 0.34; f.at('torso', f.t('torso', y), a, 0.05, 1, w); r.add(new THREE.TorusGeometry(0.014, 0.0045, 5, 12), B.torso, { ...silver, at: [w.x, w.y, w.z], rot: [i % 2 ? 0.3 : 1.3, a, 0], fit: true }); }
  const seal = frontOf(f, sh - 0.16, 0, null, 0.052); r.add(lathe([[0, 0.012], [0.03, 0.01], [0.044, 0]], 18).rotateX(PI / 2), B.torso, { ...silver, at: seal, fit: true }).add(P.gem, B.torso, { c: '#9fc4ff', glow: 0.5, at: [seal[0], seal[1], seal[2] + 0.014], scale: [0.03, 0.03, 0.014], fit: true });
  // Hair pinned up with the pen she can never find.
  r.add(new THREE.IcosahedronGeometry(1, 2), B.head, { c: '#a8a6ac', layer: Skin.hair, at: [0, 1.88, -0.105], scale: [0.058, 0.052, 0.05] }).add(new THREE.TorusGeometry(0.042, 0.012, 6, 20), B.head, { c: '#8e8c94', layer: Skin.hair, at: [0, 1.882, -0.112], rot: [0.3, 0, 0] });
  r.add(tube([[-0.11, 1.84, -0.13], [0.02, 1.89, -0.1], [0.16, 1.95, -0.08]], [0.004, 0.005, 0.003], { seg: 5, steps: 6 }), B.head, { c: '#efe6d2', layer: Skin.bone }).add(blade([[0, 0.004, 0.003], [0.06, 0.026, 0.004], [0.14, 0.018, 0.003], [0.18, 0.002, 0.002]]).rotateY(1.2).rotateX(-0.35), B.head, { c: '#efe6d2', layer: Skin.hair, at: [0.07, 1.915, -0.09] });
  // Spectacles.
  for (const s of [-1, 1]) r.add(new THREE.TorusGeometry(0.024, 0.0035, 6, 20), B.head, { ...silver, at: [s * 0.034, 1.772, 0.103] }).add(tube([[s * 0.057, 1.775, 0.1], [s * 0.084, 1.78, 0.05], [s * 0.088, 1.775, -0.01]], [0.003], { seg: 4, steps: 6 }), B.head, silver);
  r.add(tube([[-0.011, 1.776, 0.106], [0, 1.781, 0.11], [0.011, 1.776, 0.106]], [0.003], { seg: 4, steps: 4 }), B.head, silver);
  // A pen in one hand. In the other a roll of names that goes on longer than she has patience for.
  r.add(tube([along(-0.03), along(0.16, 0.01, 0.02), along(0.36, 0.03, 0.05)], [0.006, 0.006, 0.003], { seg: 5, steps: 8 }), B.main, { c: '#efe6d2', layer: Skin.bone }).add(blade([[0, 0.005, 0.003], [0.08, 0.04, 0.004], [0.2, 0.03, 0.003], [0.27, 0.002, 0.002]]), B.main, { c: '#dfe6f0', layer: Skin.hair, at: along(0.13, 0.012, 0.018), rot: [-0.14, 0.1, 0.4] });
  const hold = (x: number, y: number, z: number): V3 => [0.4 + x, 0.86 + y, 0.07 + z];
  for (const y of [0.0]) r.add(P.cyl, B.off, { ...page, at: hold(0, y, 0), rot: [0, 0, PI / 2], scale: [0.085, 0.3, 0.085] });
  for (const x of [-1, 1]) r.add(P.cyl, B.off, { c: '#6a3f2c', layer: Skin.leather, at: hold(x * 0.18, 0, 0), rot: [0, 0, PI / 2], scale: [0.03, 0.08, 0.03] }).add(P.ball, B.off, { ...silver, at: hold(x * 0.225, 0, 0), scale: 0.045 });
  const sheet = new THREE.PlaneGeometry(0.28, 0.62, 1, 12).translate(0, -0.31, 0), p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, 0.042 + Math.sin(-y * 5.2) * 0.035 - Math.max(0, -y - 0.45) * 0.6); }
  sheet.computeVertexNormals();
  const behind = sheet.clone().scale(1, 1, 1), idx = behind.index!;
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); }
  behind.computeVertexNormals();
  r.add(sheet, B.off, { ...page, at: hold(0, 0, 0) }).add(behind, B.off, { ...page, at: hold(0, 0, -0.002) });
  for (let i = 0; i < 11; i++) r.add(P.box, B.off, { c: ink, layer: Skin.cloth, at: hold(-0.02 + (i % 3) * 0.008, -0.07 - i * 0.042, 0.047 + Math.sin((0.07 + i * 0.042) * 5.2) * 0.035), scale: [0.16 + (i % 4) * 0.015, 0.011, 0.004] });
}
