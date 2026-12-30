import * as THREE from 'three';
import { dye, thing, type ThingId } from './things';
import { Page, facePage, type Figure, type HairId } from './figures';
import type { Clay } from './sculpt';
import { lit } from './shading';
import { Skin, skinLayers } from './surfaces';
import { detail } from './sculpt';

/**
 * A character is one geometry skinned to a small skeleton, so each costs one draw call (plus one
 * for its shadow) however much armour it wears.
 */

export const enum B { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, main, off, cape, skirt, cape2, cape3, /** Only what has wings besides four legs goes past here. */ wingL, tipL, wingR, tipR }

/** Models are drawn with their arms held a little away from the body. This brings them in to a natural width. */
const TUCK = 0.045;
const ARM = new Set<number>([B.armL, B.foreL, B.off, B.armR, B.foreR, B.main]);

export type Bones = [parent: number, x: number, y: number, z: number][];
export const HUMAN: Bones = [
  [-1, 0, 1, 0], [B.hips, 0, 1.05, 0], [B.torso, 0, 1.62, 0],
  [B.torso, 0.31 - TUCK, 1.47, 0], [B.armL, 0.37 - TUCK, 1.17, 0], [B.torso, TUCK - 0.31, 1.47, 0], [B.armR, TUCK - 0.37, 1.17, 0],
  [B.hips, 0.12, 0.98, 0], [B.legL, 0.145, 0.53, 0], [B.hips, -0.12, 0.98, 0], [B.legR, -0.145, 0.53, 0],
  [B.foreR, TUCK - 0.39, 0.86, 0.04], [B.foreL, 0.39 - TUCK, 0.86, 0.04], [B.torso, 0, 1.5, -0.17], [B.hips, 0, 1.0, 0],
  [B.cape, 0, 1.06, -0.24], [B.cape2, 0, 0.66, -0.28],
];
export const MIRROR: Partial<Record<number, number>> = { [B.armL]: B.armR, [B.foreL]: B.foreR, [B.legL]: B.legR, [B.shinL]: B.shinR, [B.off]: B.main, [B.wingL]: B.wingR, [B.tipL]: B.tipR };

/** The pieces a hero wears, as the shader numbers them. */
export const enum Part { none, weapon, helmet, armor, gloves, pants, boots, offhand }
export const PARTS = 8;

export type Weights = (x: number, y: number, z: number) => [bone: number, weight: number][];
export interface PartOpts {
  c: string | number;
  /** 0 cloth, 1 polished metal. */
  metal?: number;
  /** Constant self-illumination, for eyes and gems. */
  glow?: number;
  /** Which worn piece this part belongs to, and so whose upgrade level lights it. See `Part`. */
  slot?: number;
  /** Surface detail. Defaults to plate for metal and cloth for the rest. */
  layer?: Skin;
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
  /** Spreads the part over several bones. */
  skin?: Weights;
  /** The part is already where it belongs on this very body. Everything else is drawn on the common figure and carried over. */
  fit?: boolean;
}
export type V3 = [number, number, number];
/** What a stretch of the body itself looks like. */
export interface Hide { c: string | number; metal?: number; layer?: Skin; slot?: number; glow?: number; /** Pushes the surface out, for gloves and thick cloth. */ puff?: number }
export interface Dress {
  /** Which face, and what its colours are multiplied by. */
  page: Page; tone?: string;
  hair?: HairId | null; dye?: string;
  eyes?: { c: string; glow?: number };
  /** What covers each spot of the body from the neck down, or null where nothing would ever be seen. */
  trunk: (x: number, y: number, z: number, bone: B) => Hide | null;
  hands: Hide | null; feet: Hide | null;
  /** The left hand hangs open. */
  open?: boolean;
  /** Leaves out the head, under a closed helm. */
  headless?: boolean;
  /** A mask beaten to the wearer's own face. */
  mask?: Hide;
  /** Follows the muscles instead of the cloth over them. */
  bare?: boolean;
  /** The skeleton instead of the trunk. */
  bones?: boolean;
}

/** Carries what was drawn on the common figure over to another body: one placement for every bone. */
function carry(f: Figure): THREE.Matrix4[] {
  const J = (b: Bones, i: number) => new THREE.Vector3(b[i][1], b[i][2], b[i][3]), out: THREE.Matrix4[] = [];
  // The arms of the common figure are drawn wide and tucked in later.
  const old = (i: number) => { const p = J(HUMAN, i); if (ARM.has(i)) p.x += (i === B.armL || i === B.foreL || i === B.off ? 1 : -1) * TUCK; return p; };
  const basis = (a: THREE.Vector3, b: THREE.Vector3, w: number) => { const y = new THREE.Vector3().subVectors(b, a), l = y.length(); y.divideScalar(l); const z = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = new THREE.Vector3().crossVectors(y, z); return new THREE.Matrix4().makeBasis(x.multiplyScalar(w), y.multiplyScalar(l), z.multiplyScalar(w)).setPosition(a); };
  const limb = (i: B, a0: THREE.Vector3, a1: THREE.Vector3, b0: THREE.Vector3, b1: THREE.Vector3, w = 1) => { out[i] = basis(b0, b1, w).multiply(basis(a0, a1, 1).invert()); };
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), sh = J(f.bones, B.armL), k = sh.x / 0.265;
  const move = (i: B, w: number, y0: number, y1: number, n0: number, n1: number, z = 0) => { const s = (n1 - n0) / (y1 - y0); out[i] = new THREE.Matrix4().makeScale(w, s, w).setPosition(0, n0 - y0 * s, z); };
  move(B.hips, 0.96, 0, 0.98, 0, f.bones[B.legL][2]); move(B.torso, (k + 1) / 2, 1.05, 1.47, f.bones[B.torso][2], sh.y, 0.006);
  const e = f.eye[1], hs = 0.9; out[B.head] = new THREE.Matrix4().makeScale(hs, hs, hs).setPosition(0, e - 1.776 * hs, f.eye[2] - 0.02 - 0.0745 * hs);
  for (const [a, b, c, s] of [[B.armL, B.foreL, B.off, 1], [B.armR, B.foreR, B.main, -1]] as const) {
    limb(a, old(a), old(b), J(f.bones, a), J(f.bones, b)); limb(b, old(b), v3(s * 0.39, 0.93, 0.008), J(f.bones, b), v3(s * f.wrist[0], f.wrist[1], f.wrist[2]));
    const h = J(f.bones, c).sub(v3(s * 0.39, 0.86, 0.04)); out[c] = new THREE.Matrix4().makeTranslation(h.x, h.y, h.z);
  }
  for (const [a, b, s] of [[B.legL, B.shinL, 1], [B.legR, B.shinR, -1]] as const) { limb(a, J(HUMAN, a), J(HUMAN, b), J(f.bones, a), J(f.bones, b)); limb(b, J(HUMAN, b), v3(s * 0.152, 0.08, -0.012), J(f.bones, b), v3(s * f.ankle[0], f.ankle[1], f.ankle[2])); }
  out[B.skirt] = out[B.hips];
  out[B.cape] = out[B.cape2] = out[B.cape3] = new THREE.Matrix4().makeScale((k + 1) / 2, sh.y / 1.47, 1).setPosition(0, 0, f.bones[B.cape][3] + 0.17);
  for (const i of [B.wingL, B.tipL, B.wingR, B.tipR]) out[i] = out[B.torso];
  return out;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), col = new THREE.Color();
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);

/** Shoes: how far along the foot the tip lies, how the sides close towards it, and any point on the upper. */
const TIP = 1.07, toe = (t: number) => (t < 0.62 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.62) / (TIP - 0.62)) ** 2)));
export const shoeAt = (f: Figure, t: number, a: number, off: number): V3 => {
  a = ((a % 6.28319) + 6.28319) % 6.28319;
  const S = f.seg.foot, k = toe(t), r = f.radius('foot', Math.min(t, 0.56), a, 1) + off, low = 1 - 0.34 * THREE.MathUtils.smoothstep(t, 0.5, 0.95), side = Math.sin(a) * r * k - Math.max(0, t - 0.6) * 0.03, up = Math.cos(a) * r * (a < Math.PI / 2 || a > Math.PI * 1.5 ? k * low : 1), l = S.L * t;
  return [S.a[0] + S.d[0] * l + S.f[0] * up + S.o[0] * side, Math.max(0.003, S.a[1] + S.d[1] * l + S.f[1] * up + S.o[1] * side), S.a[2] + S.d[2] * l + S.f[2] * up + S.o[2] * side];
};

export class RigBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private colr: number[] = [];
  private mat: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private idx: number[] = [];
  private uv: number[] = [];
  private map: { m: THREE.Matrix4[]; n: THREE.Matrix3[] } | null = null;
  /** Which points are clothes or skin of the trunk. */
  private under: [number, number] = [0, 0];
  /** Whose body this is built on. */
  fig: Figure | null = null;
  /** Where the joints sit, for creatures that are not built like people. */
  bones: Bones | null = null;
  /** Height of the middle and the reach from there. */
  bound: [y: number, r: number] = [1.1, 2.6];

  /** Builds everything from here on around a real body. */
  on(f: Figure) {
    this.fig = f; this.bones = f.bones;
    const m = carry(f); this.map = { m, n: m.map((x) => new THREE.Matrix3().getNormalMatrix(x)) };
    return this;
  }
  /** Moves the point at the end of the list, and its normal, from the common figure to this one. */
  private shift() {
    if (!this.map) return;
    const i = this.pos.length - 3, w = this.bone.length - 4, x = this.pos[i], y = this.pos[i + 1], z = this.pos[i + 2], a = this.nor[i], b = this.nor[i + 1], c = this.nor[i + 2], p = [0, 0, 0], n = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const g = this.weight[w + k];
      if (!g) continue;
      const e = this.map.m[this.bone[w + k]]?.elements, f = this.map.n[this.bone[w + k]]?.elements;
      if (!e) return;
      for (let j = 0; j < 3; j++) { p[j] += g * (e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]); n[j] += g * (f[j] * a + f[3 + j] * b + f[6 + j] * c); }
    }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let j = 0; j < 3; j++) { this.pos[i + j] = p[j]; this.nor[i + j] = n[j] / l; }
  }
  /** Presses in the clothes under something stiff worn over them, so that they never show through it. */
  tuck(y0: number, y1: number, wide: number, deep = 0.012) {
    const S = THREE.MathUtils.smoothstep;
    for (let i = this.under[0]; i < this.under[1]; i++) {
      const x = Math.abs(this.pos[i * 3]), y = this.pos[i * 3 + 1], b = this.bone[i * 4]; if (y < y0 || y > y1 || x > wide || b === B.foreL || b === B.foreR) continue;
      const k = deep * S(y, y0, y0 + 0.03) * (1 - S(y, y1 - 0.025, y1)) * (1 - S(x, wide - 0.03, wide)); for (let j = 0; j < 3; j++) this.pos[i * 3 + j] -= this.nor[i * 3 + j] * k;
    }
    return this;
  }
  /** What is left when the body is gone. `pick` tells the bones apart, or leaves some out. */
  skeleton(pick: (x: number, y: number, z: number, bone: B) => Hide | null) { return this.body({ page: Page.pale, headless: true, trunk: pick, hands: null, feet: null, bones: true }); }
  /** The body itself: face, hair, hands, and whatever cloth or skin lies on the rest. */
  body(o: Dress) {
    const f = this.fig!, look = new Map<Hide, THREE.Color>(), col = (h: Hide) => { let c = look.get(h); if (!c) look.set(h, (c = new THREE.Color(h.c))); return c; };
    const put = (p: V3, n: V3, h: Hide, uv: [number, number] | null, bones: [number, number][]) => {
      const c = col(h), u = h.puff ?? 0;
      this.pos.push(p[0] + n[0] * u, p[1] + n[1] * u, p[2] + n[2] * u); this.nor.push(...n); this.colr.push(c.r, c.g, c.b);
      this.mat.push(h.metal ?? 0, h.glow ?? 0, h.slot ?? 0, h.layer ?? ((h.metal ?? 0) > 0.3 ? Skin.plate : Skin.cloth)); this.uv.push(uv ? uv[0] : -1, uv ? uv[1] : -1); this.bind(bones);
      return this.pos.length / 3 - 1;
    };
    const part = (name: Parameters<Figure['mesh']>[0], pick: (x: number, y: number, z: number, bone: B) => Hide | null, tile = -1, side: 1 | -1 = 1, both = false, bone = -1) => {
      const m = f.mesh(name), made = new Map<Hide, Map<number, number>>(), P = m.pos, N = m.idx.length, seen = new Map<number, Hide | null>(), n = m.nor.length / 3;
      // Any point along an edge: how far between which two corners.
      const place = (i: number, j: number, k: number) => {
        const g = (A: ArrayLike<number>, w: number) => Array.from({ length: w }, (_, q) => A[i * w + q] * (1 - k) + A[j * w + q] * k), w = new Map<number, number>();
        if (bone >= 0) w.set(bone, 1); else for (const [v, s] of [[i, 1 - k], [j, k]]) for (let q = 0; q < 4; q++) if (m.weight![v * 4 + q] && s) w.set(m.bone![v * 4 + q], (w.get(m.bone![v * 4 + q]) ?? 0) + m.weight![v * 4 + q] * s);
        const list = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), p = g(P, 3) as V3; return { p, n: g(m.nor, 3) as V3, uv: m.uv.length ? g(m.uv, 2) : [0, 0], w: list, h: () => pick(p[0] * side, p[1], p[2], list[0][0]) };
      };
      const hideAt = (i: number) => { let h = seen.get(i); if (h === undefined) seen.set(i, (h = place(i, i, 0).h())); return h; };
      const vert = (key: number, i: number, j: number, t: number, h: Hide, back = false) => {
        let k = made.get(h); if (!k) made.set(h, (k = new Map()));
        const id = back ? -key - 1 : key; let q = k.get(id);
        if (q === undefined) { const e = place(i, j, t), s = back ? -1 : 1; k.set(id, (q = put([e.p[0] * side, e.p[1], e.p[2]], [e.n[0] * side * s, e.n[1] * s, e.n[2] * s], h, tile < 0 ? null : [((tile % 4) + e.uv[0]) / 4, (Math.floor(tile / 4) + e.uv[1]) / 4], e.w.map(([b, x]) => [side < 0 ? MIRROR[b] ?? b : b, x])))); }
        return q;
      };
      // Where cloth ends on skin the triangles are cut along the hem, so that it runs clean and not from corner to corner.
      type Corner = [key: number, i: number, j: number, t: number];
      const own = (i: number): Corner => [i, i, i, 0], cuts = new Map<number, Corner>();
      const cut = (i: number, j: number): Corner => {
        if (i > j) [i, j] = [j, i]; const id = i * n + j; let c = cuts.get(id);
        if (!c) { const h = hideAt(i); let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const x = (lo + hi) / 2; if (place(i, j, x).h() === h) lo = x; else hi = x; } cuts.set(id, (c = [n + cuts.size, i, j, (lo + hi) / 2])); } return c;
      };
      const face = (h: Hide | null, a: Corner, b: Corner, c: Corner) => {
        if (!h) return;
        const [x, y, z] = [vert(...a, h), vert(...b, h), vert(...c, h)]; if (side > 0) this.idx.push(x, y, z); else this.idx.push(x, z, y);
        if (both) this.idx.push(vert(...a, h, true), vert(...c, h, true), vert(...b, h, true));
      };
      for (let t = 0; t < N; t += 3) {
        const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], h = v.map(hideAt);
        if (h[0] === h[1] && h[1] === h[2]) { face(h[0], own(v[0]), own(v[1]), own(v[2])); continue; }
        const odd = h[1] === h[2] ? 0 : h[0] === h[2] ? 1 : h[0] === h[1] ? 2 : -1;
        if (odd < 0) { const g = (A: ArrayLike<number>, q: number) => (A[v[0] * 3 + q] + A[v[1] * 3 + q] + A[v[2] * 3 + q]) / 3; face(pick(g(P, 0) * side, g(P, 1), g(P, 2), bone >= 0 ? bone : m.bone![v[0] * 4]), own(v[0]), own(v[1]), own(v[2])); continue; }
        const [a, b, c] = [v[odd], v[(odd + 1) % 3], v[(odd + 2) % 3]], ab = cut(a, b), ac = cut(a, c), far = h[(odd + 1) % 3];
        face(h[odd], own(a), ab, ac); face(far, ab, own(b), own(c)); face(far, ab, own(c), ac);
      }
    };
    if (o.mask) { const [, ey, ez] = f.eye; part('head', (x, y, z) => (z > ez - 0.075 && y > ey - 0.13 && y < ey + 0.062 && Math.abs(x) < 0.074 ? o.mask! : null)); }
    if (!o.headless) {
      const skin: Hide = { c: o.tone ?? '#ffffff', layer: Skin.flesh }; if (o.hair) {
        // The scalp under the hair takes its colour, or it would shine through between the strands.
        const [, ey] = f.eye, under: Hide = { c: `#${new THREE.Color(o.dye ?? '#3b291c').multiplyScalar(0.8).getHexString()}`, layer: Skin.flesh, puff: -0.007 }; part('head', (_x, y, z) => (y > ey + 0.066 || (z < f.seg.head.a[2] - 0.012 && y > ey - 0.012) ? under : skin), o.page);
      } else part('head', () => skin, o.page);
      if (o.hair && f.has(`hair:${o.hair}`)) { const h: Hide = { c: o.dye ?? '#3b291c', layer: Skin.hair }, m = f.mesh(`hair:${o.hair}`); part(`hair:${o.hair}`, () => h, m.tile, 1, true, B.head); }
      const lips = new THREE.SphereGeometry(1, 10, 6), dark: Hide = { c: o.tone ? `#${new THREE.Color(o.tone).multiply(new THREE.Color('#7a4438')).getHexString()}` : '#7a4438', layer: Skin.flesh }, lp = lips.attributes.position, lb = this.pos.length / 3;
      for (let i = 0; i < lp.count; i++) put([lp.getX(i) * 0.017, f.mouth[1] + lp.getY(i) * 0.0045, f.mouth[2] - 0.019 + lp.getZ(i) * 0.0105 - 0.004 * lp.getX(i) ** 2], [lp.getX(i), lp.getY(i), lp.getZ(i)], dark, null, [[B.head, 1]]);
      for (let i = 0; i < lips.index!.count; i++) this.idx.push(lb + lips.index!.getX(i));
      // Eyes sit in their sockets as balls, and the iris is on the same page as the face.
      const [ex, ey, ez, er] = f.eye, ball = new THREE.SphereGeometry(er, 12, 9), q = ball.attributes.position, white: Hide = { c: o.eyes?.c ?? '#ffffff', glow: o.eyes?.glow ?? 0, layer: Skin.bone };
      for (const s of [1, -1]) {
        const base = this.pos.length / 3, v = (u: number) => o.eyes?.glow ? null : [((o.page % 4) + 0.77 + (q.getX(u) / er) * 0.185) / 4, (Math.floor(o.page / 4) + 0.62 - (q.getY(u) / er) * 0.185) / 4] as [number, number];
        for (let i = 0; i < q.count; i++) put([ex * s + q.getX(i), ey + q.getY(i), ez + q.getZ(i)], [q.getX(i) / er, q.getY(i) / er, q.getZ(i) / er], white, v(i), [[B.head, 1]]);
        for (let i = 0; i < ball.index!.count; i++) this.idx.push(base + ball.index!.getX(i));
      }
    }
    const from = this.pos.length / 3; part(o.bones ? 'skeleton' : o.bare ? 'bare' : 'trunk', o.trunk); if (!o.bones && !o.mask) this.under = [from, this.pos.length / 3];
    if (o.hands) { part(o.open ? 'palm' : 'fist', () => o.hands); part('fist', () => o.hands, -1, -1); }
    if (o.feet) {
      // Feet in leather or steel have a shoe about them, not toes.
      const h = o.feet, S = f.seg.foot, shod = !o.bones && [Skin.leather, Skin.plate, Skin.cloth, Skin.mail, Skin.etched].includes(h.layer ?? Skin.cloth);
      if (!shod) part('feet', () => h); else { part('feet', (x, y, z) => (((Math.abs(x) - S.a[0]) * S.d[0] + (y - S.a[1]) * S.d[1] + (z - S.a[2]) * S.d[2]) / S.L > 0.5 ? null : h)); this.shoe(f, h); }
    }
    return this;
  }

  /** A toe box that closes the front of a shoe, and a sole under it. */
  private shoe(f: Figure, h: Hide) {
    const S = f.seg.foot, na = detail.low ? 12 : 20, nt = detail.low ? 5 : 9, TAU = Math.PI * 2, u = (h.puff ?? 0) + 0.0015, at = (t: number, a: number, off: number) => shoeAt(f, t, a, off);
    const loft = (rows: V3[][], o: PartOpts, close: boolean) => {
      const pos = rows.flat(2), n = rows[0].length, idx: number[] = []; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
      if (close) for (const [i, w] of [[0, 1], [rows.length - 1, -1]] as const) for (let j = 1; j + 1 < n; j++) { const a = i * n; if (w > 0) idx.push(a, a + j, a + j + 1); else idx.push(a, a + j + 1, a + j); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      // Whichever way it was drawn, it faces out.
      const c = new THREE.Vector3(), A = new THREE.Vector3(), Q = new THREE.Vector3(), W = new THREE.Vector3(); for (let i = 0; i < n; i++) c.add(A.fromArray(pos, (n + i) * 3)); c.divideScalar(n); const [a, b, d] = [idx[n * 6], idx[n * 6 + 1], idx[n * 6 + 2]]; A.fromArray(pos, a * 3); Q.fromArray(pos, b * 3).sub(A); W.fromArray(pos, d * 3).sub(A);
      if (Q.cross(W).dot(A.sub(c)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx); g.computeVertexNormals(); this.pair(g, B.shinL, { ...o, fit: true });
    };
    loft(Array.from({ length: nt + 1 }, (_, i) => { const t = i === nt ? TIP - 0.002 : 0.46 + (0.6 * i) / nt; return Array.from({ length: na }, (_, j) => at(t, (j / na) * TAU, u)); }), { c: h.c, metal: h.metal, slot: h.slot, glow: h.glow, layer: h.layer ?? Skin.cloth }, true);
    const n = 15, edge = (t: number, s: number) => { const heel = t < 0.06 ? Math.sqrt(Math.max(0, 1 - ((0.06 - t) / 0.13) ** 2)) : 1; return s * (f.radius('foot', Math.max(0, Math.min(0.56, t)), s > 0 ? 1.75 : TAU - 1.75, 1) + u + 0.0035) * toe(t) * heel - Math.max(0, t - 0.6) * 0.03; };
    loft(Array.from({ length: n }, (_, i) => { const t = -0.069 + (TIP + 0.067) * (i / (n - 1)), l = S.L * t, x = S.a[0] + S.d[0] * l, z = S.a[2] + S.d[2] * l, p = (s: number, y: number, k = 0): V3 => { const e = edge(t, s) - s * k; return [x + S.o[0] * e, y, z + S.o[2] * e]; }; return [p(-1, 0.0005), p(-1, 0.015), p(-1, 0.0165, 0.006), p(1, 0.0165, 0.006), p(1, 0.015), p(1, 0.0005)]; }), { c: '#1b130e', layer: Skin.leather, slot: h.slot }, true);
  }

  /** Strips of hair between two lines of points, root and tip by turns, cut out of the page of strands. Seen from both sides. With `along`, strands run from one end of the lines to the other instead. */
  cards(p: V3[], n: V3[], bone: B, h: Pick<Hide, 'c' | 'slot'>, repeat = 1, skin?: Weights, mirror = false, along = false) {
    const c = new THREE.Color(h.c), rows = p.length / 2, tx = Page.strands % 4, ty = Math.floor(Page.strands / 4);
    for (const s of [1, -1]) {
      const base = this.pos.length / 3;
      p.forEach((q, i) => {
        const u = ((Math.floor(i / 2) / (rows - 1)) * repeat) % 1.0001; this.pos.push(mirror ? -q[0] : q[0], q[1], q[2]); this.nor.push((mirror ? -n[i][0] : n[i][0]) * s, n[i][1] * s, n[i][2] * s); this.colr.push(c.r, c.g, c.b); this.mat.push(0, 0, h.slot ?? 0, Skin.hair);
        if (along) this.uv.push((tx + 0.1 + (i % 2) * 0.35) / 4, (ty + 0.02 + (Math.floor(i / 2) / (rows - 1)) * 0.94) / 4); else this.uv.push((tx + 0.02 + 0.96 * Math.abs(((u * 2 + 1) % 2) - 1)) / 4, (ty + 0.02 + (i % 2) * 0.94) / 4); this.bind(skin ? skin(q[0], q[1], q[2]) : [[bone, 1]]);
      });
      const e1 = new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[0])), e2 = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), out = e2.cross(e1).dot(new THREE.Vector3(...n[0])) > 0 !== mirror;
      for (let i = 0; i < rows - 1; i++) { const a = base + i * 2; if (s > 0 === out) this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    return this;
  }

  /** Remembers where the creature is up to, so that fur can be laid on whatever is added after this. */
  mark(): [number, number] { return [this.pos.length / 3, this.idx.length]; }
  /** Lays fur, tuft by tuft, on everything added since the mark. Each tuft takes its colour and its bones from the skin under it.
   *  `flow` says which way it lies, and `at` how long it is there (nought for bare skin). `bunch` is how many hairs a tuft holds. */
  coat([v0, i0]: [number, number], o: { n: number; len: number; wide: number; lift?: number; tint?: [number, number]; tip?: string; bunch?: number; flow: (x: number, y: number, z: number) => V3; at?: (x: number, y: number, z: number, ny: number) => number }) {
    const P = this.pos, N = this.nor, C = this.colr, I = this.idx, end = I.length, area = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), nn = new THREE.Vector3(), f = new THREE.Vector3(), side = new THREE.Vector3(), tip = o.tip ? new THREE.Color(o.tip) : null;
    const tx = Page.strands % 4, ty = Math.floor(Page.strands / 4), thin = detail.low ? 0.45 : 1, wide = o.wide * (detail.low ? 1.45 : 1), [dark, bright] = o.tint ?? [0.72, 1.3]; let acc = 0.5, seed = v0 * 7 + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let t = i0; t < end; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (a < v0 || b < v0 || c < v0) continue;
      const g = (i: number, k: number) => P[i * 3 + k]; a1.set(g(b, 0) - g(a, 0), g(b, 1) - g(a, 1), g(b, 2) - g(a, 2)); a2.set(g(c, 0) - g(a, 0), g(c, 1) - g(a, 1), g(c, 2) - g(a, 2)); acc += area.crossVectors(a1, a2).length() * 0.5 * o.n * thin;
      for (; acc > 1; acc--) {
        let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const k = 1 - u - w, x = g(a, 0) * k + g(b, 0) * u + g(c, 0) * w, y = g(a, 1) * k + g(b, 1) * u + g(c, 1) * w, z = g(a, 2) * k + g(b, 2) * u + g(c, 2) * w;
        nn.set(N[a * 3] * k + N[b * 3] * u + N[c * 3] * w, N[a * 3 + 1] * k + N[b * 3 + 1] * u + N[c * 3 + 1] * w, N[a * 3 + 2] * k + N[b * 3 + 2] * u + N[c * 3 + 2] * w).normalize();
        const s = o.at ? o.at(x, y, z, nn.y) : 1; if (s <= 0.02) continue;
        f.set(...o.flow(x, y, z)).addScaledVector(nn, -f.dot(nn)); if (f.lengthSq() < 0.02) f.set(0, -1, 0).addScaledVector(nn, nn.y); f.normalize(); side.crossVectors(nn, f).normalize(); f.addScaledVector(side, (rnd() - 0.5) * 0.5).normalize();
        const l = o.len * s * (0.7 + rnd() * 0.65), h = (o.lift ?? 0.3) * l * (0.45 + rnd()), wd = wide * (0.55 + 0.45 * Math.min(1.4, s)) * (0.8 + rnd() * 0.4), shade = dark + (bright - dark) * rnd(), near = k > u && k > w ? a : u > w ? b : c, base = P.length / 3, fan = (o.bunch ?? 0.17), u0 = rnd() * (0.96 - fan * 2);
        for (let i = 0; i < 6; i++) {
          const q = (i >> 1) - 1, e = i & 1, sink = -0.004 - Math.abs(q) * wd * 0.16, m = e ? shade * 1.12 : shade * 0.62;
          P.push(x + side.x * q * wd * 0.5 * (e ? 0.8 : 1) + nn.x * (sink + e * h) + f.x * e * l, y + side.y * q * wd * 0.5 * (e ? 0.8 : 1) + nn.y * (sink + e * h) + f.y * e * l, z + side.z * q * wd * 0.5 * (e ? 0.8 : 1) + nn.z * (sink + e * h) + f.z * e * l);
          N.push(nn.x + side.x * q * 0.3, nn.y + side.y * q * 0.3, nn.z + side.z * q * 0.3); const T = e && tip ? 0.55 : 0; C.push((C[near * 3] * (1 - T) + (tip?.r ?? 0) * T) * m, (C[near * 3 + 1] * (1 - T) + (tip?.g ?? 0) * T) * m, (C[near * 3 + 2] * (1 - T) + (tip?.b ?? 0) * T) * m);
          this.mat.push(0, 0, 0, Skin.hair); this.uv.push((tx + 0.02 + u0 + (q + 1) * fan) / 4, (ty + 0.02 + e * 0.94) / 4); for (let j = 0; j < 4; j++) { this.bone.push(this.bone[near * 4 + j]); this.weight.push(this.weight[near * 4 + j]); }
        }
        // Wound so that the lit face looks out.
        for (const [p, q, r] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4]]) this.idx.push(base + p, base + q, base + r);
      }
    }
    return this;
  }

  private bind(list: [number, number][]) {
    const w = list.slice(0, 4), sum = w.reduce((s, b) => s + b[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.bone.push(w[i]?.[0] ?? 0); this.weight.push((w[i]?.[1] ?? 0) / sum); }
  }
  add(g: THREE.BufferGeometry | THREE.BufferGeometry[], bone: B, o: PartOpts, mirror = false) {
    if (Array.isArray(g)) { for (const p of g) this.add(p, bone, o, mirror); return this; }
    const s = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale ?? [1, 1, 1];
    m4.compose(v.set(...(o.at ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.rot ?? [0, 0, 0]))), new THREE.Vector3(...(s as [number, number, number])));
    if (mirror) m4.premultiply(FLIP);
    n3.getNormalMatrix(m4);
    const base = this.pos.length / 3, p = g.attributes.position, nn = g.attributes.normal, layer = o.layer ?? ((o.metal ?? 0) > 0.3 ? Skin.plate : Skin.cloth);
    col.set(o.c);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      this.pos.push(v.x, v.y, v.z);
      if (o.skin) this.bind(o.skin(v.x, v.y, v.z)); else this.bind([[bone, 1]]);
      v.fromBufferAttribute(nn, i).applyMatrix3(n3).normalize();
      this.nor.push(v.x, v.y, v.z);
      if (!o.fit) this.shift();
      this.uv.push(-1, -1);
      this.colr.push(col.r, col.g, col.b);
      this.mat.push(o.metal ?? 0, o.glow ?? 0, o.slot ?? 0, layer);
    }
    const flip = m4.determinant() < 0, ix = g.index, count = ix ? ix.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (ix ? ix.getX(i) : i), b = base + (ix ? ix.getX(i + 1) : i + 1), c = base + (ix ? ix.getX(i + 2) : i + 2);
      if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c);
    }
    return this;
  }
  /** A scanned object, in the colours it was found in. `c` tints it. */
  thing(id: ThingId, bone: B, o: PartOpts, both = false, gain = 1) {
    const g = thing(id), u = g.attributes.uv, c = new THREE.Color(), from = this.colr.length; if (both) this.pair(g, bone, o); else this.add(g, bone, o);
    for (let i = from, k = 0; i < this.colr.length; i += 3, k = (k + 1) % u.count) { dye(u.getX(k), u.getY(k), c).multiplyScalar(gain); this.colr[i] *= c.r; this.colr[i + 1] *= c.g; this.colr[i + 2] *= c.b; }
    return this;
  }
  /** Moves some of the limbs to where a creature has them, or gives it ones that people lack. */
  limbs(over: Partial<Record<B, Bones[number]>>) {
    this.bones = this.bones!.map((b, i) => over[i as B] ?? b);
    const map = this.map; if (map) for (const i of Object.keys(over)) { map.m[+i] = new THREE.Matrix4(); map.n[+i] = new THREE.Matrix3(); }
    return this;
  }
  /** Adds a part on the left and its mirror image on the right. */
  pair(g: THREE.BufferGeometry | THREE.BufferGeometry[], left: B, o: PartOpts) {
    this.add(g, left, o);
    const skin = o.skin, r = MIRROR[left] ?? left;
    return this.add(g, r, { ...o, skin: skin && ((x, y, z) => skin(-x, y, z).map(([b, w]) => [MIRROR[b] ?? b, w])) }, true);
  }
  /** Adds a sculpted body with the bone weights its shapes imply. */
  clay(c: Clay) {
    const base = this.pos.length / 3, m = c.mesh();
    for (let i = 0; i < m.pos.length / 3; i++) {
      const s = m.at(i);
      this.pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
      this.nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
      this.colr.push(s.col.r, s.col.g, s.col.b);
      this.mat.push(s.metal, s.glow, s.slot, s.layer);
      this.bind(s.bones); this.shift(); this.uv.push(-1, -1);
    }
    for (const i of m.idx) this.idx.push(base + i);
    return this;
  }

  /** How open each vertex is to the sky, from a coarse voxel copy of the whole figure. */
  private occlusion() {
    const h = 0.05, P = this.pos, lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
    const [nx, ny, nz] = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 8), o = lo.map((l) => l - h * 4);
    let grid = new Float32Array(nx * ny * nz);
    const cell = (x: number, y: number, z: number) => Math.round((x - o[0]) / h) + nx * (Math.round((y - o[1]) / h) + ny * Math.round((z - o[2]) / h));
    for (let t = 0; t < this.idx.length; t += 3) {
      const [a, b, c] = [this.idx[t] * 3, this.idx[t + 1] * 3, this.idx[t + 2] * 3];
      const span = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2])), n = Math.min(12, Math.ceil(span / h));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, k = 1 - u - w; grid[cell(P[a] * k + P[b] * u + P[c] * w, P[a + 1] * k + P[b + 1] * u + P[c + 1] * w, P[a + 2] * k + P[b + 2] * u + P[c + 2] * w)] = 1; }
    }
    for (const s of [1, nx, nx * ny]) { const out = new Float32Array(grid.length); for (let i = s; i < grid.length - s; i++) out[i] = grid[i] * 0.5 + (grid[i - s] + grid[i + s]) * 0.25; grid = out; }
    const at = (x: number, y: number, z: number) => {
      const fx = (x - o[0]) / h, fy = (y - o[1]) / h, fz = (z - o[2]) / h, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, w = fy - j, t = fz - k;
      let s = 0;
      for (let c = 0; c < 8; c++) s += (grid[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + (c >> 2)))] ?? 0) * (c & 1 ? u : 1 - u) * (c & 2 ? w : 1 - w) * (c & 4 ? t : 1 - t);
      return s;
    };
    const ao = new Float32Array(P.length / 3), N = this.nor;
    for (let i = 0; i < ao.length; i++) {
      const j = i * 3, f = (d: number) => at(P[j] + N[j] * d, P[j + 1] + N[j + 1] * d, P[j + 2] + N[j + 2] * d);
      // Sky light comes from above, so undersides start darker.
      ao[i] = Math.max(0.12, 1 - Math.max(0, f(0.085) - 0.10) * 1.15 - f(0.16) * 0.75) * (0.80 + 0.20 * N[j + 1]);
    }
    return ao;
  }

  /** With `only`, keeps just the parts lit by that upgrade slot, and with `floor` only those above it. */
  build(only = 0, floor = -9) {
    const people = !this.bones || this.bones[B.armL] === HUMAN[B.armL];
    if (people) for (let i = 0; i < this.pos.length / 3; i++) {
      let w = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) if (ARM.has(this.bone[k])) w += this.weight[k] * (this.bone[k] === B.armR || this.bone[k] === B.foreR || this.bone[k] === B.main ? 1 : -1);
      this.pos[i * 3] += w * TUCK;
    }
    if (only) {
      const map = new Map<number, number>(), pick = (a: number[], n: number) => { const out: number[] = []; for (const i of map.keys()) for (let k = 0; k < n; k++) out.push(a[i * n + k]); return out; };
      const keep: number[] = [];
      for (let t = 0; t < this.idx.length; t += 3) if (Math.round(this.mat[this.idx[t] * 4 + 2]) === only && this.pos[this.idx[t] * 3 + 1] > floor) for (let k = 0; k < 3; k++) { const i = this.idx[t + k]; if (!map.has(i)) map.set(i, map.size); keep.push(map.get(i)!); }
      [this.uv, this.pos, this.nor, this.colr, this.mat, this.bone, this.weight, this.idx] = [pick(this.uv, 2), pick(this.pos, 3), pick(this.nor, 3), pick(this.colr, 3), pick(this.mat, 4), pick(this.bone, 4), pick(this.weight, 4), keep];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aPage', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aOpen', new THREE.BufferAttribute(this.occlusion(), 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.bound[0], 0), this.bound[1]);
    if (this.bones) g.userData.bones = this.bones;
    return g;
  }
}

/** Simple shapes for gems, pommels, loot and the like. */
export const P = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(0.5, 14, 10),
  dome: new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  spike: new THREE.ConeGeometry(0.5, 1, 4),
  gem: new THREE.OctahedronGeometry(0.5),
  ring: new THREE.TorusGeometry(0.5, 0.09, 6, 18),
};

// ---------------------------------------------------------------- light from the surroundings

const environments = new Map<string, THREE.Texture>();

/** A small lit scene baked into a reflection map. It gives metal something to mirror. */
export function environment(renderer: THREE.WebGLRenderer, id: string, sky: string, ground: string, moon: string, fire: string) {
  let t = environments.get(id);
  if (t) return t;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.ShaderMaterial({
    uniforms: { a: { value: new THREE.Color(sky) }, b: { value: new THREE.Color(ground) } }, side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; uniform vec3 a, b; void main() { float y = normalize(d).y; vec3 c = y > 0.0 ? mix(a * 1.5, a * 0.45, sqrt(y)) : mix(b * 0.9, b * 0.35, sqrt(-y)); gl_FragColor = vec4(c, 1.0); }',
  })));
  const panel = (color: string, k: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // Cold sky light from behind, two fires low in front. Their edges give armour its hard highlights.
  panel(moon, 8, -6, 7, -4, 5, 3); panel(moon, 3.4, 3, 8, 2, 7, 1.2); panel(moon, 1.6, 0, 2, -9, 14, 1.6);
  panel(fire, 13, 8, 1.4, 5, 1.8, 2.6); panel(fire, 9, -7, 0.8, 7, 1.6, 2.2); panel(fire, 5, 7, 1, -7, 1.5, 2);
  const pm = new THREE.PMREMGenerator(renderer);
  environments.set(id, (t = pm.fromScene(scene, 0.02).texture));
  pm.dispose();
  return t;
}

export interface RigUniforms {
  /** Upgrade level of each part, and 1 where it is exalted. */
  uGlow: { value: number[] };
  uGlowCol: { value: THREE.Color[] };
  uRare: { value: number[] };
  uFlash: { value: number };
  uTint: { value: THREE.Color };
  /** 1 turns the whole figure to gold, whatever it is made of. */
  uGild: { value: number };
}

const PARS = 'varying vec2 vPage; varying vec4 vMat; varying vec3 vRest; varying vec3 vRestN; varying float vOpen; varying mat3 vFrame;';

export function rigMaterial(): { mat: THREE.MeshStandardMaterial; u: RigUniforms } {
  const u: RigUniforms = {
    uGlow: { value: new Array(PARTS).fill(0) },
    uGlowCol: { value: Array.from({ length: PARTS }, () => new THREE.Color()) },
    uRare: { value: new Array(PARTS).fill(0) },
    uFlash: { value: 0 },
    uTint: { value: new THREE.Color(0, 0, 0) },
    uGild: { value: 0 },
  };
  const mat = lit(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.5 }), 'rig', {
    uniforms: { ...u, uSkin: { value: skinLayers() }, uFace: { value: facePage() } },
    vPars: `attribute vec4 aMat; attribute float aOpen; attribute vec2 aPage; ${PARS}`,
    vBegin: 'vMat = aMat; vPage = aPage; vRest = position; vRestN = normal; vOpen = aOpen;',
    // The rest pose carries the texture, and this frame turns its relief with the bones.
    vNormal: `#ifdef USE_SKINNING
        vFrame = normalMatrix * mat3(skinMatrix);
      #else
        vFrame = normalMatrix;
      #endif`,
    fPars: `precision mediump sampler2DArray;
      ${PARS}
      uniform sampler2DArray uSkin; uniform sampler2D uFace; uniform float uGlow[8]; uniform vec3 uGlowCol[8]; uniform float uRare[8]; uniform float uFlash; uniform vec3 uTint; uniform float uGild;
      vec3 sRel; vec2 sTone; vec2 hairG = vec2(0.0);`,
    map: `{
        vec3 n = normalize(vRestN), w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
        float layer = floor(vMat.w + 0.5); vec3 p = vRest * (layer == 1.0 ? 1.9 : layer == 4.0 ? 3.0 : layer == 7.0 ? 2.6 : layer == 3.0 ? 4.0 : 4.6);
        vec4 x = texture(uSkin, vec3(p.zy, layer)), y = texture(uSkin, vec3(p.xz, layer)), z = texture(uSkin, vec3(p.xy, layer));
        vec2 a = x.xy * 2.0 - 1.0, b = y.xy * 2.0 - 1.0, c = z.xy * 2.0 - 1.0;
        sRel = normalize(n + (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.xy, 0.0) * w.z) * (layer == 3.0 ? 0.35 : 0.85));
        sTone = x.zw * w.x + y.zw * w.y + z.zw * w.z; sTone.x *= 1.43;
        if (vPage.x >= 0.0) {
          // Faces and hair are pictures of the real thing.
          vec4 t = texture2D(uFace, vPage);
          if (layer == 6.0) { if (t.a < 0.36) discard; sTone = vec2(t.r * 2.1 + 0.34, 1.5 - t.r * 0.45); vec2 g = vec2(dFdx(t.r), dFdy(t.r)); sRel = n; hairG = clamp(g * 5.0, -0.6, 0.6); }
          else { diffuseColor.rgb *= t.rgb; float l = dot(t.rgb, vec3(0.33)); sTone = vec2(1.0, layer == 4.0 ? 0.13 : 0.50 + l * 0.12); sRel = normalize(mix(sRel, n, layer == 4.0 ? 1.0 : 0.55)); }
        }
        if (uGild > 0.5) {
          // Leaf over everything: pale things take it bright, dark things keep a brown shadow of what they were.
          // The figure's own colour is multiplied in after this, so it is divided out here.
          float l = dot(vColor.rgb, vec3(0.30, 0.59, 0.11));
          diffuseColor.rgb = mix(vec3(0.50, 0.245, 0.045), vec3(1.0, 0.64, 0.18), smoothstep(0.0, 0.18, l)) / max(vColor.rgb, vec3(0.004));
          sTone.y *= 0.55;
        }
        diffuseColor.rgb *= sTone.x;
      }`,
    rough: 'float roughnessFactor = clamp(sTone.y, 0.12, 1.0);',
    metal: 'float metalnessFactor = max(vMat.x, uGild * 0.93);',
    normal: 'normal = normalize(vFrame * sRel); normal = normalize(normal - vec3(hairG, 0.0));',
    emissive: `
      vec3 eye = normalize(vViewPosition);
      float rim = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 2.6); if (abs(vMat.w - 6.0) < 0.5) rim *= 0.3;
      totalEmissiveRadiance += (uGild > 0.5 ? vec3(1.0, 0.80, 0.42) * max(vColor.r, max(vColor.g, vColor.b)) : vColor.rgb) * vMat.y * 3.2;
      if (uGild > 0.5) {
        // Gold is seen by what moves across it: a slow gleam from head to foot, and a warm line at every edge.
        float gleam = pow(0.5 + 0.5 * sin(vRest.y * 3.2 + vRest.x * 1.6 - uTime * 1.9), 22.0);
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.22) * (rim * 0.36 + gleam * 0.42 * sTone.x + 0.045) * mix(0.5, 1.0, vOpen);
      }
      // A thread of moonlight along every outline keeps figures clear of the dark behind them.
      totalEmissiveRadiance += vec3(0.30, 0.38, 0.55) * rim * (0.10 + 0.25 * max(0.0, (vec4(normal, 0.0) * viewMatrix).y)) * vOpen;
      if (vMat.z > 0.5) {
        int part = int(vMat.z + 0.5);
        float lvl = uGlow[part];
        vec3 gc = uGlowCol[part];
        if (uRare[part] > 0.5) {
          // Exalted pieces wear a film like oil on water, whose colours turn with the light and never settle.
          float turn = dot(normal, eye) * 1.5 + normal.y * 0.5 + texture2D(uNoise, vRest.xy * 0.7 + uTime * 0.02).r * 0.9 - uTime * 0.12;
          vec3 film = 0.5 + 0.5 * cos(6.28318 * (turn + vec3(0.0, 0.36, 0.62)));
          film = mix(film, vec3(0.35, 1.0, 0.72), 0.3);
          float sweep = pow(0.5 + 0.5 * sin(vRest.y * 5.0 + vRest.x * 2.0 - uTime * 1.7), 14.0);
          roughnessFactor *= 0.7;
          totalEmissiveRadiance += film * (0.05 + rim * 0.55 + sweep * 0.32) * mix(0.55, 1.0, vOpen) * (lvl > 8.5 ? 0.5 : lvl > 6.5 ? 0.7 : 1.0);
        }
        if (lvl > 6.5) {
          // +7 and up: the piece turns to liquid chrome in its own colour. Bright bands are looked up by the way
          // the surface faces, so they slide over it with every step, and drift on their own when it stands still.
          vec3 own = vColor.rgb / max(max(vColor.r, vColor.g), max(vColor.b, 0.06));
          vec3 shine = mix(mix(own, vec3(1.0), 0.22), gc, lvl > 8.5 ? 0.6 : 0.22);
          float swirl = texture2D(uNoise, normal.xy * 0.33 + vec2(uTime * 0.021, uTime * 0.034)).r;
          float wave = sin(normal.x * 3.4 + normal.y * 5.2 + swirl * 7.5 + uTime * 0.7), band = pow(0.5 + 0.5 * wave, 5.0);
          float s = lvl > 8.5 ? 0.62 : lvl > 7.5 ? 1.0 : 0.72;
          roughnessFactor *= 0.55;
          totalEmissiveRadiance += shine * s * (band * (0.16 + 0.30 * sTone.x * sTone.x) * mix(0.45, 1.0, vOpen) + rim * 0.26 + 0.035);
          if (lvl > 8.5) {
            // +9 and up: heat drifts through the piece, brightest at its edges, and breathes.
            vec2 q = vec2(vRest.x + vRest.z * 0.8, vRest.y - uTime * 0.13) * vec2(1.0, 0.75);
            float n = texture2D(uNoise, q).r, flow = smoothstep(0.42, 0.78, n), pulse = 0.74 + 0.26 * sin(uTime * 3.4 + vRest.y * 2.2);
            float vein = smoothstep(0.045, 0.0, abs(texture2D(uNoise, q * 1.7 + 0.4).g - 0.5));
            float heat = 0.62 + (lvl - 9.0) * 0.26;
            totalEmissiveRadiance += gc * pulse * heat * (rim * 1.25 + flow * 0.27 + vein * 0.30 * vOpen + 0.03);
          }
        }
      }
      totalEmissiveRadiance += uTint * (0.16 + rim * 1.6) + vec3(1.0, 0.86, 0.74) * uFlash * (0.22 + rim * 1.3);`,
    ao: `{ float open = vOpen; if (abs(vMat.w - 6.0) < 0.5) { reflectedLight.indirectSpecular *= 0.3; reflectedLight.directSpecular *= 0.6; } reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= mix(open, 1.0, 0.25); reflectedLight.directDiffuse *= mix(0.42, 1.0, open); reflectedLight.directSpecular *= open; }`,
  });
  return { mat, u };
}

/** Colour of an upgraded piece. Cold steel, then gold, then ember, then the violet-white of +11. */
export function glowColor(level: number, out = new THREE.Color()) {
  return out.set(level >= 11 ? '#b45cff' : level === 10 ? '#ff4214' : level === 9 ? '#ffa01e' : '#7fa8ff');
}

function skeleton(layout: Bones = HUMAN) {
  const bones = layout.map(() => new THREE.Bone());
  layout.forEach(([p, x, y, z], i) => {
    const b = bones[i];
    if (p < 0) return b.position.set(x, y, z);
    const [, px, py, pz] = layout[p];
    b.position.set(x - px, y - py, z - pz);
    bones[p].add(b);
  });
  return bones;
}

export class Rig {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  u: RigUniforms;
  constructor(geometry: THREE.BufferGeometry) {
    const { mat, u } = rigMaterial();
    this.u = u;
    this.bones = skeleton(geometry.userData.bones);
    this.mesh = new THREE.SkinnedMesh(geometry, mat);
    this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Animated bounds are close enough to the rest pose. Recomputing them every frame is waste.
    this.mesh.boundingSphere = geometry.boundingSphere!.clone();
  }
  setGeometry(g: THREE.BufferGeometry) {
    const was = this.mesh.geometry.userData.bones ?? HUMAN, now = g.userData.bones ?? HUMAN;
    this.mesh.geometry = g;
    if (was === now) return;
    // Another body has its joints elsewhere.
    this.mesh.skeleton.pose();
    (now as Bones).forEach(([p, x, y, z], i) => { const q = (now as Bones)[p]; this.bones[i]?.position.set(x - (q?.[1] ?? 0), y - (q?.[2] ?? 0), z - (q?.[3] ?? 0)); this.bones[i]?.rotation.set(0, 0, 0); });
    this.mesh.updateMatrixWorld(true);
    this.mesh.skeleton.calculateInverses();
    const inv = new THREE.Matrix4().copy(this.mesh.matrixWorld);
    this.mesh.skeleton.boneInverses.forEach((m) => m.multiply(inv));
  }
  /** Lights one part by its upgrade level, or puts it out. */
  setGlow(part: Part, level: number, rare: boolean) {
    this.u.uGlow.value[part] = level;
    this.u.uRare.value[part] = rare ? 1 : 0;
    glowColor(level, this.u.uGlowCol.value[part]);
  }
  dispose() {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
  }
}

/** Freezes a character in a pose as plain geometry, for statues and item pictures. */
/** A figure of stone, standing with both hands on what it carries: a blade point down, or a staff upright. */
export function posed(geometry: THREE.BufferGeometry, pose: 'guard' | 'staff') {
  const bones = skeleton(geometry.userData.bones), mesh = new THREE.SkinnedMesh(geometry);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  {
    bones[B.armR].rotation.set(-0.42, 0, 0.42); bones[B.foreR].rotation.set(-0.95, 0, 0.72);
    bones[B.armL].rotation.set(-0.42, 0, -0.42); bones[B.foreL].rotation.set(-0.95, 0, -0.72);
    bones[B.head].rotation.set(0.14, 0, 0);
    bones[B.legL].rotation.set(0, 0, 0.09); bones[B.legR].rotation.set(0, 0, -0.09);
    // Whatever it holds stands plumb in front of the middle, wherever the hands have ended up.
    mesh.updateMatrixWorld(true);
    const main = bones[B.main], arm = main.parent!, a = main.getWorldPosition(new THREE.Vector3()), b = bones[B.off].getWorldPosition(new THREE.Vector3()), stand = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose === 'staff' ? -Math.PI / 2 : Math.PI / 2, 0, pose === 'staff' ? 0 : Math.PI / 2, 'YXZ'));
    a.lerp(b, 0.5); if (pose === 'guard') { a.y -= 0.24; a.z += 0.03; } main.position.copy(arm.worldToLocal(a)); main.quaternion.copy(arm.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(stand));
  }
  mesh.updateMatrixWorld(true);
  const g = new THREE.BufferGeometry(), p = geometry.attributes.position, out = new Float32Array(p.count * 3), a = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) mesh.applyBoneTransform(i, a.fromBufferAttribute(p, i)).toArray(out, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.setIndex(geometry.index);
  g.computeVertexNormals();
  return g;
}
