// Zone layouts. Both sides build the same obstacles from the same seed, so the client can predict
// movement and the server can enforce it.

export type ZoneId = 'haven' | 'ashen' | 'spire';
export type PropKind = 'tree' | 'pine' | 'rock' | 'column' | 'grave' | 'brazier' | 'statue' | 'house' | 'pillar' | 'crate' | 'forge' | 'stall' | 'vault' | 'gate' | 'well';

export interface Circle { x: number; z: number; r: number; prop: PropKind; rot: number; s: number }
export interface Box { x: number; z: number; hw: number; hd: number; prop: PropKind; rot: number; h: number }
export interface Portal { to: ZoneId; x: number; z: number; name: string }
export interface Npc { id: 'forge' | 'shop' | 'vault'; name: string; title: string; x: number; z: number; rot: number }
export interface Camp { mob: string; x: number; z: number; r: number; count: number }

export interface Zone {
  id: ZoneId;
  name: string;
  safe: boolean;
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
    id: 'haven', name: 'Haven Citadel', safe: true, shape: 'box', half: 32,
    spawn: { x: 6, z: 10 }, safeRadius: 999,
    circles: [
      circle('statue', 0, 0, 3.1),
      ...([[-8, -8], [8, -8], [-8, 8], [8, 8], [-22, 2], [2, -22], [22, -4], [-4, 22]] as const).map(([x, z]) => circle('brazier', x, z, 0.7)),
      circle('well', 20, 20, 1.7),
      circle('crate', 21, -14, 1.1, 0.4), circle('crate', -13, 20.5, 1.1, 1.1), circle('crate', -24, -11, 1.1, 0.8),
    ],
    boxes: [
      box('forge', -20, -14, 4.5, 3.4, 5), box('stall', 14, -20, 3.6, 2, 4),
      box('vault', -20, 12, 3, 4, 6),
      box('house', -27, -26, 4, 4.5, 6), box('house', -27, 25, 4, 5, 6.5), box('house', 26, -26, 4.5, 4, 6),
      box('house', -10, -28, 5, 3, 5.5), box('house', -28.5, 1, 2.6, 4, 5),
    ],
    portals: [
      { to: 'ashen', x: 2, z: -28, name: 'Ashen Plains' },
      { to: 'spire', x: 28, z: 6, name: 'Crimson Spire' },
    ],
    npcs: [
      { id: 'forge', name: 'Brakka Emberhand', title: 'Forge Master', x: -14.2, z: -11, rot: 0.9 },
      { id: 'shop', name: 'Old Mirelle', title: 'Shopkeeper', x: 14, z: -16.6, rot: 0 },
      { id: 'vault', name: 'Keeper Oswin', title: 'Vault', x: -15.4, z: 12, rot: 1.57 },
    ],
    camps: [],
    paths: [[[2, -30], [0, 0], [6, 14]], [[30, 6], [0, 0], [-16, 11]], [[-13, -10], [0, 0], [14, -15]]],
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

function buildAshen(): Zone {
  const zone: Zone = {
    id: 'ashen', name: 'Ashen Plains', safe: false, shape: 'box', half: 72,
    spawn: { x: 60, z: 60 }, safeRadius: 9,
    circles: [], boxes: [],
    portals: [{ to: 'haven', x: 66, z: 66, name: 'Haven Citadel' }],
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
      [[66, 66], [50, 46], [36, 29], [12, 30], [0, 0], [-22, -22], [-54, -54]],
      [[12, 30], [-14, 28], [-34, 8], [-22, -22]],
      [[36, 29], [44, 18], [34, -14], [8, -32], [-22, -22]],
    ],
  };
  const rand = rng(97);
  const clear = (x: number, z: number, pad: number) =>
    Math.hypot(x - 63, z - 63) > 9 + pad &&
    pathDistance(zone, x, z) > 2.6 + pad &&
    zone.camps.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 0.5 + pad) &&
    zone.circles.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + pad + 1.7);
  const scatter = (prop: PropKind, n: number, r: number, sMin: number, sMax: number) => {
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const x = (rand() * 2 - 1) * 70, z = (rand() * 2 - 1) * 70;
      const s = sMin + rand() * (sMax - sMin);
      if (!clear(x, z, r * s)) continue;
      zone.circles.push(circle(prop, x, z, r * s, rand() * 6.28, s));
      i++;
    }
  };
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
    id: 'spire', name: 'Crimson Spire', safe: false, shape: 'circle', half: 24,
    spawn: { x: 0, z: 4 }, safeRadius: 0, circles, boxes: [],
    portals: [{ to: 'haven', x: 0, z: 0, name: 'Haven Citadel' }],
    npcs: [], camps: [], paths: [],
  };
}

export const ZONES: Record<ZoneId, Zone> = { haven: buildHaven(), ashen: buildAshen(), spire: buildSpire() };
export const isZone = (z: unknown): z is ZoneId => z === 'haven' || z === 'ashen' || z === 'spire';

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

/** Moves `p` one step toward the goal, sliding around obstacles. Returns true on arrival. */
export function step(zone: Zone, p: Vec, tx: number, tz: number, dist: number, radius = HERO_RADIUS): boolean {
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
