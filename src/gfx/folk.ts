import * as THREE from 'three';
import { armHarness, cuirass, fauld, gauntlets, gorget, greave, knee, legHarness, proud, sabaton, spaulders, tassets, type Hand } from './armoury';
import { Page, figure, type BodyId, type Figure } from './figures';
import { RAD, bump, lerp, over, sewn, sheet, through, type Metal, type Surf } from './forge';
import { B, type Dress, type Hide, type RigBuilder, type Weights } from './rig';
import { Skin } from './surfaces';
import { tint } from './tailor';

/** People who are not heroes: a quick way to dress a body, and what working folk wear over it. */

/** The colour of the rest of the skin that goes with each face. */
export const FLESHES: Record<number, string> = { [Page.weathered]: '#c39579', [Page.young]: '#daa07e', [Page.old]: '#cba286', [Page.maid]: '#d8ab8f', [Page.dark]: '#613c28', [Page.crone]: '#d3ae98', [Page.woman]: '#d6a88b', [Page.pale]: '#b3b1b2' };
export interface Wear extends Omit<Dress, 'trunk' | 'hands' | 'feet'> {
  chest: Hide; arm?: Hide; fore?: Hide; leg: Hide; shin?: Hide; hands?: Hide; feet?: Hide;
  /** How far above the hips the hose begin. */
  waist?: number;
}
export const cloth = (c: string, puff = 0.004): Hide => ({ c, layer: Skin.cloth, puff });
export const hide = (c: string, puff = 0.004): Hide => ({ c, layer: Skin.leather, puff });
export const mail = (c: string, puff = 0.004): Hide => ({ c, layer: Skin.mail, metal: 0.75, puff });
export const metal = (c: string | number, trim?: string, m = 0.9): Metal => ({ c, trim, metal: m, layer: Skin.plate });
export const fleshOf = (page: Page, tone?: string): Hide => ({ c: tone ? `#${new THREE.Color(FLESHES[page]).multiply(new THREE.Color(tone)).getHexString()}` : FLESHES[page], layer: Skin.flesh });

/** Puts a dressed person on the builder and hands back the body, so that the rest can be cut to it. */
export function person(r: RigBuilder, id: BodyId, o: Wear): Figure {
  const f = figure(id), skin = fleshOf(o.page, o.tone); r.on(f);
  r.body({ ...o, trunk: sewn({ chest: o.chest, arm: o.arm ?? o.chest, fore: o.fore, leg: o.leg, shin: o.shin, waist: f.bones[B.legL][2] + (o.waist ?? 0.08) }), hands: o.hands ?? skin, feet: o.feet ?? o.shin ?? o.leg });
  return f;
}

export const smith = (o: Partial<Hand> = {}): Hand => ({ band: 0.011, ridge: 0.007, flutes: 0, bulk: 1.04, lames: 3, guard: 0, plackart: true, ...o });
export type Pieces = 'chest' | 'neck' | 'shoulders' | 'arms' | 'hands' | 'hips' | 'thighs' | 'legs' | 'knees' | 'shins' | 'feet';
export const FULL: Pieces[] = ['chest', 'neck', 'shoulders', 'arms', 'hands', 'hips', 'thighs', 'legs', 'shins', 'feet'];
/** A harness, or as much of it as somebody can afford. */
export function harness(r: RigBuilder, f: Figure, m: Metal, h: Hand, on: Pieces[] = FULL) {
  const has = (p: Pieces) => on.includes(p);
  if (has('chest')) cuirass(r, f, m, h); if (has('neck')) gorget(r, f, m, h); if (has('shoulders')) spaulders(r, f, m, h); if (has('arms')) armHarness(r, f, m, h); if (has('hands')) gauntlets(r, f, m, h);
  if (has('hips')) fauld(r, f, m, h); if (has('thighs')) tassets(r, f, m, h); if (has('legs')) legHarness(r, f, m, h); if (has('knees')) knee(r, f, m, h); if (has('shins')) greave(r, f, m, h); if (has('feet')) sabaton(r, f, m, h);
}

/** A leather apron: a bib over the chest and a broad flap over the thighs, tied behind. */
export function apron(r: RigBuilder, f: Figure, c: string, trim: string | undefined, low: number) {
  const hip = f.bones[B.legL][2], sh = f.bones[B.armL][2], m = { c, trim, layer: Skin.leather }, w = f.t('torso', hip + 0.07); r.tuck(hip + 0.05, sh + 0.0, 0.15, 0.01);
  sheet(r, B.torso, over(f, 'torso', w, f.t('torso', sh - 0.045), through([0, -78 * RAD], [0.5, -58 * RAD], [1, -34 * RAD]), through([0, 78 * RAD], [0.5, 58 * RAD], [1, 34 * RAD]), 0.013, 1), m, { nu: 18, nv: 8, th: 0.005, band: trim ? 0.009 : 0, edges: [0, 1, 1], lip: 0.002 });
  const cz = f.seg.torso.a[2], z0 = f.radius('torso', f.t('torso', hip), 0, 1) + 0.03, x0 = f.radius('torso', 0.98, Math.PI / 2) + 0.03, skin: Weights = (x, y) => { const k = (1 - THREE.MathUtils.smoothstep(y, low, hip)) * 0.6, l = THREE.MathUtils.smoothstep(x, -0.14, 0.14); return [[B.skirt, 1 - k], [B.legL, k * l], [B.legR, k * (1 - l)]]; };
  const S: Surf = (u, v, o, p) => { const q = 1 - v, a = lerp(-68, 68, u) * RAD, e = 0.09 * q + 0.006 * q * Math.cos(a * 7); return p.set(Math.sin(a) * (x0 + e + o), hip + 0.075 - (hip + 0.075 - low) * q, cz + Math.cos(a) * (z0 + e + o)); };
  sheet(r, B.skirt, S, m, { nu: 20, nv: 8, th: 0.005, band: trim ? 0.011 : 0, edges: [1, 0, 1], lip: 0.002, lining: true, skin });
  for (const s of [-1, 1]) sheet(r, B.torso, (u, v, o, p) => f.at('torso', f.t('torso', lerp(sh - 0.05, sh + 0.075, Math.sin(v * Math.PI * 0.5))) + (u - 0.5) * 0.03, s * lerp(32, 160, v) * RAD, 0.013 + o, 0.8, p), { c: tint(c, 0.7), layer: Skin.leather }, { nu: 3, nv: 9, th: 0.003 });
}

/** A sleeveless coat, open in front. */
export function vest(r: RigBuilder, f: Figure, c: string, trim: string | undefined, o: { low?: number; gap?: number; off?: number; layer?: Skin } = {}) {
  const sh = f.bones[B.armL][2], y0 = o.low ?? f.bones[B.legL][2] + 0.02, g = o.gap ?? 16, side = through([0, 168], [0.5, 168], [0.66, 82], [1, 48]); r.tuck(y0, sh + 0.075, f.bones[B.armL][1] + 0.01, 0.014);
  for (const s of [-1, 1]) sheet(r, B.torso, over(f, 'torso', f.t('torso', y0), f.t('torso', sh + 0.045), s > 0 ? (v) => (g + 8 * v) * RAD : (v) => -side(v) * RAD, s > 0 ? (v) => side(v) * RAD : (v) => -(g + 8 * v) * RAD, o.off ?? 0.012, 0.9), { c, trim, layer: o.layer ?? Skin.leather }, { nu: 18, nv: 12, th: 0.006, band: trim ? 0.009 : 0, edges: [1, 1, 1], lip: 0.002 });
  sheet(r, B.torso, over(f, 'torso', f.t('torso', y0), f.t('torso', sh + 0.05), 96 * RAD, 264 * RAD, 0.0125, 0.8), { c, trim, layer: o.layer ?? Skin.leather }, { nu: 18, nv: 9, th: 0.006, band: trim ? 0.009 : 0, lip: 0.002 });
}

/** Sleeves or legs rolled up into a thick cuff. */
export function rolled(r: RigBuilder, f: Figure, id: 'arm' | 'fore' | 'shin' | 'thigh', t: number, c: string, o: { wide?: number; layer?: Skin; off?: number } = {}) {
  const bone = { arm: B.armL, fore: B.foreL, shin: B.shinL, thigh: B.legL }[id], w = o.wide ?? 0.14;
  sheet(r, bone, over(f, id, t + w, t, 0, Math.PI * 2, (v) => (o.off ?? 0.011) + 0.006 * Math.sin(v * Math.PI), 1), { c, layer: o.layer ?? Skin.cloth }, { wrap: true, nu: 18, nv: 4, th: 0.006, d: (u, v) => 0.0025 * bump(v - 0.5, 0.18) * Math.cos(u * 40) });
}
/** A broad cuff of leather round the forearm. */
export function bracer(r: RigBuilder, f: Figure, c: string, trim: string | undefined, o: { from?: number; to?: number; layer?: Skin; metal?: number } = {}) {
  sheet(r, B.foreL, over(f, 'fore', o.to ?? 0.92, o.from ?? 0.34, 0, Math.PI * 2, through([0, 0.011], [1, 0.013]), 1), { c, trim, layer: o.layer ?? Skin.leather, metal: o.metal }, { wrap: true, nu: 18, nv: 6, th: 0.005, band: trim ? 0.008 : 0, edges: [1, 1, 0], lip: 0.002 });
}
/** The turned-down top of a boot. */
export const bootTop = (r: RigBuilder, f: Figure, c: string, t = 0.16) => sheet(r, B.shinL, over(f, 'shin', t + 0.12, t, 0, Math.PI * 2, through([0, 0.016], [1, 0.027]), 1), { c, layer: Skin.leather }, { wrap: true, nu: 18, nv: 2, th: 0.006, lining: true });
/** Where the front of a breastplate lies, for badges and stones on it. */
export function frontOf(f: Figure, y: number, a = 0, h: Hand | null = null, off = 0.012): [number, number, number] { const t = f.t('torso', y), p = f.at('torso', t, a, h ? proud(f, h, t, a) + 0.004 : off, 1); return [p.x, p.y, p.z]; }
