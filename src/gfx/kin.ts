import { RAD, bump, lerp, over, sheet, through, type Metal } from './forge';
import * as THREE from 'three';
import { bracer, cloth, fleshOf, harness, hide, metal, person, smith } from './folk';
import { girdle, skirtOf, spaulders, tabard } from './armoury';
import { Page, figure, type Figure, type SegId } from './figures';
import { horn, slices } from './helms';
import { B, MIRROR, P, type Hide, type PartOpts, type RigBuilder, type V3, type Weights } from './rig';
import { PI, along } from './parts';
import { tube } from './sculpt';
import { Skin } from './surfaces';
import { baldric, crackOn, tint } from './tailor';

/** Creatures that go on two legs but were never people: goblins, the lords of the pit, the horned apes of the ice. */



/** Large ears, cupped, with ragged rims. */
export function ears(r: RigBuilder, f: Figure, c: Hide, inside: string, o: { len?: number; up?: number; back?: number; wide?: number; torn?: number } = {}) {
  const y = f.eye[1] - 0.012, z = f.seg.head.a[2] - 0.012, x0 = f.radius('head', f.t('head', y), PI / 2) - 0.008, L = o.len ?? 0.2, W = o.wide ?? 0.062, A = new THREE.Vector3(1, o.up ?? 0.45, -(o.back ?? 0.5)).normalize(), F = new THREE.Vector3(0.45, 0, 1).addScaledVector(A, -new THREE.Vector3(0.45, 0, 1).dot(A)).normalize(), C = new THREE.Vector3().crossVectors(F, A);
  const wide = through([0, 0.42], [0.14, 0.8], [0.34, 1], [0.62, 0.62], [0.85, 0.25], [1, 0.02]);
  for (const s of [1, -1]) sheet(r, B.head, (u, v, off, p) => {
    const q = (u - 0.5) * 2, e = 1 - (o.torn ?? 0) * bump(((v * 5.3 + (q > 0 ? 0.3 : 0)) % 1) - 0.5, 0.16) * Math.abs(q) ** 3, w = W * wide(v) * q * e, cup = W * 0.62 * wide(v) * (1 - q * q);
    p.set(x0, y, z).addScaledVector(A, L * v - 0.02 * q * q * v).addScaledVector(C, w - 0.03 * v * v).addScaledVector(F, off - cup + 0.012 * bump(q, 0.18) * (1 - v)); p.x *= s; return p;
  }, c as Metal, { nu: 9, nv: 9, th: 0.006, lining: inside });
}

/** Shaggy hair in rings, each hanging over the one below, on any length of the body. */
export function pelt(r: RigBuilder, f: Figure, id: SegId, bone: B, t0: number, t1: number, c: string, o: { dark?: string; rings?: number; len?: number; lift?: number; a0?: number; a1?: number; n?: number; taut?: number; off?: number; skin?: Weights; pull?: V3; single?: boolean } = {}) {
  const S = f.seg[id], rings = o.rings ?? 5, len = o.len ?? 0.16, a0 = o.a0 ?? 0, a1 = o.a1 ?? 360, n = o.n ?? 16, w = new THREE.Vector3(), q = new THREE.Vector3(), O = new THREE.Vector3(...S.o), D = new THREE.Vector3(...S.f), pull = o.pull ?? [0, 0, 0];
  for (let k = 0; k < rings; k++) {
    const t = lerp(t0, t1, rings > 1 ? k / (rings - 1) : 0), p: V3[] = [], m: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n) * RAD, j = a1 - a0 >= 360 && i === n ? 0 : i, r1 = Math.abs(Math.sin(j * 5.17 + k * 2.3)), l = len * (0.7 + 0.75 * r1), e = 0.22 + 0.62 * Math.abs(Math.sin(j * 2.71 + k * 1.1));
      f.at(id, t, a, (o.off ?? 0) - 0.004, o.taut ?? 0.5, w); f.at(id, t + (l / S.L) * 0.94, a, (o.off ?? 0) + (o.lift ?? 0.035) * e, o.taut ?? 0.5, q); p.push([w.x, w.y, w.z], [q.x + pull[0] * l, q.y + pull[1] * l, q.z + pull[2] * l]);
      const N = new THREE.Vector3().addScaledVector(D, Math.cos(a)).addScaledVector(O, Math.sin(a)); m.push([N.x, N.y + 0.25, N.z], [N.x, N.y + 0.05, N.z]);
    }
    const h = { c: o.dark ? `#${new THREE.Color(c).lerp(new THREE.Color(o.dark), [0.1, 0.42, 0.24, 0.6][k % 4]).getHexString()}` : c }; r.cards(p, m, bone, h, Math.max(2, Math.round((n * (a1 - a0)) / 360 / 3)), o.skin); if (id !== 'torso' && id !== 'head' && id !== 'neck' && !o.single) r.cards(p, m, MIRROR[bone] ?? bone, h, Math.max(2, Math.round(n / 3)), undefined, true);
  }
}

/** Teeth that do not fit the mouth. Each is how far to the side, how long, and how wide; below nought they point down. */
export function fangs(r: RigBuilder, f: Figure, list: [x: number, l: number, w: number][], c = '#e2d6b0') {
  const [, my, mz] = f.mouth; for (const [x, l, w] of list) r.pair(tube([[x, my - Math.sign(l) * 0.006, mz - 0.012 - x * x * 9], [x * 1.12, my + l * 0.45, mz + 0.006 - x * x * 9], [x * 1.04, my + l, mz - 0.002 - x * x * 9]], [w, w * 0.8, 0.0012], { seg: 7, steps: 7 }), B.head, { c, layer: Skin.bone, fit: true });
}
/** Nails on the toes. */
export function claws(r: RigBuilder, f: Figure, c = '#2e2418', l = 0.04, w = 0.011) {
  const a = f.seg.foot, z = a.a[2] + a.L; for (let i = 0; i < 5; i++) { const x = f.ankle[0] + 0.052 - i * 0.026, zz = z - 0.012 - 0.008 * Math.abs(i - 3.4) ** 1.5, k = i === 4 ? 1.35 : 1; r.pair(tube([[x, 0.02, zz - 0.012], [x + 0.002, 0.024, zz + l * 0.5 * k], [x + 0.003, 0.006, zz + l * k]], [w * k, w * 0.8 * k, 0.0012], { seg: 6, steps: 5 }), B.shinL, { c, layer: Skin.bone, fit: true }); }
}

/** Small, crooked and spiteful. Reavers wear what they have taken off better soldiers, and rimelings whatever is warm. */
export function goblin(r: RigBuilder, skin: number) {
  const tone = ['#a9ad72', '#c27a58', '#a6bccb'][skin], rag = ['#6a4526', '#3f2e40', '#7d7468'][skin], bone = { c: '#d8ccaa', layer: Skin.bone, fit: true } as PartOpts, flesh = fleshOf(Page.pale, tone);
  const f = person(r, 'goblin', { page: Page.pale, tone, eyes: { c: skin === 2 ? '#8fe4ff' : '#ffc63a', glow: skin === 2 ? 0.9 : 0.55 }, chest: flesh, leg: cloth(tint(rag, 0.75), 0.005), shin: flesh, hands: flesh, feet: flesh, waist: 0.05, bare: true });
  const hip = f.bones[B.legL][2], [ex, ey, ez, er] = f.eye;
  r.pair(P.ball, B.head, { c: '#0c0703', at: [ex, ey, ez + er * 0.86], scale: [0.007, 0.019, 0.007], fit: true });
  ears(r, f, flesh, tint(flesh.c as string, 0.62), { len: 0.27, up: 0.42, back: 0.42, wide: 0.075, torn: 0.5 });
  fangs(r, f, [[0.03, 0.036, 0.0085], [0.012, 0.016, 0.0055], [0.021, -0.018, 0.005]]); claws(r, f, '#33281a', 0.034);
  rolledRag(r, f, tint(rag, 0.75));
  skirtOf(r, f, { c: rag, layer: Skin.leather }, f.bones[B.shinL][2] + 0.12, { folds: 7, depth: 0.018, flare: 0.05, off: 0.01, tatter: 1.1, from: hip + 0.05 });
  girdle(r, f, { trim: ['#a8925c', '#8a8078', '#9ab4c0'][skin], off: 0.02, y: hip + 0.055, pouches: 2 });
  if (skin !== 2) {
    baldric(r, f, '#3a281b', { off: 0.012, wide: 0.036 });
    // Knuckle bones and a tooth or two, sewn along the strap.
    const sh = f.bones[B.armL][2], y1 = sh + 0.03, y0 = hip + 0.06; for (let i = 0; i < 4; i++) { const k = 0.4 - i * 0.24, p = f.at('torso', f.t('torso', lerp((y1 + y0) / 2, y1, k)), -0.72 * k, 0.026, 1); r.add(P.ball, B.torso, { ...bone, at: [p.x, p.y, p.z], scale: i % 2 ? [0.03, 0.036, 0.024] : [0.022, 0.05, 0.02], rot: [0, 0, 0.5] }); }
  }
  if (skin === 2) {
    // A stolen pelt, tied on against the cold, and more of the same round the shins.
    pelt(r, f, 'arm', B.armL, -0.1, 0.24, '#dfe3e2', { dark: '#aeb8bc', rings: 3, len: 0.12, lift: 0.03, off: 0.012 });
    pelt(r, f, 'torso', B.torso, f.t('torso', f.bones[B.armL][2] + 0.045), f.t('torso', f.bones[B.armL][2] - 0.05), '#dfe3e2', { dark: '#aeb8bc', rings: 4, len: 0.15, lift: 0.04, off: 0.015, taut: 0.9, n: 20 });
    pelt(r, f, 'shin', B.shinL, 0.16, 0.55, '#c9d0d2', { dark: '#98a4aa', rings: 4, len: 0.1, lift: 0.03, off: 0.01, n: 12 });
    r.pair(tube([[0.12, hip + 0.44, 0.13], [0.04, hip + 0.41, 0.165], [-0.02, hip + 0.42, 0.165]], [0.008], { seg: 5, steps: 8 }), B.torso, { c: '#4a3a2c', layer: Skin.leather, fit: true });
  }
  if (skin === 1) {
    const m = metal('#5a5060', '#a89a88', 0.86), h = smith({ bulk: 1.02, lames: 2, guard: 0.03 });
    harness(r, f, m, h, ['shoulders', 'shins']); bracer(r, f, '#5a5060', '#a89a88', { from: 0.36, layer: Skin.plate, metal: 0.86 });
    sheet(r, B.head, slices(f, [[0.036, 0.104, 0.115, 0.125], [0.07, 0.1, 0.105, 0.118], [0.1, 0.075, 0.075, 0.085], [0.118, 0.002, 0.002, 0.002]], 0, 360), m, { wrap: true, nu: 26, nv: 7, th: 0.006, band: 0.009, edges: [1, 0, 0] });
    horn(r, f, [[0.075, 0.075, 0.05], [0.15, 0.12, 0.05], [0.18, 0.2, 0.06], [0.155, 0.28, 0.075]], 0.026, '#d6c8a0', m.trim!);
    for (const [x, y, z] of [[0.02, 0.09, 0.03], [0.07, 0.06, -0.03], [0.0, 0.08, -0.05]]) r.pair(tube([[f.bones[B.armL][1] + x, f.bones[B.armL][2] + y - 0.03, z], [f.bones[B.armL][1] + x + 0.035, f.bones[B.armL][2] + y + 0.055, z], [f.bones[B.armL][1] + x + 0.03, f.bones[B.armL][2] + y + 0.15, z - 0.03]], [0.024, 0.017, 0.002], { seg: 7 }), B.armL, { ...bone, c: '#d6c8a0' });
    // Double-bitted axe.
    r.add(tube([along(-0.28), along(0.72)], [0.019, 0.021], { seg: 9, steps: 3 }), B.main, { c: '#4a3222', layer: Skin.leather }); for (let i = 0; i < 4; i++) r.add(new THREE.TorusGeometry(0.0205, 0.0055, 5, 14), B.main, { c: '#2a1c14', layer: Skin.leather, at: along(-0.16 + i * 0.045) });
    for (const s of [-1, 1]) r.add(bit(0.17, 0.27), B.main, { c: '#b4b6c0', metal: 0.92, layer: Skin.plate, at: along(0.6), rot: [s > 0 ? 0 : PI, PI / 2, 0] });
    r.add(P.ball, B.main, { c: '#8a8078', metal: 0.9, layer: Skin.plate, at: along(0.6), scale: [0.075, 0.075, 0.16] }).add(P.spike, B.main, { c: '#b4b6c0', metal: 0.9, layer: Skin.plate, at: along(0.78), rot: [PI / 2, 0, 0], scale: [0.04, 0.16, 0.04] });
  } else {
    // A root with nails in it.
    r.add(tube([along(-0.2), along(0.02, 0.006), along(0.22, -0.004), along(0.42, 0.012), along(0.62, 0.004), along(0.77, 0.018)], [0.022, 0.026, 0.036, 0.062, 0.078, 0.046], { seg: 11, steps: 22 }), B.main, { c: skin ? '#5a5650' : '#6d4a2a', layer: Skin.leather });
    r.add(P.ball, B.main, { c: skin ? '#5a5650' : '#6d4a2a', layer: Skin.leather, at: along(0.765, 0.017), scale: [0.09, 0.09, 0.05] });
    for (const [q, a, w] of [[0.36, 0.6, 0.05], [0.5, 2.8, 0.06], [0.64, 4.7, 0.066]]) r.add(P.ball, B.main, { c: skin ? '#4c4844' : '#5c3e22', layer: Skin.leather, at: along(q, Math.cos(a) * w * 0.8, Math.sin(a) * w * 0.8), scale: [0.06, 0.06, 0.075] });
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.38 + (i % 4) * 0.095, w = 0.05 + (i % 4) * 0.01; r.add(P.spike, B.main, { c: '#b8b0a4', metal: 0.85, layer: Skin.plate, at: along(q, Math.cos(a) * (w + 0.022), Math.sin(a) * (w + 0.022)), rot: [0, 0, a - PI / 2], scale: [0.013, 0.07, 0.013] }); }
    for (const q of [0.3, 0.7]) r.add(new THREE.TorusGeometry(q > 0.5 ? 0.074 : 0.05, 0.009, 6, 20), B.main, { c: '#7d746a', metal: 0.85, layer: Skin.plate, at: along(q), scale: [1, 1, 2.2] });
  }
}
/** Hose that end in tatters under the knee. */
const rolledRag = (r: RigBuilder, f: Figure, c: string) => sheet(r, B.shinL, over(f, 'shin', (u) => 0.14 + 0.07 * Math.abs(Math.sin(u * 19)) + 0.04 * Math.sin(u * 31), -0.06, 0, PI * 2, through([0, 0.017], [1, 0.006]), 0.7), { c, layer: Skin.cloth }, { wrap: true, nu: 26, nv: 3, th: 0.004, lining: true });
/** One bit of an axe: a flat cheek, a hollow back and a long curved edge. */
export function bit(half: number, reach: number, thick = 0.012) {
  const e = new THREE.Shape(); e.moveTo(-0.055, 0); e.quadraticCurveTo(-0.07, reach * 0.4, -half, reach * 0.66); e.quadraticCurveTo(-half * 0.4, reach * 1.02, half, reach * 0.66); e.quadraticCurveTo(0.07, reach * 0.4, 0.055, 0);
  return new THREE.ExtrudeGeometry(e, { depth: thick, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.013, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -thick / 2);
}

/** A lord of the pit: a slab of muscle whose skin has split over the furnace inside. */
export function pitLord(r: RigBuilder, skin: number) {
  const tone = skin ? '#c02c34' : '#8c7c72', dark = skin ? '#5c141c' : '#453c36', fire = skin ? '#ff2a3a' : '#ff7a1e', ivory = skin ? '#c8a07a' : '#cbb98e', body: Hide = { c: dark, layer: Skin.scale, puff: 0.002 }, face = tint(tone, 0.62);
  const m = metal(skin ? '#8a2430' : '#5f564e', skin ? '#e0a050' : '#a8906a', 0.9), h = smith({ bulk: 1.12, lames: 5, ridge: 0.012, guard: 0.05, band: 0.014 }), thorn: PartOpts = { c: ivory, layer: Skin.bone, fit: true };
  const f = person(r, 'brute', { page: Page.pale, tone: face, eyes: { c: fire, glow: 2.4 }, chest: body, leg: hide('#2a1c18', 0.005), shin: body, hands: body, feet: body, waist: 0.05, bare: true });
  const hip = f.bones[B.legL][2], sh = f.bones[B.armL][2], ax = f.bones[B.armL][1];
  // Where the heat comes through.
  const T = (y: number) => f.t('torso', y), c = (pts: [number, number][], w: number) => crackOn(r, f, 'torso', B.torso, pts, w, fire, { glow: 1.3 });
  c([[T(sh + 0.0), 0], [T(sh - 0.08), 5], [T(sh - 0.16), -4], [T(sh - 0.25), 5], [T(sh - 0.33), -3], [T(sh - 0.42), 2]], 0.012); c([[T(sh - 0.1), 3], [T(sh - 0.13), 18], [T(sh - 0.09), 34], [T(sh - 0.12), 52]], 0.009); c([[T(sh - 0.15), -3], [T(sh - 0.17), -20], [T(sh - 0.12), -36], [T(sh - 0.14), -54]], 0.009);
  c([[T(sh - 0.25), 4], [T(sh - 0.28), 18], [T(sh - 0.35), 30]], 0.007); c([[T(sh - 0.32), -3], [T(sh - 0.35), -20], [T(sh - 0.42), -30]], 0.007); c([[T(sh - 0.06), 170], [T(sh - 0.2), 188], [T(sh - 0.34), 176]], 0.01);
  for (const right of [false, true]) { crackOn(r, f, 'arm', right ? B.armR : B.armL, [[0.28, 60], [0.46, 40], [0.6, 66], [0.8, 44]], 0.009, fire, { right, glow: 1.3 }); crackOn(r, f, 'thigh', right ? B.legR : B.legL, [[0.3, 12], [0.46, -10], [0.62, 14], [0.8, -4]], 0.009, fire, { right, glow: 1.1 }); }
  // Tusks, a crown of thorns and great swept horns.
  fangs(r, f, [[0.036, 0.058, 0.012], [0.016, 0.026, 0.008], [0.027, -0.034, 0.008], [0.009, -0.02, 0.006]], ivory); claws(r, f, '#1c1412', 0.06, 0.017); ears(r, f, { c: fleshOf(Page.pale, face).c, layer: Skin.flesh }, tint(face, 0.4), { len: 0.13, up: 0.5, back: 0.7, wide: 0.036, torn: 0.8 });
  horn(r, f, [[0.07, 0.075, 0.075], [0.19, 0.125, 0.04], [0.31, 0.15, 0.06], [0.385, 0.27, 0.12], [0.36, 0.43, 0.16], [0.27, 0.54, 0.15]], 0.056, ivory, m.trim!); horn(r, f, [[0.045, 0.085, 0.13], [0.065, 0.16, 0.14], [0.055, 0.25, 0.1]], 0.02, ivory, m.trim!);
  for (let i = 0; i < 5; i++) r.add(tube([[0, f.eye[1] + 0.105 - i * i * 0.006, f.seg.head.a[2] + 0.075 - i * 0.05], [0, f.eye[1] + 0.165 - i * i * 0.006, f.seg.head.a[2] + 0.055 - i * 0.056], [0, f.eye[1] + 0.2 - i * i * 0.006, f.seg.head.a[2] + 0.01 - i * 0.06]], [0.014, 0.01, 0.001], { seg: 6, steps: 5 }), B.head, thorn);
  for (let i = 0; i < 5; i++) { const p = f.at('torso', T(sh + 0.03 - i * 0.085), PI, 0.0, 0.6); r.add(tube([[p.x, p.y, p.z + 0.02], [p.x, p.y + 0.05, p.z - 0.07], [p.x, p.y + 0.12, p.z - 0.12]], [0.032, 0.022, 0.0015], { seg: 7, steps: 6 }), B.torso, thorn); }
  // Scorched plate bolted over the shoulders, forearms and shins.
  harness(r, f, m, h, ['shoulders', 'hips', 'shins', 'knees']); bracer(r, f, m.c as string, m.trim, { from: 0.16, to: 0.95, layer: Skin.plate, metal: 0.9 });
  for (const [x, y, z, l] of [[0.02, 0.1, 0.07, 0.24], [0.08, 0.085, 0.0, 0.3], [0.03, 0.09, -0.08, 0.24], [0.13, 0.02, 0.02, 0.2]]) r.pair(tube([[ax + x, sh + y - 0.03, z], [ax + x + l * 0.32, sh + y + l * 0.45, z], [ax + x + l * 0.26, sh + y + l, z - 0.04]], [0.04, 0.028, 0.002], { seg: 8, steps: 9 }), B.armL, thorn);
  for (let i = 0; i < 3; i++) { const p = f.at('fore', 0.32 + i * 0.2, 70 * RAD, 0.012, 1); r.pair(tube([[p.x, p.y, p.z], [p.x + 0.06, p.y + 0.02, p.z - 0.02], [p.x + 0.085, p.y + 0.085, p.z - 0.045]], [0.02, 0.014, 0.0015], { seg: 7, steps: 6 }), B.foreL, { ...m, c: m.trim!, trim: undefined, fit: true } as PartOpts); }
  skirtOf(r, f, { c: skin ? '#2a0508' : '#2c1c16', layer: Skin.leather }, 0.62, { folds: 7, depth: 0.03, flare: 0.1, tatter: 1, off: 0.016, from: hip + 0.06 });
  girdle(r, f, { trim: m.trim as string, off: 0.05, y: hip + 0.1, pouches: 0, wide: 0.08, plain: true });
  const g = f.at('torso', T(hip + 0.1), 0, 0.064, 1); r.add(P.gem, B.hips, { c: fire, glow: 1.6, at: [g.x, g.y, g.z], scale: [0.09, 0.12, 0.045], fit: true }).add(new THREE.TorusGeometry(0.062, 0.015, 8, 24), B.hips, { c: m.trim!, metal: 0.92, layer: Skin.plate, at: [g.x, g.y, g.z - 0.004], scale: [1, 1.25, 1], fit: true });
  // A cleaver as long as a man, with fire in its core.
  r.add(tube([along(-0.48), along(1.0)], [0.028, 0.032, 0.03], { seg: 10, steps: 4 }), B.main, { c: '#33241a', layer: Skin.leather }).add(P.ball, B.main, { c: m.trim!, metal: 0.92, layer: Skin.plate, at: along(-0.5), scale: 0.1 }); for (let i = 0; i < 9; i++) r.add(new THREE.TorusGeometry(0.031, 0.007, 5, 16), B.main, { c: '#1c1410', layer: Skin.leather, at: along(-0.4 + i * 0.075) });
  const e = new THREE.Shape(); e.moveTo(-0.26, 0.02); e.quadraticCurveTo(-0.3, 0.22, -0.42, 0.42); e.quadraticCurveTo(-0.02, 0.62, 0.46, 0.4); e.quadraticCurveTo(0.24, 0.26, 0.2, 0.02);
  const hole = new THREE.Path(); hole.moveTo(-0.17, 0.12); hole.lineTo(0.12, 0.12); hole.lineTo(0.14, 0.2); hole.lineTo(-0.2, 0.22); e.holes.push(hole);
  const axe = new THREE.ExtrudeGeometry(e, { depth: 0.02, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.01);
  r.add(axe, B.main, { metal: 0.92, layer: Skin.plate, c: skin ? '#a0525a' : '#8c857e', at: along(0.76), rot: [0, PI / 2, 0] }).add(axe, B.main, { c: m.trim!, metal: 0.92, layer: Skin.plate, at: along(0.76), rot: [PI, PI / 2, 0], scale: [0.55, 0.55, 0.9] });
  r.add(P.box, B.main, { c: fire, glow: 1.7, at: along(0.785, 0, 0.165), scale: [0.03, 0.09, 0.31] });
  return f;
}

/** A horned ape in a coat of ice-clotted fur. */
export function mane(r: RigBuilder, skin: number) {
  const fur = skin ? '#8296a8' : '#e2e8ea', deep = skin ? '#56687a' : '#a9b6c0', tone = skin ? '#5a6470' : '#8a9aa6', face: Hide = fleshOf(Page.pale, tone), coat: Hide = { c: deep, layer: Skin.hair, puff: 0.012 }, ivory = skin ? '#5a5862' : '#b8ab90';
  const f = person(r, 'brute', { page: Page.pale, tone, eyes: { c: skin ? '#ffcf5a' : '#8fe9ff', glow: 1.7 }, chest: coat, leg: coat, shin: coat, hands: face, feet: face, bare: true }), T = (y: number) => f.t('torso', y), sh = f.bones[B.armL][2], hip = f.bones[B.legL][2], c = { dark: deep };
  pelt(r, f, 'thigh', B.legL, 0.1, 0.92, fur, { ...c, rings: 8, len: 0.2, lift: 0.045, n: 15, off: 0.01 }); pelt(r, f, 'shin', B.shinL, 0.02, 0.86, fur, { ...c, rings: 8, len: 0.17, lift: 0.055, n: 14, off: 0.01 });
  pelt(r, f, 'arm', B.armL, -0.34, 0.86, fur, { ...c, rings: 9, len: 0.22, lift: 0.055, n: 15, off: 0.01 }); pelt(r, f, 'fore', B.foreL, 0.02, 0.8, fur, { ...c, rings: 8, len: 0.24, lift: 0.07, n: 14, off: 0.012 });
  pelt(r, f, 'torso', B.torso, T(sh + 0.07), T(hip + 0.02), fur, { ...c, rings: 11, len: 0.27, lift: 0.055, a0: 62, a1: 298, n: 20, taut: 0.5, off: 0.012 }); pelt(r, f, 'torso', B.torso, T(sh + 0.02), T(hip + 0.0), fur, { ...c, rings: 11, len: 0.2, lift: 0.04, a0: -66, a1: 66, n: 12, taut: 0.5, off: 0.01 });
  // The mane itself: a ruff round the face, down over the chest and back.
  pelt(r, f, 'head', B.head, 0.02, 0.62, fur, { ...c, rings: 6, len: 0.16, lift: 0.055, a0: 52, a1: 308, n: 20 }); pelt(r, f, 'head', B.head, 0.86, 1.0, fur, { ...c, rings: 3, len: 0.17, lift: 0.045, a0: -60, a1: 60, n: 12, off: -0.012 }); pelt(r, f, 'neck', B.head, 0.1, 0.9, fur, { ...c, rings: 3, len: 0.24, lift: 0.13, n: 20 });
  fangs(r, f, [[0.034, 0.046, 0.011], [0.024, -0.034, 0.0085]]); claws(r, f, '#241f1c', 0.055, 0.016);
  // Ram's horns, ringed, curling back and round.
  const curl = Array.from({ length: 11 }, (_, i): V3 => { const a = i * (skin ? 0.4 : 0.36) - 0.5, R = 0.15 - i * 0.005; return [0.052 + i * 0.024, Math.cos(a) * R, -Math.sin(a) * R]; }), c0 = curl[0], at = (q: V3): V3 => [q[0], f.eye[1] + 0.082 + q[1] - c0[1], f.seg.head.a[2] + 0.035 + q[2] - c0[2]];
  const line = new THREE.CatmullRomCurve3(curl.map((q) => new THREE.Vector3(...at(q)))), pts: V3[] = [], rad: number[] = []; for (let i = 0; i <= 44; i++) { const t = i / 44, p = line.getPoint(t); pts.push([p.x, p.y, p.z]); rad.push(0.045 * (1 - t) ** 0.62 * (1 + (i % 2 && t < 0.85 ? 0.14 : 0)) + 0.0015); }
  r.pair(tube(pts, rad, { seg: 11, steps: 44 }), B.head, { c: ivory, layer: Skin.bone, fit: true });
  // Icicles have grown along the spine.
  for (let i = 0; i < 6; i++) { const p = f.at('torso', T(sh + 0.06 - i * 0.075), PI + (i % 2 ? 0.14 : -0.14), 0.03, 0.6), l = (skin ? 0.3 : 0.22) - i * 0.02; r.add(tube([[p.x, p.y, p.z + 0.03], [p.x * 1.1, p.y + l * 0.35, p.z - l * 0.6], [p.x * 1.2, p.y + l * 0.45, p.z - l]], [0.024, 0.015, 0.001], { seg: 6, steps: 5 }), B.torso, { c: '#bfeaff', glow: 0.22, layer: Skin.bone, fit: true }); }
}

/** A band with points, laid round whatever head is under it. */
export function crown(r: RigBuilder, f: Figure, c: PartOpts, o: { n?: number; low?: number; tall?: (front: number, i: number) => number; lean?: number; gem?: string; wide?: number } = {}) {
  const y = o.low ?? 0.07, k = o.wide ?? 0, n = o.n ?? 9, S = slices(f, [[y, 0.094 + k, 0.112 + k, 0.112 + k], [y + 0.034, 0.093 + k, 0.107 + k, 0.115 + k]], 0, 360), p = new THREE.Vector3(), q = new THREE.Vector3(), z0 = f.seg.head.a[2];
  sheet(r, B.head, S, { ...(c as Metal), trim: undefined }, { wrap: true, nu: 34, nv: 3, th: 0.007 });
  for (let i = 0; i < n; i++) { const a = i / n, front = 0.5 + 0.5 * Math.cos(a * PI * 2), l = (o.tall ?? ((e: number) => 0.05 + 0.06 * e * e))(front, i); S(a, 0.8, 0.003, p); q.set(p.x, 0, p.z - z0).normalize().multiplyScalar(o.lean ?? 0.2); r.add(tube([[p.x, p.y, p.z], [p.x + q.x * l * 0.6, p.y + l * 0.55, p.z + q.z * l * 0.6], [p.x + q.x * l * 0.7, p.y + l, p.z + q.z * l * 0.7]], [0.014, 0.0095, 0.0012], { seg: 5, steps: 5 }), B.head, { ...c, fit: true }); }
  if (o.gem) { S(0, 0.5, 0.008, p); r.add(P.gem, B.head, { c: o.gem, glow: 1.4, at: [p.x, p.y, p.z], scale: [0.026, 0.042, 0.018], fit: true }); }
}

/** Hornbrute Gaoler, and the Pit Flayer whom even the gaolers avoid: a man to the knee, a bull above and below. */
export function hornbrute(r: RigBuilder, skin: number) {
  const pit = skin === 1, tone = pit ? '#a8422e' : '#96684a', hair = pit ? '#2a1310' : '#3a271c', flesh: Hide = { c: fleshOf(Page.pale, tone).c, layer: Skin.flesh }, furred: Hide = { c: hair, layer: Skin.hair, puff: 0.006 };
  const f = figure('brute'); r.on(f); const hip = f.bones[B.legL][2], sh = f.bones[B.armL][2], T = (y: number) => f.t('torso', y), ax = f.bones[B.armL][1];
  r.body({ page: Page.pale, headless: true, bare: true, trunk: (_x, y, _z, b) => (b === B.shinL || b === B.shinR ? null : b === B.legL || b === B.legR || (b === B.hips && y < hip + 0.02) ? furred : flesh), hands: flesh, feet: null });
  // Below the knee the leg goes back to a hock and down to a cloven hoof.
  const K = f.bones[B.shinL], kx = K[1], ky = K[2], kz = K[3];
  r.pair(tube([[kx, ky + 0.06, kz + 0.02], [kx, ky - 0.03, kz + 0.02], [kx + 0.004, ky - 0.17, kz - 0.06], [kx + 0.006, 0.27, kz - 0.13], [kx + 0.008, 0.17, kz - 0.075], [kx + 0.01, 0.075, kz + 0.0]], [0.085, 0.09, 0.068, 0.046, 0.04, 0.055], { seg: 14, steps: 22 }), B.shinL, { ...furred, fit: true } as PartOpts);
  for (const s of [-1, 1]) r.pair(tube([[kx + 0.01 + s * 0.028, 0.1, kz + 0.005], [kx + 0.01 + s * 0.033, 0.05, kz + 0.045], [kx + 0.01 + s * 0.03, 0.012, kz + 0.1]], [0.046, 0.045, 0.026], { seg: 11, steps: 7 }), B.shinL, { c: '#1f1713', layer: Skin.bone, fit: true });
  const fur = { dark: tint(hair, 0.6) };
  pelt(r, f, 'thigh', B.legL, 0.18, 1.0, tint(hair, 1.25), { ...fur, rings: 7, len: 0.16, lift: 0.035, n: 14, off: 0.008 });
  for (let i = 0; i < 3; i++) { const y = 0.36 - i * 0.07; r.pair(tube([[kx, y, kz - 0.14 + i * 0.035], [kx + 0.005, y - 0.07, kz - 0.2 + i * 0.03], [kx + 0.005, y - 0.2, kz - 0.15 + i * 0.04]], [0.04, 0.035, 0.003], { seg: 7, steps: 6 }), B.shinL, { ...furred, fit: true } as PartOpts); }
  pelt(r, f, 'torso', B.torso, T(sh + 0.1), T(sh - 0.12), tint(hair, 1.25), { ...fur, rings: 6, len: 0.2, lift: 0.05, a0: 70, a1: 290, n: 20, taut: 0.7, off: 0.012 }); pelt(r, f, 'arm', B.armL, -0.2, 0.2, tint(hair, 1.25), { ...fur, rings: 3, len: 0.14, lift: 0.04, n: 14, off: 0.008 });
  // The head of a bull, low between the shoulders. The flayer has opened the hide of his own.
  const [, ey, ez] = f.eye, at: V3 = [0, ey - 0.055, ez + 0.0]; r.thing('bull_head', B.head, { c: pit ? '#ff9a80' : '#ffdcc0', layer: Skin.hair, at, scale: 1.62, rot: [0.18, 0, 0], fit: true }, false, pit ? 2.0 : 2.4);
  r.add(tube([[0, sh + 0.02, -0.02], [0, ey - 0.12, 0.035], [0, ey - 0.03, ez - 0.05]], [0.17, 0.15, 0.11], { seg: 14, steps: 8 }), B.head, { ...furred, fit: true } as PartOpts); pelt(r, f, 'neck', B.head, 0.0, 0.8, tint(hair, 1.25), { ...fur, rings: 3, len: 0.24, lift: 0.07, n: 18, off: 0.055 });
  r.pair(P.ball, B.head, { c: pit ? '#ffb02a' : '#ff3a22', glow: 1.8, at: [0.083, ey + 0.004, ez + 0.062], scale: [0.022, 0.018, 0.024], fit: true }); r.add(new THREE.TorusGeometry(0.03, 0.006, 6, 18), B.head, { c: '#c89a48', metal: 0.92, layer: Skin.plate, at: [0, ey - 0.225, ez + 0.185], rot: [0.5, 0, 0], fit: true });
  if (pit) r.pair(tube([[0.1, ey + 0.09, ez - 0.03], [0.24, ey + 0.13, ez - 0.05], [0.36, ey + 0.26, ez - 0.01], [0.34, ey + 0.43, ez + 0.07], [0.24, ey + 0.52, ez + 0.13]], [0.055, 0.05, 0.038, 0.022, 0.002], { seg: 10, steps: 20 }), B.head, { c: '#3a302a', layer: Skin.bone, fit: true });
  const m = metal(pit ? '#4a403c' : '#6a6660', pit ? '#b0803a' : '#9a8f80', 0.88), h = smith({ bulk: 1.12, lames: 4, guard: pit ? 0.05 : 0, band: 0.013 }), rag = pit ? '#4a2018' : '#5a4632';
  spaulders(r, f, m, h, { one: !pit }); bracer(r, f, m.c as string, m.trim, { from: 0.2, to: 0.95, layer: Skin.plate, metal: 0.88 });
  if (pit) { tabard(r, f, { c: rag }, 0.26, 0.24, 0.5, false, 0.9); tabard(r, f, { c: rag }, 0.3, 0.26, 0.5, true, 0.9); } else skirtOf(r, f, { c: rag, layer: Skin.leather }, 0.66, { folds: 7, depth: 0.03, flare: 0.09, tatter: 1, off: 0.012, from: hip + 0.05 });
  girdle(r, f, { trim: m.trim as string, y: hip + 0.075, off: 0.024, wide: 0.066, pouches: pit ? 0 : 1 }); baldric(r, f, '#33231a', { off: 0.012, wide: 0.05, trim: m.trim as string });
  if (pit) for (let i = 0; i < 4; i++) r.pair(tube([[ax - 0.01 + i * 0.045, sh + 0.11 - i * 0.022, 0.03 - i * 0.03], [ax + 0.05 + i * 0.07, sh + 0.26 - i * 0.04, -0.01 - i * 0.035], [ax + 0.0 + i * 0.09, sh + 0.4 - i * 0.07, 0.02 - i * 0.045]], [0.032, 0.022, 0.002], { seg: 7, steps: 8 }), B.armL, { c: '#9a8f86', metal: 0.88, layer: Skin.plate, fit: true });
}
/** The figure of the fiend, for whatever else is lean and strong and has a beast's head: gargoyles, and the people of the drowned city. */
export function beastly(r: RigBuilder, id: 'fiend' | 'brute', back: Hide, belly: Hide, o: { feet?: boolean; claws?: string } = {}) {
  const f = figure(id); r.on(f); const T = (z: number, y: number, b: B) => (b === B.torso || b === B.hips) && y < f.bones[B.armL][2] + 0.02 && z > 0.075;
  r.body({ page: Page.pale, headless: true, bare: true, trunk: (x, y, z, b) => (T(z, y, b) && Math.abs(x) < 0.13 ? belly : back), hands: back, feet: o.feet === false ? null : back }); if (o.claws) claws(r, f, o.claws, 0.05, 0.014); return f;
}
