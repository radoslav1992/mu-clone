import {
  ASCEND_BONUS_POINTS, BAG_COLS, CLASSES, EQUIP_SLOTS, ITEMS, MAX_CHARACTERS, MAX_LEVEL, MAX_POTIONS, VAULT_SLOTS,
  goldShop, isJewel, sellPrice, type ClassId, type EquipSlot, type ItemRow,
} from '../shared/data';
import type { Gear } from '../shared/formulas';
import type { Appearance, CharacterSummary, CharacterView, UserView } from '../shared/protocol';
import { ZONES, isZone, type ZoneId } from '../shared/world';
import type { UserRow } from './auth';
import type { Env } from './env';
import { ApiError, assertSql, int, isAssertFailure, isCheckFailure, isUniqueFailure, str } from './http';

export interface CharacterRow {
  id: string; user_id: string; name: string; class: ClassId;
  level: number; exp: number; resets: number;
  str: number; agi: number; vit: number; ene: number; stat_points: number;
  hp: number; mp: number; gold: number; hp_potions: number; mp_potions: number;
  forge_charms: number; bag_rows: number; wing_skin: string | null; aura_skin: string | null; pet_active: number;
  zone: ZoneId; x: number; z: number; session_nonce: string | null;
}

export const slotOf = (s: EquipSlot) => EQUIP_SLOTS.indexOf(s);

export function gearFrom(items: Pick<ItemRow, 'base_id' | 'upgrade' | 'slot'>[]): Gear {
  const gear: Gear = {};
  for (const i of items) gear[EQUIP_SLOTS[i.slot]] = { base_id: i.base_id, upgrade: i.upgrade };
  return gear;
}

export function appearance(row: Pick<CharacterRow, 'wing_skin' | 'aura_skin' | 'pet_active'>, gear: Gear): Appearance {
  const look = (s: EquipSlot): [number, number] | null => {
    const g = gear[s];
    return g ? [ITEMS[g.base_id].tier, g.upgrade] : null;
  };
  return {
    helmet: look('helmet'), armor: look('armor'), weapon: look('weapon'),
    wings: row.wing_skin ?? gear.wings?.base_id ?? null,
    wingUp: gear.wings?.upgrade ?? 0,
    aura: row.aura_skin,
    pet: !!row.pet_active,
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
  const c = await env.DB.prepare('SELECT * FROM characters WHERE id = ? AND user_id = ?').bind(id, user.id).first<CharacterRow>();
  if (!c) throw new ApiError(404, 'Character not found.');
  return c;
}

export function requireTown(c: CharacterRow) {
  if (c.zone !== 'haven') throw new ApiError(409, 'Return to Haven Citadel to do this.');
}

export async function characterView(env: Env, user: UserRow, id: string): Promise<CharacterView> {
  const c = await loadCharacter(env, user, id);
  const { results } = await env.DB.prepare(
    'SELECT id, base_id, location, slot, upgrade, quantity FROM inventory_items WHERE character_id = ? AND quantity > 0 ORDER BY slot',
  ).bind(id).all<ItemRow>();
  const { user_id, session_nonce, hp, mp, x, z, ...rest } = c;
  return { ...rest, items: results };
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

export async function characterList(env: Env, userId: string): Promise<CharacterSummary[]> {
  const [chars, equips] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM characters WHERE user_id = ? ORDER BY created_at').bind(userId),
    env.DB.prepare(
      `SELECT i.character_id, i.base_id, i.upgrade, i.slot FROM inventory_items i
       JOIN characters c ON c.id = i.character_id WHERE c.user_id = ? AND i.location = 'equip'`,
    ).bind(userId),
  ]);
  const gear = equips.results as (ItemRow & { character_id: string })[];
  return (chars.results as unknown as CharacterRow[]).map((c) => ({
    id: c.id, name: c.name, class: c.class, level: c.level, resets: c.resets, zone: c.zone,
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
  const id = crypto.randomUUID();
  const now = Date.now();
  const { x, z } = ZONES.haven.spawn;
  const item = (base: string, slot: EquipSlot) =>
    env.DB.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, created_at) VALUES (?, ?, ?, 'equip', ?, ?)`)
      .bind(crypto.randomUUID(), id, base, slotOf(slot), now);
  try {
    await env.DB.batch([
      assertSql(env.DB, '(SELECT COUNT(*) FROM characters WHERE user_id = ?) < ?', user.id, MAX_CHARACTERS),
      env.DB.prepare(
        `INSERT INTO characters (id, user_id, name, class, str, agi, vit, ene, hp, mp, gold, hp_potions, mp_potions, zone, x, z, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 9999, 9999, 300, 20, 10, 'haven', ?, ?, ?)`,
      ).bind(id, user.id, name, cls.id, cls.base.str, cls.base.agi, cls.base.vit, cls.base.ene, x, z, now),
      item(`weapon_${cls.id}_1`, 'weapon'),
      item('armor_1', 'armor'),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) throw new ApiError(409, `You can have up to ${MAX_CHARACTERS} characters.`);
    if (isUniqueFailure(e, 'name')) throw new ApiError(409, 'That name is taken.');
    throw e;
  }
  return id;
}

// ---------------------------------------------------------------- inventory

function capacity(c: CharacterRow, loc: ItemRow['location']) {
  return loc === 'bag' ? c.bag_rows * BAG_COLS : loc === 'vault' ? VAULT_SLOTS : EQUIP_SLOTS.length;
}

function checkEquip(c: CharacterRow, item: ItemRow, slot: number) {
  const b = ITEMS[item.base_id];
  if (b.kind !== 'gear' || slotOf(b.slot!) !== slot) throw new ApiError(400, `${b.name} does not go in that slot.`);
  if (b.cls && b.cls !== c.class) throw new ApiError(400, `Only an ${CLASSES[b.cls].name} can use ${b.name}.`.replace('an Sylvan', 'a Sylvan'));
  // Ascended characters keep the right to wear what they have earned.
  if (c.level < b.level && c.resets === 0) throw new ApiError(400, `${b.name} requires level ${b.level}.`);
}

export async function moveItem(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  const itemId = str(body.itemId, 'itemId');
  const to = body.to as ItemRow['location'];
  if (to !== 'bag' && to !== 'vault' && to !== 'equip') throw new ApiError(400, 'Missing or invalid "to".');
  const { results } = await env.DB.prepare('SELECT * FROM inventory_items WHERE character_id = ? AND quantity > 0').bind(c.id).all<ItemRow>();
  const item = results.find((i) => i.id === itemId);
  if (!item) throw new ApiError(404, 'That item is no longer there.');

  let slot: number;
  if (body.slot === undefined) {
    // No cell given: equip into the matching slot, or take the first free cell (or matching stack).
    if (to === 'equip') slot = slotOf(ITEMS[item.base_id].slot!);
    else {
      const stack = isJewel(item.base_id) && results.find((i) => i.location === to && i.base_id === item.base_id && i.id !== item.id);
      const used = new Set(results.filter((i) => i.location === to).map((i) => i.slot));
      slot = stack ? stack.slot : Array.from({ length: capacity(c, to) }, (_, n) => n).find((n) => !used.has(n)) ?? -1;
      if (slot < 0) throw new ApiError(409, to === 'bag' ? 'Your bag is full.' : 'Your vault is full.');
    }
  } else slot = int(body.slot, 'slot', 0, capacity(c, to) - 1);

  if (item.location === to && item.slot === slot) return;
  if (to === 'vault' || item.location === 'vault') requireTown(c);
  if (to === 'equip') checkEquip(c, item, slot);
  const other = results.find((i) => i.location === to && i.slot === slot);
  if (other && item.location === 'equip') checkEquip(c, other, item.slot);

  const db = env.DB;
  const at = (i: ItemRow) => assertSql(db, 'EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND location = ? AND slot = ? AND quantity = ?)', i.id, i.location, i.slot, i.quantity);
  const place = (id: string, loc: string, s: number) => db.prepare('UPDATE inventory_items SET location = ?, slot = ? WHERE id = ?').bind(loc, s, id);
  const batch = [at(item)];
  if (other && isJewel(item.base_id) && other.base_id === item.base_id) {
    batch.push(at(other),
      db.prepare('UPDATE inventory_items SET quantity = quantity + ? WHERE id = ?').bind(item.quantity, other.id),
      db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id));
  } else {
    // Park the item in cell -1 first: the unique index forbids both items sharing a cell mid-swap.
    batch.push(place(item.id, item.location, -1));
    if (other) batch.push(at(other), place(other.id, item.location, item.slot));
    batch.push(place(item.id, to, slot));
  }
  await runInventory(db, batch);
  if (to === 'equip' || item.location === 'equip') await syncAfter(env, c);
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
  const gold = sellPrice(item.base_id, item.upgrade, item.quantity);
  await runInventory(env.DB, [
    assertSql(env.DB, `EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND location = 'bag' AND upgrade = ? AND quantity = ?)`, item.id, item.upgrade, item.quantity),
    env.DB.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id),
    env.DB.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(gold, c.id),
  ]);
  await syncAfter(env, c);
  return { gold };
}

/** Finds a free bag cell and builds the insert for it. The unique index catches a lost race. */
export async function bagInsert(db: D1Database, characterId: string, bagRows: number, baseId: string, upgrade: number) {
  const { results } = await db.prepare(`SELECT slot FROM inventory_items WHERE character_id = ? AND location = 'bag'`).bind(characterId).all<{ slot: number }>();
  const used = new Set(results.map((r) => r.slot));
  for (let s = 0; s < bagRows * BAG_COLS; s++) {
    if (used.has(s)) continue;
    return db.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, upgrade, created_at) VALUES (?, ?, ?, 'bag', ?, ?, ?)`)
      .bind(crypto.randomUUID(), characterId, baseId, s, upgrade, Date.now());
  }
  return null;
}

export async function buyWithGold(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const offer = goldShop(c.class).find((o) => o.sku === body.sku);
  if (!offer) throw new ApiError(400, 'Mirelle does not sell that.');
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
    const ins = await bagInsert(db, c.id, c.bag_rows, offer.item!, 0);
    if (!ins) throw new ApiError(409, 'Your bag is full.');
    batch.push(ins);
  }
  try {
    await db.batch(batch);
  } catch (e) {
    if (isCheckFailure(e, 'gold')) throw new ApiError(402, 'Not enough gold.');
    if (isAssertFailure(e)) throw new ApiError(409, `You cannot carry more than ${MAX_POTIONS}.`);
    if (isUniqueFailure(e)) throw new ApiError(409, 'Your inventory just changed. Try again.');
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

export async function ascend(env: Env, c: CharacterRow) {
  requireTown(c);
  await syncBefore(env, c);
  const b = CLASSES[c.class].base;
  const r = await env.DB.prepare(
    `UPDATE characters SET level = 1, exp = 0, resets = resets + 1, str = ?, agi = ?, vit = ?, ene = ?, stat_points = (resets + 1) * ?
     WHERE id = ? AND level >= ? AND resets = ?`,
  ).bind(b.str, b.agi, b.vit, b.ene, ASCEND_BONUS_POINTS, c.id, MAX_LEVEL, c.resets).run();
  if (!r.meta.changes) throw new ApiError(409, `Reach level ${MAX_LEVEL} to ascend.`);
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

export const zoneOf = (c: CharacterRow): ZoneId => (isZone(c.zone) ? c.zone : 'haven');
