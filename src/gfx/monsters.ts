import * as THREE from 'three';
import { finned, hound, hydra, naga, spider, sunlord, worm, wraith } from './beasts';
import { brute, drake, fiend, harpy, magus, poacher, roc, thornling, treant } from './wilds';
import { boulder } from './nature';
import { arm, greatsword, quiver } from './models';
import { bowman, castellan, halberdier, portcullis, reliquary, tabard } from './oathless';
import { BELT, PI, along, belt, cape, cuisses, greathelm, greaves, head, human, lathe, mid, pauldrons, robeSkin, sabatons, shell, smooth, vambraces, type Look } from './parts';
import { leaf } from './wilds';
import { B, P, RigBuilder, type PartOpts } from './rig';
import { Clay, blade, drape, skirt, tube, type ClayOpts, type V3 } from './sculpt';
import { Skin } from './surfaces';

const cache = new Map<string, THREE.BufferGeometry>();

function skeleton(r: RigBuilder, skin: number) {
  const bone = { c: ['#cdbf9c', '#a8987a', '#8f8a72', '#a8aaa2'][skin], layer: Skin.bone }, dark = '#1a110b';
  const long = (n: B, a: V3, b: V3, w: number) => { const m: V3 = [mid(a[0], b[0], 0.5), mid(a[1], b[1], 0.5), mid(a[2], b[2], 0.5) + 0.008]; r.pair(tube([a, [mid(a[0], b[0], 0.12), mid(a[1], b[1], 0.12), a[2]], m, [mid(a[0], b[0], 0.88), mid(a[1], b[1], 0.88), b[2]], b], [w * 1.75, w * 1.1, w * 0.85, w * 1.1, w * 1.7], { seg: 7, steps: 10 }), n, bone); };
  long(B.legL, [0.105, 0.95, 0], [0.142, 0.555, 0.005], 0.023);
  long(B.shinL, [0.144, 0.505, 0.005], [0.15, 0.09, -0.005], 0.02); long(B.shinL, [0.168, 0.48, -0.012], [0.168, 0.1, -0.02], 0.0085);
  r.pair(P.ball, B.shinL, { ...bone, at: [0.143, 0.535, 0.038], scale: [0.05, 0.058, 0.036] });
  for (let i = 0; i < 4; i++) r.pair(tube([[0.15, 0.065, -0.01], [0.128 + i * 0.022, 0.045, 0.07], [0.118 + i * 0.028, 0.018, 0.15 - i * 0.012]], [0.021, 0.012, 0.009], { seg: 5 }), B.shinL, bone);
  r.pair(P.ball, B.shinL, { ...bone, at: [0.15, 0.03, -0.045], scale: [0.05, 0.05, 0.075] });
  long(B.armL, [0.3, 1.455, 0], [0.364, 1.19, 0], 0.0185); long(B.foreL, [0.362, 1.165, 0], [0.384, 0.92, 0.012], 0.0125); long(B.foreL, [0.38, 1.17, -0.012], [0.402, 0.925, 0.002], 0.0115);
  for (let i = 0; i < 4; i++) r.pair(tube([[0.388 + (i - 1.5) * 0.004, 0.905, 0.0 + i * 0.018], [0.418, 0.868, i * 0.02], [0.402, 0.832, 0.004 + i * 0.02], [0.378, 0.838, 0.006 + i * 0.02]], [0.009, 0.0085, 0.0075, 0.005], { seg: 5 }), B.foreL, bone);
  // Pelvis, spine and a cage of real ribs.
  const c = new Clay(0.0145, { ...bone, k: 0.022 });
  c.pair(B.hips, B.hips, (n, q) => { c.ball(n, [q * 0.082, 0.985, -0.012], [0.07, 0.07, 0.032], { rot: [0.3, q * 0.55, 0] }).limb(n, [q * 0.07, 0.93, 0.02], [0, 0.925, 0.045], 0.018, 0.016); }).ball(B.hips, [0, 0.975, -0.055], [0.05, 0.07, 0.028]);
  c.pair(B.hips, B.hips, (n, q) => c.ball(n, [q * 0.06, 0.935, 0.0], [0.026, 0.03, 0.04], { mode: 'cut', k: 0.015 }));
  for (let i = 0; i < 11; i++) { const y = 1.03 + i * 0.052, z = -0.055 - Math.sin(i * 0.3) * 0.028; c.ball(i < 1 ? B.hips : B.torso, [0, y, z], [0.026, 0.02, 0.024], { k: 0.008 }).limb(B.torso, [0, y, z - 0.015], [0, y - 0.014, z - 0.045], 0.0085, 0.005, { k: 0.008 }); }
  c.ball(B.torso, [0, 1.37, 0.098], [0.021, 0.085, 0.01]).ball(B.torso, [0, 1.45, 0.082], [0.032, 0.022, 0.012]);
  c.pair(B.torso, B.torso, (n, q) => { c.ball(n, [q * 0.15, 1.405, -0.105], [0.058, 0.082, 0.012], { rot: [0, q * -0.35, q * 0.25] }).limb(n, [q * 0.02, 1.465, 0.083], [q * 0.145, 1.5, 0.045], 0.0125, 0.01).limb(n, [q * 0.145, 1.5, 0.045], [q * 0.285, 1.485, -0.01], 0.01, 0.015); });
  r.clay(c);
  for (let i = 0; i < 8; i++) { const y = 1.465 - i * 0.048, w = [0.088, 0.118, 0.137, 0.147, 0.15, 0.145, 0.13, 0.108][i], f = i < 6 ? 1 : 0.55; r.pair(tube([[0.012, y + 0.02, -0.092], [w * 0.75, y + 0.012, -0.095], [w, y - 0.022, -0.012], [w * mid(1, 0.8, f), y - 0.05, 0.055 * f], ...(f === 1 ? [[0.018, y - 0.05 + i * 0.006, 0.098] as V3] : [])], [0.0095, 0.0105, 0.01, 0.009, 0.007], { seg: 5, steps: 12, squash: 1.35 }), B.torso, bone); }
  // Skull: cranium, sockets, nose, teeth and a hanging jaw.
  const s = new Clay(0.0112, { ...bone, k: 0.02 });
  s.ball(B.head, [0, 1.812, -0.014], [0.081, 0.089, 0.1]).ball(B.head, [0, 1.75, 0.045], [0.05, 0.05, 0.045]).pair(B.head, B.head, (n, q) => { s.limb(n, [q * 0.068, 1.755, 0.0], [q * 0.05, 1.752, 0.066], 0.0105, 0.016); s.ball(n, [q * 0.033, 1.782, 0.092], [0.0235, 0.022, 0.034], { mode: 'cut', k: 0.01 }); s.limb(n, [q * 0.062, 1.73, 0.0], [q * 0.05, 1.672, 0.03], 0.0125, 0.0115).limb(n, [q * 0.05, 1.672, 0.03], [0, 1.655, 0.085], 0.0125, 0.015); });
  s.ball(B.head, [0, 1.75, 0.098], [0.0105, 0.017, 0.02], { mode: 'cut', k: 0.006 });
  r.clay(s);
  for (const [y, o] of [[1.708, 0], [1.683, 0.5]]) for (let i = 0; i < 8; i++) { const a = ((i + 0.5 + o * 0.2) / 8 - 0.5) * 2; r.add(P.box, B.head, { c: '#e0d4b0', layer: Skin.bone, at: [Math.sin(a) * 0.041, y, 0.05 + Math.cos(a) * 0.04], rot: [0, a, 0], scale: [0.0085, 0.017, 0.007] }); }
  r.add(P.ball, B.head, { c: dark, at: [0, 1.775, 0.02], scale: [0.12, 0.12, 0.1] });
  r.pair(P.ball, B.head, { c: ['#ff8a3a', '#5affc8', '#8aff6a', '#6c98ff'][skin], glow: 1.8, at: [0.033, 1.782, 0.072], scale: 0.021 });
  if (skin === 3) return halberdier(r);
  const rag = ['#5a4432', '#3c4a3c', '#3a2c40'][skin], rust = ['#8a7060', '#7d9184', '#c09a4a'][skin];
  r.add(skirt([[0.55, 0.19, 0.16], [0.8, 0.165, 0.13], [1.02, 0.14, 0.105]], 7, 0.16, 0.5), B.skirt, { c: rag, skin: robeSkin });
  r.add(drape(0.2, 0.16, 0.5, -0.02, { folds: 2, cols: 8, wrap: 0, tatter: 0.3 }), B.skirt, { c: rag, at: [0.02, 1.0, 0.125] });
  belt(r, 0.148, 0.115, rust, 1.025);
  // A scrap of hood left around the neck.
  r.add(skirt([[1.4, 0.17, 0.135, -0.01], [1.5, 0.15, 0.115, -0.01], [1.57, 0.078, 0.078], [1.62, 0.06, 0.062]], 7, 0.13), B.torso, { c: rag });
  // A notched, rusted sword.
  r.add(tube([along(-0.1), along(0.1)], [0.017, 0.017], { seg: 7, steps: 2 }), B.main, { c: '#3a271c', layer: Skin.leather });
  r.add(tube([along(0.1, 0, -0.11), along(0.115), along(0.1, 0, 0.11)], [0.012, 0.018, 0.012], { seg: 6 }), B.main, { c: rust, metal: 0.8 }); r.add(P.ball, B.main, { c: rust, metal: 0.8, at: along(-0.12), scale: 0.045 });
  r.add(blade([[0, 0.034, 0.009], [0.2, 0.036, 0.008], [0.23, 0.027, 0.008], [0.26, 0.036, 0.008], [0.52, 0.034, 0.007], [0.55, 0.026, 0.007], [0.6, 0.034, 0.007], [0.76, 0.028, 0.006], [0.88, 0.003, 0.002]]), B.main, { c: skin ? '#a8bcb0' : '#a08c7c', metal: 0.85, at: along(0.12) });
  if (skin) {
    const m: Look = { c: skin === 1 ? '#62766a' : '#4a4a34', trim: skin === 1 ? '#a9bcab' : '#c9a04a', metal: 0.86, layer: Skin.plate };
    if (skin === 2) { for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6, l = 0.13 - Math.abs(i - 3) * 0.016; r.add(P.spike, B.head, { ...m, c: m.trim!, at: [Math.sin(a) * 0.1, 1.87 + l * 0.5, Math.cos(a) * 0.118 - 0.012], rot: [Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15], scale: [0.035, l, 0.02] }); } }
    else shell(r, B.head, [[1.79, 0.1, 0.118, -0.012], [1.86, 0.094, 0.11, -0.014], [1.915, 0.05, 0.06, -0.016], [1.99, 0.004, 0.004, -0.018]], -PI, PI, m, { seg: 20 });
    r.add(tube([[0, 1.81, 0.112], [0, 1.735, 0.116]], [0.011, 0.008], { seg: 6, steps: 2 }), B.head, { ...m, c: m.trim! }); shell(r, B.head, [[1.62, 0.108, 0.115, -0.02], [1.8, 0.1, 0.114, -0.014]], 1.25, 2 * PI - 1.25, { c: '#7a7a78', metal: 0.7, layer: Skin.mail }, { rim: 0 });
    pauldrons(r, m, 0.92, 3);
    shell(r, B.torso, [[1.12, 0.15, 0.115], [1.28, 0.172, 0.14], [1.42, 0.186, 0.146], [1.49, 0.15, 0.11]], -1.3, 1.3, m, { keel: 0.05, inner: true });
    shell(r, B.shinL, [[0.12, 0.05, 0.055, -0.008, 0.155], [0.36, 0.062, 0.07, -0.01, 0.152], [0.5, 0.062, 0.07, 0, 0.147]], -1.9, 1.9, m, { keel: 0.08, inner: true }, true);
    // Round shield, strapped to the left forearm.
    r.add(lathe([[0.3, 0], [0.29, 0.018], [0.2, 0.04], [0.09, 0.052], [0.088, 0.075], [0.05, 0.1], [0, 0.106]], 28), B.off, { c: '#5a4632', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] }); r.add(lathe([[0, -0.004], [0.3, -0.004]], 28).scale(1, -1, 1), B.off, { c: '#3a2c20', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    r.add(new THREE.TorusGeometry(0.297, 0.015, 7, 32).rotateY(PI / 2), B.off, { ...m, c: m.trim!, at: [0.446, 0.98, 0.04] }); r.add(lathe([[0.095, 0.046], [0.092, 0.075], [0.055, 0.105], [0, 0.115]], 18), B.off, { ...m, c: m.trim!, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    for (let i = 0; i < 8; i++) r.add(P.ball, B.off, { ...m, c: m.trim!, at: [0.468, 0.98 + Math.cos(i * 0.785) * 0.235, 0.04 + Math.sin(i * 0.785) * 0.235], scale: [0.022, 0.03, 0.03] });
  }
}

function goblin(r: RigBuilder, skin: number) {
  const hide = ['#6d7f3e', '#97452e', '#6f8fa3'][skin], pale = ['#97a35c', '#b8694a', '#a9c3cf'][skin], cloth = ['#6a4526', '#3a2c3c', '#8d877c'][skin];
  const c = new Clay(0.026, { c: hide, layer: Skin.flesh, k: 0.055 });
  // Pot belly, sloping shoulders, long arms and short bowed legs.
  c.ball(B.hips, [0, 0.96, -0.01], [0.17, 0.12, 0.14]).ball(B.torso, [0, 1.16, 0.05], [0.2, 0.18, 0.18], { c: pale, k: 0.08 }).ball(B.torso, [0, 1.36, -0.02], [0.225, 0.17, 0.155], { k: 0.09 }).ball(B.torso, [0, 1.45, -0.09], [0.17, 0.11, 0.1], { k: 0.07 });
  c.limb(B.head, [0, 1.46, 0.0], [0, 1.66, 0.07], 0.1, 0.082, { k: 0.06 }).pair(B.torso, B.torso, (n, q) => c.ball(n, [q * 0.095, 1.36, 0.105], [0.095, 0.07, 0.05]));
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.3, 1.45, 0], [0.1, 0.105, 0.1]).limb(n, [q * 0.315, 1.42, 0], [q * 0.37, 1.18, 0], 0.074, 0.056).ball(n, [q * 0.345, 1.32, 0.02], [0.062, 0.1, 0.07]));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.37, 1.18, 0], [q * 0.39, 0.92, 0.008], 0.06, 0.046).ball(n, [q * 0.382, 1.07, 0.004], [0.069, 0.105, 0.072]).ball(n, [q * 0.392, 0.87, 0.03], [0.045, 0.056, 0.062], { k: 0.03 }); for (let i = 0; i < 3; i++) c.limb(n, [q * 0.425, 0.868, -0.01 + i * 0.04], [q * 0.394, 0.812, -0.004 + i * 0.038], 0.025, 0.019, { k: 0.012 }); });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.12, 0.93, 0], [q * 0.15, 0.55, 0.01], 0.115, 0.074).ball(n, [q * 0.14, 0.76, 0.03], [0.09, 0.14, 0.09]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.147, 0.53, 0.01], [q * 0.155, 0.1, -0.02], 0.07, 0.045).ball(n, [q * 0.155, 0.37, -0.045], [0.06, 0.12, 0.065]); c.limb(n, [q * 0.155, 0.055, -0.05], [q * 0.165, 0.045, 0.11], 0.055, 0.052, { k: 0.03 }); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.165 + i * 0.03, 0.04, 0.1], [q * 0.17 + i * 0.048, 0.03, 0.2], 0.03, 0.022, { k: 0.015 }); });
  r.clay(c);
  for (const i of [-1, 0, 1]) r.pair(P.cone, B.shinL, { c: '#2e2418', layer: Skin.bone, at: [0.17 + i * 0.05, 0.026, 0.228], rot: [PI / 2, 0, 0], scale: [0.024, 0.05, 0.02] });
  // A wide skull, hooked nose, ragged ears and an underbite.
  const h = new Clay(0.0145, { c: hide, layer: Skin.flesh, k: 0.03 }), z = 0.06;
  h.ball(B.head, [0, 1.8, z], [0.128, 0.112, 0.13]).ball(B.head, [0, 1.71, z + 0.055], [0.1, 0.07, 0.085], { c: pale }).limb(B.head, [-0.07, 1.822, z + 0.105], [0.07, 1.822, z + 0.105], 0.022, 0.022).limb(B.head, [0, 1.56, 0.02], [0, 1.72, 0.05], 0.085, 0.08);
  h.limb(B.head, [0, 1.805, z + 0.115], [0, 1.77, z + 0.2], 0.022, 0.028, { k: 0.02 }).limb(B.head, [0, 1.77, z + 0.2], [0, 1.722, z + 0.205], 0.026, 0.01, { k: 0.015 });
  h.pair(B.head, B.head, (n, q) => {
    h.ball(n, [q * 0.08, 1.752, z + 0.08], [0.042, 0.034, 0.045]).ball(n, [q * 0.052, 1.792, z + 0.135], [0.03, 0.02, 0.026], { mode: 'cut', k: 0.014 });
    h.limb(n, [q * 0.115, 1.79, z - 0.01], [q * 0.25, 1.85, z - 0.055], 0.045, 0.028).limb(n, [q * 0.25, 1.85, z - 0.055], [q * 0.37, 1.93, z - 0.11], 0.026, 0.007).limb(n, [q * 0.17, 1.835, z + 0.03], [q * 0.3, 1.9, z - 0.04], 0.018, 0.012, { mode: 'cut', k: 0.02 });
  });
  h.limb(B.head, [-0.07, 1.695, z + 0.125], [0.07, 1.695, z + 0.125], 0.0095, 0.0095, { mode: 'cut', k: 0.012 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: skin === 2 ? '#7fe4ff' : '#e8a820', glow: skin === 2 ? 1.1 : 0.55, layer: Skin.bone, at: [0.051, 1.79, z + 0.117], scale: [0.037, 0.026, 0.028] }); r.pair(P.ball, B.head, { c: '#120a04', at: [0.052, 1.79, z + 0.1295], scale: [0.009, 0.022, 0.009] });
  for (const [x, l] of [[0.052, 0.062], [0.024, 0.03]]) r.pair(tube([[x, 1.683, z + 0.128], [x * 1.1, 1.695 + l * 0.4, z + 0.146], [x * 1.05, 1.685 + l, z + 0.14]], [0.0125, 0.0095, 0.002], { seg: 6 }), B.head, { c: '#e8dcb4', layer: Skin.bone });
  r.add(skirt([[0.62, 0.25, 0.23], [0.82, 0.225, 0.2], [1.02, 0.185, 0.165]], 7, 0.12), B.skirt, { c: cloth, layer: Skin.leather, skin: robeSkin });
  belt(r, 0.196, 0.178, '#a8925c', 1.02);
  r.add(tube([[-0.24, 1.47, 0.03], [-0.07, 1.34, 0.172], [0.13, 1.14, 0.2], [0.2, 1.06, 0.04], [0.1, 1.15, -0.13], [-0.14, 1.42, -0.17], [-0.24, 1.47, 0.03]], [0.026], { seg: 6, steps: 32, squash: 0.35, loop: true }), B.torso, { c: BELT, layer: Skin.leather });
  for (let i = 0; i < 3; i++) r.add(P.ball, B.torso, { c: '#d8ccaa', layer: Skin.bone, at: [-0.1 + i * 0.075, 1.375 - i * 0.075, 0.172 + i * 0.014], scale: [0.042, 0.05, 0.034] });
  if (skin === 2) {
    // A stolen pelt, tied on against the cold.
    r.add(skirt([[1.3, 0.3, 0.235, -0.02], [1.42, 0.27, 0.21, -0.02], [1.53, 0.19, 0.17, -0.01], [1.6, 0.13, 0.13, 0.02]], 13, 0.12), B.torso, { c: '#cfd3d2', layer: Skin.hair });
    r.pair(skirt([[0.12, 0.1, 0.105, -0.02], [0.26, 0.092, 0.1, -0.02], [0.36, 0.076, 0.082, -0.02]], 9, 0.12).map((g) => g.translate(0.155, 0, 0)), B.shinL, { c: '#c3c8c9', layer: Skin.hair });
  }
  if (skin === 1) {
    const m: Look = { c: '#5a5060', trim: '#a89a88', metal: 0.86, layer: Skin.plate };
    pauldrons(r, m, 1.18, 3, { x: 0.31, y: 1.475 });
    for (const [x, y, zz] of [[0.36, 1.6, 0.04], [0.42, 1.56, -0.03], [0.34, 1.61, -0.06]]) r.pair(tube([[x, y, zz], [x + 0.03, y + 0.09, zz], [x + 0.03, y + 0.19, zz - 0.03]], [0.03, 0.02, 0.002], { seg: 6 }), B.armL, { c: '#d6c8a0', layer: Skin.bone });
    shell(r, B.head, [[1.82, 0.142, 0.148, z - 0.004], [1.88, 0.125, 0.13, z - 0.006], [1.93, 0.07, 0.075, z - 0.01], [1.945, 0.008, 0.008, z - 0.01]], -PI, PI, m, { seg: 20 });
    r.pair(tube([[0.1, 1.89, z], [0.18, 1.96, z], [0.17, 2.1, z + 0.02]], [0.032, 0.024, 0.002], { seg: 7 }), B.head, { c: '#d6c8a0', layer: Skin.bone });
    shell(r, B.foreL, [[0.94, 0.056, 0.06, 0.006, 0.388], [1.1, 0.079, 0.083, 0.002, 0.379]], -PI, PI, m, { seg: 12 }, true);
    // Double-bitted axe.
    r.add(tube([along(-0.28), along(0.72)], [0.021, 0.023], { seg: 8, steps: 3 }), B.main, { c: '#4a3222', layer: Skin.leather });
    for (const s of [-1, 1]) { const e = new THREE.Shape(); e.moveTo(-0.055, 0); e.quadraticCurveTo(-0.08, 0.1, -0.17, 0.17); e.quadraticCurveTo(0, 0.27, 0.17, 0.17); e.quadraticCurveTo(0.08, 0.1, 0.055, 0); const g = new THREE.ExtrudeGeometry(e, { depth: 0.012, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.006); r.add(g, B.main, { c: '#b4b6c0', metal: 0.92, at: along(0.6), rot: [s > 0 ? 0 : PI, PI / 2, 0] }); }
    r.add(P.ball, B.main, { c: '#8a8078', metal: 0.9, at: along(0.6), scale: [0.075, 0.075, 0.16] }); r.add(P.spike, B.main, { c: '#b4b6c0', metal: 0.9, at: along(0.78), rot: [PI / 2, 0, 0], scale: [0.04, 0.16, 0.04] });
  } else {
    r.add(tube([along(-0.2), along(0.1), along(0.4), along(0.68), along(0.76)], [0.024, 0.03, 0.062, 0.088, 0.05], { seg: 9, steps: 12 }), B.main, { c: '#6d4a2a', layer: Skin.leather });
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.38 + (i % 4) * 0.095, w = 0.055 + (i % 4) * 0.011; r.add(P.cone, B.main, { c: '#b8b0a4', metal: 0.85, at: along(q, Math.cos(a) * (w + 0.026), Math.sin(a) * (w + 0.026)), rot: [0, 0, a - PI / 2], scale: [0.028, 0.075, 0.028] }); }
    for (const q of [0.33, 0.7]) r.add(P.ring, B.main, { c: '#7d746a', metal: 0.85, at: along(q), scale: [q > 0.5 ? 0.18 : 0.115, q > 0.5 ? 0.18 : 0.115, 0.22] });
  }
}

function darkKnight(r: RigBuilder, skin: number) {
  const m: Look = { c: ['#3c4354', '#5a1c28', '#54788f', '#2f4a3a', '#a8701e', '#4e4440', '#2c2e58', '#626c7c'][skin], trim: ['#8c9ab8', '#d8953f', '#d4eefb', '#c9a04a', '#ffe2a0', '#a8673c', '#d0c0ff', '#c0cde0'][skin], metal: skin === 7 ? 0.68 : 0.92, layer: Skin.plate }, eye = ['#ff2f2a', '#ffae2a', '#7fe8ff', '#7aff9a', '#ffd040', '#ff6a2a', '#c8a8ff', '#6c98ff'][skin], cloth = ['#231b30', '#54121a', '#1c3246', '#1a2620', '#7a2216', '#2c1a16', '#1c1840', '#33425f'][skin];
  const mail: ClayOpts = { c: '#3c3c44', layer: Skin.mail, metal: 0.8 }, steel: ClayOpts = { c: m.c as string, metal: 0.92, layer: Skin.plate }, spike = { ...m, c: m.trim!, trim: undefined };
  human(r, { torso: mail, arm: mail, fore: steel, hand: steel, leg: mail, shin: steel, foot: steel, bulk: 1.24, waist: 1.1 });
  shell(r, B.torso, [[1.08, 0.18, 0.142], [1.17, 0.182, 0.146], [1.3, 0.232, 0.184, 0.008], [1.42, 0.252, 0.19, 0.008], [1.5, 0.215, 0.155], [1.55, 0.135, 0.11]], -PI, PI, m, { keel: 0.11, box: 2.3, seg: 24 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) r.add(tube([[s * 0.015, 1.15 + i * 0.08, 0.166 + i * 0.012], [s * 0.1, 1.2 + i * 0.08, 0.158 + i * 0.012], [s * 0.19, 1.25 + i * 0.075, 0.105 + i * 0.01]], [0.01, 0.012, 0.004], { seg: 5 }), B.torso, spike);
  r.add(P.gem, B.torso, { c: eye, glow: 1.5, at: [0, 1.4, 0.215], scale: [0.066, 0.1, 0.04] }); r.add(new THREE.TorusGeometry(0.044, 0.011, 6, 18), B.torso, { ...spike, at: [0, 1.4, 0.206], scale: [1, 1.35, 1] });
  shell(r, B.torso, [[1.52, 0.155, 0.135], [1.58, 0.118, 0.11], [1.64, 0.125, 0.125]], -PI, PI, m, { seg: 18, inner: true });
  for (let i = 0; i < 3; i++) shell(r, B.hips, [[0.945 - i * 0.052, 0.214 + i * 0.016, 0.176 + i * 0.012], [1.03 - i * 0.052, 0.196 + i * 0.016, 0.158 + i * 0.012]], -PI, PI, m, { seg: 20, sub: 1, inner: i === 2 });
  shell(r, B.legL, [[0.58, 0.122, 0.145, 0.014, 0.142], [0.75, 0.125, 0.15, 0.014, 0.135], [0.9, 0.118, 0.155, 0.008, 0.12]], -1, 1.8, { ...m, skin: (_x, y) => { const k = smooth(y, 0.68, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.08, inner: true, point: 0.08 }, true);
  belt(r, 0.2, 0.162, m.trim!);
  pauldrons(r, m, 1.42, 4, { x: 0.325, y: 1.485 });
  for (let i = 0; i < 4; i++) r.pair(tube([[0.33 + i * 0.05, 1.655 - i * 0.03, 0.06 - i * 0.045], [0.38 + i * 0.075, 1.77 - i * 0.045, 0.05 - i * 0.05], [0.375 + i * 0.105, 1.9 - i * 0.075, 0.0 - i * 0.06]], [0.036, 0.025, 0.002], { seg: 6 }), B.armL, spike);
  greaves(r, m, 1.3); cuisses(r, m, 1.3); vambraces(r, m, 1.3); sabatons(r, m, 1.25);
  r.pair(tube([[0.147, 0.55, 0.1], [0.147, 0.6, 0.165], [0.147, 0.69, 0.19]], [0.03, 0.02, 0.002], { seg: 6 }), B.shinL, spike);
  r.pair(tube([[0.42, 1.17, -0.05], [0.47, 1.2, -0.13], [0.48, 1.27, -0.2]], [0.03, 0.02, 0.002], { seg: 6 }), B.foreL, spike);
  // Horned great helm with burning eyes.
  greathelm(r, [2, 2, 2, 6, 8, 4, 9, 2][skin], m, { trim: m.trim! });
  r.pair(P.ball, B.head, { c: eye, glow: 2.2, at: [0.04, 1.768, 0.1], scale: [0.042, 0.017, 0.02] });
  if (skin < 3) r.pair(tube([[0.09, 1.86, 0.0], [0.2, 1.9, 0.0], [0.275, 2.0, 0.02], [0.255, 2.16, 0.05], [0.2, 2.26, 0.05]], [0.042, 0.038, 0.029, 0.015, 0.002], { seg: 9, steps: 16 }), B.head, { c: ['#8a8478', '#d8b070', '#bfe4f4'][skin], glow: skin === 2 ? 0.12 : 0, layer: Skin.bone });
  cape(r, cloth, { w0: 0.6, w1: 1.02, len: 1.36, y: 1.55, z: -0.25, tatter: 0.25 });
  r.add(drape(0.24, 0.28, 0.62, -0.03, { folds: 2, cols: 9, wrap: 0, tatter: 0.2 }), B.skirt, { c: cloth, at: [0, 1.0, 0.195] });
  greatsword(r, [4, 5, 4, 6, 8, 3, 9, 4][skin]);
  if (skin === 7) tabard(r, '#40567f', m.trim!, { w: 1.17, d: 1.13, len: 0.68, tatter: 0.4, badge: true });
  if (skin === 5) {
    // Nobody unlocked him. He walks as far as the chain lets him, and it lets him further every year.
    const link = { c: '#7a6a5e', metal: 0.88, layer: Skin.plate }, run = (bone: B, a: V3, b: V3, sag: number, n: number, out = 0) => { for (let i = 0; i <= n; i++) { const t = i / n; r.add(new THREE.TorusGeometry(0.03, 0.0095, 4, 8), bone, { ...link, at: [mid(a[0], b[0], t), mid(a[1], b[1], t) - Math.sin(t * PI) * sag, mid(a[2], b[2], t) + Math.sin(t * PI) * out], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.7] }); } };
    run(B.torso, [-0.27, 1.52, 0.13], [0.2, 1.1, 0.17], 0, 14, 0.09); run(B.torso, [0.27, 1.52, 0.13], [-0.2, 1.1, 0.17], 0, 14, 0.09); run(B.foreL, [0.45, 0.98, 0], [0.48, 0.5, 0.04], 0, 10); run(B.hips, [-0.2, 1.02, 0.12], [0.2, 1.02, 0.12], 0.13, 10, 0.1);
    r.pair(new THREE.TorusGeometry(0.085, 0.024, 7, 20).rotateX(PI / 2), B.shinL, { ...link, at: [0.152, 0.2, -0.012] }); r.add(P.ball, B.torso, { ...link, c: '#3e3632', at: [0, 1.12, -0.24], scale: [0.2, 0.22, 0.12] });
  }
  if (skin === 6) {
    // Night sky for a breastplate, and the piece of star that brought him down.
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 5 - 2.5, y = 1.18 + ((i * 7) % 5) * 0.065; r.add(P.gem, B.torso, { c: eye, glow: 1.6, layer: Skin.bone, at: [Math.sin(a * 0.42) * 0.22, y, 0.165 + Math.cos(a * 0.42) * 0.035], scale: 0.016 + (i % 3) * 0.006 }); }
    for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.3, l = 0.5 - Math.abs(i - 2) * 0.08; r.add(tube([[Math.sin(a) * 0.1, 1.5, -0.24], [Math.sin(a) * (0.12 + l * 0.6), 1.5 + Math.cos(a) * l * 0.7, -0.3], [Math.sin(a) * (0.1 + l), 1.52 + Math.cos(a) * l * 1.25, -0.27]], [0.03, 0.022, 0.002], { seg: 6, steps: 9 }), B.torso, { c: m.trim!, metal: 0.92, layer: Skin.plate }); r.add(P.gem, B.torso, { c: eye, glow: 1.5, layer: Skin.bone, at: [Math.sin(a) * (0.12 + l * 0.6), 1.5 + Math.cos(a) * l * 0.7, -0.275], scale: [0.04, 0.07, 0.03] }); }
  }
}

function boss(r: RigBuilder, skin: number) {
  if (skin === 2) return castellan(r);
  const hide = skin ? '#5c141c' : '#4b423c', fire = skin ? '#ff2a3a' : '#ff7a1e', horn = { c: skin ? '#c8a07a' : '#cbb98e', layer: Skin.bone };
  const m: Look = { c: skin ? '#8a2430' : '#5f564e', trim: skin ? '#e0a050' : '#a8906a', metal: 0.88, layer: Skin.plate }, spike = { ...m, c: m.trim!, trim: undefined };
  // A slab of muscle whose skin has split over the furnace inside.
  const c = new Clay(0.0225, { c: hide, layer: Skin.scale, k: 0.06 });
  c.ball(B.hips, [0, 0.98, -0.01], [0.2, 0.125, 0.155]).ball(B.torso, [0, 1.14, 0.005], [0.185, 0.14, 0.145]).ball(B.torso, [0, 1.36, -0.01], [0.27, 0.205, 0.175], { k: 0.09 }).ball(B.torso, [0, 1.5, -0.08], [0.22, 0.12, 0.13], { k: 0.09 });
  c.pair(B.torso, B.torso, (n, q) => { c.ball(n, [q * 0.12, 1.42, 0.115], [0.13, 0.092, 0.075], { k: 0.035 }).limb(n, [q * 0.06, 1.6, -0.03], [q * 0.3, 1.53, -0.02], 0.09, 0.095); for (let i = 0; i < 3; i++) c.ball(n, [q * 0.052, 1.245 - i * 0.075, 0.13 - i * 0.004], [0.05, 0.036, 0.032], { k: 0.016 }); });
  c.limb(B.head, [0, 1.5, 0.0], [0, 1.72, 0.05], 0.12, 0.1);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.345, 1.48, 0], [0.135, 0.135, 0.13]).limb(n, [q * 0.35, 1.44, 0], [q * 0.385, 1.17, 0], 0.1, 0.076).ball(n, [q * 0.37, 1.33, 0.03], [0.09, 0.115, 0.09]));
  c.pair(B.foreL, B.foreR, (n, q) => { c.limb(n, [q * 0.385, 1.17, 0], [q * 0.4, 0.92, 0.01], 0.08, 0.06).ball(n, [q * 0.395, 1.07, 0.004], [0.092, 0.11, 0.092]).ball(n, [q * 0.4, 0.86, 0.03], [0.058, 0.066, 0.075], { k: 0.03 }); for (let i = 0; i < 4; i++) c.limb(n, [q * 0.442, 0.862, -0.03 + i * 0.04], [q * 0.4, 0.796, -0.024 + i * 0.038], 0.028, 0.022, { k: 0.012 }); });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.13, 0.94, 0], [q * 0.16, 0.55, 0.01], 0.145, 0.09).ball(n, [q * 0.155, 0.76, 0.035], [0.11, 0.16, 0.11]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.16, 0.53, 0.01], [q * 0.17, 0.12, -0.02], 0.085, 0.062).ball(n, [q * 0.168, 0.37, -0.05], [0.075, 0.13, 0.08]).limb(n, [q * 0.17, 0.075, -0.07], [q * 0.185, 0.06, 0.17], 0.085, 0.07); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.185 + i * 0.045, 0.05, 0.17], [q * 0.19 + i * 0.07, 0.03, 0.29], 0.045, 0.022, { k: 0.02 }); });
  r.clay(c);
  const cracks: [B, [number, number][], number][] = [
    [B.torso, [[0.0, 1.51], [0.025, 1.43], [-0.012, 1.35], [0.018, 1.27], [-0.01, 1.19], [0.012, 1.1]], 0.017], [B.torso, [[0.02, 1.41], [0.09, 1.385], [0.15, 1.42], [0.215, 1.4]], 0.013], [B.torso, [[-0.01, 1.36], [-0.09, 1.34], [-0.14, 1.385], [-0.22, 1.37]], 0.013],
    [B.torso, [[0.01, 1.265], [0.07, 1.24], [0.11, 1.17]], 0.011], [B.torso, [[-0.005, 1.2], [-0.065, 1.17], [-0.1, 1.1]], 0.011], [B.torso, [[0.13, 1.4], [0.12, 1.33], [0.17, 1.27]], 0.009], [B.torso, [[-0.13, 1.38], [-0.12, 1.3], [-0.16, 1.25]], 0.009],
    [B.armL, [[0.36, 1.43], [0.385, 1.34], [0.37, 1.25]], 0.012], [B.armR, [[-0.36, 1.43], [-0.385, 1.34], [-0.37, 1.25]], 0.012], [B.legL, [[0.13, 0.84], [0.17, 0.75], [0.15, 0.64]], 0.013], [B.legR, [[-0.13, 0.84], [-0.17, 0.75], [-0.15, 0.64]], 0.013],
  ];
  for (const [bone, pts, w] of cracks) r.add(tube(c.drapeOver(pts, w * 0.35), [w * 0.4, w, w * 0.8, w * 0.2], { seg: 6, steps: 14 }), bone, { c: fire, glow: 1.25, layer: Skin.bone });
  // Skull-like head with a heavy brow, a snarl and great swept horns.
  const h = new Clay(0.014, { c: hide, layer: Skin.scale, k: 0.035 }), z = 0.075;
  h.ball(B.head, [0, 1.835, z], [0.115, 0.12, 0.13]).ball(B.head, [0, 1.745, z + 0.06], [0.082, 0.068, 0.085]).limb(B.head, [-0.075, 1.86, z + 0.1], [0.075, 1.86, z + 0.1], 0.03, 0.03).limb(B.head, [0, 1.6, 0.02], [0, 1.76, 0.06], 0.1, 0.09).ball(B.head, [0, 1.79, z + 0.13], [0.026, 0.028, 0.03]);
  h.pair(B.head, B.head, (n, q) => { h.ball(n, [q * 0.074, 1.79, z + 0.085], [0.035, 0.026, 0.036]).ball(n, [q * 0.047, 1.826, z + 0.135], [0.033, 0.02, 0.03], { mode: 'cut', k: 0.014 }); h.limb(n, [q * 0.07, 1.72, z + 0.05], [q * 0.028, 1.685, z + 0.11], 0.03, 0.028); });
  h.limb(B.head, [-0.055, 1.728, z + 0.145], [0.055, 1.728, z + 0.145], 0.019, 0.019, { mode: 'cut', k: 0.01 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: fire, glow: 2.4, at: [0.046, 1.824, z + 0.112], scale: [0.045, 0.024, 0.028] }); r.add(P.ball, B.head, { c: fire, glow: 1.1, at: [0, 1.728, z + 0.105], scale: [0.085, 0.024, 0.04] });
  for (let i = 0; i < 6; i++) { const x = -0.043 + i * 0.0172, l = i === 1 || i === 4 ? 0.032 : 0.019; r.add(P.cone, B.head, { ...horn, at: [x, 1.742, z + 0.138 - Math.abs(x) * 0.35], rot: [PI, 0, 0], scale: [0.012, l, 0.012] }); r.add(P.cone, B.head, { ...horn, at: [x + 0.006, 1.713, z + 0.135 - Math.abs(x) * 0.35], scale: [0.012, l, 0.012] }); }
  r.pair(tube([[0.08, 1.9, z - 0.01], [0.21, 1.97, z - 0.03], [0.34, 2.0, z], [0.41, 2.12, z + 0.05], [0.38, 2.28, z + 0.08], [0.3, 2.38, z + 0.07]], [0.056, 0.055, 0.047, 0.035, 0.018, 0.002], { seg: 11, steps: 24 }), B.head, horn);
  for (let i = 0; i < 7; i++) { const t = i / 7, a: V3 = [0.13 + t * 0.26, 1.935 + t * 0.16, z - 0.02 + t * 0.05]; r.pair(P.ring, B.head, { ...horn, c: '#8a7654', at: a, rot: [0, PI / 2, 0.45 + t * 0.4], scale: [0.122 - t * 0.04, 0.122 - t * 0.04, 0.2] }); }
  r.pair(tube([[0.07, 1.89, z + 0.07], [0.09, 1.97, z + 0.07], [0.08, 2.07, z + 0.02]], [0.024, 0.016, 0.002], { seg: 6 }), B.head, horn);
  // Scorched plate bolted over the shoulders, forearms and shins.
  pauldrons(r, m, 1.72, 4, { x: 0.36, y: 1.5 });
  for (const [x, y, zz, l] of [[0.37, 1.7, 0.08, 0.3], [0.45, 1.67, 0.0, 0.34], [0.4, 1.69, -0.09, 0.28], [0.54, 1.58, 0.03, 0.22]]) r.pair(tube([[x, y, zz], [x + l * 0.25, y + l * 0.5, zz], [x + l * 0.16, y + l, zz - 0.04]], [0.046, 0.032, 0.002], { seg: 8 }), B.armL, horn);
  shell(r, B.foreL, [[0.93, 0.075, 0.08, 0.01, 0.4], [1.02, 0.094, 0.1, 0.004, 0.396], [1.15, 0.106, 0.11, 0, 0.388]], -PI, PI, m, { seg: 14 }, true);
  for (let i = 0; i < 3; i++) r.pair(tube([[0.475, 0.98 + i * 0.065, -0.02], [0.54, 1.01 + i * 0.065, -0.04], [0.57, 1.07 + i * 0.065, -0.07]], [0.024, 0.016, 0.002], { seg: 6 }), B.foreL, spike);
  shell(r, B.shinL, [[0.09, 0.086, 0.095, -0.012, 0.172], [0.3, 0.097, 0.11, -0.014, 0.168], [0.5, 0.104, 0.115, 0, 0.162], [0.6, 0.086, 0.098, 0.01, 0.158]], -PI, PI, m, { keel: 0.12, seg: 16 }, true);
  for (let i = 0; i < 3; i++) shell(r, B.hips, [[0.94 - i * 0.055, 0.236 + i * 0.018, 0.196 + i * 0.016], [1.035 - i * 0.055, 0.216 + i * 0.018, 0.176 + i * 0.016]], -PI, PI, m, { seg: 20, sub: 1, inner: i === 2 });
  shell(r, B.legL, [[0.56, 0.15, 0.175, 0.012, 0.158], [0.74, 0.15, 0.18, 0.012, 0.15], [0.9, 0.14, 0.185, 0.008, 0.13]], -0.6, 1.9, { ...m, skin: (_x, y) => { const k = smooth(y, 0.68, 0.94); return [[B.hips, k * 0.6], [B.legL, 1 - k * 0.6]]; } }, { keel: 0.05, inner: true, point: 0.09 }, true);
  r.add(P.gem, B.hips, { c: fire, glow: 1.6, at: [0, 1.0, 0.2], scale: [0.1, 0.13, 0.05] }); r.add(new THREE.TorusGeometry(0.07, 0.016, 7, 20), B.hips, { ...spike, at: [0, 1.0, 0.193], scale: [1, 1.25, 1] });
  r.add(drape(0.3, 0.34, 0.66, -0.03, { folds: 3, cols: 10, wrap: 0, tatter: 0.3 }), B.skirt, { c: skin ? '#2a0508' : '#2c1c16', at: [0, 0.96, 0.21] });
  cape(r, skin ? '#3c0a10' : '#2c1d18', { w0: 0.72, w1: 1.24, len: 1.38, y: 1.6, z: -0.265, tatter: 0.4 });
  // A cleaver as long as a man, with fire in its core.
  r.add(tube([along(-0.48), along(1.0)], [0.028, 0.032, 0.03], { seg: 9, steps: 4 }), B.main, { c: '#33241a', layer: Skin.leather }); r.add(P.ball, B.main, { ...spike, at: along(-0.5), scale: 0.1 });
  const e = new THREE.Shape(); e.moveTo(-0.26, 0.02); e.quadraticCurveTo(-0.3, 0.22, -0.42, 0.42); e.quadraticCurveTo(-0.02, 0.62, 0.46, 0.4); e.quadraticCurveTo(0.24, 0.26, 0.2, 0.02);
  const hole = new THREE.Path(); hole.moveTo(-0.17, 0.12); hole.lineTo(0.12, 0.12); hole.lineTo(0.14, 0.2); hole.lineTo(-0.2, 0.22); e.holes.push(hole);
  const ax = new THREE.ExtrudeGeometry(e, { depth: 0.03, bevelEnabled: true, bevelSize: 0.024, bevelThickness: 0.026, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.015);
  r.add(ax, B.main, { ...m, trim: undefined, c: skin ? '#a0525a' : '#8c857e', at: along(0.76), rot: [0, PI / 2, 0] } as PartOpts); r.add(ax, B.main, { ...spike, at: along(0.76), rot: [PI, PI / 2, 0], scale: [0.55, 0.55, 0.9] });
  r.add(P.box, B.main, { c: fire, glow: 1.7, at: along(0.785, 0, 0.165), scale: [0.03, 0.09, 0.31] });
}

/** A horned ape in a coat of ice-clotted fur. */
function mane(r: RigBuilder, skin: number) {
  const fur = skin ? '#6f8193' : '#c9d0d4', deep = skin ? '#4a596b' : '#97a4ae', hide = skin ? '#2c333c' : '#46525c', horn = { c: skin ? '#3b3a42' : '#a89c86', layer: Skin.bone };
  const c = new Clay(0.027, { c: fur, layer: Skin.hair, k: 0.07 });
  c.ball(B.hips, [0, 0.98, -0.01], [0.2, 0.14, 0.16]).ball(B.torso, [0, 1.18, 0.02], [0.225, 0.18, 0.18], { c: deep, k: 0.09 }).ball(B.torso, [0, 1.4, -0.03], [0.31, 0.22, 0.2], { k: 0.1 }).ball(B.torso, [0, 1.55, -0.12], [0.26, 0.15, 0.15], { k: 0.09 });
  c.pair(B.torso, B.torso, (n, q) => c.ball(n, [q * 0.12, 1.37, 0.12], [0.13, 0.1, 0.07], { c: hide, layer: Skin.flesh, k: 0.03 }).limb(n, [q * 0.05, 1.6, -0.06], [q * 0.32, 1.52, -0.02], 0.1, 0.11));
  c.limb(B.head, [0, 1.52, 0.0], [0, 1.7, 0.09], 0.13, 0.11);
  c.pair(B.armL, B.armR, (n, q) => c.ball(n, [q * 0.36, 1.48, 0], [0.15, 0.15, 0.145]).limb(n, [q * 0.36, 1.44, 0], [q * 0.4, 1.16, 0.01], 0.115, 0.09).ball(n, [q * 0.385, 1.32, 0.03], [0.1, 0.12, 0.1]));
  c.pair(B.foreL, B.foreR, (n, q) => {
    c.limb(n, [q * 0.4, 1.16, 0.01], [q * 0.415, 0.86, 0.02], 0.1, 0.085).ball(n, [q * 0.412, 1.0, 0.0], [0.115, 0.15, 0.115]).ball(n, [q * 0.415, 0.79, 0.04], [0.068, 0.075, 0.085], { c: hide, layer: Skin.flesh, k: 0.03 });
    for (let i = 0; i < 4; i++) c.limb(n, [q * 0.462, 0.79, -0.025 + i * 0.044], [q * 0.415, 0.71, -0.018 + i * 0.042], 0.031, 0.025, { c: hide, layer: Skin.flesh, k: 0.012 });
  });
  c.pair(B.legL, B.legR, (n, q) => c.limb(n, [q * 0.13, 0.94, 0], [q * 0.16, 0.55, 0.02], 0.14, 0.095).ball(n, [q * 0.155, 0.76, 0.03], [0.115, 0.16, 0.115]));
  c.pair(B.shinL, B.shinR, (n, q) => { c.limb(n, [q * 0.16, 0.53, 0.02], [q * 0.17, 0.13, -0.02], 0.095, 0.09).ball(n, [q * 0.17, 0.2, -0.01], [0.115, 0.13, 0.12]); c.limb(n, [q * 0.17, 0.06, -0.06], [q * 0.185, 0.05, 0.14], 0.075, 0.07, { c: hide, layer: Skin.flesh, k: 0.03 }); for (const i of [-1, 0, 1]) c.limb(n, [q * 0.185 + i * 0.042, 0.045, 0.14], [q * 0.19 + i * 0.06, 0.03, 0.24], 0.036, 0.022, { c: hide, layer: Skin.flesh, k: 0.015 }); });
  r.clay(c);
  // Long guard hair, hanging in clumps from the shoulders, the forearms, the back and the thighs.
  const clump = (bone: B, at: V3, dir: V3, w: number, tint = 0) => r.add(tube([at, [at[0] + dir[0] * 0.5, at[1] + dir[1] * 0.45, at[2] + dir[2] * 0.6], [at[0] + dir[0] * 0.8, at[1] + dir[1], at[2] + dir[2]]], [w, w * 0.72, 0.002], { seg: 6, steps: 5, squash: 0.55 }), bone, { c: tint ? deep : fur, layer: Skin.hair });
  for (const q of [-1, 1] as const) {
    const arm = q > 0 ? B.armL : B.armR, fore = q > 0 ? B.foreL : B.foreR, leg = q > 0 ? B.legL : B.legR, shin = q > 0 ? B.shinL : B.shinR;
    for (let i = 0; i < 9; i++) { const a = i * 0.7 - 0.4, x = Math.cos(a), z = Math.sin(a); clump(arm, [q * (0.37 + x * 0.12), 1.5 - (i % 3) * 0.06, z * 0.12], [q * (0.05 + x * 0.05), -0.2 - (i % 2) * 0.06, z * 0.07], 0.05, i % 3 === 1 ? 1 : 0); }
    for (let i = 0; i < 10; i++) { const a = i * 0.63, x = Math.cos(a), z = Math.sin(a); clump(fore, [q * 0.412 + x * 0.1, 1.06 - (i % 2) * 0.09, z * 0.1], [x * 0.05, -0.19, z * 0.05], 0.042, i % 3 === 0 ? 1 : 0); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, x = Math.cos(a), z = Math.sin(a); clump(leg, [q * 0.15 + x * 0.11, 0.82 - (i % 2) * 0.1, z * 0.11], [x * 0.04, -0.2, z * 0.04], 0.045, i % 2); clump(shin, [q * 0.17 + x * 0.09, 0.32 - (i % 2) * 0.06, z * 0.09], [x * 0.05, -0.2, z * 0.05], 0.042, i % 2); }
  }
  for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.7, x = Math.sin(a), z = -Math.cos(a); clump(B.torso, [x * 0.24, 1.56 - (i % 3) * 0.09, -0.05 + z * 0.15], [x * 0.09, -0.27, z * 0.1], 0.06, i % 3 === 2 ? 1 : 0); }
  for (let i = 0; i < 7; i++) clump(B.torso, [-0.15 + i * 0.05, 1.27 - Math.abs(i - 3) * -0.012, 0.17 - Math.abs(i - 3) * 0.014], [0, -0.22, 0.02], 0.04, i % 2);
  // A flat dark face under a heavy brow, sunk into the mane.
  const h = new Clay(0.0155, { c: fur, layer: Skin.hair, k: 0.03 }), z = 0.1, face: ClayOpts = { c: hide, layer: Skin.flesh };
  h.ball(B.head, [0, 1.8, z], [0.135, 0.13, 0.13]).ball(B.head, [0, 1.75, z + 0.075], [0.098, 0.1, 0.075], face).ball(B.head, [0, 1.7, z + 0.12], [0.072, 0.05, 0.055], face).limb(B.head, [-0.075, 1.822, z + 0.115], [0.075, 1.822, z + 0.115], 0.027, 0.027, { ...face, k: 0.02 });
  h.pair(B.head, B.head, (n, q) => h.ball(n, [q * 0.045, 1.787, z + 0.145], [0.026, 0.018, 0.028], { ...face, mode: 'cut', k: 0.012 }).ball(n, [q * 0.018, 1.742, z + 0.172], [0.011, 0.009, 0.014], { ...face, mode: 'cut', k: 0.006 }));
  h.limb(B.head, [-0.05, 1.692, z + 0.165], [0.05, 1.692, z + 0.165], 0.011, 0.011, { ...face, mode: 'cut', k: 0.01 });
  r.clay(h);
  r.pair(P.ball, B.head, { c: skin ? '#ffcf5a' : '#8fe9ff', glow: 1.7, at: [0.045, 1.787, z + 0.128], scale: [0.032, 0.02, 0.022] });
  r.pair(tube([[0.036, 1.68, z + 0.155], [0.042, 1.715, z + 0.178], [0.038, 1.755, z + 0.17]], [0.014, 0.011, 0.002], { seg: 6 }), B.head, { c: '#e2dcc4', layer: Skin.bone });
  // Ram's horns, ringed, curling back and round.
  const curl = Array.from({ length: 11 }, (_, i): V3 => { const a = i * (skin ? 0.4 : 0.36) - 0.5, R = 0.15 - i * 0.005; return [0.1 + i * 0.019, 1.87 + Math.cos(a) * R - 0.12, z - 0.05 - Math.sin(a) * R]; });
  r.pair(tube(curl, [0.052, 0.054, 0.05, 0.046, 0.041, 0.036, 0.03, 0.024, 0.017, 0.01, 0.002], { seg: 10, steps: 30 }), B.head, horn);
  for (let i = 1; i < 7; i++) r.pair(P.ball, B.head, { ...horn, c: skin ? '#55535c' : '#c4b89c', at: curl[i], scale: 0.112 - i * 0.012 });
  for (let i = 0; i < 12; i++) { const a = i * 0.52, x = Math.cos(a), y = Math.sin(a); clump(B.head, [x * 0.11, 1.78 + y * 0.1, z + 0.03 - Math.abs(y) * 0.03], [x * 0.08, y * 0.05 - 0.1, -0.02], 0.036, i % 2); }
  // Icicles have grown along the spine.
  for (let i = 0; i < 5; i++) r.add(P.spike, B.torso, { c: '#bfeaff', glow: 0.22, layer: Skin.bone, at: [(i % 2 ? 0.05 : -0.05), 1.68 - i * 0.09, -0.22 - Math.sin(i) * 0.02], rot: [-1.0, 0, i % 2 ? -0.25 : 0.25], scale: [0.04, (skin ? 0.3 : 0.22) - i * 0.02, 0.04] });
}

/** Field stones and old ice, held together by something that hates being woken. Others are grown from coral or cast in bronze. */
function golem(r: RigBuilder, skin: number) {
  const bronze = skin === 3, layer = bronze ? Skin.plate : Skin.bone, metal = bronze ? 0.9 : 0;
  const rock = { c: ['#8d949a', '#5a5f70', '#77564e', '#8a6026', '#7c7f6e'][skin], layer, metal }, dark = { c: ['#666e76', '#3d4152', '#4a5a5c', '#4a3a24', '#565a4a'][skin], layer, metal }, ice = { c: ['#5cb0dc', '#6a5cc8', '#e08a72', '#e8bc5a', '#9ae05a'][skin], glow: [0.16, 0.3, 0.05, 0, 0.1][skin], layer, metal }, core = ['#2ab4f0', '#8a3cff', '#2ae8d8', '#ffa62a', '#a8ff3a'][skin];
  const stone = (bone: B, seed: number, at: V3, scale: V3, rot: V3 = [0, 0, 0], o = rock) => r.add(boulder(seed, 3, 1), bone, { ...o, at, scale, rot });
  const both = (bone: B, seed: number, at: V3, scale: V3, rot: V3 = [0, 0, 0], o = rock) => r.pair(boulder(seed, 3, 1), bone, { ...o, at, scale, rot });
  const shard = (bone: B, at: V3, len: number, w: number, rot: V3, pair = false) => { const g = new THREE.CylinderGeometry(0.5, 0.62, 0.7, 5).translate(0, 0.35, 0), t = new THREE.ConeGeometry(0.5, 0.3, 5).translate(0, 0.85, 0), o = { ...ice, at, rot, scale: [w, len, w] as V3 }; if (pair) r.pair([g, t], bone, o); else r.add([g, t], bone, o); };
  stone(B.hips, 3, [0, 0.98, -0.01], [0.23, 0.15, 0.18]); stone(B.torso, 11, [0, 1.16, 0], [0.2, 0.14, 0.17], [0, 0.6, 0], dark);
  stone(B.torso, 5, [0, 1.42, -0.02], [0.38, 0.27, 0.26], [0.1, 0.2, 0]); stone(B.torso, 19, [0.13, 1.34, 0.15], [0.17, 0.15, 0.1], [0, 0.4, 0.3], dark); stone(B.torso, 23, [-0.15, 1.45, 0.13], [0.18, 0.13, 0.11], [0.2, 0, -0.3]);
  // The seam of ice that drives it.
  r.add(P.gem, B.torso, { c: core, glow: 1.0, at: [0, 1.38, 0.235], scale: [0.13, 0.2, 0.08] }); for (const [x, y, a] of [[0.07, 1.47, -0.7], [-0.08, 1.31, -0.8], [0.02, 1.25, 0.2]]) r.add(P.gem, B.torso, { c: core, glow: 0.8, at: [x, y, 0.235], rot: [0, 0, a], scale: [0.05, 0.12, 0.04] });
  stone(B.head, 29, [0, 1.74, 0.07], [0.15, 0.13, 0.14], [0.1, 0, 0]); stone(B.head, 31, [0, 1.67, 0.13], [0.11, 0.07, 0.08], [0, 0.3, 0], dark); stone(B.head, 37, [0, 1.82, 0.13], [0.14, 0.045, 0.07], [0.2, 0, 0]);
  r.pair(P.ball, B.head, { c: core, glow: 2.2, at: [0.052, 1.768, 0.185], scale: [0.045, 0.026, 0.03] });
  both(B.armL, 7, [0.42, 1.5, 0], [0.2, 0.19, 0.19], [0.3, 0.2, 0.2]); both(B.armL, 13, [0.42, 1.27, 0], [0.1, 0.14, 0.1], [0, 0.5, 0], dark);
  both(B.foreL, 17, [0.43, 1.04, 0.01], [0.155, 0.19, 0.155], [0, 0.9, 0.1]); both(B.foreL, 41, [0.43, 0.83, 0.05], [0.145, 0.12, 0.15], [0.3, 0, 0], dark);
  for (let i = 0; i < 3; i++) both(B.foreL, 43 + i, [0.44, 0.75, -0.02 + i * 0.075], [0.06, 0.07, 0.04], [0, 0, 0.2]);
  both(B.legL, 47, [0.16, 0.76, 0.01], [0.14, 0.2, 0.15], [0, 0.4, 0]); both(B.shinL, 53, [0.17, 0.36, 0], [0.135, 0.21, 0.14], [0, 1.2, 0], dark); both(B.shinL, 59, [0.18, 0.09, 0.05], [0.155, 0.1, 0.2], [0, 0, 0]);
  if (skin === 2) {
    // Coral has branched over the shoulders and the back, and shells have settled in the joints.
    const branch = (bone: B, at: V3, dir: V3, len: number, w: number, c: string, n: number, pair: boolean) => {
      const end: V3 = [at[0] + dir[0] * len, at[1] + dir[1] * len, at[2] + dir[2] * len], o = { c, layer: Skin.bone }, g = tube([at, [mid(at[0], end[0], 0.5) + 0.02, mid(at[1], end[1], 0.5), mid(at[2], end[2], 0.5) - 0.01], end], [w, w * 0.85, w * 0.6], { seg: 6, steps: 5 });
      if (pair) r.pair(g, bone, o); else r.add(g, bone, o);
      r[pair ? 'pair' : 'add'](P.ball, bone, { ...o, at: end, scale: w * 1.5 });
      if (n) for (const s of [-1, 1]) branch(bone, [mid(at[0], end[0], 0.6), mid(at[1], end[1], 0.6), mid(at[2], end[2], 0.6)], [dir[0] + s * 0.7, dir[1] * 0.85, dir[2] + s * 0.25], len * 0.62, w * 0.72, c, n - 1, pair);
    };
    branch(B.armL, [0.42, 1.6, -0.02], [0.3, 0.9, 0], 0.32, 0.034, '#e8806a', 2, true); branch(B.torso, [0.09, 1.6, -0.16], [0.1, 0.9, -0.4], 0.36, 0.036, '#d8605a', 2, true); branch(B.torso, [0, 1.62, -0.14], [0, 0.95, -0.3], 0.44, 0.04, '#e8a070', 2, false);
    branch(B.head, [0.05, 1.85, 0.05], [0.35, 0.85, -0.1], 0.22, 0.02, '#e8806a', 1, true); branch(B.foreL, [0.54, 1.06, 0], [0.8, 0.5, -0.3], 0.17, 0.022, '#d8605a', 1, true);
    for (const [x, y, z, s] of [[0.3, 1.4, 0.2, 0.1], [0.05, 1.12, 0.17, 0.08], [0.2, 1.24, 0.19, 0.07]] as const) r.pair(lathe([[0.5, 0], [0.46, 0.2], [0.2, 0.75], [0, 0.8]], 9), B.torso, { c: '#cdbfa8', layer: Skin.bone, at: [x, y, z], rot: [1.2, 0, 0.3], scale: s });
    return;
  }
  if (skin === 4) {
    // Moss on everything that faces up, ivy on everything that does not, and one small birch that has not noticed.
    const moss = (bone: B, at: V3, s: V3, i: number, pair = false) => r[pair ? 'pair' : 'add'](boulder(71 + i, 3, 0.8), bone, { c: ['#6d8040', '#86984e', '#55702f'][i % 3], layer: Skin.hair, at, scale: s, rot: [0, i, 0] });
    moss(B.armL, [0.42, 1.62, -0.01], [0.19, 0.09, 0.18], 0, true); moss(B.torso, [0.16, 1.63, -0.08], [0.2, 0.1, 0.18], 1, true); moss(B.torso, [0, 1.55, -0.2], [0.27, 0.14, 0.11], 2); moss(B.head, [0, 1.87, 0.05], [0.14, 0.06, 0.13], 0); moss(B.foreL, [0.46, 1.17, 0], [0.13, 0.06, 0.13], 1, true); moss(B.shinL, [0.18, 0.55, 0], [0.12, 0.05, 0.12], 2, true); moss(B.legL, [0.18, 0.86, 0.08], [0.09, 0.06, 0.08], 0, true);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, d = 0.05 * Math.sqrt(i), x = Math.cos(a) * d * 1.5, z = -0.1 + Math.sin(a) * d * 0.7; r.add(tube([[x, 1.63 - x * x * 0.35, z], [x * 1.1, 1.74 + (i % 4) * 0.025 - x * x * 0.4, z * 1.2]], [0.009, 0.001], { seg: 3, steps: 1 }), B.torso, { c: i % 3 ? '#8aa04a' : '#b0b86a', layer: Skin.hair }); }
    r.add(tube([[-0.17, 1.6, -0.12], [-0.2, 1.86, -0.14], [-0.16, 2.12, -0.13]], [0.024, 0.017, 0.006], { seg: 6, steps: 8 }), B.torso, { c: '#d8d4c4', layer: Skin.bone }); for (let i = 0; i < 30; i++) { const a = i * 2.4, y = 1.95 + (i / 30) * 0.32, d = 0.15 * Math.sin((i / 30) * 2.6 + 0.4); r.add(leaf(0.1, 0.07, 0.2), B.torso, { c: ['#8ab04a', '#a8c45a', '#6a9038'][i % 3], layer: Skin.leather, at: [-0.17 + Math.cos(a) * d, y, -0.13 + Math.sin(a) * d], rot: [0.9, -a, 0.8] }); }
    for (const [a, b, bone] of [[[0.3, 1.52, 0.16], [0.2, 1.1, 0.19], B.torso], [[-0.28, 1.56, 0.14], [-0.05, 1.2, 0.24], B.torso]] as [V3, V3, B][]) { r.add(tube([a, [mid(a[0], b[0], 0.4) + 0.05, mid(a[1], b[1], 0.5), mid(a[2], b[2], 0.5) + 0.05], b], [0.013, 0.012, 0.004], { seg: 5, steps: 8 }), bone, { c: '#5a4a30', layer: Skin.bone }); for (let i = 0; i < 9; i++) { const t = i / 8; r.add(leaf(0.085, 0.07, 0.2), bone, { c: i % 2 ? '#5f8a3a' : '#7a9a44', layer: Skin.leather, at: [mid(a[0], b[0], t) + (i % 2 ? 0.04 : -0.03), mid(a[1], b[1], t), mid(a[2], b[2], t) + 0.055], rot: [0.5, 0, i % 2 ? -1 : 1] }); } }
    for (const [x, y, z, s] of [[0.5, 1.6, 0.09, 0.09], [0.56, 1.53, 0.02, 0.07]] as const) r.add(P.dome, B.armL, { c: '#c86a2e', layer: Skin.leather, at: [x, y, z], rot: [0.4, 0, -0.5], scale: [s, s * 0.7, s] });
    return;
  }
  if (skin === 3) {
    // A face like a mask, a collar of rays, and rivets the size of fists.
    const gold = { c: '#e8bc5a', metal: 0.95, layer: Skin.plate };
    for (let i = 0; i < 9; i++) { const a = (i / 8) * PI, l = i % 2 ? 0.16 : 0.26; r.add(tube([[Math.cos(a) * 0.17, 1.76 + Math.sin(a) * 0.17, 0.0], [Math.cos(a) * (0.17 + l), 1.76 + Math.sin(a) * (0.17 + l), -0.05]], [0.035, 0.003], { seg: 4, steps: 2, squash: 0.45 }), B.head, gold); }
    r.add(new THREE.TorusGeometry(0.17, 0.018, 6, 24), B.head, { ...gold, at: [0, 1.76, 0.0] }).add(tube([[-0.1, 1.83, 0.19], [0, 1.85, 0.215], [0.1, 1.83, 0.19]], [0.014, 0.02, 0.014], { seg: 6, steps: 6 }), B.head, gold).add(tube([[0, 1.84, 0.21], [0, 1.72, 0.235]], [0.012, 0.018], { seg: 6, steps: 2 }), B.head, gold);
    shell(r, B.torso, [[1.5, 0.36, 0.25, 0.01], [1.6, 0.25, 0.19, 0.01], [1.66, 0.17, 0.15, 0.01]], -PI, PI, { c: '#1f4f6a', metal: 0.8, layer: Skin.plate, trim: gold.c }, { seg: 24 });
    r.pair(new THREE.TorusGeometry(0.155, 0.026, 7, 22), B.foreL, { ...gold, at: [0.43, 1.12, 0.01], rot: [PI / 2, 0, 0] }); r.pair(new THREE.TorusGeometry(0.15, 0.024, 7, 22), B.foreL, { ...gold, at: [0.43, 0.94, 0.02], rot: [PI / 2, 0, 0] }); r.pair(new THREE.TorusGeometry(0.15, 0.024, 7, 22), B.shinL, { ...gold, at: [0.17, 0.5, 0], rot: [PI / 2, 0, 0] });
    r.pair(P.ball, B.armL, { ...gold, at: [0.45, 1.6, 0.06], scale: 0.13 });
    return;
  }
  shard(B.armL, [0.42, 1.6, -0.02], skin ? 0.52 : 0.36, 0.09, [-0.2, 0, -0.35], true); shard(B.armL, [0.52, 1.55, 0.04], skin ? 0.36 : 0.26, 0.07, [0.2, 0, -0.8], true); shard(B.armL, [0.37, 1.58, -0.12], 0.3, 0.07, [-0.7, 0, -0.1], true);
  shard(B.torso, [0.1, 1.6, -0.16], skin ? 0.5 : 0.38, 0.1, [-0.6, 0, -0.2]); shard(B.torso, [-0.12, 1.58, -0.17], 0.34, 0.08, [-0.7, 0, 0.3]); shard(B.torso, [0.0, 1.45, -0.24], 0.32, 0.09, [-1.1, 0, 0.05]);
  shard(B.foreL, [0.54, 1.06, 0], 0.24, 0.06, [0, 0, -1.5], true); shard(B.foreL, [0.5, 0.96, -0.08], 0.2, 0.05, [-0.8, 0, -1.2], true);
  if (skin === 1) { shard(B.head, [0.06, 1.85, 0.05], 0.26, 0.05, [-0.2, 0, -0.45], true); shard(B.head, [0, 1.86, 0.08], 0.32, 0.055, [-0.1, 0, 0]); }
}

/** The Pale Queen: a gown of hoarfrost, a crown of icicles and a spear cut from the lake. */
function queen(r: RigBuilder) {
  const flesh: ClayOpts = { c: '#a9c0cf', layer: Skin.flesh }, silk: ClayOpts = { c: '#7fa3bd', layer: Skin.cloth }, ice = { c: '#79bfe2', glow: 0.1, layer: Skin.bone }, silver: Look = { c: '#8fb0c6', trim: '#eaf8ff', metal: 0.9, layer: Skin.plate }, light = '#8ff0ff';
  human(r, { torso: silk, arm: flesh, fore: flesh, hand: flesh, leg: { c: '#5c7c96' }, shin: { c: '#5c7c96' }, foot: { c: '#cfe6f2', layer: Skin.leather }, bulk: 0.86, waist: 0.82 });
  r.add(skirt([[0.02, 0.44, 0.44, -0.05], [0.35, 0.3, 0.29, -0.02], [0.75, 0.19, 0.17], [1.07, 0.135, 0.105]], 12, 0.12), B.skirt, { c: '#a9cbdd', skin: robeSkin });
  r.add(skirt([[0.05, 0.56, 0.56, -0.09], [0.38, 0.37, 0.36, -0.04], [0.78, 0.225, 0.205, -0.006], [1.08, 0.146, 0.116]], 13, 0.14, 0.5), B.skirt, { c: '#e2f0f7', skin: robeSkin });
  for (let i = 0; i < 18; i++) { const a = 0.6 + (i / 17) * (2 * PI - 1.2), w = 0.54 + (i % 2) * 0.03; r.add(P.spike, B.skirt, { ...ice, at: [Math.sin(a) * w, 0.12, -0.08 + Math.cos(a) * w], rot: [PI - Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], scale: [0.035, 0.15 + (i % 3) * 0.05, 0.035], skin: robeSkin }); }
  shell(r, B.torso, [[1.1, 0.138, 0.108], [1.22, 0.142, 0.118, 0.004], [1.34, 0.168, 0.148, 0.01], [1.42, 0.15, 0.132, 0.006]], -PI, PI, silver, { keel: 0.05, seg: 22 });
  belt(r, 0.142, 0.112, '#eaf8ff', 1.07); r.add(P.gem, B.torso, { c: light, glow: 1.8, at: [0, 1.36, 0.165], scale: [0.05, 0.085, 0.03] });
  // Frozen epaulettes and a high collar of blades.
  for (const [x, y, z, l, a] of [[0.27, 1.5, 0.03, 0.26, -0.75], [0.3, 1.49, -0.04, 0.34, -0.95], [0.25, 1.52, -0.08, 0.3, -0.5], [0.33, 1.46, 0.02, 0.2, -1.2]]) r.pair(P.spike, B.armL, { ...ice, at: [x + Math.sin(-a) * l * 0.4, y + Math.cos(a) * l * 0.4, z], rot: [-0.15, 0, a], scale: [0.055, l, 0.055] });
  for (let i = 0; i < 9; i++) { const a = PI * 0.42 + (i / 8) * PI * 1.16, x = Math.sin(a), z = Math.cos(a), l = 0.3 - Math.abs(i - 4) * 0.032; r.add(P.spike, B.torso, { ...ice, at: [x * 0.15, 1.58 + l * 0.42, z * 0.15 - 0.03], rot: [z * 0.42, 0, -x * 0.42], scale: [0.05, l, 0.03] }); }
  shell(r, B.foreL, [[0.93, 0.04, 0.044, 0.008, 0.39], [1.06, 0.054, 0.058, 0.002, 0.38], [1.15, 0.062, 0.066, 0, 0.372]], -PI, PI, silver, { seg: 14, inner: true }, true);
  head(r, { skin: '#b7ccd9', hair: '#eef4f7', long: true, soft: true, eyes: light });
  const hair = { c: '#eef4f7', layer: Skin.hair };
  for (let i = 0; i < 9; i++) { const q = (i - 4) * 0.034; r.add(tube([[q * 1.4, 1.84, -0.09], [q * 2.1, 1.62, -0.14], [q * 2.8, 1.3, -0.17], [q * 2.6, 0.98 + Math.abs(q) * 0.8, -0.2]], [0.026, 0.034, 0.028, 0.004], { seg: 6, steps: 10, squash: 0.6 }), B.torso, hair); }
  r.add(tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * 2 * PI; return [Math.sin(a) * 0.094, 1.868 - Math.cos(a) * 0.012, Math.cos(a) * 0.104 - 0.014]; }), [0.0095], { seg: 6, steps: 36, loop: true }), B.head, { c: '#eaf8ff', metal: 0.92, layer: Skin.plate });
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 2 * PI, front = 0.5 + 0.5 * Math.cos(a), l = 0.1 + front * front * 0.22 + (i % 2) * 0.03; r.add(P.spike, B.head, { ...ice, at: [Math.sin(a) * 0.1, 1.87 + l * 0.46, Math.cos(a) * 0.108 - 0.014], rot: [Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.3], scale: [0.03, l, 0.03] }); }
  r.add(P.gem, B.head, { c: light, glow: 1.7, at: [0, 1.872, 0.1], scale: [0.03, 0.05, 0.02] });
  cape(r, '#c4dbe8', { w0: 0.44, w1: 1.3, len: 1.46, y: 1.54, z: -0.2, tatter: 0.18 });
  r.add(tube([along(-0.75), along(0.0), along(0.95)], [0.014, 0.018, 0.016], { seg: 8, steps: 4 }), B.main, { c: '#6d8ba0', metal: 0.85, layer: Skin.plate });
  r.add(blade([[0, 0.02, 0.016], [0.12, 0.095, 0.03], [0.32, 0.06, 0.024], [0.75, 0.002, 0.002]]), B.main, { c: '#6cc0ec', glow: 0.22, layer: Skin.bone, at: along(0.92) });
  for (const [s, l] of [[1, 0.3], [-1, 0.22]] as const) r.add(P.spike, B.main, { ...ice, at: along(1.0, 0, s * 0.11), rot: [s > 0 ? 0.6 : PI - 0.6, 0, 0], scale: [0.04, l, 0.04] });
  r.add(P.spike, B.main, { ...ice, at: along(-0.85), rot: [-PI / 2, 0, 0], scale: [0.035, 0.26, 0.035] });
}

const archer = (r: RigBuilder, skin: number) => { if (!skin) return poacher(r); bowman(r); arm(r, 'ranger', 2); quiver(r, 2); };

export function mobGeometry(model: string, skin: number) {
  const key = `${model}|${skin}`;
  let g = cache.get(key);
  if (!g) {
    const r = new RigBuilder();
    ({ skeleton, goblin, darkknight: darkKnight, boss, mane, golem, queen, spider, wraith, finned, naga, hydra, hound, worm, sunlord, thornling, poacher: archer, treant, magus, brute, fiend, harpy, drake, roc, portcullis, reliquary })[model as 'skeleton'](r, skin);
    cache.set(key, (g = r.build()));
  }
  return g;
}
