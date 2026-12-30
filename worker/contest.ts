import { EVENTS, eventWindow, type EventId, type Hours } from '../shared/events';
import type { EventView, GameEvent } from '../shared/protocol';
import type { Vec, Zone } from '../shared/world';
import type { Drop, Hero, Mob } from './entities';

/** What a timed event borrows from the room it runs in. */
export interface Hall {
  readonly heroes: Map<number, Hero>;
  readonly mobs: Map<number, Mob>;
  /** The room's own copy, so an event may change the lie of the land. */
  zone(): Zone;
  hours(): Hours;
  players(): Hero[];
  tell(e: GameEvent): void;
  spawn(id: string, level: number, x: number, z: number): Mob;
  /** Takes every monster away at once. */
  clear(): void;
  /** An adventurer who fills a gap in the ranks. */
  recruit(level: number, at: Vec): Hero;
  /** Takes a hero out of the room for good. */
  dismiss(h: Hero): void;
  /** Shows a hero anew, after they were moved from one place to another. */
  show(h: Hero): void;
  home(h: Hero, why?: string): void;
  /** Lays a thing on the ground that stays until somebody takes it. */
  drop(id: string, x: number, z: number): Drop;
  /** Experience as a share of what the hero's level takes, and goods for the bag. */
  reward(h: Hero, share: number, goods: readonly (readonly [id: string, n: number])[]): void;
  /** Kills a hero without a blow. */
  end(h: Hero, by: number, over?: Vec): void;
  /** Uses a skill from the bar, if one is ready. */
  fight(h: Hero, foe: Hero, now: number): void;
  /** The view of the event has to be sent again. */
  changed(): void;
}

/** One event in one room. The room tells it what happens, and it decides what comes of it. */
export abstract class Contest {
  abstract readonly id: EventId;
  phase: EventView['phase'] = 'closed';
  until = 0;
  /** What kills are worth here, next to a kill in the wilds. */
  readonly exp: number = 1;
  readonly jewels: number = 1;
  readonly exalted: number = 0.02;
  /** Everybody fights for themselves, under a tabard that hides them. */
  readonly solo: boolean = false;
  /** Who has paid their way in, by character. */
  protected guests = new Set<string>();
  /** Those who are still on their way, and how long they are waited for. */
  private due = new Map<string, number>();
  constructor(protected at: Hall) {}

  abstract view(): EventView;
  abstract tick(now: number): void;
  /** Whether heroes are each other's foes at the moment. */
  get rivals() { return false; }
  /** A fallen hero gets up again here. Otherwise they are sent home, and hear this. */
  rises(_h: Hero): boolean { return false; }
  parting(_h: Hero): string | undefined { return undefined; }
  /** Whether latecomers may still take a seat. */
  protected joinable() { return this.phase === 'lobby'; }
  protected abstract begin(now: number): void;

  /** Keeps a place for a hero who is about to pay for it, or says why there is none. */
  reserve(charId: string, now: number): string | null {
    const e = EVENTS[this.id];
    if (!eventWindow(now, this.at.hours()).open) return `${e.name} is closed. Its next opening is on the clock.`;
    if (this.phase === 'closed') this.begin(now);
    else if (!this.joinable()) return `${e.name} has begun without you. Your ticket is good for the next one.`;
    if (this.at.players().length + this.expected(now) >= e.seats) return `${e.name} is full. Your ticket is good for the next one.`;
    this.guests.add(charId);
    this.due.set(charId, now + 10_000);
    return null;
  }
  release(charId: string) { this.guests.delete(charId); this.due.delete(charId); }
  protected expected(now: number) {
    for (const [id, until] of this.due) if (now > until) this.due.delete(id);
    return this.due.size;
  }
  /** Nobody is here, and nobody is coming. */
  idle(now: number) { return !this.at.players().length && !this.expected(now); }
  admits(charId: string) { return this.guests.has(charId) && (this.phase === 'lobby' || this.phase === 'on'); }
  joined(h: Hero) {
    this.due.delete(h.charId);
    if (!this.guests.has(h.charId)) this.at.home(h);
  }
  left(_h: Hero) { /* Most events go on without them. */ }
  /** Someone has died here. */
  fell(_h: Hero, _by: number) { /* Nothing hangs on it. */ }
  killed(_m: Mob) { /* Nothing hangs on it. */ }
  /** Things of the event never reach a bag. True when the hero has it now, false when it stays where it is, and null for anything else. */
  takes(_h: Hero, _d: Drop): boolean | null { return null; }
  /** One hero's blow has landed on another. */
  struck(_v: Hero, _by: Hero, _heavy: boolean) { /* Only in the muster. */ }
  /** Leads an adventurer who is here for the event. */
  drive(_h: Hero, _now: number) { /* Only the muster has any. */ }
  reset() {
    this.phase = 'closed';
    this.until = 0;
    this.guests.clear();
    this.due.clear();
  }
  protected set(phase: EventView['phase'], until: number) {
    this.phase = phase;
    this.until = until;
    this.at.changed();
  }
  /** After the last word has been said, everyone goes home. */
  protected finish(now: number) {
    if (now <= this.until) return;
    this.set('closed', 0);
    for (const h of this.at.players()) this.at.home(h);
  }
}
