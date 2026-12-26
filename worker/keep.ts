import { KEEP_MOB } from '../shared/data';
import { HAND_OVER, KEEP_MS, KEEP_STEPS, RELIC, keepBoxes } from '../shared/events';
import { spireLevel, toughness } from '../shared/formulas';
import type { EventView } from '../shared/protocol';
import type { Vec } from '../shared/world';
import { Contest } from './contest';
import type { Drop, Hero, Mob } from './entities';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LOBBY_MS = 30_000;
/** Where the gate and the reliquary stand. */
const GATE: Vec = { x: 0, z: -8 }, ALTAR: Vec = { x: 0, z: -46 };

/**
 * Take the bridge, break the gate, clear the hall, break the reliquary, and carry what was in it all the way
 * back, while everything that was cut down gets up again. The fallen wake at the landing. The clock is what ends it.
 */
export class Keep extends Contest {
  readonly id = 'keep';
  override readonly exp = 1.6;
  override readonly jewels = 2;
  override readonly exalted = 0.05;
  private step = 0;
  private level = 1;
  private size = 1;
  /** Foes of this step that have yet to come, and those that have to fall before it ends. */
  private toCome = 0;
  private toFall = 0;
  private most = 0;
  private nextSpawn = 0;
  private bearer = 0;
  private relic: Drop | null = null;

  private get task() { return KEEP_STEPS[this.step - 1]; }
  view(): EventView {
    const who = this.at.heroes.get(this.bearer)?.name;
    return { id: this.id, phase: this.phase, step: this.step, steps: KEEP_STEPS.length, left: this.toFall, until: this.until, ...(who ? { who } : {}) };
  }
  override rises() { return this.phase === 'on' || this.phase === 'lobby'; }
  protected override joinable() { return this.phase === 'lobby' || (this.phase === 'on' && this.task === 'bridge'); }
  protected begin(now: number) {
    this.step = 0;
    this.at.zone().boxes = keepBoxes(false);
    this.set('lobby', now + LOBBY_MS);
  }
  override reset() {
    super.reset();
    this.step = this.toCome = this.toFall = this.bearer = 0;
    this.relic = null;
  }

  tick(now: number) {
    const all = this.at.players();
    if (this.phase === 'lobby') {
      // Whoever has a seat is waited for, but not for long.
      if (now >= this.until && all.length && (!this.expected(now) || now > this.until + 8000)) this.start(all, now);
      return;
    }
    if (this.phase === 'won' || this.phase === 'lost') return this.finish(now);
    if (this.phase !== 'on') return;
    if (now > this.until) return this.lose(now);
    this.muster(all.filter((h) => !h.dead), now);
    const b = this.at.heroes.get(this.bearer), widow = this.at.zone().npcs[0];
    if (this.task === 'carry' && b && !b.dead && Math.hypot(b.x - widow.x, b.z - widow.z) < HAND_OVER) return this.win(b, now);
    if (!this.toFall && (this.task === 'bridge' || this.task === 'hall')) this.next(now);
  }

  private start(all: Hero[], now: number) {
    this.level = Math.max(1, spireLevel(all.reduce((a, h) => a + h.level, 0) / all.length));
    this.until = now + KEEP_MS;
    this.phase = 'on';
    this.next(now);
  }
  private next(now: number) {
    this.step++;
    this.size = Math.max(1, this.at.players().length);
    const n = this.size;
    this.nextSpawn = now + 800;
    [this.toCome, this.most] = { bridge: [12 + 6 * n, 6 + 2 * n], gate: [8 + 3 * n, 2 + n], hall: [9 + 5 * n, 6 + 2 * n], reliquary: [8 + 3 * n, 3 + n], carry: [18 + 6 * n, 5 + 2 * n] }[this.task] as [number, number];
    this.toFall = this.task === 'bridge' ? this.toCome : this.task === 'hall' ? this.toCome + 1 : 0;
    if (this.task === 'gate') this.raise('portcullis', GATE);
    if (this.task === 'hall') { this.at.zone().boxes = keepBoxes(true); this.at.tell(['notice', 'The gate is down. The hall wakes.']); }
    if (this.task === 'reliquary') this.raise('reliquary', ALTAR);
    this.at.changed();
  }

  // ================================================================ the garrison

  private raise(id: string, p: Vec): Mob {
    const m = this.at.spawn(id, this.level, p.x, p.z), crowd = m.def.still || m.def.boss ? this.size ** 0.8 : 1;
    m.st = { ...m.st, hp: Math.round((m.st.hp * KEEP_MOB.hp * crowd) / toughness(m.level)), atkMin: m.st.atkMin * KEEP_MOB.atk, atkMax: m.st.atkMax * KEEP_MOB.atk };
    m.hp = m.st.hp;
    // Nothing may push the gate out of its own frame.
    if (m.def.still) { m.x = p.x; m.z = p.z; }
    return m;
  }
  private muster(alive: Hero[], now: number) {
    const foes = [...this.at.mobs.values()].filter((m) => !m.def.still);
    if (alive.length && this.toCome > 0 && now > this.nextSpawn && foes.length < this.most) {
      this.nextSpawn = now + 450;
      this.toCome--;
      const i = this.toCome, p = this.place(alive);
      this.at.tell(['call', 0, [[Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]]]);
      this.raise(i % 4 === 3 ? 'oathknight' : i % 3 === 1 ? 'bowman' : 'halberdier', p);
      // The last to come down is the one who held the hall.
      if (this.task === 'hall' && !this.toCome) { this.raise('castellan', { x: 0, z: -40 }); this.at.tell(['notice', 'The Castellan has not been relieved of his post.']); }
    }
    // They know who carries the sword.
    const prey = alive.filter((h) => Math.hypot(h.x - this.at.zone().spawn.x, h.z - this.at.zone().spawn.z) > this.at.zone().safeRadius), bearer = prey.find((h) => h.id === this.bearer);
    if (prey.length) for (const m of foes) if (!m.target && !m.returning) m.target = (bearer && Math.random() < 0.6 ? bearer : prey.reduce((a, b) => (Math.hypot(a.x - m.x, a.z - m.z) < Math.hypot(b.x - m.x, b.z - m.z) ? a : b))).id;
  }
  /** Somewhere ahead of the heroes, or behind them once there is no more ahead. */
  private place(alive: Hero[]): Vec {
    if (this.task === 'hall' || this.task === 'reliquary') return { x: rnd(-15, 15), z: rnd(-46, -15) };
    const lead = this.task === 'carry' && this.at.heroes.get(this.bearer);
    if (lead) {
      // In the way home, wherever that leads from here.
      const z = Math.min(34, lead.z + rnd(7, 16));
      return z < -12 ? { x: rnd(-14, 14), z } : { x: rnd(-4.6, 4.6), z: Math.max(-3, z) };
    }
    if (this.task === 'carry') return Math.random() < 0.5 ? { x: rnd(-15, 15), z: rnd(-44, -15) } : { x: rnd(-4.6, 4.6), z: rnd(-3, 24) };
    const front = Math.min(...alive.map((h) => h.z)), z = front - rnd(8, 15);
    return { x: rnd(-4.6, 4.6), z: z > -4.5 ? Math.min(30, z) : Math.min(30, front + rnd(7, 14)) };
  }
  override killed(m: Mob) {
    if (this.phase !== 'on') return;
    const still = m.def.still;
    if (!still && this.toFall > 0) { this.toFall--; this.at.changed(); }
    if (still && this.task === 'gate') this.next(Date.now());
    else if (still && this.task === 'reliquary') { this.next(Date.now()); this.lay(m.x, m.z + 1.6, 'The Dawnbrand is free. Carry it to the Widow.'); }
  }

  // ================================================================ the Dawnbrand

  private lay(x: number, z: number, word: string) {
    this.bearer = 0;
    this.relic = this.at.drop(RELIC, x, z);
    this.at.tell(['notice', word]);
    this.at.changed();
  }
  override takes(h: Hero, d: Drop) {
    if (d.b !== RELIC) return null;
    if (d !== this.relic || h.bot || h.dead) return false;
    this.relic = null;
    this.bearer = h.id;
    h.bearer = true;
    this.at.tell(['notice', `${h.name} carries the Dawnbrand.`]);
    this.at.changed();
    return true;
  }
  /** The sword stays behind when its bearer falls or leaves. */
  private loosen(h: Hero) {
    if (h.id !== this.bearer) return;
    h.bearer = false;
    if (this.phase === 'on') this.lay(h.x, h.z, `${h.name} has let the Dawnbrand fall.`);
    else this.bearer = 0;
  }
  override fell(h: Hero) { this.loosen(h); }
  override left(h: Hero) { this.loosen(h); }

  // ================================================================ the end

  private win(bearer: Hero, now: number) {
    this.at.clear();
    this.set('won', now + 16_000);
    bearer.bearer = false;
    for (const h of this.at.players()) this.at.reward(h, h === bearer ? 1 : 0.75, [['jewel_ember', 2], ['jewel_umbral', 2], ['jewel_rift', 2], ...(h === bearer ? [['jewel_vital', 1] as const] : [])]);
  }
  private lose(now: number) {
    this.at.clear();
    const b = this.at.heroes.get(this.bearer);
    if (b) b.bearer = false;
    this.set('lost', now + 8000);
  }
}
