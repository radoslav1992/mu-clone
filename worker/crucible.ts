import { CLASSES, ITEMS, type ClassId, type ItemRow, type JewelId } from '../shared/data';
import { findRoom } from '../shared/bag';
import { FRUITS, FRUIT_ODDS, MAX_FED, RIFT_WEAPONS, STAT_WORD, WORK, chanceOf, fruitCap, makes, workProblem, type Work, type WorkId } from '../shared/crucible';
import { writeOpts } from '../shared/options';
import type { CrucibleResult } from '../shared/protocol';
import { bagRows, loadCharacter, loadItems, requireTown, settled, syncAfter, syncBefore, type CharacterRow } from './characters';
import type { UserRow } from './auth';
import type { Env } from './env';
import { run, spendJewels } from './forge';
import { ApiError, assertSql, isAssertFailure, secureRandom, str } from './http';

const oneOf = <T>(list: T[]) => list[Math.floor(secureRandom() * list.length)];

/** What a work that went well turns out. */
function yields(w: Work, cls: ClassId): { base: string; up: number; opts: string } {
  const a = secureRandom(), add = a < 0.7 ? 0 : a < 0.9 ? 1 : a < 0.98 ? 2 : 3, luck = secureRandom() < 0.25;
  if (w.id === 'fruit') return { base: oneOf(FRUITS), up: 0, opts: '' };
  if (w.id === 'veil' || w.id === 'tabard') return { base: makes(w, cls)!, up: 0, opts: '' };
  if (w.id === 'weapon') {
    const own = secureRandom() < 0.6 ? CLASSES[cls].arms.map((arm) => `weapon_${arm}_rift`) : RIFT_WEAPONS;
    return { base: oneOf(own), up: Math.floor(secureRandom() * 5), opts: writeOpts({ luck, skill: secureRandom() < 0.5, add, ex: 0 }) };
  }
  // One foal in six is better than its kind.
  if (w.id === 'steed') return { base: makes(w, cls)!, up: 0, opts: writeOpts({ luck: false, skill: false, add: 0, ex: secureRandom() < 0.16 ? 1 << Math.floor(secureRandom() * 6) : 0 }) };
  return { base: makes(w, cls)!, up: 0, opts: writeOpts({ luck, skill: false, add, ex: w.id === 'great' && secureRandom() < 0.2 ? 1 << Math.floor(secureRandom() * 6) : 0 }) };
}
/** The largest thing each work can turn out, for finding room before anything is rolled. */
const largest = (w: Work, cls: ClassId) => makes(w, cls) ?? (w.id === 'fruit' ? FRUITS[0] : RIFT_WEAPONS[0]);

/**
 * Puts pieces, jewels and gold into the crucible. All of it is settled in one transaction, and what it takes
 * is checked again there, so nothing can be spent twice or slipped away while it burns.
 */
export async function combine(env: Env, c: CharacterRow, body: Record<string, unknown>): Promise<CrucibleResult> {
  requireTown(c);
  const db = env.DB, w = Object.hasOwn(WORK, String(body.work)) ? WORK[body.work as WorkId] : null, ids = body.fed ?? [];
  if (!w) throw new ApiError(400, 'The crucible does not know that work.');
  if (!Array.isArray(ids) || ids.length > MAX_FED || ids.some((i) => typeof i !== 'string') || new Set(ids).size !== ids.length) throw new ApiError(400, 'Missing or invalid "fed".');
  await syncBefore(env, c);
  const items = await loadItems(db, c.id), bag = items.filter((i) => i.location === 'bag');
  const find = (id: string) => {
    const i = bag.find((x) => x.id === id);
    if (!i) throw new ApiError(404, 'One of those pieces is not in your bag. Take it off or out of the vault first.');
    return i;
  };
  const core = body.core === undefined ? undefined : find(str(body.core, 'core')), fed = (ids as string[]).map(find);
  if (core && fed.includes(core)) throw new ApiError(400, 'A piece can only go in once.');
  const no = workProblem(w, core, fed);
  if (no) throw new ApiError(409, no);
  const parts = w.parts.map((id) => {
    const i = bag.find((x) => x.base_id === id && !fed.includes(x));
    if (!i) throw new ApiError(409, `You need a ${ITEMS[id].name} for that.`);
    return i;
  });

  // Room is found before the roll, so a full bag never tells how the roll would have gone.
  const spent = [...fed, ...parts], gone = new Set<ItemRow>(core ? [...spent, core] : spent), rest = bag.filter((i) => !gone.has(i)), rows = bagRows(c);
  const big = largest(w, c.class), [wide, tall] = ITEMS[big].size;
  if (findRoom(rest, big, rows) < 0) throw new ApiError(409, `Make room in your bag for what may come out: a space ${wide} wide and ${tall} high.`);

  const won = secureRandom() < chanceOf(w, core, fed), out = won ? yields(w, c.class) : null;
  await run(db, [
    settled(db, c.id, 'bag', items),
    ...[...gone].map((i) => assertSql(db, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag' AND upgrade = ? AND opts = ?)`, i.id, c.id, i.upgrade, i.opts)),
    ...spendJewels(db, c.id, w.jewels as Record<JewelId, number>),
    db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(w.gold, c.id),
    ...[...(out ? gone : spent)].map((i) => db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(i.id)),
    ...(!out && core ? [db.prepare('UPDATE inventory_items SET upgrade = 0 WHERE id = ?').bind(core.id)] : []),
    ...(out ? [db.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, upgrade, quantity, opts, created_at) VALUES (?, ?, ?, 'bag', ?, ?, 1, ?, ?)`)
      .bind(crypto.randomUUID(), c.id, out.base, findRoom(rest, out.base, rows), out.up, out.opts, Date.now())] : []),
  ]);
  await syncAfter(env, c);
  return out ? { b: out.base, up: out.up, op: out.opts } : { up: 0, op: '', ...(core ? { core: core.base_id } : {}) };
}

/** Eats a fruit. The points go to its stat now, and come back as free points after every ascension. */
export async function eat(env: Env, before: CharacterRow, body: Record<string, unknown>) {
  const db = env.DB, id = str(body.itemId, 'itemId');
  // The room may be ahead of the stored level by up to ten seconds, and the level sets how much a hero can hold.
  await syncBefore(env, before);
  const c = await loadCharacter(env, { id: before.user_id } as UserRow, before.id);
  const item = await db.prepare(`SELECT id, base_id FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag'`).bind(id, c.id).first<ItemRow>();
  const stat = item && ITEMS[item.base_id].stat;
  if (!item || !stat) throw new ApiError(404, 'That item is not in your bag.');
  const had = c.fruit ?? 0, left = fruitCap(c.level) - had;
  if (left <= 0) throw new ApiError(409, `You have eaten all you can at level ${c.level}. Three more points open every ten levels.`);
  const r = secureRandom(), n = Math.min(left, r < FRUIT_ODDS[0] ? 1 : r < FRUIT_ODDS[0] + FRUIT_ODDS[1] ? 2 : 3);
  try {
    await db.batch([
      assertSql(db, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag')`, id, c.id),
      assertSql(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND fruit = ?)', c.id, had),
      db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(id),
      // `stat` comes from the item table above, never from the request.
      db.prepare(`UPDATE characters SET ${stat} = ${stat} + ?, fruit = fruit + ?, boon = boon + ? WHERE id = ?`).bind(n, n, n, c.id),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) throw new ApiError(409, 'Your inventory just changed. Try again.');
    throw e;
  }
  await syncAfter(env, c);
  return { stat, n, word: STAT_WORD[stat] };
}
