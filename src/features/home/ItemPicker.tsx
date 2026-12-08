import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Search } from 'lucide-react';
import { useReady } from '../../app/session';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { fieldInput } from '../../components/ui';
import { newId } from '../../db/ops';
import type { Repo } from '../../db/repo';
import type { Batch, Item } from '../../domain/inventory';
import type { Inventory } from './data';
import { itemIcon } from './parts';

/** Adds one bought batch of an item, linked to a transaction. */
export async function addPurchase(repo: Repo, inv: Inventory, itemId: string, p: { qty?: number; price: number | null; shop: string; at: number; transactionId: string | null }) {
  await repo.put<Batch>('batches', newId(), {
    itemId, qty: p.qty ?? 1, placeId: inv.itemById.get(itemId)?.data.placeId ?? null, purchasedAt: p.at, expiresAt: null, openedAt: null,
    price: p.price, shop: p.shop, transactionId: p.transactionId
  });
}

/** Choose an inventory item, or create one from the typed name. */
export function ItemPickerSheet({ inv, onPick, onClose }: { inv: Inventory; onPick: (itemId: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const [q, setQ] = useState('');
  const list = inv.active.filter((it) => !q || it.data.name.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  const create = async () => {
    const id = newId();
    await repo.put<Item>('items', id, {
      name: q.trim(), barcodes: [], qrLabelId: null, categoryId: null, placeId: null, unit: 'pcs', lowStockAt: null, replaceEveryDays: null, lastReplacedAt: null,
      warrantyEnd: null, note: '', status: 'active', tags: [], links: []
    });
    onPick(id);
  };
  return (
    <Sheet onClose={onClose} label={t('home.item')}>
      <SheetHeader title={t('home.item')} onClose={onClose} />
      <label className="flex h-14 items-center gap-3 rounded-full bg-bg px-5">
        <Search size={20} className="shrink-0 text-mut" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.searchItems')} aria-label={t('home.searchItems')} className={`${fieldInput} text-[16px]`} />
      </label>
      <div className="max-h-[50vh] overflow-y-auto">
        {q.trim() && !inv.active.some((it) => it.data.name.toLowerCase() === q.trim().toLowerCase()) && (
          <button type="button" onClick={() => void create()} className="flex min-h-[58px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-[16px] font-bold text-acc">
            <span className="flex w-[26px] justify-center"><Plus size={22} /></span>{t('home.newItemNamed', { name: q.trim() })}
          </button>
        )}
        {list.map((it) => {
          const I = itemIcon(it.data, it.data.categoryId ? inv.catById.get(it.data.categoryId) : undefined);
          return (
            <button key={it.id} type="button" onClick={() => onPick(it.id)} className="flex min-h-[58px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0">
              <span className="flex w-[26px] justify-center text-acc"><I size={22} /></span>
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{it.data.name}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
