import { MOBS } from '../shared/data';
import { mitigate } from '../shared/formulas';
import type { GameEvent } from '../shared/protocol';
import {
  BUFF_MS, CAST_GAP, COMBO, SKILLS, buffPower, isAttack, needsAim, uses, type BuffId, type SkillDef,
} from '../shared/skills';
import { resolve, sees, step, type Vec, type Zone } from '../shared/world';
import { Beast, type Foe, type Hero, type Mob } from './entities';

/** What the skills need from the room they are cast in. */
export interface Ground {
  heroes: Map<number, Hero>;
  mobs: Map<number, Mob>;
  beasts: Map<number, Beast>;
  zone(): Zone;
  /** Everything this hero can strike, and one of them by its number. */
  foes(h: Hero): Foe[];
  foe(h: Hero, id: number): Foe | undefined;
  /** Whether everyone here fights alone. */
  solo(): boolean;
  tell(e: GameEvent): void;
  wait(ms: number, run: () => void): void;
  /** One blow with everything a hero's gear adds to it. */
  hit(h: Hero, m: Foe, mult: number): void;
  /** Plain damage in a hero's name. `src` is who is seen to deal it. */
  harm(h: Hero, m: Foe, amount: number, how: 0 | 4, src?: number): void;
  newId(): number;
  appear(b: Beast): void;
  vanish(id: number): void;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LASTING: BuffId[] = ['vigor', 'ward', 'might'];
const POISON = { ticks: 6, each: 2 / 6 };

/** What answers the call of the wild, by the level it needs. */
const PACK: [level: number, mob: string][] = [[1, 'frostmane'], [45, 'hoargolem'], [62, 'eldermane'], [80, 'colossus']];

export class Arts {
  constructor(private at: Ground) {}

  // ================================================================ casting

  cast(h: Hero, id: string, targetId: number, now: number, to?: Vec) {
    const sk = SKILLS[id];
    if (!sk || !h.can(id)) return sk?.from === 'weapon' && uses(h.cls, id) ? h.say(`${sk.name} needs a weapon that carries it.`) : undefined;
    // A little slack absorbs network jitter. The server clock still sets the pace.
    if (now < (h.cd[id] ?? 0) - 50 || now < h.nextCast - 50) return;
    if (h.mp < sk.mana) return h.say('Not enough mana.');
    if (this.at.zone().safe && sk.kind !== 'buff') return h.say('Weapons stay sheathed inside the citadel.');
    if (now < h.stunUntil) return;
    if (this.at.solo() && sk.kind === 'call') return h.say('No beast answers a call from here.');

    let aim: Foe | null = null;
    if (needsAim(sk)) {
      const wanted = this.at.foe(h, targetId) ?? this.at.foe(h, h.target);
      if (wanted && !wanted.aloft && dist(h, wanted) - wanted.radius <= sk.range && sees(this.at.zone(), h, wanted)) aim = wanted;
      else aim = this.nearest(h, h, sk.range);
      if (!aim) {
        // Out of reach: walk to the chosen target and cast on arrival.
        if (wanted && !wanted.aloft) { h.target = wanted.id; h.queued = id; h.goal = null; }
        return;
      }
    }
    if (sk.kind === 'blink' && !to) return;
    h.mp -= sk.mana;
    h.cd[id] = now + sk.cooldown;
    h.nextCast = now + CAST_GAP;
    h.cdDirty = true;
    h.queued = '';
    if (aim && !h.goal) h.target = aim.id;
    if (sk.kind === 'buff') this.sing(h, sk.id as BuffId, sk, now);
    else if (sk.kind === 'blink') this.blink(h, sk, to!);
    else if (sk.kind === 'call') this.call(h);
    else this.attack(h, sk, aim);
  }

  private nearest(h: Hero, at: Vec, range: number) {
    let best: Foe | null = null, bd = range;
    for (const m of this.at.foes(h)) {
      const d = dist(at, m) - m.radius;
      if (d < bd && !m.aloft && sees(this.at.zone(), at, m)) { bd = d; best = m; }
    }
    return best;
  }
  private within(h: Hero, at: Vec, r: number) { return this.at.foes(h).filter((m) => dist(at, m) - m.radius <= r && sees(this.at.zone(), at, m)); }
  private sort<T extends Foe>(at: Vec, list: T[]) { return list.sort((a, b) => dist(a, at) - dist(b, at)); }

  /** Lands a skill on everything in the list, and carries a knight's combo on if it struck at all. */
  private land(h: Hero, sk: SkillDef, list: Foe[], mult = sk.mult, before?: (m: Foe, now: number) => void) {
    const now = Date.now(), live = list.filter((m) => this.at.foe(h, m.id) && !m.aloft);
    if (!live.length || !this.at.heroes.has(h.id)) return;
    const spot = { x: live[0].x, z: live[0].z };
    for (const m of live) { before?.(m, now); this.at.hit(h, m, mult); }
    this.link(h, sk.id, spot, now);
  }

  /** Three different attacks in a row end in a burst. */
  private link(h: Hero, id: string, spot: Vec, now: number) {
    if (h.bot || h.cls !== 'knight' || (h.level < COMBO.level && !h.resets)) return;
    // The four turns of a tempest are one attack.
    if (id === 'tempest' && h.chain.at(-1) === id) return;
    if (now - h.chainAt > COMBO.window || h.chain.includes(id)) h.chain = [];
    h.chain.push(id);
    h.chainAt = now;
    if (h.chain.length < 3) return;
    h.chain = [];
    this.at.tell(['combo', h.id, spot.x, spot.z]);
    for (const m of this.within(h, spot, COMBO.radius)) this.at.hit(h, m, COMBO.mult);
  }

  private attack(h: Hero, sk: SkillDef, aim: Foe | null) {
    const { wait, tell } = this.at, targets: number[] = aim ? [aim.id] : [];
    let spot: Vec = { x: h.x, z: h.z };
    const slow = (ms: number) => (m: Foe, now: number) => { m.slowUntil = now + ms; };
    const stun = (ms: number) => (m: Foe, now: number) => m.stun(ms, now);
    /** Several waves over one place. */
    const waves = (n: number, every: number, run: () => void) => { for (let i = 0; i < n; i++) wait(sk.delay + i * every, run); };
    switch (sk.id) {
      case 'spin': case 'quake': case 'inferno': case 'nova':
        wait(sk.delay, () => this.land(h, sk, this.within(h, h, sk.radius)));
        break;
      case 'slam':
        wait(sk.delay, () => this.land(h, sk, this.within(h, h, sk.radius), sk.mult, stun(1200)));
        break;
      case 'lunge': {
        // Lands an arm's length short of the enemy, on the near side.
        const d = dist(h, aim!), gap = Math.max(0, d - aim!.radius - 1.1);
        if (gap > 0.2) {
          h.x += ((aim!.x - h.x) / d) * gap; h.z += ((aim!.z - h.z) / d) * gap;
          resolve(this.at.zone(), h, h.radius);
        }
        h.goal = null;
        spot = { x: h.x, z: h.z };
        wait(sk.delay, () => this.land(h, sk, [aim!]));
        break;
      }
      case 'cleave': case 'fan': case 'rend': {
        const f = Math.atan2(aim!.x - h.x, aim!.z - h.z);
        spot = { x: aim!.x, z: aim!.z };
        wait(sk.delay, () => this.land(h, sk, this.within(h, h, sk.range).filter((m) => m === aim || Math.abs(turn(Math.atan2(m.x - h.x, m.z - h.z) - f)) <= sk.radius)));
        break;
      }
      case 'wave': case 'pierce': {
        const d = dist(h, aim!) || 1, ux = (aim!.x - h.x) / d, uz = (aim!.z - h.z) / d, from = { x: h.x, z: h.z };
        spot = { x: h.x + ux * sk.range, z: h.z + uz * sk.range };
        wait(sk.delay, () => this.land(h, sk, this.sort(from, this.at.foes(h).filter((m) => {
          const dx = m.x - from.x, dz = m.z - from.z, along = dx * ux + dz * uz;
          return along > -m.radius && along < sk.range + m.radius && Math.abs(dx * uz - dz * ux) <= sk.radius + m.radius;
        }))));
        break;
      }
      case 'fang': wait(sk.delay, () => this.land(h, sk, [aim!], sk.mult, stun(1000))); break;
      case 'thrust': case 'brand': wait(sk.delay, () => this.land(h, sk, [aim!], sk.mult, (m, now) => { m.brokenUntil = now + 6000; })); break;
      case 'frost': wait(sk.delay, () => this.land(h, sk, [aim!], sk.mult, slow(3000))); break;
      case 'moonfall':
        wait(sk.delay, () => {
          const at = { x: aim!.x, z: aim!.z };
          this.land(h, sk, [aim!]);
          this.land(h, sk, this.within(h, at, sk.radius).filter((m) => m !== aim), sk.mult / 2);
        });
        break;
      case 'bolt': {
        const chain = this.sort(aim!, this.within(h, aim!, sk.radius).filter((m) => m !== aim)).slice(0, 2);
        targets.push(...chain.map((m) => m.id));
        wait(sk.delay, () => { this.land(h, sk, [aim!]); this.land(h, sk, chain, sk.mult / 2); });
        break;
      }
      case 'triple': {
        const others = this.sort(h, this.within(h, aim!, sk.radius).filter((m) => m !== aim)).slice(0, 2);
        targets.push(...others.map((m) => m.id));
        while (targets.length < 3) targets.push(aim!.id);
        wait(sk.delay, () => targets.forEach((id) => { const m = this.at.foe(h, id); if (m) this.land(h, sk, [m]); }));
        break;
      }
      case 'flock': {
        const near = [aim!, ...this.sort(h, this.within(h, aim!, sk.radius).filter((m) => m !== aim))].slice(0, 6);
        targets.length = 0;
        for (let i = 0; i < 6; i++) targets.push(near[i % near.length].id);
        // A bird whose prey has already fallen turns to another.
        targets.forEach((id, i) => wait(sk.delay + i * 70, () => { const m = this.at.foe(h, id) ?? this.nearest(h, h, sk.range); if (m) this.land(h, sk, [m]); }));
        break;
      }
      case 'tempest': waves(4, 240, () => this.land(h, sk, this.within(h, h, sk.radius))); break;
      case 'vortex': {
        const at = (spot = { x: aim!.x, z: aim!.z });
        waves(3, 450, () => this.land(h, sk, this.within(h, at, sk.radius), sk.mult, (m) => {
          const d = dist(m, at);
          if (!m.steady && d > 0.8) { m.x += ((at.x - m.x) / d) * 0.8; m.z += ((at.z - m.z) / d) * 0.8; resolve(this.at.zone(), m, m.radius); }
        }));
        break;
      }
      case 'venom': {
        const at = (spot = { x: aim!.x, z: aim!.z }), per = Math.max(1, ((h.d.atkMin + h.d.atkMax) / 2) * (1 + h.d.dmgPct / 100) * POISON.each);
        wait(sk.delay, () => this.land(h, sk, this.within(h, at, sk.radius), sk.mult, (m, now) => { m.poison = { by: h.id, per, left: POISON.ticks, next: now + 1000 }; }));
        break;
      }
      case 'meteor': case 'winter': {
        const at = (spot = { x: aim!.x, z: aim!.z });
        wait(sk.delay, () => this.land(h, sk, this.within(h, at, sk.radius), sk.mult, sk.id === 'winter' ? slow(3000) : undefined));
        break;
      }
      case 'blizzard': case 'rain': {
        const at = (spot = { x: aim!.x, z: aim!.z }), ice = sk.id === 'blizzard';
        waves(ice ? 5 : 4, ice ? 400 : 260, () => this.land(h, sk, this.within(h, at, sk.radius), sk.mult, ice ? slow(1500) : undefined));
        break;
      }
      case 'spirits':
        waves(4, 380, () => this.land(h, sk, this.within(h, h, sk.radius).map((m) => ({ m, r: Math.random() })).sort((a, b) => a.r - b.r).slice(0, 6).map((x) => x.m)));
        targets.push(...this.sort(h, this.within(h, h, sk.radius)).slice(0, 6).map((m) => m.id));
        break;
    }
    tell(['skill', h.id, sk.id, spot.x, spot.z, targets]);
  }

  private blink(h: Hero, sk: SkillDef, to: Vec) {
    const d = dist(h, to), far = d > sk.range ? sk.range / d : 1, along = (k: number) => ({ x: h.x + (to.x - h.x) * far * k, z: h.z + (to.z - h.z) * far * k });
    // Not through the wall of a crypt.
    let k = 1;
    while (k > 0 && !sees(this.at.zone(), h, along(k))) k -= 0.1;
    const p = along(Math.max(0, k));
    // Out of one stone and not into the next.
    for (let i = 0; i < 3; i++) resolve(this.at.zone(), p, h.radius);
    this.at.tell(['skill', h.id, sk.id, p.x, p.z, []]);
    h.x = p.x; h.z = p.z;
    h.goal = null;
    h.target = 0;
    h.lootGoal = 0;
  }

  // ================================================================ songs and shouts

  private sing(h: Hero, id: BuffId, sk: SkillDef, now: number) {
    this.at.tell(['skill', h.id, sk.id, h.x, h.z, []]);
    for (const a of sk.radius && !this.at.solo() ? this.at.heroes.values() : [h]) {
      if (a.dead || dist(a, h) > sk.radius) continue;
      if (id === 'heal') { this.give(a, id, (a.d.maxHp * sk.mult) / (BUFF_MS.heal / 1000), now); continue; }
      this.give(a, id, id === 'rage' || id === 'shield' ? sk.mult : buffPower(id, h.stats), now);
    }
  }
  private give(a: Hero, id: BuffId, k: number, now: number) {
    const old = a.buffs.get(id);
    // A weaker song does not drown out a stronger one that is still heard.
    if (old && now < old.until && old.k > k && LASTING.includes(id)) return;
    a.buffs.set(id, { until: now + BUFF_MS[id], k });
    a.buffsDirty = true;
    if (!LASTING.includes(id)) return;
    const full = a.d.maxHp;
    a.recalc();
    // Vigor fills the health it adds.
    if (a.d.maxHp > full) a.hp += a.d.maxHp - full;
  }

  // ================================================================ beasts

  private call(h: Hero) {
    this.dismiss(h);
    const kind = PACK.filter(([l]) => h.level >= l).pop()![1], a = Math.random() * 6.28;
    const b = new Beast(this.at.newId(), MOBS[kind], Math.max(1, Math.round(h.level * 0.9)), h, h.x + Math.cos(a) * 1.6, h.z + Math.sin(a) * 1.6);
    resolve(this.at.zone(), b, b.radius);
    h.beast = b;
    this.at.beasts.set(b.id, b);
    this.at.appear(b);
    this.at.tell(['skill', h.id, 'call', b.x, b.z, []]);
  }
  dismiss(h: Hero) {
    if (!h.beast) return;
    if (this.at.beasts.delete(h.beast.id)) this.at.vanish(h.beast.id);
    h.beast = null;
  }
  hurtBeast(b: Beast, m: Mob) {
    if (!this.at.beasts.has(b.id)) return;
    const dmg = Math.round(mitigate(rnd(m.st.atkMin, m.st.atkMax), b.st.def));
    b.hp -= dmg;
    b.lastHurt = Date.now();
    this.at.tell(['dmg', b.id, m.id, dmg, 0]);
    if (b.hp > 0) return;
    this.at.tell(['die', b.id, m.id]);
    this.at.beasts.delete(b.id);
    b.master.beast = null;
    b.master.say(`Your ${b.def.name} has fallen.`);
  }
  tickBeast(b: Beast, dt: number, now: number) {
    const h = b.master, zone = this.at.zone();
    b.moving = false;
    const away = dist(b, h);
    if (away > 18) { b.x = h.x + rnd(-1.5, 1.5); b.z = h.z + rnd(-1.5, 1.5); resolve(zone, b, b.radius); b.target = 0; this.at.appear(b); return; }
    if (now - b.lastHurt > 5000) b.hp = Math.min(b.maxHp(), b.hp + b.maxHp() * dt * 0.03);
    let m = this.at.mobs.get(b.target) ?? null;
    if (m && dist(m, h) > 13) m = null;
    if (!m && !h.dead && now > b.thinkAt) {
      b.thinkAt = now + 300;
      // First what its master fights, then whatever has turned on either of them, then the nearest.
      const own = this.at.mobs.get(h.target), near = this.sort(b, [...this.at.mobs.values()].filter((q) => dist(b, q) - q.radius <= 7 && sees(zone, b, q) && dist(q, h) < 11));
      m = (own && dist(own, h) < 12 ? own : null) ?? near.find((q) => q.target === h.id || q.target === b.id) ?? near[0] ?? null;
    }
    b.target = m?.id ?? 0;
    if (m) {
      const d = dist(b, m) - m.radius;
      if (d > b.def.range) { b.moving = true; step(zone, b, m.x, m.z, b.def.speed * 1.5 * dt, b.radius); return; }
      if (now < b.nextAttack) return;
      b.nextAttack = now + b.def.attackMs;
      this.at.tell(['atk', b.id, m.id]);
      const foe = m;
      this.at.wait(380, () => {
        if (!this.at.beasts.has(b.id) || !this.at.mobs.has(foe.id)) return;
        // Energy makes the bond stronger.
        this.at.harm(h, foe, Math.round(mitigate(rnd(b.st.atkMin, b.st.atkMax) * (1 + Math.min(1, h.stats.ene / 400)), foe.st.def)), 0, b.id);
        if (Math.random() < 0.5 && !foe.def.boss) foe.target = b.id;
      });
      return;
    }
    if (away > 3) { b.moving = true; step(zone, b, h.x, h.z, Math.min(away - 2.4, Math.max(6.4, away * 1.4) * dt), b.radius); }
  }

  // ================================================================ poison

  tickPoison(m: Foe, now: number) {
    const p = m.poison;
    if (!p || now < p.next) return;
    const h = this.at.heroes.get(p.by);
    if (!h || --p.left < 0) { m.poison = null; return; }
    p.next = now + 1000;
    this.at.harm(h, m, Math.max(1, Math.round(p.per * rnd(0.9, 1.1) * (h.bot ? 0.6 : 1))), 4);
  }

  // ================================================================ Auto-Hunt

  /** Picks something off the bar, for a hero who hunts on their own. True when a skill was cast. */
  choose(h: Hero, m: Foe, d: number, now: number): boolean {
    const ready = h.bar.map((id) => SKILLS[id]).filter((s) => s && h.can(s.id) && now >= (h.cd[s.id] ?? 0) && h.mp >= s.mana);
    if (now < h.nextCast || !ready.length) return false;
    const spare = h.d.maxMp * 0.1;
    if (d < 9) for (const s of ready) {
      if (s.kind === 'call' ? !h.beast : s.kind === 'buff' && !h.has(s.id as BuffId, now) && (s.id !== 'heal' || h.hp < h.d.maxHp * 0.65)) { this.cast(h, s.id, 0, now); return true; }
    }
    // The heaviest that reaches comes first. A knight in the middle of a combo looks for a different one.
    const fresh = now - h.chainAt < COMBO.window ? h.chain : [];
    const s = ready.filter((k) => isAttack(k) && h.mp >= k.mana + spare && d <= (k.kind === 'self-aoe' ? k.radius - 0.6 : k.range))
      .sort((a, b) => Number(fresh.includes(a.id)) - Number(fresh.includes(b.id)) || b.cooldown - a.cooldown)[0];
    if (!s) return false;
    this.cast(h, s.id, m.id, now);
    return true;
  }
}

const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
