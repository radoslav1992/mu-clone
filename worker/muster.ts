import { casketOf } from '../shared/data';
import { EVENTS, MUSTER_FALLS, MUSTER_HALVES, MUSTER_MS, MUSTER_WARNING } from '../shared/events';
import type { EventView } from '../shared/protocol';
import type { Vec } from '../shared/world';
import { Contest } from './contest';
import type { Hero } from './entities';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const edge = (p: Vec) => Math.max(Math.abs(p.x), Math.abs(p.z));
const place = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const LOBBY_MS = 40_000, READY_MS = 4000, SEATS = EVENTS.muster.seats;
/** Share of a level that each fighter felled is worth, and the last place on the slab. */
const FELLED = 0.04, WON = 0.5;

/** Everyone against everyone on a slab that keeps getting smaller. All of them look the same, and the muster's own dead fill the ranks. */
export class Muster extends Contest {
  readonly id = 'muster';
  override readonly solo = true;
  private falls = 0;
  private startAt = 0;
  private ready = false;
  private winner = '';
  private field = 0;
  private words = new Map<string, string>();
  private lastPush = new Map<number, number>();
  /** Who struck a fighter last, so that a push over the edge counts for someone. */
  private struckBy = new Map<number, { by: number; at: number }>();
  private plans = new Map<number, { until: number }>();
  private nextRecruit = 0;

  override get rivals() { return this.phase === 'on'; }
  private get alive() { return [...this.at.heroes.values()].filter((h) => !h.dead); }
  private get half() { return MUSTER_HALVES[this.falls]; }
  view(): EventView {
    const at = this.startAt + (MUSTER_FALLS[this.falls] ?? 0), more = this.phase === 'on' && this.falls < MUSTER_FALLS.length;
    return {
      id: this.id, phase: this.phase, step: this.falls + 1, steps: MUSTER_HALVES.length, left: this.alive.length, until: this.until, half: this.half,
      ...(more ? { next: [MUSTER_HALVES[this.falls + 1], at] as [number, number] } : {}), ...(this.winner ? { who: this.winner } : {}),
    };
  }
  protected begin(now: number) {
    this.falls = 0;
    this.winner = '';
    this.ready = false;
    this.at.zone().half = MUSTER_HALVES[0];
    this.nextRecruit = now + 1500;
    this.set('lobby', now + LOBBY_MS);
  }
  override reset() {
    super.reset();
    this.falls = 0;
    this.winner = '';
    this.ready = false;
    this.words.clear(); this.lastPush.clear(); this.struckBy.clear(); this.plans.clear();
  }
  override joined(h: Hero) {
    super.joined(h);
    h.masked = true;
    h.gather();
    // Whoever comes back after the fight has begun has left it.
    if (this.phase !== 'lobby') return this.at.home(h, 'The muster went on without you.');
    const p = this.gap();
    h.x = p.x;
    h.z = p.z;
    // One of the dead makes room.
    if (this.at.heroes.size > SEATS) { const b = [...this.at.heroes.values()].find((o) => o.bot); if (b) this.at.dismiss(b); }
    this.at.changed();
  }
  override admits(charId: string) { return super.admits(charId) && this.phase === 'lobby'; }
  override parting(h: Hero) { return this.words.get(h.charId); }

  tick(now: number) {
    if (this.phase === 'lobby') return this.gather(now);
    if (this.phase === 'won' || this.phase === 'lost') return this.finish(now);
    if (this.phase !== 'on') return;
    const due = MUSTER_FALLS[this.falls];
    if (due !== undefined && now > this.startAt + due) this.collapse();
    const alive = this.alive;
    if (alive.length > 1 && now < this.until) return;
    const best = alive.sort((a, b) => b.hp / b.d.maxHp - a.hp / a.d.maxHp)[0];
    if (!best) return this.set('lost', now + 4000);
    this.winner = best.bot ? 'The Muster itself' : best.name;
    for (const h of alive) if (h !== best) { this.words.set(h.charId, `Time ran out. ${this.winner} had more fight left.`); }
    this.set('won', now + 12_000);
    if (!best.bot) this.at.reward(best, WON, [[casketOf(best.level), 1], ['jewel_ember', 2], ['jewel_umbral', 2], ['jewel_rift', 1], ['jewel_vital', 1]]);
  }

  // ================================================================ before the fight

  private gather(now: number) {
    const left = this.until - now, real = this.at.players();
    // The ranks fill one by one, so nobody can tell who came with a ticket.
    if (now > this.nextRecruit && real.length && this.at.heroes.size < SEATS - 2 && left > READY_MS) { this.nextRecruit = now + rnd(1200, 3600); this.enlist(real); this.at.changed(); }
    if (left > READY_MS || !real.length) return;
    if (!this.ready) {
      this.ready = true;
      while (this.at.heroes.size < SEATS) this.enlist(real);
      const all = [...this.at.heroes.values()].map((h) => ({ h, r: Math.random() })).sort((a, b) => a.r - b.r), turn = Math.random() * 6.28;
      this.field = all.length;
      all.forEach(({ h }, i) => {
        const a = turn + (i / all.length) * Math.PI * 2;
        h.x = Math.sin(a) * 14; h.z = Math.cos(a) * 14; h.f = Math.atan2(-h.x, -h.z);
        h.goal = null; h.target = 0; h.dead = false; h.hp = h.d.maxHp; h.mp = h.d.maxMp;
        // Nobody takes a step before the horn.
        h.stunUntil = this.until;
        this.at.show(h);
      });
      this.at.changed();
    }
    if (left > 0) return;
    this.startAt = now;
    this.set('on', now + MUSTER_MS);
  }
  private enlist(real: Hero[]) {
    const like = real[Math.floor(Math.random() * real.length)].level;
    const b = this.at.recruit(Math.max(10, Math.min(400, Math.round(like * rnd(0.94, 1.04)))), this.gap());
    b.masked = true;
    b.gather();
  }
  /** A spot that nobody stands on. */
  private gap(): Vec {
    const spots = Array.from({ length: 10 }, () => ({ x: rnd(-13, 13), z: rnd(-13, 13) })), room = (p: Vec) => Math.min(9, ...[...this.at.heroes.values()].map((h) => dist(h, p)));
    return spots.reduce((a, b) => (room(b) > room(a) ? b : a));
  }

  // ================================================================ the fight

  private collapse() {
    this.falls++;
    this.at.zone().half = this.half;
    for (const h of this.alive) if (edge(h) > this.half) this.over(h, h);
    this.at.changed();
  }
  /** A blow has landed. Some of them throw a fighter back, and there is not always ground to land on. */
  override struck(v: Hero, by: Hero, heavy: boolean) {
    const now = Date.now();
    this.struckBy.set(v.id, { by: by.id, at: now });
    if (now - (this.lastPush.get(v.id) ?? 0) < 1600 || Math.random() > (heavy ? 0.45 : 0.2)) return;
    this.lastPush.set(v.id, now);
    const d = dist(v, by) || 1, far = rnd(1.3, 2.3) + (heavy ? 0.6 : 0), to = { x: v.x + ((v.x - by.x) / d) * far, z: v.z + ((v.z - by.z) / d) * far };
    if (edge(to) > this.half) return this.over(v, to);
    v.x = to.x;
    v.z = to.z;
    v.goal = null;
    this.at.tell(['push', v.id, Math.round(v.x * 100) / 100, Math.round(v.z * 100) / 100]);
  }
  private over(h: Hero, to: Vec) {
    const s = this.struckBy.get(h.id), by = s && Date.now() - s.at < 5000 ? s.by : 0;
    this.at.end(h, by, { x: to.x, z: to.z });
  }
  override fell(h: Hero, by: number) {
    if (this.phase !== 'on') return;
    const left = this.alive.length, k = this.at.heroes.get(by);
    if (!h.bot) this.words.set(h.charId, `You came ${place(left + 1)} of ${this.field} in the Grey Muster.`);
    if (k && k !== h && !k.dead) {
      // Whoever wins a bout gets some breath back.
      k.hp = Math.min(k.d.maxHp, k.hp + k.d.maxHp * 0.2);
      if (!k.bot) this.at.reward(k, FELLED, []);
    }
    this.at.changed();
  }
  override left() { if (this.phase === 'on') this.at.changed(); }

  /** How the muster's own dead fight: away from edges that are about to go, and never all of them at one throat. */
  override drive(h: Hero, now: number) {
    const e = edge(h), inward = () => { const k = rnd(0.25, 0.6); h.target = 0; h.goal = { x: h.x * k + rnd(-1, 1), z: h.z * k + rnd(-1, 1) }; };
    if (this.phase !== 'on') {
      if (!h.goal && now > h.waitUntil) { h.waitUntil = now + rnd(1500, 7000); if (Math.random() < 0.6) h.goal = { x: rnd(-13, 13), z: rnd(-13, 13) }; }
      return;
    }
    const next = MUSTER_HALVES[this.falls + 1], at = this.startAt + (MUSTER_FALLS[this.falls] ?? Infinity);
    if (next && now > at - MUSTER_WARNING + (h.id % 5) * 700 && e > next - 0.8) { if (!h.goal || edge(h.goal) > next - 0.8) inward(); return; }
    const plan = this.plans.get(h.id);
    let foe = this.at.heroes.get(h.target) ?? null;
    if (foe?.dead) foe = null;
    if (!foe && h.goal && e > this.half - 3) return;
    if (!foe || !plan || now > plan.until) {
      // Now and then one sees how close the edge is, and steps away from it first.
      if (e > this.half - 2.4 && Math.random() < 0.5) { inward(); this.plans.set(h.id, { until: now + 1500 }); return; }
      const others = this.alive.filter((o) => o !== h), worth = (o: Hero) => dist(o, h) + others.filter((q) => q.target === o.id).length * 3.5 + (o.hp / o.d.maxHp) * 2 + Math.random() * 3;
      foe = others.map((o) => ({ o, w: worth(o) })).sort((a, b) => a.w - b.w)[0]?.o ?? null;
      this.plans.set(h.id, { until: now + rnd(3500, 8000) });
      h.target = foe?.id ?? 0;
      h.goal = null;
    }
    if (foe) this.at.fight(h, foe, now);
  }
}
