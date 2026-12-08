import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Minus, Plus, Search } from 'lucide-react';
import { useSettings } from '../../app/settings';
import { currencyDigits, parseAmount } from '../../domain/money';
import { fmtMoney } from '../../i18n/format';
import { fromInputs } from '../capture/inputs';
import { useReady } from '../../app/session';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, fieldInput, IconButton, Switch } from '../../components/ui';
import { newId } from '../../db/ops';
import type { Repo } from '../../db/repo';
import type { Batch, Item } from '../../domain/inventory';
import type { Inventory } from './data';
import { itemIcon } from './parts';

/** Adds one bought batch of an item (optionally linked to a transaction); returns the batch id. */
export async function addPurchase(
  repo: Repo, inv: Inventory, itemId: string,
  p: { qty?: number; unit?: string; expiresAt?: number | null; price: number | null; shop: string; at: number; transactionId: string | null }
): Promise<string> {
  const item = inv.itemById.get(itemId);
  if (item && p.unit && p.unit !== item.data.unit && !(inv.batchesOf.get(itemId) ?? []).some((b) => b.data.qty > 0))
    await repo.put<Item>('items', itemId, { ...item.data, unit: p.unit });
  const id = newId();
  await repo.put<Batch>('batches', id, {
    itemId, qty: p.qty ?? 1, placeId: item?.data.placeId ?? null, purchasedAt: p.at, expiresAt: p.expiresAt ?? null, openedAt: null,
    price: p.price, shop: p.shop, transactionId: p.transactionId
  });
  return id;
}

export interface Purchase {
  qty: number;
  unit: string;
  expiresAt: number | null;
  /** Price paid in total; null when left empty. */
  price: number | null;
  /** Free-text shopping entries: also track it in the inventory. */
  toInventory: boolean;
}

const UNITS = ['pcs', 'kg', 'L', 'pack'];

/**
 * How much was bought: quantity and unit, expiry, price. `askInventory` shows the "Add to inventory"
 * switch (shopping entries without an item); `price: false` hides the price (it comes from the expense).
 */
export function PurchaseSheet({ title, qty: q0, unit: u0, price: showPrice = true, askInventory, onDone, onClose }: {
  title: string; qty: number; unit: string; price?: boolean; askInventory?: boolean; onDone: (p: Purchase) => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const digits = currencyDigits(currency);
  const [qty, setQty] = useState(String(q0));
  const [unit, setUnit] = useState(u0);
  const [expires, setExpires] = useState('');
  const [price, setPrice] = useState('');
  const [inv, setInv] = useState(false);
  const n = Number(qty.replace(',', '.')) || 0;
  const step = unit === 'kg' || unit === 'L' ? 0.5 : 1;
  const tracked = !askInventory || inv;
  const line = 'flex min-h-14 items-center gap-3 rounded-[22px] bg-bg px-5';
  const input = 'tnum min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[17px] font-bold text-ink outline-none';
  return (
    <Sheet onClose={onClose} label={title}>
      <SheetHeader title={title} onClose={onClose} />
      <div className="flex items-center gap-3">
        <IconButton icon={Minus} label={t('home.less')} onClick={() => setQty(String(Math.max(step, n - step)))} />
        <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} aria-label={t('home.quantity')}
          className="tnum h-14 min-w-0 flex-1 rounded-full border-0 bg-bg text-center text-[26px] font-extrabold text-ink outline-none" />
        <IconButton icon={Plus} label={t('home.more')} onClick={() => setQty(String(n + step))} />
      </div>
      <ChipRow wrap>{UNITS.map((u) => <Chip key={u} small on={unit === u} onClick={() => setUnit(u)}>{t(`home.u_${u}`)}</Chip>)}</ChipRow>
      {askInventory && (
        <label className={line}>
          <span className="flex-1 text-[16px] font-semibold">{t('home.addToInventory')}</span>
          <Switch on={inv} label={t('home.addToInventory')} onChange={setInv} />
        </label>
      )}
      {tracked && (
        <label className={line}>
          <span className="flex-1 text-[16px] font-semibold">{t('home.expires')}</span>
          <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={input} />
        </label>
      )}
      {showPrice && (
        <label className={line}>
          <span className="flex-1 text-[16px] font-semibold">{t('home.pricePaid')}</span>
          <input inputMode="decimal" value={price} placeholder="–" aria-label={t('home.pricePaid')}
            onChange={(e) => { const v = e.target.value; setPrice(digits === 0 ? (parseAmount(v) ? fmtMoney(parseAmount(v), currency) : '') : v); }} className={input} />
        </label>
      )}
      <Button size="lg" full icon={Check} disabled={n <= 0} onClick={() => onDone({
        qty: n, unit, expiresAt: tracked && expires ? fromInputs(expires, '09:00') : null, price: showPrice && parseAmount(price, digits) > 0 ? parseAmount(price, digits) : null, toInventory: tracked
      })}>{t('common.done')}</Button>
    </Sheet>
  );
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
