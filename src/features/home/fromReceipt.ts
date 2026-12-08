import type { Repo } from '../../db/repo';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import type { Batch, Item, ShoppingEntry } from '../../domain/inventory';
import type { Inventory } from './data';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Receipt lines → stock: each line adds a batch to the item with the same name (a new item when none),
 * with price, shop and the transaction; matching open shopping-list entries are ticked.
 */
export async function receiptToInventory(
  repo: Repo, inv: Inventory, shopping: LocalRecord<ShoppingEntry>[],
  lines: { name: string; qty: number; total: number }[], ctx: { shop: string; at: number; transactionId: string }
): Promise<number> {
  const byName = new Map(inv.active.map((it) => [norm(it.data.name), it.id]));
  let n = 0;
  for (const l of lines) {
    const name = l.name.trim();
    if (!name) continue;
    let itemId = byName.get(norm(name));
    if (!itemId) {
      itemId = newId();
      await repo.put<Item>('items', itemId, {
        name, barcodes: [], qrLabelId: null, categoryId: null, placeId: null, unit: 'pcs', lowStockAt: null, replaceEveryDays: null, lastReplacedAt: null,
        warrantyEnd: null, note: '', status: 'active', tags: [], links: []
      });
      byName.set(norm(name), itemId);
    }
    const placeId = inv.itemById.get(itemId)?.data.placeId ?? null;
    const batchId = newId();
    await repo.put<Batch>('batches', batchId, {
      itemId, qty: Math.max(1, l.qty), placeId, purchasedAt: ctx.at, expiresAt: null, openedAt: null, price: l.total, shop: ctx.shop, transactionId: ctx.transactionId
    });
    const entry = shopping.find((e) => !e.data.done && (e.data.itemId === itemId || norm(e.data.text) === norm(name)));
    if (entry) await repo.put<ShoppingEntry>('shoppingList', entry.id, { ...entry.data, itemId, done: true, doneAt: Date.now(), batchId });
    n++;
  }
  return n;
}
