import { isJewel, type ItemRow } from '../shared/data';
import { findRoom, sizeOf } from '../shared/bag';
import type { DealPiece } from '../shared/protocol';
import { loadItems, settled } from './characters';
import { assertSql, isAssertFailure, isCheckFailure, isUniqueFailure } from './http';

/** One hero's half of a trade, as both of them saw it when they accepted. */
export interface Offer { charId: string; nonce: string; rows: number; gold: number; items: DealPiece[] }

/**
 * Swaps two offers in a single D1 transaction, so either everything changes hands or nothing does.
 * It first works out both bags as they will be, then writes the difference, guarded by checks that
 * abort it if either bag, purse or session is not as it was a moment ago.
 */
export async function exchange(db: D1Database, offers: [Offer, Offer]): Promise<'done' | 'changed' | 'poor' | { full: 0 | 1 }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const read = await Promise.all(offers.map((o) => loadItems(db, o.charId)));
    const bags = read.map((l) => l.filter((i) => i.location === 'bag').map((i) => ({ ...i })));
    const before = new Map(read.flatMap((l, own) => l.map((i) => [i.id, { ...i, own }] as const)));
    const touched = new Set<string>();

    // Everything offered leaves first, which makes room for what is coming.
    const leaving: ItemRow[][] = [[], []];
    for (const k of [0, 1] as const) {
      for (const o of offers[k].items) {
        const row = bags[k].find((i) => i.id === o.id);
        if (!row || row.base_id !== o.b || row.upgrade !== o.up || row.opts !== o.op || o.q < 1 || (isJewel(o.b) ? row.quantity < o.q : row.quantity !== o.q)) return 'changed';
        touched.add(row.id);
        if (row.quantity === o.q) {
          bags[k].splice(bags[k].indexOf(row), 1);
          leaving[k].push(row);
        } else {
          row.quantity -= o.q;
          leaving[k].push({ ...row, id: crypto.randomUUID(), quantity: o.q });
        }
      }
    }
    for (const k of [0, 1] as const) {
      const to = k ? 0 : 1, area = (i: ItemRow) => sizeOf(i.base_id)[0] * sizeOf(i.base_id)[1];
      for (const i of leaving[k].sort((a, b) => area(b) - area(a))) {
        const stack = isJewel(i.base_id) && bags[to].find((s) => s.base_id === i.base_id);
        if (stack) {
          touched.add(stack.id);
          stack.quantity += i.quantity;
          continue;
        }
        const slot = findRoom(bags[to], i.base_id, offers[to].rows);
        if (slot < 0) return { full: to };
        bags[to].push({ ...i, slot });
      }
    }

    const after = bags.flatMap((l, own) => l.map((i) => ({ ...i, own: offers[own].charId, moved: before.get(i.id)?.own !== own })));
    const old = after.filter((i) => before.has(i.id)), kept = new Set(old.map((i) => i.id));
    const checks = [...touched].filter((id) => before.has(id)).map((id) => { const i = before.get(id)!; return { ...i, own: offers[i.own].charId }; });
    const sql = (q: string, rows: unknown[]) => db.prepare(q).bind(JSON.stringify(rows));
    const movers = old.filter((i) => i.moved);
    const batch = [
      ...offers.map((o) => assertSql(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND session_nonce = ?)', o.charId, o.nonce)),
      ...offers.map((o, k) => settled(db, o.charId, 'bag', read[k])),
      assertSql(db, `(SELECT COUNT(*) FROM json_each(?) j JOIN inventory_items i ON i.id = j.value->>'id' WHERE i.character_id = j.value->>'own' AND i.location = 'bag'
        AND i.base_id = j.value->>'base_id' AND i.upgrade = j.value->>'upgrade' AND i.opts = j.value->>'opts' AND i.quantity = j.value->>'quantity') = ?`, JSON.stringify(checks), checks.length),
      sql('DELETE FROM inventory_items WHERE id IN (SELECT value FROM json_each(?))', checks.filter((i) => !kept.has(i.id)).map((i) => i.id)),
      sql(`UPDATE inventory_items SET quantity = j.value->>'quantity' FROM json_each(?) j WHERE inventory_items.id = j.value->>'id'`, old.filter((i) => i.quantity !== before.get(i.id)!.quantity)),
      // Pieces changing owner step out of the grid first, because a square one leaves may be the very one another takes.
      sql('UPDATE inventory_items SET slot = -2 - slot WHERE id IN (SELECT value FROM json_each(?))', movers.map((i) => i.id)),
      sql(`UPDATE inventory_items SET character_id = j.value->>'own', slot = j.value->>'slot' FROM json_each(?) j WHERE inventory_items.id = j.value->>'id'`, movers),
      db.prepare(`INSERT INTO inventory_items (id, character_id, base_id, location, slot, upgrade, quantity, opts, created_at)
        SELECT value->>'id', value->>'own', value->>'base_id', 'bag', value->>'slot', value->>'upgrade', value->>'quantity', value->>'opts', ? FROM json_each(?)`)
        .bind(Date.now(), JSON.stringify(after.filter((i) => !before.has(i.id)))),
      ...offers.map((o, k) => db.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(offers[k ? 0 : 1].gold - o.gold, o.charId)),
    ];
    try {
      await db.batch(batch);
      return 'done';
    } catch (e) {
      if (isCheckFailure(e, 'gold')) return 'poor';
      if (!isAssertFailure(e) && !isUniqueFailure(e)) throw e; // Something moved in between. Look again.
    }
  }
  return 'changed';
}
