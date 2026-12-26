import type { GameEvent } from '../shared/protocol';
import { sameFloor, sees, type Vec, type Zone } from '../shared/world';
import type { Beast, Hero, Mob } from './entities';

/** What the room lends to those who fight in it by other rules than teeth and swords. */
export interface Ground {
  heroes: Map<number, Hero>; mobs: Map<number, Mob>; beasts: Map<number, Beast>;
  zone(): Zone;
  tell(e: GameEvent): void;
  wait(ms: number, run: () => void): void;
  spawn(id: string, level: number, x: number, z: number): Mob;
  hurt(h: Hero, m: Mob, mult: number): void;
  hurtBeast(b: Beast, m: Mob): void;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z), r2 = (n: number) => Math.round(n * 100) / 100;
/** Health left when a lord calls for help, the first time and the second. */
const CALL_AT = [0.66, 0.33], CALL_MS = 950;

/** Marks the ground. Whoever has not left the circle when the time is up is struck, unless the one who drew it has fallen. */
export function mark(at: Ground, m: Mob, x: number, z: number, r: number, ms: number, mult: number) {
  at.tell(['mark', m.id, r2(x), r2(z), r, ms]);
  at.wait(ms, () => {
    if (!at.mobs.has(m.id)) return;
    const inside = (b: Vec & { radius: number }) => Math.hypot(b.x - x, b.z - z) < r + b.radius * 0.4 && sameFloor(at.zone(), m, b);
    for (const h of at.heroes.values()) if (!h.dead && inside(h) && dist(h, at.zone().spawn) >= at.zone().safeRadius) at.hurt(h, m, mult);
    for (const b of [...at.beasts.values()]) if (inside(b)) at.hurtBeast(b, m);
  });
}

/** Everything a lord does that a common monster does not. Runs while it has somebody to fight. */
export function command(at: Ground, m: Mob, foe: Vec, now: number) {
  const lord = m.def.calls, part = m.hp / m.st.hp;
  if (lord && m.called < CALL_AT.length && part < CALL_AT[m.called]) {
    const n = 3 + m.called, turn = Math.random() * 6.28;
    const spots = Array.from({ length: n }, (_, i): [number, number] => { const a = turn + (i / n) * 6.28, r = m.radius + 3.4; return [r2(m.x + Math.sin(a) * r), r2(m.z + Math.cos(a) * r)]; });
    at.tell(['say', m.id, lord.cry[m.called++]]);
    at.tell(['call', m.id, spots]);
    m.nextAttack = Math.max(m.nextAttack, now + 1300);
    m.nextStrike = Math.max(m.nextStrike, now + 4000);
    at.wait(CALL_MS, () => {
      if (!at.mobs.has(m.id) || m.returning) return;
      for (const [x, z] of spots) {
        const h = at.spawn(lord.mob, Math.max(1, m.level - 8), x, z);
        // Enough to matter, never worth farming.
        h.st = { ...h.st, hp: Math.round(h.st.hp * 0.6), exp: Math.round(h.st.exp * 0.4) };
        h.hp = h.st.hp;
        h.helper = m.id;
        h.target = m.target;
      }
    });
    return;
  }
  if (now < m.nextStrike || dist(m, foe) > 13 || !sees(at.zone(), m, foe)) return;
  if (!m.nextStrike) { m.nextStrike = now + 5000; return; }
  m.nextStrike = now + 8000 + Math.random() * 3000;
  m.nextAttack = Math.max(m.nextAttack, now + 1500);
  if (dist(m, foe) < 4.5 + m.radius && Math.random() < 0.5) return mark(at, m, m.x, m.z, 4.4 + m.radius, 1350, 1.7);
  // Under the one it hates, and under two more of whoever is near it.
  const near = [...at.heroes.values()].filter((h) => !h.dead && dist(h, m) < 14 && dist(h, foe) > 2.5 && sees(at.zone(), m, h)).slice(0, 2);
  const a = Math.random() * 6.28;
  while (near.length < 2) { const b = a + near.length * 2.4; near.push({ x: foe.x + Math.sin(b) * 4.6, z: foe.z + Math.cos(b) * 4.6 } as Hero); }
  [foe, ...near].forEach((p, i) => mark(at, m, p.x, p.z, 2.6, 1250 + i * 180, 1.5));
}

/** Those who came for a lord go when the lord does, whether it fell or gave up the fight. */
export function dismiss(at: Ground, lord: Mob) {
  for (const h of [...at.mobs.values()]) if (h.helper === lord.id) { at.mobs.delete(h.id); at.tell(['die', h.id, 0]); }
}
