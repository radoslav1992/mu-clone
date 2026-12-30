import * as THREE from 'three';
import { PI, along, belt, head, human, lathe, robeSkin, shell } from './parts';
import { B, P, RigBuilder, type PartOpts } from './rig';
import { blade, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';

const steel = (c: string): PartOpts => ({ c, metal: 0.92, layer: Skin.plate });

/** Odo Bram, who fought in the ring until there was nobody left to fight, and has run it since. */
export function pitmaster(r: RigBuilder) {
  const skin: ClayOpts = { c: '#a87c60', layer: Skin.flesh }, boot: ClayOpts = { c: '#33241a', layer: Skin.leather }, hide = { c: '#4a2f20', layer: Skin.leather }, brass = steel('#c39a4e'), red = '#7c222a';
  human(r, { torso: skin, arm: skin, fore: skin, hand: skin, leg: { c: '#4a4038', layer: Skin.cloth }, shin: boot, foot: boot, bulk: 1.3, waist: 1.24 });
  // Straps across the chest, a boss where they meet, and a scar they do not cover.
  for (const s of [-1, 1]) r.add(tube([[s * 0.15, 1.52, -0.07], [s * 0.17, 1.5, 0.08], [s * 0.05, 1.31, 0.172], [-s * 0.13, 1.12, 0.15], [-s * 0.19, 1.05, 0.03]], [0.034], { seg: 6, steps: 18, squash: 0.35 }), B.torso, hide);
  for (const s of [-1, 1]) r.add(tube([[s * 0.15, 1.52, -0.07], [s * 0.1, 1.38, -0.165], [-s * 0.1, 1.16, -0.15], [-s * 0.19, 1.05, -0.03]], [0.034], { seg: 6, steps: 14, squash: 0.35 }), B.torso, hide);
  r.add(lathe([[0, 0.03], [0.045, 0.024], [0.06, 0.008], [0.072, 0]], 20).rotateX(PI / 2), B.torso, { ...brass, at: [0, 1.255, 0.172] }).add(new THREE.TorusGeometry(0.03, 0.007, 6, 18), B.torso, { ...brass, at: [0, 1.255, 0.2] });
  r.add(tube([[0.1, 1.44, 0.142], [0.13, 1.38, 0.148], [0.12, 1.3, 0.146]], [0.004, 0.008, 0.003], { seg: 5, steps: 8 }), B.torso, { c: '#d8a890', layer: Skin.flesh });
  // One iron shoulder, dented, from his last season.
  shell(r, B.armL, [[1.2, 0.1, 0.108, 0, 0.345], [1.32, 0.118, 0.126, 0, 0.325], [1.44, 0.112, 0.118, 0, 0.305], [1.53, 0.05, 0.06, 0, 0.275]], -PI, PI, { ...steel('#7c7a80'), trim: '#c39a4e' }, { seg: 18 });
  for (const q of [-0.7, 0, 0.7]) r.add(P.spike, B.armL, { ...brass, at: [0.405, 1.46, q * 0.08], rot: [q * 0.5, 0, -0.95], scale: [0.034, 0.1, 0.034] });
  shell(r, B.foreL, [[0.92, 0.055, 0.057, 0.008, 0.39], [1.02, 0.066, 0.068, 0.004, 0.384], [1.1, 0.07, 0.073, 0.002, 0.378]], -PI, PI, { ...hide, trim: '#c39a4e' }, { seg: 14, sub: 1 }, true);
  // A sash, a broad belt, and a skirt of studded straps.
  shell(r, B.hips, [[0.93, 0.215, 0.185], [1.03, 0.212, 0.182], [1.1, 0.205, 0.174]], -PI, PI, { c: red, layer: Skin.cloth }, { seg: 22 });
  belt(r, 0.222, 0.192, '#c39a4e', 0.985);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2, c = Math.sin(a), z = Math.cos(a);
    r.add(P.box, B.skirt, { ...hide, at: [c * 0.235, 0.79, z * 0.205], rot: [z * -0.1, a, c * -0.1], scale: [0.085, 0.33, 0.016], skin: robeSkin });
    for (const y of [0.86, 0.76, 0.67]) r.add(P.ball, B.skirt, { ...brass, at: [c * 0.248, y, z * 0.217], scale: 0.022, skin: robeSkin });
  }
  r.add(tube([[-0.16, 0.99, 0.15], [-0.2, 0.86, 0.19], [-0.19, 0.7, 0.2]], [0.022, 0.03, 0.012], { seg: 6, steps: 10, squash: 0.5 }), B.skirt, { c: red, layer: Skin.cloth });
  shell(r, B.shinL, [[0.16, 0.05, 0.056, -0.012, 0.152], [0.34, 0.068, 0.076, -0.01, 0.15], [0.47, 0.076, 0.084, -0.002, 0.147]], -1.3, 1.3, { ...steel('#7c7a80'), trim: '#c39a4e' }, { seg: 14 }, true);
  head(r, { bald: true, skin: '#a87c60', hair: '#8c8780', beard: 0.16 });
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
  const robe: ClayOpts = { c: '#34465e', layer: Skin.cloth }, gown = '#34465e', under = '#c9bda4', silver = steel('#b4bcc8'), ink = '#1a1c2a', page = { c: '#e2d6b8', layer: Skin.cloth };
  human(r, { torso: robe, arm: robe, fore: { c: under, layer: Skin.cloth }, hand: { c: '#c4a08a', layer: Skin.flesh }, leg: { c: '#26222a' }, shin: { c: '#2e241c', layer: Skin.leather }, foot: { c: '#2e241c', layer: Skin.leather }, bulk: 0.88, waist: 0.92 });
  r.add(skirt([[0.03, 0.3, 0.3], [0.4, 0.23, 0.215], [0.8, 0.17, 0.146], [1.1, 0.138, 0.11]], 11, 0.12), B.skirt, { c: under, skin: robeSkin });
  r.add(skirt([[0.06, 0.37, 0.37, -0.05], [0.42, 0.285, 0.265, -0.025], [0.8, 0.198, 0.17, -0.006], [1.1, 0.148, 0.118]], 12, 0.12, 0.46), B.skirt, { c: gown, skin: robeSkin });
  // An apron that has met more ink than soap.
  shell(r, B.skirt, [[0.36, 0.265, 0.262, 0.02], [0.7, 0.215, 0.2, 0.01], [1.04, 0.158, 0.134]], -0.72, 0.72, { c: '#8a7a5e', layer: Skin.leather, skin: robeSkin }, { inner: true, seg: 14 });
  for (const [x, y, q] of [[0.05, 0.72, 0.05], [-0.07, 0.6, 0.035], [0.01, 0.5, 0.045]] as const) r.add(P.ball, B.skirt, { c: ink, layer: Skin.cloth, at: [x, y, 0.228 + (0.72 - y) * 0.16], scale: [q, q * 1.5, 0.012], skin: robeSkin });
  belt(r, 0.166, 0.14, '#b4bcc8', 1.05);
  r.pair(skirt([[0.86, 0.1, 0.122, -0.03], [0.99, 0.078, 0.088, -0.014], [1.12, 0.06, 0.064, -0.004], [1.2, 0.057, 0.061]], 7, 0.12).map((g) => g.translate(0.382, 0, 0)), B.foreL, { c: gown });
  // A mantle of grey wool, and the chain of her office on it.
  r.add(skirt([[1.24, 0.29, 0.215, -0.02], [1.38, 0.262, 0.19, -0.014], [1.5, 0.16, 0.128], [1.58, 0.084, 0.084]], 12, 0.08), B.torso, { c: '#8c8a90' });
  const chain = Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12 - 0.5) * 2.5; return [Math.sin(a) * 0.185, 1.3 + (1 - Math.cos(a)) * 0.27, 0.215 - (1 - Math.cos(a)) * 0.15]; });
  chain.forEach((p, i) => { r.add(new THREE.TorusGeometry(0.017, 0.0055, 5, 12), B.torso, { ...silver, at: p, rot: [i % 2 ? 0.3 : 1.3, 0, 0] }); });
  r.add(lathe([[0, 0.012], [0.03, 0.01], [0.044, 0]], 18).rotateX(PI / 2), B.torso, { ...silver, at: [0, 1.265, 0.225] }).add(P.gem, B.torso, { c: '#9fc4ff', glow: 0.5, at: [0, 1.265, 0.24], scale: [0.03, 0.03, 0.014] });
  head(r, { hair: '#a8a6ac', soft: true, skin: '#c4a08a' });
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
