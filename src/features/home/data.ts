import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useReady } from '../../app/session';
import type { LocalRecord } from '../../db/types';
import { byItem, type Batch, type InventoryCategory, type InventoryIndex, type Item, type Place, type ShoppingEntry, type UsageLog } from '../../domain/inventory';

type Rec<T> = LocalRecord<T>;
const live = <T,>(rows: LocalRecord[] | undefined) => (rows ?? []).filter((r) => !r.deleted) as Rec<T>[];

/** Everything the Home tab needs, live from Dexie. */
export function useInventory() {
  const { repo } = useReady();
  const items = useLiveQuery(() => repo.db.items.toArray(), [repo]);
  const batches = useLiveQuery(() => repo.db.batches.toArray(), [repo]);
  const uses = useLiveQuery(() => repo.db.usageLogs.toArray(), [repo]);
  const places = useLiveQuery(() => repo.db.locations.toArray(), [repo]);
  const cats = useLiveQuery(() => repo.db.inventoryCategories.toArray(), [repo]);
  return useMemo(() => {
    const it = live<Item>(items).sort((a, b) => a.data.name.localeCompare(b.data.name));
    const bs = live<Batch>(batches);
    const us = live<UsageLog>(uses);
    const ps = live<Place>(places).sort((a, b) => a.data.name.localeCompare(b.data.name));
    const cs = live<InventoryCategory>(cats);
    const ix: InventoryIndex = { items: it.map((x) => ({ id: x.id, data: x.data, createdAt: x.createdAt })), batches: bs, uses: us };
    return {
      loaded: items !== undefined && batches !== undefined && places !== undefined,
      items: it,
      active: it.filter((x) => x.data.status === 'active'),
      itemById: new Map(it.map((x) => [x.id, x])),
      batchesOf: byItem(bs),
      usesOf: byItem(us),
      places: ps,
      placeMap: new Map(ps.map((p) => [p.id, p.data])),
      cats: cs,
      catById: new Map(cs.map((c) => [c.id, c.data])),
      ix
    };
  }, [items, batches, uses, places, cats]);
}
export type Inventory = ReturnType<typeof useInventory>;

export function useShopping() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.shoppingList.toArray(), [repo]);
  return useMemo(() => live<ShoppingEntry>(rows).sort((a, b) => a.createdAt - b.createdAt), [rows]);
}
