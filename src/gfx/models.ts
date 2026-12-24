import * as THREE from 'three';
import type { ClassId } from '../../shared/data';
import type { Appearance } from '../../shared/protocol';
import { B, P, RigBuilder } from './rig';

interface Metal { main: string; trim: string; cloth: string; metal: number }
/** One palette per gear tier: worn leather, bone and steel, cinder bronze, dreadsteel, wyrm crimson. */
const TIERS: Metal[] = [
  { main: '#6d5a45', trim: '#8a7a62', cloth: '#4c4336', metal: 0.12 },
  { main: '#a9a290', trim: '#d6caa6', cloth: '#4b4638', metal: 0.65 },
  { main: '#8f4f30', trim: '#e09a4a', cloth: '#552a1e', metal: 0.8 },
  { main: '#4d587a', trim: '#aab8dc', cloth: '#23263c', metal: 0.95 },
  { main: '#7c1f33', trim: '#f0bd62', cloth: '#2c0f18', metal: 0.95 },
];
const SKIN = '#c49a78';
const cache = new Map<string, THREE.BufferGeometry>();
const lathe = (pts: [number, number][], seg = 14) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** Cloth panel hanging from y=0 to y=-1, flaring outward. */
function drape(w0: number, w1: number, len: number, bow: number) {
  const g = new THREE.PlaneGeometry(1, 1, 5, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i), x = p.getX(i);
    const w = w0 + (w1 - w0) * t;
    p.setXYZ(i, x * w, -t * len, -Math.sin(t * 2) * bow - Math.cos(x * 9) * 0.03 * t + x * x * 0.35);
  }
  g.computeVertexNormals();
  const back = g.clone();
  back.scale(1, 1, 1);
  const ix = back.index!;
  const arr = ix.array as Uint16Array;
  for (let i = 0; i < arr.length; i += 3) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
  const nn = back.attributes.normal;
  for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
  return [g, back];
}

function greatsword(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1];
  const len = 1.25 + tier * 0.09, wide = 0.13 + tier * 0.018;
  const x = -0.39, y = 0.86, z = 0.04;
  const o = { slot: 1 };
  r.add(P.cyl, B.main, { c: '#2e2119', at: [x, y, z - 0.08], rot: [Math.PI / 2, 0, 0], scale: [0.05, 0.42, 0.05], ...o });
  r.add(P.gem, B.main, { c: t.trim, metal: 0.8, at: [x, y, z - 0.33], scale: 0.12, ...o });
  r.add(P.box, B.main, { c: t.trim, metal: 0.8, at: [x, y, z + 0.16], scale: [0.09, 0.36 + tier * 0.03, 0.07], ...o });
  if (tier >= 3) {
    for (const s of [-1, 1]) r.add(P.spike, B.main, { c: t.trim, metal: 0.8, at: [x, y + s * (0.22 + tier * 0.015), z + 0.22], rot: [s * -0.7 + (s < 0 ? Math.PI : 0), 0, 0], scale: [0.07, 0.2, 0.07], ...o });
  }
  const blade = new THREE.Shape();
  const w = wide / 2;
  blade.moveTo(-w, 0); blade.lineTo(-w * (tier >= 4 ? 1.35 : 1.05), len * 0.72); blade.lineTo(0, len); blade.lineTo(w * 1.05, len * 0.78); blade.lineTo(w, 0);
  const g = new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -0.006);
  // Blade runs along +z so that it points up when the forearm is raised. Its edge faces the swing.
  r.add(g, B.main, { c: tier === 1 ? '#8b8078' : tier === 5 ? '#c98a92' : '#c4cad6', metal: 0.95, shade: 0.8, at: [x, y, z + 0.18], rot: [Math.PI / 2, Math.PI / 2, 0], ...o });
  r.add(P.box, B.main, { c: tier >= 3 ? t.trim : '#5d5650', metal: 0.9, glow: tier === 5 ? 0.6 : 0, at: [x, y, z + 0.18 + len * 0.36], scale: [0.045, 0.03, len * 0.66], ...o });
}

function staff(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1];
  const x = -0.39, y = 0.86, z = 0.04, o = { slot: 1 };
  const orb = ['#e8a24a', '#7de0a0', '#ff6a2a', '#8f6bff', '#f04a8a'][tier - 1];
  r.add(P.cyl, B.main, { c: tier >= 4 ? '#2a2436' : '#4a3524', metal: tier >= 4 ? 0.6 : 0.05, at: [x, y, z + 0.1], rot: [Math.PI / 2, 0, 0], scale: [0.055, 1.9, 0.055], ...o });
  for (const k of [0.35, 0.95]) r.add(P.ring, B.main, { c: t.trim, metal: 0.8, at: [x, y, z + k], scale: 0.1, ...o });
  const top = z + 1.18;
  const n = 2 + Math.min(3, tier);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    r.add(P.spike, B.main, { c: t.trim, metal: 0.8, at: [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, top], rot: [Math.PI / 2, 0, 0], scale: [0.045, 0.3 + tier * 0.02, 0.045], ...o });
  }
  r.add(P.ball, B.main, { c: orb, glow: 1, at: [x, y, top + 0.05], scale: 0.15 + tier * 0.012, shade: 0.9, ...o });
}

function bow(r: RigBuilder, tier: number) {
  const t = TIERS[tier - 1];
  const x = 0.39, y = 0.86, z = 0.04, o = { slot: 1 };
  const reach = 0.62 + tier * 0.035;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, -reach), new THREE.Vector3(0, 0.02, -reach * 0.72), new THREE.Vector3(0, -0.08, -reach * 0.3),
    new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, -0.08, reach * 0.3), new THREE.Vector3(0, 0.02, reach * 0.72), new THREE.Vector3(0, 0.2, reach),
  ]);
  r.add(new THREE.TubeGeometry(curve, 18, 0.024 + tier * 0.002, 6), B.off, { c: tier >= 3 ? t.main : '#5a3d25', metal: tier >= 3 ? 0.7 : 0.05, at: [x, y, z], shade: 0.95, ...o });
  r.add(P.box, B.off, { c: '#dcd3c0', glow: tier >= 4 ? 0.5 : 0.1, at: [x, y + 0.2, z], scale: [0.007, 0.007, reach * 2], ...o });
  r.add(P.cyl, B.off, { c: '#2b1e16', at: [x, y - 0.02, z], rot: [Math.PI / 2, 0, 0], scale: [0.065, 0.2, 0.065], ...o });
  if (tier >= 2) for (const s of [-1, 1]) {
    r.add(P.spike, B.off, { c: t.trim, metal: 0.8, at: [x, y - 0.08, z + s * reach * 0.42], rot: [Math.PI + s * 0.5, 0, 0], scale: [0.05, 0.16 + tier * 0.03, 0.07], ...o });
  }
}

function legs(r: RigBuilder, c: string, boot: string, metal: number, slot = 0) {
  r.pair(P.taperUp, B.legL, B.legR, { c, metal: metal * 0.7, slot, at: [0.145, 0.75, 0], scale: [0.21, 0.5, 0.23] });
  r.pair(P.taperUp, B.shinL, B.shinR, { c: boot, metal, slot, at: [0.15, 0.31, 0], scale: [0.18, 0.46, 0.2] });
  r.pair(P.box, B.shinL, B.shinR, { c: boot, metal, slot, at: [0.15, 0.055, 0.055], scale: [0.15, 0.11, 0.31] });
}
function arms(r: RigBuilder, upper: string, fore: string, hand: string, metal: number, slot = 0) {
  r.pair(P.taperUp, B.armL, B.armR, { c: upper, metal: metal * 0.6, slot, at: [0.35, 1.34, 0], scale: [0.16, 0.36, 0.17] });
  r.pair(P.taperUp, B.foreL, B.foreR, { c: fore, metal, slot, at: [0.38, 1.03, 0], scale: [0.16, 0.3, 0.17] });
  r.pair(P.ball, B.foreL, B.foreR, { c: hand, metal: metal * 0.8, slot, at: [0.39, 0.86, 0.01], scale: 0.13 });
}
function face(r: RigBuilder, hair: string) {
  r.add(P.cyl, B.head, { c: SKIN, at: [0, 1.6, 0], scale: [0.14, 0.12, 0.14] });
  r.add(P.ball, B.head, { c: SKIN, at: [0, 1.78, 0.01], scale: [0.25, 0.31, 0.27] });
  r.add(P.dome, B.head, { c: hair, at: [0, 1.79, -0.015], scale: [0.29, 0.34, 0.31] });
  r.add(P.box, B.head, { c: hair, at: [0, 1.72, -0.11], scale: [0.25, 0.24, 0.1] });
  r.pair(P.ball, B.head, B.head, { c: '#1a1210', at: [0.05, 1.79, 0.135], scale: [0.035, 0.022, 0.02] });
}

function knight(r: RigBuilder, a: Appearance) {
  const at = a.armor?.[0] ?? 0;
  const t = TIERS[Math.max(0, at - 1)];
  const s = { slot: 3 };
  const m = at ? t.metal : 0;
  const plate = at ? t.main : '#5b4a3a';
  legs(r, t.cloth, plate, m, 3);
  if (at >= 2) r.pair(P.dome, B.shinL, B.shinR, { c: t.trim, metal: m, at: [0.15, 0.52, 0.05], rot: [0.9, 0, 0], scale: [0.2, 0.2, 0.2], ...s });
  r.add(P.taperUp, B.torso, { c: plate, metal: m, at: [0, 1.34, 0], scale: [0.62, 0.48, 0.42], ...s });
  r.add(P.ball, B.torso, { c: plate, metal: m, at: [0, 1.4, 0.07], scale: [0.54, 0.4, 0.38], ...s });
  r.add(P.box, B.torso, { c: t.trim, metal: m, at: [0, 1.38, 0.235], scale: [0.045, 0.34, 0.05], ...s });
  r.add(P.cyl, B.hips, { c: '#2c2019', at: [0, 1.06, 0], scale: [0.47, 0.1, 0.34] });
  r.add(P.box, B.hips, { c: t.trim, metal: Math.max(0.5, m), at: [0, 1.06, 0.17], scale: [0.12, 0.1, 0.04] });
  for (const k of [-0.16, 0, 0.16]) r.add(P.box, B.skirt, { c: k ? plate : t.cloth, metal: k ? m : 0, at: [k * 1.05, 0.9, 0.15], rot: [-0.14, 0, k * 0.5], scale: [0.15, 0.32, 0.035], ...s });
  r.add(P.box, B.skirt, { c: t.cloth, at: [0, 0.86, -0.15], rot: [0.14, 0, 0], scale: [0.4, 0.42, 0.035] });
  const w = 0.3 + at * 0.03;
  r.pair(P.dome, B.armL, B.armR, { c: plate, metal: m, at: [0.38, 1.47, 0], rot: [0, 0, -0.42], scale: [w, w * 0.95, w * 1.05], ...s });
  if (at >= 2) r.pair(P.ring, B.armL, B.armR, { c: t.trim, metal: m, at: [0.38, 1.475, 0], rot: [Math.PI / 2, -0.42, 0], scale: [w * 0.96, w * 1.02, 0.6], ...s });
  if (at >= 3) r.pair(P.spike, B.armL, B.armR, { c: t.trim, metal: m, at: [0.47, 1.65 + at * 0.01, 0], rot: [0, 0, -0.6], scale: [0.09, 0.14 + at * 0.045, 0.09], ...s });
  if (at >= 4) r.pair(P.spike, B.armL, B.armR, { c: t.trim, metal: m, at: [0.42, 1.6, -0.13], rot: [-0.7, 0, -0.5], scale: [0.07, 0.24, 0.07], ...s });
  arms(r, t.cloth, plate, plate, m, 3);
  if (at >= 4) for (const g of drape(0.5, 0.78, 1.2, 0.16)) r.add(g, B.cape, { c: t.cloth, at: [0, 1.52, -0.19], shade: 0.55 });

  const h = a.helmet?.[0] ?? 0;
  if (!h) return face(r, '#3a2a1e');
  const k = TIERS[h - 1], hs = { slot: 2, metal: k.metal };
  r.add(P.cyl, B.head, { c: '#2a221c', at: [0, 1.6, 0], scale: [0.17, 0.12, 0.17] });
  r.add(P.ball, B.head, { c: '#120d0b', at: [0, 1.77, 0.01], scale: [0.26, 0.3, 0.27] });
  r.add(P.dome, B.head, { c: k.main, at: [0, 1.78, 0], scale: [0.34, 0.4, 0.36], ...hs });
  r.pair(P.box, B.head, B.head, { c: k.main, at: [0.125, 1.71, 0.065], rot: [0, 0.5, 0], scale: [0.07, 0.24, 0.2], ...hs });
  r.add(P.box, B.head, { c: k.main, at: [0, 1.71, -0.13], scale: [0.26, 0.24, 0.08], ...hs });
  r.add(P.box, B.head, { c: k.trim, at: [0, 1.835, 0.165], scale: [0.29, 0.04, 0.05], ...hs });
  r.add(P.box, B.head, { c: k.trim, at: [0, 1.75, 0.175], scale: [0.035, 0.16, 0.035], ...hs });
  if (h >= 3) r.add(P.box, B.head, { c: k.trim, at: [0, 1.97, -0.03], rot: [0.12, 0, 0], scale: [0.03, 0.14, 0.34], ...hs });
  if (h >= 4) r.pair(P.cone, B.head, B.head, { c: k.trim, at: [0.21, 1.96, -0.02], rot: [-0.2, 0, -0.75], scale: [0.08, 0.3 + (h - 4) * 0.12, 0.08], ...hs });
}

function warlock(r: RigBuilder, a: Appearance) {
  const at = Math.max(1, a.armor?.[0] ?? 1);
  const t = TIERS[at - 1];
  const robe = ['#3d3348', '#4a4636', '#5a2a22', '#2a2c52', '#431427'][at - 1];
  const s = { slot: 3 };
  legs(r, '#2a2320', '#2a2320', 0);
  const skirt = lathe([[0.47, 0.1], [0.4, 0.35], [0.31, 0.7], [0.23, 1.06]]);
  r.add(skirt, B.skirt, { c: robe, shade: 0.5, ...s });
  r.add(new THREE.TorusGeometry(0.465, 0.028, 5, 18), B.skirt, { c: t.trim, metal: 0.6, at: [0, 0.12, 0], rot: [Math.PI / 2, 0, 0], ...s });
  r.add(P.taperUp, B.torso, { c: robe, at: [0, 1.32, 0], scale: [0.54, 0.52, 0.36], ...s });
  r.add(P.box, B.torso, { c: t.trim, metal: 0.6, at: [0, 1.28, 0.165], scale: [0.09, 0.5, 0.04], ...s });
  r.add(P.box, B.skirt, { c: t.trim, metal: 0.6, at: [0, 0.72, 0.3], rot: [-0.26, 0, 0], scale: [0.1, 0.62, 0.03], ...s });
  r.add(P.cyl, B.hips, { c: t.trim, metal: 0.6, at: [0, 1.07, 0], scale: [0.49, 0.07, 0.36], ...s });
  r.add(lathe([[0.4, 1.33], [0.33, 1.46], [0.16, 1.6]]), B.torso, { c: t.cloth, shade: 0.7, ...s });
  if (at >= 2) r.pair(P.spike, B.torso, B.torso, { c: t.trim, metal: 0.8, at: [0.36, 1.5, 0], rot: [0, 0, -0.9], scale: [0.12, 0.2 + at * 0.05, 0.2], ...s });
  if (at >= 4) for (const k of [-0.1, 0.1]) r.add(P.box, B.torso, { c: t.trim, metal: 0.8, at: [k * 2, 1.72, -0.14], rot: [-0.3, 0, -k * 4], scale: [0.09, 0.36, 0.03], ...s });
  r.pair(P.taper, B.armL, B.armR, { c: robe, at: [0.35, 1.32, 0], scale: [0.21, 0.4, 0.22], ...s });
  r.pair(P.taper, B.foreL, B.foreR, { c: robe, at: [0.38, 1.02, 0], scale: [0.27, 0.32, 0.27], ...s });
  r.pair(P.ball, B.foreL, B.foreR, { c: SKIN, at: [0.39, 0.86, 0.01], scale: 0.11 });
  // Hood with a dark hollow and two eyes in it.
  const h = a.helmet?.[0] ?? 0;
  const ht = TIERS[Math.max(0, h - 1)];
  const hc = h ? ['#3d3348', '#55503e', '#6a3024', '#30335e', '#55192f'][h - 1] : robe;
  const hood = lathe([[0.03, 2.1], [0.13, 2.03], [0.2, 1.88], [0.21, 1.74], [0.18, 1.6]], 12);
  r.add(P.ball, B.head, { c: '#0c0810', at: [0, 1.77, 0.05], scale: [0.27, 0.33, 0.27] });
  r.add(hood, B.head, { c: hc, slot: 2, at: [0, 0.01, -0.035], shade: 0.65 });
  r.add(P.cone, B.head, { c: hc, slot: 2, at: [0, 2.02, -0.14], rot: [-0.9, 0, 0], scale: [0.17, 0.32, 0.17] });
  r.add(new THREE.TorusGeometry(0.15, 0.03, 6, 16), B.head, { c: ht.trim, metal: 0.6, slot: 2, at: [0, 1.79, 0.15], scale: [0.95, 1.15, 1] });
  r.pair(P.ball, B.head, B.head, { c: ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98'][Math.max(0, h - 1)], glow: 1.4, at: [0.05, 1.79, 0.175], scale: [0.04, 0.026, 0.03] });
  if (h >= 3) r.add(P.gem, B.head, { c: ht.trim, glow: 0.8, slot: 2, at: [0, 2.0, 0.12], scale: 0.08 });
}

function ranger(r: RigBuilder, a: Appearance) {
  const at = Math.max(1, a.armor?.[0] ?? 1);
  const t = TIERS[at - 1];
  const leaf = ['#40492f', '#4e5a3e', '#6b3f28', '#2c4657', '#5a1f38'][at - 1];
  const s = { slot: 3 };
  const m = t.metal * 0.7;
  legs(r, '#4a3c2c', at >= 3 ? t.main : '#38291c', m, 3);
  r.add(P.taperUp, B.torso, { c: at >= 2 ? t.main : '#5a4530', metal: m, at: [0, 1.33, 0], scale: [0.5, 0.5, 0.34], ...s });
  r.add(P.box, B.torso, { c: t.trim, metal: m, at: [0, 1.33, 0.13], rot: [0, 0, 0.62], scale: [0.06, 0.6, 0.12], ...s });
  r.add(P.cyl, B.hips, { c: '#2c2019', at: [0, 1.06, 0], scale: [0.42, 0.09, 0.31] });
  r.add(lathe([[0.31, 0.68], [0.26, 0.86], [0.2, 1.06]], 10), B.skirt, { c: leaf, shade: 0.6, ...s });
  if (at >= 2) r.pair(P.dome, B.armL, B.armR, { c: t.main, metal: t.metal, at: [0.36, 1.46, 0], rot: [0, 0, -0.5], scale: [0.25, 0.22, 0.27], ...s });
  if (at >= 4) r.pair(P.spike, B.armL, B.armR, { c: t.trim, metal: 0.8, at: [0.45, 1.58, 0], rot: [0, 0, -1], scale: [0.07, 0.26, 0.12], ...s });
  arms(r, '#5c4a36', at >= 3 ? t.main : '#3c2c1e', SKIN, m, 3);
  for (const g of drape(0.52, 0.9, 1.22, 0.2)) r.add(g, B.cape, { c: leaf, at: [0, 1.53, -0.15], shade: 0.5 });
  r.add(lathe([[0.36, 1.38], [0.3, 1.5], [0.15, 1.61]], 12), B.torso, { c: leaf, shade: 0.75 });
  // Quiver.
  r.add(P.cyl, B.torso, { c: '#3b2818', at: [-0.13, 1.42, -0.24], rot: [0.1, 0, 0.42], scale: [0.14, 0.52, 0.14] });
  for (const [x, z] of [[-0.03, 0], [0.03, 0.02], [0, -0.03]]) r.add(P.box, B.torso, { c: '#d9d0bc', at: [-0.255 + x, 1.74, -0.24 + z], rot: [0.1, 0, 0.42], scale: [0.03, 0.12, 0.012] });

  const h = a.helmet?.[0] ?? 0;
  if (!h) return face(r, '#7a5a34');
  const k = TIERS[h - 1];
  face(r, '#7a5a34');
  const hc = ['#40492f', '#5c6a48', '#7a4a2e', '#33536a', '#6a2440'][h - 1];
  r.add(lathe([[0.02, 2.02], [0.14, 1.97], [0.19, 1.85], [0.18, 1.62]], 12), B.head, { c: hc, slot: 2, at: [0, 0.0, -0.06], shade: 0.7 });
  r.add(new THREE.TorusGeometry(0.155, 0.025, 5, 16, Math.PI * 1.15), B.head, { c: k.trim, metal: k.metal, slot: 2, at: [0, 1.82, 0.08], rot: [-0.25, 0, -0.24], scale: [1, 1.05, 1] });
  if (h >= 3) r.pair(P.spike, B.head, B.head, { c: k.trim, metal: 0.8, slot: 2, at: [0.17, 1.93, -0.02], rot: [-0.55, 0, -0.35], scale: [0.05, 0.3, 0.1] });
  if (h >= 4) r.add(P.gem, B.head, { c: '#a8f0d8', glow: 0.9, slot: 2, at: [0, 1.96, 0.13], scale: [0.06, 0.1, 0.05] });
}

export function heroGeometry(cls: ClassId, a: Appearance) {
  const key = `${cls}|${a.helmet?.[0] ?? 0}|${a.armor?.[0] ?? 0}|${a.weapon?.[0] ?? 0}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();
    if (cls === 'knight') knight(r, a); else if (cls === 'warlock') warlock(r, a); else ranger(r, a);
    const w = a.weapon?.[0];
    if (w) (cls === 'knight' ? greatsword : cls === 'warlock' ? staff : bow)(r, w);
    cache.set(key, (g = r.build()));
  }
  return g;
}

// ---------------------------------------------------------------- monsters

function skeleton(r: RigBuilder, skin: number) {
  const bone = skin ? '#a89878' : '#cfc4a6', dark = '#6a5e48';
  const thin = { c: bone };
  r.pair(P.cyl, B.legL, B.legR, { ...thin, at: [0.12, 0.75, 0], scale: [0.075, 0.46, 0.075] });
  r.pair(P.cyl, B.shinL, B.shinR, { ...thin, at: [0.13, 0.3, 0], scale: [0.065, 0.46, 0.065] });
  r.pair(P.ball, B.shinL, B.shinR, { ...thin, at: [0.13, 0.52, 0.01], scale: 0.11 });
  r.pair(P.box, B.shinL, B.shinR, { ...thin, at: [0.13, 0.04, 0.07], scale: [0.1, 0.06, 0.26] });
  r.add(P.ball, B.hips, { c: bone, at: [0, 1.0, 0], scale: [0.34, 0.17, 0.2] });
  r.add(P.cyl, B.torso, { c: bone, at: [0, 1.27, -0.05], scale: [0.075, 0.55, 0.075] });
  [[1.48, 0.42], [1.4, 0.45], [1.32, 0.42], [1.24, 0.35]].forEach(([y, w]) => r.add(P.ring, B.torso, { c: bone, at: [0, y, 0.02], rot: [Math.PI / 2 + 0.15, 0, 0], scale: [w, w * 0.72, 0.6], shade: 0.9 }));
  r.add(P.box, B.torso, { c: bone, at: [0, 1.39, 0.16], scale: [0.05, 0.28, 0.03] });
  r.add(P.cyl, B.torso, { c: bone, at: [0, 1.52, 0], rot: [0, 0, Math.PI / 2], scale: [0.06, 0.66, 0.06] });
  r.pair(P.cyl, B.armL, B.armR, { ...thin, at: [0.34, 1.34, 0], scale: [0.065, 0.36, 0.065] });
  r.pair(P.cyl, B.foreL, B.foreR, { ...thin, at: [0.38, 1.02, 0], scale: [0.055, 0.32, 0.055] });
  r.pair(P.ball, B.foreL, B.foreR, { ...thin, at: [0.39, 0.86, 0.01], scale: [0.09, 0.11, 0.07] });
  r.add(P.ball, B.head, { c: bone, at: [0, 1.82, 0], scale: [0.29, 0.29, 0.32] });
  r.add(P.box, B.head, { c: bone, at: [0, 1.68, 0.06], scale: [0.17, 0.1, 0.18] });
  r.add(P.box, B.head, { c: dark, at: [0, 1.695, 0.152], scale: [0.13, 0.035, 0.01] });
  r.pair(P.ball, B.head, B.head, { c: '#120a06', at: [0.065, 1.81, 0.125], scale: [0.09, 0.09, 0.07] });
  r.pair(P.ball, B.head, B.head, { c: skin ? '#5affc8' : '#ff8a3a', glow: 1.6, at: [0.065, 1.81, 0.15], scale: 0.036 });
  // Notched sword.
  const x = -0.39, y = 0.86;
  r.add(P.cyl, B.main, { c: '#33261c', at: [x, y, 0.02], rot: [Math.PI / 2, 0, 0], scale: [0.045, 0.22, 0.045] });
  r.add(P.box, B.main, { c: '#6b5a48', metal: 0.5, at: [x, y, 0.15], scale: [0.05, 0.22, 0.04] });
  r.add(P.box, B.main, { c: '#8a7c70', metal: 0.7, at: [x, y, 0.56], scale: [0.022, 0.095, 0.8] });
  r.add(P.spike, B.main, { c: '#8a7c70', metal: 0.7, at: [x, y, 1.02], rot: [Math.PI / 2, 0.78, 0], scale: [0.03, 0.14, 0.03] });
  if (skin) {
    r.add(P.dome, B.head, { c: '#5b6a5e', metal: 0.8, at: [0, 1.84, 0], scale: [0.35, 0.34, 0.38] });
    r.add(P.spike, B.head, { c: '#8fa192', metal: 0.8, at: [0, 2.08, 0], scale: [0.07, 0.22, 0.07] });
    r.pair(P.dome, B.armL, B.armR, { c: '#5b6a5e', metal: 0.8, at: [0.36, 1.48, 0], rot: [0, 0, -0.4], scale: 0.26 });
    r.add(P.cyl, B.off, { c: '#4c5a50', metal: 0.7, at: [0.46, 0.98, 0.04], rot: [0, 0, Math.PI / 2], scale: [0.6, 0.05, 0.6] });
    r.add(P.dome, B.off, { c: '#8fa192', metal: 0.8, at: [0.48, 0.98, 0.04], rot: [0, 0, -Math.PI / 2], scale: [0.2, 0.18, 0.2] });
    r.add(lathe([[0.2, 0.62], [0.23, 0.85], [0.18, 1.04]], 9), B.skirt, { c: '#3a4438', shade: 0.5 });
  } else {
    r.add(P.box, B.skirt, { c: '#4c3a2c', at: [0, 0.84, 0.09], rot: [-0.1, 0, 0.06], scale: [0.22, 0.36, 0.02], shade: 0.5 });
  }
}

function goblin(r: RigBuilder, skin: number) {
  const body = skin ? '#8a3f2a' : '#5d6e3a', belly = skin ? '#a55a3e' : '#7f8c52', cloth = skin ? '#2e2430' : '#54371f';
  r.pair(P.taperUp, B.legL, B.legR, { c: body, at: [0.16, 0.76, 0], scale: [0.23, 0.46, 0.24] });
  r.pair(P.taperUp, B.shinL, B.shinR, { c: body, at: [0.17, 0.31, 0], scale: [0.16, 0.46, 0.18] });
  r.pair(P.box, B.shinL, B.shinR, { c: body, at: [0.17, 0.05, 0.09], scale: [0.18, 0.1, 0.36] });
  r.add(P.ball, B.torso, { c: body, at: [0, 1.28, 0], scale: [0.62, 0.62, 0.5] });
  r.add(P.ball, B.torso, { c: belly, at: [0, 1.22, 0.1], scale: [0.48, 0.5, 0.38] });
  r.add(lathe([[0.32, 0.72], [0.31, 0.9], [0.26, 1.08]], 9), B.skirt, { c: cloth, shade: 0.5 });
  r.pair(P.taperUp, B.armL, B.armR, { c: body, at: [0.36, 1.33, 0], scale: [0.19, 0.4, 0.2] });
  r.pair(P.taperUp, B.foreL, B.foreR, { c: body, at: [0.38, 1.0, 0], scale: [0.2, 0.36, 0.2] });
  r.pair(P.ball, B.foreL, B.foreR, { c: body, at: [0.39, 0.84, 0.01], scale: 0.18 });
  r.add(P.ball, B.head, { c: body, at: [0, 1.76, 0.1], scale: [0.4, 0.34, 0.4] });
  r.add(P.box, B.head, { c: belly, at: [0, 1.65, 0.2], scale: [0.26, 0.1, 0.18] });
  r.add(P.cone, B.head, { c: body, at: [0, 1.74, 0.33], rot: [1.75, 0, 0], scale: [0.1, 0.2, 0.09] });
  r.pair(P.cone, B.head, B.head, { c: body, at: [0.33, 1.82, 0.02], rot: [-0.3, 0, -1.25], scale: [0.15, 0.42, 0.06] });
  r.pair(P.ball, B.head, B.head, { c: '#ffd23a', glow: 1.5, at: [0.09, 1.8, 0.27], scale: [0.075, 0.05, 0.05] });
  r.pair(P.spike, B.head, B.head, { c: '#e6dcbc', at: [0.08, 1.72, 0.3], scale: [0.03, 0.1, 0.03] });
  const x = -0.39, y = 0.85;
  if (skin) {
    r.add(P.cyl, B.main, { c: '#2e2018', at: [x, y, 0.3], rot: [Math.PI / 2, 0, 0], scale: [0.055, 0.95, 0.055] });
    for (const s of [-1, 1]) r.add(P.taper, B.main, { c: '#8d8f98', metal: 0.85, at: [x, y + s * 0.17, 0.62], rot: [s > 0 ? Math.PI : 0, 0, 0], scale: [0.05, 0.24, 0.36] });
    r.add(P.dome, B.head, { c: '#474050', metal: 0.85, at: [0, 1.82, 0.07], scale: [0.44, 0.34, 0.42] });
    r.pair(P.cone, B.head, B.head, { c: '#d6c8a0', at: [0.19, 1.98, 0.07], rot: [0, 0, -0.5], scale: [0.08, 0.26, 0.08] });
    r.pair(P.dome, B.armL, B.armR, { c: '#474050', metal: 0.85, at: [0.38, 1.47, 0], rot: [0, 0, -0.4], scale: 0.34 });
    r.pair(P.spike, B.armL, B.armR, { c: '#d6c8a0', at: [0.44, 1.66, 0], rot: [0, 0, -0.4], scale: [0.08, 0.2, 0.08] });
  } else {
    r.add(P.taperUp, B.main, { c: '#54381f', at: [x, y, 0.32], rot: [Math.PI / 2, 0, 0], scale: [0.17, 0.8, 0.17] });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      r.add(P.spike, B.main, { c: '#a8a29a', metal: 0.7, at: [x + Math.cos(a) * 0.085, y + Math.sin(a) * 0.085, 0.48 + (i % 2) * 0.14], rot: [0, 0, a - Math.PI / 2], scale: [0.05, 0.12, 0.05] });
    }
    r.add(P.box, B.torso, { c: cloth, at: [0, 1.32, 0.02], rot: [0, 0, 0.7], scale: [0.09, 0.72, 0.52] });
  }
}

function darkKnight(r: RigBuilder, skin: number) {
  const main = skin ? '#3a1a22' : '#262a35', trim = skin ? '#c9853a' : '#76839c', eye = skin ? '#ffae2a' : '#ff2f2a';
  const m = { metal: 0.92 };
  r.pair(P.taperUp, B.legL, B.legR, { c: main, at: [0.16, 0.76, 0], scale: [0.25, 0.48, 0.27], ...m });
  r.pair(P.taperUp, B.shinL, B.shinR, { c: main, at: [0.16, 0.3, 0], scale: [0.23, 0.48, 0.25], ...m });
  r.pair(P.spike, B.shinL, B.shinR, { c: trim, at: [0.16, 0.56, 0.13], rot: [0.9, 0, 0], scale: [0.12, 0.22, 0.12], ...m });
  r.pair(P.box, B.shinL, B.shinR, { c: main, at: [0.16, 0.06, 0.07], scale: [0.18, 0.12, 0.36], ...m });
  r.add(P.taperUp, B.torso, { c: main, at: [0, 1.34, 0], scale: [0.74, 0.54, 0.5], ...m });
  r.add(P.ball, B.torso, { c: main, at: [0, 1.42, 0.08], scale: [0.62, 0.42, 0.44], ...m });
  r.pair(P.box, B.torso, B.torso, { c: trim, at: [0.12, 1.38, 0.27], rot: [0, 0, 0.4], scale: [0.045, 0.36, 0.05], ...m });
  r.add(P.gem, B.torso, { c: eye, glow: 1.2, at: [0, 1.3, 0.29], scale: [0.1, 0.14, 0.06] });
  r.add(P.cyl, B.hips, { c: trim, at: [0, 1.05, 0], scale: [0.54, 0.09, 0.4], ...m });
  for (const k of [-0.2, 0, 0.2]) r.add(P.box, B.skirt, { c: main, at: [k, 0.87, 0.18], rot: [-0.18, 0, k * 0.6], scale: [0.18, 0.36, 0.04], ...m });
  r.pair(P.dome, B.armL, B.armR, { c: main, at: [0.42, 1.48, 0], rot: [0, 0, -0.38], scale: [0.46, 0.38, 0.48], ...m });
  r.pair(P.spike, B.armL, B.armR, { c: trim, at: [0.5, 1.73, 0], rot: [0, 0, -0.35], scale: [0.11, 0.32, 0.11], ...m });
  r.pair(P.spike, B.armL, B.armR, { c: trim, at: [0.62, 1.6, 0], rot: [0, 0, -0.9], scale: [0.09, 0.24, 0.09], ...m });
  r.pair(P.taperUp, B.armL, B.armR, { c: '#17161b', at: [0.37, 1.33, 0], scale: [0.2, 0.38, 0.21] });
  r.pair(P.taper, B.foreL, B.foreR, { c: main, at: [0.39, 1.02, 0], scale: [0.24, 0.32, 0.25], ...m });
  r.pair(P.ball, B.foreL, B.foreR, { c: main, at: [0.39, 0.85, 0.01], scale: 0.17, ...m });
  r.add(P.ball, B.head, { c: '#070609', at: [0, 1.78, 0.02], scale: [0.27, 0.32, 0.29] });
  r.add(P.taper, B.head, { c: main, at: [0, 1.82, -0.02], scale: [0.36, 0.38, 0.36], ...m });
  r.add(P.box, B.head, { c: '#070609', at: [0, 1.8, 0.15], scale: [0.25, 0.05, 0.07] });
  r.pair(P.ball, B.head, B.head, { c: eye, glow: 1.8, at: [0.065, 1.8, 0.185], scale: [0.06, 0.028, 0.03] });
  r.add(P.box, B.head, { c: trim, at: [0, 1.72, 0.165], scale: [0.04, 0.2, 0.05], ...m });
  r.pair(P.cone, B.head, B.head, { c: trim, at: [0.24, 2.0, -0.02], rot: [0, 0, -0.95], scale: [0.1, 0.32, 0.1], ...m });
  r.pair(P.cone, B.head, B.head, { c: trim, at: [0.36, 2.2, -0.02], rot: [0, 0, 0.05], scale: [0.075, 0.3, 0.075], ...m });
  for (const g of drape(0.62, 0.95, 1.28, 0.2)) r.add(g, B.cape, { c: skin ? '#4a0f14' : '#1a1420', at: [0, 1.55, -0.22], shade: 0.45 });
  greatsword(r, skin ? 5 : 4);
}

function boss(r: RigBuilder, skin: number) {
  const hide = skin ? '#4a0d14' : '#33302e', plate = skin ? '#7a1a22' : '#46403c', fire = skin ? '#ff2a3a' : '#ff7a1e', horn = '#c8b890';
  const m = { metal: 0.8 };
  r.pair(P.taperUp, B.legL, B.legR, { c: hide, at: [0.2, 0.75, 0], scale: [0.34, 0.52, 0.36] });
  r.pair(P.taperUp, B.shinL, B.shinR, { c: plate, at: [0.2, 0.3, 0], scale: [0.27, 0.48, 0.3], ...m });
  r.pair(P.spike, B.shinL, B.shinR, { c: horn, at: [0.2, 0.55, 0.17], rot: [1.1, 0, 0], scale: [0.12, 0.28, 0.12] });
  r.pair(P.box, B.shinL, B.shinR, { c: plate, at: [0.2, 0.07, 0.1], scale: [0.24, 0.14, 0.42], ...m });
  r.add(P.taperUp, B.torso, { c: hide, at: [0, 1.34, 0], scale: [0.92, 0.62, 0.62] });
  r.add(P.ball, B.torso, { c: plate, at: [0, 1.46, 0.08], scale: [0.86, 0.46, 0.58], ...m });
  for (const [x, y, a, l] of [[0, 1.24, 0, 0.3], [0.13, 1.3, 0.6, 0.24], [-0.13, 1.3, -0.6, 0.24], [0.06, 1.14, -0.5, 0.16], [-0.07, 1.12, 0.5, 0.16]]) {
    r.add(P.box, B.torso, { c: fire, glow: 1.7, at: [x, y, 0.29 - Math.abs(x) * 0.2], rot: [0.15, 0, a], scale: [0.035, l, 0.05] });
  }
  r.add(P.cyl, B.hips, { c: plate, at: [0, 1.04, 0], scale: [0.66, 0.13, 0.5], ...m });
  r.add(P.gem, B.hips, { c: fire, glow: 1.6, at: [0, 1.04, 0.26], scale: [0.16, 0.18, 0.08] });
  for (const k of [-0.24, 0, 0.24]) r.add(P.box, B.skirt, { c: k ? plate : '#1c1512', metal: k ? 0.8 : 0, at: [k, 0.82, 0.24], rot: [-0.2, 0, k * 0.6], scale: [0.22, 0.44, 0.05] });
  r.pair(P.dome, B.armL, B.armR, { c: plate, at: [0.5, 1.5, 0], rot: [0, 0, -0.35], scale: [0.6, 0.5, 0.62], ...m });
  for (const [a, l, z] of [[-0.2, 0.46, 0], [-0.75, 0.36, 0.08], [-0.55, 0.34, -0.16]]) {
    r.pair(P.cone, B.armL, B.armR, { c: horn, at: [0.52 - a * 0.26, 1.78 + a * 0.08, z], rot: [z * 2, 0, a], scale: [0.12, l, 0.12] });
  }
  r.pair(P.taperUp, B.armL, B.armR, { c: hide, at: [0.42, 1.32, 0], scale: [0.29, 0.42, 0.3] });
  r.pair(P.taper, B.foreL, B.foreR, { c: plate, at: [0.41, 1.0, 0], scale: [0.32, 0.36, 0.33], ...m });
  r.pair(P.ball, B.foreL, B.foreR, { c: hide, at: [0.4, 0.82, 0.02], scale: 0.24 });
  r.add(P.ball, B.head, { c: hide, at: [0, 1.82, 0.08], scale: [0.36, 0.38, 0.4] });
  r.add(P.box, B.head, { c: plate, at: [0, 1.9, 0.14], rot: [0.25, 0, 0], scale: [0.34, 0.12, 0.26], ...m });
  r.add(P.box, B.head, { c: hide, at: [0, 1.7, 0.2], scale: [0.24, 0.12, 0.2] });
  r.pair(P.ball, B.head, B.head, { c: fire, glow: 2, at: [0.085, 1.83, 0.26], scale: [0.09, 0.045, 0.05] });
  r.pair(P.spike, B.head, B.head, { c: horn, at: [0.075, 1.78, 0.29], scale: [0.035, 0.11, 0.035] });
  r.pair(P.cone, B.head, B.head, { c: horn, at: [0.26, 2.0, 0.02], rot: [0.1, 0, -1.05], scale: [0.15, 0.36, 0.15] });
  r.pair(P.cone, B.head, B.head, { c: horn, at: [0.42, 2.24, 0.04], rot: [0.25, 0, 0.12], scale: [0.11, 0.42, 0.11] });
  for (const g of drape(0.8, 1.2, 1.3, 0.25)) r.add(g, B.cape, { c: skin ? '#2a0508' : '#1c1413', at: [0, 1.55, -0.28], shade: 0.4 });
  // Two-handed cleaver with a burning edge.
  const x = -0.4, y = 0.83;
  r.add(P.cyl, B.main, { c: '#1f1713', at: [x, y, 0.3], rot: [Math.PI / 2, 0, 0], scale: [0.075, 1.5, 0.075] });
  const head = new THREE.Shape();
  head.moveTo(0, -0.1); head.lineTo(0.46, -0.34); head.quadraticCurveTo(0.6, 0.1, 0.4, 0.52); head.lineTo(0, 0.24);
  const ax = new THREE.ExtrudeGeometry(head, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  r.add(ax, B.main, { c: plate, at: [x + 0.025, y, 0.78], rot: [Math.PI / 2, Math.PI / 2, 0], metal: 0.9 });
  r.add(ax, B.main, { c: plate, at: [x - 0.025, y, 0.78], rot: [Math.PI / 2, -Math.PI / 2, 0], scale: [0.6, 0.8, 1], metal: 0.9 });
  r.add(P.box, B.main, { c: fire, glow: 1.6, at: [x, y, 0.85], scale: [0.09, 0.1, 0.42] });
}

export function mobGeometry(model: string, skin: number) {
  const key = `${model}|${skin}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();
    ({ skeleton, goblin, darkknight: darkKnight, boss })[model as 'skeleton'](r, skin);
    cache.set(key, (g = r.build()));
  }
  return g;
}

/** Townsfolk reuse the hero parts with a few tools of their trade. */
export function npcGeometry(id: string) {
  const key = `npc|${id}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();
    const none = { wings: null, wingUp: 0, aura: null, pet: false, weapon: null };
    if (id === 'forge') {
      legs(r, '#3a2d22', '#2a1f17', 0);
      r.add(P.taperUp, B.torso, { c: '#a8704e', at: [0, 1.33, 0], scale: [0.66, 0.52, 0.44] });
      r.add(P.box, B.torso, { c: '#40291a', at: [0, 1.24, 0.17], scale: [0.42, 0.56, 0.12] });
      r.add(P.box, B.skirt, { c: '#40291a', at: [0, 0.8, 0.17], rot: [-0.08, 0, 0], scale: [0.44, 0.52, 0.05], shade: 0.5 });
      arms(r, '#a8704e', '#3a2517', '#8a5a3e', 0);
      face(r, '#8a3a1c');
      r.add(P.ball, B.head, { c: '#8a3a1c', at: [0, 1.63, 0.1], scale: [0.25, 0.3, 0.17] });
      r.add(P.cyl, B.main, { c: '#4a3322', at: [-0.39, 0.86, 0.22], rot: [Math.PI / 2, 0, 0], scale: [0.05, 0.7, 0.05] });
      r.add(P.box, B.main, { c: '#7d8290', metal: 0.9, at: [-0.39, 0.86, 0.58], scale: [0.17, 0.32, 0.17] });
    } else if (id === 'shop') warlock(r, { helmet: null, armor: [2, 0], ...none });
    else knight(r, { helmet: [4, 0], armor: [4, 0], ...none });
    cache.set(key, (g = r.build()));
  }
  return g;
}
