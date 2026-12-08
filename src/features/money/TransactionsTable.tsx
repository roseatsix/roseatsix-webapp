import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { Check, PenLine, Trash2 } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { Sheet, SheetHeader, ConfirmDialog } from '../../components/Sheet';
import { Button, Chip, ChipRow, IconButton, Segmented } from '../../components/ui';
import { monthStart } from '../../domain/money';
import { fmtDate, fmtDay, fmtMoney } from '../../i18n/format';
import { useAllTransactions, useFinanceCategories } from './data';
import { TxBody, useDeleteTx, useMethodLabel } from './TxPages';

/** MD1 (desktop): all transactions as a table with month / category / method filters, details on the right. */
export function TransactionsTable() {
  const { t } = useTranslation();
  const now = useNow();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const all = useAllTransactions();
  const cats = useFinanceCategories();
  const methodLabel = useMethodLabel();
  const del = useDeleteTx();
  const [sheet, setSheet] = useState<'month' | 'cat' | 'method' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const d = new Date(now);
  const month = params.get('m') ?? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const cat = params.get('cat');
  const method = params.get('method');
  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v === null) p.delete(k);
    else p.set(k, v);
    setParams(p, { replace: true });
  };

  const months = useMemo(() => {
    const set = new Set(all.map((x) => `${new Date(x.data.occurredAt).getFullYear()}-${String(new Date(x.data.occurredAt).getMonth() + 1).padStart(2, '0')}`));
    set.add(month);
    return [...set].sort().reverse();
  }, [all, month]);
  const methods = useMemo(() => [...new Set(all.map((x) => x.data.method).filter(Boolean))], [all]);
  const [y, m] = month.split('-').map(Number);
  const from = monthStart(y, m - 1);
  const to = monthStart(y, m);
  const rows = all.filter((x) => x.data.occurredAt >= from && x.data.occurredAt < to && (!cat || x.data.categoryId === cat) && (!method || x.data.method === method));
  const sel = rows.find((x) => x.id === params.get('tx')) ?? all.find((x) => x.id === params.get('tx')) ?? rows[0];

  const head = 'text-[13px] font-bold text-mut';
  return (
    <SubPage title={t('nav.money')} back="/money">
      <div className="mb-[18px] flex items-center gap-2.5">
        <Segmented label={t('nav.money')} value="exp" className="w-[460px] bg-card"
          onChange={(v) => navigate(v === 'exp' ? '/money' : `/money?seg=${v}`)}
          options={[{ value: 'exp', label: t('money.expenses') }, { value: 'split', label: t('money.splits') }, { value: 'sub', label: t('money.subscriptions') }]} />
        <span className="flex-1" />
        <ChipRow>
          <Chip small onClick={() => setSheet('month')}>{fmtDate(from, { month: 'long', year: y === d.getFullYear() ? undefined : 'numeric' })}</Chip>
          <Chip small on={!!cat} onClick={() => setSheet('cat')}>{cat ? (cats.byId.get(cat)?.data.name ?? '') : t('money.allCategories')}</Chip>
          <Chip small on={!!method} onClick={() => setSheet('method')}>{method ? methodLabel(method) : t('money.allMethods')}</Chip>
        </ChipRow>
      </div>
      <div className="grid grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)] items-start gap-8">
        <div className="rounded-[30px] bg-card px-3 py-3.5">
          <div className="flex gap-3.5 px-[18px] pt-2 pb-3">
            <span className={`w-[90px] ${head}`}>{t('money.date')}</span>
            <span className={`flex-1 ${head}`}>{t('money.merchant')}</span>
            <span className={`w-[130px] ${head}`}>{t('money.category')}</span>
            <span className={`w-[110px] ${head}`}>{t('money.method')}</span>
            <span className={`w-[130px] text-right ${head}`}>{t('money.amount')}</span>
          </div>
          {rows.length === 0 && <p className="m-0 px-[18px] py-3 text-[15px] font-bold text-mut">{t('money.noTransactions')}</p>}
          {rows.map((x) => {
            const c = x.data.categoryId ? cats.byId.get(x.data.categoryId)?.data : undefined;
            const on = sel?.id === x.id;
            return (
              <button key={x.id} type="button" aria-pressed={on} onClick={() => setParam('tx', x.id)}
                className={`flex min-h-[60px] w-full items-center gap-3.5 border-0 px-[18px] text-left text-ink ${on ? 'rounded-[18px] bg-[color-mix(in_srgb,var(--acc)_12%,var(--card))] shadow-[inset_0_0_0_2px_var(--acc)]' : 'border-b border-solid border-ln bg-transparent'}`}>
                <span className="w-[90px] text-[14px] font-semibold text-mut">{fmtDay(t, x.data.occurredAt, now)}</span>
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{x.data.merchant || c?.name}</span>
                <span className="inline-flex w-[130px] items-center gap-2 text-[15px] font-semibold">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: c?.colour ?? 'var(--mut)' }} />
                  <span className="truncate">{c?.name ?? t('money.uncategorized')}</span>
                </span>
                <span className="w-[110px] truncate text-[15px] text-mut">{methodLabel(x.data.method)}</span>
                <span className={`tnum w-[130px] text-right text-[15px] font-bold whitespace-nowrap ${x.data.type === 'income' ? 'text-ok' : ''}`}>
                  {x.data.type === 'income' ? `+ ${fmtMoney(x.data.amount, x.data.currency)}` : fmtMoney(x.data.amount, x.data.currency)}
                </span>
              </button>
            );
          })}
        </div>
        {sel && (
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">
            <div className="-mt-2 -mr-2 mb-1 flex justify-end">
              <IconButton icon={PenLine} label={t('common.edit')} to={`/money/tx/${sel.id}/edit`} />
              <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setConfirm(true)} />
            </div>
            <TxBody key={sel.id} rec={sel} />
          </div>
        )}
      </div>
      {confirm && sel && <ConfirmDialog title={t('money.deleteQ')} confirm={t('common.delete')} onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); void del(sel).then(() => setParam('tx', null)); }} />}
      {sheet && (
        <Sheet onClose={() => setSheet(null)} label={t('money.filter')}>
          <SheetHeader title={t(sheet === 'month' ? 'money.month' : sheet === 'cat' ? 'money.category' : 'money.method')} onClose={() => setSheet(null)} />
          <ChipRow wrap>
            {sheet === 'month' && months.map((mm) => {
              const [yy, m1] = mm.split('-').map(Number);
              return <Chip key={mm} on={mm === month} onClick={() => { setParam('m', mm); setSheet(null); }}>{fmtDate(monthStart(yy, m1 - 1), { month: 'long', year: 'numeric' })}</Chip>;
            })}
            {sheet === 'cat' && [<Chip key="all" on={!cat} onClick={() => { setParam('cat', null); setSheet(null); }}>{t('money.allCategories')}</Chip>,
              ...cats.list.map((c) => <Chip key={c.id} dot={c.data.colour} on={cat === c.id} onClick={() => { setParam('cat', c.id); setSheet(null); }}>{c.data.name}</Chip>)]}
            {sheet === 'method' && [<Chip key="all" on={!method} onClick={() => { setParam('method', null); setSheet(null); }}>{t('money.allMethods')}</Chip>,
              ...methods.map((mm) => <Chip key={mm} on={method === mm} onClick={() => { setParam('method', mm); setSheet(null); }}>{methodLabel(mm)}</Chip>)]}
          </ChipRow>
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
    </SubPage>
  );
}
