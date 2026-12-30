import { CREST, DYES } from '../../shared/rivalry';

const cache = new Map<string, HTMLCanvasElement>();

/** A guild's crest, drawn once at a size and then reused. Bare cloth shows through as dark. */
export function crestPicture(crest: string, px: number): HTMLCanvasElement {
  const key = `${px}${crest}`;
  let c = cache.get(key);
  if (c) return c;
  if (cache.size > 200) cache.clear();
  c = document.createElement('canvas');
  const n = Math.max(1, Math.round(px / CREST));
  c.width = c.height = n * CREST;
  const x = c.getContext('2d')!;
  for (let i = 0; i < CREST * CREST; i++) {
    const dye = DYES[parseInt(crest[i], 16)];
    if (!dye) continue;
    x.fillStyle = dye;
    x.fillRect((i % CREST) * n, Math.floor(i / CREST) * n, n, n);
  }
  cache.set(key, c);
  return c;
}

/** Shapes to start from. Each letter stands for one of up to three dyes, and both halves mirror each other. */
const SHAPES = [
  ['aaaa', 'abbb', 'abbc', 'abcc', 'abbc', '.abb', '..ab', '...a'], ['...a', '..ab', '.abb', 'abbc', 'abbc', '.abb', '..ab', '...a'], ['aaab', 'aaab', 'aaab', 'bbbb', 'aaab', 'aaab', '.aab', '..ab'],
  ['a..a', 'aa.a', 'aaba', 'aabb', '.abb', '.aab', '..ab', '...a'], ['.a..', 'aa..', 'aba.', 'abba', 'aabc', '.abb', '..ab', '...a'], ['aaaa', 'acac', 'aaaa', 'bbbb', 'bccb', 'bccb', '.bbb', '..bb'],
  ['..aa', '.abb', 'abbb', 'abcb', 'abbb', '.abb', '.aba', '..aa'], ['a...', 'ab..', 'abb.', 'abbb', 'cabb', 'ccab', '.cca', '..cc'],
];
export function anyCrest(): string {
  const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)], dyes = Array.from({ length: 15 }, (_, i) => i + 1).sort(() => Math.random() - 0.5).slice(0, 3);
  return shape.map((r) => [...r, ...[...r].reverse()].map((ch) => (ch === '.' ? 0 : dyes[ch.charCodeAt(0) - 97]).toString(16)).join('')).join('');
}
