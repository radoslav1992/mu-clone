import { ASTRAL_BY_SKU, ITEMS, TIER_COLOR } from '../../shared/data';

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
/** One wing: long feathers fanned from the shoulder, outermost drawn first. */
function feather(c: C, side: 1 | -1, color: string) {
  c.save();
  if (side < 0) { c.translate(S, 0); c.scale(-1, 1); }
  for (let i = 0; i < 6; i++) {
    const l = [44, 50, 48, 42, 34, 25][i];
    c.save();
    c.translate(52, 30);
    c.rotate(-0.62 + i * 0.36);
    shape(c, `M0 -5C${l * 0.4} -13 ${l * 0.85} -9 ${l} 2 ${l * 0.75} 9 ${l * 0.35} 9 0 6z`, color, { line: 2, a: [0, -10], b: [l, 8], hi: 0.55, lo: 0.45 });
    line(c, `M4 0 ${l * 0.8} 0`, 'rgba(255,255,255,.28)', 1.2);
    c.restore();
  }
  shape(c, 'M47 22c8-6 16-2 18 6-3 8-10 12-18 10z', color, { line: 2, hi: 0.7 });
  c.restore();
}
function gem(c: C, color: string, cut: number) {
  halo(c, 48, 50, 44, color, 0.6);
  if (cut === 0) {
    shape(c, 'M48 14 74 38 48 84 22 38z', color, { hi: 0.7 });
    line(c, 'M22 38h52M48 14 38 38l10 46 10-46z', 'rgba(255,255,255,.55)', 1.6);
  } else if (cut === 1) {
    shape(c, 'M34 16h28l16 20v24L62 82H34L18 60V36z', color, { hi: 0.65 });
    line(c, 'M34 16l4 18h20l4-18M18 36l20-2v26L18 60M78 36l-20-2v26l20 0M34 82l4-22h20l4 22', 'rgba(255,255,255,.5)', 1.6);
  } else {
    shape(c, 'M48 8 60 36 88 48 60 60 48 88 36 60 8 48 36 36z', color, { hi: 0.75 });
    line(c, 'M48 8v80M8 48h80M36 36l24 24M60 36 36 60', 'rgba(255,255,255,.5)', 1.6);
  }
  halo(c, 38, 32, 13, '#ffffff', 0.9);
}

const HELM = [
  'M24 58c0-24 10-36 24-36s24 12 24 36z',
  'M22 72V46c0-18 11-30 26-30s26 12 26 30v26l-14 8V56H36v24z',
  'M20 74V46c0-18 12-31 28-31s28 13 28 31v28l-15 10V58l-13-6-13 6v26z',
  'M20 76V48L10 22l18 12c5-10 12-16 20-16s15 6 20 16l18-12-10 26v28L60 86V60H36v26z',
  'M22 78V50C6 44 6 24 14 12c2 12 8 17 18 18 4-6 9-10 16-10s12 4 16 10c10-1 16-6 18-18 8 12 8 32-8 38v28L60 88l-6-28H42l-6 28z',
];
const ARMOR = [
  'M32 18h32l12 14-10 12v38H30V44L20 32z',
  'M30 16l10 6h16l10-6 18 14-10 18-8-4v38H30V44l-8 4-10-18z',
  'M28 14l12 8h16l12-8 20 18-10 18-10-6 2 40H26l2-40-10 6L8 32z',
  'M26 12l14 11h16l14-11 20 8 0 20-20 6 4 20-10 20H32L22 66l4-20-20-6V20z',
  'M24 10l16 14h16l16-14 8 8 12-4-2 24-20 10 4 20-12 20H34L22 68l4-20L6 38 4 14l12 4z',
];

function item(c: C, id: string) {
  const b = ITEMS[id];
  const col = TIER_COLOR[b.tier - 1];
  if (b.kind === 'jewel') return gem(c, b.color, b.tier - 1);
  if (b.slot === 'wings') { feather(c, 1, b.color); feather(c, -1, b.color); return; }
  if (b.slot === 'helmet') {
    shape(c, HELM[b.tier - 1], col);
    if (b.tier > 1) line(c, 'M34 50h10M52 50h10', b.tier > 3 ? '#ff5a3a' : '#120d10', 5, b.tier > 3 ? 6 : 0);
    line(c, 'M48 22v22', light(col, 0.5), 2.5);
    return;
  }
  if (b.slot === 'armor') {
    shape(c, ARMOR[b.tier - 1], col);
    line(c, 'M48 26v52M34 46c8 6 20 6 28 0M36 62c7 4 17 4 24 0', dark(col, 0.5), 2.5);
    if (b.tier > 2) { halo(c, 48, 42, 14, b.tier > 4 ? '#ff4a5a' : '#ffb060'); shape(c, 'M48 34l7 8-7 9-7-9z', b.tier > 4 ? '#ff4a5a' : '#ffb060', { line: 2 }); }
    return;
  }
  const glow = ['', '', '#ff8a3a', '#7a8aff', '#ff4a6a'][b.tier - 1];
  if (glow) halo(c, 54, 38, 42, glow, 0.45);
  if (b.cls === 'knight') {
    const w = 5 + b.tier * 1.2;
    c.save(); c.translate(48, 48); c.rotate(Math.PI / 4); c.translate(-48, -48);
    shape(c, `M48 -8 ${48 + w} 8V58H${48 - w}V8z`, col, { a: [40, 0], b: [58, 0] });
    line(c, 'M48 4v50', light(col, 0.7), 2);
    shape(c, b.tier > 3 ? 'M22 56l12 4h28l12-4-6 14-14-4H42l-14 4z' : 'M28 58h40v8H28z', '#8a6a3a');
    shape(c, 'M44 66h8v20h-8z', '#4a3026');
    shape(c, 'M42 86h12v9H42z', '#8a6a3a');
    c.restore();
  } else if (b.cls === 'warlock') {
    line(c, 'M18 82 64 30', '#100b0c', 10);
    line(c, 'M18 82 64 30', '#6a4a34', 6);
    const g = glow || '#9adfff';
    if (b.tier > 1) shape(c, 'M56 40C48 26 58 8 74 10 62 16 62 24 66 30 72 34 82 32 86 22 90 38 72 48 56 40z', col);
    halo(c, 72, 24, 18 + b.tier * 2, g, 0.9);
    c.fillStyle = light(g, 0.4);
    c.beginPath(); c.arc(72, 24, 5 + b.tier, 0, 7); c.fill();
  } else {
    line(c, 'M26 14 78 74', 'rgba(230,230,220,.8)', 1.8);
    const bow = b.tier > 3 ? 'M26 14C44 6 58 12 66 24c4 6 16 14 20 28 1 10-2 16-8 22' : 'M26 14c22 -2 40 6 46 18 8 12 12 26 6 42';
    line(c, bow, '#0c0809', 11);
    line(c, bow, col, 7);
    line(c, bow, light(col, 0.5), 2);
    line(c, 'M20 78 70 26', '#c8b890', 3);
    shape(c, 'M66 20l14-4-4 14z', '#d8d8e0', { line: 2 });
  }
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
  heal(c) {
    tile(c, '#3ad07a');
    halo(c, 48, 48, 46, '#3aff8a', 0.55);
    shape(c, 'M48 82C20 62 12 46 18 32c6-12 22-14 30 0 8-14 24-12 30 0 6 14-2 30-30 50z', '#4ae08a', { hi: 0.7 });
    line(c, 'M48 36v24M36 48h24', '#f0fff4', 7, 8);
  },
};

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
  hero(c) {
    shape(c, 'M12 92c0-22 14-32 36-32s36 10 36 32z', '#5a5a68');
    shape(c, 'M30 58V34C30 20 38 12 48 12s18 8 18 22v24l-10 8V42H40v24z', '#9a9aa8');
    line(c, 'M48 12v26', '#d8d8e4', 3);
  },
  menu(c) { for (const y of [28, 48, 68]) { line(c, `M22 ${y}h52`, '#0c090c', 12); line(c, `M22 ${y}h52`, '#c8b890', 7); } },
  hunt(c) {
    c.save(); c.translate(48, 48);
    for (const r of [0.78, -0.78]) { c.save(); c.rotate(r); shape(c, 'M0 -44 5 -36V18H-5V-36z', '#d0d4de', { line: 2, a: [-5, 0], b: [5, 0] }); shape(c, 'M-13 18h26v6h-26z', '#b8904a', { line: 2 }); shape(c, 'M-3.5 24h7v14h-7z', '#4a3026', { line: 2 }); c.restore(); }
    c.restore();
  },
  loot(c) {
    shape(c, 'M16 44h64v36H16z', '#7a5230');
    shape(c, 'M16 42C16 22 28 18 48 18s32 4 32 24z', '#946440');
    line(c, 'M16 43h64M30 20v60M66 20v60', '#d8a84a', 4.5);
    shape(c, 'M41 38h14v16H41z', '#f0cc6a', { line: 2 });
  },
  attack(c) {
    c.save(); c.translate(48, 48); c.rotate(Math.PI / 4);
    shape(c, 'M0 -50 8 -38V16H-8V-38z', '#c8ccd8', { a: [-8, 0], b: [8, 0] });
    line(c, 'M0 -38V12', '#fff', 1.8);
    shape(c, 'M-22 16h44v8h-44z', '#b8904a'); shape(c, 'M-4 24h8v18h-8z', '#4a3026');
    c.restore();
  },
};
function skin(c: C, sku: string) {
  const s = ASTRAL_BY_SKU[sku];
  if (s.kind === 'wings') { halo(c, 48, 44, 46, s.color, 0.55); feather(c, 1, s.color); feather(c, -1, s.color); return; }
  halo(c, 48, 48, 46, s.color, 0.45);
  line(c, 'M48 10a38 38 0 1 0 .01 0M48 22a26 26 0 1 0 .01 0', s.color, 3.5, 10);
  line(c, 'M48 22 70.5 61H25.5zM48 74 25.5 35h45z', light(s.color, 0.4), 2.5, 8);
}

/** Data URL for an item id, sku, skill id or named glyph. Drawn once, then reused. */
export function icon(id: string): string {
  let url = cache.get(id);
  if (url) return url;
  const el = document.createElement('canvas');
  el.width = el.height = S;
  const c = el.getContext('2d')!;
  if (ITEMS[id]) item(c, id);
  else if (SKILL[id]) SKILL[id](c);
  else if (MISC[id]) MISC[id](c);
  else skin(c, id);
  cache.set(id, (url = el.toDataURL()));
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
