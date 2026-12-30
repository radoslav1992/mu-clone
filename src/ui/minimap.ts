import { MOBS } from '../../shared/data';
import { MUSTER_HALVES, isEvent } from '../../shared/events';
import { BALL } from '../../shared/ball';
import { PIT_GATE, PIT_RAIL, ZONES, sameFloor, type PropKind, type Zone, type ZoneId } from '../../shared/world';
import type { Game } from '../game';
import { gateColor } from '../gfx/gate';
import { PARTY_COLOR } from '../gfx/overlay';
import { isTouch, store } from '../state';
import { h, press } from './dom';

/**
 * The round map in the corner and the large one behind M. Both are turned an eighth of a circle, like the
 * camera, so up on the map is up on the screen.
 */
const TURN = Math.PI / 4, D = Math.SQRT1_2, MARGIN = 3;
/** Metres from the middle of the round map to its rim. */
const REACH = 25;
const GROUND: Record<ZoneId, { land: string; path: string; speck: string; edge: string }> = {
  haven: { land: '#3c4a2b', path: '#85796a', speck: '#4c5c36', edge: '#a4957e' },
  grove: { land: '#2c4526', path: '#7a6a4a', speck: '#385630', edge: '#93a868' },
  ashen: { land: '#40342d', path: '#77624f', speck: '#51423a', edge: '#8c7763' },
  rime: { land: '#7e92a3', path: '#a6b4be', speck: '#90a3b2', edge: '#cfdbe3' },
  gaol: { land: '#5a5049', path: '#7d7066', speck: '#665b53', edge: '#a8988a' },
  barrow: { land: '#2f3134', path: '#5a5852', speck: '#3a3c3e', edge: '#8a8478' },
  deep: { land: '#1f4a4c', path: '#5c8580', speck: '#295c5a', edge: '#8fc4b8' },
  sands: { land: '#a98350', path: '#cdb184', speck: '#b8925c', edge: '#e6cd9c' },
  sky: { land: '#565a86', path: '#c4c4dc', speck: '#6a6e9c', edge: '#dcdcf4' },
  spire: { land: '#46292c', path: '#6e4644', speck: '#553236', edge: '#a35a52' },
  keep: { land: '#4a5058', path: '#6c7178', speck: '#545b64', edge: '#8d97a4' },
  arena: { land: '#c0a070', path: '#8a7a68', speck: '#cdae80', edge: '#e0c8a0' },
  muster: { land: '#6a6a72', path: '#7c7c84', speck: '#74747d', edge: '#c0b8d8' },
};
const PROP: Partial<Record<PropKind, [fill: string, radius: number]>> = {
  lectern: ['#7a5a40', 0.8], stair: ['#b8a898', 1.3], tree: ['#241d18', 0.9], pine: ['#24402f', 1.15], oak: ['#22361b', 2.1], bush: ['#2b4221', 0.9], rock: ['#6b655f', 1], column: ['#a39b8d', 0.9], grave: ['#8d877c', 0.6],
  pillar: ['#8c7a72', 1.4], brazier: ['#ff9a3c', 0.7], crystal: ['#6fa5b5', 0.65], well: ['#54707c', 1.7], cart: ['#6e4f35', 1.2], crate: ['#6e4f35', 1], statue: ['#4d86a3', 3.1], shrine: ['#d8cbb0', 1.9], crucible: ['#2fc4ac', 2.1],
  pier: ['#8f8a80', 1], tomb: ['#77726a', 1.1], idol: ['#c9a25a', 1.9], coral: ['#c4574a', 0.8], kelp: ['#4f7a38', 0.7], shell: ['#d8d0c0', 0.8], vent: ['#3a3430', 0.8], dune: ['#bf9860', 3.4], cactus: ['#4f7238', 0.6], palm: ['#3f6a2c', 1.5], rib: ['#f0e4c8', 0.6], obelisk: ['#8a5f2c', 1],
  elder: ['#1f3a18', 3.4], stump: ['#6a5236', 0.6], toadstool: ['#c8643a', 0.6], menhir: ['#8f948c', 1], cage: ['#38322e', 1.1], post: ['#38322e', 0.7], skyrock: ['#8a88a8', 1.3],
};
const MARK = { foe: '#ff5240', hero: '#8dff9a', npc: '#ffd36b', portal: '#8cc0ff', loot: '#fff3a8', me: '#fff8e4', mate: PARTY_COLOR };

/** Paints a zone's lie of the land once, not yet turned, at `px` pixels to the metre. */
function paint(zone: Zone, px: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, H = zone.half, col = GROUND[zone.id], round = zone.shape === 'circle';
  c.width = c.height = Math.round((H + MARGIN) * 2 * px);
  g.scale(px, px);
  g.translate(H + MARGIN, H + MARGIN);
  const disc = (x: number, z: number, r: number) => { g.beginPath(); g.arc(x, z, r, 0, 7); };
  const area = () => { if (zone.floors) { g.beginPath(); for (const f of zone.floors) { g.moveTo(f.x + f.r, f.z); g.arc(f.x, f.z, f.r, 0, 7); } } else if (round) disc(0, 0, H); else { g.beginPath(); g.rect(-H, -H, H * 2, H * 2); } };
  g.save();
  area();
  g.fillStyle = col.land;
  g.fill();
  g.clip();
  // Uneven ground, from a fixed sequence so the map looks the same every time.
  g.fillStyle = col.speck;
  g.globalAlpha = 0.35;
  for (let i = 0, a = 1; i < H * 6; i++) { a = (a * 16807) % 2147483647; const b = (a * 16807) % 2147483647; disc((a / 2147483647 - 0.5) * H * 2, (b / 2147483647 - 0.5) * H * 2, 0.8 + (a % 23) / 10); g.fill(); a = b; }
  g.globalAlpha = 1;
  g.fillStyle = g.strokeStyle = col.path;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 4.2;
  for (const p of zone.paths) { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
  if (zone.id === 'haven') { disc(0, 0, 7.8); g.fill(); }
  // The walk, the rail with its four gates, and the ring in the sand.
  if (zone.pit) {
    const mid = zone.pit.r + PIT_RAIL / 2, cut = Math.asin((PIT_GATE + 0.4) / mid);
    g.lineWidth = H - mid; g.beginPath(); g.arc(0, 0, (H + mid) / 2, 0, 7); g.stroke();
    g.lineCap = 'butt'; g.lineWidth = PIT_RAIL + 0.3; g.strokeStyle = '#4a3426';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, mid, i * (Math.PI / 2) + cut, (i + 1) * (Math.PI / 2) - cut); g.stroke(); }
    g.lineWidth = 0.8; g.globalAlpha = 0.5; g.beginPath(); g.arc(0, 0, 5.3, 0, 7); g.stroke();
  }
  g.globalAlpha = 0.4;
  for (const k of zone.camps) { disc(k.x, k.z, k.r); g.fill(); }
  g.globalAlpha = 1;
  for (const p of zone.pools ?? []) { disc(p.x, p.z, p.r); g.fillStyle = zone.id === 'sands' ? '#2f7a78' : '#4f86a5'; g.fill(); g.lineWidth = 0.5; g.strokeStyle = zone.id === 'sands' || zone.id === 'grove' ? '#7fa05a' : '#cdeefa'; g.stroke(); }
  g.strokeStyle = 'rgb(12 9 10 / .75)';
  g.lineWidth = 0.35;
  for (const k of zone.circles) { const [fill, r] = PROP[k.prop] ?? ['#777', k.r]; disc(k.x, k.z, r * k.s); g.fillStyle = fill; g.fill(); if (r > 1.2) g.stroke(); }
  // Rings that will fall, and the drop on both sides of a bridge.
  if (zone.id === 'muster') { g.lineWidth = 0.3; for (const n of MUSTER_HALVES) if (n < H) g.strokeRect(-n, -n, n * 2, n * 2); }
  for (const b of zone.boxes) if (b.prop === 'chasm') { g.fillStyle = '#0d1016'; g.fillRect(b.x - b.hw, b.z - b.hd, b.hw * 2, b.hd * 2); g.lineWidth = 0.8; g.strokeStyle = col.edge; g.strokeRect(b.x - b.hw, b.z - b.hd, b.hw * 2, b.hd * 2); }
  for (const b of zone.boxes) {
    if (b.prop === 'chasm') continue;
    g.save();
    g.translate(b.x, b.z);
    g.fillStyle = b.prop === 'portcullis' ? '#b8863c' : b.prop === 'rampart' ? '#9aa4b0' : b.prop === 'house' || b.prop === 'forge' || b.prop === 'stall' || b.prop === 'vault' || b.prop === 'fence' ? (zone.id === 'rime' ? '#5d4a43' : '#6d3c30') : { barrow: '#85817a', deep: '#8fb0a4', sands: '#7c5830' }[zone.id as string] ?? '#6d3c30';
    g.fillRect(-b.hw, -b.hd, b.hw * 2, b.hd * 2);
    // The ridge of the roof and its shaded side.
    const long = b.hw > b.hd;
    g.fillStyle = 'rgb(0 0 0 / .28)';
    g.fillRect(-b.hw, -b.hd, long ? b.hw * 2 : b.hw, long ? b.hd : b.hd * 2);
    g.lineWidth = 0.5;
    g.strokeStyle = '#150f0e';
    g.strokeRect(-b.hw, -b.hd, b.hw * 2, b.hd * 2);
    g.restore();
  }
  g.restore();
  if (zone.id === 'keep') return c;
  area();
  g.lineWidth = 1;
  g.strokeStyle = col.edge;
  g.stroke();
  return c;
}

const small = new Map<ZoneId, HTMLCanvasElement>();
/** A thumbnail of a land, turned the way the map shows it. */
export function landPicture(id: ZoneId, size: number) {
  const zone = ZONES[id], c = h('canvas', { width: size * 2, height: size * 2, 'aria-hidden': 'true' }), g = c.getContext('2d')!, k = size / ((zone.half + MARGIN) * Math.SQRT2);
  let base = small.get(id);
  if (!base) small.set(id, (base = paint(zone, 2)));
  g.translate(size, size);
  g.rotate(TURN);
  g.scale(k, k);
  g.drawImage(base, -zone.half - MARGIN, -zone.half - MARGIN, (zone.half + MARGIN) * 2, (zone.half + MARGIN) * 2);
  return c;
}

/** Sets a canvas to a size in CSS pixels, sharp on dense screens, and returns its pen scaled to match. */
function pen(c: HTMLCanvasElement, size: number) {
  const k = Math.min(2, devicePixelRatio || 1), n = Math.round(size * k);
  if (c.width !== n) c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, size, size);
  return g;
}

export class MiniMap {
  private small = h('canvas');
  private marks = h('canvas');
  private land = h('canvas');
  private words = h('canvas');
  el = press(h('button', { class: 'map', 'aria-label': 'Map', 'aria-pressed': 'false', title: isTouch ? null : 'Map (M)' }, this.small, h('i')), () => this.toggle());
  /** The whole zone, laid over the game. It takes no clicks, so the fight goes on underneath. */
  sheet = h('div', { class: 'sheet', hidden: true, 'aria-hidden': 'true' }, this.land, this.marks, this.words);
  private base: HTMLCanvasElement | null = null;
  private px = 0;
  private zone: Zone = ZONES.haven;
  private at = 0;
  private laid = '';
  private shape = '';

  constructor(private game: Game) {
    // The ground itself changes in an event: a gate opens, an edge falls away.
    const again = () => {
      const z = ZONES[store.zone], shape = `${z.id}|${z.half}|${z.boxes.length}`;
      if (this.base && this.shape === shape) return;
      this.shape = shape;
      this.zone = ZONES[store.zone];
      this.px = this.zone.half > 40 ? 6 : 10;
      this.base = paint(this.zone, this.px);
      this.laid = '';
    };
    store.on('zone', again);
    store.on('event', again);
  }

  get open() { return !this.sheet.hidden; }
  toggle(on = !this.open) {
    this.sheet.hidden = !on;
    this.el.setAttribute('aria-pressed', String(on));
    this.at = 0;
  }

  /** Called every frame. The map itself is redrawn about twenty times a second. */
  tick(now: number) {
    const me = this.game.self;
    if (!this.base || !me || now - this.at < 48) return;
    this.at = now;
    this.corner(me.x, me.z, now);
    if (this.open) this.whole(now);
  }

  private corner(mx: number, mz: number, now: number) {
    const size = this.small.clientWidth;
    if (!size) return;
    const g = pen(this.small, size), c = size / 2, k = c / REACH, far = (this.zone.half + MARGIN) * this.px;
    g.fillStyle = '#0c0a0d';
    g.fillRect(0, 0, size, size);
    g.save();
    g.translate(c, c);
    g.rotate(TURN);
    g.scale(k / this.px, k / this.px);
    g.drawImage(this.base!, -mx * this.px - far, -mz * this.px - far);
    g.restore();
    const spot = (x: number, z: number): [number, number] => [c + (x - mx - z + mz) * D * k, c + (x - mx + z - mz) * D * k];
    // Gates out of sight wait on the rim, so the way home is never a guess.
    this.marksOn(g, spot, now, Math.max(0.8, size / 150), (x, y) => {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), rim = c - 9;
      return d > rim ? [c + (dx / d) * rim, c + (dy / d) * rim] : [x, y];
    });
  }

  private whole(now: number) {
    const size = this.sheet.clientWidth, zone = this.zone, span = (zone.shape === 'circle' ? zone.half : zone.half * Math.SQRT2) + 2, k = size / 2 / span, c = size / 2;
    if (!size) return;
    const spot = (x: number, z: number): [number, number] => [c + (x - z) * D * k, c + (x + z) * D * k];
    const laid = `${zone.id}${size}`;
    if (this.laid !== laid) {
      this.laid = laid;
      const g = pen(this.land, size), far = zone.half + MARGIN;
      g.save();
      g.translate(c, c);
      g.rotate(TURN);
      g.scale(k, k);
      g.drawImage(this.base!, -far, -far, far * 2, far * 2);
      g.restore();
      this.names(pen(this.words, size), spot, size);
    }
    this.marksOn(pen(this.marks, size), spot, now, Math.max(0.9, Math.min(1.3, size / 520)), (x, y) => [x, y]);
  }

  /** Names of places. On a small screen a name that would cover another tries the next spot, and gives way if none is free. */
  private names(g: CanvasRenderingContext2D, spot: (x: number, z: number) => [number, number], size: number) {
    const f = Math.max(10, Math.min(14, size / 48)), taken: [number, number, number, number][] = [];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgb(10 7 8 / .9)';
    g.lineWidth = 3.5;
    const put = (x: number, z: number, lines: string[], color: string, shifts: number[]) => {
      const [sx, sy] = spot(x, z), lh = f * 1.2;
      g.font = `${f}px Tahoma, Verdana, sans-serif`;
      const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 6, t = lines.length * lh;
      for (const by of shifts) {
        const dy = by + (Math.sign(by) * t) / 2, cx = Math.max(w / 2, Math.min(size - w / 2, sx)), cy = Math.max(t / 2, Math.min(size - t / 2, sy + dy));
        if (taken.some(([a, b, tw, th]) => Math.abs(a - cx) < (tw + w) / 2 && Math.abs(b - cy) < (th + t) / 2)) continue;
        taken.push([cx, cy, w, t]);
        lines.forEach((l, i) => { const y = cy - t / 2 + lh * (i + 0.5); g.strokeText(l, cx, y); g.fillStyle = i ? '#d9ccb0' : color; g.fillText(l, cx, y); });
        return;
      }
    };
    // Stairs only lead about the same land, so they go unnamed and the floors are named instead.
    this.zone.floors?.forEach((f, i, all) => put(f.x, f.z, [i === all.length - 1 ? 'Last floor' : `${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][i]} floor`], '#e6dccf', [0]));
    if (!isEvent(this.zone.id) || this.zone.id === 'keep') for (const p of this.zone.portals) if (!p.land) put(p.x, p.z, [p.name], '#c5dcff', [9, -9]);
    for (const n of this.zone.npcs) put(n.x, n.z, [n.title], '#ffe09a', [7, -7]);
    // Where floors are small, one name stands for every camp of its kind on the floor.
    const crowded = this.zone.floors, once = this.zone.camps.filter((k, i, all) => !crowded || all.findIndex((q) => q.mob === k.mob && sameFloor(this.zone, q, k)) === i);
    for (const k of once) put(k.x, k.z, [MOBS[k.mob].name, `Level ${MOBS[k.mob].level}`], '#ffb3a2', [0, 4, -4, 14, -14]);
  }

  private marksOn(g: CanvasRenderingContext2D, spot: (x: number, z: number) => [number, number], now: number, s: number, hold: (x: number, y: number) => [number, number]) {
    const { game, zone } = this;
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgb(8 5 6 / .9)';
    const dot = ([x, y]: [number, number], r: number, color: string) => { g.beginPath(); g.arc(x, y, r * s, 0, 7); g.fillStyle = color; g.fill(); g.stroke(); };
    const gem = ([x, y]: [number, number], r: number, color: string) => { r *= s; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fillStyle = color; g.fill(); g.stroke(); };
    if (!isEvent(zone.id) || zone.id === 'keep') for (const p of zone.portals) {
      const at = hold(...spot(p.x, p.z));
      dot(at, p.land ? 3.6 : 5, p.land ? (p.level ? '#ffc070' : '#a88a70') : gateColor(zone.id, p.to));
      dot(at, p.land ? 1.4 : 2.2, '#1a2440');
    }
    for (const n of zone.npcs) gem(spot(n.x, n.z), 5, MARK.npc);
    for (const d of game.spoils) if (d.k === 'item') gem(spot(d.x, d.z), 3.4, MARK.loot);
    for (const a of game.actors.values()) {
      if (a === game.self || a.dying >= 0) continue;
      if (a.master) { if (a.master === game.meId) dot(spot(a.x, a.z), 2.6, MARK.hero); }
      else if (a.mob) dot(spot(a.x, a.z), a.mob.boss ? 5.5 + Math.sin(now / 260) : a.mob.gilt === 'lead' ? 5 : a.mob.gilt ? 3.7 : 2.9, a.mob.boss ? '#ff2a4a' : a.mob.gilt ? '#ffc83a' : MARK.foe);
      else if (a.hero && !game.isMate(a)) dot(spot(a.x, a.z), 3.2, game.sideColor(a.id) ?? (game.foe(a) ? MARK.foe : MARK.hero));
    }
    // The goals in the colours of whoever keeps them, and the ball over everything else.
    if (game.field) {
      const { dyes, at } = game.field, { r } = zone.pit!;
      g.lineWidth = 3.4 * s;
      dyes.forEach((dye, i) => { const x = i ? r : -r; g.strokeStyle = dye; g.beginPath(); g.moveTo(...spot(x, -BALL.mouth)); g.lineTo(...spot(x, BALL.mouth)); g.stroke(); });
      g.lineWidth = 1.2; g.strokeStyle = 'rgb(8 5 6 / .9)';
      dot(spot(at.x, at.z), 4, '#fff3d6');
    }
    // Drawn last and held on the rim when far away, so a party can find each other.
    for (const a of game.actors.values()) if (a !== game.self && game.isMate(a)) dot(hold(...spot(a.x, a.z)), 4.4, MARK.mate);
    const me = game.self!, [x, y] = spot(me.x, me.z);
    g.save();
    g.translate(x, y);
    // A hero who faces straight up the screen is turned 225 degrees from the world's +z.
    g.rotate(-me.facing - Math.PI * 0.75);
    g.beginPath();
    g.moveTo(0, -8 * s);
    g.lineTo(5.4 * s, 6 * s);
    g.lineTo(0, 3 * s);
    g.lineTo(-5.4 * s, 6 * s);
    g.closePath();
    g.fillStyle = MARK.me;
    g.fill();
    g.stroke();
    g.restore();
  }
}
