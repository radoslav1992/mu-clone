import type { ClassId } from './data';

// Zone layouts. Both sides build the same obstacles from the same seed, so the client can predict
// movement and the server can enforce it.

export type ZoneId = 'haven' | 'ashen' | 'rime' | 'spire' | 'barrow' | 'deep' | 'sands';
export type PropKind = 'tree' | 'pine' | 'rock' | 'column' | 'grave' | 'brazier' | 'statue' | 'house' | 'pillar' | 'crate' | 'forge' | 'stall' | 'vault' | 'gate' | 'well' | 'cart' | 'oak' | 'bush' | 'crystal' | 'lamp' | 'fence' | 'shrine'
  | 'wall' | 'pier' | 'tomb' | 'ruin' | 'idol' | 'coral' | 'kelp' | 'shell' | 'vent' | 'dune' | 'cactus' | 'palm' | 'rib' | 'obelisk' | 'temple';

export interface Circle { x: number; z: number; r: number; prop: PropKind; rot: number; s: number }
export interface Box { x: number; z: number; hw: number; hd: number; prop: PropKind; rot: number; h: number }
export interface Portal { to: ZoneId; x: number; z: number; name: string }
export interface Npc { id: 'forge' | 'shop' | 'vault' | 'oath'; name: string; title: string; x: number; z: number; rot: number }
/** A lord that walks the far end of a zone, comes back a few minutes after it falls, and never strays outside `roam`. */
export interface Lord { mob: string; at: [number, number][]; roam: { x: [min: number, max: number]; z: [min: number, max: number] }; wakes: string; falls: string }
/** A doorway between two chambers. `wide` is the axis it opens along. */
export interface Door { x: number; z: number; wide: 'x' | 'z'; between: [number, number] }
export interface Camp { mob: string; x: number; z: number; r: number; count: number }

export interface Zone {
  id: ZoneId;
  name: string;
  safe: boolean;
  /** What a hero must have reached to be let in. Riftblades slip through at two thirds of it. */
  level: number;
  /** Gold it costs to be taken there from the travel list. Zones without a price are not on it. */
  fee?: number;
  shape: 'box' | 'circle';
  /** Half-extent of a box zone, or radius of a circular one. */
  half: number;
  spawn: { x: number; z: number };
  /** Mobs never enter or aggro within this distance of the spawn point. */
  safeRadius: number;
  circles: Circle[];
  boxes: Box[];
  portals: Portal[];
  npcs: Npc[];
  camps: Camp[];
  /** Polylines painted as worn ground and kept clear of obstacles. */
  paths: [number, number][][];
  /** Water, frozen or too shallow to matter: open to walk across and kept clear of trees. */
  pools?: { x: number; z: number; r: number }[];
  lord?: Lord;
  /** Set in places made of walled chambers: which chamber a spot is in, and the doors between them. */
  rooms?: { of: (x: number, z: number) => number; doors: Door[] };
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const HERO_RADIUS = 0.45;
export const PORTAL_RADIUS = 3;
export const NPC_RANGE = 4.5;
export const LOOT_RADIUS = 3;
export const PET_LOOT_RADIUS = 9;

const circle = (prop: PropKind, x: number, z: number, r: number, rot = 0, s = 1): Circle => ({ prop, x, z, r, rot, s });
const box = (prop: PropKind, x: number, z: number, hw: number, hd: number, h: number, rot = 0): Box => ({ prop, x, z, hw, hd, h, rot });

function buildHaven(): Zone {
  return {
    id: 'haven', name: 'Haven Citadel', safe: true, level: 1, fee: 0, shape: 'box', half: 32,
    spawn: { x: 6, z: 10 }, safeRadius: 999,
    circles: [
      circle('statue', 0, 0, 3.1), circle('shrine', 16.8, 12.6, 2, Math.PI / 4),
      ...([[-8, -8], [8, -8], [-8, 8], [8, 8], [-22, 2], [2, -22], [22, -4], [-4, 22]] as const).map(([x, z]) => circle('brazier', x, z, 0.7)),
      circle('well', 20, 20, 1.7),
      ...([[-16, -7.5], [14.5, -11.5], [3.6, -11], [18, 6.6], [10.4, -0.9], [9, 14.5], [-11, 3.9], [-1.8, -17.2], [24.4, 1.8]] as const).map(([x, z], i) => circle('lamp', x, z, 0.3, i * 2.1)),
      circle('crate', 21, -14, 1.1, 0.4), circle('crate', -13, 20.5, 1.1, 1.1), circle('cart', 12.5, 17.5, 1.35, 0.6), circle('cart', -22.5, 3.6, 1.35, 1.9), circle('cart', 22, -7, 1.35, 2.7),
      ...([[-15.5, -23.5, 1.15], [-3.5, -26.5, 0.9], [9.5, -27.5, 1], [19.5, -27, 1.1], [28, -17, 1.05], [16, -7.5, 0.9], [28, -2.5, 0.85], [26, 14, 1.1], [27.5, 26, 1.2], [14, 27, 1.05], [5, 27.5, 0.95], [-11.5, 27, 1.15], [-19.5, 23, 0.9], [-9.5, 14.5, 0.8], [-25, 8.5, 0.8], [-29, -14, 0.95]] as const).map(([x, z, s], i) => circle('oak', x, z, 0.5 * s, i * 2.4, s)),
      ...([[-5.5, -24.6], [8.2, -24.4], [18.3, -15.8], [23.4, -10], [12.2, -9.6], [24, 10.5], [17.2, 23], [10.6, 23.6], [-8, 25.4], [-15.6, 18.6], [-12.2, 6.2], [-24.8, -2.4], [-15, -20.2], [-6.2, 16.8]] as const).map(([x, z], i) => circle('bush', x, z, 0.55, i * 1.9, 0.85 + (i % 3) * 0.15)),
    ],
    boxes: [
      box('forge', -20, -14, 4.5, 3.4, 5), box('stall', 14, -20, 3.6, 2, 4),
      box('vault', -20, 12, 3, 4, 6),
      box('house', -27, -26, 4, 4.5, 6), box('house', -27, 25, 4, 5, 6.5), box('house', 26, -26, 4.5, 4, 6),
      box('house', -10, -28, 5, 3, 5.5), box('house', -28.5, 1, 2.6, 4, 5),
      // Garden fences, each a straight run on open grass, well clear of every route.
      ...([[0, 16, 1], [-11, -16, 0], [11.5, 9, 0], [-18.5, -0.5, 1], [11.5, 20.5, 1], [-21.5, 17.5, 1], [19, -21, 0], [23.5, 24, 0]] as const).map(([x, z, along]) => box('fence', x, z, along ? 3 : 0.1, along ? 0.1 : 3, 1)),
    ],
    portals: [
      { to: 'ashen', x: 2, z: -28, name: 'Ashen Plains' },
      { to: 'rime', x: -28, z: -7, name: 'Rimewold' },
      { to: 'spire', x: 28, z: 6, name: 'Crimson Spire' },
    ],
    npcs: [
      { id: 'forge', name: 'Brakka Emberhand', title: 'Forge Master', x: -14.2, z: -11, rot: 0.9 },
      { id: 'shop', name: 'Old Mirelle', title: 'Shopkeeper', x: 14, z: -16.6, rot: 0 },
      { id: 'vault', name: 'Keeper Oswin', title: 'Vault', x: -15.4, z: 12, rot: 1.57 },
      { id: 'oath', name: 'Sister Averil', title: 'Keeper of Oaths', x: 17.2, z: 15.3, rot: 0.35 },
    ],
    camps: [],
    paths: [[[2, -30], [0, 0], [6, 14]], [[30, 6], [0, 0], [-16, 11]], [[-13, -10], [0, 0], [14, -15]], [[-30, -7], [-14, -4], [0, 0]]],
  };
}

function distToPath(x: number, z: number, path: [number, number][]) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export const pathDistance = (zone: Zone, x: number, z: number) =>
  zone.paths.reduce((m, p) => Math.min(m, distToPath(x, z, p)), Infinity);

/** Strews obstacles over a zone, leaving the gate, the paths, the camps, the ice and each other alone. */
function scatterer(zone: Zone, rand: () => number, gx: number, gz: number) {
  const clear = (x: number, z: number, pad: number) =>
    Math.hypot(x - gx, z - gz) > 9 + pad &&
    pathDistance(zone, x, z) > 2.6 + pad &&
    zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 0.5 + pad) &&
    (zone.pools ?? []).every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 0.8 + pad) &&
    zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + 1.6 + pad || Math.abs(z - b.z) > b.hd + 1.6 + pad) &&
    zone.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + pad + 1.7);
  return (prop: PropKind, n: number, r: number, sMin: number, sMax: number) => {
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const x = (rand() * 2 - 1) * 70, z = (rand() * 2 - 1) * 70;
      const s = sMin + rand() * (sMax - sMin);
      if (!clear(x, z, r * s)) continue;
      zone.circles.push(circle(prop, x, z, r * s, rand() * 6.28, s));
      i++;
    }
  };
}

function buildAshen(): Zone {
  const zone: Zone = {
    id: 'ashen', name: 'Ashen Plains', safe: false, level: 1, fee: 200, shape: 'box', half: 72,
    spawn: { x: 60, z: 60 }, safeRadius: 9,
    circles: [], boxes: [],
    portals: [{ to: 'haven', x: 66, z: 66, name: 'Haven Citadel' }, { to: 'barrow', x: -64, z: -64, name: 'The Barrowdeep' }],
    npcs: [],
    // Harder the further you walk from the gate.
    camps: [
      { mob: 'rattlebone', x: 44, z: 54, r: 6, count: 6 },
      { mob: 'rattlebone', x: 56, z: 38, r: 6, count: 6 },
      { mob: 'warden', x: 28, z: 40, r: 6, count: 5 },
      { mob: 'warden', x: 44, z: 18, r: 6, count: 5 },
      { mob: 'goblin', x: 8, z: 50, r: 6.5, count: 6 },
      { mob: 'goblin', x: 16, z: 12, r: 6.5, count: 6 },
      { mob: 'reaver', x: -14, z: 28, r: 6.5, count: 5 },
      { mob: 'reaver', x: 34, z: -14, r: 6.5, count: 5 },
      { mob: 'dread', x: -34, z: 8, r: 6.5, count: 5 },
      { mob: 'dread', x: 8, z: -32, r: 6.5, count: 5 },
      { mob: 'champion', x: -56, z: -20, r: 6.5, count: 4 },
      { mob: 'champion', x: -20, z: -56, r: 6.5, count: 4 },
    ],
    paths: [
      [[66, 66], [50, 46], [36, 29], [12, 30], [0, 0], [-22, -22], [-64, -64]],
      [[12, 30], [-14, 28], [-34, 8], [-22, -22]],
      [[36, 29], [44, 18], [34, -14], [8, -32], [-22, -22]],
    ],
    lord: { mob: 'morgrath', at: [[-46, -46], [-44, -6], [-4, -44]], roam: { x: [-60, 6], z: [-60, 6] }, wakes: 'Morgrath the Ashen Tyrant walks the far ruins.', falls: 'Morgrath the Ashen Tyrant has fallen.' },
  };
  const rand = rng(97);
  const scatter = scatterer(zone, rand, 63, 63);
  // Ruins mark the dread camps.
  for (const [cx, cz] of [[-34, 8], [8, -32], [-42, -42]] as const) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const x = cx + Math.cos(a) * 9.4, z = cz + Math.sin(a) * 9.4;
      if (pathDistance(zone, x, z) > 2.2) zone.circles.push(circle('column', x, z, 0.75, a, 0.6 + rand() * 0.6));
    }
  }
  // Graves mark the skeleton camps.
  for (const c of zone.camps.slice(0, 4)) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand();
      const x = c.x + Math.cos(a) * (c.r + 1.2), z = c.z + Math.sin(a) * (c.r + 1.2);
      if (pathDistance(zone, x, z) > 1.8) zone.circles.push(circle('grave', x, z, 0.4, rand() * 6.28, 0.9 + rand() * 0.4));
    }
  }
  scatter('tree', 130, 0.55, 0.8, 1.5);
  scatter('pine', 80, 0.6, 0.8, 1.4);
  scatter('rock', 60, 0.9, 0.6, 1.5);
  for (const [x, z] of [[56, 63], [63, 56], [38, 33], [2, 4], [-19, -24]] as const) zone.circles.push(circle('brazier', x, z, 0.7));
  return zone;
}

/** Snow country. The gate stands at the far corner, so the way through it leads toward the viewer. */
function buildRime(): Zone {
  const zone: Zone = {
    id: 'rime', name: 'Rimewold', safe: false, level: 1, fee: 200, shape: 'box', half: 72,
    spawn: { x: -57, z: -57 }, safeRadius: 9,
    circles: [],
    // What is left of a village, snowed in.
    boxes: [box('house', -44, -66, 4, 3.4, 5), box('house', -66, -43, 3.4, 4, 5.5), box('house', -31, -64, 3.4, 3.2, 4.8), box('house', -65, -28, 3.2, 3.6, 5)],
    portals: [{ to: 'haven', x: -62.5, z: -62.5, name: 'Haven Citadel' }, { to: 'deep', x: 64, z: 64, name: 'Thalmere' }],
    npcs: [],
    camps: [
      { mob: 'rimeling', x: -38, z: -50, r: 6, count: 6 },
      { mob: 'rimeling', x: -52, z: -34, r: 6, count: 6 },
      { mob: 'frostmane', x: -18, z: -44, r: 6.5, count: 5 },
      { mob: 'frostmane', x: -44, z: -12, r: 6.5, count: 5 },
      { mob: 'hoargolem', x: 4, z: -52, r: 6.5, count: 5 },
      { mob: 'hoargolem', x: -56, z: 10, r: 6.5, count: 5 },
      { mob: 'eldermane', x: 20, z: -28, r: 6.5, count: 5 },
      { mob: 'eldermane', x: -30, z: 20, r: 6.5, count: 5 },
      { mob: 'glacier', x: 44, z: -10, r: 6.5, count: 5 },
      { mob: 'glacier', x: -8, z: 42, r: 6.5, count: 5 },
      { mob: 'colossus', x: 56, z: 22, r: 6.5, count: 4 },
      { mob: 'colossus', x: 22, z: 56, r: 6.5, count: 4 },
    ],
    paths: [
      [[-63, -63], [-50, -46], [-32, -34], [-14, -16], [0, 0], [24, 24], [64, 64]],
      [[-32, -34], [-18, -40], [4, -44], [20, -28], [40, -12], [24, 24]],
      [[-32, -34], [-42, -14], [-48, 6], [-30, 20], [-10, 38], [24, 24]],
    ],
    pools: [{ x: 1, z: 1, r: 12 }, { x: -22, z: -6, r: 7 }, { x: 34, z: 42, r: 8 }, { x: 40, z: -40, r: 9 }],
    lord: { mob: 'ysmira', at: [[46, 46], [44, 8], [8, 42]], roam: { x: [-6, 60], z: [-6, 60] }, wakes: 'Ysmira the Pale Queen walks the frozen court.', falls: 'Ysmira the Pale Queen has fallen.' },
  };
  const rand = rng(211), scatter = scatterer(zone, rand, -60, -60);
  // The frozen court: a ring of broken columns where the queen keeps her knights.
  for (const [cx, cz, r] of [[44, 44, 10], [44, -10, 9.4], [-8, 42, 9.4]] as const) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (pathDistance(zone, x, z) > 2.2) zone.circles.push(circle('column', x, z, 0.75, a, 0.6 + rand() * 0.6));
  }
  for (const [x, z] of [[-55, -63], [-63, -55], [-46, -45], [-12, -19], [-29, -30], [26, 21], [50, 53]] as const) zone.circles.push(circle('brazier', x, z, 0.7));
  scatter('crystal', 34, 0.8, 0.8, 1.7);
  scatter('pine', 190, 0.6, 0.85, 1.7);
  scatter('rock', 60, 0.9, 0.6, 1.6);
  scatter('tree', 30, 0.55, 0.8, 1.3);
  return zone;
}

/**
 * The crypt under the far ruins: sixteen chambers behind walls with wide doorways. Four of them have
 * been knocked into one hall for the lord. Each chamber opens onto all of its neighbours.
 */
function buildBarrow(): Zone {
  const MID = [-54, -18, 18, 54], LINES = [-36, 0, 36], DOOR = 5, POST = 1.5;
  const hall = (x: number, z: number) => x > 0 && z < 0;
  const boxes: Box[] = [], paths: [number, number][][] = [], doors: Door[] = [], cell = (v: number) => Math.max(0, Math.min(3, Math.floor((v + 72) / 36)));
  const of = (x: number, z: number) => (hall(x, z) ? 16 : cell(x) + cell(z) * 4);
  // How far each doorway lies from the middle of its chamber, so that nobody sees through the whole crypt.
  const off = (i: number, k: number) => [-7, 6, 0, 7, -6, 3][(i * 5 + k * 3) % 6];
  LINES.forEach((line, i) => MID.forEach((mid, k) => {
    const d = mid + off(i, k), from = mid - 18 + POST, to = mid + 18 - POST;
    if (!(line === 36 && mid < 0)) {
      for (const [a, b] of [[from, d - DOOR], [d + DOOR, to]]) if (b - a > 0.8) boxes.push(box('wall', line, (a + b) / 2, 0.9, (b - a) / 2, 4.6));
      paths.push([[line - 18, mid], [line, d], [line + 18, mid]]);
      doors.push({ x: line, z: d, wide: 'z', between: [of(line - 18, mid), of(line + 18, mid)] });
    }
    if (!(line === -36 && mid > 0)) {
      const e = mid + off(k, i + 1);
      for (const [a, b] of [[from, e - DOOR], [e + DOOR, to]]) if (b - a > 0.8) boxes.push(box('wall', (a + b) / 2, line, (b - a) / 2, 0.9, 4.6));
      paths.push([[mid, line - 18], [e, line], [mid, line + 18]]);
      doors.push({ x: e, z: line, wide: 'x', between: [of(mid, line - 18), of(mid, line + 18)] });
    }
  }));
  for (const x of LINES) for (const z of LINES) if (!(x === 36 && z === -36)) boxes.push(box('wall', x, z, POST, POST, 5.6));
  paths.push([[-64, 64], [-54, 54]], [[18, -18], [54, -54]]);
  const zone: Zone = {
    id: 'barrow', name: 'The Barrowdeep', safe: false, level: 80, fee: 2000, shape: 'box', half: 72,
    spawn: { x: -57, z: 57 }, safeRadius: 9,
    circles: [], boxes, paths, rooms: { of, doors },
    portals: [{ to: 'ashen', x: -64, z: 64, name: 'Ashen Plains' }],
    npcs: [],
    camps: [
      { mob: 'thrall', x: -18, z: 54, r: 7, count: 6 },
      { mob: 'thrall', x: -54, z: 18, r: 7, count: 6 },
      { mob: 'weaver', x: 18, z: 54, r: 7, count: 5 },
      { mob: 'weaver', x: -18, z: 18, r: 7, count: 5 },
      { mob: 'wraith', x: 54, z: 54, r: 7, count: 5 },
      { mob: 'wraith', x: -54, z: -18, r: 7, count: 5 },
      { mob: 'cryptknight', x: 18, z: 18, r: 7, count: 5 },
      { mob: 'cryptknight', x: -18, z: -18, r: 7, count: 5 },
      { mob: 'matriarch', x: 54, z: 18, r: 7, count: 4 },
      { mob: 'matriarch', x: -54, z: -54, r: 7, count: 4 },
      { mob: 'revenant', x: -18, z: -54, r: 7, count: 5 },
      { mob: 'revenant', x: 20, z: -20, r: 7, count: 5 },
    ],
    lord: { mob: 'veshkar', at: [[50, -50], [52, -22], [24, -52]], roam: { x: [8, 64], z: [-64, -8] }, wakes: 'Veshkar the Unburied has left his tomb.', falls: 'Veshkar the Unburied lies still again.' },
  };
  const rand = rng(331), free = (x: number, z: number, r: number) => pathDistance(zone, x, z) > r + 2 && zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + r + 0.9 || Math.abs(z - b.z) > b.hd + r + 0.9) && zone.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + r + 1.4);
  const put = (prop: PropKind, x: number, z: number, r: number, rot: number, s = 1) => { if (free(x, z, r)) zone.circles.push(circle(prop, x, z, r, rot, s)); };
  // The lord's throne, and the piers that carry what is left of the hall's vault.
  zone.circles.push(circle('idol', 62, -62, 2.6, -Math.PI / 4));
  for (const [x, z] of [[36, -36], [36, -12], [12, -36], [60, -36], [36, -60]] as const) zone.circles.push(circle('pier', x, z, 1.15, 0, 1.2));
  for (const x of MID) for (const z of MID) {
    if (!hall(x, z)) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put('pier', x + i * 9.6, z + j * 9.6, 0.95, 0);
    // Coffins stand along the walls, feet to the middle.
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2); for (const s of [-1, 1]) { const u = s * (7.5 + rand() * 2), v = 13.6; put('tomb', x + Math.sin(a) * v + Math.cos(a) * u, z + Math.cos(a) * v - Math.sin(a) * u, 1.25, a + Math.PI, 1); } }
    for (const s of [-1, 1]) put('brazier', x + s * 12.8, z - s * 12.8, 0.7, rand() * 6);
  }
  return zone;
}

/** A drowned city. The avenue runs from the gate to the court of the thing that ate it. */
function buildDeep(): Zone {
  const zone: Zone = {
    id: 'deep', name: 'Thalmere', safe: false, level: 125, fee: 5000, shape: 'box', half: 72,
    spawn: { x: 57, z: -57 }, safeRadius: 9,
    circles: [],
    // House walls and temple footings, broken off at shoulder height.
    boxes: [
      box('ruin', 40, -62, 5, 0.7, 2.6), box('ruin', 64, -40, 0.7, 5, 2.8), box('ruin', 27, -40, 0.7, 4.5, 3), box('ruin', 44, -20, 4.5, 0.7, 2.6),
      box('ruin', 2, -24, 6, 0.7, 3.2), box('ruin', 22, 22, 0.7, 6, 3.2), box('ruin', -28, -34, 0.7, 5.5, 2.8), box('ruin', 36, 26, 5.5, 0.7, 2.8),
      box('ruin', -62, -36, 0.7, 5, 3), box('ruin', 34, 62, 5, 0.7, 3), box('ruin', -24, 14, 5, 0.7, 3.4), box('ruin', -14, 24, 0.7, 5, 3.4),
      box('temple', -62, 66, 8, 4, 8), box('temple', -67, 48, 3, 7, 8),
    ],
    portals: [{ to: 'rime', x: 64, z: -64, name: 'Rimewold' }, { to: 'sands', x: -64, z: -64, name: 'Sunscar Wastes' }],
    npcs: [],
    camps: [
      { mob: 'tidespawn', x: 36, z: -50, r: 6.5, count: 6 },
      { mob: 'tidespawn', x: 52, z: -32, r: 6.5, count: 6 },
      { mob: 'crawler', x: 12, z: -56, r: 6.5, count: 5 },
      { mob: 'crawler', x: 58, z: -6, r: 6.5, count: 5 },
      { mob: 'siren', x: 14, z: -34, r: 6.5, count: 5 },
      { mob: 'siren', x: 36, z: 8, r: 6.5, count: 5 },
      { mob: 'tidereaver', x: -14, z: -44, r: 6.5, count: 5 },
      { mob: 'tidereaver', x: 54, z: 34, r: 6.5, count: 5 },
      { mob: 'nagaguard', x: -44, z: -36, r: 6.5, count: 5 },
      { mob: 'nagaguard', x: 18, z: 46, r: 6.5, count: 5 },
      { mob: 'coralgolem', x: -50, z: 0, r: 6.5, count: 4 },
      { mob: 'coralgolem', x: -8, z: 58, r: 6.5, count: 4 },
    ],
    paths: [
      [[64, -64], [48, -46], [30, -28], [0, 0], [-24, 26], [-48, 50]],
      [[30, -28], [14, -44], [-14, -44], [-44, -36], [-48, 0], [-36, 36]],
      [[30, -28], [48, -18], [46, 8], [54, 34], [18, 46], [-20, 52], [-36, 36]],
      [[-44, -36], [-64, -64]],
    ],
    lord: { mob: 'oruun', at: [[-46, 46], [-46, 20], [-20, 46]], roam: { x: [-60, 4], z: [-4, 60] }, wakes: 'Oruun the Deep Maw stirs in the drowned court.', falls: 'Oruun the Deep Maw has sunk for good. For now.' },
  };
  const rand = rng(557), scatter = scatterer(zone, rand, 60, -60);
  // The avenue keeps its columns, and the court its ring.
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const t = -20 + i * 7.6, x = -t * 0.72 + s * 3.6, z = t * 0.72 + s * 3.6; if (pathDistance(zone, x, z) > 3.4 && zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r) && zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + 1.5 || Math.abs(z - b.z) > b.hd + 1.5)) zone.circles.push(circle('column', x, z, 0.75, i, 0.7 + rand() * 0.7)); }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2, x = -46 + Math.cos(a) * 11.5, z = 46 + Math.sin(a) * 11.5; if (pathDistance(zone, x, z) > 2.2 && zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + 1.4 || Math.abs(z - b.z) > b.hd + 1.4)) zone.circles.push(circle('column', x, z, 0.75, a, 0.8 + rand() * 0.6)); }
  for (const [x, z, a] of [[8, 14, 0.8], [-34, -14, 2.2], [40, 48, 0.4], [30, -14, 1.7]] as const) zone.circles.push(circle('idol', x, z, 2.1, a));
  scatter('vent', 22, 0.8, 0.8, 1.3);
  scatter('shell', 26, 1.0, 0.7, 1.3);
  scatter('coral', 110, 0.75, 0.8, 1.7);
  scatter('kelp', 170, 0.35, 0.8, 1.5);
  scatter('rock', 70, 0.9, 0.7, 1.9);
  return zone;
}

/** Open desert under a white sun, with a buried temple at the end of the road. */
function buildSands(): Zone {
  const zone: Zone = {
    id: 'sands', name: 'Sunscar Wastes', safe: false, level: 190, fee: 9000, shape: 'box', half: 72,
    spawn: { x: 0, z: 57 }, safeRadius: 9,
    circles: [],
    boxes: [
      box('temple', 0, -68, 17, 4, 11),
      box('ruin', -14, -46, 0.8, 5, 3.4), box('ruin', 14, -46, 0.8, 5, 3.4), box('ruin', -36, 34, 5, 0.8, 2.8), box('ruin', 34, 36, 0.8, 5, 2.8),
      box('ruin', -8, 16, 5, 0.8, 3), box('ruin', 38, 2, 5, 0.8, 3), box('ruin', -40, -4, 0.8, 5, 3), box('ruin', -64, 24, 0.8, 5, 2.8), box('ruin', 62, 22, 4, 0.8, 2.8),
    ],
    portals: [{ to: 'deep', x: 0, z: 65, name: 'Thalmere' }],
    npcs: [],
    camps: [
      { mob: 'scorpion', x: -24, z: 46, r: 6.5, count: 6 },
      { mob: 'scorpion', x: 26, z: 48, r: 6.5, count: 6 },
      { mob: 'gravehound', x: -52, z: 36, r: 6.5, count: 6 },
      { mob: 'gravehound', x: 50, z: 34, r: 6.5, count: 6 },
      { mob: 'sentinel', x: -20, z: 20, r: 6.5, count: 5 },
      { mob: 'sentinel', x: 24, z: 14, r: 6.5, count: 5 },
      { mob: 'duelist', x: -54, z: 6, r: 6.5, count: 5 },
      { mob: 'duelist', x: 54, z: 4, r: 6.5, count: 5 },
      { mob: 'dunemaw', x: -28, z: -16, r: 6.5, count: 4 },
      { mob: 'dunemaw', x: 28, z: -20, r: 6.5, count: 4 },
      { mob: 'emperor', x: -52, z: -44, r: 6.5, count: 4 },
      { mob: 'emperor', x: 52, z: -46, r: 6.5, count: 4 },
    ],
    paths: [
      [[0, 65], [0, 46], [2, 30], [2, 4], [0, -20], [0, -62]],
      [[2, 30], [-22, 32], [-44, 22], [-50, -6], [-46, -30], [-24, -36], [0, -30]],
      [[2, 30], [26, 30], [46, 20], [50, -8], [46, -32], [24, -38], [0, -30]],
    ],
    pools: [{ x: -14, z: -2, r: 6 }, { x: 58, z: 58, r: 7.5 }, { x: -60, z: 60, r: 7 }],
    lord: { mob: 'khepraan', at: [[0, -46], [-20, -52], [20, -52]], roam: { x: [-34, 34], z: [-60, -26] }, wakes: 'Khepraan the Sun-Eater walks before his temple.', falls: 'Khepraan the Sun-Eater has fallen, and the sun with him.' },
  };
  const rand = rng(783), scatter = scatterer(zone, rand, 0, 62);
  // The processional way: obelisks in pairs, then the jackals that guard the temple.
  for (const z of [38, 22, 6, -10, -26]) for (const s of [-1, 1]) if (zone.pools!.every((p) => Math.hypot(1 + s * 6.4 - p.x, z - p.z) > p.r + 1.5)) zone.circles.push(circle('obelisk', 1 + s * 6.4, z, 0.85, 0, 1));
  for (const z of [-40, -53]) for (const s of [-1, 1]) zone.circles.push(circle('idol', s * 7.4, z, 1.7, s < 0 ? Math.PI / 2 : -Math.PI / 2));
  for (const [x, z] of [[-6, 57], [6, 57], [-9.5, -61], [9.5, -61], [-24, -58], [24, -58]] as const) zone.circles.push(circle('brazier', x, z, 0.7));
  // Something enormous died here.
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const x = 24 + i * 2.6, z = -2 + s * (3.6 - Math.abs(i - 3) * 0.35) - i * 0.5; if (zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r)) zone.circles.push(circle('rib', x, z, 0.45, s < 0 ? 0 : Math.PI, 1.15 - Math.abs(i - 3) * 0.13)); }
  // Palms crowd the water.
  for (const p of zone.pools!) for (let i = 0; i < 9; i++) { const a = rand() * 6.28, d = p.r + 1.3 + rand() * 2.6, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 70 && pathDistance(zone, x, z) > 2.8 && zone.boxes.every((b) => Math.abs(x - b.x) > b.hw + 1.4 || Math.abs(z - b.z) > b.hd + 1.4) && zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 0.6) && zone.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 1.4)) zone.circles.push(circle('palm', x, z, 0.4, rand() * 6.28, 0.85 + rand() * 0.45)); }
  scatter('dune', 34, 3.2, 0.8, 1.6);
  scatter('rock', 60, 0.95, 0.6, 1.7);
  scatter('cactus', 60, 0.5, 0.7, 1.4);
  scatter('column', 16, 0.75, 0.6, 1.2);
  return zone;
}

function buildSpire(): Zone {
  const circles: Circle[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    circles.push(circle('pillar', Math.cos(a) * 14, Math.sin(a) * 14, 1.3, a));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    circles.push(circle('brazier', Math.cos(a) * 20, Math.sin(a) * 20, 0.7));
  }
  return {
    id: 'spire', name: 'Crimson Spire', safe: false, level: 1, shape: 'circle', half: 24,
    spawn: { x: 0, z: 4 }, safeRadius: 0, circles, boxes: [],
    portals: [{ to: 'haven', x: 0, z: 0, name: 'Haven Citadel' }],
    npcs: [], camps: [], paths: [],
  };
}

export const ZONES: Record<ZoneId, Zone> = { haven: buildHaven(), ashen: buildAshen(), rime: buildRime(), spire: buildSpire(), barrow: buildBarrow(), deep: buildDeep(), sands: buildSands() };
/** The level a hero of this class needs to enter a land. */
export const entryLevel = (id: ZoneId, cls: ClassId) => (cls === 'riftblade' ? Math.ceil((ZONES[id].level * 2) / 3) : ZONES[id].level);
/** Where the travel list leads, in the order heroes get there. */
export const TRAVEL = (Object.values(ZONES) as Zone[]).filter((z) => z.fee !== undefined).sort((a, b) => a.level - b.level || (a.fee ?? 0) - (b.fee ?? 0));
export const isZone = (z: unknown): z is ZoneId => typeof z === 'string' && Object.hasOwn(ZONES, z);

// ---------------------------------------------------------------- collision

const CELL = 8;
const grids = new Map<ZoneId, Map<number, Circle[]>>();
function gridFor(zone: Zone) {
  let g = grids.get(zone.id);
  if (!g) {
    g = new Map();
    for (const c of zone.circles) {
      for (let gx = Math.floor((c.x - c.r - 1) / CELL); gx <= Math.floor((c.x + c.r + 1) / CELL); gx++) {
        for (let gz = Math.floor((c.z - c.r - 1) / CELL); gz <= Math.floor((c.z + c.r + 1) / CELL); gz++) {
          const k = gx * 1000 + gz;
          const list = g.get(k);
          if (list) list.push(c); else g.set(k, [c]);
        }
      }
    }
    grids.set(zone.id, g);
  }
  return g;
}

export interface Vec { x: number; z: number }

/** Pushes `p` out of every obstacle and back inside the zone. */
export function resolve(zone: Zone, p: Vec, radius: number) {
  const near = gridFor(zone).get(Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL));
  if (near) {
    for (const c of near) {
      const dx = p.x - c.x, dz = p.z - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 0.001;
        p.x = c.x + (dx / d) * min;
        p.z = c.z + (dz / d) * min;
      }
    }
  }
  for (const b of zone.boxes) {
    const dx = p.x - b.x, dz = p.z - b.z;
    const ox = b.hw + radius - Math.abs(dx), oz = b.hd + radius - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) p.x += dx < 0 ? -ox : ox;
      else p.z += dz < 0 ? -oz : oz;
    }
  }
  const lim = zone.half - radius;
  if (zone.shape === 'box') {
    p.x = Math.max(-lim, Math.min(lim, p.x));
    p.z = Math.max(-lim, Math.min(lim, p.z));
  } else {
    const d = Math.hypot(p.x, p.z);
    if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
  }
}

/** Does the straight line from a to b pass through the inside of a box grown by `pad`? */
function crosses(b: { x: number; z: number; hw: number; hd: number }, pad: number, ax: number, az: number, bx: number, bz: number) {
  let from = 0, to = 1;
  for (const [s, d, c, half] of [[ax, bx - ax, b.x, b.hw + pad - 0.03], [az, bz - az, b.z, b.hd + pad - 0.03]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(s - c) >= half) return false; continue; }
    const t1 = (c - half - s) / d, t2 = (c + half - s) / d;
    from = Math.max(from, Math.min(t1, t2)); to = Math.min(to, Math.max(t1, t2));
  }
  return to - from > 1e-6;
}
/**
 * The corner to make for on the shortest way round a wall or fence, or null when the way past it is open.
 * Every step along that way shortens it, so a walker never turns back and forth in front of a wall.
 */
function around(zone: Zone, b: Box, pad: number, ax: number, az: number, tx: number, tz: number): Vec | null {
  if (!crosses(b, pad, ax, az, tx, tz)) return null;
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: b.x + i * (b.hw + pad), z: b.z + j * (b.hd + pad) }));
  // Where walls meet, or stand against the edge of the world, there is no way past that end.
  const shut = c.map((k) => Math.max(Math.abs(k.x), Math.abs(k.z)) > zone.half - pad || zone.boxes.some((o) => o !== b && Math.abs(k.x - o.x) < o.hw + pad - 0.03 && Math.abs(k.z - o.z) < o.hd + pad - 0.03));
  const rest = c.map((k, i) => (shut[i] || crosses(b, pad, k.x, k.z, tx, tz) ? Infinity : Math.hypot(k.x - tx, k.z - tz)));
  // From a corner that cannot see the goal, carry on to one that can. Two passes reach every corner.
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 4; i++) for (const j of [(i + 1) % 4, (i + 3) % 4]) if (!shut[i]) rest[i] = Math.min(rest[i], rest[j] + Math.hypot(c[i].x - c[j].x, c[i].z - c[j].z));
  let best: Vec | null = null, least = Infinity;
  c.forEach((k, i) => {
    const d = Math.hypot(k.x - ax, k.z - az);
    if (d > 0.01 && d + rest[i] < least && !crosses(b, pad, ax, az, k.x, k.z)) { least = d + rest[i]; best = k; }
  });
  return best;
}

/** The ways between every pair of doors, worked out once for each place that has chambers. */
const mazes = new Map<ZoneId, number[][]>();
function maze(zone: Zone, doors: Door[]) {
  let d = mazes.get(zone.id);
  if (!d) {
    // Every door on the way costs a little, or a walker standing in one could not decide which side to be on.
    d = doors.map((a) => doors.map((b) => (a === b ? 0 : a.between.some((c) => b.between.includes(c)) ? 2 + Math.hypot(a.x - b.x, a.z - b.z) : Infinity)));
    for (let k = 0; k < doors.length; k++) for (let i = 0; i < doors.length; i++) for (let j = 0; j < doors.length; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    mazes.set(zone.id, d);
  }
  return d;
}
/** Where to walk first to reach a spot in another chamber: just past the next door on the shortest way. Null within a chamber. */
function doorway(zone: Zone, p: Vec, tx: number, tz: number): Vec | null {
  if (!zone.rooms) return null;
  const { of, doors } = zone.rooms, from = of(p.x, p.z), to = of(tx, tz);
  if (from === to) return null;
  const ways = maze(zone, doors);
  let best: Door | null = null, least = Infinity;
  doors.forEach((a, i) => {
    if (!a.between.includes(from)) return;
    const near = Math.hypot(a.x - p.x, a.z - p.z);
    doors.forEach((b, j) => { const n = near + ways[i][j] + Math.hypot(b.x - tx, b.z - tz); if (b.between.includes(to) && n < least) { least = n; best = a; } });
  });
  if (!best) return null;
  // Cross where the straight line would, as far as the door is wide.
  const { x, z, wide } = best as Door, clamp = (v: number, mid: number) => Math.max(mid - 3, Math.min(mid + 3, v));
  if (wide === 'z') { const s = of(x + 2, z) === from ? -1 : 1, k = (x - p.x) / (tx - p.x || 1); return { x: x + s * 1.4, z: clamp(k > 0 && k < 1 ? p.z + (tz - p.z) * k : z, z) }; }
  const s = of(x, z + 2) === from ? -1 : 1, k = (z - p.z) / (tz - p.z || 1);
  return { x: clamp(k > 0 && k < 1 ? p.x + (tx - p.x) * k : x, x), z: z + s * 1.4 };
}
/** Whether two spots can see each other. Only the walls of a place made of chambers are high enough to matter. */
export const sees = (zone: Zone, a: Vec, b: Vec) => !zone.rooms || (Math.hypot(a.x - b.x, a.z - b.z) < 40 && !zone.boxes.some((w) => crosses(w, 0, a.x, a.z, b.x, b.z)));

/** Moves `p` one step toward the goal, sliding around obstacles. Returns true on arrival. */
export function step(zone: Zone, p: Vec, tx: number, tz: number, dist: number, radius = HERO_RADIUS): boolean {
  const via = doorway(zone, p, tx, tz);
  if (via) { walk(zone, p, via.x, via.z, dist, radius); return false; }
  return walk(zone, p, tx, tz, dist, radius);
}
function walk(zone: Zone, p: Vec, tx: number, tz: number, dist: number, radius: number): boolean {
  const dx = tx - p.x, dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  if (d <= dist) {
    p.x = tx; p.z = tz;
    resolve(zone, p, radius);
    return true;
  }
  const ux = dx / d, uz = dz / d;
  const ox = p.x, oz = p.z;
  p.x += ux * dist; p.z += uz * dist;
  const wx = p.x, wz = p.z;
  resolve(zone, p, radius);
  const progress = (p.x - ox) * ux + (p.z - oz) * uz;
  if (progress < dist * 0.55 && (p.x !== wx || p.z !== wz)) {
    const wall = zone.boxes.find((b) => Math.abs(wx - b.x) < b.hw + radius && Math.abs(wz - b.z) < b.hd + radius);
    const via = wall && around(zone, wall, radius + 0.02, ox, oz, tx, tz);
    if (via) {
      const vx = via.x - ox, vz = via.z - oz, vd = Math.hypot(vx, vz), k = Math.min(1, dist / (vd || 1));
      p.x = ox + vx * k; p.z = oz + vz * k;
      resolve(zone, p, radius);
      return false;
    }
    // Blocked nearly head-on: slide along the obstacle, on whichever side leads toward the goal.
    const nx = p.x - wx, nz = p.z - wz;
    const nl = Math.hypot(nx, nz) || 1;
    const side = (-nz * ux + nx * uz) >= 0 ? 1 : -1;
    p.x = ox + (-nz / nl) * side * dist;
    p.z = oz + (nx / nl) * side * dist;
    resolve(zone, p, radius);
  }
  return false;
}

// ---------------------------------------------------------------- Crimson Spire schedule

export function spireWindow(now: number, periodMs: number, openMs: number) {
  const start = Math.floor(now / periodMs) * periodMs;
  const open = now < start + openMs;
  return { open, closesAt: start + openMs, nextAt: open ? start : start + periodMs, cycle: start };
}
export const SPIRE_WAVES = 7;
