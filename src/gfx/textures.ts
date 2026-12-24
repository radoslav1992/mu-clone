import * as THREE from 'three';
import { pathDistance, rng, type Zone } from '../../shared/world';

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
function fbm(cells: number, seed: number, octaves = 4) {
  const n = Array.from({ length: octaves }, (_, i) => noise(cells * 2 ** i, seed + i * 17));
  return (u: number, v: number) => n.reduce((s, f, i) => s + f(u, v) * 0.5 ** (i + 1), 0) / (1 - 0.5 ** octaves);
}

/** Multiplies every pixel by a noise field, which turns flat fills into something hand-painted. */
function weather(ctx: Ctx, size: number, seed: number, amount: number, cells = 6) {
  const f = fbm(cells, seed, 5);
  const grain = rng(seed + 99);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const k = 1 + (f(x / size, y / size) - 0.5) * 2 * amount + (grain() - 0.5) * amount * 0.35;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Runs a draw call nine times so shapes crossing an edge wrap around. */
function wrapped(ctx: Ctx, size: number, draw: () => void) {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    ctx.save();
    ctx.translate(ox, oy);
    draw();
    ctx.restore();
  }
}

function stones(size: number, rows: number, cols: number, seed: number, mortar: string, hue: (r: () => number) => string, jitter = 0.18, round = 0.3) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);
  const r = rng(seed);
  const h = size / rows, w = size / cols;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + (row % 2) * 0.5) * w, y = row * h;
      const j = () => (r() - 0.5) * jitter * w;
      const gap = Math.max(2, size / 150);
      const pts = [[x + gap + j() * 0.4, y + gap + j() * 0.4], [x + w - gap + j() * 0.4, y + gap + j() * 0.4], [x + w - gap + j() * 0.4, y + h - gap + j() * 0.4], [x + gap + j() * 0.4, y + h - gap + j() * 0.4]];
      const fill = hue(r);
      const rad = Math.min(w, h) * round;
      wrapped(ctx, size, () => {
        const path = (ox: number, oy: number) => {
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % 4];
            if (i === 0) ctx.moveTo((ax + bx) / 2 + ox, (ay + by) / 2 + oy);
            const [nx, ny] = pts[(i + 2) % 4];
            ctx.arcTo(bx + ox, by + oy, (bx + nx) / 2 + ox, (by + ny) / 2 + oy, rad);
          }
          ctx.closePath();
        };
        path(0, size / 170);
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fill();
        path(0, 0);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.save();
        ctx.clip();
        const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
        g.addColorStop(0, 'rgba(255,245,225,.20)');
        g.addColorStop(0.35, 'rgba(255,245,225,0)');
        g.addColorStop(1, 'rgba(0,0,0,.38)');
        ctx.fillStyle = g;
        ctx.fillRect(x - w, y - h, w * 3, h * 3);
        ctx.restore();
      });
    }
  }
  return [c, ctx] as const;
}

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

const cache = new Map<string, THREE.Texture>();
const once = (key: string, make: () => THREE.Texture) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};

export const tex = {
  cobble: () => once('cobble', () => {
    const [c, ctx] = stones(512, 9, 7, 11, '#17140f', (r) => hsl(28 + r() * 14, 9 + r() * 6, 30 + r() * 14), 0.22, 0.34);
    weather(ctx, 512, 5, 0.42);
    return toTexture(c);
  }),
  flag: () => once('flag', () => {
    const [c, ctx] = stones(512, 4, 3, 23, '#1a1611', (r) => hsl(32 + r() * 10, 10 + r() * 6, 38 + r() * 10), 0.08, 0.1);
    weather(ctx, 512, 8, 0.45);
    return toTexture(c);
  }),
  brick: () => once('brick', () => {
    const [c, ctx] = stones(256, 6, 3, 31, '#14110e', (r) => hsl(24 + r() * 14, 8, 30 + r() * 11), 0.06, 0.1);
    weather(ctx, 256, 13, 0.5);
    return toTexture(c);
  }),
  roof: () => once('roof', () => {
    const [c, ctx] = stones(256, 9, 7, 41, '#0c0a0c', (r) => hsl(352 + r() * 14, 20 + r() * 8, 21 + r() * 8), 0.05, 0.45);
    weather(ctx, 256, 21, 0.4);
    return toTexture(c);
  }),
  ash: () => once('ash', () => {
    const [c, ctx] = canvas(512);
    ctx.fillStyle = '#3a3a2e';
    ctx.fillRect(0, 0, 512, 512);
    const r = rng(71);
    weather(ctx, 512, 72, 0.55, 5);
    for (let i = 0; i < 5200; i++) {
      const x = r() * 512, y = r() * 512, l = 4 + r() * 9, a = -1.57 + (r() - 0.5) * 1.5;
      const s = r() < 0.16 ? hsl(28, 24, 34 + r() * 12) : hsl(66 + r() * 34, 12 + r() * 12, 15 + r() * 19);
      ctx.strokeStyle = s;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 0.8 + r();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    return toTexture(c);
  }),
  dirt: () => once('dirt', () => {
    const [c, ctx] = canvas(512);
    ctx.fillStyle = '#5a4b38';
    ctx.fillRect(0, 0, 512, 512);
    weather(ctx, 512, 81, 0.5, 7);
    const r = rng(82);
    for (let i = 0; i < 520; i++) {
      const x = r() * 512, y = r() * 512, s = 1 + r() * r() * 7;
      wrapped(ctx, 512, () => {
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.beginPath(); ctx.ellipse(x + 1, y + 1.6, s, s * 0.75, 0, 0, 7); ctx.fill();
        ctx.fillStyle = hsl(30, 12, 30 + r() * 4);
        ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.75, 0, 0, 7); ctx.fill();
      });
    }
    return toTexture(c);
  }),
  crimson: () => once('crimson', () => {
    const [c, ctx] = stones(512, 5, 5, 51, '#5a0f0c', (r) => hsl(350 + r() * 14, 16 + r() * 8, 15 + r() * 7), 0.2, 0.12);
    weather(ctx, 512, 52, 0.5);
    return toTexture(c);
  }),
  wood: () => once('wood', () => {
    const [c, ctx] = canvas(256);
    const r = rng(91);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = hsl(26 + r() * 8, 26, 19 + r() * 9);
      ctx.fillRect(i * 32, 0, 32, 256);
      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = `rgba(0,0,0,${0.1 + r() * 0.22})`;
        ctx.beginPath();
        const x = i * 32 + r() * 32;
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + r() * 6 - 3, 80, x + r() * 6 - 3, 170, x, 256);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,.75)';
      ctx.fillRect(i * 32, 0, 2, 256);
    }
    weather(ctx, 256, 92, 0.35);
    return toTexture(c);
  }),
  /** Neutral grime multiplied over vertex colours on every model. */
  grime: () => once('grime', () => {
    const [c, ctx] = canvas(256);
    ctx.fillStyle = '#d2d2d2';
    ctx.fillRect(0, 0, 256, 256);
    weather(ctx, 256, 101, 0.42, 5);
    const r = rng(103);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.2)';
      ctx.lineWidth = 0.6 + r();
      const x = r() * 256, y = r() * 256, a = r() * 6.28, l = 6 + r() * 26;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    return toTexture(c);
  }),
  bark: () => once('bark', () => {
    const [c, ctx] = canvas(256);
    ctx.fillStyle = '#3b332c';
    ctx.fillRect(0, 0, 256, 256);
    const r = rng(111);
    for (let i = 0; i < 260; i++) {
      const x = r() * 256, y = r() * 256, h = 20 + r() * 60;
      wrapped(ctx, 256, () => {
        ctx.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,.35)' : 'rgba(150,135,115,.16)';
        ctx.lineWidth = 1 + r() * 2.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + r() * 10 - 5, y + h / 2, x, y + h); ctx.stroke();
      });
    }
    return toTexture(c);
  }),
  grass: () => once('grass', () => {
    const [c, ctx] = canvas(128);
    const r = rng(121);
    for (let i = 0; i < 34; i++) {
      const x = 14 + r() * 100, h = 40 + r() * 80, lean = (r() - 0.5) * 46;
      const g = ctx.createLinearGradient(0, 128, 0, 128 - h);
      g.addColorStop(0, hsl(60, 14, 12));
      g.addColorStop(1, hsl(48 + r() * 30, 18 + r() * 12, 32 + r() * 14));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 3, 128);
      ctx.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h);
      ctx.quadraticCurveTo(x + lean * 0.3 + 3, 128 - h * 0.55, x + 3, 128);
      ctx.fill();
    }
    return toTexture(c, true, false);
  }),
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
  banner: () => once('banner', () => {
    const [c, ctx] = canvas(128, 256);
    ctx.fillStyle = '#5c1820';
    ctx.beginPath();
    ctx.moveTo(6, 0); ctx.lineTo(122, 0); ctx.lineTo(122, 200); ctx.lineTo(64, 252); ctx.lineTo(6, 200); ctx.fill();
    ctx.strokeStyle = '#a8823e';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#c79a4a';
    ctx.beginPath();
    ctx.moveTo(64, 50); ctx.lineTo(78, 96); ctx.lineTo(70, 100); ctx.lineTo(70, 168); ctx.lineTo(64, 182); ctx.lineTo(58, 168); ctx.lineTo(58, 100); ctx.lineTo(50, 96); ctx.fill();
    ctx.fillRect(36, 98, 56, 7);
    return toTexture(c, true, false);
  }),
};

/** Red: worn path. Green: large-scale brightness. Sampled once per zone over its whole extent. */
export function groundMask(zone: Zone) {
  const size = 256;
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  const n = fbm(7, zone.id.length * 13, 4);
  const extent = zone.half * 2 + 40;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const wx = ((x + 0.5) / size - 0.5) * extent, wz = ((y + 0.5) / size - 0.5) * extent;
      let p = 1 - Math.min(1, Math.max(0, (pathDistance(zone, wx, wz) - 1.2) / 2.6));
      if (zone.id === 'haven') p = Math.max(p, 1 - Math.min(1, Math.max(0, (Math.hypot(wx, wz) - 7.5) / 1.2)));
      for (const camp of zone.camps) p = Math.max(p, 0.75 - Math.min(1, Math.hypot(wx - camp.x, wz - camp.z) / (camp.r * 1.3)));
      img.data[i] = p * 255;
      img.data[i + 1] = n(x / size, y / size) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = toTexture(c, false, false);
  return { mask: t, extent };
}
