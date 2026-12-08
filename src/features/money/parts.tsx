import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { tone } from '../../components/ui';
import type { LocalRecord } from '../../db/types';
import type { FinanceCategory, Transaction } from '../../domain/money';
import { fmtDate, fmtMoney } from '../../i18n/format';
import { moneyIcon } from './icons';

/** Rounded summary card (30 px radius, 22 px padding). */
export function MoneyCard({ children, to, className = '' }: { children: ReactNode; to?: string; className?: string }) {
  const cls = `flex min-w-0 flex-col gap-3.5 rounded-[30px] bg-(--in) p-[22px] ${className}`;
  return to ? <Link to={to} className={`${cls} text-ink no-underline`}>{children}</Link> : <section className={cls}>{children}</section>;
}

/** Big number (36/800) with a muted line under it. */
export function BigNumber({ value, sub, small }: { value: ReactNode; sub?: ReactNode; small?: boolean }) {
  return (
    <div className="min-w-0">
      <div className={`tnum leading-[1.05] font-extrabold tracking-[-0.035em] whitespace-nowrap ${small ? 'text-[26px]' : 'text-[36px]'}`}>{value}</div>
      {sub && <div className="mt-1 text-[14px] font-semibold text-mut">{sub}</div>}
    </div>
  );
}

/** 7 px accent progress bar. */
export function Bar({ share, tone = 'acc' }: { share: number; tone?: 'acc' | 'bad' }) {
  return (
    <div className="h-[7px] overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--acc)_16%,var(--card))]">
      <div className={`h-full rounded-full ${tone === 'bad' ? 'bg-bad' : 'bg-acc'}`} style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }} />
    </div>
  );
}

/** Category row with amount and a share bar (Money tab, M05). */
export function CategoryBarRow({ cat, amount, share, currency }: { cat: FinanceCategory | undefined; amount: number; share: number; currency: string }) {
  const { t } = useTranslation();
  const I = moneyIcon(cat?.icon);
  return (
    <div className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
      <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
        <div className="flex justify-between gap-3">
          <span className="truncate text-[16px] font-semibold">{cat?.name ?? t('money.uncategorized')}</span>
          <span className="tnum text-[15px] font-bold whitespace-nowrap">{fmtMoney(amount, currency)}</span>
        </div>
        <Bar share={share} />
      </div>
    </div>
  );
}

/** Short date for lists: "7 Dec" / "7 Des". */
export const shortDate = (t: number) => fmtDate(t, { day: 'numeric', month: 'short' });

/** A transaction in a list: category icon, merchant, "Food, GoPay, Dec 7", amount (income with +). */
export function TxRow({ rec, cat, to, sub, i = 0 }: { rec: LocalRecord<Transaction>; cat: FinanceCategory | undefined; to: string; sub: string; i?: number }) {
  const { t } = useTranslation();
  const x = rec.data;
  const I = moneyIcon(cat?.icon);
  return (
    <Link to={to} className={`${tone(i)} flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0`}>
      <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{x.merchant || cat?.name || t('money.expense')}</span>
        <span className="tnum mt-px block truncate text-[13px] text-mut">{sub}</span>
      </span>
      <span className={`tnum text-[15px] font-bold whitespace-nowrap ${x.type === 'income' ? 'text-ok' : 'text-ink'}`}>
        {x.type === 'income' ? `+ ${fmtMoney(x.amount, x.currency)}` : fmtMoney(x.amount, x.currency)}
      </span>
    </Link>
  );
}

/** "Food, GoPay, Dec 7" */
export function txSub(x: Transaction, cat: FinanceCategory | undefined, method: (m: string) => string) {
  return [cat?.name, x.method && method(x.method), shortDate(x.occurredAt)].filter(Boolean).join(', ');
}
