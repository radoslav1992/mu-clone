import type { ClassId } from './data';

// Zone layouts. Both sides build the same obstacles from the same seed, so the client can predict
// movement and the server can enforce it.

export type ZoneId = 'haven' | 'grove' | 'ashen' | 'rime' | 'gaol' | 'spire' | 'barrow' | 'deep' | 'sands' | 'sky' | 'keep' | 'muster' | 'arena';
export type PropKind = 'tree' | 'pine' | 'rock' | 'column' | 'grave' | 'brazier' | 'statue' | 'house' | 'pillar' | 'crate' | 'forge' | 'stall' | 'vault' | 'gate' | 'well' | 'cart' | 'oak' | 'bush' | 'crystal' | 'lamp' | 'fence' | 'shrine' | 'crucible'
  | 'wall' | 'pier' | 'tomb' | 'ruin' | 'idol' | 'coral' | 'kelp' | 'shell' | 'vent' | 'dune' | 'cactus' | 'palm' | 'rib' | 'obelisk' | 'temple'
  | 'elder' | 'stump' | 'toadstool' | 'menhir' | 'cage' | 'post' | 'stair' | 'skyrock'
  /** Open air on either side of a bridge, a wall with a gate in it, and the gate. */
  | 'chasm' | 'rampart' | 'portcullis'
  /** Where guilds are written into the book. */
  | 'lectern'
  /** Somewhere to tie a horse. */
  | 'rail';

export interface Circle { x: number; z: number; r: number; prop: PropKind; rot: number; s: number }
export interface Box { x: number; z: number; hw: number; hd: number; prop: PropKind; rot: number; h: number }
export interface Portal {
  to: ZoneId; x: number; z: number; name: string;
  /** Set on a stair: it leads to another floor of the same land, and comes out here. */
  land?: { x: number; z: number };
  /** What a hero must have reached to climb it. */
  level?: number;
}
export interface Npc { id: 'forge' | 'shop' | 'vault' | 'oath' | 'crucible' | 'herald' | 'stable' | 'widow' | 'guild' | 'pit'; name: string; title: string; x: number; z: number; rot: number; /** Which figure to draw, when it is not the one in Haven. */ look?: string }
/** A lord that walks the far end of a zone, comes back a few minutes after it falls, and never strays outside `roam`. */
export interface Lord { mob: string; at: [number, number][]; roam: { x: [min: number, max: number]; z: [min: number, max: number] }; wakes: string; falls: string }
/** A doorway between two chambers. `wide` is the axis it opens along. */
export interface Door { x: number; z: number; wide: 'x' | 'z'; between: [number, number]; /** Half its width, when it is not 3. */ half?: number }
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
  /** Round floors hanging apart from each other over a drop. Nobody steps off the one they stand on. */
  floors?: { x: number; z: number; r: number }[];
  /** There is no ground here. Only heroes who wear wings or ride a Cloudrake get in, and they keep it that way. */
  wings?: boolean;
  /** A fighting pit with a rail around it and a gate on each side. Heroes may strike each other in there and nowhere else. */
  pit?: { x: number; z: number; r: number; /** The gates are shut: whoever is inside stays there, and so does whoever is not. */ shut?: boolean };
}
/** How thick the rail around a pit is, and half the width of its gates. */
export const PIT_RAIL = 1;
export const PIT_GATE = 2.3;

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
      circle('statue', 0, 0, 3.1), circle('shrine', 16.8, 12.6, 2, Math.PI / 4), circle('crucible', -6, -14.2, 2.3, Math.PI / 4),
      ...([[-8, -8], [8, -8], [-8, 8], [8, 8], [-22, 2], [2, -22], [22, -4], [-4, 22]] as const).map(([x, z]) => circle('brazier', x, z, 0.7)),
      circle('well', 20, 20, 1.7),
      ...([[-16, -7.5], [14.5, -11.5], [3.6, -11], [18, 6.6], [10.4, -0.9], [9, 14.5], [-11, 3.9], [-1.8, -17.2], [24.4, 1.8]] as const).map(([x, z], i) => circle('lamp', x, z, 0.3, i * 2.1)),
      circle('rail', 18.6, -3.2, 1.7, Math.PI / 4), circle('lectern', -7.4, 11.6, 0.8, 0.75),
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
      { to: 'grove', x: -2, z: 28, name: 'Elmhallow' },
    ],
    npcs: [
      { id: 'forge', name: 'Brakka Emberhand', title: 'Forge Master', x: -14.2, z: -11, rot: 0.9 },
      { id: 'crucible', name: 'Ossian Quill', title: 'Keeper of the Crucible', x: -2.9, z: -12.6, rot: 0.6 },
      { id: 'shop', name: 'Old Mirelle', title: 'Shopkeeper', x: 14, z: -16.6, rot: 0 },
      { id: 'vault', name: 'Keeper Oswin', title: 'Vault', x: -15.4, z: 12, rot: 1.57 },
      { id: 'oath', name: 'Sister Averil', title: 'Keeper of Oaths', x: 17.2, z: 15.3, rot: 0.35 },
      { id: 'herald', name: 'Tamsin Larke', title: 'Herald', x: 8.6, z: 4.4, rot: 0.75 },
      { id: 'stable', name: 'Perrin Oake', title: 'Stablehand', x: 16.1, z: -1.5, rot: 0.75 },
      { id: 'guild', name: 'Ysolde Marrick', title: 'Keeper of the Rolls', x: -5.8, z: 12.6, rot: 0.75 },
    ],
    camps: [],
    paths: [[[2, -30], [0, 0], [6, 14]], [[30, 6], [0, 0], [-16, 11]], [[-13, -10], [0, 0], [14, -15]], [[-30, -7], [-14, -4], [0, 0]], [[6, 14], [4.6, 19], [-2, 30]]],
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
    portals: [{ to: 'haven', x: -62.5, z: -62.5, name: 'Haven Citadel' }, { to: 'deep', x: 64, z: 64, name: 'Thalmere' }, { to: 'gaol', x: 64, z: -64, name: 'The Wyrmgaol' }],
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
      [[20, -28], [40, -56], [64, -64]],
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
    portals: [{ to: 'deep', x: 0, z: 65, name: 'Thalmere' }, { to: 'sky', x: 64, z: -64, name: 'The Firmament' }],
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
      [[46, -32], [60, -46], [64, -64]],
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

/**
 * The forest home. Its folk live in a grove under the oldest elm, where nothing wild comes, and the wood
 * around them turns wilder toward the far corner.
 */
function buildGrove(): Zone {
  const zone: Zone = {
    id: 'grove', name: 'Elmhallow', safe: false, level: 1, fee: 0, shape: 'box', half: 72,
    spawn: { x: 44, z: 48 }, safeRadius: 21,
    circles: [
      circle('elder', 36, 38, 2.3, 0.4, 1.25), circle('crucible', 56.6, 49.4, 2.3, Math.PI / 4),
      ...([[48.5, 53], [39, 54.5], [48.6, 34], [30.6, 47.8], [56, 57.5], [34, 30.5]] as const).map(([x, z], i) => circle('lamp', x, z, 0.3, i * 2.1)),
      circle('crate', 29.8, 57.6, 1.1, 0.4), circle('cart', 58.4, 34.4, 1.35, 2.3), circle('crate', 48.2, 27.2, 1.1, 1.3),
    ],
    boxes: [
      box('forge', 24, 54.6, 3.6, 3, 4.6), box('vault', 24.6, 41, 3, 3.2, 5), box('stall', 54, 29.4, 3.4, 2, 4),
      box('fence', 38, 60, 3, 0.1, 1), box('fence', 61.5, 43, 0.1, 3, 1),
    ],
    portals: [{ to: 'haven', x: 64, z: 64, name: 'Haven Citadel' }],
    npcs: [
      { id: 'forge', name: 'Tamsin Rootwright', title: 'Forge Master', x: 29.2, z: 54, rot: 1.1, look: 'rootwright' },
      { id: 'crucible', name: 'Isolde Fenwick', title: 'Keeper of the Crucible', x: 55.2, z: 52.6, rot: 0.2, look: 'fenwick' },
      { id: 'shop', name: 'Wren Alder', title: 'Shopkeeper', x: 54, z: 32.8, rot: 0, look: 'alder' },
      { id: 'vault', name: 'Hollin Greywarden', title: 'Vault', x: 29, z: 41, rot: 1.4, look: 'greywarden' },
    ],
    camps: [
      { mob: 'thornling', x: 6, z: 56, r: 6, count: 6 },
      { mob: 'thornling', x: 56, z: 7, r: 6, count: 6 },
      { mob: 'barkback', x: -15, z: 50, r: 6, count: 6 },
      { mob: 'barkback', x: 50, z: -15, r: 6, count: 6 },
      { mob: 'poacher', x: 5, z: 30, r: 6, count: 5 },
      { mob: 'poacher', x: 29, z: 5, r: 6, count: 5 },
      { mob: 'mosswolf', x: -36, z: 36, r: 6.5, count: 6 },
      { mob: 'mosswolf', x: 35, z: -37, r: 6.5, count: 6 },
      { mob: 'treant', x: -18, z: 13, r: 6.5, count: 4 },
      { mob: 'treant', x: 12, z: -20, r: 6.5, count: 4 },
      { mob: 'mossgolem', x: -55, z: 7, r: 6.5, count: 5 },
      { mob: 'mossgolem', x: 6, z: -55, r: 6.5, count: 5 },
    ],
    paths: [
      [[64, 64], [44, 48], [42, 36], [30, 25], [10, 8], [-10, -10], [-30, -30], [-46, -46]],
      [[44, 48], [26, 47.4], [8, 46], [-12, 41], [-32, 28], [-46, 12], [-42, -14], [-30, -30]],
      [[42, 36], [45, 22], [46, -2], [40, -26], [12, -44], [-14, -42], [-30, -30]],
      [[30, 25], [12, 22], [-8, 14], [-10, -10]],
    ],
    pools: [{ x: 51.5, z: 42.5, r: 3.6 }, { x: -2, z: 1, r: 5 }, { x: -58, z: 38, r: 7 }, { x: 27, z: -14, r: 4.5 }, { x: 36, z: -60, r: 6.5 }],
    lord: { mob: 'harrowroot', at: [[-46, -46], [-44, -20], [-20, -46]], roam: { x: [-60, -8], z: [-60, -8] }, wakes: 'Old Harrowroot has pulled his feet out of the ground.', falls: 'Old Harrowroot is firewood.' },
  };
  const rand = rng(419), scatter = scatterer(zone, rand, 62, 62);
  // The ring of standing stones the forest grew around, and long before the folk of the grove.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.35, x = -46 + Math.cos(a) * 11, z = -46 + Math.sin(a) * 11; if (pathDistance(zone, x, z) > 2.4) zone.circles.push(circle('menhir', x, z, 0.8, a, 0.85 + rand() * 0.45)); }
  // Elms as old as the one in the grove, far enough apart that none stands in another's light.
  for (const [x, z, s] of [[18, 37, 1.05], [-4, 66, 1.1], [20, -2, 0.9], [66, -8, 1.1], [-24, 58, 1], [60, -40, 1.05], [-34, 6, 1.15], [2, -34, 1.1], [-60, -16, 1.2], [-16, -62, 1.15], [-24, -8, 1], [-8, -26, 1], [-62, 62, 1.2], [62, -62, 1.2]] as const) if (pathDistance(zone, x, z) > 3.6 && zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 2)) zone.circles.push(circle('elder', x, z, 1.85 * s, x * 1.7, s));
  scatter('oak', 150, 0.55, 0.85, 1.5);
  // Nobody here would plant a tree where it hides a doorway from whoever walks up to it.
  zone.circles = zone.circles.filter((c) => c.prop !== 'oak' || zone.npcs.every((n) => { const dx = c.x - n.x, dz = c.z - n.z; return dx + dz < 0 || dx + dz > 22 || Math.abs(dx - dz) > 9; }));
  scatter('stump', 24, 0.7, 0.8, 1.3);
  scatter('rock', 46, 0.9, 0.6, 1.5);
  scatter('toadstool', 46, 0.5, 0.7, 1.4);
  scatter('bush', 90, 0.55, 0.8, 1.35);
  return zone;
}

/**
 * A prison tower built to hold dragons. It has come apart: seven round floors hang on chains over the fire
 * at its foot. Six of them climb in a ring, and the last hangs in the middle.
 */
function buildGaol(): Zone {
  const RING = 48, turn = (i: number) => Math.PI / 4 + (i * Math.PI) / 3, ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'last'], kinds = ['shade', 'hornbrute', 'magus', 'chainknight', 'gargoyle', 'flayer'];
  const floors = [...Array.from({ length: 6 }, (_, i) => ({ x: Math.cos(turn(i)) * RING, z: Math.sin(turn(i)) * RING, r: 18 })), { x: 0, z: 0, r: 21 }];
  const out = { x: Math.SQRT1_2, z: Math.SQRT1_2 }, on = (i: number, a: number, d: number) => ({ x: floors[i].x + Math.cos(a) * d, z: floors[i].z + Math.sin(a) * d });
  const hop = (p: Vec, a: number, d: number): [number, number] => [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d];
  const zone: Zone = {
    id: 'gaol', name: 'The Wyrmgaol', safe: false, level: 50, fee: 1000, shape: 'box', half: 72,
    spawn: { x: floors[0].x + out.x * 9.4, z: floors[0].z + out.z * 9.4 }, safeRadius: 7,
    circles: [], boxes: [], floors,
    portals: [{ to: 'rime', x: floors[0].x + out.x * 14.2, z: floors[0].z + out.z * 14.2, name: 'Rimewold' }],
    npcs: [], camps: [], paths: [[[floors[0].x + out.x * 14, floors[0].z + out.z * 14], [floors[0].x, floors[0].z]]],
    lord: { mob: 'baldrak', at: [[-7, 4], [4, -7], [-6, -6]], roam: { x: [-12, 9], z: [-12, 9] }, wakes: 'Baldrak the Chained has pulled another link out of the wall.', falls: 'Baldrak the Chained hangs still on his chains.' },
  };
  // A stair at the edge of every floor, up to the next one, and the same stair down again.
  const stairs: Vec[] = [zone.portals[0]];
  for (let i = 0; i < 6; i++) {
    const a = Math.atan2(floors[i + 1].z - floors[i].z, floors[i + 1].x - floors[i].x), up = on(i, a, 14.6), down = on(i + 1, a + Math.PI, floors[i + 1].r - 3.4);
    zone.portals.push({ to: 'gaol', ...up, name: `Up to the ${ord[i + 1]} floor`, land: on(i + 1, a + Math.PI, floors[i + 1].r - 7.8), level: 60 + i * 10 });
    zone.portals.push({ to: 'gaol', ...down, name: `Down to the ${ord[i]} floor`, land: on(i, a, 10.2) });
    zone.paths.push([[floors[i].x, floors[i].z], [up.x, up.z]], [[down.x, down.z], [floors[i + 1].x, floors[i + 1].z]]);
    // The steps themselves, past the spot where a hero takes them.
    zone.circles.push(circle('stair', ...hop(up, a, 2.4), 1.65, a), circle('stair', ...hop(down, a + Math.PI, 2.4), 1.65, a + Math.PI));
    stairs.push(up, down);
  }
  floors.forEach((_, i) => {
    // The prisoners keep to either side of the way between the stairs.
    const [p, q] = i === 0 ? [turn(0) - 1.75, turn(0) + 2.97] : i === 6 ? [turn(5) + 1.57, turn(5) - 1.57] : [turn(i), turn(i) + Math.PI], own = kinds[Math.min(i, 5)], far = i === 6 ? 11.5 : 8.6, a = on(i, p, far), b = on(i, q, far);
    zone.camps.push({ mob: own, ...a, r: 5, count: 6 }, { mob: own, ...b, r: 4.6, count: i === 5 ? 5 : 3 });
    if (i < 5) zone.camps.push({ mob: kinds[i + 1], ...b, r: 4, count: 2 });
  });
  // Posts for the chains round every rim, cages between them, and fire by the stairs.
  floors.forEach((f, i) => {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.2 + i, { x, z } = on(i, a, f.r - 1.5);
      if (stairs.every((s) => Math.hypot(s.x - x, s.z - z) > 4.4)) zone.circles.push(circle(k % 3 === 1 ? 'cage' : 'post', x, z, k % 3 === 1 ? 1.05 : 0.75, -a, 1));
    }
    for (const s of stairs) if (Math.hypot(s.x - f.x, s.z - f.z) < f.r) { const a = Math.atan2(s.z - f.z, s.x - f.x); for (const q of [-1, 1]) zone.circles.push(circle('brazier', s.x + Math.cos(a + Math.PI / 2) * q * 3.1, s.z + Math.sin(a + Math.PI / 2) * q * 3.1, 0.7)); }
  });
  return zone;
}

/** Above the weather, where a palace came apart. Nothing holds a hero up but their own wings. */
function buildSky(): Zone {
  const zone: Zone = {
    id: 'sky', name: 'The Firmament', safe: false, level: 270, fee: 15000, shape: 'box', half: 72, wings: true,
    spawn: { x: 57, z: 57 }, safeRadius: 9,
    // The throne nobody sits on.
    circles: [], boxes: [box('temple', -57.4, -57.4, 2.3, 2.3, 7)],
    portals: [{ to: 'sands', x: 64, z: 64, name: 'Sunscar Wastes' }],
    npcs: [],
    camps: [
      { mob: 'harrier', x: 27, z: 53, r: 6.5, count: 5 },
      { mob: 'harrier', x: 53, z: 27, r: 6.5, count: 5 },
      { mob: 'skydrake', x: 1, z: 40, r: 6.5, count: 5 },
      { mob: 'skydrake', x: 40, z: 1, r: 6.5, count: 5 },
      { mob: 'starknight', x: -28, z: 54, r: 6.5, count: 5 },
      { mob: 'starknight', x: 54, z: -28, r: 6.5, count: 5 },
      { mob: 'stormroc', x: -26, z: 18, r: 6.5, count: 5 },
      { mob: 'stormroc', x: 18, z: -26, r: 6.5, count: 5 },
      { mob: 'elderdrake', x: -55, z: 22, r: 6.5, count: 4 },
      { mob: 'elderdrake', x: 22, z: -55, r: 6.5, count: 4 },
      { mob: 'duskphoenix', x: -53, z: -15, r: 6.5, count: 4 },
      { mob: 'duskphoenix', x: -15, z: -53, r: 6.5, count: 4 },
    ],
    paths: [
      [[64, 64], [44, 44], [22, 22], [0, 0], [-22, -22], [-46, -46]],
      [[22, 22], [14, 38], [-12, 46], [-36, 34], [-42, 6], [-30, -30]],
      [[22, 22], [38, 14], [46, -12], [34, -36], [6, -42], [-30, -30]],
    ],
    lord: { mob: 'vaerisyx', at: [[-46, -46], [-44, -30], [-30, -44]], roam: { x: [-60, -10], z: [-60, -10] }, wakes: 'The clouds are turning. Vaerisyx the Storm Wyrm is awake.', falls: 'Vaerisyx the Storm Wyrm falls out of the sky.' },
  };
  const rand = rng(911), scatter = scatterer(zone, rand, 60, 60);
  // What stands of the palace: its long colonnade, and the ring of the throne room.
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const t = 40 - i * 7, x = t + s * 3.7, z = t - s * 3.7; if (pathDistance(zone, x, z) > 2.6 && Math.hypot(x + 46, z + 46) > 14 && zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r)) zone.circles.push(circle('column', x, z, 0.75, i, 0.7 + rand() * 0.8)); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.2, x = -46 + Math.cos(a) * 12, z = -46 + Math.sin(a) * 12; if (pathDistance(zone, x, z) > 2.4) zone.circles.push(circle('column', x, z, 0.75, a, 0.9 + rand() * 0.6)); }
  for (const [x, z] of [[52, 60], [60, 52], [36, 41], [-26, -33], [-33, -26]] as const) zone.circles.push(circle('brazier', x, z, 0.7));
  scatter('crystal', 40, 0.8, 0.8, 1.6);
  scatter('skyrock', 64, 1.5, 0.7, 1.7);
  zone.circles = zone.circles.filter((c) => c.prop === 'column' || c.prop === 'brazier' || Math.hypot(c.x + 46, c.z + 46) > 15);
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

/** A bridge over a drop, a gate, and the hall behind it. Heroes start at the near end and have to come all the way back. */
function buildKeep(): Zone {
  const sides = (x: number, z0: number, z1: number) => [-1, 1].map((s) => box('chasm', (s * (x + 60)) / 2, (z0 + z1) / 2, (60 - x) / 2, (z1 - z0) / 2, 0));
  return {
    id: 'keep', name: "Widow's Keep", safe: false, level: 15, shape: 'box', half: 54, spawn: { x: 0, z: 47 }, safeRadius: 6,
    circles: [
      ...([[-8.6, 41], [8.6, 41], [-17, -14.5], [17, -14.5], [-17, -49.5], [17, -49.5], [-4.6, -48.5], [4.6, -48.5]] as const).map(([x, z]) => circle('brazier', x, z, 0.7)),
      ...[-19, -28.5, -38].flatMap((z) => [-10.5, 10.5].map((x) => circle('column', x, z, 1, 0, 1))),
      ...([[-4.7, 25, 0.85, 0.9], [4.6, 13.5, 0.95, 1], [-4.4, 3, 0.8, 0.85], [-15.5, -24, 1, 1.1], [15.8, -35, 1.05, 1.15], [9.2, 51, 0.9, 1]] as const).map(([x, z, r, s], i) => circle('rock', x, z, r, i * 1.7, s)),
    ],
    boxes: [
      ...sides(11, 38, 60), ...sides(6, -10, 38), ...sides(20, -60, -10),
      ...[-1, 1].map((s) => box('rampart', s * 4.6, -8, 1.4, 2, 6)),
      box('portcullis', 0, -8, 3.2, 0.9, 4.6),
    ],
    portals: [{ to: 'haven', x: -8.6, z: 47.5, name: 'Haven Citadel' }],
    npcs: [{ id: 'widow', name: 'Lady Corisande', title: 'The Widow', x: 3.4, z: 50.2, rot: 2.9 }],
    camps: [], paths: [[[0, 54], [0, -46]]],
  };
}

/** A slab hanging in a storm. Its edges fall away while the fight goes on, so `half` shrinks in every room that shows it. */
function buildMuster(): Zone {
  return {
    id: 'muster', name: 'Grey Muster', safe: false, level: 15, shape: 'box', half: 20, spawn: { x: 0, z: 0 }, safeRadius: 0,
    circles: [], boxes: [], portals: [{ to: 'haven', x: 0, z: 0, name: 'Haven Citadel' }], npcs: [], camps: [], paths: [],
  };
}

/** A ring of old stone with a pit in the middle. The walk around it is safe, and has the best view. */
function buildArena(): Zone {
  const R = 15, half = 22, mid = (R + PIT_RAIL + half) / 2;
  // The pit is 0, and the walk around it falls into quarters, so that nobody runs along the rail with their nose to it.
  const of = (x: number, z: number) => (Math.hypot(x, z) < R + PIT_RAIL / 2 ? 0 : 1 + (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0));
  const g = R + PIT_RAIL / 2, doors: Door[] = [];
  for (const s of [-1, 1]) {
    for (const t of [-1.1, 1.1]) doors.push({ x: t, z: s * g, wide: 'x', half: 0.7, between: [0, of(t, s * mid)] }, { x: s * g, z: t, wide: 'z', half: 0.7, between: [0, of(s * mid, t)] });
    doors.push({ x: 0, z: s * mid, wide: 'z', half: 2, between: [of(-1, s * mid), of(1, s * mid)] }, { x: s * mid, z: 0, wide: 'x', half: 2, between: [of(s * mid, -1), of(s * mid, 1)] });
  }
  return {
    id: 'arena', name: 'Hollowring', safe: false, level: 50, fee: 5000, shape: 'circle', half, spawn: { x: 2.5, z: 19 }, safeRadius: 4, pit: { x: 0, z: 0, r: R }, rooms: { of, doors },
    circles: ([[-13.4, -13.4], [13.4, -13.4], [-13.4, 13.4], [13.4, 13.4]] as const).map(([x, z]) => circle('brazier', x * 1.12, z * 1.12, 0.7)),
    boxes: [], portals: [{ to: 'haven', x: -8.4, z: 17.4, name: 'Haven Citadel' }],
    npcs: [{ id: 'pit', name: 'Odo Bram', title: 'Pitmaster', x: 7.6, z: 18.4, rot: 0.6 }],
    camps: [], paths: [],
  };
}

export const ZONES: Record<ZoneId, Zone> = {
  haven: buildHaven(), grove: buildGrove(), ashen: buildAshen(), rime: buildRime(), gaol: buildGaol(), spire: buildSpire(), barrow: buildBarrow(), deep: buildDeep(), sands: buildSands(), sky: buildSky(), keep: buildKeep(), muster: buildMuster(), arena: buildArena(),
};
/** A gate or a stair asks for a level. Riftblades slip through at two thirds of it. */
export const needs = (level: number, cls: ClassId) => (cls === 'riftblade' ? Math.ceil((level * 2) / 3) : level);
/** The level a hero of this class needs to enter a land. */
export const entryLevel = (id: ZoneId, cls: ClassId) => needs(ZONES[id].level, cls);
/** Lands with a smith, a shop and a vault. */
export const isTown = (id: string) => isZone(id) && ZONES[id].npcs.some((n) => n.id === 'forge');
/** Where a hero of this class first wakes. */
export const homeOf = (cls: ClassId): ZoneId => (cls === 'ranger' ? 'grove' : 'haven');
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

/** The floor a spot belongs to: the one it stands on, or the nearest. */
export function floorOf(zone: Zone, p: Vec) {
  let best = 0, least = Infinity;
  zone.floors?.forEach((f, i) => { const d = Math.hypot(p.x - f.x, p.z - f.z) - f.r; if (d < least) { least = d; best = i; } });
  return best;
}
export const sameFloor = (zone: Zone, a: Vec, b: Vec) => !zone.floors || floorOf(zone, a) === floorOf(zone, b);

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
  if (zone.pit) {
    const { r, shut } = zone.pit, dx = p.x - zone.pit.x, dz = p.z - zone.pit.z, d = Math.hypot(dx, dz);
    if (d > r - radius && d < r + PIT_RAIL + radius && (shut || Math.min(Math.abs(dx), Math.abs(dz)) > PIT_GATE - radius)) {
      const to = d < r + PIT_RAIL / 2 ? r - radius : r + PIT_RAIL + radius;
      p.x = zone.pit.x + (dx / d) * to; p.z = zone.pit.z + (dz / d) * to;
    }
  }
  if (zone.floors) {
    const f = zone.floors[floorOf(zone, p)], d = Math.hypot(p.x - f.x, p.z - f.z), most = f.r - radius;
    if (d > most) { p.x = f.x + ((p.x - f.x) / d) * most; p.z = f.z + ((p.z - f.z) / d) * most; }
    return;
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
  const { x, z, wide, half = 3 } = best as Door, clamp = (v: number, mid: number) => Math.max(mid - half, Math.min(mid + half, v));
  if (wide === 'z') { const s = of(x + 2, z) === from ? -1 : 1, k = (x - p.x) / (tx - p.x || 1); return { x: x + s * 1.4, z: clamp(k > 0 && k < 1 ? p.z + (tz - p.z) * k : z, z) }; }
  const s = of(x, z + 2) === from ? -1 : 1, k = (z - p.z) / (tz - p.z || 1);
  return { x: clamp(k > 0 && k < 1 ? p.x + (tx - p.x) * k : x, x), z: z + s * 1.4 };
}
/** Whether two spots can see each other. Only the walls of a place made of chambers are high enough to matter, and the drop between two floors. */
export const sees = (zone: Zone, a: Vec, b: Vec) => (!zone.floors || sameFloor(zone, a, b)) && (!zone.rooms || (Math.hypot(a.x - b.x, a.z - b.z) < 40 && !zone.boxes.some((w) => crosses(w, 0, a.x, a.z, b.x, b.z))));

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
