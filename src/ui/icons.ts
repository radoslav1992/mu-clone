import { ASTRAL_BY_SKU, ITEMS } from '../../shared/data';
import { relicInBag, relicPicture } from '../gfx/relics';
import { fbm } from '../gfx/textures';

const S = 96;
type C = CanvasRenderingContext2D;
const cache = new Map<string, string>();

const mix = (hex: string, to: number, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (s: number) => Math.round(((n >> s) & 255) * (1 - k) + to * k);
  return `rgb(${f(16)},${f(8)},${f(0)})`;
};
const light = (h: string, k = 0.45) => mix(h, 255, k);
const dark = (h: string, k = 0.55) => mix(h, 0, k);

function shape(c: C, d: string, color: string, o: { line?: number; a?: [number, number]; b?: [number, number]; hi?: number; lo?: number } = {}) {
  const p = new Path2D(d), [x0, y0] = o.a ?? [20, 10], [x1, y1] = o.b ?? [76, 86];
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, light(color, o.hi ?? 0.5));
  g.addColorStop(0.45, color);
  g.addColorStop(1, dark(color, o.lo ?? 0.6));
  c.fillStyle = g;
  c.fill(p);
  c.lineWidth = o.line ?? 3;
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(8,6,8,.9)';
  c.stroke(p);
}
function line(c: C, d: string, color: string, w: number, glow = 0) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = w;
  c.strokeStyle = color;
  if (glow) { c.shadowColor = color; c.shadowBlur = glow; }
  c.stroke(new Path2D(d));
  c.restore();
}
function halo(c: C, x: number, y: number, r: number, color: string, a = 0.7) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.save();
  c.globalAlpha = a;
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  c.restore();
}
/** Dark enamel tile with a coloured glow, the backing for every skill. */
function tile(c: C, color: string) {
  const g = c.createRadialGradient(48, 40, 6, 48, 48, 66);
  g.addColorStop(0, dark(color, 0.45));
  g.addColorStop(1, '#0d0a10');
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
}
function flask(c: C, color: string) {
  shape(c, 'M38 14h20v8h-3v14c12 4 21 14 21 27 0 14-12 23-28 23S20 77 20 63c0-13 9-23 21-27V22h-3z', '#8f9aa5', { hi: 0.7, lo: 0.7 });
  c.save();
  c.clip(new Path2D('M43 40c-11 4-18 12-18 23 0 11 10 18 23 18s23-7 23-18c0-11-7-19-18-23z'));
  const g = c.createLinearGradient(0, 48, 0, 84);
  g.addColorStop(0, light(color, 0.35));
  g.addColorStop(1, dark(color, 0.4));
  c.fillStyle = g;
  c.fillRect(0, 52, S, 40);
  c.fillStyle = light(color, 0.6);
  c.beginPath(); c.ellipse(48, 52, 22, 4, 0, 0, 7); c.fill();
  c.restore();
  shape(c, 'M39 8h18v8H39z', '#7a5230', { line: 2.5 });
  line(c, 'M30 58c1-6 5-10 9-12', 'rgba(255,255,255,.75)', 3.5);
}
/** The sign on a ranger's songs. */
function lyre(c: C, color: string) {
  line(c, 'M34 26C22 44 30 60 42 62h12c12-2 20-18 8-36M30 34h36M42 34v28M48 34v28M54 34v28M40 70h16', color, 4, 8);
}
const SKILL: Record<string, (c: C) => void> = {
  spin(c) {
    tile(c, '#ffb060');
    line(c, 'M20 60C10 34 32 14 56 18 78 22 86 44 76 60', '#ffd9a0', 9, 14);
    line(c, 'M76 60C66 82 36 84 24 70', '#ff9a4a', 5, 10);
    shape(c, 'M68 56l20 0-13 17z', '#ffe9c8');
    c.save(); c.translate(48, 48); c.rotate(-0.7); shape(c, 'M-4 -26 0 -32 4 -26V10H-4z', '#dfe4ee', { line: 2, a: [-4, 0], b: [4, 0] }); shape(c, 'M-11 10h22v5h-22z', '#b8904a', { line: 2 }); c.restore();
  },
  slam(c) {
    tile(c, '#ff6a2a');
    line(c, 'M48 62 20 86M48 62 34 90M48 62 64 90M48 62 82 84M48 62 90 66M48 62 6 68', '#ff8a3a', 4, 12);
    halo(c, 48, 62, 32, '#ffca7a');
    shape(c, 'M34 12h28v26l6 6-12 18H40L28 44l6-6z', '#a8a2a8');
    line(c, 'M41 14v22M48 14v22M55 14v22', '#3a363c', 2.5);
  },
  rage(c) {
    tile(c, '#ff3a1a');
    halo(c, 48, 56, 44, '#ff4a1a', 0.8);
    shape(c, 'M48 8c4 18 26 24 26 50 0 18-12 30-26 30S22 76 22 58c0-14 8-20 10-32 6 4 8 10 8 16 6-8 10-18 8-34z', '#ff5a2a', { a: [48, 88], b: [48, 8], hi: 0.6 });
    shape(c, 'M48 44c2 10 13 14 13 27 0 9-6 15-13 15s-13-6-13-15c0-9 9-14 13-27z', '#ffd27a', { line: 0.1 });
  },
  vortex(c) {
    tile(c, '#8a3cff');
    halo(c, 48, 48, 46, '#7a2cff', 0.8);
    for (let k = 0; k < 3; k++) {
      let d = '';
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.2 + (k * 6.283) / 3, r = 4 + i * 1.45;
        d += `${i ? 'L' : 'M'}${48 + Math.cos(a) * r} ${48 + Math.sin(a) * r}`;
      }
      line(c, d, k ? '#c08aff' : '#efe0ff', 5 - k, 12);
    }
    c.fillStyle = '#0a0410'; c.beginPath(); c.arc(48, 48, 8, 0, 7); c.fill();
  },
  bolt(c) {
    tile(c, '#5aa0ff');
    halo(c, 48, 48, 44, '#4a90ff', 0.6);
    shape(c, 'M58 6 22 54h20L34 90 76 38H54z', '#a8d4ff', { hi: 0.8, lo: 0.2 });
    line(c, 'M20 24l8 8-4 8M80 60l-8 8 6 10', '#8ac4ff', 2.5, 10);
  },
  shield(c) {
    tile(c, '#4a6aff');
    halo(c, 48, 46, 44, '#4a6aff', 0.8);
    shape(c, 'M48 10 80 22c0 32-10 52-32 64C26 74 16 54 16 22z', '#5a7aff', { hi: 0.6 });
    line(c, 'M48 24v48M30 42h36', '#d8e4ff', 5, 10);
  },
  triple(c) {
    tile(c, '#8ac04a');
    for (const [a, l] of [[-0.42, 0], [0.42, 0], [0, 1]]) {
      c.save(); c.translate(48, 88); c.rotate(a); c.translate(-48, -88);
      line(c, 'M48 78V24', l ? '#fff3c8' : '#d8c890', 4, l ? 10 : 4);
      shape(c, 'M48 8l9 20H39z', '#d8ffa0', { line: 2 });
      line(c, 'M42 76l6-6 6 6M42 84l6-6 6 6', '#a8e06a', 3);
      c.restore();
    }
  },
  frost(c) {
    tile(c, '#5ac8ff');
    halo(c, 52, 44, 44, '#4ab8ff', 0.6);
    line(c, 'M14 82 62 34', '#dff4ff', 5, 10);
    shape(c, 'M86 10 78 46 66 38 50 38 46 22z', '#9ae4ff', { hi: 0.8, lo: 0.3 });
    line(c, 'M24 22v24M14 28l20 12M34 28 14 40', '#c8f0ff', 3, 8);
    line(c, 'M72 62v20M63 67l18 10M81 67 63 77', '#c8f0ff', 3, 8);
  },
  lunge(c) {
    tile(c, '#ffb060');
    line(c, 'M8 78 44 52M14 90 50 62M6 62 34 46', '#ffb060', 4, 10);
    c.save(); c.translate(56, 42); c.rotate(0.86); shape(c, 'M-7 -40 0 -52 7 -40V14H-7z', '#e4e8f0', { line: 2, a: [-7, 0], b: [7, 0] }); shape(c, 'M-15 14h30v6h-30z', '#b8904a', { line: 2 }); shape(c, 'M-4 20h8v16h-8z', '#5a3a26', { line: 2 }); c.restore();
    halo(c, 84, 14, 22, '#fff0c8', 0.9);
  },
  cleave(c) {
    tile(c, '#ff5a2a');
    halo(c, 48, 62, 46, '#ff5a2a', 0.5);
    shape(c, 'M6 58C14 14 82 14 90 58 76 38 20 38 6 58z', '#ff8a4a', { hi: 0.8, lo: 0.1, a: [48, 20], b: [48, 60] });
    line(c, 'M14 72C24 44 72 44 82 72', '#ffb080', 4, 12);
    line(c, 'M26 82C32 64 64 64 70 82', '#ff7a4a', 3, 10);
  },
  vigor(c) {
    tile(c, '#ffa030');
    halo(c, 48, 48, 48, '#ff9a2a', 0.6);
    shape(c, 'M48 80C22 62 14 48 20 34c6-12 21-13 28 0 7-13 22-12 28 0 6 14-2 28-28 46z', '#c8342a', { hi: 0.5 });
    line(c, 'M48 74C28 60 22 48 26 38M20 34c6-12 21-13 28 0 7-13 22-12 28 0', '#ffc86a', 4, 8);
    shape(c, 'M48 4l12 16h-7v14h-10V20h-7z', '#ffd98a', { line: 2 });
  },
  fang(c) {
    tile(c, '#e8b84a');
    line(c, 'M20 86C14 48 34 18 70 10', '#fff0b8', 10, 16);
    line(c, 'M34 88C30 60 46 34 74 26', '#e8a83a', 5, 10);
    shape(c, 'M62 2l28 4-18 22z', '#fff6d8', { line: 2 });
    line(c, 'M52 88V70M66 86V60M80 88V72', '#ffe08a', 4, 8);
  },
  thrust(c) {
    tile(c, '#ff2a2a');
    halo(c, 66, 48, 40, '#ff2a2a', 0.8);
    c.save(); c.translate(46, 48); c.rotate(Math.PI / 2); shape(c, 'M-6 -34 0 -46 6 -34V22H-6z', '#e4e8f0', { line: 2, a: [-6, 0], b: [6, 0] }); shape(c, 'M-15 22h30v6h-30z', '#b8904a', { line: 2 }); c.restore();
    line(c, 'M68 48 90 26M68 48l24-6M68 48l24 10M68 48 86 72M68 48 72 80M68 48 74 16', '#ff8a7a', 3.5, 10);
    line(c, 'M4 38h22M4 58h22', '#ff9a8a', 3, 6);
  },
  quake(c) {
    tile(c, '#ff7a1a');
    halo(c, 48, 60, 48, '#ff6a1a', 0.7);
    shape(c, 'M8 78 22 40l10 38z', '#6a5648', { lo: 0.4 }); shape(c, 'M28 82 46 18l18 64z', '#8a7058', { lo: 0.4 }); shape(c, 'M60 80 76 34l14 46z', '#6a5648', { lo: 0.4 });
    line(c, 'M4 84 24 76 36 88 52 74 66 88 78 76 92 86', '#ffc06a', 5, 14);
    line(c, 'M46 30l4 18-6 12 6 12M22 52l4 14M76 46l2 18', '#ff8a2a', 3, 8);
  },
  winter(c) {
    tile(c, '#5ab8ff');
    halo(c, 48, 60, 48, '#5ac0ff', 0.6);
    for (const [x, y, k, a] of [[26, 84, 0.7, -0.32], [70, 84, 0.75, 0.34], [48, 88, 1.1, 0]]) { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); shape(c, 'M-13 0-15-42 0-70 13-44 12 0z', '#8ad4ff', { hi: 0.8, lo: 0.3, a: [-14, -40], b: [14, -30] }); line(c, 'M-4 -2-5-42 0-68', 'rgba(255,255,255,.8)', 2); c.restore(); }
    line(c, 'M14 20v18M6 24l16 10M22 24 6 34', '#d8f2ff', 2.6, 8);
  },
  wave(c) {
    tile(c, '#3ac8f0');
    for (const [x, w, col] of [[20, 5, '#2a8ab0'], [38, 7, '#4ac0e8'], [58, 11, '#c8f6ff']] as const) line(c, `M${x} 10C${x + 26} 30 ${x + 26} 66 ${x} 86`, col, w, 14);
    halo(c, 78, 48, 26, '#c8f6ff', 0.6);
  },
  venom(c) {
    tile(c, '#6ac02a');
    halo(c, 48, 56, 48, '#7ae03a', 0.55);
    for (const [x, y, r] of [[30, 66, 20], [66, 66, 20], [48, 52, 24], [48, 72, 18]]) { c.fillStyle = 'rgba(96,170,40,.55)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    shape(c, 'M48 18c16 0 25 10 25 23 0 9-5 15-10 18v11H33V59c-5-3-10-9-10-18 0-13 9-23 25-23z', '#dff0b0', { lo: 0.4 });
    c.fillStyle = '#24380c'; c.beginPath(); c.ellipse(38, 44, 7, 8, 0.2, 0, 7); c.ellipse(58, 44, 7, 8, -0.2, 0, 7); c.fill();
    line(c, 'M42 62v8M48 62v8M54 62v8M48 52v4', '#24380c', 3);
  },
  blink(c) {
    tile(c, '#9a5aff');
    halo(c, 30, 60, 26, '#8a4aff', 0.6); halo(c, 68, 34, 34, '#d0a8ff', 0.9);
    line(c, 'M30 78V44', '#7a4ac0', 9, 8); c.fillStyle = '#7a4ac0'; c.beginPath(); c.arc(30, 34, 8, 0, 7); c.fill();
    line(c, 'M68 62V26', '#f0e2ff', 11, 14); c.fillStyle = '#f0e2ff'; c.beginPath(); c.arc(68, 14, 9, 0, 7); c.fill();
    line(c, 'M36 52C44 40 50 36 58 36', '#c89aff', 3.5, 10);
    line(c, 'M14 86h32M52 72h32', '#b080ff', 3, 10);
  },
  meteor(c) {
    tile(c, '#ff6a1a');
    line(c, 'M6 8 50 52M24 4 58 40M4 28 42 62', '#ff9a4a', 7, 14);
    halo(c, 62, 62, 40, '#ffb050', 0.9);
    shape(c, 'M62 38c14 0 24 10 24 24S76 86 62 86 38 76 38 62s10-24 24-24z', '#7a3a1e', { lo: 0.4 });
    line(c, 'M50 54l12 8-4 12M70 48l-4 12 12 8', '#ffc05a', 3.5, 10);
  },
  spirits(c) {
    tile(c, '#3ad8a8');
    halo(c, 48, 48, 48, '#4af0c0', 0.5);
    for (const [x, y, a, k] of [[36, 30, -0.5, 1], [66, 44, 0.7, 0.8], [38, 68, 0.2, 0.72]]) {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k);
      shape(c, 'M0 -18c12 0 18 8 18 18 0 14-4 24-10 34-3-6-5-6-8 0-3-6-5-6-8 0C-14 24-18 14-18 0c0-10 6-18 18-18z', '#a8ffe4', { hi: 0.8, lo: 0.4, line: 2 });
      c.fillStyle = '#08241c'; c.beginPath(); c.ellipse(-6, -3, 4, 5, 0, 0, 7); c.ellipse(7, -3, 4, 5, 0, 0, 7); c.ellipse(0, 9, 4, 6, 0, 0, 7); c.fill();
      c.restore();
    }
  },
  inferno(c) {
    tile(c, '#ff4a12');
    halo(c, 48, 60, 50, '#ff4a12', 0.8);
    for (let i = 0; i < 7; i++) { const x = 10 + i * 12.6, y = 74 - Math.sin((i / 6) * Math.PI) * -10, k = 0.62 + (i % 2) * 0.3; c.save(); c.translate(x, y); c.scale(k, k); shape(c, 'M0 -52c6 16 18 22 16 38C15-4 9 2 0 2s-15-6-16-16c-1-14 8-18 9-28 3 3 5 6 5 10 3-6 4-12 2-20z', i % 2 ? '#ffa03a' : '#ff5a1a', { a: [0, 0], b: [0, -50], hi: 0.7, line: 2 }); c.restore(); }
    line(c, 'M6 84c18 9 66 9 84 0', '#ffd27a', 5, 14);
  },
  blizzard(c) {
    tile(c, '#7ac0ff');
    halo(c, 48, 40, 48, '#8ad0ff', 0.55);
    line(c, 'M48 8v56M24 22l48 28M72 22 24 50M48 20l-8-8M48 20l8-8M48 52l-8 8M48 52l8 8M34 28l-11 2M34 28l-3-10M62 28l11 2M62 28l3-10M34 44l-11-2M34 44l-3 10M62 44l11-2M62 44l3 10', '#eafaff', 4, 10);
    for (const [x, y] of [[18, 66], [42, 72], [68, 68]]) shape(c, `M${x} ${y}l9 3-1 20-5 -4z`, '#a8e0ff', { line: 2 });
  },
  pierce(c) {
    tile(c, '#e8c04a');
    line(c, 'M4 48h70', '#fff2b8', 6, 14);
    shape(c, 'M94 48 68 34l6 14-6 14z', '#fff6d0', { line: 2 });
    for (const [x, r] of [[24, 13], [44, 18], [60, 12]]) { c.save(); c.translate(x, 48); c.scale(0.42, 1); c.beginPath(); c.arc(0, 0, r * 1.5, 0, 7); c.lineWidth = 4; c.strokeStyle = '#ffd24a'; c.shadowColor = '#ffd24a'; c.shadowBlur = 8; c.stroke(); c.restore(); }
  },
  ward(c) {
    tile(c, '#4a90ff');
    halo(c, 48, 44, 46, '#4a90ff', 0.7);
    shape(c, 'M48 8 78 18c0 34-9 54-30 68C27 72 18 52 18 18z', '#3a6ac0', { hi: 0.5 });
    lyre(c, '#e8f2ff');
  },
  might(c) {
    tile(c, '#ff6a3a');
    halo(c, 48, 44, 46, '#ff5a2a', 0.7);
    for (const a of [-0.72, 0.72]) { c.save(); c.translate(48, 52); c.rotate(a); shape(c, 'M-5 -40 0 -50 5 -40V22H-5z', '#cfd4de', { line: 2, a: [-5, 0], b: [5, 0] }); shape(c, 'M-12 22h24v5h-24z', '#b8904a', { line: 2 }); c.restore(); }
    lyre(c, '#ffe2c0');
  },
  call(c) {
    tile(c, '#7aa8c8');
    halo(c, 48, 46, 46, '#b8e0ff', 0.55);
    shape(c, 'M20 8 36 28h24L76 8l4 34c0 10-6 16-12 22L58 86H38L28 64c-6-6-12-12-12-22z', '#b4c4d0', { lo: 0.55 });
    shape(c, 'M38 58h20l-4 16h-12z', '#e4ecf2', { line: 2 }); shape(c, 'M42 58h12l-6 8z', '#1a1a22', { line: 1 });
    line(c, 'M28 40l12 6M68 40l-12 6', '#1a1a22', 4);
    line(c, 'M34 46h.1M62 46h.1', '#8ae8ff', 7, 12);
  },
  rain(c) {
    tile(c, '#8ac83a');
    for (const [x, y, l] of [[22, 6, 44], [44, 16, 50], [68, 4, 46], [84, 28, 34], [32, 46, 36]]) { line(c, `M${x} ${y}L${x - 10} ${y + l}`, '#e8ffc0', 3.5, 8); c.save(); c.translate(x - 10, y + l); c.rotate(0.22); shape(c, 'M0 12-7-4h14z', '#c8f08a', { line: 2 }); line(c, `M-5 ${-l}l5 6 5-6`, '#8ac84a', 3); c.restore(); }
    line(c, 'M10 88c20-6 56-6 76 0', '#b8f07a', 3, 10);
  },
  fan(c) {
    tile(c, '#ffc02a');
    halo(c, 48, 84, 50, '#ffb02a', 0.6);
    for (const a of [-0.9, -0.45, 0.45, 0.9, 0]) { c.save(); c.translate(48, 92); c.rotate(a); line(c, 'M0 -16V-66', a ? '#e8c06a' : '#fff6d0', 3.5, a ? 5 : 12); shape(c, 'M0 -84l7 18H-7z', a ? '#ffd86a' : '#fff6d0', { line: 2 }); c.restore(); }
  },
  moonfall(c) {
    tile(c, '#8aa0e0');
    halo(c, 50, 34, 40, '#dce8ff', 0.7);
    shape(c, 'M62 6C36 6 20 24 22 46s22 34 40 28C46 70 38 58 38 42S46 12 62 6z', '#e8eeff', { hi: 0.8, lo: 0.25 });
    line(c, 'M84 10 46 74', '#ffffff', 4, 14);
    shape(c, 'M38 88 42 66 56 76z', '#dce8ff', { line: 2 });
    line(c, 'M20 78v12M14 84h12M76 50v12M70 56h12', '#dce8ff', 2.6, 8);
  },
  heal(c) {
    tile(c, '#3ad07a');
    halo(c, 48, 48, 46, '#3aff8a', 0.55);
    shape(c, 'M48 82C20 62 12 46 18 32c6-12 22-14 30 0 8-14 24-12 30 0 6 14-2 30-30 50z', '#4ae08a', { hi: 0.7 });
    line(c, 'M48 36v24M36 48h24', '#f0fff4', 7, 8);
  },
};

// Skills that came with the second class and the Riftblade.
Object.assign(SKILL, {
  tempest(c) {
    tile(c, '#ffa83a');
    halo(c, 48, 50, 48, '#ffb04a', 0.6);
    for (const [y, r, w] of [[80, 13, 5], [64, 22, 6], [46, 31, 7], [26, 38, 8]]) line(c, `M${48 - r} ${y}C${48 - r} ${y + r * 0.42} ${48 + r} ${y + r * 0.42} ${48 + r} ${y - 2}`, y > 60 ? '#ffb85a' : '#ffe2b0', w, 10);
    c.save(); c.translate(48, 44); c.rotate(0.35); shape(c, 'M-5 -30 0 -40 5 -30V16H-5z', '#e4e8f0', { line: 2, a: [-5, 0], b: [5, 0] }); shape(c, 'M-14 16h28v6h-28zM-3 22h6v13h-6z', '#c89a4a', { line: 2 }); c.restore();
  },
  nova(c) {
    tile(c, '#5a7cff');
    halo(c, 48, 48, 50, '#7c9cff', 0.9);
    line(c, 'M48 8a40 40 0 1 0 .01 0', '#8aa8ff', 3, 10);
    line(c, 'M20 20l10 10M76 20 66 30M20 76l10-10M76 76 66 66', '#c4d6ff', 3.5, 8);
    shape(c, 'M48 4 55 38 92 48 55 58 48 92 41 58 4 48 41 38z', '#dbe6ff', { hi: 0.9, lo: 0.35, line: 2 });
    halo(c, 48, 48, 18, '#ffffff', 1);
  },
  flock(c) {
    tile(c, '#8ad0f0');
    halo(c, 52, 40, 44, '#c4ecff', 0.55);
    for (const [x, y, k, a] of [[60, 30, 1, -0.35], [30, 46, 0.72, -0.2], [66, 68, 0.62, -0.3]]) {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k);
      shape(c, 'M26 -4 14 -6C6 -8 0 -4 -4 2L-28 4l12 5-6 7 14-4C2 14 12 8 14 -1z', '#eaf8ff', { hi: 0.8, lo: 0.25, line: 2.5 });
      shape(c, 'M4 -4C0 -20 -12 -26 -28 -26c6 6 8 12 10 18 4 8 10 12 16 12z', '#d6f0ff', { hi: 0.8, lo: 0.3, line: 2.5 });
      c.restore();
    }
  },
  rend(c) {
    tile(c, '#2ac8b0');
    halo(c, 40, 56, 48, '#4af0d0', 0.6);
    line(c, 'M14 26C44 12 82 30 86 78', '#4af0d0', 11, 16);
    line(c, 'M14 26C44 12 82 30 86 78', '#e8fffa', 4);
    line(c, 'M18 46C40 38 62 52 64 84', '#2aa898', 6, 10);
    c.save(); c.translate(30, 66); c.rotate(0.72); shape(c, 'M-5 -34 0 -44 5 -34V10H-5z', '#dfe8ee', { line: 2, a: [-5, 0], b: [5, 0] }); shape(c, 'M-13 10h26v5h-26zM-3 15h6v12h-6z', '#a8874a', { line: 2 }); c.restore();
  },
  brand(c) {
    tile(c, '#ff6a2a');
    halo(c, 48, 46, 46, '#ff6a2a', 0.75);
    shape(c, 'M48 6c4 16 24 20 24 44 0 8-3 14-7 19H31c-4-5-7-11-7-19 0-12 7-17 9-28 5 3 7 8 7 13 5-8 9-16 8-29z', '#ff6a2a', { a: [48, 70], b: [48, 6], hi: 0.55 });
    line(c, 'M48 30v30M36 40h24M40 60l8-8 8 8', '#fff0c0', 5, 10);
    shape(c, 'M45 66h6v26h-6zM36 66h24v6H36z', '#8f8a90', { line: 2 });
  },
} satisfies Record<string, (c: C) => void>);

const MISC: Record<string, (c: C) => void> = {
  hp: (c) => flask(c, '#d8302a'),
  mp: (c) => flask(c, '#2f6ae0'),
  gold(c) {
    for (const [x, y] of [[34, 66], [60, 68], [48, 48]]) {
      c.fillStyle = '#4a3208'; c.beginPath(); c.ellipse(x, y + 6, 22, 13, 0, 0, 7); c.fill();
      const g = c.createLinearGradient(x - 20, y - 12, x + 20, y + 12);
      g.addColorStop(0, '#fff0a8'); g.addColorStop(0.5, '#e8b030'); g.addColorStop(1, '#8a5a10');
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, 22, 13, 0, 0, 7); c.fill();
      c.strokeStyle = '#6a4408'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.ellipse(x, y, 13, 7, 0, 0, 7); c.stroke();
    }
  },
  shard(c) {
    halo(c, 48, 48, 46, '#5ac8d8', 0.6);
    shape(c, 'M50 4 66 34 56 90 38 62 34 26z', '#7fdce8', { hi: 0.8 });
    line(c, 'M50 4 48 40 56 90M34 26l14 14 18-6', 'rgba(255,255,255,.65)', 1.8);
    shape(c, 'M22 40 32 56 28 82 16 66z', '#5ab4d0', { hi: 0.6, line: 2 });
    shape(c, 'M74 42 84 60 74 82 66 62z', '#5ab4d0', { hi: 0.6, line: 2 });
  },
  forge_charm(c) {
    halo(c, 48, 48, 44, '#ffb347', 0.6);
    line(c, 'M34 30C30 8 66 8 62 30', '#b89048', 4);
    shape(c, 'M48 24 74 36v18c0 16-12 26-26 34C34 80 22 70 22 54V36z', '#c88a3a');
    shape(c, 'M34 46h28v8l-9 4v8h7v6H36v-6h7v-8l-9-4z', '#2a1c14', { line: 1.5 });
  },
  vip_7d(c) {
    shape(c, 'M30 54 20 92l16-8 10 10 6-32zM66 54l10 38-16-8-10 10-6-32z', '#7a1f26');
    halo(c, 48, 40, 40, '#ffd76a', 0.5);
    let d = '';
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, r = i % 2 ? 26 : 32; d += `${i ? 'L' : 'M'}${48 + Math.cos(a) * r} ${40 + Math.sin(a) * r}`; }
    shape(c, `${d}z`, '#e0b040');
    shape(c, 'M30 48V30l9 8 9-14 9 14 9-8v18z', '#fff0b8', { line: 2 });
  },
  imp_pet(c) {
    halo(c, 48, 52, 44, '#ff5a3a', 0.45);
    shape(c, 'M30 52C10 40 4 54 4 66c8-6 16-2 24 2zM66 52c20-12 26 2 26 14-8-6-16-2-24 2z', '#8a2420');
    shape(c, 'M30 32 22 10c12 2 16 8 18 14zM66 32l8-22c-12 2-16 8-18 14z', '#d8c0a0');
    shape(c, 'M48 22c18 0 26 12 26 28 0 18-12 32-26 32S22 68 22 50c0-16 8-28 26-28z', '#d8443a');
    c.fillStyle = '#ffe46a';
    c.beginPath(); c.ellipse(38, 46, 7, 8, 0.2, 0, 7); c.ellipse(58, 46, 7, 8, -0.2, 0, 7); c.fill();
    c.fillStyle = '#180808'; c.fillRect(37, 41, 3, 11); c.fillRect(57, 41, 3, 11);
    line(c, 'M36 64c8 6 16 6 24 0', '#3a0a0a', 3.5);
    shape(c, 'M41 66l3 7 3-6zM49 67l3 6 3-7z', '#fff', { line: 1 });
  },
  bag_scroll(c) {
    shape(c, 'M24 22h48v52H24z', '#d8c39a');
    line(c, 'M34 36h28M34 46h28M34 56h18', '#7a5a34', 3);
    shape(c, 'M16 14h64v12H16zM16 70h64v12H16z', '#b8915a');
    shape(c, 'M60 52l12 0 0 0 8 10-14 16-14-16z', '#7a1f26', { line: 2 });
  },
  bag(c) {
    shape(c, 'M34 30C26 40 12 56 16 72c4 14 60 14 64 0 4-16-10-32-18-42z', '#8a5e3a');
    shape(c, 'M32 18l8 6 8-8 8 8 8-6-2 14H34z', '#a8764a');
    line(c, 'M32 32h32', '#e0b060', 5);
  },

  menu(c) { for (const y of [28, 48, 68]) { line(c, `M22 ${y}h52`, '#0c090c', 12); line(c, `M22 ${y}h52`, '#c8b890', 7); } },

  loot(c) {
    shape(c, 'M16 44h64v36H16z', '#7a5230');
    shape(c, 'M16 42C16 22 28 18 48 18s32 4 32 24z', '#946440');
    line(c, 'M16 43h64M30 20v60M66 20v60', '#d8a84a', 4.5);
    shape(c, 'M41 38h14v16H41z', '#f0cc6a', { line: 2 });
  },

  chat(c) {
    shape(c, 'M16 18h64c4 0 6 3 6 6v34c0 4-3 6-6 6H48L30 82V64H16c-4 0-6-3-6-6V24c0-3 2-6 6-6z', '#d8c39a');
    line(c, 'M24 34h48M24 47h32', '#7a5a34', 5);
  },
  party(c) {
    for (const [x, y, k, col] of [[24, 36, 0.8, '#8f7a52'], [72, 36, 0.8, '#5f7f8a'], [48, 28, 1, '#c8a45a']] as const) {
      c.save(); c.translate(x, y); c.scale(k, k);
      shape(c, 'M-24 56c0-22 8-32 24-32s24 10 24 32z', col, { a: [-20, 20], b: [20, 60] });
      shape(c, 'M0 -16c10 0 14 7 14 16S8 18 0 18-14 9-14 0-10-16 0-16z', '#d9ccb0', { a: [-12, -14], b: [12, 16] });
      c.restore();
    }
  },
  guild(c) {
    line(c, 'M20 10v78', '#0c090c', 11); line(c, 'M20 10v78', '#b8915a', 6);
    shape(c, 'M22 16h60l-10 20 10 20H22z', '#8a2630');
    shape(c, 'M34 24h24v14c0 9-6 13-12 16-6-3-12-7-12-16z', '#e0b04a', { line: 2.5 });
    line(c, 'M46 27v22M38 35h16', '#6a1a22', 4.5);
  },
  lead(c) { shape(c, 'M12 78V28l20 18 16-30 16 30 20-18v50z', '#f0c04a', { line: 5, hi: 0.6 }); },

};
function skin(c: C, sku: string) {
  const s = ASTRAL_BY_SKU[sku];
  halo(c, 48, 48, 46, s.color, 0.45);
  line(c, 'M48 10a38 38 0 1 0 .01 0M48 22a26 26 0 1 0 .01 0', s.color, 3.5, 10);
  line(c, 'M48 22 70.5 61H25.5zM48 74 25.5 35h45z', light(s.color, 0.4), 2.5, 8);
}

/** Data URL for an item id, sku, skill id or named glyph. Drawn once, then reused. */
export function icon(id: string): string {
  let url = cache.get(id);
  if (url) return url;
  // A picture that cannot be rendered must never stop the window that shows it from opening.
  try {
    const pic = relicPicture(id);
    if (pic) {
      cache.set(id, (url = pic.toDataURL()));
      return url;
    }
  } catch (e) { console.warn('No picture for', id, e); }
  const el = document.createElement('canvas');
  el.width = el.height = S;
  const c = el.getContext('2d')!;
  if (SKILL[id]) SKILL[id](c);
  else if (MISC[id]) MISC[id](c);
  else if (ASTRAL_BY_SKU[id]) skin(c, id);
  else shape(c, 'M48 14 78 48 48 82 18 48z', ITEMS[id]?.color ?? '#8a8078');
  cache.set(id, (url = el.toDataURL()));
  return url;
}

/** The picture of a piece in the shape it takes in a bag. */
export function bagIcon(id: string): string {
  const key = `bag:${id}`, hit = cache.get(key);
  if (hit) return hit;
  let url: string;
  try { url = relicInBag(id).toDataURL(); } catch (e) { console.warn('No picture for', id, e); url = icon(id); }
  cache.set(key, url);
  return url;
}

/** A hammered-iron tile for window backgrounds. */
export function ironTexture(): string {
  const n = 160, el = document.createElement('canvas');
  el.width = el.height = n;
  const c = el.getContext('2d')!;
  c.fillStyle = '#211f24';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * n, y = Math.random() * n, r = 1 + Math.random() * 7, up = Math.random() < 0.5;
    c.fillStyle = up ? `rgba(120,112,112,${Math.random() * 0.06})` : `rgba(0,0,0,${Math.random() * 0.14})`;
    for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.6, i, 0, 7); c.fill(); }
  }
  return el.toDataURL();
}

/** Slow curls of brighter and darker fluid, tiling both ways, for the life and mana orbs. */
export function murkTexture(): string {
  const n = 128, el = document.createElement('canvas'), noise = fbm(4, 5, 4), warp = fbm(3, 9, 3);
  el.width = el.height = n;
  const c = el.getContext('2d')!, img = c.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = warp(u, v) * 0.7, k = noise(u + w, v + w * 0.6), ridge = 1 - Math.abs(k - 0.5) * 7, t = Math.max(0, Math.min(255, 70 + ridge * 130 + (k - 0.5) * 200));
    img.data.set([t, t, t, 255], (y * n + x) * 4);
  }
  c.putImageData(img, 0, 0);
  return el.toDataURL();
}
