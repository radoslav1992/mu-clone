import * as THREE from 'three';
import { rng } from '../../shared/world';

type Ctx = CanvasRenderingContext2D;

function canvas(size: number, h = size): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function toTexture(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Tileable value noise in [0, 1]. */
function noise(cells: number, seed: number) {
  const r = rng(seed);
  const g = Float32Array.from({ length: cells * cells }, r);
  const at = (x: number, y: number) => g[((y % cells) + cells) % cells * cells + ((x % cells) + cells) % cells];
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells;
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  };
}
export function fbm(cells: number, seed: number, octaves = 4) {
  const n = Array.from({ length: octaves }, (_, i) => noise(cells * 2 ** i, seed + i * 17));
  return (u: number, v: number) => n.reduce((s, f, i) => s + f(u, v) * 0.5 ** (i + 1), 0) / (1 - 0.5 ** octaves);
}

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

const cache = new Map<string, THREE.Texture>();
const once = (key: string, make: () => THREE.Texture) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};

export const tex = {
  soft: () => once('soft', () => {
    const [c, ctx] = canvas(64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.65)');
    g.addColorStop(0.6, 'rgba(255,255,255,.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return toTexture(c, true, false);
  }),
  /** An orb web, torn in places. */
  web: () => once('web', () => {
    const [c, ctx] = canvas(512), r = rng(77), n = 17, arms = Array.from({ length: n }, (_, i) => ({ a: ((i + r() * 0.5) / n) * Math.PI * 2, l: 205 + r() * 48 }));
    ctx.translate(256, 256);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.7;
    for (const { a, l } of arms) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.stroke(); }
    ctx.lineWidth = 1.2;
    for (let q = 12; q < 220; q += 7 + q * 0.035) arms.forEach(({ a, l }, i) => {
      const b = arms[(i + 1) % n];
      if (q > Math.min(l, b.l) - 8 || r() < 0.09) return;
      const sag = q * 0.9, m = (a + b.a + (i === n - 1 ? Math.PI * 2 : 0)) / 2;
      ctx.globalAlpha = 0.5 + r() * 0.4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q); ctx.quadraticCurveTo(Math.cos(m) * sag, Math.sin(m) * sag, Math.cos(b.a) * q, Math.sin(b.a) * q); ctx.stroke();
    });
    return toTexture(c, true, false);
  }),
  /** White rune circle on transparent black. Tinted for sigils, portals and casting marks. */
  rune: () => once('rune', () => {
    const [c, ctx] = canvas(512);
    ctx.translate(256, 256);
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    const ring = (r: number, w: number) => { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); };
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 10;
    ring(246, 4); ring(232, 2); ring(186, 3); ring(92, 3); ring(80, 1.5);
    const poly = (n: number, k: number, r: number, off = 0) => {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = ((i * k) / n) * Math.PI * 2 + off;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
    };
    poly(7, 3, 186); poly(3, 1, 80, 0.5); poly(3, 1, 80, 0.5 + Math.PI);
    const r = rng(131);
    for (let i = 0; i < 28; i++) {
      ctx.save();
      ctx.rotate((i / 28) * Math.PI * 2);
      ctx.translate(209, 0);
      ctx.rotate(Math.PI / 2);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(0, 12);
      for (let k = 0; k < 3; k++) { const y = -10 + r() * 20, s = r() < 0.5 ? -1 : 1; ctx.moveTo(0, y); ctx.lineTo(s * (5 + r() * 4), y + (r() - 0.5) * 14); }
      ctx.stroke();
      ctx.restore();
    }
    return toTexture(c, true, false);
  }),

  /** A clump of blades. Roots are dark, tips dry. */
  grass: () => once('grass', () => {
    const [c, ctx] = canvas(256);
    const r = rng(121);
    for (let i = 0; i < 64; i++) {
      const x = 26 + r() * 204, tall = 70 + r() * r() * 170, lean = (x - 128) * 0.35 + (r() - 0.5) * 70, w = 2.4 + r() * 2.6;
      const g = ctx.createLinearGradient(0, 256, 0, 256 - tall);
      const dry = r();
      g.addColorStop(0, hsl(62, 18, 9)); g.addColorStop(0.45, hsl(66 - dry * 24, 20 + dry * 8, 19 + r() * 7)); g.addColorStop(1, hsl(56 - dry * 18, 24, 36 + r() * 16));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w, 256);
      ctx.quadraticCurveTo(x + lean * 0.25 - w * 0.6, 256 - tall * 0.6, x + lean, 256 - tall);
      ctx.quadraticCurveTo(x + lean * 0.25 + w, 256 - tall * 0.55, x + w, 256);
      ctx.fill();
    }
    return toTexture(c, true, false);
  }),
  /** Meadow flowers on thin stems. */
  flowers: () => once('flowers', () => {
    const [c, ctx] = canvas(256), r = rng(207);
    for (let i = 0; i < 11; i++) {
      const x = 30 + r() * 196, tall = 90 + r() * 130, lean = (r() - 0.5) * 60, tip = [x + lean, 256 - tall] as const, hue = [48, 48, 0, 350, 268][i % 5], pale = i % 5 === 0;
      ctx.strokeStyle = hsl(84, 34, 22 + r() * 12);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, 256); ctx.quadraticCurveTo(x + lean * 0.2, 256 - tall * 0.6, ...tip); ctx.stroke();
      ctx.fillStyle = hsl(78, 36, 28);
      ctx.beginPath(); ctx.ellipse(x + lean * 0.3 + 8, 256 - tall * 0.45, 13, 4.5, -0.6, 0, 7); ctx.fill();
      ctx.fillStyle = pale ? hsl(46, 22, 70) : hsl(hue, 48, hue === 48 ? 48 : 38);
      for (let p = 0; p < 6; p++) { const a = p * 1.047 + r(); ctx.beginPath(); ctx.ellipse(tip[0] + Math.cos(a) * 8, tip[1] + Math.sin(a) * 6.5, 7.5, 5, a, 0, 7); ctx.fill(); }
      ctx.fillStyle = pale ? hsl(44, 80, 50) : hsl(30, 50, 24);
      ctx.beginPath(); ctx.arc(tip[0], tip[1], 4.6, 0, 7); ctx.fill();
    }
    return toTexture(c, true, false);
  }),
  /** A strip of short grass that repeats sideways. Pale, because each zone tints its own. */
  lawn: () => once('lawn', () => {
    const [c, ctx] = canvas(512, 128), r = rng(77);
    for (let i = 0; i < 120; i++) {
      const x = r() * 512, tall = 40 + r() * 84, lean = (r() - 0.5) * 58, w = 2.8 + r() * 2.2, l = 56 + r() * 32, h = 58 + r() * 34;
      for (const o of [-512, 0, 512]) {
        const g = ctx.createLinearGradient(0, 128, 0, 128 - tall);
        g.addColorStop(0, hsl(h, 26, l * 0.7)); g.addColorStop(1, hsl(h - 12, 34, l));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x + o - w, 128);
        ctx.quadraticCurveTo(x + o + lean * 0.2 - w * 0.7, 128 - tall * 0.6, x + o + lean, 128 - tall);
        ctx.quadraticCurveTo(x + o + lean * 0.3 + w, 128 - tall * 0.5, x + o + w, 128);
        ctx.fill();
      }
    }
    return toTexture(c, true, true);
  }),
  /** One conifer bough seen from above, stem along the vertical axis. */
  bough: () => once('bough', () => {
    const [c, ctx] = canvas(256);
    const r = rng(141);
    ctx.lineCap = 'round';
    const spray = (x0: number, y0: number, a: number, len: number, needle: number) => {
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
      ctx.strokeStyle = '#241c14'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      for (let k = 0; k < len / 2.1; k++) {
        const t = k / (len / 2.1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, n = needle * (1 - t * 0.55) * (0.7 + r() * 0.5);
        for (const s of [-1, 1]) {
          const b = a + s * (0.75 + r() * 0.35);
          ctx.strokeStyle = hsl(98 + r() * 46, 14 + r() * 12, 12 + r() * 15 + t * 7); ctx.lineWidth = 1.7;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(b) * n, y + Math.sin(b) * n); ctx.stroke();
        }
      }
    };
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) spray(128, 246 - i * 20, -Math.PI / 2 + s * (0.95 - i * 0.035), (112 - i * 8.6) * (0.85 + r() * 0.25), 17);
    spray(128, 250, -Math.PI / 2, 236, 20);
    return toTexture(c, true, false);
  }),
  /** A spray of small broad leaves, ragged at the edge. */
  leaves: () => once('leaves', () => {
    const [c, ctx] = canvas(256);
    const r = rng(161);
    ctx.strokeStyle = '#2a2016'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.4, l = 60 + r() * 45; ctx.beginPath(); ctx.moveTo(128, 128); ctx.quadraticCurveTo(128 + Math.cos(a + 0.3) * l * 0.5, 128 + Math.sin(a + 0.3) * l * 0.5, 128 + Math.cos(a) * l, 128 + Math.sin(a) * l); ctx.stroke(); }
    // Shaded leaves first, sunlit ones on top.
    for (let i = 0; i < 230; i++) {
      const d = Math.sqrt(r()) * 104, a = r() * 6.283, top = i / 230, s = 8.5 + r() * 6.5;
      ctx.save();
      ctx.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      ctx.rotate(a + (r() - 0.5) * 2);
      const h = 78 + r() * 34, l = 9 + top * 17 + r() * 7;
      ctx.fillStyle = hsl(h, 26 + r() * 14, l);
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(-s * 0.1, -s * 0.72, s, 0); ctx.quadraticCurveTo(-s * 0.1, s * 0.72, -s, 0); ctx.fill();
      ctx.strokeStyle = hsl(h - 8, 22, l * 1.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s * 0.8, 0); ctx.stroke();
      ctx.restore();
    }
    return toTexture(c, true, false);
  }),
  banner: () => once('banner', () => {
    const [c, ctx] = canvas(256, 512);
    const field = ctx.createLinearGradient(0, 0, 0, 512);
    field.addColorStop(0, '#6d1a20'); field.addColorStop(1, '#3f0d14');
    ctx.fillStyle = field;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(246, 0); ctx.lineTo(246, 400); ctx.lineTo(128, 504); ctx.lineTo(10, 400); ctx.fill();
    const r = rng(151);
    ctx.save(); ctx.clip();
    for (let i = 0; i < 9; i++) { const x = r() * 256, g = ctx.createLinearGradient(x - 24, 0, x + 24, 0); g.addColorStop(0, 'transparent'); g.addColorStop(0.5, `rgba(0,0,0,${0.2 + r() * 0.2})`); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(x - 24, 0, 48, 512); }
    ctx.restore();
    ctx.lineJoin = 'round';
    for (const [w, col] of [[13, '#7d5c26'], [7, '#c39a4c']] as const) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(24, 6); ctx.lineTo(24, 392); ctx.lineTo(128, 484); ctx.lineTo(232, 392); ctx.lineTo(232, 6); ctx.stroke(); }
    // The citadel's device: a blade before a gate tower.
    ctx.fillStyle = '#b98f45';
    ctx.fillRect(74, 210, 108, 118); for (let i = 0; i < 4; i++) ctx.fillRect(68 + i * 33, 184, 21, 28); ctx.fillRect(68, 206, 120, 12);
    ctx.fillStyle = '#4a1016'; ctx.beginPath(); ctx.arc(128, 276, 27, Math.PI, 0); ctx.lineTo(155, 328); ctx.lineTo(101, 328); ctx.fill();
    ctx.fillStyle = '#ead9ac'; ctx.strokeStyle = '#4a1016'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(128, 372); ctx.lineTo(114, 340); ctx.lineTo(117, 142); ctx.lineTo(139, 142); ctx.lineTo(142, 340); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.fillRect(92, 128, 72, 13); ctx.fillRect(121, 84, 14, 44); ctx.beginPath(); ctx.arc(128, 78, 13, 0, 7); ctx.fill();
    return toTexture(c, true, false);
  }),
};
