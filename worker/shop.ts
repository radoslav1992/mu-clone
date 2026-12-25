import { ASTRAL_BY_SKU, BAG_EXTRA_ROWS, BAG_MAX_ROWS, VIP_DAYS } from '../shared/data';
import type { UserRow } from './auth';
import { syncAfter, type CharacterRow } from './characters';
import type { Env } from './env';
import { ApiError, assertSql, isAssertFailure, isCheckFailure, isUniqueFailure, str } from './http';

/** Spends Astral Shards. The price check, the grant and the ledger row commit together or not at all. */
export async function purchase(env: Env, user: UserRow, c: CharacterRow, body: Record<string, unknown>) {
  const item = ASTRAL_BY_SKU[str(body.sku, 'sku')];
  if (!item) throw new ApiError(400, 'That item is not for sale.');
  const requestId = str(body.requestId, 'requestId', 64);
  const db = env.DB;
  const now = Date.now();
  const batch = [
    db.prepare('INSERT INTO shop_purchases (id, user_id, character_id, sku, price_shards, request_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), user.id, c.id, item.sku, item.price, requestId, now),
    db.prepare('UPDATE users SET astral_shards = astral_shards - ? WHERE id = ?').bind(item.price, user.id),
  ];
  if (item.unique) batch.push(assertSql(db, '(SELECT COUNT(*) FROM shop_purchases WHERE user_id = ? AND sku = ?) = 1', user.id, item.sku));
  const setChar = (sql: string, ...binds: unknown[]) => batch.push(db.prepare(`UPDATE characters SET ${sql} WHERE id = ?`).bind(...binds, c.id));
  switch (item.kind) {
    case 'charm': setChar('forge_charms = forge_charms + 1'); break;
    case 'pet': setChar('pet_active = 1'); break;
    case 'wings': setChar('wing_skin = ?', item.sku); break;
    case 'aura': setChar('aura_skin = ?', item.sku); break;
    case 'bag':
      batch.push(assertSql(db, '(SELECT bag_rows FROM characters WHERE id = ?) < ?', c.id, BAG_MAX_ROWS - BAG_EXTRA_ROWS));
      setChar('bag_rows = bag_rows + 1');
      break;
    case 'vip':
      // Buying again while active extends the seal.
      batch.push(db.prepare('UPDATE users SET vip_until = MAX(vip_until, ?) + ? WHERE id = ?').bind(now, VIP_DAYS * 86_400_000, user.id));
      break;
  }
  try {
    await db.batch(batch);
  } catch (e) {
    if (isUniqueFailure(e, 'request_id')) return; // Same click delivered twice: already granted.
    if (isCheckFailure(e, 'astral_shards')) throw new ApiError(402, 'Not enough Astral Shards.');
    if (isAssertFailure(e)) throw new ApiError(409, item.kind === 'bag' ? 'This bag is already as large as it gets.' : 'You already own this.');
    throw e;
  }
  await syncAfter(env, c);
}
