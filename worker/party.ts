import { DurableObject } from 'cloudflare:workers';
import type { ClassId } from '../shared/data';
import { PARTY_MAX } from '../shared/social';
import type { ZoneId } from '../shared/world';
import type { Env } from './env';

export interface Who { charId: string; name: string; cls: ClassId; level: number; /** Holds the second class. */ grown?: 1 }
interface Member extends Who { /** Null while the hero is offline or between zones, since `awayAt`. */ zone: ZoneId | null; awayAt: number }
/** The first member leads. A party without members has been dissolved. */
export interface Party { id: string; rev: number; at: number; members: Member[] }

/** A member who stays away this long loses their place. */
const AWAY_MS = 10 * 60_000;
/** A party nothing has happened to for this long is checked against the zones, in case one failed to report somebody leaving. */
const CHECK_MS = 12 * 3600_000;

/**
 * The one place that knows who is in which party. A hero who walks through a gate moves to another room,
 * so no single room could keep a party together. Rooms ask here, and are told whenever something changes.
 * Parties are stored, so they survive a restart.
 */
export class PartyHall extends DurableObject<Env> {
  private parties = new Map<string, Party>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      for (const p of (await ctx.storage.list<Party>()).values()) this.parties.set(p.id, p);
    });
  }

  private of(charId: string) {
    for (const p of this.parties.values()) if (p.members.some((m) => m.charId === charId)) return p;
    return null;
  }

  /** A hero has arrived in a zone, or gained a level there. Returns their party, if they have one. */
  async enter(who: Who, zone: ZoneId): Promise<Party | null> {
    const p = this.of(who.charId), m = p?.members.find((k) => k.charId === who.charId);
    if (!p || !m) return null;
    if (m.zone === zone && m.level === who.level && m.grown === who.grown) return p;
    Object.assign(m, who, { zone });
    return this.changed(p, zone);
  }
  async away(charId: string, zone: ZoneId) {
    const p = this.of(charId), m = p?.members.find((k) => k.charId === charId);
    // They may have arrived somewhere else before this word came.
    if (!p || m?.zone !== zone) return;
    m.zone = null;
    m.awayAt = Date.now();
    this.changed(p, null, [zone]);
  }

  /** Adds a hero to the leader's party, starting one if needed. Returns the party, or why it cannot be. */
  async join(lead: Who, guest: Who, zone: ZoneId): Promise<{ party?: Party; why?: string }> {
    if (lead.charId === guest.charId) return { why: 'You cannot invite yourself.' };
    if (this.of(guest.charId)) return { why: `${guest.name} is already in a party.` };
    let p = this.of(lead.charId);
    if (p && p.members[0].charId !== lead.charId) return { why: `${lead.name} no longer leads the party.` };
    if (p && p.members.length >= PARTY_MAX) return { why: 'The party is full.' };
    if (!p) {
      p = { id: crypto.randomUUID(), rev: 0, at: 0, members: [{ ...lead, zone, awayAt: 0 }] };
      this.parties.set(p.id, p);
    }
    p.members.push({ ...guest, zone, awayAt: 0 });
    return { party: this.changed(p, zone) };
  }

  /** Takes a hero out of their party. Everyone may leave, and the leader may send others away. */
  async leave(charId: string, by: string, zone: ZoneId): Promise<Party | null> {
    const p = this.of(charId);
    if (!p || (by !== charId && p.members[0].charId !== by)) return null;
    return this.remove(p, [charId], zone);
  }

  /** Carries party chat to the zones where the speaker is not. */
  async say(charId: string, text: string, from: ZoneId) {
    const p = this.of(charId), m = p?.members.find((k) => k.charId === charId);
    if (!p || !m) return;
    const zones = new Set(p.members.map((k) => k.zone));
    for (const z of zones) if (z && z !== from) this.ctx.waitUntil(this.room(z).partySay(p.id, m.name, text));
  }

  async alarm() {
    const now = Date.now();
    for (const p of [...this.parties.values()]) {
      const gone = p.members.filter((m) => !m.zone && now - m.awayAt >= AWAY_MS).map((m) => m.charId);
      if (gone.length) this.remove(p, gone, null);
      else if (now - p.at >= CHECK_MS) this.changed(p, null);
    }
    this.schedule();
  }

  private remove(p: Party, charIds: string[], zone: ZoneId | null) {
    const was = p.members.map((m) => m.zone);
    p.members = p.members.filter((m) => !charIds.includes(m.charId));
    // One hero alone is no party.
    if (p.members.length < 2) p.members = [];
    return this.changed(p, zone, was);
  }

  /** Stores a party and tells every zone concerned, apart from the one that asked and gets the answer directly. */
  private changed(p: Party, asker: ZoneId | null, also: (ZoneId | null)[] = []) {
    p.rev++;
    p.at = Date.now();
    if (p.members.length) this.ctx.waitUntil(this.ctx.storage.put(p.id, p));
    else {
      this.parties.delete(p.id);
      this.ctx.waitUntil(this.ctx.storage.delete(p.id));
    }
    this.schedule();
    for (const z of new Set([...p.members.map((m) => m.zone), ...also])) if (z && z !== asker) this.ctx.waitUntil(this.tell(p, z));
    return p;
  }
  private room(z: ZoneId) { return this.env.ZONE_ROOM.get(this.env.ZONE_ROOM.idFromName(z)); }

  private async tell(p: Party, z: ZoneId) {
    try {
      const here = await this.room(z).partyChanged(p);
      for (const m of p.members) if (m.zone === z && !here.includes(m.charId)) await this.away(m.charId, z);
    } catch (e) {
      console.error('Could not tell a zone about a party', z, e);
    }
  }

  private schedule() {
    let at = Infinity;
    for (const p of this.parties.values()) at = Math.min(at, p.at + CHECK_MS, ...p.members.filter((m) => !m.zone).map((m) => m.awayAt + AWAY_MS));
    this.ctx.waitUntil(at < Infinity ? this.ctx.storage.setAlarm(at) : this.ctx.storage.deleteAlarm());
  }
}
