import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { LocalRecord } from '../../db/types';
import { daysUntil, nextExpiry, placePath, stockOf, type InventoryCategory, type Item } from '../../domain/inventory';
import { fmtDate, fmtNumber } from '../../i18n/format';
import type { Inventory } from './data';
import { homeIcon } from './icons';

/** The icon of an item: its own, else its category's. */
export const itemIcon = (item: Item, cat: InventoryCategory | undefined) => homeIcon(item.icon ?? cat?.icon);

/** Expiry colour for lists: red within 3 days, amber within 7, green after. */
export const expiryTone = (days: number) => (days <= 3 ? 'bad' : days <= 7 ? 'warn' : 'ok');
const TONE = { bad: 'var(--bad)', warn: 'var(--warn)', ok: 'var(--ok)' } as const;

/** "6 d" within 30 days, then "2 Jan" or "Jun 2027". */
export function useExpiryLabel() {
  const { t } = useTranslation();
  return (at: number, now: number) => {
    const d = daysUntil(at, now);
    if (d < 0) return t('home.expired');
    if (d <= 30) return t('home.dShort', { n: fmtNumber(d) });
    return new Date(at).getFullYear() === new Date(now).getFullYear() ? fmtDate(at, { day: 'numeric', month: 'short' }) : fmtDate(at, { month: 'short', year: 'numeric' });
  };
}

/** `withDate`: "13 Dec, 6 d" within 30 days. */
export function ExpiryBadge({ at, now, withDate }: { at: number; now: number; withDate?: boolean }) {
  const label = useExpiryLabel();
  const c = TONE[expiryTone(daysUntil(at, now))];
  return (
    <span className="tnum inline-flex items-center gap-1.5 text-[13px] font-bold whitespace-nowrap" style={{ color: c }}>
      <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: c }} />
      {withDate && daysUntil(at, now) <= 30 ? `${fmtDate(at, { day: 'numeric', month: 'short' })}, ${label(at, now)}` : label(at, now)}
    </span>
  );
}

/** "4 in stock", "1 kg", "Out of stock". */
export function useStockLabel() {
  const { t } = useTranslation();
  return (item: Item, stock: number) =>
    stock <= 0 ? t('home.outOfStock') : item.unit === 'pcs' ? t('home.inStockN', { n: fmtNumber(stock) }) : `${fmtNumber(stock)} ${unitLabel(t, item.unit)}`;
}
export const unitLabel = (t: (k: string) => string, unit: string) => (['pcs', 'kg', 'L', 'pack'].includes(unit) ? t(`home.u_${unit}`) : unit);

export function ItemRow({ rec, inv, now, to, sub, right }: { rec: LocalRecord<Item>; inv: Inventory; now: number; to: string; sub?: ReactNode; right?: ReactNode }) {
  const stockLabel = useStockLabel();
  const bs = (inv.batchesOf.get(rec.id) ?? []).map((b) => b.data);
  const I = itemIcon(rec.data, rec.data.categoryId ? inv.catById.get(rec.data.categoryId) : undefined);
  const exp = nextExpiry(bs);
  return (
    <Link to={to} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[15px] bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><I size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{rec.data.name}</span>
        <span className="tnum mt-px block truncate text-[13px] text-mut">{sub ?? stockLabel(rec.data, stockOf(bs))}</span>
      </span>
      {right ?? (exp !== null && <ExpiryBadge at={exp} now={now} />)}
      <ChevronRight size={20} className="shrink-0 text-mut" />
    </Link>
  );
}

/** Where an item is kept, as "Kitchen · Fridge". */
export function usePlaceLabel(inv: Inventory) {
  return (id: string | null) => (id ? placePath(id, inv.placeMap) : '');
}
