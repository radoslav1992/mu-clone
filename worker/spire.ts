import { SPIRE_MOB } from '../shared/data';
import { SPIRE_WAVES, eventWindow } from '../shared/events';
import { spireLevel, toughness } from '../shared/formulas';
import type { EventView } from '../shared/protocol';
import { Contest } from './contest';

/** Seven waves in a round arena. Whoever falls is out. */
export class Spire extends Contest {
  readonly id = 'spire';
  override readonly exp = 1.6;
  override readonly jewels = 2;
  override readonly exalted = 0.05;
  private wave = 0;
  private level = 1;
  private queue: { mob: string; level: number }[] = [];
  private nextSpawn = 0;

  view(): EventView { return { id: this.id, phase: this.phase, step: this.wave, steps: SPIRE_WAVES, left: this.at.mobs.size + this.queue.length, until: this.until }; }
  override admits() { return this.phase === 'lobby' || this.phase === 'on' || eventWindow(Date.now(), this.at.hours()).open; }
  override joined() { if (this.phase === 'closed') this.begin(Date.now()); }
  protected begin(now: number) { this.wave = 0; this.set('lobby', now + 20_000); }
  override reset() { super.reset(); this.wave = 0; this.queue = []; }

  tick(now: number) {
    const alive = this.at.players().filter((h) => !h.dead);
    if (this.phase === 'lobby') { if (now >= this.until && alive.length) this.next(1, now); return; }
    if (this.phase === 'won' || this.phase === 'lost') return this.finish(now);
    if (this.phase !== 'on') return;
    if (this.queue.length && now > this.nextSpawn) {
      this.nextSpawn = now + 250;
      const { mob, level } = this.queue.shift()!, a = Math.random() * Math.PI * 2, m = this.at.spawn(mob, level, Math.cos(a) * 21.5, Math.sin(a) * 21.5);
      m.st = { ...m.st, hp: Math.round((m.st.hp * SPIRE_MOB.hp) / toughness(m.level)), atkMin: m.st.atkMin * SPIRE_MOB.atk, atkMax: m.st.atkMax * SPIRE_MOB.atk };
      m.hp = m.st.hp;
    }
    if (!alive.length || now > this.until) {
      this.at.clear();
      this.queue = [];
      this.set('lost', now + 6000);
    } else if (!this.at.mobs.size && !this.queue.length) {
      if (this.wave < SPIRE_WAVES) return this.next(this.wave + 1, now);
      this.set('won', now + 15_000);
      for (const h of alive) this.at.reward(h, 0.75, [['jewel_ember', 3], ['jewel_umbral', 2], ['jewel_rift', 1], ['jewel_vital', 1]]);
    }
  }

  private next(n: number, now: number) {
    const heroes = this.at.players().filter((h) => !h.dead);
    if (n === 1) this.level = spireLevel(heroes.reduce((a, h) => a + h.level, 0) / heroes.length);
    const level = Math.max(1, this.level - 3 + n), last = n === SPIRE_WAVES;
    const kinds = [['rattlebone'], ['rattlebone', 'goblin'], ['warden', 'goblin'], ['reaver', 'warden'], ['reaver', 'dread'], ['dread', 'champion'], ['champion']][n - 1];
    this.queue = Array.from({ length: 4 + n + heroes.length * 2 }, (_, i) => ({ mob: kinds[i % kinds.length], level }));
    if (last) this.queue.unshift({ mob: 'crimson_warden', level: level + 2 });
    this.wave = n;
    this.nextSpawn = now + 1500;
    this.set('on', now + (last ? 180_000 : 90_000));
  }
}
