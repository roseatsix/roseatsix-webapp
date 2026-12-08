import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Wallet } from 'lucide-react';
import { useNow } from '../../app/data';
import { TabPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { Button, Segmented, SectionTitle } from '../../components/ui';
import { budgetSummary, monthRange, monthTotals } from '../../domain/money';
import { fmtDate, fmtMoney } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useFinanceCategories, useTransactions } from './data';
import { BigNumber, Bar, CategoryBarRow, MoneyCard, TxRow, txSub } from './parts';
import { SplitsPane } from './SplitPages';
import { SubsPane } from './SubPages';
import { useMethodLabel } from './TxPages';

type Seg = 'exp' | 'split' | 'sub';

/** Money tab: Expenses / Splits / Subscriptions. */
export function MoneyScreen() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const [params, setParams] = useSearchParams();
  const seg = (['exp', 'split', 'sub'].includes(params.get('seg') ?? '') ? params.get('seg') : 'exp') as Seg;
  return (
    <TabPage title={t('nav.money')}>
      <Segmented label={t('nav.money')} value={seg} onChange={(v) => setParams(v === 'exp' ? {} : { seg: v }, { replace: true })}
        className={wide ? 'mx-3 mb-6 max-w-[480px] bg-card' : 'mb-5'}
        options={[
          { value: 'exp', label: t('money.expenses') },
          { value: 'split', label: t('money.splits') },
          { value: 'sub', label: t('money.subscriptions') }
        ]} />
      {seg === 'exp' ? <ExpensesPane /> : seg === 'split' ? <SplitsPane /> : <SubsPane />}
    </TabPage>
  );
}

function ExpensesPane() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const now = useNow();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const [from, to] = monthRange(now);
  const txs = useTransactions(from, to);
  const cats = useFinanceCategories();
  const methodLabel = useMethodLabel();
  const totals = useMemo(() => monthTotals(txs.map((x) => x.data), from, to, currency), [txs, from, to, currency]);
  const { budget } = budgetSummary(settings.budget ?? null, cats.list.map((c) => c.data));
  const byCat = [...totals.byCategory].sort((a, b) => b[1] - a[1]);
  const month = `?m=${new Date(now).getFullYear()}-${String(new Date(now).getMonth() + 1).padStart(2, '0')}`;

  const summary = (
    <MoneyCard to={`/money/month${month}`}>
      <div className="text-[14px] font-bold text-mut">{t('money.monthSpent', { month: fmtDate(now, { month: 'long' }) })}</div>
      <BigNumber value={fmtMoney(totals.spent, currency)} sub={budget > 0 ? t('money.budgetOf', { amount: fmtMoney(budget, currency) }) : undefined} />
      {budget > 0 && (
        <>
          <Bar share={totals.spent / budget} tone={totals.spent > budget ? 'bad' : 'acc'} />
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold text-mut">{t(totals.spent > budget ? 'money.over' : 'money.left')}</span>
            <span className={`tnum text-[17px] font-extrabold ${totals.spent > budget ? 'text-bad' : ''}`}>{fmtMoney(Math.abs(budget - totals.spent), currency)}</span>
          </div>
        </>
      )}
    </MoneyCard>
  );
  const categories = (
    <>
      {byCat.length > 0 && <SectionTitle title={t('money.categories')} />}
      {byCat.map(([id, amount]) => (
        <CategoryBarRow key={id ?? '-'} cat={id ? cats.byId.get(id)?.data : undefined} amount={amount} share={totals.spent ? amount / totals.spent : 0} currency={currency} />
      ))}
      <div className="mt-[18px] flex">
        <Button variant="soft" icon={Wallet} to="/money/budgets">{t('money.budgets')}</Button>
      </div>
    </>
  );
  const list = (
    <>
      <SectionTitle first={wide} title={t('money.transactions')} />
      {txs.length === 0 && <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('money.noTransactions')}</p>}
      {txs.slice(0, wide ? 12 : 8).map((x, i) => {
        const cat = x.data.categoryId ? cats.byId.get(x.data.categoryId)?.data : undefined;
        return <TxRow key={x.id} i={i} rec={x} cat={cat} sub={txSub(x.data, cat, methodLabel)} to={wide ? `/money/transactions?tx=${x.id}` : `/money/tx/${x.id}`} />;
      })}
    </>
  );

  if (wide)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-12 px-3">
        <div>
          {summary}
          {categories}
        </div>
        <div>{list}</div>
      </div>
    );
  return (
    <div>
      {summary}
      {categories}
      {list}
    </div>
  );
}
