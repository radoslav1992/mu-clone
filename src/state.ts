import type { BallView, CharacterView, DealView, DuelView, EventView, GuildView, Me, OwnStall, PartyView, ServerConfig, Session, StallView, UserView } from '../shared/protocol';
import { EQUIP_SLOTS, ITEMS } from '../shared/data';
import { readOpts } from '../shared/options';
import { knows, readBar, type BuffId } from '../shared/skills';
import { isGrown } from '../shared/trials';
import type { ZoneId } from '../shared/world';

type Topic = 'me' | 'character' | 'user' | 'event' | 'zone' | 'cooldown' | 'party' | 'deal' | 'people' | 'buffs' | 'guild' | 'duel' | 'stall' | 'ball';

const WEAPON = EQUIP_SLOTS.indexOf('weapon');

function remembered(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem('muted') ?? '[]');
    return Array.isArray(v) ? v.filter((n) => typeof n === 'string') : [];
  } catch { return []; }
}

class Store {
  user: UserView | null = null;
  characters: Session['characters'] = [];
  config: ServerConfig = {
    sandbox: false,
    hours: { spire: { periodMs: 600_000, openMs: 180_000, offsetMs: 0 }, keep: { periodMs: 1_200_000, openMs: 300_000, offsetMs: 300_000 }, muster: { periodMs: 1_200_000, openMs: 300_000, offsetMs: 900_000 } },
    raidPeriodMs: 720_000, raidOpenMs: 360_000, now: Date.now(),
  };
  character: CharacterView | null = null;
  me: Me | null = null;
  zone: ZoneId = 'haven';
  /** The timed event this hero is in the middle of. */
  event: EventView | null = null;
  party: PartyView | null = null;
  guild: GuildView | null = null;
  /** The duels in this land. */
  duels: DuelView[] = [];
  /** The game of hollowball in this land. */
  ball: BallView | null = null;
  /** Everyone whom the hero's blows would hit. The server says who that is. */
  odds = new Set<number>();
  /** The trade that is open, as the server last described it. */
  deal: DealView | null = null;
  /** The stall in front of this hero, and the one they keep themselves. */
  stall: StallView | null = null;
  own: OwnStall | null = null;
  /** Players this browser does not want to hear from. */
  muted = new Set<string>(remembered());
  /** Client timestamps at which each skill that is cooling down is ready again. */
  ready: Record<string, number> = {};
  /** Songs, shouts and shields at work on the hero, with the time each ends. */
  buffs: { id: BuffId; until: number }[] = [];
  /** Server clock minus local clock. */
  skew = 0;
  private subs = new Map<Topic, Set<() => void>>();

  on(topic: Topic, fn: () => void) {
    if (!this.subs.has(topic)) this.subs.set(topic, new Set());
    this.subs.get(topic)!.add(fn);
  }
  emit(...topics: Topic[]) { for (const t of topics) this.subs.get(t)?.forEach((f) => f()); }
  mute(name: string, on: boolean) {
    if (on) this.muted.add(name); else this.muted.delete(name);
    try { localStorage.setItem('muted', JSON.stringify([...this.muted].slice(-200))); } catch { /* Kept for this visit only. */ }
    this.emit('people');
  }
  /** The skills on the bar, five places long, with '' for an empty one. */
  get bar() { const c = this.character; return c ? readBar(c.bar, c.class) : []; }
  /** Whose weapon is in hand, if it carries a skill. */
  get armed() { const w = this.character?.items.find((i) => i.location === 'equip' && i.slot === WEAPON); return (w && readOpts(w.opts).skill && ITEMS[w.base_id].cls) || null; }
  can(id: string) { const c = this.character; return !!c && knows(c.class, id, { skills: c.skills, armed: this.armed, grown: isGrown(c.class, c.trial) }); }
  serverNow() { return Date.now() + this.skew; }

  setSession(s: Session | (Omit<Session, 'user'> & { user: null })) {
    this.user = s.user;
    this.characters = s.characters;
    this.config = s.config;
    this.skew = s.config.now - Date.now();
    this.emit('user');
  }
}
export const store = new Store();
export const isTouch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
