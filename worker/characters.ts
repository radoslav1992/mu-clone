import {
  ASCEND_BONUS_POINTS, ASCEND_LEVEL, BAG_COLS, BAG_EXTRA_ROWS, CLASSES, EQUIP_SLOTS, ITEMS, MAX_CHARACTERS, MAX_LEVEL, MAX_POTIONS, VAULT_ROWS,
  CASKETS, RIFTBLADE_LEVEL, ascendExtra, goldShop, sellPrice, usersOf, type ClassId, type EquipSlot, type ItemRow,
} from '../shared/data';
import { STABLE, flies, mateOf } from '../shared/companions';
import { afterMove, findRoom, isSound, pack, planMove, planTidy, type Loc } from '../shared/bag';
import { gearFrom, type Gear, type Place } from '../shared/formulas';
import { optWorth, readOpts } from '../shared/options';
import { BAR, SKILLS, knows, learned, rankSkill, readBar, uses } from '../shared/skills';
import type { Appearance, CasketResult, CharacterSummary, CharacterView, Look, UserView } from '../shared/protocol';
import { className, isGrown, proofs, trialOf } from '../shared/trials';
import { zoneIn } from '../shared/events';
import { ZONES, homeOf, isTown, type ZoneId } from '../shared/world';
import type { UserRow } from './auth';
import { rollCasket } from './spoils';
import type { Env } from './env';
import { ApiError, assertSql, int, isAssertFailure, isCheckFailure, isUniqueFailure, str } from './http';

export interface CharacterRow {
  id: string; user_id: string; name: string; class: ClassId;
  level: number; exp: number; resets: number;
  str: number; agi: number; vit: number; ene: number; stat_points: number;
  hp: number; mp: number; gold: number; hp_potions: number; mp_potions: number;
  forge_charms: number; bag_rows: number; wing_skin: string | null; aura_skin: string | null; pet_active: number;
  /** The room, which `zoneOf` turns into a land. */
  zone: string; x: number; z: number; session_nonce: string | null; kit: number;
  skills: string; bar: string;
  calling: ClassId | null; trial: number; boon: number; fruit: number; infamy: number;
}
/** Puts the right class on a row as it comes from the table, where a Riftblade is a knight with a calling. */
export const asHero = <T extends CharacterRow | null>(row: T): T => (row?.calling && CLASSES[row.calling] ? { ...row, class: row.calling } : row);

export const slotOf = (s: EquipSlot) => EQUIP_SLOTS.indexOf(s);

export function appearance(row: Pick<CharacterRow, 'class' | 'trial' | 'wing_skin' | 'aura_skin' | 'pet_active'>, gear: Gear): Appearance {
  const look = (s: Place): Look | null => {
    const g = gear[s];
    if (!g) return null;
    const { look, tier } = ITEMS[g.base_id];
    return readOpts(g.opts).ex ? [look ?? tier, g.upgrade, 1] : [look ?? tier, g.upgrade];
  };
  const from = (s: Place) => { const cls = gear[s] && ITEMS[gear[s]!.base_id].cls; return cls && cls !== row.class ? cls : undefined; }, wc = from('weapon'), oc = from('offhand');
  return {
    ...(wc ? { wc } : {}), ...(oc ? { oc } : {}), ...(isGrown(row.class, row.trial) ? { g: 1 as const } : {}),
    helmet: look('helmet'), armor: look('armor'), weapon: look('weapon'),
    gloves: look('gloves'), pants: look('pants'), boots: look('boots'), offhand: look('offhand'),
    wings: row.wing_skin ?? gear.wings?.base_id ?? null,
    wingUp: gear.wings?.upgrade ?? 0,
    aura: row.aura_skin,
    pet: !!row.pet_active,
    ...(gear.companion ? { mate: mateOf(gear.companion.base_id)!.id } : {}),
  };
}

// ---------------------------------------------------------------- zone room link

/** The live room holds unsaved gold, experience and potions. Pull them into D1 before spending. */
export async function syncBefore(env: Env, c: CharacterRow) {
  if (c.session_nonce) await env.ZONE_ROOM.get(env.ZONE_ROOM.idFromName(c.zone)).flushCharacter(c.id);
}
/** Tell the live room that D1 changed, so stats and the visible model follow. */
export async function syncAfter(env: Env, c: CharacterRow) {
  if (c.session_nonce) await env.ZONE_ROOM.get(env.ZONE_ROOM.idFromName(c.zone)).reloadCharacter(c.id);
}

// ---------------------------------------------------------------- reads

export async function loadCharacter(env: Env, user: UserRow, id: string): Promise<CharacterRow> {
  const c = asHero(await env.DB.prepare('SELECT * FROM characters WHERE id = ? AND user_id = ?').bind(id, user.id).first<CharacterRow>());
  if (!c) throw new ApiError(404, 'Character not found.');
  return c;
}

export function requireTown(c: CharacterRow) {
  if (!isTown(c.zone)) throw new ApiError(409, 'Return to Haven Citadel or Elmhallow to do this.');
}
/** Above the clouds, wings or a winged mount are the only thing between a hero and the ground. The last of them stays on. */
function keepAloft(c: CharacterRow, before: ItemRow[], after: ItemRow[]) {
  const worn = (items: ItemRow[]) => flies(items.filter((i) => i.location === 'equip')), { name, wings } = ZONES[zoneOf(c)];
  if (wings && worn(before) && !worn(after)) throw new ApiError(409, `You would fall. Take it off once you have left ${name}.`);
}

export async function characterView(env: Env, user: UserRow, id: string): Promise<CharacterView> {
  const c = await loadCharacter(env, user, id);
  const items = await loadItems(env.DB, id);
  const { user_id, session_nonce, hp, mp, x, z, kit, calling, infamy, ...rest } = c;
  return { ...rest, zone: zoneOf(c), bag_rows: bagRows(c), items };
}

export async function userView(env: Env, userId: string): Promise<UserView> {
  const [u, owned] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId),
    env.DB.prepare('SELECT DISTINCT sku FROM shop_purchases WHERE user_id = ?').bind(userId),
  ]);
  const row = u.results[0] as unknown as UserRow;
  return {
    id: row.id, email: row.email, guest: !!row.is_guest, shards: row.astral_shards, vipUntil: row.vip_until,
    owned: owned.results.map((r) => r.sku as string),
  };
}

/**
 * Armour used to come in two pieces. Heroes from then get gloves, trousers and boots to match what they wear,
 * once, in the transaction that marks them as served.
 */
const outfit = (db: D1Database, userId: string) => {
  const waiting = `SELECT id FROM characters WHERE user_id = ? AND kit = 0`;
  return [
    ...(['gloves', 'pants', 'boots'] as const).map((s) => db.prepare(
      `INSERT OR IGNORE INTO inventory_items (id, character_id, base_id, location, slot, created_at)
       SELECT lower(hex(randomblob(16))), character_id, '${s}_' || substr(base_id, 7), 'equip', ${slotOf(s)}, ? FROM inventory_items
       WHERE location = 'equip' AND base_id LIKE 'armor_%' AND character_id IN (${waiting})`).bind(Date.now(), userId)),
    db.prepare('UPDATE characters SET kit = 1 WHERE user_id = ? AND kit = 0').bind(userId),
  ];
};

export async function characterList(env: Env, userId: string): Promise<CharacterSummary[]> {
  if (await env.DB.prepare('SELECT 1 FROM characters WHERE user_id = ? AND kit = 0').bind(userId).first()) await env.DB.batch(outfit(env.DB, userId));
  const [chars, equips] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM characters WHERE user_id = ? ORDER BY created_at').bind(userId),
    env.DB.prepare(
      `SELECT i.character_id, i.base_id, i.upgrade, i.slot, i.opts FROM inventory_items i
       JOIN characters c ON c.id = i.character_id WHERE c.user_id = ? AND i.location = 'equip'`,
    ).bind(userId),
  ]);
  const gear = equips.results as (ItemRow & { character_id: string })[];
  return (chars.results as unknown as CharacterRow[]).map(asHero).map((c) => ({
    id: c.id, name: c.name, class: c.class, level: c.level, resets: c.resets, zone: zoneOf(c),
    look: appearance(c, gearFrom(gear.filter((g) => g.character_id === c.id))),
  }));
}

// ---------------------------------------------------------------- creation

export async function createCharacter(env: Env, user: UserRow, nameIn: unknown, clsIn: unknown) {
  const name = str(nameIn, 'name', 40).trim();
  if (!/^[A-Za-z][A-Za-z0-9]{2,13}$/.test(name)) {
    throw new ApiError(400, 'Names are 3 to 14 letters and digits, starting with a letter.');
  }
  const cls = CLASSES[clsIn as ClassId];
  if (!cls) throw new ApiError(400, 'Pick a class.');
  const rift = cls.id === 'riftblade';
  const id = crypto.randomUUID();
  const now = Date.now();
  const home = homeOf(cls.id), { x, z } = ZONES[home].spawn;
  const item = (base: string, slot: EquipSlot) =>
    env.DB.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, created_at) VALUES (?, ?, ?, 'equip', ?, ?)`)
      .bind(crypto.randomUUID(), id, base, slotOf(slot), now);
  try {
    await env.DB.batch([
      assertSql(env.DB, '(SELECT COUNT(*) FROM characters WHERE user_id = ?) < ?', user.id, MAX_CHARACTERS),
      ...(rift ? [assertSql(env.DB, 'EXISTS (SELECT 1 FROM characters WHERE user_id = ? AND (level >= ? OR resets > 0))', user.id, RIFTBLADE_LEVEL)] : []),
      env.DB.prepare(
        `INSERT INTO characters (id, user_id, name, class, str, agi, vit, ene, hp, mp, gold, hp_potions, mp_potions, zone, x, z, kit, calling, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 9999, 9999, 300, 20, 10, ?, ?, ?, 1, ?, ?)`,
      ).bind(id, user.id, name, rift ? 'knight' : cls.id, cls.base.str, cls.base.agi, cls.base.vit, cls.base.ene, home, x, z, rift ? cls.id : null, now),
      item(`weapon_${cls.arms[0]}_1`, 'weapon'),
      item('armor_1', 'armor'),
      item('pants_1', 'pants'),
      item('boots_1', 'boots'),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) {
      const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM characters WHERE user_id = ?').bind(user.id).first<{ n: number }>())!.n;
      throw new ApiError(409, n < MAX_CHARACTERS ? `Bring a hero to level ${RIFTBLADE_LEVEL} first. Then a Riftblade will answer you.` : `You can have up to ${MAX_CHARACTERS} characters.`);
    }
    if (isUniqueFailure(e, 'name')) throw new ApiError(409, 'That name is taken.');
    throw e;
  }
  return id;
}

// ---------------------------------------------------------------- inventory

/** Usable rows in this hero's bag. */
export const bagRows = (c: Pick<CharacterRow, 'bag_rows'>) => c.bag_rows + BAG_EXTRA_ROWS;

/** Aborts a batch if anything has arrived in a container, or moved inside it, since it was read. Leaving only makes room. */
export const settled = (db: D1Database, characterId: string, loc: Loc, items: ItemRow[]) =>
  assertSql(db, `NOT EXISTS (SELECT 1 FROM inventory_items WHERE character_id = ? AND location = ? AND quantity > 0 AND id || '@' || slot NOT IN (SELECT value FROM json_each(?)))`,
    characterId, loc, JSON.stringify(items.filter((i) => i.location === loc).map((i) => `${i.id}@${i.slot}`)));

/** Moves everything in a container to the slots given, in two steps, because the unique index forbids two pieces sharing one along the way. */
const relay = (db: D1Database, characterId: string, loc: Loc, layout: Pick<ItemRow, 'id' | 'slot'>[]) => [
  db.prepare('UPDATE inventory_items SET slot = -2 - slot WHERE character_id = ? AND location = ? AND quantity > 0').bind(characterId, loc),
  db.prepare('UPDATE inventory_items SET slot = (SELECT j.value FROM json_each(?) j WHERE j.key = inventory_items.id) WHERE character_id = ? AND location = ? AND quantity > 0')
    .bind(JSON.stringify(Object.fromEntries(layout.map((i) => [i.id, i.slot]))), characterId, loc),
];

/** Everything a character owns. A layout from before pieces had sizes is packed once, the first time it is read. */
export async function loadItems(db: D1Database, characterId: string): Promise<ItemRow[]> {
  for (let attempt = 0; ; attempt++) {
    const { results: items } = await db.prepare(
      'SELECT id, base_id, location, slot, upgrade, quantity, opts FROM inventory_items WHERE character_id = ? AND quantity > 0 ORDER BY slot',
    ).bind(characterId).all<ItemRow>();
    const messy = (['bag', 'vault'] as const).filter((l) => !isSound(items.filter((i) => i.location === l)));
    if (!messy.length) return items;
    try {
      await db.batch(messy.flatMap((l) => [settled(db, characterId, l, items), ...relay(db, characterId, l, pack(items.filter((i) => i.location === l)))]));
    } catch (e) {
      if (!isAssertFailure(e) || attempt > 3) throw e;
    }
  }
}

export async function moveItem(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const itemId = str(body.itemId, 'itemId'), db = env.DB;
  const to = body.to as Loc;
  if (to !== 'bag' && to !== 'vault' && to !== 'equip') throw new ApiError(400, 'Missing or invalid "to".');
  const items = await loadItems(db, c.id), item = items.find((i) => i.id === itemId);
  if (!item) throw new ApiError(404, 'That item is no longer there.');
  const slot = body.slot === undefined ? undefined : int(body.slot, 'slot', 0, BAG_COLS * VAULT_ROWS - 1);
  if (item.location === to && item.slot === slot) return;
  if (to === 'vault' || item.location === 'vault') requireTown(c);

  const m = planMove(items, item, to, slot, { bag: bagRows(c), vault: VAULT_ROWS }, c);
  if (typeof m === 'string') throw new ApiError(409, m);
  keepAloft(c, items, afterMove(items, item, to, m));
  const at = (i: ItemRow) => assertSql(db, 'EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND location = ? AND slot = ? AND quantity = ?)', i.id, i.location, i.slot, i.quantity);
  const place = (id: string, loc: string, s: number) => db.prepare('UPDATE inventory_items SET location = ?, slot = ? WHERE id = ?').bind(loc, s, id);
  const batch = [at(item)], other = items.find((i) => i.id === (m.merge ?? m.other?.id));
  if (other) batch.push(at(other));
  if (m.merge) {
    batch.push(
      db.prepare('UPDATE inventory_items SET quantity = quantity + ? WHERE id = ?').bind(item.quantity, m.merge),
      db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id));
  } else {
    for (const l of new Set([to, m.other?.to])) if (l === 'bag' || l === 'vault') batch.push(settled(db, c.id, l, items));
    // Park the item in slot -1 first: the unique index forbids both items sharing a slot mid-swap.
    batch.push(place(item.id, item.location, -1));
    if (m.other) batch.push(place(m.other.id, m.other.to, m.other.slot));
    batch.push(place(item.id, to, m.slot));
  }
  await runInventory(db, batch);
  // The room has to know when a piece leaves the bag, because it may lie on the hero's stall.
  if (to !== item.location || m.merge || to === 'equip') await syncAfter(env, c);
}

/** Stacks jewels and packs the bag or vault from the top. */
export async function tidyItems(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const loc = body.loc, db = env.DB;
  if (loc !== 'bag' && loc !== 'vault') throw new ApiError(400, 'Missing or invalid "loc".');
  if (loc === 'vault') requireTown(c);
  const items = await loadItems(db, c.id), old = items.filter((i) => i.location === loc), next = planTidy(old);
  if (!next) return;
  const batch = [settled(db, c.id, loc, items)];
  for (const i of old) {
    const n = next.find((k) => k.id === i.id);
    if (n?.quantity === i.quantity) continue;
    batch.push(assertSql(db, 'EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND location = ? AND quantity = ?)', i.id, loc, i.quantity),
      n ? db.prepare('UPDATE inventory_items SET quantity = ? WHERE id = ?').bind(n.quantity, i.id) : db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(i.id));
  }
  await runInventory(db, [...batch, ...relay(db, c.id, loc, next)]);
  // The room this makes may be just what a piece on the ground was waiting for.
  if (loc === 'bag') await syncAfter(env, c);
}

async function runInventory(db: D1Database, batch: D1PreparedStatement[]) {
  try {
    await db.batch(batch);
  } catch (e) {
    if (isAssertFailure(e) || isUniqueFailure(e)) throw new ApiError(409, 'Your inventory just changed. Try again.');
    throw e;
  }
}

export async function sellItem(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const item = await env.DB.prepare(`SELECT * FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag'`)
    .bind(str(body.itemId, 'itemId'), c.id).first<ItemRow>();
  if (!item) throw new ApiError(404, 'That item is not in your bag.');
  const gold = sellPrice(item.base_id, item.upgrade, item.quantity, optWorth(item.opts));
  await runInventory(env.DB, [
    assertSql(env.DB, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND location = 'bag' AND upgrade = ? AND quantity = ? AND opts = ?)`, item.id, item.upgrade, item.quantity, item.opts),
    env.DB.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id),
    env.DB.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(gold, c.id),
  ]);
  await syncAfter(env, c);
  return { gold };
}

/** Throws a piece on the ground beside the hero, where others can take it after a while. */
export async function dropItem(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const id = str(body.itemId, 'itemId'), items = await loadItems(env.DB, c.id), item = items.find((i) => i.id === id && i.location !== 'vault');
  if (!item) throw new ApiError(404, 'That item is no longer there.');
  keepAloft(c, items, items.filter((i) => i !== item));
  const r = c.session_nonce ? await env.ZONE_ROOM.get(env.ZONE_ROOM.idFromName(c.zone)).discard(c.id, item) : 'away';
  if (r === 'away') throw new ApiError(409, 'You cannot drop anything right now.');
  if (r === 'changed') throw new ApiError(409, 'Your inventory just changed. Try again.');
}

/** Finds room in the bag and builds the statements that put a piece there, or null when it is full. They abort if the room was lost. */
export async function bagInsert(db: D1Database, characterId: string, rows: number, baseId: string, upgrade: number, quantity = 1, opts = '') {
  const items = await loadItems(db, characterId), slot = findRoom(items.filter((i) => i.location === 'bag'), baseId, rows);
  if (slot < 0) return null;
  return [
    settled(db, characterId, 'bag', items),
    db.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, upgrade, quantity, opts, created_at) VALUES (?, ?, ?, 'bag', ?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), characterId, baseId, slot, upgrade, quantity, opts, Date.now()),
  ];
}

export async function buyWithGold(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const offer = [...goldShop(c.class), ...STABLE].find((o) => o.sku === body.sku);
  if (!offer) throw new ApiError(400, 'The shop does not sell that.');
  await syncBefore(env, c);
  const db = env.DB;
  const batch = [db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(offer.price, c.id)];
  if (offer.potions) {
    const col = offer.potions === 'hp' ? 'hp_potions' : 'mp_potions';
    batch.push(
      assertSql(db, `(SELECT ${col} FROM characters WHERE id = ?) + ? <= ?`, c.id, offer.qty, MAX_POTIONS),
      db.prepare(`UPDATE characters SET ${col} = ${col} + ? WHERE id = ?`).bind(offer.qty, c.id),
    );
  } else {
    const ins = await bagInsert(db, c.id, bagRows(c), offer.item!, 0);
    if (!ins) throw new ApiError(409, `There is no room in your bag for ${offer.name}.`);
    batch.push(...ins);
  }
  try {
    await db.batch(batch);
  } catch (e) {
    if (isCheckFailure(e, 'gold')) throw new ApiError(402, 'Not enough gold.');
    if (isAssertFailure(e) && offer.potions) throw new ApiError(409, `You cannot carry more than ${MAX_POTIONS}.`);
    if (isAssertFailure(e) || isUniqueFailure(e)) throw new ApiError(409, 'Your inventory just changed. Try again.');
    throw e;
  }
  await syncAfter(env, c);
}

// ---------------------------------------------------------------- stats and ascension

export async function allocate(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const add = (['str', 'agi', 'vit', 'ene'] as const).map((k) => int(body[k] ?? 0, k, 0, 100_000));
  const total = add.reduce((a, b) => a + b, 0);
  if (!total) throw new ApiError(400, 'Choose at least one point to spend.');
  await syncBefore(env, c);
  try {
    await env.DB.prepare(
      'UPDATE characters SET str = str + ?, agi = agi + ?, vit = vit + ?, ene = ene + ?, stat_points = stat_points - ? WHERE id = ?',
    ).bind(...add, total, c.id).run();
  } catch (e) {
    if (isCheckFailure(e, 'stat_points')) throw new ApiError(409, 'You do not have that many points.');
    throw e;
  }
  await syncAfter(env, c);
}

/** What one level above the lowest adds to an ascension. */
const EACH = ascendExtra(ASCEND_LEVEL + 1);
export async function ascend(env: Env, c: CharacterRow) {
  requireTown(c);
  await syncBefore(env, c);
  const b = CLASSES[c.class].base;
  const r = await env.DB.prepare(
    // Every value on the right is the one from before, the level included.
    `UPDATE characters SET level = 1, exp = 0, resets = resets + 1, str = ?, agi = ?, vit = ?, ene = ?,
       boon = boon + (MIN(level, ?) - ?) * ?, stat_points = (resets + 1) * ? + boon + (MIN(level, ?) - ?) * ?
     WHERE id = ? AND level >= ? AND resets = ?`,
  ).bind(b.str, b.agi, b.vit, b.ene, MAX_LEVEL, ASCEND_LEVEL, EACH, ASCEND_BONUS_POINTS, MAX_LEVEL, ASCEND_LEVEL, EACH, c.id, ASCEND_LEVEL, c.resets).run();
  if (!r.meta.changes) throw new ApiError(409, `Reach level ${ASCEND_LEVEL} to ascend.`);
  await syncAfter(env, c);
}

/** Hands Sister Averil what she asked for. The proof is used up, and the hero rises. */
export async function swear(env: Env, c: CharacterRow) {
  requireTown(c);
  const t = trialOf(c.class, c.trial);
  if (!t) throw new ApiError(409, 'There is nothing left for you to swear.');
  const db = env.DB, need = proofs(c.class, c.trial), items = await loadItems(db, c.id);
  const found = need.map((id) => items.find((i) => i.location === 'bag' && i.base_id === id)), gone = need.filter((_, i) => !found[i]);
  if (gone.length) throw new ApiError(409, `Sister Averil still waits for ${gone.map((id) => ITEMS[id].name).join(' and ')}.`);
  await syncBefore(env, c);
  const skill = isGrown(c.class, c.trial + 1) && !isGrown(c.class, c.trial) ? rankSkill(c.class) : undefined, bar = readBar(c.bar, c.class), free = bar.indexOf('');
  if (skill && free >= 0) bar[free] = skill.id;
  try {
    await db.batch([
      ...found.map((i) => assertSql(db, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag')`, i!.id, c.id)),
      assertSql(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND trial = ? AND level >= ?)', c.id, c.trial, t.level),
      ...found.map((i) => db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(i!.id)),
      db.prepare('UPDATE characters SET gold = gold - ?, trial = trial + 1, boon = boon + ?, stat_points = stat_points + ?, bar = ? WHERE id = ?')
        .bind(t.gold, t.points, t.points, skill ? bar.join() : c.bar, c.id),
    ]);
  } catch (e) {
    if (isCheckFailure(e, 'gold')) throw new ApiError(402, 'Not enough gold.');
    if (!isAssertFailure(e)) throw e;
    const now = await loadCharacter(env, { id: c.user_id } as UserRow, c.id);
    throw new ApiError(409, now.trial === c.trial && now.level < t.level ? `Come back at level ${t.level}.` : 'Your inventory just changed. Try again.');
  }
  await syncAfter(env, c);
  return { rose: skill ? className(c.class, true) : null };
}

// ---------------------------------------------------------------- skills

/** Reads an orb or scroll. It is used up, and the skill takes the first empty place on the bar. */
export async function learn(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const db = env.DB, item = await db.prepare(`SELECT id, base_id FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag'`)
    .bind(str(body.itemId, 'itemId'), c.id).first<ItemRow>();
  const b = item && ITEMS[item.base_id], skill = b?.skill && SKILLS[b.skill];
  if (!item || !b || !skill) throw new ApiError(404, 'That item is not in your bag.');
  if (!uses(c.class, skill.id)) throw new ApiError(409, `Only ${usersOf(b)} can learn ${skill.name}.`);
  const known = learned(c.skills, c.class);
  if (known.includes(skill.id)) throw new ApiError(409, `You already know ${skill.name}.`);
  // The room may be ahead of the stored level by up to ten seconds.
  await syncBefore(env, c);
  const bar = readBar(c.bar, c.class), free = bar.indexOf('');
  if (free >= 0) bar[free] = skill.id;
  try {
    await db.batch([
      assertSql(db, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND character_id = ? AND location = 'bag')`, item.id, c.id),
      assertSql(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND skills = ? AND (level >= ? OR resets > 0))', c.id, c.skills, skill.level),
      db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id),
      db.prepare('UPDATE characters SET skills = ?, bar = ? WHERE id = ?').bind([...known, skill.id].join(), bar.join(), c.id),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) throw new ApiError(409, `${skill.name} requires level ${skill.level}.`);
    throw e;
  }
  await syncAfter(env, c);
}

/** The largest thing a casket can hold. Room for it is asked for before anything is rolled, so nobody can turn down what they are given. */
const LARGEST = 'weapon_knight_9';
/** Breaks the seal. What was inside takes the casket's place in the bag. */
export async function openCasket(env: Env, c: CharacterRow, body: Record<string, unknown>): Promise<CasketResult> {
  const db = env.DB, id = str(body.itemId, 'itemId');
  let found: CasketResult | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const items = await loadItems(db, c.id), item = items.find((i) => i.id === id && i.location === 'bag'), b = item && ITEMS[item.base_id];
    if (b?.kind !== 'casket') throw new ApiError(404, 'That item is not in your bag.');
    const rest = items.filter((i) => i.location === 'bag' && i.id !== id), rows = bagRows(c);
    if (findRoom(rest, LARGEST, rows) < 0) throw new ApiError(409, 'Something large may be inside. Clear a space two squares wide and four high first.');
    found ??= rollCasket(CASKETS[b.tier - 1][1], c.class);
    const { b: base, q, up, op } = found, stack = base && ITEMS[base].kind === 'jewel' && rest.find((i) => i.base_id === base);
    try {
      await db.batch([
        settled(db, c.id, 'bag', items),
        db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(id),
        !base ? db.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(q, c.id)
          : stack ? db.prepare('UPDATE inventory_items SET quantity = quantity + ? WHERE id = ?').bind(q, stack.id)
            : db.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, upgrade, quantity, opts, created_at) VALUES (?, ?, ?, 'bag', ?, ?, ?, ?, ?)`)
              .bind(crypto.randomUUID(), c.id, base, findRoom(rest, base, rows), up, q, op, Date.now()),
      ]);
      await syncAfter(env, c);
      return found;
    } catch (e) {
      if (!isUniqueFailure(e) && !isAssertFailure(e)) throw e; // Something else reached the bag first. Look again.
    }
  }
  throw new ApiError(409, 'Your inventory just changed. Try again.');
}

/** Puts skills on the bar. A skill lent by a weapon may stay there while another weapon is in hand. */
export async function setBar(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const want = body.bar;
  if (!Array.isArray(want) || want.length !== BAR || want.some((id) => typeof id !== 'string')) throw new ApiError(400, 'Missing or invalid "bar".');
  const ids = want as string[];
  const grown = isGrown(c.class, c.trial);
  if (ids.some((id, i) => id && (!(SKILLS[id]?.from === 'weapon' ? uses(c.class, id) : knows(c.class, id, { skills: c.skills, armed: null, grown })) || ids.indexOf(id) !== i))) throw new ApiError(400, 'You do not know that skill.');
  await env.DB.prepare('UPDATE characters SET bar = ? WHERE id = ?').bind(ids.join(), c.id).run();
  await syncAfter(env, c);
}

export async function setCosmetics(env: Env, c: CharacterRow, owned: string[], body: Record<string, unknown>) {
  const skin = (v: unknown, prefix: string) => {
    if (v === null) return null;
    if (typeof v !== 'string' || !v.startsWith(prefix)) throw new ApiError(400, 'Unknown skin.');
    if (!owned.includes(v)) throw new ApiError(403, 'You do not own that yet.');
    return v;
  };
  const wing = body.wingSkin === undefined ? c.wing_skin : skin(body.wingSkin, 'skin_wings_');
  const aura = body.auraSkin === undefined ? c.aura_skin : skin(body.auraSkin, 'skin_aura_');
  const pet = body.petActive === undefined ? c.pet_active : body.petActive ? 1 : 0;
  if (pet && !owned.includes('imp_pet')) throw new ApiError(403, 'You do not own the Imp yet.');
  await env.DB.prepare('UPDATE characters SET wing_skin = ?, aura_skin = ?, pet_active = ? WHERE id = ?').bind(wing, aura, pet, c.id).run();
  await syncAfter(env, c);
}

/** The zone a character is in. The column holds the name of the room, which for some events is a zone and a bracket. */
export const zoneOf = (c: CharacterRow): ZoneId => zoneIn(c.zone) ?? 'haven';
