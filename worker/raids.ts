import { MOBS } from '../shared/data';
import { HOSTS, HOST_MEN, WYRM, WYRM_LEVEL, marchRoute, raidAt, type Raid } from '../shared/raids';
import { resolve, type Vec } from '../shared/world';
import type { Hero, Mob } from './entities';
import { mark, type Ground } from './lords';

export interface Field extends Ground {
  timing(): { periodMs: number; openMs: number };
  store: SyncKvStorage;
  /** Takes a monster off the field without a fight or a reward. */
  vanish(m: Mob): void;
}
/** Which raid came to this land last, and which of its seats have been emptied. A room that sleeps must not deal the host again. */
interface Memory { n: number; gone: number[] }

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Metres a second on the wing, how long it fights on foot, and the share of its health that sends it back up. */
const FLIGHT = 10.5, ON_FOOT_MS = 23_000, SCARED = 0.22;

export class Raids {
  private run: Raid | null = null;
  private seats = new Map<number, number>();
  private route: Vec[] = [];
  private leg = 0;
  private restUntil = 0;
  private lookAt = 0;
  // The wyrm's own affairs.
  private way: Vec | null = null;
  private passes = 0;
  private breathed = false;
  private downUntil = 0;
  private hpDown = 0;
  private prey: Hero | null = null;

  constructor(private at: Field) {}

  /** Whether this one belongs to a raid. */
  owns(m: Mob) { return this.seats.has(m.id); }

  tick(dt: number, now: number) {
    const wyrm = this.run?.kind === 'wyrm' ? this.members()[0] : undefined;
    if (wyrm) this.fly(wyrm, dt, now);
    if (now < this.lookAt) return;
    this.lookAt = now + 1000;
    if (this.run && now > this.run.until) this.leave();
    if (!this.run) this.arrive(now);
    if (this.run?.kind === 'host') this.march(now);
  }

  /** The room has gone to sleep. What is left of the raid is dealt again if somebody comes back in time. */
  forget() {
    for (const m of this.members()) this.at.vanish(m);
    this.run = null;
    this.seats.clear();
  }

  fell(m: Mob, killer: string) {
    const seat = this.seats.get(m.id);
    if (seat === undefined || !this.run) return;
    this.seats.delete(m.id);
    const old = this.at.store.get<Memory>('raid');
    this.at.store.put<Memory>('raid', { n: this.run.n, gone: [...(old?.n === this.run.n ? old.gone : []), seat] });
    if (this.run.kind === 'wyrm') return this.at.tell(['notice', `Scaurn the Red Raider has fallen to ${killer}.`]);
    if (!this.seats.size) this.at.tell(['notice', 'The Gilded Host is broken. Not one of them will march home.']);
    else if (m.def.gilt === 'lead') this.at.tell(['notice', `The ${m.def.name} has fallen to ${killer}.`]);
  }

  private members() { return [...this.seats.keys()].map((id) => this.at.mobs.get(id)).filter((m): m is Mob => !!m); }

  private arrive(now: number) {
    const { periodMs, openMs } = this.at.timing(), raid = raidAt(now, periodMs, openMs), zone = this.at.zone();
    if (!raid?.open || !raid.lands.includes(zone.id)) return;
    const past = this.at.store.get<Memory>('raid'), gone = past?.n === raid.n ? past.gone : [];
    this.run = raid;
    if (raid.kind === 'host') {
      const { men, lead } = HOSTS[zone.id]!;
      this.route = marchRoute(zone.id);
      this.leg = Math.floor(Math.random() * this.route.length);
      const from = this.route[this.leg];
      this.leg = (this.leg + 1) % this.route.length;
      this.restUntil = now + 4000;
      for (let seat = 0; seat <= HOST_MEN; seat++) {
        if (gone.includes(seat)) continue;
        const p = place(from, seat, 0), m = this.at.spawn(seat ? men : lead, MOBS[seat ? men : lead].level, p.x, p.z);
        // The ranks step out a little faster than their captain, so they keep up.
        m.pace = seat ? 0.62 : 0.45;
        this.seats.set(m.id, seat);
      }
    } else if (!gone.length) {
      const edge = zone.half * 0.8, a = rnd(2.6, 5.2), m = this.at.spawn(WYRM, WYRM_LEVEL[zone.id]!, Math.cos(a) * edge, Math.sin(a) * edge);
      m.aloft = true;
      this.seats.set(m.id, 0);
      this.way = null;
      this.passes = 0;
      this.downUntil = 0;
    }
  }

  private leave() {
    const left = this.members();
    if (left.length) this.at.tell(['notice', this.run!.kind === 'host' ? 'The Gilded Host marches on.' : 'Scaurn has eaten his fill and flies on.']);
    this.forget();
  }

  /** The captain walks from camp to camp and the ranks keep their places behind. When he falls, the next in line leads. */
  private march(now: number) {
    const all = this.members(), lead = all[0];
    if (!lead) return;
    const to = this.route[this.leg];
    if (!lead.target && !lead.returning) {
      if (dist(lead, to) < 2.5) { this.leg = (this.leg + 1) % this.route.length; this.restUntil = now + 9000; }
      if (now > this.restUntil) lead.goal = { ...this.route[this.leg] };
      lead.home = { x: lead.x, z: lead.z };
    }
    const way = Math.atan2(to.x - lead.x, to.z - lead.z);
    all.slice(1).forEach((m, i) => {
      if (m.target || m.returning) return;
      const p = place(lead, i + 1, way);
      m.home = p;
      m.goal = dist(m, p) > 1 ? p : null;
    });
  }

  // ---------------------------------------------------------------- the wyrm

  private fly(m: Mob, dt: number, now: number) {
    const zone = this.at.zone(), edge = zone.half - 6, clamp = (n: number) => Math.max(-edge, Math.min(edge, n));
    if (!m.aloft) {
      // Up again when it has had enough, or when there is nobody left to bite.
      if (now < this.downUntil && this.hpDown - m.hp < m.st.hp * SCARED) return;
      m.aloft = true;
      m.target = 0;
      m.returning = false;
      m.goal = null;
      m.poison = null;
      m.stunUntil = m.slowUntil = 0;
      this.way = null;
      this.passes = 0;
      return;
    }
    if (!this.way) {
      const heroes = [...this.at.heroes.values()].filter((h) => !h.dead && dist(h, zone.spawn) > zone.safeRadius + 4), players = heroes.filter((h) => !h.bot), pool = players.length ? players : heroes;
      const prey = (this.prey = pool[Math.floor(Math.random() * pool.length)] ?? null);
      this.breathed = false;
      if (!prey) { const c = zone.camps[Math.floor(Math.random() * zone.camps.length)]; this.way = { x: clamp(c.x), z: clamp(c.z) }; return; }
      if (this.passes >= 2) this.way = { x: clamp(prey.x - 3.6), z: clamp(prey.z - 3.6) };
      else {
        // Straight over the prey and well past it.
        const d = dist(m, prey) || 1, ux = (prey.x - m.x) / d, uz = (prey.z - m.z) / d;
        this.way = { x: clamp(prey.x + ux * 15), z: clamp(prey.z + uz * 15) };
      }
    }
    const d = dist(m, this.way), go = FLIGHT * dt, prey = this.prey;
    m.moving = true;
    if (prey && this.passes < 2 && !this.breathed && !prey.dead && dist(m, prey) < 13) {
      this.breathed = true;
      const k = dist(m, prey) || 1, ux = (prey.x - m.x) / k, uz = (prey.z - m.z) / k;
      for (const [i, s] of [0, 4.2, -4.2].entries()) mark(this.at, m, clamp(prey.x + ux * s), clamp(prey.z + uz * s), 2.7, 1350 + i * 150, 1.6);
    }
    if (d > go) { m.x += ((this.way.x - m.x) / d) * go; m.z += ((this.way.z - m.z) / d) * go; return; }
    m.x = this.way.x;
    m.z = this.way.z;
    this.way = null;
    if (!prey) return;
    if (this.passes++ < 2) return;
    // Down, with its whole weight.
    resolve(zone, m, m.radius);
    m.aloft = false;
    m.home = { x: m.x, z: m.z };
    m.nextAttack = now + 1200;
    m.nextStrike = now + 6000;
    this.downUntil = now + ON_FOOT_MS;
    this.hpDown = m.hp;
  }
}

/** Two files behind the captain, facing the way he goes. */
function place(lead: Vec, seat: number, way: number): Vec {
  if (!seat) return { x: lead.x, z: lead.z };
  const back = 1.6 + Math.ceil(seat / 2) * 1.7, side = seat % 2 ? 1.2 : -1.2, s = Math.sin(way), c = Math.cos(way);
  return { x: lead.x - s * back + c * side, z: lead.z - c * back - s * side };
}
