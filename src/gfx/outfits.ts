import * as THREE from 'three';
import { B, P, Part, type Hide, type RigBuilder, type V3 } from './rig';
import { armHarness, cuirass, fauld, gauntlets, girdle, gorget, greave, knee, legHarness, proud, sabaton, skirtOf, spaulders, tabard, tassets, type Hand } from './armoury';
import { Page, figure, type Figure, type HairId } from './figures';
import { RAD, bump, lerp, over, sewn, sheet, through, type Metal } from './forge';
import { helm, slices } from './helms';
import { GEMS, TIERS, cape, crest, mantle } from './parts';
import { tube } from './sculpt';
import { Skin } from './surfaces';
import { baldric, beard, bell, collar, crackOn, hood, locks, mantlet, tint } from './tailor';

export type Tiers = { helmet: number; armor: number; gloves: number; pants: number; boots: number; offhand: number };
const pal = (tier: number) => TIERS[Math.max(0, tier - 1)];
const suit = (tier: number, slot: Part): Metal => { const t = pal(tier); return { c: t.main, trim: t.trim, metal: t.metal, layer: tier >= 5 ? Skin.etched : t.layer, slot }; };

const HANDS: Hand[] = [
  { band: 0.008, ridge: 0, flutes: 0, bulk: 0.94, lames: 2, guard: 0 },
  { band: 0.009, ridge: 0.006, flutes: 0, bulk: 0.98, lames: 3, guard: 0 },
  { band: 0.011, ridge: 0.007, flutes: 0, bulk: 1.04, lames: 3, guard: 0, plackart: true },
  { band: 0.012, ridge: 0.009, flutes: 5, bulk: 1.1, lames: 3, guard: 0.05, plackart: true },
  { band: 0.013, ridge: 0.010, flutes: 0, bulk: 1.16, lames: 4, guard: 0.075, plackart: true },
  { band: 0.014, ridge: 0.007, flutes: 0, bulk: 1.18, lames: 4, guard: 0.06, plackart: true },
  { band: 0.013, ridge: 0.008, flutes: 7, bulk: 1.2, lames: 4, guard: 0.07, plackart: true },
  { band: 0.015, ridge: 0.010, flutes: 9, bulk: 1.24, lames: 4, guard: 0.08, plackart: true },
  { band: 0.013, ridge: 0.012, flutes: 5, bulk: 1.22, lames: 4, guard: 0.09, plackart: true },
];
const hand = (tier: number) => HANDS[Math.max(0, Math.min(8, tier - 1))];

export function knightKit(r: RigBuilder, t: Tiers, _raised = false) {
  const f = figure('knight'); r.on(f);
  const { armor: at, gloves: gt, pants: pt, boots: bt } = t, mail: Hide = { c: '#6d6d74', metal: 0.75, layer: Skin.mail, puff: 0.005 }, linen: Hide = { c: '#8d7f68', layer: Skin.cloth, puff: 0.003 };
  const leg: Hide = pt >= 2 ? { c: '#54545c', metal: 0.7, layer: Skin.mail, puff: 0.004 } : { c: pt ? '#4a3a2a' : '#5b4c3a', layer: pt ? Skin.leather : Skin.cloth, puff: 0.004, slot: pt ? Part.pants : 0 }, shaft: Hide = { c: bt ? '#38271b' : '#4b3827', layer: Skin.leather, puff: 0.007, slot: bt ? Part.boots : 0 };
  const skin: Hide = { c: '#c39579', layer: Skin.flesh }, foreY = f.wrist[1] + 0.02;
  const dress = sewn({ chest: at >= 2 ? mail : linen, arm: at >= 2 ? mail : linen, leg, waist: f.bones[B.legL][2] + 0.08 });
  r.body({
    page: Page.weathered, hair: t.helmet ? null : 'short02', dye: '#6a4a34', headless: t.helmet > 3, mask: t.helmet === 6 || t.helmet >= 8 ? { c: t.helmet === 6 ? pal(6).trim : t.helmet === 9 ? '#e8ebf8' : pal(t.helmet).trim, metal: t.helmet === 9 ? 0.35 : 0.95, layer: Skin.plate, slot: Part.helmet, puff: 0.006 } : undefined,
    trunk: (x, y, z, b) => (b === B.shinL || b === B.shinR) && y < 0.42 ? shaft : (b === B.foreL || b === B.foreR) && y < foreY && !gt ? skin : dress(x, y, z, b),
    hands: gt >= 2 ? { c: pal(gt).main, metal: pal(gt).metal, layer: Skin.plate, slot: Part.gloves, puff: 0.003 } : gt ? { c: '#4a3423', layer: Skin.leather, slot: Part.gloves, puff: 0.003 } : skin,
    feet: bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots, puff: 0.002 } : shaft,
  });
  if (at === 1) jerkin(r, f, suit(1, Part.armor));
  if (at >= 2) { const m = suit(at, Part.armor), h = hand(at); if (at > 5) mantle(r, at, { c: m.trim ?? m.c, metal: 0.92, layer: Skin.plate, slot: Part.armor }, GEMS[at - 1]); cuirass(r, f, m, h); gorget(r, f, m, h); spaulders(r, f, m, h); armHarness(r, f, m, h); }
  if (t.helmet) helm(r, f, t.helmet, suit(t.helmet, Part.helmet), hand(t.helmet));
  if (at < 2) skirtOf(r, f, linen as never, 0.72, { folds: 8, depth: 0.016, flare: 0.16 });
  if (pt >= 2) { skirtOf(r, f, { c: '#66666e', metal: 0.75, layer: Skin.mail, slot: 0 }, 0.80, { folds: 7, depth: 0.008, flare: 0.1 }); tabard(r, f, { c: pal(pt).cloth, trim: pal(pt).trim, slot: Part.pants }, 0.15, 0.2, 0.56); tabard(r, f, { c: pal(pt).cloth, trim: pal(pt).trim, slot: Part.pants }, 0.24, 0.32, 0.5, true); }
  girdle(r, f, { trim: pal(at || 1).trim, off: at >= 2 ? 0.03 : 0.02, pouches: 2 });
  if (pt >= 2) { const m = suit(pt, Part.pants), h = hand(pt); fauld(r, f, m, h); tassets(r, f, m, h); legHarness(r, f, m, h); }
  if (gt >= 2) gauntlets(r, f, suit(gt, Part.gloves), hand(gt));
  if (bt >= 2) { const m = suit(bt, Part.boots), h = hand(bt); greave(r, f, m, h); sabaton(r, f, m, h); if (pt < 2) knee(r, f, m, h); }
}

/** Boiled leather, laced down the front, with broad flaps on the shoulders. */
export function jerkin(r: RigBuilder, f: Figure, m: Metal, o: { one?: boolean; low?: number; plain?: boolean } = {}) {
  const sh = f.bones[B.armL][2], t0 = f.t('torso', o.low ?? 1.06), t1 = f.t('torso', sh + 0.02), dk = { c: '#33241a', layer: Skin.leather, slot: m.slot };
  const wide = through([0, 172], [0.45, 172], [0.62, 78], [1, 46]), S = over(f, 'torso', t0, (u) => t1 + 0.05 * bump(u - 0.5, 0.2), (v) => -wide(v) * RAD, (v) => wide(v) * RAD, 0.011, 0.9);
  sheet(r, B.torso, S, m, { nu: 34, nv: 12, th: 0.006, band: 0.009, lip: 0.0018, edges: [1, 1, 1], d: (u) => 0.0022 * (bump(Math.abs(u - 0.5) - 0.13, 0.008) + bump(Math.abs(u - 0.5) - 0.27, 0.008)) - 0.004 * bump(u - 0.5, 0.012) });
  sheet(r, B.torso, over(f, 'torso', t0, t1 - 0.02, 100 * RAD, 260 * RAD, 0.0105, 0.7), m, { nu: 18, nv: 9, th: 0.005, band: 0.008, lip: 0.0018 });
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { S(0.5 + s * 0.022, 0.12 + i * 0.115, 0.003, a); S(0.5 - s * 0.022, 0.12 + (i + 0.75) * 0.115, 0.003, b); r.add(tube([[a.x, a.y, a.z], [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 + 0.003], [b.x, b.y, b.z]], [0.0032], { seg: 5, steps: 3 }), B.torso, { c: '#c0a878', layer: Skin.cloth, slot: m.slot, fit: true }); }
  if (!o.plain) spaulders(r, f, { ...m, trim: '#4a3423' }, { band: 0.008, ridge: 0, flutes: 0, bulk: 0.86, lames: 2, guard: 0 }, { one: o.one });
  sheet(r, B.torso, over(f, 'neck', 0.98, 0.72, 0, Math.PI * 2, 0.012, 1), dk, { wrap: true, nu: 18, nv: 2, th: 0.005 });
}

const ROBES = ['#4a3f5c', '#6b6450', '#6e2f22', '#2a2f62', '#54142a', '#1d4a3a', '#134e6c', '#7c2616', '#4a3c8c'];
const GLOWS = ['#ffb45a', '#8dffb4', '#ff7a3a', '#a58bff', '#ff5a98', '#4dffa8', '#5ae0ff', '#ffcf5a', '#c49aff'];
const glowOf = (tier: number) => GLOWS[Math.max(0, tier - 1)];
/** A stone in a claw setting. */
const stone = (r: RigBuilder, bone: B, at: V3, s: number, c: string, trim: string, slot: number) => { r.add(new THREE.TorusGeometry(s * 0.62, s * 0.13, 6, 18), bone, { c: trim, metal: 0.95, layer: Skin.plate, slot, fit: true, at, scale: [0.82, 1.1, 1] }); r.add(P.gem, bone, { c, glow: 0.85, slot, fit: true, at: [at[0], at[1], at[2] + s * 0.08], scale: [s * 0.95, s * 1.3, s * 0.6] }); };

export function warlockKit(r: RigBuilder, t: Tiers, raised = false) {
  const f = figure('warlock'); r.on(f);
  const at = Math.max(1, t.armor), pt = Math.max(1, t.pants), { gloves: gt, boots: bt, helmet: ht } = t, k = TIERS[at - 1], cloth = ROBES[at - 1], low = ROBES[pt - 1], sa = t.armor ? Part.armor : 0, sp = t.pants ? Part.pants : 0;
  const edge = at === 1 ? '#a88a54' : k.trim, hem = pt === 1 ? '#a88a54' : TIERS[pt - 1].trim, skin: Hide = { c: '#c39579', layer: Skin.flesh }, robe: Hide = { c: cloth, layer: Skin.cloth, puff: 0.005, slot: sa }, shoe: Hide = { c: '#33261e', layer: Skin.leather, puff: 0.006, slot: bt ? Part.boots : 0 };
  r.body({
    page: Page.old, hair: ht ? null : 'long01', dye: '#b9b4ac', eyes: ht ? { c: glowOf(ht), glow: 1.1 } : undefined,
    trunk: sewn({ chest: robe, arm: robe, leg: { c: tint(low, 0.4), layer: Skin.cloth, slot: sp }, shin: shoe, waist: f.bones[B.legL][2] + 0.09 }),
    hands: gt ? { c: '#3d2b20', layer: Skin.leather, slot: Part.gloves, puff: 0.003 } : skin, feet: bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots, puff: 0.002 } : shoe,
  });
  // Two layers of robe, the outer one open down the front.
  skirtOf(r, f, { c: tint(low, 0.5), layer: Skin.cloth, slot: sp }, 0.05, { folds: 11, depth: 0.018, flare: 0.115 });
  skirtOf(r, f, { c: low, layer: Skin.cloth, slot: sp, trim: hem }, 0.085, { folds: 12, depth: 0.026, flare: 0.165, open: 17, off: 0.028, band: 0.02, lining: tint(low, 0.42) });
  tabard(r, f, { c: tint(low, 0.62), trim: hem, slot: sp }, 0.12, 0.15, 0.2);
  // The breast of the robe crosses over, and is held by a broad sash.
  const sh = f.bones[B.armL][2], w0 = f.t('torso', f.bones[B.legL][2] + 0.05);
  for (const s of [-1, 1]) sheet(r, B.torso, (u, v, o, w) => { const a = (lerp(s * 6, s * 58, v ** 1.2) + (u - 0.5) * 24 * (1 - 0.3 * v)) * RAD; return f.at('torso', lerp(w0, f.t('torso', sh + 0.06), v), a, 0.012 + o, 0.9, w); }, { c: tint(cloth, 0.72), layer: Skin.cloth, slot: sa, trim: edge }, { nu: 5, nv: 14, th: 0.005, band: 0.009, lip: 0.002 });
  girdle(r, f, { c: tint(cloth, 0.55), trim: edge, wide: 0.11, off: 0.022, y: f.bones[B.legL][2] + 0.11, pouches: 0, slot: sa, plain: true });
  girdle(r, f, { trim: edge, wide: 0.036, off: 0.032, y: f.bones[B.legL][2] + 0.10, pouches: 1, slot: sa });
  if (at > 1) stone(r, B.hips, [0, f.bones[B.legL][2] + 0.10, f.seg.torso.a[2] + f.radius('torso', w0, 0, 1) + 0.044], 0.05, glowOf(at), edge, sa);
  bell(r, f, { c: cloth, trim: edge, slot: sa, lining: tint(cloth, 0.42) }, { wide: 0.075 + at * 0.002, drop: 0.12 });
  if (at >= 4) mantlet(r, f, { c: tint(cloth, 0.8), trim: edge, slot: sa }, sh - 0.21, { band: 0.012, folds: 9, grow: 0.012 });
  mantlet(r, f, { c: tint(cloth, at >= 4 ? 0.5 : 0.72), trim: edge, slot: sa }, sh - 0.11, { band: 0.012, off: at >= 4 ? 0.026 : 0.014, folds: 8 });
  if (!ht) collar(r, f, { c: tint(cloth, 0.6), trim: edge, slot: sa }, 0.10 + Math.min(at, 6) * 0.008, { open: 46 });
  if (at >= 2) {
    const m = at === 2 ? { c: '#d8cba4', trim: k.trim, layer: Skin.bone, slot: sa } : suit(at, Part.armor);
    spaulders(r, f, m, { band: 0.011, ridge: 0.008, flutes: at === 4 || at > 6 ? 5 : 0, bulk: 1.12 + Math.min(at, 6) * 0.02, lames: at > 4 ? 3 : 2, guard: 0 });
    if (at > 5) mantle(r, at, { c: k.trim, metal: 0.92, layer: Skin.plate, slot: sa }, GEMS[at - 1], 0.34, 1.6);
    else r.pair(tube([[0.05, sh + 0.09, -0.115], [0.115, sh + 0.2, -0.15], [0.125, sh + 0.33 + at * 0.01, -0.15], [0.07, sh + 0.42 + at * 0.02, -0.12]], [0.03, 0.036, 0.026, 0.002], { seg: 6, steps: 12, squash: 0.35 }), B.torso, { c: k.trim, metal: 0.9, layer: Skin.plate, slot: sa, fit: true });
    stone(r, B.torso, [0, sh - 0.02, f.seg.torso.a[2] + f.radius('torso', f.t('torso', sh - 0.02), 0, 1) + 0.045], 0.045, glowOf(at), edge, sa);
  }
  if (gt >= 2) gauntlets(r, f, suit(gt, Part.gloves), { ...hand(gt), bulk: 1 }, false);
  if (bt >= 2) sabaton(r, f, suit(bt, Part.boots), hand(bt));
  if (pt >= 3) for (const s of [0, 1]) tassets(r, f, s ? suit(pt, Part.pants) : suit(pt, Part.pants), { ...hand(pt), band: 0.011 }, 0.3 + s * 0.0, pt > 5 ? 4 : 3);
  if (at >= 3 && !raised) drapeBack(r, tint(cloth, 0.62), edge);
  // The face: an old scholar, his beard cut square under the hood.
  beard(r, f, ht ? '#d5d0c6' : '#aaa59c', 0.17);
  if (!ht) return;
  const hk = TIERS[ht - 1], brow = { c: hk.trim, metal: 0.92, layer: Skin.plate, slot: Part.helmet };
  hood(r, f, { c: ROBES[ht - 1], trim: hk.trim, slot: Part.helmet }, { deep: 0.012, point: 0.05, off: 0.004 });
  if (ht >= 2) { const S = slices(f, [[0.012, 0.121, 0.135, 0.15], [0.034, 0.121, 0.138, 0.152], [0.052, 0.118, 0.132, 0.15]], -78, 78); sheet(r, B.head, S, { ...brow, c: hk.main, trim: hk.trim, layer: ht >= 5 ? Skin.etched : Skin.plate }, { nu: 22, nv: 3, band: 0.006, th: 0.004, d: (u, v) => 0.010 * bump(u - 0.5, 0.05) + 0.02 * bump(u - 0.5, 0.045) * v }); }
  if (ht >= 3) stone(r, B.head, [0, f.eye[1] + 0.058, f.seg.head.a[2] + 0.155], 0.032, glowOf(ht), hk.trim, Part.helmet);
  if (ht > 5) crest(r, ht, brow, glowOf(ht));
  else if (ht >= 4) for (let i = 0; i < ht - 2; i++) r.pair(tube([[0.05 + i * 0.03, f.eye[1] + 0.062, 0.19 - i * 0.03], [0.07 + i * 0.042, f.eye[1] + 0.15 - i * 0.02, 0.175 - i * 0.045], [0.07 + i * 0.052, f.eye[1] + 0.235 - i * 0.03, 0.12 - i * 0.05]], [0.011, 0.009, 0.001], { seg: 6 }), B.head, { ...brow, fit: true });
}

/** The cloak everybody of rank wears, drawn in the old common measure and carried over. */
const drapeBack = (r: RigBuilder, c: string, trim?: string, o: Parameters<typeof cape>[2] = {}) => cape(r, c, { w0: 0.42, w1: 0.86, trim, ...o });

const LEAF = ['#4d5a34', '#5f6c46', '#7c472a', '#2f5168', '#6a2240', '#2b5a44', '#19607e', '#8f3218', '#453a86'];
export function rangerKit(r: RigBuilder, t: Tiers, raised = false, who: { page: Page; hair: HairId; dye: string } = { page: Page.maid, hair: 'braid01', dye: '#8a5a34' }) {
  const f = figure('ranger'); r.on(f);
  const at = Math.max(1, t.armor), pt = Math.max(1, t.pants), { gloves: gt, boots: bt, helmet: ht } = t, k = TIERS[at - 1], leaf = LEAF[at - 1], sa = t.armor ? Part.armor : 0, sp = t.pants ? Part.pants : 0, light = (h: Hand): Hand => ({ ...h, bulk: h.bulk * 0.86, guard: 0, lames: 2, plackart: false, band: h.band * 0.8 });
  const made = (tier: number, slot: Part): Metal => (tier >= 2 ? suit(tier, slot) : { c: '#7a5636', trim: '#b08c58', layer: Skin.leather, slot }), skin: Hide = { c: '#d2a184', layer: Skin.flesh }, shirt: Hide = { c: at >= 2 ? tint(leaf, 0.8) : '#9a8b68', layer: Skin.cloth, puff: 0.004 }, boot: Hide = { c: bt ? '#4b3522' : '#5a4632', layer: Skin.leather, puff: 0.007, slot: bt ? Part.boots : 0 }, hose: Hide = { c: pt > 1 ? '#3d3226' : '#54442f', layer: Skin.leather, puff: 0.003, slot: sp }, knees = f.bones[B.shinL][2];
  const cloth = sewn({ chest: shirt, arm: shirt, leg: hose, waist: f.bones[B.legL][2] + 0.08 });
  r.body({
    page: who.page, hair: ht ? null : who.hair, dye: who.dye,
    trunk: (x, y, z, b) => ((b === B.shinL || b === B.shinR) && y < knees - 0.06 ? boot : (b === B.foreL || b === B.foreR) && gt ? { c: '#4b3522', layer: Skin.leather, puff: 0.005, slot: Part.gloves } : cloth(x, y, z, b)),
    hands: gt ? { c: '#4b3522', layer: Skin.leather, slot: Part.gloves, puff: 0.0025 } : skin, feet: bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots, puff: 0.002 } : boot,
  });
  const m = made(at, Part.armor), hip = f.bones[B.legL][2], sh = f.bones[B.armL][2];
  skirtOf(r, f, { c: tint(LEAF[pt - 1], 0.85), layer: Skin.cloth, slot: sp, trim: pt >= 2 ? TIERS[pt - 1].trim : undefined }, knees + 0.13, { folds: 9, depth: 0.016, flare: 0.2, open: 14, off: 0.016, band: 0.010, lining: tint(LEAF[pt - 1], 0.4) });
  if (at >= 2) { const h = light(hand(at)); cuirass(r, f, m, h); gorget(r, f, m, h, false); fauld(r, f, m, h, 2); spaulders(r, f, m, h); if (at > 5) mantle(r, at, { c: k.trim, metal: 0.92, layer: Skin.plate, slot: sa }, GEMS[at - 1], 0.31, 1.555); } else jerkin(r, f, { ...m, slot: sa }, { low: hip + 0.03, plain: true });
  if (pt >= 2) { const h = light(hand(pt)), mp = suit(pt, Part.pants); tassets(r, f, mp, h, 0.34, 3); if (pt >= 3) legHarness(r, f, mp, h); }
  if (gt) { const h = light(hand(gt)), mg = made(gt, Part.gloves); sheet(r, B.foreL, over(f, 'fore', 0.9, 0.2, 0, Math.PI * 2, 0.010, 1), mg, { wrap: true, nu: 16, nv: 6, band: h.band, d: (u) => 0.004 * bump(u - 0.25, 0.05) }); for (const q of [0.36, 0.72]) sheet(r, B.foreL, over(f, 'fore', q + 0.05, q, 0, Math.PI * 2, 0.0145, 1), { c: '#33241a', layer: Skin.leather, slot: Part.gloves }, { wrap: true, nu: 14, nv: 1, th: 0.003 }); if (gt >= 3) armHarness(r, f, { ...mg }, h); }
  if (bt) { const h = light(hand(bt)), mb = made(bt, Part.boots); if (bt >= 2) { greave(r, f, mb, h); sabaton(r, f, mb, h); if (pt < 3) knee(r, f, mb, h); } sheet(r, B.shinL, over(f, 'shin', 0.24, 0.13, 0, Math.PI * 2, through([0, 0.016], [1, 0.026]), 1), { c: '#6a4c30', layer: Skin.leather, slot: Part.boots }, { wrap: true, nu: 18, nv: 2, th: 0.006, lining: true }); }
  girdle(r, f, { trim: String(m.trim ?? '#b08c58'), off: at >= 2 ? 0.03 : 0.02, pouches: 2, wide: 0.044 });
  if (at < 2) baldric(r, f, '#33241a', { off: 0.017, wide: 0.036, left: true });
  if (!raised) drapeBack(r, leaf, undefined, { w0: 0.4, w1: 0.8, len: 1.16, z: -0.19 });
  if (at < 2) mantlet(r, f, { c: leaf }, sh - 0.075, { off: 0.018, folds: 8 }); else if (!ht) collar(r, f, { c: leaf, trim: k.trim }, 0.075, { open: 50, flare: 0.02 });
  if (!ht) return;
  const hk = TIERS[ht - 1], brow = { c: hk.trim, metal: Math.max(0.85, hk.metal), layer: Skin.plate, slot: Part.helmet };
  hood(r, f, { c: LEAF[ht - 1], trim: ht >= 3 ? hk.trim : undefined, slot: Part.helmet }, { point: 0.035 });
  locks(r, f, '#8a5a34', sh - 0.13);
  if (ht >= 2) { sheet(r, B.head, slices(f, [[0.006, 0.120, 0.127, 0.15], [0.03, 0.121, 0.13, 0.152], [0.055, 0.115, 0.122, 0.15]], (v) => -lerp(100, 78, v), (v) => lerp(100, 78, v)), { ...brow, c: hk.main, trim: hk.trim, layer: ht >= 5 ? Skin.etched : Skin.plate }, { nu: 24, nv: 3, band: 0.005, th: 0.004, d: (u, v) => 0.016 * bump(u - 0.5, 0.05) * (0.3 + v) }); for (const s of [-1, 1]) sheet(r, B.head, slices(f, [[-0.1, 0.105, 0.1, 0.13], [-0.04, 0.121, 0.125, 0.15], [0.012, 0.122, 0.128, 0.152]], (v) => s * 88 - lerp(8, 30, v), (v) => s * 88 + lerp(6, 26, v)), { ...brow, c: hk.main, trim: hk.trim }, { nu: 6, nv: 5, band: 0.005, th: 0.004 }); }
  if (ht > 5) crest(r, ht, brow, GEMS[ht - 1]);
  if (ht >= 3 && ht < 6) for (let i = 0; i < ht - 2; i++) r.pair(tube([[0.122, f.eye[1] + 0.03 - i * 0.03, 0.05], [0.142, f.eye[1] + 0.085 - i * 0.022, -0.02], [0.14, f.eye[1] + 0.17 - i * 0.035, -0.115 - i * 0.015]], [0.016, 0.016, 0.001], { seg: 6, squash: 0.3, steps: 9 }), B.head, { ...brow, fit: true });
  if (ht >= 4) stone(r, B.head, [0, f.eye[1] + 0.05, f.seg.head.a[2] + 0.146], 0.026, GEMS[ht - 1], hk.trim, Part.helmet);
}

const RIFT = '#12b89a', COATS = ['#3f4a48', '#37474a', '#5c5d50', '#4a2723', '#1f2f4c', '#321326', '#15291f', '#123447', '#6a2c14', '#2a2158'];
/** Plate on the shield side, a long split coat on the other, and no helmet to hide the mark. */
export function riftKit(r: RigBuilder, t: Tiers) {
  const f = figure('rift'); r.on(f);
  const { armor: at, pants: pt, gloves: gt, boots: bt } = t, coat = COATS[Math.min(9, at)], low = COATS[Math.min(9, pt || at)], hard = at >= 2, sa = at ? Part.armor : 0, sp = pt ? Part.pants : 0, trim = hard ? pal(at).trim : '#a88a54', sh = f.bones[B.armL][2], hip = f.bones[B.legL][2], knees = f.bones[B.shinL][2];
  const sleeve: Hide = { c: coat, layer: Skin.cloth, puff: 0.006, slot: sa }, glove: Hide = { c: '#33271f', layer: Skin.leather, puff: 0.005, slot: gt ? Part.gloves : 0 }, boot: Hide = { c: '#2c211a', layer: Skin.leather, puff: 0.007, slot: bt ? Part.boots : 0 }, hose: Hide = { c: pt ? '#2d2a2c' : '#3d372f', layer: Skin.leather, puff: 0.003, slot: sp };
  r.body({
    page: Page.young, hair: 'ponytail01', dye: '#b9b6b2',
    trunk: (_x, y, _z, b) => ((b === B.shinL || b === B.shinR) && y < knees - 0.03 ? boot : b === B.shinL || b === B.shinR || b === B.legL || b === B.legR || b === B.hips ? hose : b === B.foreL || b === B.foreR ? glove : sleeve),
    hands: { ...glove, puff: 0.003 }, feet: bt >= 2 ? { c: pal(bt).main, metal: pal(bt).metal, layer: Skin.plate, slot: Part.boots, puff: 0.002 } : boot,
  });
  skirtOf(r, f, { c: low, layer: Skin.cloth, slot: sp, trim }, 0.24, { folds: 8, depth: 0.028, flare: 0.2, open: 36, off: 0.024, band: 0.016, lining: '#1f6f66' });
  if (hard) { const m = suit(at, Part.armor), h = hand(at); cuirass(r, f, m, { ...h, plackart: at >= 5 }); fauld(r, f, m, h, 2); spaulders(r, f, m, { ...h, bulk: h.bulk * 1.08, lames: h.lames + 1, guard: h.guard + 0.03 }, { one: true }); if (at > 5) mantle(r, at, { c: trim, metal: 0.92, layer: Skin.plate, slot: sa }, GEMS[at - 1], 0.36, 1.6, true); else if (at > 2) for (let i = 0; i < at - 2; i++) horn1(r, f, i, trim, sa); }
  else jerkin(r, f, { c: at ? '#5d4432' : tint(coat, 0.9), trim: '#8a7658', layer: Skin.leather, slot: sa }, { one: true, low: hip + 0.03 });
  // Edges of cloth that would otherwise end in the open.
  sheet(r, B.torso, over(f, 'neck', 1.0, 0.72, 0, Math.PI * 2, 0.008, 1), { c: tint(coat, 0.7), layer: Skin.cloth, slot: sa }, { wrap: true, nu: 18, nv: 2, th: 0.004 });
  sheet(r, B.foreL, over(f, 'fore', 0.2, 0.08, 0, Math.PI * 2, 0.0095, 1), { c: '#271d17', layer: Skin.leather, slot: glove.slot }, { wrap: true, nu: 16, nv: 1, th: 0.004 });
  collar(r, f, { c: tint(coat, 1.1), trim, slot: sa }, 0.115 + Math.min(at, 6) * 0.005, { open: 48, flare: 0.035 });
  // The plain shoulder wears a leather cap.
  sheet(r, B.armR, (u, v, o, w) => { const a = lerp(-150, 150, u) * RAD, p = v; f.at('arm', lerp(0.42, -0.12, p), Math.PI / 2 + a * 0.62, 0.016 + 0.012 * (1 - p) + o, 1, w); w.x = -w.x; return w; }, { c: '#4a3626', layer: Skin.leather, trim, slot: sa }, { nu: 16, nv: 5, one: true, lining: true, band: 0.009, lip: 0.002 });
  if (!hard) baldric(r, f, '#33241a', { off: 0.018, wide: 0.04 });
  girdle(r, f, { trim, off: hard ? 0.03 : 0.022, pouches: 1 }); girdle(r, f, { trim, off: hard ? 0.034 : 0.026, y: hip + 0.03, wide: 0.034, pouches: 0 });
  if (pt >= 2) { const m = suit(pt, Part.pants), h = hand(pt); tassets(r, f, m, h, 0.36, 3); legHarness(r, f, m, h); }
  if (gt >= 2) { const m = suit(gt, Part.gloves), h = hand(gt); gauntlets(r, f, m, h); armHarness(r, f, m, h); } else if (gt) sheet(r, B.foreL, over(f, 'fore', 0.92, 0.2, 0, Math.PI * 2, 0.012, 1), suit(1, Part.gloves), { wrap: true, nu: 16, nv: 5, band: 0.009, lip: 0.002 });
  if (bt >= 2) { const m = suit(bt, Part.boots), h = hand(bt); greave(r, f, m, h); sabaton(r, f, m, h); if (pt < 2) knee(r, f, m, h); }
  if (at >= 3) drapeBack(r, tint(coat, 0.8), trim, { x: 0.14, w0: 0.3, w1: 0.5, len: 1.12, folds: 3 });
  // The mark: down the breast, along the sword arm and over one cheek.
  const o = { off: hard ? (q: number, a: number) => proud(f, { ...hand(at), plackart: false }, q, a) + 0.002 + (at >= 5 && q < f.t('torso', sh - 0.2) ? 0.006 : 0) : 0.016, slot: 0 }, ty = (y: number) => f.t('torso', y);
  crackOn(r, f, 'torso', B.torso, [[ty(sh - 0.03), -30], [ty(sh - 0.1), -10], [ty(sh - 0.15), -22], [ty(sh - 0.24), -2], [ty(sh - 0.33), -16]], 0.011 + at * 0.0008, RIFT, o);
  crackOn(r, f, 'torso', B.torso, [[ty(sh - 0.1), -10], [ty(sh - 0.12), 8], [ty(sh - 0.17), 16], [ty(sh - 0.18), 34], [ty(sh - 0.24), 44]], 0.008, RIFT, o);
  crackOn(r, f, 'arm', B.armR, [[0.36, 40], [0.5, 66], [0.62, 44], [0.78, 74], [0.92, 58]], 0.0095, RIFT, { off: gt >= 2 ? 0.017 : 0.007, right: true });
  if (gt < 2) crackOn(r, f, 'fore', B.foreR, [[0.12, 60], [0.3, 86], [0.45, 62], [0.62, 92], [0.8, 70]], 0.0095, RIFT, { off: gt ? 0.016 : 0.007, right: true });
  crackOn(r, f, 'head', B.head, [[f.t('head', f.eye[1] + 0.05), -20], [f.t('head', f.eye[1] + 0.026), -29], [f.t('head', f.eye[1] - 0.03), -26], [f.t('head', f.eye[1] - 0.055), -36], [f.t('head', f.eye[1] - 0.09), -28]], 0.0034, RIFT, { off: 0.0006 });
  r.add(new THREE.SphereGeometry(1, 10, 7), B.head, { c: RIFT, glow: 1.2, layer: Skin.bone, fit: true, at: [-f.eye[0], f.eye[1], f.eye[2] + 0.0012], scale: f.eye[3] });
}
const horn1 = (r: RigBuilder, f: Figure, i: number, c: string, slot: number) => { const [, x, y, z] = f.bones[B.armL]; r.add(tube([[x + 0.02 + i * 0.03, y + 0.085 - i * 0.02, z + 0.04 - i * 0.05], [x + 0.07 + i * 0.045, y + 0.16 - i * 0.015, z + 0.02 - i * 0.055], [x + 0.08 + i * 0.07, y + 0.27 - i * 0.03, z - 0.03 - i * 0.07]], [0.028, 0.019, 0.001], { seg: 7, steps: 9 }), B.armL, { c, metal: 0.92, layer: Skin.plate, slot, fit: true }); };
