import { isGrown } from '../shared/trials';
import type { DuelView, GameEvent } from '../shared/protocol';
import {
  DUEL, GRACE_MS, MARKS_MAX, MARK_S, PENANCE_S, PURSE_MS, QUARREL_MS, RIVAL_LEVEL, STANDING, WRATH_MS, inPit, purse, standingOf,
} from '../shared/rivalry';
import { resolve, sees, type Vec, type Zone } from '../shared/world';
import type { Guild } from './guild';
import type { Hero } from './entities';

/** What the zone room lends to this part of it. */
export interface Ground {
  readonly heroes: Map<number, Hero>;
  zone(): Zone;
  tell(e: GameEvent): void;
  /** Shows a hero anew, because their name or their place has changed. */
  show(h: Hero): void;
  /** Whether something is going on here that has its own rules. */
  event(): boolean;
  /** Uses a skill from the bar, if one is ready. */
  fight(h: Hero, foe: Hero, now: number): void;
  /** Gold for whoever won in the pit. */
  pay(h: Hero, at: Vec, gold: number): void;
  /** Takes from a marked hero what they lose to the one who brought them down. */
  forfeit(v: Hero, by: Hero): void;
  /** The game of hollowball, which has the pit to itself while it lasts. */
  readonly ball: { readonly closed: boolean; odds(h: Hero, o: Hero): boolean };
  /** One guild has struck another in their war. */
  warKill(by: Hero, v: Hero): void;
}

export interface Duel {
  id: number; pair: [Hero, Hero]; x: number; z: number; score: [number, number];
  phase: 'ready' | 'on' | 'rest' | 'over';
  until: number;
  /** When the whole of it ends, whoever is ahead. */
  end: number;
  /** Since when each of them has been outside the ring. */
  out: [number, number];
  winner: number;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const r1 = (n: number) => Math.round(n * 10) / 10;

export const sameGuild = (a: Hero, b: Hero) => !!a.guild && a.guild.id === b.guild?.id;
const kin = (a: Hero, b: Hero) => sameGuild(a, b) || (!!a.party && a.party.id === b.party?.id);
export const atWar = (a: { guild: Guild | null }, b: { guild: Guild | null }) => !!a.guild?.war && a.guild.war.foe.id === b.guild?.id;

/** Who may strike whom in this room, and what comes of it. */
export class Rivalry {
  duels: Duel[] = [];
  /** The duels have changed, and everyone has to be told. */
  dirty = false;
  private nextDuel = 1;
  private paid = new Map<string, number>();
  constructor(private at: Ground) {}

  // ================================================================ who is whose enemy

  private town(h: Vec) { const z = this.at.zone(); return z.safe || dist(h, z.spawn) < z.safeRadius; }
  /** In the pit, or only just out of it with a fight still going on. */
  private pitted(h: Hero, now: number) { const z = this.at.zone(); return !!z.pit && (inPit(z, h) || now < h.pitUntil); }

  /** Why a hero cannot be struck, or cannot strike, where they stand. */
  private shielded(h: Hero, now: number): string | null {
    if (this.at.zone().pit && !this.pitted(h, now)) return 'Fights belong in the pit.';
    if (this.town(h)) return 'Nobody draws a blade against another hero here.';
    return h.level < RIVAL_LEVEL ? `Heroes below level ${RIVAL_LEVEL} are left alone.` : null;
  }
  /** Whether a blow from one would land on the other, without being meant for them. */
  odds(h: Hero, o: Hero, now: number): boolean {
    if (h === o || h.dead || o.dead || this.at.event()) return false;
    if (h.duel || o.duel) return h.duel === o.duel && h.duel!.phase === 'on';
    if (this.at.ball.closed) return now >= o.graceUntil && this.at.ball.odds(h, o);
    if (!(this.at.zone().pit || h.quarrels.size || h.guild?.war)) return false;
    if (now < o.graceUntil || kin(h, o) || this.shielded(o, now) || this.shielded(h, now)) return false;
    return this.pitted(h, now) || (h.quarrels.get(o.id) ?? 0) > now || atWar(h, o);
  }
  /** One hero turns on another by choice. Says why not, if they cannot. */
  pick(h: Hero, o: Hero, now: number): string | null {
    if (this.at.event()) return 'Nobody here is your enemy.';
    if (h.duel) return h.duel === o.duel ? null : 'Finish your duel first.';
    if (o.duel) return `${o.name} is in a duel. Leave them to it.`;
    if (this.at.ball.closed && !this.at.ball.odds(h, o)) return 'The pit belongs to the players until the game is over.';
    if (h.level < RIVAL_LEVEL) return `You can fight other heroes from level ${RIVAL_LEVEL} on.`;
    if (sameGuild(h, o)) return `${o.name} is in your guild.`;
    if (kin(h, o)) return `${o.name} is in your party.`;
    const no = this.shielded(o, now) ?? this.shielded(h, now);
    if (no) return no;
    if (now < o.graceUntil) return `${o.name} has only just got here. Give them a moment.`;
    h.quarrels.set(o.id, now + QUARREL_MS);
    return null;
  }
  /** Everyone this hero is at odds with. */
  rivals(h: Hero, now: number) {
    if (!h.duel && !this.at.zone().pit && !h.quarrels.size && !h.guild?.war) return [];
    return [...this.at.heroes.values()].filter((o) => this.odds(h, o, now));
  }
  /** Whoever presses a hero who fights on their own. They do not go looking for a war. */
  pressing(h: Hero, now: number): Hero | null {
    let best: Hero | null = null, bd = h.duel ? 99 : 17;
    for (const o of this.rivals(h, now)) {
      if (!h.duel && !this.pitted(h, now) && (h.quarrels.get(o.id) ?? 0) <= now) continue;
      const d = dist(h, o);
      if (d < bd && sees(this.at.zone(), h, o)) { bd = d; best = o; }
    }
    return best;
  }

  /** Whether a blow leaves the one who strikes it with clean hands. */
  private lawful(by: Hero, v: Hero, now: number) {
    return !!by.duel || this.pitted(v, now) || atWar(by, v) || standingOf(v.infamy) > 0 || now < v.wrathUntil;
  }
  /** One hero strikes at another, whether it lands or not. */
  struck(v: Hero, by: Hero, now: number) {
    if (by.duel) return;
    by.quarrels.set(v.id, now + QUARREL_MS);
    v.quarrels.set(by.id, now + QUARREL_MS);
    by.graceUntil = 0;
    if (this.at.zone().pit) { by.pitUntil = v.pitUntil = now + 5000; return; }
    if (this.lawful(by, v, now)) return;
    if (now >= by.wrathUntil) by.say(`You struck an innocent hero. For a minute, anyone may strike you.`);
    by.wrathUntil = now + WRATH_MS;
  }
  /** A hero has been brought down by another. */
  fell(v: Hero, by: Hero | undefined, now: number) {
    if (v.duel) return this.round(v.duel, v, now);
    v.streak = 0;
    if (!by || by === v) return;
    by.quarrels.delete(v.id);
    v.quarrels.delete(by.id);
    // The crowd has come for the ball.
    if (this.at.ball.closed) return;
    if (this.at.zone().pit) {
      by.streak++;
      const last = `${by.charId || by.name}>${v.charId || v.name}`;
      if (this.paid.size > 400) this.paid.clear();
      // The crowd has seen this one before. Adventurers always put on a show.
      if (!by.bot && now >= (v.bot ? 0 : this.paid.get(last) ?? 0)) { this.paid.set(last, now + PURSE_MS); this.at.pay(by, v, purse(v.level)); }
      this.at.tell(['cheer', by.id, by.streak]);
      if (atWar(by, v)) this.at.warKill(by, v);
      return;
    }
    if (standingOf(v.infamy) && !v.bot) this.at.forfeit(v, by);
    if (atWar(by, v)) return this.at.warKill(by, v);
    if (this.lawful(by, v, now) || by.bot) return;
    const was = standingOf(by.infamy);
    by.infamy = Math.min(MARKS_MAX * MARK_S, by.infamy + MARK_S);
    const is = standingOf(by.infamy);
    by.say(`${v.name} had done nothing to you. ${is > was ? `You are ${['', 'marked', 'an outlaw', 'a reaver'][is]} now.` : `You are still ${['', 'marked', 'an outlaw', 'a reaver'][is]}.`}`);
    this.at.tell(['news', `${by.name} has killed ${v.name}, who had done nothing.`]);
    this.at.show(by);
  }

  /** Infamy runs out while a hero is out in the wilds. */
  penance(h: Hero, s: number) {
    if (!h.infamy) return;
    const was = standingOf(h.infamy);
    h.infamy = Math.max(0, h.infamy - s);
    const is = standingOf(h.infamy);
    if (is === was) return;
    (h.out.note ??= []).push(is ? `Your name is getting better. You are ${STANDING[is].toLowerCase()} now.`.replace('are outlaw', 'are an outlaw') : 'Nobody holds anything against you any more.');
    this.at.show(h);
  }
  atonesFor(h: Hero) { this.penance(h, PENANCE_S); }
  /** A hero has arrived, or is back on their feet. */
  spare(h: Hero, now: number) { h.graceUntil = now + GRACE_MS; }

  // ================================================================ duels

  /** Why these two cannot fight a duel now, in words for the one who asks. */
  trouble(h: Hero, o: Hero, now: number): string | null {
    if (h.dead || o.dead) return 'The fallen cannot duel.';
    if (this.at.event()) return 'There is a bigger fight going on here.';
    if (h.duel) return 'Finish your duel first.';
    if (o.duel) return `${o.name} is in a duel already.`;
    if (h.level < DUEL.level) return `You can duel from level ${DUEL.level} on.`;
    if (o.level < DUEL.level) return `${o.name} is too young for a duel.`;
    if (h.deal || o.deal) return 'Finish the trade first.';
    if (this.town(h) || this.town(o)) return 'Take it outside. Nobody duels in town.';
    if (this.at.zone().wings || this.at.zone().floors) return 'There is no room for a duel here.';
    if (this.at.zone().pit) return 'There are no duels here. Step into the pit and swing.';
    return dist(h, o) > DUEL.range ? `Walk closer to ${o.name} first.` : null;
  }
  /** Whether an adventurer takes up a challenge, and what they say to it. */
  mood(bot: Hero, h: Hero): string | null {
    const gap = bot.level - h.level, much = 12 + h.level * 0.25;
    return gap > much ? 'I would not enjoy it.' : gap < -much ? 'With you? I like my teeth.' : null;
  }

  start(a: Hero, b: Hero, now: number) {
    const d: Duel = { id: this.nextDuel++, pair: [a, b], x: r1((a.x + b.x) / 2), z: r1((a.z + b.z) / 2), score: [0, 0], phase: 'ready', until: 0, end: now + DUEL.ms, out: [0, 0], winner: -1 };
    const spot = { x: d.x, z: d.z };
    resolve(this.at.zone(), spot, 0.6);
    Object.assign(d, spot);
    for (const h of d.pair) { h.duel = d; h.auto = false; h.quarrels.clear(); }
    this.duels.push(d);
    this.ready(d, now);
  }
  /** Puts both back on their marks, whole again. */
  private ready(d: Duel, now: number) {
    const [a, b] = d.pair, turn = Math.atan2(b.x - a.x, b.z - a.z) || 0;
    d.pair.forEach((h, i) => {
      const s = i ? 1 : -1, to = { x: d.x + Math.sin(turn) * 3.6 * s, z: d.z + Math.cos(turn) * 3.6 * s };
      resolve(this.at.zone(), to, h.radius);
      h.x = to.x; h.z = to.z; h.f = Math.atan2(d.x - to.x, d.z - to.z);
      h.dead = false;
      h.hp = h.d.maxHp; h.mp = h.d.maxMp;
      h.goal = null; h.target = 0; h.lootGoal = 0; h.queued = ''; h.poison = null;
      h.cd = {}; h.cdDirty = true;
      this.at.show(h);
    });
    d.out = [0, 0];
    this.set(d, 'ready', now + DUEL.readyMs);
  }
  private set(d: Duel, phase: Duel['phase'], until: number) { d.phase = phase; d.until = until; this.dirty = true; }
  private round(d: Duel, v: Hero, now: number) {
    if (d.phase !== 'on') return;
    d.score[d.pair[0] === v ? 1 : 0]++;
    // The duel gets them up again, not the clock.
    v.respawnAt = Infinity;
    this.set(d, 'rest', now + DUEL.restMs);
  }
  private finish(d: Duel, winner: number, now: number, news?: string) {
    d.winner = winner;
    for (const h of d.pair) {
      if (h.duel !== d) continue;
      h.duel = null;
      h.quarrels.clear();
      h.poison = null;
      h.dead = false;
      h.hp = h.d.maxHp; h.mp = h.d.maxMp;
      h.target = 0;
      this.spare(h, now);
      if (this.at.heroes.has(h.id)) this.at.show(h);
    }
    const [a, b] = d.pair, w = d.pair[winner], l = d.pair[1 - winner];
    this.at.tell(['news', news ?? (w ? `${w.name} has beaten ${l.name}, ${d.score[winner]} to ${d.score[1 - winner]}.` : `${a.name} and ${b.name} part as equals, ${d.score[0]} all.`)]);
    this.set(d, 'over', now + DUEL.overMs);
  }
  yield(h: Hero, now: number, how = 'gave up') {
    const d = h.duel;
    if (!d) return;
    const winner = d.pair[0] === h ? 1 : 0;
    this.finish(d, winner, now, `${h.name} ${how} the duel. ${d.pair[winner].name} wins.`);
  }
  /** A hero is gone from this land. */
  left(h: Hero) {
    if (h.duel) this.yield(h, Date.now(), 'left');
    for (const o of this.at.heroes.values()) o.quarrels.delete(h.id);
  }

  view(): DuelView[] {
    return this.duels.map((d) => ({
      id: d.id, x: d.x, z: d.z, s: d.score, p: d.phase, u: d.phase === 'on' ? d.end : d.until, ...(d.winner >= 0 ? { w: d.pair[d.winner].id } : {}),
      a: d.pair.map((h) => ({ id: h.id, n: h.name, c: h.cls, l: h.level, ...(isGrown(h.cls, h.trial) ? { g: 1 as const } : {}) })) as DuelView['a'],
    }));
  }

  tick(now: number) {
    for (const d of [...this.duels]) {
      if (d.phase === 'over') { if (now >= d.until) { this.duels = this.duels.filter((o) => o !== d); this.dirty = true; } continue; }
      if (d.phase === 'ready') { if (now >= d.until) this.set(d, 'on', 0); continue; }
      if (d.phase === 'rest') {
        if (now < d.until) continue;
        const best = d.score.findIndex((s) => s >= DUEL.falls);
        if (best >= 0) this.finish(d, best, now); else this.ready(d, now);
        continue;
      }
      if (now >= d.end) { this.finish(d, d.score[0] === d.score[1] ? -1 : d.score[0] > d.score[1] ? 0 : 1, now); continue; }
      d.pair.forEach((h, i) => {
        if (d.phase !== 'on') return;
        if (dist(h, d) <= DUEL.ring) { d.out[i] = 0; return; }
        if (!d.out[i]) { d.out[i] = now; h.say('Back into the ring, or you lose the duel.'); }
        else if (now - d.out[i] > DUEL.outMs) this.yield(h, now, 'walked out of');
      });
    }
    for (const h of this.at.heroes.values()) for (const [id, until] of h.quarrels) if (now >= until) h.quarrels.delete(id);
  }
  /** Leads an adventurer through a duel, or through an afternoon at the arena. */
  drive(h: Hero, now: number) {
    const foe = this.pressing(h, now);
    if (foe) {
      h.target = foe.id;
      h.goal = null;
      if (!h.duel || h.duel.phase === 'on') this.at.fight(h, foe, now);
      return;
    }
    h.target = 0;
    const pit = this.at.zone().pit;
    if (!pit || h.duel || h.goal || now < h.waitUntil) return;
    // In for a few rounds, then out to the rail to watch for a while.
    const a = Math.random() * 6.283, inside = !pit.shut && (inPit(this.at.zone(), h) ? Math.random() < 0.85 : Math.random() < 0.6), r = inside ? Math.random() * (pit.r - 4) : pit.r + 3 + Math.random() * 4;
    h.goal = { x: pit.x + Math.cos(a) * r, z: pit.z + Math.sin(a) * r };
    h.waitUntil = now + (inside ? 1500 : 4000) + Math.random() * 5000;
  }
  /** Nobody is here any more. */
  clear() { this.duels = []; this.paid.clear(); this.dirty = false; }
}
