import * as THREE from 'three';
import { finned, hound, hydra, naga, spider, sunlord, worm, wraith } from './beasts';
import { brute, drake, fiend, harpy, magus, poacher, roc, thornling, treant } from './wilds';
import { boulder } from './nature';
import { arm, greatsword, quiver } from './models';
import { crown, goblin, mane, pitLord } from './kin';
import { bowman, castellan, halberdier, portcullis, reliquary, tabard } from './oathless';
import { girdle, skirtOf, tabard as tabardOf, type Hand } from './armoury';
import { PI, along, cape, lathe, mid, robeSkin, shell } from './parts';
import { leaf } from './wilds';
import { B, P, RigBuilder, type Hide, type PartOpts } from './rig';
import { blade, tube, type V3 } from './sculpt';
import { Skin } from './surfaces';
import { mantlet, tint } from './tailor';
import { Page, figure } from './figures';
import { helm, horn, slices } from './helms';
import { cloth, fleshOf, frontOf, harness, hide, metal, person, smith } from './folk';
import { sewn, sheet, type Metal } from './forge';

const cache = new Map<string, THREE.BufferGeometry>();

function skeleton(r: RigBuilder, skin: number) {
  const f = figure('rift'), tone = ['#cdbf9c', '#a8987a', '#8f8a72', '#a8aaa2'][skin], old: Hide = { c: tone, layer: Skin.bone }, stained: Hide = { c: tint(tone, 0.72), layer: Skin.bone }, teeth: Hide = { c: '#d8ccaa', layer: Skin.bone }, [ex, ey, ez] = f.eye;
  r.on(f).skeleton((x, y, z, n) => (n === B.head && z > f.mouth[2] - 0.045 && Math.abs(y - f.mouth[1]) < 0.016 && Math.abs(x) < 0.03 ? teeth : n === B.torso || n === B.hips ? stained : old));
  // Nothing behind the eyes but what drives it.
  r.pair(P.ball, B.head, { c: '#0c0806', at: [ex, ey, ez - 0.026], scale: [0.036, 0.034, 0.03], fit: true }).add(P.ball, B.head, { c: '#0c0806', at: [0, ey - 0.034, ez - 0.012], scale: [0.018, 0.026, 0.03], fit: true });
  r.pair(P.ball, B.head, { c: ['#ff8a3a', '#5affc8', '#8aff6a', '#6c98ff'][skin], glow: 1.8, at: [ex, ey, ez - 0.006], scale: 0.015, fit: true });
  if (skin === 3) return halberdier(r);
  const rag = ['#5a4432', '#3c4a3c', '#3a2c40'][skin], rust = ['#8a7060', '#7d9184', '#c09a4a'][skin], hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  skirtOf(r, f, { c: rag, layer: Skin.cloth }, 0.56, { folds: 7, depth: 0.026, flare: 0.08, open: 34, off: -0.012, from: hip + 0.05, tatter: 0.9 });
  tabardOf(r, f, { c: tint(rag, 0.8) }, 0.17, 0.13, 0.5, false, 0.9);
  girdle(r, f, { trim: rust, off: -0.004, y: hip + 0.055, pouches: 1 });
  // A scrap of hood left around the neck.
  mantlet(r, f, { c: rag }, sh - 0.1, { off: 0.004, folds: 9, tatter: 0.9 });
  // A notched, rusted sword.
  r.add(tube([along(-0.1), along(0.1)], [0.017, 0.017], { seg: 7, steps: 2 }), B.main, { c: '#3a271c', layer: Skin.leather });
  r.add(tube([along(0.1, 0, -0.11), along(0.115), along(0.1, 0, 0.11)], [0.012, 0.018, 0.012], { seg: 6 }), B.main, { c: rust, metal: 0.8 }); r.add(P.ball, B.main, { c: rust, metal: 0.8, at: along(-0.12), scale: 0.045 });
  r.add(blade([[0, 0.034, 0.009], [0.2, 0.036, 0.008], [0.23, 0.027, 0.008], [0.26, 0.036, 0.008], [0.52, 0.034, 0.007], [0.55, 0.026, 0.007], [0.6, 0.034, 0.007], [0.76, 0.028, 0.006], [0.88, 0.003, 0.002]]), B.main, { c: skin ? '#a8bcb0' : '#a08c7c', metal: 0.85, at: along(0.12) });
  if (skin) {
    const m = { ...metal(skin === 1 ? '#62766a' : '#4a4a34', skin === 1 ? '#a9bcab' : '#c9a04a', 0.86) }, h = smith({ lames: 3, bulk: 0.94, band: 0.009, plackart: skin === 2, flutes: skin === 2 ? 5 : 0 });
    if (skin === 2) { for (let i = 0; i < 9; i++) { const q = (i / 9) * PI * 2, l = i % 2 ? 0.06 : 0.095, k = 0.0885; r.add(blade([[0, 0.017, 0.004], [l * 0.5, 0.011, 0.004], [l, 0.001, 0.001]]).rotateX(-PI / 2).rotateY(0), B.head, { ...m, c: m.trim!, trim: undefined, at: [Math.sin(q) * k, ey + 0.085, f.seg.head.a[2] + 0.004 + Math.cos(q) * 0.104], rot: [Math.cos(q) * 0.12, q, 0], fit: true } as PartOpts); } sheet(r, B.head, slices(f, [[0.046, 0.0885, 0.1, 0.11], [0.07, 0.0885, 0.1, 0.11]], 0, 360), { ...m, c: m.trim!, trim: undefined }, { wrap: true, nu: 26, nv: 1, th: 0.004 }); }
    else helm(r, f, 1, m, h);
    harness(r, f, m, h, ['chest', 'shoulders', 'shins', 'knees']); if (skin === 2) harness(r, f, m, h, ['neck', 'arms', 'hips']);
    // Round shield, strapped to the left forearm.
    r.add(lathe([[0.3, 0], [0.29, 0.018], [0.2, 0.04], [0.09, 0.052], [0.088, 0.075], [0.05, 0.1], [0, 0.106]], 28), B.off, { c: '#5a4632', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] }); r.add(lathe([[0, -0.004], [0.3, -0.004]], 28).scale(1, -1, 1), B.off, { c: '#3a2c20', layer: Skin.leather, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    r.add(new THREE.TorusGeometry(0.297, 0.015, 7, 32).rotateY(PI / 2), B.off, { ...m, c: m.trim!, at: [0.446, 0.98, 0.04] }); r.add(lathe([[0.095, 0.046], [0.092, 0.075], [0.055, 0.105], [0, 0.115]], 18), B.off, { ...m, c: m.trim!, at: [0.44, 0.98, 0.04], rot: [0, 0, -PI / 2] });
    for (let i = 0; i < 8; i++) r.add(P.ball, B.off, { ...m, c: m.trim!, at: [0.468, 0.98 + Math.cos(i * 0.785) * 0.235, 0.04 + Math.sin(i * 0.785) * 0.235], scale: [0.022, 0.03, 0.03] });
  }
}

function darkKnight(r: RigBuilder, skin: number) {
  const m: Metal = { c: ['#3c4354', '#5a1c28', '#54788f', '#2f4a3a', '#a8701e', '#4e4440', '#2c2e58', '#626c7c'][skin], trim: ['#8c9ab8', '#d8953f', '#d4eefb', '#c9a04a', '#ffe2a0', '#a8673c', '#d0c0ff', '#c0cde0'][skin], metal: skin === 7 ? 0.76 : 0.92, layer: skin === 5 ? Skin.plate : Skin.etched }, eye = ['#ff2f2a', '#ffae2a', '#7fe8ff', '#7aff9a', '#ffd040', '#ff6a2a', '#c8a8ff', '#6c98ff'][skin], cloth = ['#231b30', '#54121a', '#1c3246', '#1a2620', '#7a2216', '#2c1a16', '#1c1840', '#33425f'][skin];
  const f = figure('knight'), spike: PartOpts = { c: m.trim!, metal: 0.92, layer: Skin.plate }, own = { ...m, puff: 0.003 } as Hide, links: Hide = { c: '#3c3c44', layer: Skin.mail, metal: 0.8, puff: 0.005 }, h: Hand = { band: 0.013, ridge: 0.011, flutes: [0, 7, 5, 0, 9, 0, 7, 0][skin], bulk: 1.3, lames: 5, guard: [0.07, 0.09, 0.08, 0.06, 0.1, 0, 0.09, 0.06][skin], plackart: skin !== 5 };
  r.on(f).body({ page: Page.pale, headless: true, trunk: sewn({ chest: links, arm: links, leg: links }), hands: own, feet: own });
  harness(r, f, m, h); skirtOf(r, f, { c: '#34343c', metal: 0.8, layer: Skin.mail }, 0.76, { folds: 7, depth: 0.009, flare: 0.12 });
  tabardOf(r, f, { c: cloth, trim: m.trim }, 0.17, 0.23, 0.46); girdle(r, f, { trim: m.trim!, off: 0.034, pouches: 0, wide: 0.058 });
  const chest = frontOf(f, f.bones[B.armL][2] - 0.09, 0, h, 0.02);
  if (skin !== 7 && skin !== 5) { r.add(P.gem, B.torso, { c: eye, glow: 1.2, at: [chest[0], chest[1], chest[2] + 0.004], scale: [0.05, 0.078, 0.03], fit: true }); r.add(new THREE.TorusGeometry(0.034, 0.0075, 6, 20), B.torso, { ...spike, at: chest, scale: [1, 1.4, 1], fit: true }); }
  // Horns of steel along the shoulders, on the knees and behind the elbows.
  if (skin !== 7 && skin !== 5) for (let i = 0; i < 3; i++) r.pair(tube([[0.33 + i * 0.05, 1.645 - i * 0.034, 0.05 - i * 0.05], [0.385 + i * 0.07, 1.74 - i * 0.045, 0.045 - i * 0.055], [0.385 + i * 0.1, 1.86 - i * 0.07, -0.005 - i * 0.065]], [0.022, 0.017, 0.0015], { seg: 7 }), B.armL, spike);
  r.pair(tube([[0.147, 0.56, 0.085], [0.147, 0.6, 0.135], [0.147, 0.68, 0.158]], [0.02, 0.013, 0.0015], { seg: 7 }), B.shinL, spike);
  r.pair(tube([[0.4, 1.17, -0.055], [0.43, 1.2, -0.11], [0.44, 1.26, -0.165]], [0.02, 0.013, 0.0015], { seg: 7 }), B.foreL, spike);
  // A closed helm with burning eyes.
  const tier = [5, 8, 7, 6, 8, 4, 9, 4][skin]; helm(r, f, tier, m, h); if ([6, 8, 9].includes(tier)) r.body({ page: Page.pale, headless: true, mask: { c: m.trim!, metal: 0.9, layer: Skin.plate, puff: 0.006 }, trunk: () => null, hands: null, feet: null });
  const [ex, ey, ez] = f.eye; r.pair(P.ball, B.head, { c: eye, glow: 2.2, at: [ex, ey, ez + 0.012], scale: [0.03, 0.012, 0.016], fit: true });
  if (skin < 3) horn(r, f, [[0.088, 0.075, 0.07], [0.17, 0.1, 0.06], [0.235, 0.18, 0.08], [0.225, 0.3, 0.11], [0.17, 0.39, 0.12]], 0.03, ['#8a8478', '#d8b070', '#bfe4f4'][skin], m.trim!);
  cape(r, cloth, { w0: 0.6, w1: 1.02, len: 1.36, y: 1.55, z: -0.23, tatter: 0.25 });
  greatsword(r, [4, 5, 4, 6, 8, 3, 9, 4][skin]);
  if (skin === 7) tabard(r, f, '#40567f', m.trim!, { len: 0.68, tatter: 0.4, badge: true, h, off: 0.012 });
  if (skin === 5) {
    // Nobody unlocked him. He walks as far as the chain lets him, and it lets him further every year.
    const link = { c: '#7a6a5e', metal: 0.88, layer: Skin.plate }, run = (bone: B, a: V3, b: V3, sag: number, n: number, out = 0) => { for (let i = 0; i <= n; i++) { const t = i / n; r.add(new THREE.TorusGeometry(0.03, 0.0095, 4, 8), bone, { ...link, at: [mid(a[0], b[0], t), mid(a[1], b[1], t) - Math.sin(t * PI) * sag, mid(a[2], b[2], t) + Math.sin(t * PI) * out], rot: [i % 2 ? PI / 2 : 0, 0.3, 0.7] }); } };
    run(B.torso, [-0.27, 1.52, 0.13], [0.2, 1.1, 0.17], 0, 14, 0.09); run(B.torso, [0.27, 1.52, 0.13], [-0.2, 1.1, 0.17], 0, 14, 0.09); run(B.foreL, [0.45, 0.98, 0], [0.48, 0.5, 0.04], 0, 10); run(B.hips, [-0.2, 1.02, 0.12], [0.2, 1.02, 0.12], 0.13, 10, 0.1);
    r.pair(new THREE.TorusGeometry(0.085, 0.024, 7, 20).rotateX(PI / 2), B.shinL, { ...link, at: [0.152, 0.2, -0.012] }); r.add(P.ball, B.torso, { ...link, c: '#3e3632', at: [0, 1.12, -0.24], scale: [0.2, 0.22, 0.12] });
  }
  if (skin === 6) {
    // Night sky for a breastplate, and the piece of star that brought him down.
    for (let i = 0; i < 22; i++) { const a = ((i * 0.618) % 1 - 0.5) * 2.1, y = 1.24 + ((i * 7) % 11) * 0.026; r.add(P.gem, B.torso, { c: eye, glow: 1.6, layer: Skin.bone, at: frontOf(f, y, a, h, 0), scale: 0.009 + (i % 3) * 0.005, fit: true }); }
    for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.3, l = 0.5 - Math.abs(i - 2) * 0.08; r.add(tube([[Math.sin(a) * 0.1, 1.5, -0.24], [Math.sin(a) * (0.12 + l * 0.6), 1.5 + Math.cos(a) * l * 0.7, -0.3], [Math.sin(a) * (0.1 + l), 1.52 + Math.cos(a) * l * 1.25, -0.27]], [0.03, 0.022, 0.002], { seg: 6, steps: 9 }), B.torso, { c: m.trim!, metal: 0.92, layer: Skin.plate }); r.add(P.gem, B.torso, { c: eye, glow: 1.5, layer: Skin.bone, at: [Math.sin(a) * (0.12 + l * 0.6), 1.5 + Math.cos(a) * l * 0.7, -0.275], scale: [0.04, 0.07, 0.03] }); }
  }
}

/** What waits at the bottom of the spire, and the one who holds the keep. */
function boss(r: RigBuilder, skin: number) {
  if (skin === 2) return castellan(r);
  pitLord(r, skin);
  cape(r, skin ? '#3c0a10' : '#2c1d18', { w0: 0.72, w1: 1.24, len: 1.38, y: 1.6, z: -0.265, tatter: 0.4 });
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
  // Smaller stones packed into every joint, one on either side of it, so that no daylight shows through him when he walks.
  both(B.hips, 61, [0.13, 0.9, 0], [0.13, 0.11, 0.14], [0, 0.3, 0], dark); both(B.legL, 67, [0.165, 0.6, 0.005], [0.11, 0.1, 0.115], [0, 0.8, 0]); both(B.shinL, 73, [0.168, 0.54, 0.0], [0.105, 0.09, 0.11], [0.4, 0, 0], dark); both(B.shinL, 79, [0.175, 0.17, 0.01], [0.115, 0.09, 0.12], [0, 0.5, 0]);
  both(B.torso, 83, [0.27, 1.47, -0.02], [0.14, 0.14, 0.15], [0, 0.4, 0], dark); both(B.armL, 89, [0.425, 1.19, 0], [0.095, 0.085, 0.095], [0, 0.2, 0]); both(B.foreL, 97, [0.43, 1.16, 0], [0.1, 0.09, 0.1], [0.3, 0, 0], dark); both(B.foreL, 101, [0.432, 0.93, 0.03], [0.115, 0.1, 0.115], [0, 0.6, 0]);
  stone(B.torso, 103, [0, 1.27, 0], [0.24, 0.13, 0.18], [0, 0.9, 0]); stone(B.torso, 107, [0, 1.62, 0.03], [0.13, 0.11, 0.12], [0, 0.2, 0], dark);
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
  const ice = { c: '#79bfe2', glow: 0.1, layer: Skin.bone }, light = '#8ff0ff', m = metal('#8fb0c6', '#eaf8ff', 0.9), h = smith({ bulk: 0.86, lames: 2, band: 0.008, plackart: false, flutes: 5 });
  const f = person(r, 'dame', { page: Page.maid, tone: '#c4dcf2', hair: 'long01', dye: '#eef4f7', eyes: { c: light, glow: 1.3 }, chest: cloth('#9ac0d8'), fore: fleshOf(Page.maid, '#c4dcf2'), leg: cloth('#7f9fb8'), feet: hide('#cfe6f2') }), sh = f.bones[B.armL][2], hip = f.bones[B.legL][2];
  skirtOf(r, f, { c: '#a9cbdd', layer: Skin.cloth }, 0.03, { folds: 9, depth: 0.03, flare: 0.2, off: 0.012 }); skirtOf(r, f, { c: '#e2f0f7', layer: Skin.cloth, trim: '#ffffff' }, 0.04, { folds: 11, depth: 0.045, flare: 0.32, open: 26, off: 0.026 });
  for (let i = 0; i < 18; i++) { const a = 0.6 + (i / 17) * (2 * PI - 1.2), w = 0.5 + (i % 2) * 0.03; r.add(P.spike, B.skirt, { ...ice, at: [Math.sin(a) * w, 0.12, -0.04 + Math.cos(a) * w], rot: [PI - Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], scale: [0.035, 0.15 + (i % 3) * 0.05, 0.035], skin: robeSkin }); }
  harness(r, f, m, h, ['chest', 'arms']); girdle(r, f, { trim: '#eaf8ff', off: 0.03, pouches: 0, y: hip + 0.1, plain: true });
  { const p = f.at('torso', f.t('torso', sh - 0.1), 0, 0.035, 1); r.add(P.gem, B.torso, { c: light, glow: 1.8, at: [p.x, p.y, p.z], scale: [0.04, 0.07, 0.024], fit: true }); }
  // Frozen epaulettes and a high collar of blades.
  for (const [x, y, z, l, a] of [[0.27, 1.5, 0.03, 0.26, -0.75], [0.3, 1.49, -0.04, 0.34, -0.95], [0.25, 1.52, -0.08, 0.3, -0.5], [0.33, 1.46, 0.02, 0.2, -1.2]]) r.pair(P.spike, B.armL, { ...ice, at: [x + Math.sin(-a) * l * 0.4, y + Math.cos(a) * l * 0.4, z], rot: [-0.15, 0, a], scale: [0.055, l, 0.055] });
  for (let i = 0; i < 9; i++) { const a = PI * 0.42 + (i / 8) * PI * 1.16, x = Math.sin(a), z = Math.cos(a), l = 0.3 - Math.abs(i - 4) * 0.032; r.add(P.spike, B.torso, { ...ice, at: [x * 0.15, 1.58 + l * 0.42, z * 0.15 - 0.03], rot: [z * 0.42, 0, -x * 0.42], scale: [0.05, l, 0.03] }); }
  crown(r, f, { ...ice, c: '#b8e6fa', glow: 0.2 }, { n: 13, low: 0.075, tall: (e: number, i: number) => 0.07 + e * e * 0.17 + (i % 2) * 0.025, lean: 0.3, gem: light, wide: 0.014 });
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
