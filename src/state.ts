import type { CharacterView, Me, ServerConfig, Session, SpireView, UserView } from '../shared/protocol';
import type { ZoneId } from '../shared/world';

type Topic = 'me' | 'character' | 'user' | 'spire' | 'zone' | 'cooldown';

class Store {
  user: UserView | null = null;
  characters: Session['characters'] = [];
  config: ServerConfig = { sandbox: false, spirePeriodMs: 600_000, spireOpenMs: 180_000, now: Date.now() };
  character: CharacterView | null = null;
  me: Me | null = null;
  zone: ZoneId = 'haven';
  spire: SpireView | null = null;
  /** Client timestamps at which each skill is ready, and when its cooldown began. */
  ready = [0, 0, 0];
  castAt = [0, 0, 0];
  /** Server clock minus local clock. */
  skew = 0;
  private subs = new Map<Topic, Set<() => void>>();

  on(topic: Topic, fn: () => void) {
    if (!this.subs.has(topic)) this.subs.set(topic, new Set());
    this.subs.get(topic)!.add(fn);
  }
  emit(...topics: Topic[]) { for (const t of topics) this.subs.get(t)?.forEach((f) => f()); }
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
