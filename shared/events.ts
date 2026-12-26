import { ITEMS } from './data';
import { ZONES, isZone, type ZoneId } from './world';

/**
 * Places that open by the clock. The Spire lets anyone in through its gate. The Keep and the Muster take a
 * ticket from the crucible, and are held apart for heroes of about the same level.
 */
export type EventId = 'spire' | 'keep' | 'muster';
export interface Hours { periodMs: number; openMs: number; /** How far its openings lie behind the full period. */ offsetMs: number }
export type Timetable = Record<EventId, Hours>;

export interface EventDef {
  id: EventId;
  name: string;
  /** Used up at the door. */
  ticket?: string;
  /** What a hero must have reached. Riftblades get in at two thirds of it. */
  level: number;
  seats: number;
  text: string;
  pays: string;
}
export const EVENTS: Record<EventId, EventDef> = {
  spire: {
    id: 'spire', name: 'Crimson Spire', level: 1, seats: 99,
    text: 'Hold the arena through seven waves. Enter by the gate in the east of Haven Citadel.',
    pays: 'Most of a level, three Ember, two Umbral, a Rift and a Vital Jewel.',
  },
  keep: {
    id: 'keep', name: "The Widow's Keep", ticket: 'ticket_keep', level: 15, seats: 8,
    text: 'Take the bridge, break the gate and carry the Dawnbrand back to the Widow within ten minutes. The fallen wake at the landing.',
    pays: 'Most of a level, two Ember, two Umbral and two Rift Jewels, and more for whoever carried the sword.',
  },
  muster: {
    id: 'muster', name: 'The Grey Muster', ticket: 'ticket_muster', level: 15, seats: 14,
    text: 'Fourteen fighters in the same grey tabard, and no friends among them. The ground falls away from the edges in. The last one standing wins.',
    pays: 'Experience for everyone you fell. For the winner a Casket, two Ember, two Umbral, a Rift and a Vital Jewel.',
  },
};
export const EVENT_LIST = Object.values(EVENTS);
export const isEvent = (id: unknown): id is EventId => typeof id === 'string' && Object.hasOwn(EVENTS, id);

export function eventWindow(now: number, { periodMs, openMs, offsetMs }: Hours) {
  const start = Math.floor((now - offsetMs) / periodMs) * periodMs + offsetMs, open = now < start + openMs;
  return { open, closesAt: start + openMs, nextAt: open ? start : start + periodMs };
}

// ---------------------------------------------------------------- rooms

/** The lowest level of each hall. A hero fights beside, or against, those of the same bracket. */
export const BRACKETS = [1, 50, 90, 140, 200, 280];
export const bracketOf = (level: number) => BRACKETS.findLastIndex((l) => level >= l);
export function bracketName(level: number) {
  const i = bracketOf(level), to = BRACKETS[i + 1];
  return to ? `levels ${Math.max(BRACKETS[i], EVENTS.keep.level)} to ${to - 1}` : `level ${BRACKETS[i]} and up`;
}
/** The name of the room a hero of this level is taken to, as it stands in the database: a zone, or a zone and a bracket. */
export const roomFor = (to: ZoneId, level: number) => (isEvent(to) && EVENTS[to].ticket ? `${to}:${bracketOf(level)}` : to);
/** The zone a room shows, or null for a name that is not a room. */
export function zoneIn(room: string): ZoneId | null {
  const [id, n, ...rest] = room.split(':');
  if (!isZone(id) || rest.length) return null;
  const halls = isEvent(id) && !!EVENTS[id].ticket;
  return halls === (n !== undefined) && (!halls || /^[0-5]$/.test(n)) ? id : null;
}

// ---------------------------------------------------------------- the Crimson Spire

export const SPIRE_WAVES = 7;

// ---------------------------------------------------------------- the Widow's Keep

export const RELIC = 'dawnbrand';
export const KEEP_MS = 600_000;
/** What has to be done, in this order. */
export const KEEP_STEPS = ['bridge', 'gate', 'hall', 'reliquary', 'carry'] as const;
/** How close the bearer has to come to the Widow. */
export const HAND_OVER = 4;
/** The gate stands in the way until it is broken. */
export const keepBoxes = (open: boolean) => ZONES.keep.boxes.filter((b) => !open || b.prop !== 'portcullis');

// ---------------------------------------------------------------- the Grey Muster

export const MUSTER_MS = 200_000;
/** Half the width of the ground at first, and after each time an edge falls away. */
export const MUSTER_HALVES = [20, 15.5, 11.5, 8];
/** When that happens, counted from the start of the fight, and how long the ground groans before it goes. */
export const MUSTER_FALLS = [45_000, 85_000, 120_000];
export const MUSTER_WARNING = 8000;

/** Drops from about level 10 on, and is worth nothing to anyone but the crucible. */
export const TICKET_PARTS = Object.values(ITEMS).filter((i) => i.kind === 'part' && i.id.startsWith('part_')).map((i) => i.id);
