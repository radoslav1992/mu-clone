import { CHARM_FROM, ENRICH, ITEMS, MAX_UPGRADE, RECIPES, UPGRADES, canTemper, type ItemRow, type JewelId } from '../shared/data';
import { ADD_MAX, LUCK_FORGE, readOpts, takesOpts, writeOpts } from '../shared/options';
import type { ForgeResult } from '../shared/protocol';
import { bagInsert, bagRows, requireTown, syncAfter, syncBefore, type CharacterRow } from './characters';
import type { Env } from './env';
import { ApiError, assertSql, isAssertFailure, isCheckFailure, isUniqueFailure, secureRandom, str } from './http';

/** Statements that take the listed jewels from the bag, or abort the batch if they are not all there. */
function spendJewels(db: D1Database, charId: string, cost: Partial<Record<JewelId, number>>) {
  const out: D1PreparedStatement[] = [];
  for (const [id, n] of Object.entries(cost)) {
    // Jewels stack, so each kind occupies a single bag row.
    out.push(
      assertSql(db, `(SELECT COALESCE(MAX(quantity), 0) FROM inventory_items WHERE character_id = ? AND location = 'bag' AND base_id = ?) >= ?`, charId, id, n),
      db.prepare(
        `UPDATE inventory_items SET quantity = quantity - ? WHERE id = (
           SELECT id FROM inventory_items WHERE character_id = ? AND location = 'bag' AND base_id = ? ORDER BY quantity DESC LIMIT 1)`,
      ).bind(n, charId, id),
    );
  }
  out.push(db.prepare('DELETE FROM inventory_items WHERE character_id = ? AND quantity = 0').bind(charId));
  return out;
}

async function run(db: D1Database, batch: D1PreparedStatement[]) {
  try {
    await db.batch(batch);
  } catch (e) {
    if (isCheckFailure(e, 'gold')) throw new ApiError(402, 'Not enough gold.');
    if (isAssertFailure(e)) throw new ApiError(409, 'You do not have the jewels for that.');
    if (isUniqueFailure(e)) throw new ApiError(409, 'Your inventory just changed. Try again.');
    throw e;
  }
}

export async function upgradeItem(env: Env, c: CharacterRow, body: Record<string, unknown>): Promise<ForgeResult> {
  requireTown(c);
  const db = env.DB;
  const itemId = str(body.itemId, 'itemId');
  const useCharm = body.useCharm === true;
  const item = await db.prepare(`SELECT * FROM inventory_items WHERE id = ? AND character_id = ? AND location IN ('bag', 'equip')`)
    .bind(itemId, c.id).first<ItemRow>();
  if (!item || ITEMS[item.base_id].kind !== 'gear') throw new ApiError(404, 'Put a piece of gear on the anvil.');
  if (!canTemper(item.base_id)) throw new ApiError(400, 'Rings and pendants cannot be upgraded.');
  if (item.upgrade >= MAX_UPGRADE) throw new ApiError(409, 'This item cannot go any higher.');
  const target = item.upgrade + 1;
  const step = UPGRADES[target];
  if (useCharm && target < CHARM_FROM) throw new ApiError(400, 'This step cannot fail, so it needs no charm.');
  if (useCharm && c.forge_charms < 1) throw new ApiError(409, 'You have no Forge Protection Charm.');
  await syncBefore(env, c);

  let result: ForgeResult;
  if (secureRandom() < step.chance + (step.chance < 1 && readOpts(item.opts).luck ? LUCK_FORGE : 0)) result = { outcome: 'success', upgrade: target };
  else if (useCharm) result = { outcome: 'protected', upgrade: item.upgrade };
  else if (secureRandom() < step.breakChance) result = { outcome: 'break', upgrade: 0 };
  else result = { outcome: 'downgrade', upgrade: Math.max(0, item.upgrade - step.drop) };

  const batch = [
    assertSql(db, 'EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND upgrade = ?)', item.id, item.upgrade),
    ...spendJewels(db, c.id, step.jewels),
    db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(step.gold, c.id),
    result.outcome === 'break'
      ? db.prepare('DELETE FROM inventory_items WHERE id = ?').bind(item.id)
      : db.prepare('UPDATE inventory_items SET upgrade = ? WHERE id = ?').bind(result.upgrade, item.id),
  ];
  if (useCharm) {
    // Checked inside the transaction even on success, so an unowned charm can never influence a roll.
    batch.push(assertSql(db, '(SELECT forge_charms FROM characters WHERE id = ?) >= 1', c.id));
    if (result.outcome === 'protected') batch.push(db.prepare('UPDATE characters SET forge_charms = forge_charms - 1 WHERE id = ?').bind(c.id));
  }
  await run(db, batch);
  await syncAfter(env, c);
  return result;
}

/** Raises the bonus on a piece with a Vital Jewel, or loses the bonus in the attempt. */
export async function enrichItem(env: Env, c: CharacterRow, body: Record<string, unknown>): Promise<ForgeResult> {
  requireTown(c);
  const db = env.DB;
  const item = await db.prepare(`SELECT * FROM inventory_items WHERE id = ? AND character_id = ? AND location IN ('bag', 'equip')`)
    .bind(str(body.itemId, 'itemId'), c.id).first<ItemRow>();
  if (!item || !takesOpts(item.base_id)) throw new ApiError(404, 'Put a piece of gear on the anvil.');
  const o = readOpts(item.opts);
  if (o.add >= ADD_MAX) throw new ApiError(409, 'This piece already has the highest bonus.');
  await syncBefore(env, c);
  const won = secureRandom() < ENRICH.chance;
  await run(db, [
    assertSql(db, 'EXISTS (SELECT 1 FROM inventory_items WHERE id = ? AND opts = ?)', item.id, item.opts),
    ...spendJewels(db, c.id, ENRICH.jewels),
    db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(ENRICH.gold, c.id),
    db.prepare('UPDATE inventory_items SET opts = ? WHERE id = ?').bind(writeOpts({ ...o, add: won ? o.add + 1 : 0 }), item.id),
  ]);
  await syncAfter(env, c);
  return { outcome: won ? 'enriched' : 'spoiled', upgrade: won ? o.add + 1 : 0 };
}

export async function craft(env: Env, c: CharacterRow, body: Record<string, unknown>) {
  requireTown(c);
  const recipe = RECIPES.find((r) => r.id === body.recipe);
  if (!recipe) throw new ApiError(400, 'Unknown recipe.');
  await syncBefore(env, c);
  const insert = await bagInsert(env.DB, c.id, bagRows(c), recipe.result, 0);
  if (!insert) throw new ApiError(409, `There is no room in your bag for ${ITEMS[recipe.result].name}.`);
  await run(env.DB, [
    ...insert,
    ...spendJewels(env.DB, c.id, recipe.jewels),
    env.DB.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(recipe.gold, c.id),
  ]);
  await syncAfter(env, c);
}
