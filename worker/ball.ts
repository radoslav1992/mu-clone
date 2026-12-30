import { BALL, HOUSE, boot, newBall, ownGoal, pitched, roll, type Ball, type BallPhase } from '../shared/ball';
import type { BallSpot, BallView, GameEvent } from '../shared/protocol';
import { RIVAL_LEVEL, inPit, purse } from '../shared/rivalry';
import { PIT_RAIL, resolve, type Vec, type Zone } from '../shared/world';
import type { Hero } from './entities';

/** What the zone room lends to this part of it. */
export interface Pitch {
  readonly heroes: Map<number, Hero>;
  zone(): Zone;
  tell(e: GameEvent): void;
  /** Shows a hero anew, because they stand somewhere else. */
  show(h: Hero): void;
  /** An adventurer who comes to make up the numbers. */
  recruit(level: number, at: Vec): Hero;
  /** Strikes back at someone, with whatever skill is ready. */
  fight(h: Hero, foe: Hero, now: number): void;
  pay(h: Hero, gold: number): void;
  /** Calls the members of a guild who are in other lands. */
  rally(h: Hero): void;
  /** Writes down who won between two guilds. */
  record(guilds: [string, string], winner: 0 | 1): void;
}

type Side = 0 | 1;
/** `id` is the guild's, or empty for the house. */
interface Team { id: string; name: string; crest: string; men: Hero[] }
interface Game {
  phase: BallPhase; until: number; score: [number, number]; teams: [Team, Team | null];
  /** Time that is left to play, counted only while the ball is rolling. */
  left: number;
  ball: Ball;
  /** Who touched the ball last, and when anybody did. */
  last: Hero | null; lastAt: number;
  /** The last kick. A shot that goes in off somebody else is still a goal for whoever took it. */
  shot: { by: Hero; at: number } | null;
  /** Everyone who has kicked it or run with it, for those are paid. */
  hands: Set<Hero>;
  scorer: BallView['g'];
  winner: BallView['w'];
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Where a side stands when the ball is put down, written for the one that keeps the west gate. The first places go to those who are not adventurers. */
const MARKS: readonly Vec[] = [{ x: -2.6, z: 0 }, { x: -5, z: -5 }, { x: -5, z: 5 }, { x: -8.5, z: 0 }, { x: -13.2, z: 0 }];
/** Left alone for this long after getting up again. */
const SPARED_MS = 3000;
/** The ball goes back to the middle when nobody has touched it for this long. */
const DULL_MS = 15_000;
/** What it takes an adventurer in the goal to see where a shot is going. */
const READ_MS = 240;

/** The game of hollowball in the pit of the arena. There is one ball, so there is one game at a time. */
export class Hollowball {
  private game: Game | null = null;
  /** The game has changed, and everyone has to be told. */
  dirty = false;
  private shown = '';
  /** When each hero may kick again, and where they stood a moment ago. */
  private ready = new Map<Hero, number>();
  private was = new Map<Hero, Vec>();
  constructor(private at: Pitch) {}

  // ================================================================ who plays

  private side(h: Hero): Side | -1 { const g = this.game; return !g ? -1 : g.teams[0].men.includes(h) ? 0 : g.teams[1]?.men.includes(h) ? 1 : -1; }
  plays(h: Hero) { return this.side(h) >= 0; }
  /** The gates are shut and the pit belongs to the players. */
  get closed() { return pitched(this.game?.phase); }
  /** Everyone waits on their marks for the horn. */
  held(h: Hero) { return this.game?.phase === 'ready' && this.plays(h); }
  /** Whether a blow from one would land on the other while the pit is closed. */
  odds(h: Hero, o: Hero) { const a = this.side(h), b = this.side(o); return this.game?.phase === 'on' && a >= 0 && b >= 0 && a !== b; }
  private humans(t: Team | null) { return t ? t.men.filter((m) => !m.bot) : []; }
  private folk() { return [...this.at.heroes.values()].filter((h) => !h.bot); }
  private rank(h: Hero) { return h.guild?.members.find((m) => m.charId === h.charId)?.rank ?? 0; }

  /** Does what a player asks for in the pitmaster's window. */
  handle(h: Hero, what: unknown, now: number) {
    if (!this.at.zone().pit) return;
    const g = this.game, guild = h.guild, mine = g && guild ? g.teams.findIndex((t) => t?.id === guild.id) : -1;
    if (what === 'leave') { if (this.plays(h)) this.leave(h, now); return; }
    if (!guild) return h.say('Hollowball is played by guilds. Join one, or found one at Ysolde Marrick\'s desk in Haven Citadel.');
    if (what === 'join') {
      if (mine < 0) return h.say(g ? 'Your guild is not in this game.' : 'Nobody has called a game.');
      this.join(h, mine as Side, now);
      return;
    }
    if (what === 'house') {
      if (g?.phase !== 'call' || mine !== 0) return;
      return this.rank(h) < BALL.rank ? h.say('Only the master and officers can decide that.') : this.house(now);
    }
    if (what !== 'call' && what !== 'meet') return;
    if (this.rank(h) < BALL.rank) return h.say(`Only the master and officers can ${what === 'call' ? 'call a game' : 'take up a game'}.`);
    if (what === 'meet') {
      if (g?.phase !== 'call') return h.say('That game has begun without you.');
      if (mine === 0) return h.say('Your guild cannot play itself.');
      g.teams[1] = { id: guild.id, name: guild.name, crest: guild.crest, men: [] };
      if (this.join(h, 1, now)) this.gather(BALL.gatherMs, now); else g.teams[1] = null;
      return;
    }
    if (g) return h.say(g.phase === 'call' && mine !== 0 ? `${g.teams[0].name} is looking for somebody to play. Take them up on it.` : 'There is a game on already. Wait until it is over.');
    this.game = { phase: 'call', until: now + BALL.callMs, score: [0, 0], teams: [{ id: guild.id, name: guild.name, crest: guild.crest, men: [] }, null], left: BALL.ms, ball: newBall(), last: null, lastAt: 0, shot: null, hands: new Set(), scorer: undefined, winner: undefined };
    if (!this.join(h, 0, now)) { this.game = null; return; }
    this.at.tell(['news', `${guild.name} is looking for a game of hollowball. Who will play?`]);
    this.summon(h, 0);
    for (const o of this.folk()) if (o.guild && o.guild.id !== guild.id && this.rank(o) >= BALL.rank) (o.out.ask ??= []).push({ k: 'ball', id: h.id, n: h.name, of: guild.name, vs: 1 });
  }
  /** Someone has said yes to the question that went round. */
  answer(h: Hero, yes: boolean, now: number) {
    if (!yes) return;
    const g = this.game;
    this.handle(h, g && g.teams.some((t) => t && t.id === h.guild?.id) ? 'join' : 'meet', now);
  }
  /** Asks the rest of a guild to come and play. */
  private summon(h: Hero, side: Side) {
    const t = this.game!.teams[side]!;
    for (const o of this.folk()) if (o !== h && o.guild?.id === t.id) (o.out.ask ??= []).push({ k: 'ball', id: h.id, n: h.name, of: t.name });
    this.at.rally(h);
  }
  private join(h: Hero, side: Side, now: number): boolean {
    const g = this.game!, t = g.teams[side]!;
    if (t.men.includes(h)) return true;
    const no = g.phase === 'over' ? 'This game is over.' : h.level < RIVAL_LEVEL ? `You can play from level ${RIVAL_LEVEL} on.` : h.deal ? 'Finish your trade first.' : h.dead ? 'Get up first.'
      : this.humans(t).length >= BALL.most ? `${t.name} has ${BALL.most} on the field already.` : '';
    if (no) { h.say(no); return false; }
    // An adventurer who was only standing in goes back to watching.
    const spare = t.men.find((m) => m.bot);
    if (spare && this.closed) { t.men.splice(t.men.indexOf(spare), 1, h); this.out(spare); } else t.men.push(h);
    h.auto = false;
    this.dirty = true;
    if (g.phase === 'call' || g.phase === 'gather') {
      (h.out.note ??= []).push(`You play for ${t.name}.`);
      if (side === 1 && this.humans(t).length === 1) this.summon(h, 1);
      return true;
    }
    this.put(h, { x: ownGoal(side) * (this.at.zone().pit!.r - 3), z: rnd(-3, 3) }, now);
    return true;
  }
  private leave(h: Hero, now: number) {
    const g = this.game!, side = this.side(h) as Side, t = g.teams[side]!;
    t.men = t.men.filter((m) => m !== h);
    g.hands.delete(h);
    this.ready.delete(h); this.was.delete(h);
    if (g.last === h) g.last = null;
    if (g.shot?.by === h) g.shot = null;
    this.dirty = true;
    if (this.closed && this.at.heroes.has(h.id)) this.out(h);
    if (h.bot || g.phase === 'over') { if (this.closed && g.phase !== 'over') this.fill(); return; }
    if (this.humans(t).length || !t.id) { if (this.closed) this.fill(); return; }
    // The last of a guild has gone.
    if (g.phase === 'call' || (g.phase === 'gather' && side === 0)) { this.at.tell(['news', `${t.name} has called the game off.`]); return this.close(now); }
    if (g.phase === 'gather') { g.teams[1] = null; g.phase = 'call'; g.until = now + BALL.callMs / 2; this.at.tell(['news', `${t.name} will not play after all. Who else?`]); return; }
    this.finish((1 - side) as Side, now, t.name);
  }
  /** A hero is gone from this land. */
  left(h: Hero) { if (this.plays(h)) this.leave(h, Date.now()); }

  // ================================================================ the course of a game

  private set(phase: BallPhase, until: number) { this.game!.phase = phase; this.game!.until = until; this.dirty = true; }
  private house(now: number) {
    this.game!.teams[1] = { id: '', name: HOUSE.name, crest: HOUSE.crest, men: [] };
    this.gather(BALL.houseMs, now);
  }
  private gather(ms: number, now: number) {
    const [a, b] = this.game!.teams;
    this.set('gather', now + ms);
    this.at.tell(['news', `Hollowball: ${a.name} against ${b!.name}. It begins in ${Math.round(ms / 1000)} seconds, so clear the pit.`]);
  }
  private kickOff(now: number) {
    this.at.zone().pit!.shut = true;
    this.fill();
    this.line(now);
    // Whoever has no business in there is shown out.
    for (const h of this.at.heroes.values()) if (!this.plays(h) && inPit(this.at.zone(), h)) this.out(h);
  }
  /** Brings both sides to the same number. Adventurers who are here come first, and then some who are not. */
  private fill() {
    const g = this.game!, teams = g.teams as [Team, Team], many = Math.min(BALL.most, Math.max(BALL.least, ...teams.map((t) => this.humans(t).length)));
    const all = teams.flatMap((t) => this.humans(t)), level = Math.round(all.reduce((n, h) => n + h.level, 0) / Math.max(1, all.length)), pit = this.at.zone().pit!;
    teams.forEach((t, i) => {
      while (t.men.length > many) { const b = t.men.find((m) => m.bot); if (!b) break; t.men.splice(t.men.indexOf(b), 1); this.out(b); }
      while (t.men.length < many) {
        const free = [...this.at.heroes.values()].find((h) => h.bot && !h.dead && !this.plays(h)), at = { x: ownGoal(i as Side) * (pit.r - 3), z: rnd(-3, 3) };
        const b = free ?? this.at.recruit(Math.max(RIVAL_LEVEL, Math.round(level * rnd(0.92, 1.06))), at);
        t.men.push(b);
        if (g.phase !== 'gather') this.put(b, at, Date.now());
      }
    });
    this.dirty = true;
  }
  /** Everyone goes to their marks, whole again, and the ball to the middle. */
  private line(now: number) {
    const g = this.game!;
    g.ball = newBall();
    g.last = g.shot = null;
    g.teams.forEach((t, i) => {
      const s = -ownGoal(i as Side), men = [...t!.men].sort((a, b) => Number(a.bot) - Number(b.bot)), keeper = men[men.length - 1];
      men.forEach((h, n) => { const m = MARKS[h === keeper ? 4 : n]; this.put(h, { x: m.x * s, z: m.z * s }, now); });
    });
    this.set('ready', now + BALL.readyMs);
  }
  private put(h: Hero, at: Vec, now: number) {
    const p = { ...at };
    resolve(this.at.zone(), p, h.radius);
    h.x = p.x; h.z = p.z; h.f = Math.atan2(-p.x, -p.z);
    h.dead = false;
    h.hp = h.d.maxHp; h.mp = h.d.maxMp;
    h.goal = null; h.target = 0; h.lootGoal = 0; h.queued = ''; h.poison = null; h.waitUntil = 0;
    h.graceUntil = now + SPARED_MS;
    this.was.set(h, p);
    this.at.show(h);
  }
  /** Over the rail, to those who only watch. */
  private out(h: Hero) {
    const pit = this.at.zone().pit!, d = Math.hypot(h.x, h.z), a = d > 0.5 ? Math.atan2(h.z, h.x) : Math.PI / 2, r = pit.r + PIT_RAIL + 1.4;
    h.x = Math.cos(a) * r; h.z = Math.sin(a) * r;
    resolve(this.at.zone(), h, h.radius);
    h.goal = null; h.target = 0; h.lootGoal = 0; h.queued = '';
    this.at.show(h);
  }
  /** Where a player who has been struck down gets up again. */
  rise(h: Hero, now: number): Vec | null {
    const side = this.side(h);
    if (side < 0 || !this.closed) return null;
    h.graceUntil = now + SPARED_MS;
    return { x: ownGoal(side as Side) * (this.at.zone().pit!.r - 2.4), z: rnd(-4, 4) };
  }

  private scored(net: Side, now: number) {
    const g = this.game!, side = (1 - net) as Side, by = g.shot && now - g.shot.at < 2500 && this.side(g.shot.by) === side ? g.shot.by : g.last, own = by ? this.side(by) === net : false;
    g.score[side]++;
    g.left = g.until - now;
    g.scorer = { n: by?.name ?? '', side, ...(own ? { own: 1 as const } : {}) };
    g.ball = { x: (net ? 1 : -1) * (this.at.zone().pit!.r + 0.95), z: g.ball.z * 0.8, y: 0, vx: 0, vz: 0, vy: 0 };
    this.set('goal', now + BALL.goalMs);
    this.at.tell(['news', `${!by ? `Goal for ${g.teams[side]!.name}.` : own ? `${by.name} puts it into their own goal.` : `${by.name} scores for ${g.teams[side]!.name}.`} It is ${g.score[0]} to ${g.score[1]}.`]);
  }
  /** `gone` is a guild that has nobody left on the field, if that is why it ends. */
  private finish(w: Side | -1, now: number, gone = '') {
    const g = this.game!, [a, b] = g.teams as [Team, Team], played = Math.min(1, (BALL.ms - (g.phase === 'on' ? g.until - now : g.left)) / BALL.fullMs);
    g.winner = w;
    const score = w === 1 ? `${g.score[1]} to ${g.score[0]}` : `${g.score[0]} to ${g.score[1]}`;
    this.at.tell(['news', gone ? `${gone} has nobody left on the field. The game goes to ${g.teams[w as Side]!.name}.` : w === -1 ? `${a.name} against ${b.name} ends even, ${g.score[0]} all.` : `The game goes to ${g.teams[w]!.name}, ${score}.`]);
    [a, b].forEach((t, i) => {
      for (const h of this.humans(t)) if (g.hands.has(h)) { const gold = Math.round(purse(h.level) * BALL.purses[w < 0 ? 1 : w === i ? 0 : 2] * played); if (gold > 0) this.at.pay(h, gold); }
      for (const h of t.men) { h.target = 0; h.quarrels.clear(); }
    });
    if (w >= 0 && a.id && b.id) this.at.record([a.id, b.id], w as Side);
    this.set('over', now + BALL.overMs);
  }
  /** Opens the gates again. */
  private close(now: number) {
    const pit = this.at.zone().pit;
    if (pit) pit.shut = false;
    for (const t of this.game?.teams ?? []) for (const h of t?.men ?? []) { h.graceUntil = now + 8000; h.goal = null; h.target = 0; h.pitUntil = 0; }
    this.game = null;
    this.ready.clear(); this.was.clear();
    this.dirty = true;
  }
  /** Nobody is here any more. */
  clear() { if (this.game) this.close(0); this.dirty = false; this.shown = ''; }

  // ================================================================ the ball

  kick(h: Hero, to: Vec, now: number, bot = false) {
    const g = this.game, b = g?.ball;
    if (!g || !b || g.phase !== 'on' || !this.plays(h) || h.dead || now < h.stunUntil || now < (this.ready.get(h) ?? 0)) return false;
    // Word of where they are takes a moment, so a hero gets a little more reach than the player sees.
    if (dist(h, b) > BALL.reach + (bot ? 0 : 0.6) || b.y > 1.9) return false;
    this.ready.set(h, now + BALL.kickMs);
    const power = boot(b, to);
    h.f = Math.atan2(to.x - h.x, to.z - h.z);
    this.game!.shot = { by: h, at: now };
    this.touched(h, now, true);
    this.at.tell(['boot', h.id, r2(power)]);
    return true;
  }
  private touched(h: Hero, now: number, meant: boolean) { const g = this.game!; g.last = h; g.lastAt = now; if (meant) g.hands.add(h); }
  /** The ball meets a body: it runs before the feet of whoever walks into it, and drops off whoever stands in its way. */
  private meet(h: Hero, b: Ball, dt: number, now: number) {
    // Not in the moment after a kick, or it would stick to the foot.
    if (h.dead || b.y > 1.5 || now < (this.ready.get(h) ?? 0) - BALL.kickMs * 0.4) return;
    const dx = b.x - h.x, dz = b.z - h.z, d = Math.hypot(dx, dz), reach = h.radius + BALL.r;
    if (d >= reach) return;
    const nx = d > 0.01 ? dx / d : Math.sin(h.f), nz = d > 0.01 ? dz / d : Math.cos(h.f), was = this.was.get(h) ?? h, mx = (h.x - was.x) / dt, mz = (h.z - was.z) / dt, pace = Math.hypot(mx, mz);
    b.x = h.x + nx * reach; b.z = h.z + nz * reach;
    const into = (b.vx - mx) * nx + (b.vz - mz) * nz;
    if (into < 0) { b.vx -= 1.3 * into * nx; b.vz -= 1.3 * into * nz; }
    if (pace > 1 && mx * nx + mz * nz > 0) {
      const ux = (mx / pace) * 0.72 + nx * 0.28, uz = (mz / pace) * 0.72 + nz * 0.28, l = Math.hypot(ux, uz), want = pace * 1.22 + 0.5;
      if ((b.vx * ux + b.vz * uz) / l < want) { b.vx = (ux / l) * want; b.vz = (uz / l) * want; }
    }
    this.touched(h, now, pace > 1);
  }

  tick(dt: number, now: number) {
    const g = this.game;
    if (!g) return;
    // Whoever has left the guild has left its side.
    for (const t of g.teams) if (t?.id) for (const h of this.humans(t)) if (h.guild?.id !== t.id) this.leave(h, now);
    if (this.game !== g) return;
    if (this.closed) this.keep();
    if (g.phase === 'call') { if (now >= g.until) this.house(now); return; }
    if (g.phase === 'gather') { if (now >= g.until) this.kickOff(now); return; }
    if (g.phase === 'over') { if (now >= g.until) this.close(now); return; }
    if (g.phase === 'ready') {
      for (const t of g.teams) for (const h of t!.men) this.was.set(h, { x: h.x, z: h.z });
      if (now >= g.until) { g.lastAt = now; this.set('on', now + g.left); }
      return;
    }
    if (g.phase === 'goal') {
      if (now < g.until) return;
      const best = g.score.findIndex((s) => s >= BALL.goals);
      if (best >= 0) this.finish(best as Side, now); else { this.fill(); this.line(now); }
      return;
    }
    const men = g.teams.flatMap((t) => t!.men), pit = this.at.zone().pit!;
    let net: -1 | Side = -1;
    for (let i = 0; i < 4 && net < 0; i++) {
      net = roll(g.ball, dt / 4, pit.r);
      if (net < 0) for (const h of men) this.meet(h, g.ball, dt, now);
    }
    for (const h of men) this.was.set(h, { x: h.x, z: h.z });
    if (net >= 0) return this.scored(net as Side, now);
    if (now >= g.until) return this.finish(g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1, now);
    if (now - g.lastAt > DULL_MS) { g.ball = newBall(); g.lastAt = now; }
  }
  /** Keeps the players in and everyone else out, however they came to stand where they do. */
  private keep() {
    const zone = this.at.zone(), pit = zone.pit!;
    for (const h of this.at.heroes.values()) {
      const plays = this.plays(h);
      if (h.dead || inPit(zone, h) === plays) continue;
      if (!plays) { this.out(h); continue; }
      const d = Math.hypot(h.x, h.z), r = pit.r - h.radius;
      h.x *= r / d; h.z *= r / d;
      this.at.show(h);
    }
  }

  // ================================================================ adventurers

  /** Leads an adventurer who plays. One keeps the goal, one goes for the ball, and the rest stay where it might come to. */
  drive(h: Hero, now: number) {
    const g = this.game!, side = this.side(h) as Side, own = ownGoal(side), b = g.ball, R = this.at.zone().pit!.r;
    if (g.phase !== 'on') { h.goal = null; h.target = 0; return; }
    const men = g.teams[side]!.men.filter((m) => !m.dead), soon = { x: b.x + b.vx * 0.3, z: b.z + b.vz * 0.3 };
    // Whoever is being hacked at strikes back, unless the ball is close.
    const foe = dist(h, b) > 4 ? [...this.at.heroes.values()].find((o) => !o.dead && (h.quarrels.get(o.id) ?? 0) > now && this.odds(h, o) && dist(h, o) < 5) : undefined;
    if (foe) { h.goal = null; h.target = foe.id; return this.at.fight(h, foe, now); }
    h.target = 0;
    const keeper = men.length > 2 ? g.teams[side]!.men.find((m) => m.bot) : undefined, home = { x: own * R, z: 0 };
    const field = men.filter((m) => m !== keeper).sort((p, q) => dist(p, soon) - dist(q, soon));
    if (h === keeper) {
      if (dist(b, home) < 5 && dist(h, b) < 4.5 && b.x * own < R - 0.6) return this.chase(h, soon, side, now);
      // A shot from afar can be read: a moment after the kick the keeper makes for where it will cross the line.
      const out = b.vx * own, t = (R - 1 - b.x * own) / out, z = b.z + b.vz * t;
      if (out > 6 && t < 1.4 && Math.abs(z) < BALL.mouth + 0.4 && now - (g.shot?.at ?? 0) > READ_MS + (h.id * 97 + g.score[0] * 61 + g.score[1] * 43) % 160) { h.goal = { x: own * (R - 1), z }; h.waitUntil = now + 200; return; }
      // On the line between the ball and the middle of the goal, a step in front of it.
      if (now < h.waitUntil) return;
      h.waitUntil = now + rnd(150, 450);
      const dx = b.x - home.x, dz = b.z, d = Math.hypot(dx, dz) || 1;
      h.goal = { x: home.x + (dx / d) * 1.5, z: Math.max(-1.5, Math.min(1.5, (dz / d) * 2 + rnd(-0.4, 0.4))) };
      return;
    }
    const n = field.indexOf(h);
    // An adventurer leaves the ball to a player of their own side who is as good as on it.
    if (n === 0 || (n === 1 && !field[0].bot && dist(field[0], b) > 5)) return this.chase(h, soon, side, now);
    if (now < h.waitUntil) return;
    h.waitUntil = now + 350 + Math.random() * 300;
    const late = n > 0 && n === field.length - 1, x = b.x - own * (late ? -5.5 : 4.5), z = (h.id % 2 ? 1 : -1) * rnd(3.5, 6), d = Math.hypot(x, z), most = R - 2;
    h.goal = d > most ? { x: (x / d) * most, z: (z / d) * most } : { x, z };
  }
  private chase(h: Hero, soon: Vec, side: Side, now: number) {
    const g = this.game!, b = g.ball, own = ownGoal(side), R = this.at.zone().pit!.r, goal = { x: -own * (R + 1), z: 0 }, d = dist(b, goal);
    if (dist(h, b) < 1.7 && now >= (this.ready.get(h) ?? 0) + 250 && now >= h.waitUntil) {
      const ahead = (b.x - h.x) * -own > -0.35;
      const mate = g.teams[side]!.men.find((m) => m !== h && !m.dead && (m.x - b.x) * -own > 3 && Math.abs(m.x) < R - 2);
      const to = d < 12.5 && (ahead || d < 5) ? { x: goal.x - own * 3, z: rnd(-2.4, 2.4) }
        : mate && Math.random() < 0.45 ? { x: mate.x - own * 1.5, z: mate.z }
        : { x: b.x - own * rnd(5, 9), z: Math.max(-7, Math.min(7, b.z + rnd(-4, 4))) };
      if (this.kick(h, to, now, true)) { h.waitUntil = now + rnd(300, 900); h.goal = null; return; }
    }
    // Round behind the ball, so that it runs the right way.
    const ux = goal.x - soon.x, uz = goal.z - soon.z, l = Math.hypot(ux, uz) || 1, wrong = (h.x - soon.x) * -own > 0.2;
    h.goal = { x: soon.x - (ux / l) * 0.85, z: soon.z - (uz / l) * 0.85 + (wrong ? (h.z >= soon.z ? 1.3 : -1.3) : 0) };
  }

  // ================================================================ telling

  view(): BallView | null {
    const g = this.game;
    if (!g) return null;
    const of = (t: Team) => ({ n: t.name, crest: t.crest, m: t.men.map((h) => h.id), ...(t.id ? {} : { house: 1 as const }) });
    return { p: g.phase, u: g.until, s: [...g.score], a: [of(g.teams[0]), g.teams[1] && of(g.teams[1])], ...(g.scorer ? { g: g.scorer } : {}), ...(g.winner !== undefined ? { w: g.winner } : {}) };
  }
  /** Where the ball is, if it is on the field at all. */
  spot(): BallSpot | undefined { const b = this.closed ? this.game!.ball : null; return b ? [r2(b.x), r2(b.z), r2(b.y)] : undefined; }
  /** The same, but only when that is news. */
  moved(): BallSpot | undefined {
    const s = this.spot(), sig = s ? s.join() : '';
    if (sig === this.shown) return;
    this.shown = sig;
    return s;
  }
}
