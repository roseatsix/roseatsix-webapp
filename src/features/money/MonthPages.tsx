import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { Check, ChevronLeft, ChevronRight, CircleDollarSign, PenLine, Plus, Wallet } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { Button, Empty, IconButton, MoreLink, Segmented, SectionTitle } from '../../components/ui';
import { budgetSummary, monthStart, monthTotals, parseAmount, type FinanceCategory } from '../../domain/money';
import { fmtDate, fmtDay, fmtMoney, fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useFinanceCategories, useTransactions } from './data';
import { useMethodLabel } from './TxPages';
import { TxRow } from './parts';

const ymOf = (t: number) => `${new Date(t).getFullYear()}-${String(new Date(t).getMonth() + 1).padStart(2, '0')}`;
function parseYm(s: string | null, now: number): [number, number] {
  const m = s?.match(/^(\d{4})-(\d{2})$/);
  if (m) return [Number(m[1]), Number(m[2]) - 1];
  const d = new Date(now);
  return [d.getFullYear(), d.getMonth()];
}

/** Coloured bar (category colour; warn when nearly used up, bad when over). */
function ColourBar({ share, colour }: { share: number; colour: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${colour} 16%, var(--card))` }}>
      <div className="h-full rounded-full" style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, background: colour }} />
    </div>
  );
}

/** M05 / E02: one month, Spent or Income. `/money/month?m=2026-12&type=income`. */
export function MonthPage() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [y, m0] = parseYm(params.get('m'), now);
  const type = params.get('type') === 'income' ? 'income' : 'expense';
  const from = monthStart(y, m0);
  const to = monthStart(y, m0 + 1);
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const cats = useFinanceCategories();
  const txs = useTransactions(from, to);
  const methodLabel = useMethodLabel();
  const [all, setAll] = useState(false);
  const totals = useMemo(() => monthTotals(txs.map((x) => x.data), from, to, currency), [txs, from, to, currency]);
  const { budget } = budgetSummary(settings.budget ?? null, cats.list.map((c) => c.data));
  const list = txs.filter((x) => x.data.type === type);
  const go = (d: number) => setParams({ m: ymOf(monthStart(y, m0 + d)), ...(type === 'income' ? { type } : {}) }, { replace: true });

  const byCat = useMemo(() => {
    const map = new Map<string | null, number>();
    for (const x of list) map.set(x.data.categoryId, (map.get(x.data.categoryId) ?? 0) + x.data.amount);
    return [...map].sort((a, b) => b[1] - a[1]);
  }, [list]);
  const top = byCat[0]?.[1] ?? 0;
  const total = type === 'income' ? totals.income : totals.spent;
  const shown = all ? list : list.slice(0, 8);

  return (
    <SubPage title={fmtDate(from, { month: 'long', year: 'numeric' })} back="/money"
      actions={<>
        <IconButton icon={ChevronLeft} label={t('money.prevMonth')} onClick={() => go(-1)} />
        <IconButton icon={ChevronRight} label={t('money.nextMonth')} onClick={() => go(1)} />
      </>}>
      <div className={wide ? 'max-w-[640px]' : ''}>
        <Segmented label={t('money.spentIncome')} value={type} onChange={(v) => setParams({ m: ymOf(from), ...(v === 'income' ? { type: v } : {}) }, { replace: true })}
          options={[{ value: 'expense', label: t('money.spent') }, { value: 'income', label: t('money.income') }]} />
        <div className="h-4" />
        {type === 'income' && list.length === 0 ? (
          <Empty icon={CircleDollarSign} title={t('money.noIncome')}
            action={<Button icon={Plus} onClick={() => navigate('/money/new?type=income')}>{t('money.addIncome')}</Button>} />
        ) : (
          <>
            <section className="rounded-[26px] bg-(--in) p-[18px]">
              <div className="tnum text-[34px] leading-[1.05] font-extrabold tracking-[-0.035em] whitespace-nowrap">{fmtMoney(total, currency)}</div>
              {type === 'expense' && budget > 0 && (
                <>
                  <div className="tnum mt-1 text-[14px] font-semibold text-mut">
                    {t(total > budget ? 'money.ofOver' : 'money.ofLeft', { budget: fmtMoney(budget, currency), left: fmtMoney(Math.abs(budget - total), currency) })}
                  </div>
                  <div className="mt-3.5"><ColourBar share={total / budget} colour={total > budget ? 'var(--bad)' : 'var(--acc)'} /></div>
                </>
              )}
            </section>

            {byCat.length > 0 && (
              <>
                <SectionTitle title={t('money.categories')} action={type === 'expense' && <MoreLink to="/money/budgets">{t('money.budgets')}</MoreLink>} />
                <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
                  {byCat.map(([id, amount]) => {
                    const c = id ? cats.byId.get(id)?.data : undefined;
                    const colour = c?.colour ?? 'var(--mut)';
                    return (
                      <div key={id ?? '-'} className="border-0 border-b border-solid border-ln py-3 last:border-b-0">
                        <div className="mb-2 flex items-center gap-2 text-[16px] font-semibold">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: colour }} />
                          <span className="min-w-0 flex-1 truncate">{c?.name ?? t('money.uncategorized')}</span>
                          <span className="tnum font-bold">{fmtMoney(amount, currency)}</span>
                        </div>
                        <ColourBar share={top ? amount / top : 0} colour={colour} />
                      </div>
                    );
                  })}
                </section>
              </>
            )}

            <SectionTitle title={t('money.recent')} action={list.length > 8 && !all && <MoreLink onClick={() => setAll(true)}>{t('common.all')}</MoreLink>} />
            {shown.map((x, i) => {
              const c = x.data.categoryId ? cats.byId.get(x.data.categoryId)?.data : undefined;
              return <TxRow key={x.id} i={i} rec={x} cat={c} sub={`${fmtDay(t, x.data.occurredAt, now)} · ${methodLabel(x.data.method)}`} to={wide ? `/money/transactions?tx=${x.id}` : `/money/tx/${x.id}`} />;
            })}
          </>
        )}
      </div>
    </SubPage>
  );
}

/** M06: monthly budget and per-category budgets. */
export function BudgetsPage() {
  const { t } = useTranslation();
  const now = useNow();
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const { settings, update } = useSettings();
  const currency = settings.currency || 'IDR';
  const cats = useFinanceCategories();
  const d = new Date(now);
  const from = monthStart(d.getFullYear(), d.getMonth());
  const to = monthStart(d.getFullYear(), d.getMonth() + 1);
  const txs = useTransactions(from, to);
  const totals = useMemo(() => monthTotals(txs.map((x) => x.data), from, to, currency), [txs, from, to, currency]);
  const [total, setTotal] = useState('');
  const [per, setPer] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    if (!cats.loaded) return;
    const s = budgetSummary(settings.budget ?? null, cats.list.map((c) => c.data));
    setTotal(s.budget ? fmtNumber(s.budget) : '');
    setPer(Object.fromEntries(cats.expense.map((c) => [c.id, c.data.monthlyBudget ? fmtNumber(c.data.monthlyBudget) : ''])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cats.loaded]);

  const totalNum = parseAmount(total);
  const assigned = cats.expense.reduce((s, c) => s + parseAmount(per[c.id] ?? ''), 0);
  const typed = (v: string) => (parseAmount(v) ? fmtNumber(parseAmount(v)) : '');

  const save = async () => {
    for (const c of cats.expense) {
      const v = parseAmount(per[c.id] ?? '') || null;
      if (v !== c.data.monthlyBudget) await repo.put<FinanceCategory>('financeCategories', c.id, { ...c.data, monthlyBudget: v });
    }
    await update({ budget: totalNum || null });
    toast({ text: t('capture.saved') });
    navigate(-1);
  };

  return (
    <SubPage narrow title={t('money.budgets')} back="/money/month" footer={<Button size="lg" full icon={Check} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[640px]">
        <label className="flex min-h-16 items-center gap-3 rounded-[22px] bg-(--in) px-[18px] py-2.5">
          <Wallet size={22} className="shrink-0 text-mut" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-mut">{t('money.monthlyBudget')}</span>
            <input inputMode="numeric" value={total} placeholder={fmtMoney(0, currency)} onChange={(e) => setTotal(typed(e.target.value))}
              className="tnum mt-0.5 w-full border-0 bg-transparent p-0 text-[28px] leading-[1.35] font-extrabold text-ink outline-none" />
          </span>
        </label>

        <SectionTitle title={t('money.byCategory')} />
        <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
          {cats.expense.map((c) => {
            const b = parseAmount(per[c.id] ?? '');
            const spent = totals.byCategory.get(c.id) ?? 0;
            const share = b ? spent / b : 0;
            const colour = share > 1 ? 'var(--bad)' : share >= 0.9 ? 'var(--warn)' : c.data.colour;
            return (
              <div key={c.id} className="border-0 border-b border-solid border-ln py-3.5 last:border-b-0">
                <div className="mb-2 flex items-center gap-2.5">
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-[16px] font-semibold">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.data.colour }} />
                    <span className="truncate">{c.data.name}</span>
                  </span>
                  {editing === c.id ? (
                    <input autoFocus inputMode="numeric" aria-label={c.data.name} value={per[c.id] ?? ''} onBlur={() => setEditing(null)}
                      onChange={(e) => setPer({ ...per, [c.id]: typed(e.target.value) })}
                      className="tnum w-[150px] rounded-full border-0 bg-card px-3 py-1.5 text-right text-[15px] font-bold text-ink outline-none" />
                  ) : (
                    <button type="button" onClick={() => setEditing(c.id)} aria-label={`${t('common.edit')} ${c.data.name}`}
                      className="-my-2 flex min-h-11 items-center gap-2.5 border-0 bg-transparent p-0 text-ink">
                      <span className="tnum text-[15px] font-bold">{b ? fmtMoney(b, currency) : t('common.none')}</span>
                      <PenLine size={18} className="text-mut" />
                    </button>
                  )}
                </div>
                {b > 0 && (
                  <>
                    <ColourBar share={share} colour={colour} />
                    <div className="tnum mt-1.5 text-[13px] text-mut">
                      {t(spent > b ? 'money.spentOver' : 'money.spentLeft', { spent: fmtMoney(spent, currency), left: fmtMoney(Math.abs(b - spent), currency) })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </section>
        {totalNum > 0 && (
          <div className="flex min-h-14 items-center justify-between px-1 text-[15px] font-bold">
            <span className="text-mut">{t(assigned > totalNum ? 'money.overAssigned' : 'money.notAssigned')}</span>
            <span className={`tnum ${assigned > totalNum ? 'text-bad' : ''}`}>{fmtMoney(Math.abs(totalNum - assigned), currency)}</span>
          </div>
        )}
      </div>
    </SubPage>
  );
}
