import type { EventId, Hours, Timetable } from '../shared/events';
import type { GuildHall } from './guild';
import type { PartyHall } from './party';
import type { ZoneRoom } from './zone';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ZONE_ROOM: DurableObjectNamespace<ZoneRoom>;
  PARTY_HALL: DurableObjectNamespace<PartyHall>;
  GUILD_HALL: DurableObjectNamespace<GuildHall>;
  DEV_SANDBOX_PAYMENTS: string;
  PAYMENT_PROVIDER: string;
  SPIRE_PERIOD_MIN: string;
  SPIRE_OPEN_MIN: string;
  KEEP_PERIOD_MIN: string;
  KEEP_OPEN_MIN: string;
  MUSTER_PERIOD_MIN: string;
  MUSTER_OPEN_MIN: string;
  RAID_PERIOD_MIN: string;
  RAID_OPEN_MIN: string;
  JWT_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  LEMONSQUEEZY_API_KEY?: string;
  LEMONSQUEEZY_STORE_ID?: string;
  LEMONSQUEEZY_VARIANT_ID?: string;
  LEMONSQUEEZY_WEBHOOK_SECRET?: string;
}

/** When each event opens. The Keep and the Muster start a quarter and three quarters into their period, so something is always about to begin. */
export function timetable(env: Env): Timetable {
  const hours = (period: string, open: string, usual: [number, number], late: number): Hours => {
    const periodMs = Math.max(1, Number(period) || usual[0]) * 60_000;
    return { periodMs, openMs: Math.max(0.5, Number(open) || usual[1]) * 60_000, offsetMs: periodMs * late };
  };
  return {
    spire: hours(env.SPIRE_PERIOD_MIN, env.SPIRE_OPEN_MIN, [10, 3], 0), keep: hours(env.KEEP_PERIOD_MIN, env.KEEP_OPEN_MIN, [20, 5], 0.25), muster: hours(env.MUSTER_PERIOD_MIN, env.MUSTER_OPEN_MIN, [20, 5], 0.75),
  } satisfies Record<EventId, Hours>;
}

/** A period of 0 turns raids off. */
export const raidTiming = (env: Env) => ({
  periodMs: Math.max(0, Number(env.RAID_PERIOD_MIN ?? 12) || 0) * 60_000,
  openMs: Math.max(0.5, Number(env.RAID_OPEN_MIN) || 6) * 60_000,
});

/**
 * Sandbox payments need the flag and a hostname that only exists on a developer's machine or LAN.
 * Cloudflare never routes such a hostname to a deployed Worker, so a forgotten flag is harmless.
 */
export function sandboxEnabled(env: Env, url: URL) {
  if (env.DEV_SANDBOX_PAYMENTS !== 'true') return false;
  const h = url.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' ||
    /^10\.\d+\.\d+\.\d+$/.test(h) || /^192\.168\.\d+\.\d+$/.test(h) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(h);
}
