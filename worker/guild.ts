import { DurableObject } from 'cloudflare:workers';
import { CLASSES, type ClassId } from '../shared/data';
import { GUILD_FEE, GUILD_LEVEL, RANK, WAR, guildCap, isCrest, isGuildName, type Rank } from '../shared/rivalry';
import { isGrown } from '../shared/trials';
import type { Env } from './env';
import { requireTown, syncAfter, syncBefore, type CharacterRow } from './characters';
import { ApiError, assertSql, isAssertFailure, isCheckFailure, isUniqueFailure, str } from './http';
import type { Who } from './party';

export interface GuildMate extends Who { rank: Rank; /** The name of the room they are in, or null while they are away. */ room: string | null }
export interface GuildWar { foe: { id: string; name: string; crest: string }; mine: number; theirs: number; until: number }
/** Games of hollowball against other guilds. */
export interface Played { won: number; lost: number }
/** The master comes first, then the officers. A guild without members has been disbanded. */
export interface Guild { id: string; name: string; crest: string; won: number; lost: number; ball: Played; rev: number; members: GuildMate[]; war: GuildWar | null }

/** One war as it is stored, seen from neither side. */
interface War { id: string; sides: [string, string]; score: [number, number]; until: number }
interface Declared { from: string; until: number }

/**
 * Knows who is in which guild, where they are, and which guilds are at war. Membership lives in the database,
 * and once a guild is founded, this object is the only one that writes it. Where everyone is and how wars stand
 * is kept in its own storage.
 */
export class GuildHall extends DurableObject<Env> {
  private guilds = new Map<string, Guild>();
  private loading = new Map<string, Promise<Guild | null>>();
  private rooms = new Map<string, string>();
  private wars = new Map<string, War>();
  private games = new Map<string, Played>();
  /** Declarations of war that wait for an answer, by the guild that was challenged. */
  private declared = new Map<string, Declared>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      for (const [k, v] of await ctx.storage.list<string | War | Played>()) {
        if (k.startsWith('at:')) this.rooms.set(k.slice(3), v as string);
        else if (k.startsWith('ball:')) this.games.set(k.slice(5), v as Played);
        else if (k.startsWith('war:')) this.wars.set((v as War).id, v as War);
      }
    });
  }

  // ================================================================ reading

  private get(id: string): Promise<Guild | null> | Guild | null {
    const g = this.guilds.get(id);
    if (g) return g;
    let work = this.loading.get(id);
    if (!work) this.loading.set(id, (work = this.load(id).finally(() => this.loading.delete(id))));
    return work;
  }
  private async load(id: string): Promise<Guild | null> {
    const db = this.env.DB, [head, list] = await db.batch<Record<string, unknown>>([
      db.prepare('SELECT * FROM guilds WHERE id = ?').bind(id),
      db.prepare(`SELECT m.character_id, m.rank, c.name, COALESCE(c.calling, c.class) AS cls, c.level, c.trial FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY m.rank DESC, m.joined_at`).bind(id),
    ]);
    const row = head.results[0] as { id: string; name: string; crest: string; won: number; lost: number } | undefined;
    if (!row || !list.results.length) return null;
    const g: Guild = {
      id, name: row.name, crest: row.crest, won: row.won, lost: row.lost, ball: this.games.get(id) ?? { won: 0, lost: 0 }, rev: Date.now(), war: null,
      members: list.results.map((m) => ({
        charId: m.character_id as string, name: m.name as string, cls: (CLASSES[m.cls as ClassId] ? m.cls : 'knight') as ClassId, level: m.level as number, rank: m.rank as Rank, room: this.rooms.get(m.character_id as string) ?? null,
        ...(isGrown(m.cls as ClassId, m.trial as number) ? { grown: 1 as const } : {}),
      })),
    };
    this.guilds.set(id, g);
    await this.arm(g);
    return g;
  }
  /** Fills in how the war of a guild stands. */
  private async arm(g: Guild) {
    const w = [...this.wars.values()].find((v) => v.sides.includes(g.id));
    if (!w) { g.war = null; return; }
    const i = w.sides[0] === g.id ? 0 : 1, foe = this.guilds.get(w.sides[1 - i]) ?? await this.env.DB.prepare('SELECT id, name, crest FROM guilds WHERE id = ?').bind(w.sides[1 - i]).first<{ id: string; name: string; crest: string }>();
    g.war = foe ? { foe: { id: foe.id, name: foe.name, crest: foe.crest }, mine: w.score[i], theirs: w.score[1 - i], until: w.until } : null;
  }

  // ================================================================ coming and going

  /** A member has arrived in a room, or has changed there. Null when they are in this guild no more. */
  async enter(guildId: string, who: Who, room: string): Promise<Guild | null> {
    const g = await this.get(guildId), m = g?.members.find((k) => k.charId === who.charId);
    if (!g || !m) return null;
    if (m.room === room && m.level === who.level && m.grown === who.grown) return g;
    Object.assign(m, who);
    this.move(m, room);
    return this.changed(g, room);
  }
  async away(guildId: string, charId: string, room: string) {
    const g = await this.get(guildId), m = g?.members.find((k) => k.charId === charId);
    // They may have arrived somewhere else before this word came.
    if (!g || m?.room !== room) return;
    this.move(m, null);
    this.changed(g, null);
  }
  private move(m: GuildMate, room: string | null) {
    m.room = room;
    if (room) { this.rooms.set(m.charId, room); this.ctx.waitUntil(this.ctx.storage.put(`at:${m.charId}`, room)); }
    else { this.rooms.delete(m.charId); this.ctx.waitUntil(this.ctx.storage.delete(`at:${m.charId}`)); }
  }

  // ================================================================ members

  /** Takes a hero into the guild of whoever asked them. */
  async join(guildId: string, by: string, who: Who, room: string): Promise<{ guild?: Guild; why?: string }> {
    const g = await this.get(guildId), host = g?.members.find((k) => k.charId === by);
    if (!g || !host?.rank) return { why: 'That offer no longer stands.' };
    const cap = guildCap(g.members[0].level);
    if (g.members.length >= cap) return { why: `${g.name} is full. It has room for ${cap}.` };
    const db = this.env.DB;
    try {
      await db.batch([
        assertSql(db, '(SELECT COUNT(*) FROM guild_members WHERE guild_id = ?) BETWEEN 1 AND ?', g.id, cap - 1),
        db.prepare('INSERT INTO guild_members (character_id, guild_id, rank, joined_at) VALUES (?, ?, 0, ?)').bind(who.charId, g.id, Date.now()),
      ]);
    } catch (e) {
      if (isUniqueFailure(e)) return { why: `${who.name} is already in a guild.` };
      if (isAssertFailure(e)) return { why: `${g.name} is full.` };
      throw e;
    }
    if (g.members.some((m) => m.charId === who.charId)) return { guild: g };
    const m: GuildMate = { ...who, rank: 0, room: null };
    g.members.push(m);
    this.move(m, room);
    return { guild: this.changed(g, room, `${who.name} has joined ${g.name}.`) };
  }
  /** A member goes, or is sent away by someone above them. */
  async leave(guildId: string, name: string, by: string): Promise<string | null> {
    const g = await this.get(guildId), me = g?.members.find((k) => k.charId === by), m = g?.members.find((k) => k.name === name);
    if (!g || !me || !m) return 'They are not in your guild.';
    if (m === me && m.rank === 2) return 'Name another master first, or disband the guild.';
    if (m !== me && m.rank >= me.rank) return `Only someone above ${m.name} can send them away.`;
    await this.env.DB.prepare('DELETE FROM guild_members WHERE character_id = ? AND guild_id = ? AND rank < 2').bind(m.charId, g.id).run();
    g.members = g.members.filter((k) => k !== m);
    const { room } = m;
    this.move(m, null);
    this.changed(g, null, m === me ? `${m.name} has left ${g.name}.` : `${me.name} has sent ${m.name} away.`, [room]);
    return null;
  }
  /** The master names an officer, takes that back, or hands the guild over. */
  async promote(guildId: string, name: string, rank: Rank, by: string): Promise<string | null> {
    const g = await this.get(guildId), me = g?.members.find((k) => k.charId === by), m = g?.members.find((k) => k.name === name);
    if (!g || !me || !m) return 'They are not in your guild.';
    if (me.rank !== 2 || m === me) return 'Only the master can do that.';
    if (m.rank === rank) return null;
    const db = this.env.DB, set = (r: Rank, id: string) => db.prepare('UPDATE guild_members SET rank = ? WHERE character_id = ? AND guild_id = ?').bind(r, id, g.id);
    // There is never more than one master, not even for a moment.
    await db.batch(rank === 2 ? [set(1, me.charId), set(2, m.charId)] : [set(rank, m.charId)]);
    if (rank === 2) me.rank = 1;
    m.rank = rank;
    g.members.sort((a, b) => b.rank - a.rank);
    this.changed(g, null, rank === 2 ? `${m.name} is the master of ${g.name} now.` : `${m.name} is ${rank ? 'an officer' : 'a member'} now.`);
    return null;
  }
  async recrest(guildId: string, crest: string, by: string): Promise<string | null> {
    const g = await this.get(guildId);
    if (g?.members[0].charId !== by) return `Only the ${RANK[2].toLowerCase()} can change the crest.`;
    if (g.crest === crest) return null;
    await this.env.DB.prepare('UPDATE guilds SET crest = ? WHERE id = ?').bind(crest, g.id).run();
    g.crest = crest;
    this.changed(g, null, `${g.name} flies a new crest.`);
    const foe = g.war && this.guilds.get(g.war.foe.id);
    if (foe) { await this.arm(foe); this.changed(foe, null); }
    return null;
  }
  async disband(guildId: string, by: string): Promise<string | null> {
    const g = await this.get(guildId);
    if (g?.members[0].charId !== by) return 'Only the master can disband the guild.';
    if (g.war) return 'Not in the middle of a war. Give it up first.';
    const db = this.env.DB;
    await db.batch([db.prepare('DELETE FROM guild_members WHERE guild_id = ?').bind(g.id), db.prepare('DELETE FROM guilds WHERE id = ?').bind(g.id)]);
    const all = g.members.map((m) => m.room);
    for (const m of g.members) this.move(m, null);
    g.members = [];
    this.declared.delete(g.id);
    if (this.games.delete(g.id)) await this.ctx.storage.delete(`ball:${g.id}`);
    this.changed(g, null, `${g.name} is no more.`, all);
    this.guilds.delete(g.id);
    return null;
  }

  /** Carries guild chat to the rooms where the speaker is not. */
  async say(guildId: string, charId: string, text: string, from: string) {
    const g = await this.get(guildId), m = g?.members.find((k) => k.charId === charId);
    if (!g || !m) return;
    for (const z of new Set(g.members.map((k) => k.room))) if (z && z !== from) this.ctx.waitUntil(this.room(z).guildSay(g.id, m.name, text));
  }

  // ================================================================ hollowball

  /** Tells members in other lands that someone has called them to a game. */
  async rally(guildId: string, charId: string, from: string) {
    const g = await this.get(guildId), m = g?.members.find((k) => k.charId === charId);
    if (!g || !m) return;
    const copy = structuredClone(g);
    for (const z of new Set(g.members.map((k) => k.room))) if (z && z !== from) this.ctx.waitUntil(this.tell(g, copy, z, `${m.name} calls you to a game of hollowball at the Hollowring.`));
  }
  /** Writes down how a game between two guilds went. */
  async played(ids: [string, string], winner: 0 | 1) {
    for (const i of [0, 1] as const) {
      const g = await this.get(ids[i]);
      if (!g) continue;
      const { won, lost } = g.ball;
      g.ball = i === winner ? { won: won + 1, lost } : { won, lost: lost + 1 };
      this.games.set(g.id, g.ball);
      await this.ctx.storage.put(`ball:${g.id}`, g.ball);
      this.changed(g, null);
    }
  }

  // ================================================================ war

  /** Sends a declaration of war to the master of another guild. */
  async declare(guildId: string, name: string, by: string): Promise<string | null> {
    const now = Date.now(), g = await this.get(guildId);
    if (g?.members[0].charId !== by) return 'Only the master can declare war.';
    if (g.war) return `You are at war with ${g.war.foe.name} already.`;
    const row = await this.env.DB.prepare('SELECT id FROM guilds WHERE name = ?').bind(name).first<{ id: string }>(), foe = row && await this.get(row.id);
    if (!foe) return `There is no guild called ${name}.`;
    if (foe === g) return 'You cannot fight yourselves.';
    if (foe.war) return `${foe.name} is busy with another war.`;
    const master = foe.members[0];
    if (!master.room) return `The master of ${foe.name} is not here to answer.`;
    const old = this.declared.get(foe.id);
    if (old && old.until > now) return old.from === g.id ? `${foe.name} has not answered yet.` : `${foe.name} is thinking about another war. Try again in a minute.`;
    // Two guilds that declare war on each other have agreed.
    if (this.declared.get(g.id)?.from === foe.id && this.declared.get(g.id)!.until > now) return this.answer(g.id, by, true);
    this.declared.set(foe.id, { from: g.id, until: now + WAR.askMs });
    const heard = await this.room(master.room).warAsked(master.charId, g.name, g.members[0].name).catch(() => false);
    if (heard) return null;
    this.declared.delete(foe.id);
    return `The master of ${foe.name} is not here to answer.`;
  }
  async answer(guildId: string, by: string, yes: boolean): Promise<string | null> {
    const g = await this.get(guildId), ask = this.declared.get(guildId);
    if (g?.members[0].charId !== by || !ask) return yes ? 'That declaration no longer stands.' : null;
    this.declared.delete(guildId);
    const from = await this.get(ask.from);
    if (!from || ask.until < Date.now() || g.war || from.war) return yes ? 'That declaration no longer stands.' : null;
    if (!yes) { this.news(from, `${g.name} will not go to war with you.`); return null; }
    const w: War = { id: crypto.randomUUID(), sides: [from.id, g.id], score: [0, 0], until: Date.now() + WAR.ms };
    this.wars.set(w.id, w);
    await this.ctx.storage.put(`war:${w.id}`, w);
    this.schedule();
    await Promise.all([this.arm(g), this.arm(from)]);
    this.changed(g, null, `You are at war with ${from.name}.`);
    this.changed(from, null, `You are at war with ${g.name}.`);
    return null;
  }
  async surrender(guildId: string, by: string): Promise<string | null> {
    const g = await this.get(guildId), w = [...this.wars.values()].find((v) => v.sides.includes(guildId));
    if (g?.members[0].charId !== by || !w) return 'Only the master can give up a war.';
    await this.end(w, w.sides[0] === guildId ? 1 : 0, `${g.name} has given up.`);
    return null;
  }
  /** One member has brought down another. Only counts between guilds at war. */
  async struck(by: string, victim: string, guildId: string, foeId: string) {
    const w = [...this.wars.values()].find((v) => v.sides.includes(guildId) && v.sides.includes(foeId)), [g, foe] = [await this.get(guildId), await this.get(foeId)];
    const a = g?.members.find((m) => m.charId === by), v = foe?.members.find((m) => m.charId === victim);
    if (!w || !this.wars.has(w.id) || !g || !foe || !a || !v) return;
    const i = w.sides[0] === g.id ? 0 : 1, worth = WAR.worth[v.rank];
    w.score[i] = Math.min(WAR.points, w.score[i] + worth);
    const say = `${a.name} has brought down ${v.name}${v.rank ? `, ${v.rank === 2 ? 'the master' : 'an officer'} of ${foe.name}` : ''}: ${worth} ${worth > 1 ? 'points' : 'point'} to ${g.name}.`;
    if (w.score[i] >= WAR.points) return this.end(w, i, say);
    this.ctx.waitUntil(this.ctx.storage.put(`war:${w.id}`, w));
    await Promise.all([this.arm(g), this.arm(foe)]);
    for (const k of [g, foe]) this.changed(k, null, say);
  }
  /** `winner` is a side, or -1 when nobody won. */
  private async end(w: War, winner: number, why = '') {
    if (!this.wars.delete(w.id)) return;
    await this.ctx.storage.delete(`war:${w.id}`);
    this.schedule();
    const db = this.env.DB, sides = await Promise.all(w.sides.map((id) => this.get(id)));
    if (winner >= 0) await db.batch([db.prepare('UPDATE guilds SET won = won + 1 WHERE id = ?').bind(w.sides[winner]), db.prepare('UPDATE guilds SET lost = lost + 1 WHERE id = ?').bind(w.sides[1 - winner])]);
    sides.forEach((g, i) => {
      if (!g) return;
      g.war = null;
      if (winner === i) g.won++; else if (winner >= 0) g.lost++;
      const other = sides[1 - i]?.name ?? 'the other guild', score = `${w.score[i]} to ${w.score[1 - i]}`;
      this.changed(g, null, `${why ? `${why} ` : ''}${winner < 0 ? `The war with ${other} ends even, ${score}.` : winner === i ? `You have won the war against ${other}, ${score}.` : `You have lost the war against ${other}, ${score}.`}`);
    });
  }

  async alarm() {
    const now = Date.now();
    for (const w of [...this.wars.values()]) if (w.until <= now) await this.end(w, w.score[0] === w.score[1] ? -1 : w.score[0] > w.score[1] ? 0 : 1, 'Time is up.');
    this.schedule();
  }
  private schedule() {
    const at = Math.min(...[...this.wars.values()].map((w) => w.until));
    this.ctx.waitUntil(at < Infinity ? this.ctx.storage.setAlarm(at) : this.ctx.storage.deleteAlarm());
  }

  // ================================================================ telling

  private room(z: string) { return this.env.ZONE_ROOM.get(this.env.ZONE_ROOM.idFromName(z)); }
  /** Tells every room concerned, apart from the one that asked and gets the answer directly. */
  private changed(g: Guild, asker: string | null, news = '', also: (string | null)[] = []) {
    g.rev = Math.max(g.rev + 1, Date.now());
    // What is sent is what is true now, whatever changes while it is on its way.
    const copy = structuredClone(g);
    for (const z of new Set([...g.members.map((m) => m.room), ...also])) if (z && (z !== asker || news)) this.ctx.waitUntil(this.tell(g, copy, z, news));
    return copy;
  }
  private news(g: Guild, text: string) { this.changed(g, null, text); }
  private async tell(g: Guild, copy: Guild, z: string, news: string) {
    try {
      const here = await this.room(z).guildChanged(copy, news);
      for (const m of g.members) if (m.room === z && !here.includes(m.charId)) { this.move(m, null); this.changed(g, null); }
    } catch (e) {
      console.error('Could not tell a zone about a guild', z, e);
    }
  }
}

/** Writes a new guild into the book, with one hero in it. */
export async function foundGuild(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const name = str(body.name, 'name', 40).trim().replace(/ +/g, ' '), crest = str(body.crest, 'crest', 64), db = env.DB, id = crypto.randomUUID(), now = Date.now();
  if (!isGuildName(name)) throw new ApiError(400, 'Guild names are 3 to 16 letters, digits and spaces, starting with a letter.');
  if (!isCrest(crest)) throw new ApiError(400, 'Paint a crest first.');
  await syncBefore(env, c);
  try {
    await db.batch([
      assertSql(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND (level >= ? OR resets > 0))', c.id, GUILD_LEVEL),
      db.prepare('INSERT INTO guilds (id, name, crest, created_at) VALUES (?, ?, ?, ?)').bind(id, name, crest, now),
      db.prepare('INSERT INTO guild_members (character_id, guild_id, rank, joined_at) VALUES (?, ?, 2, ?)').bind(c.id, id, now),
      db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(GUILD_FEE, c.id),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) throw new ApiError(403, `You can found a guild from level ${GUILD_LEVEL} on.`);
    if (isCheckFailure(e, 'gold')) throw new ApiError(402, `Founding a guild costs ${GUILD_FEE.toLocaleString('en')} gold.`);
    if (isUniqueFailure(e, 'guilds.name')) throw new ApiError(409, 'There is a guild by that name already.');
    if (isUniqueFailure(e)) throw new ApiError(409, 'You are in a guild already.');
    throw e;
  }
  await syncAfter(env, c);
}
