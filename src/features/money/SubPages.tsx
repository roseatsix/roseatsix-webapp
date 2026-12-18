import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Bell, CalendarCheck, Check, ChevronRight, Hourglass, Link2Off, Pause, PenLine, Play, Plus, Receipt, Repeat1, Smartphone, Tags, Trash2, X } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, fieldInput, Group, IconButton, Row, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import { DAY, startOfDay } from '../../domain/dates';
import { chargeAmount, chargeSubscription, currencyDigits, isDue, METHODS, parseAmount, perMonth, perYear, subscriptionTotals, type Cycle, type Subscription, type Transaction } from '../../domain/money';
import { fmtDate, fmtMoney } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { toDateInput, fromInputs } from '../capture/inputs';
import { useAllTransactions, useFinanceCategories, useSubscription, useSubscriptions } from './data';
import { BigNumber, MoneyCard, shortDate } from './parts';
import { MethodSheet, useMethodLabel } from './TxPages';
import { LinkedSection } from '../search/links';

const REMIND = [null, 0, 1, 2, 3, 7] as const;
const CYCLES: Cycle[] = ['weekly', 'monthly', 'yearly', 'custom'];

function useRemindLabel() {
  const { t } = useTranslation();
  return (d: number | null) => (d === null ? t('common.none') : d === 0 ? t('subs.onTheDay') : t('subs.daysBefore', { count: d }));
}
function useCycleLabel() {
  const { t } = useTranslation();
  return (s: Pick<Subscription, 'cycle' | 'everyDays'>) => (s.cycle === 'custom' ? t('subs.everyDays', { count: s.everyDays ?? 30 }) : t(`subs.c_${s.cycle}`));
}
/** "in 7 days", "today", "2 days ago". */
function useInDays() {
  const { t } = useTranslation();
  return (at: number, now: number) => {
    const d = Math.round((startOfDay(at) - startOfDay(now)) / DAY);
    return d === 0 ? t('common.today') : d > 0 ? t('subs.inDays', { count: d }) : t('subs.daysAgo', { count: -d });
  };
}

/** "Charged": save the expense and move on to the next charge. */
export function useCharge() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  return async (rec: LocalRecord<Subscription>) => {
    const { tx, next } = chargeSubscription(rec.data, Date.now());
    await repo.put<Transaction>('transactions', newId(), { ...tx, subscriptionId: rec.id });
    await repo.put<Subscription>('subscriptions', rec.id, next);
    toast({ text: t('subs.charged') });
  };
}

/** Money tab, Subscriptions segment: monthly and yearly totals, due charges, next charges, cancelled. */
export function SubsPane() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const now = useNow();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const subs = useSubscriptions();
  const charge = useCharge();
  const totals = subscriptionTotals(subs.map((s) => s.data), currency);
  const due = subs.filter((s) => isDue(s.data, now));
  const next = subs.filter((s) => s.data.status === 'active' && !isDue(s.data, now));
  const paused = subs.filter((s) => s.data.status === 'paused');
  const cancelled = subs.filter((s) => s.data.status === 'cancelled');

  const card = (
    <>
      <MoneyCard>
        <div className="grid grid-cols-2 gap-3">
          <BigNumber small value={fmtMoney(totals.month, currency)} sub={t('subs.monthly')} />
          <BigNumber small value={fmtMoney(totals.year, currency)} sub={t('subs.yearly')} />
        </div>
      </MoneyCard>
      <div className="mt-[18px] mb-1.5 flex">
        <Button variant="soft" icon={Plus} to="/money/subs/new">{t('subs.new')}</Button>
      </div>
    </>
  );
  const row = (s: LocalRecord<Subscription>, sub: string, tone?: 'mut') => (
    <Link key={s.id} to={`/money/subs/${s.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
      <span className="flex w-[26px] shrink-0 justify-center text-acc"><Repeat1 size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{s.data.name}</span>
        <span className="tnum mt-px block truncate text-[13px] text-mut">{sub}</span>
      </span>
      <span className={`tnum text-[15px] font-bold whitespace-nowrap ${tone === 'mut' ? 'text-mut' : ''}`}>{fmtMoney(chargeAmount(s.data), s.data.currency)}</span>
    </Link>
  );
  const lists = (
    <>
      {due.length > 0 && (
        <>
          <SectionTitle first={wide} title={t('subs.chargedQ')} />
          {due.map((s) => (
            <div key={s.id} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
              <Link to={`/money/subs/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3.5 self-stretch text-ink no-underline">
                <span className="flex w-[26px] shrink-0 justify-center text-warn"><Repeat1 size={22} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{s.data.name}</span>
                  <span className="tnum mt-px block truncate text-[13px] text-mut">{`${shortDate(s.data.nextChargeAt)} · ${fmtMoney(chargeAmount(s.data), s.data.currency)}`}</span>
                </span>
              </Link>
              <Button icon={Check} className="h-11 px-4" onClick={() => void charge(s)}>{t('subs.chargedBtn')}</Button>
            </div>
          ))}
        </>
      )}
      <SectionTitle first={wide && due.length === 0} title={t('subs.nextCharges')} />
      {next.length === 0 && <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('subs.none')}</p>}
      {next.map((s) => row(s, shortDate(s.data.nextChargeAt)))}
      {paused.length > 0 && (
        <>
          <SectionTitle title={t('subs.paused')} />
          {paused.map((s) => row(s, t('subs.paused'), 'mut'))}
        </>
      )}
      {cancelled.length > 0 && (
        <>
          <SectionTitle title={t('subs.cancelled')} value={t('subs.savedYear', { amount: fmtMoney(totals.saved, currency) })} />
          {cancelled.map((s) => row(s, s.data.cancelledAt ? shortDate(s.data.cancelledAt) : t('subs.cancelled'), 'mut'))}
        </>
      )}
    </>
  );
  if (wide)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-12 px-3">
        <div>{card}</div>
        <div>{lists}</div>
      </div>
    );
  return (
    <div>
      {card}
      {lists}
    </div>
  );
}

/** M10: one subscription. */
export function SubDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const now = useNow();
  const { repo } = useReady();
  const toast = useToast();
  const rec = useSubscription(id);
  const cats = useFinanceCategories();
  const txs = useAllTransactions();
  const methodLabel = useMethodLabel();
  const remindLabel = useRemindLabel();
  const cycleLabel = useCycleLabel();
  const inDays = useInDays();
  const charge = useCharge();
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null);
  const history = useMemo(() => txs.filter((x) => x.data.subscriptionId === id), [txs, id]);
  if (rec === undefined) return null;
  if (rec === null) return <SubPage narrow title={t('subs.title')} back="/money?seg=sub"><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  const s = rec.data;
  const cat = s.categoryId ? cats.byId.get(s.categoryId)?.data : undefined;
  const setStatus = async (status: Subscription['status']) => {
    await repo.put<Subscription>('subscriptions', rec.id, { ...s, status, cancelledAt: status === 'cancelled' ? Date.now() : null });
    toast({ text: t(status === 'cancelled' ? 'subs.cancelledToast' : status === 'paused' ? 'subs.pausedToast' : 'capture.saved'), action: { label: t('common.undo'), run: () => void repo.put<Subscription>('subscriptions', rec.id, s) } });
  };
  const host = (() => {
    try {
      return s.cancelUrl ? new URL(s.cancelUrl).host.replace(/^www\./, '') : '';
    } catch {
      return s.cancelUrl;
    }
  })();

  return (
    <SubPage narrow title={t('subs.title')} back="/money?seg=sub"
      actions={<>
        <IconButton icon={PenLine} label={t('common.edit')} to={`/money/subs/${rec.id}/edit`} />
        <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setConfirm('delete')} />
      </>}>
      <div className="max-w-[640px]">
        <div className="flex items-center gap-3.5">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><Repeat1 size={30} /></span>
          <div className="min-w-0">
            <div className="truncate text-[26px] font-extrabold tracking-[-0.03em]">{s.name}</div>
            <div className="mt-[3px] text-[14px] text-mut">{s.status === 'active' ? cycleLabel(s) : t(s.status === 'paused' ? 'subs.paused' : 'subs.cancelled')}</div>
          </div>
        </div>
        <div className="mt-5 flex gap-2.5">
          <div className="flex-1 rounded-[22px] bg-(--in) p-4"><BigNumber small value={fmtMoney(perMonth(s), s.currency)} sub={t('subs.perMonth')} /></div>
          <div className="flex-1 rounded-[22px] bg-(--in) p-4"><BigNumber small value={fmtMoney(perYear(s), s.currency)} sub={t('subs.perYear')} /></div>
        </div>

        {s.status === 'active' && (
          <>
            <SectionTitle title={t('subs.nextCharge')} />
            <section className="flex items-center gap-3.5 rounded-[26px] bg-(--in) p-[18px]">
              <span className="min-w-0 flex-1">
                <span className="block text-[20px] font-extrabold">{fmtDate(s.nextChargeAt, { day: 'numeric', month: 'long' })}</span>
                <span className="block text-[14px] text-mut">{inDays(s.nextChargeAt, now)}</span>
              </span>
              <Button icon={Check} variant={isDue(s, now) ? 'primary' : 'soft'} className={isDue(s, now) ? '' : 'bg-card'} onClick={() => void charge(rec)}>{t('subs.chargedBtn')}</Button>
            </section>
          </>
        )}

        <SectionTitle title={t('money.details')} />
        <Group>
          <Row tall={false} icon={Smartphone} title={t('money.method')} value={s.method ? methodLabel(s.method) : t('common.none')} />
          <Row tall={false} icon={Tags} title={t('money.category')} value={cat?.name ?? t('common.none')} />
          <Row tall={false} icon={Bell} title={t('subs.reminder')} value={remindLabel(s.remindDays)} />
          {s.trialEndsAt !== null && <Row tall={false} icon={Hourglass} title={t('subs.trialEnds')} value={fmtDate(s.trialEndsAt, { day: 'numeric', month: 'long' })} />}
          {s.cancelUrl && (
            <a href={s.cancelUrl} target="_blank" rel="noreferrer" className="flex min-h-[60px] items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
              <span className="flex w-[26px] shrink-0 justify-center text-acc"><Link2Off size={22} /></span>
              <span className="flex-1 text-[16px] font-semibold">{t('subs.cancelPage')}</span>
              <span className="truncate text-[15px] font-bold">{host}</span>
              <ChevronRight size={20} className="shrink-0 text-mut" />
            </a>
          )}
        </Group>

        {history.length > 0 && (
          <>
            <SectionTitle title={t('subs.history')} />
            <Group>
              {history.map((x) => <Row key={x.id} tall={false} icon={Receipt} title={shortDate(x.data.occurredAt)} value={fmtMoney(x.data.amount, x.data.currency)} to={`/money/tx/${x.id}`} />)}
            </Group>
          </>
        )}
        {s.note && (
          <>
            <SectionTitle title={t('capture.note')} />
            <div className="rounded-[22px] bg-(--in) px-4 py-3.5 text-[16px] font-semibold whitespace-pre-wrap">{s.note}</div>
          </>
        )}
        <LinkedSection collection="subscriptions" id={rec.id} />

        <div className="mt-6 flex gap-2.5">
          {s.status === 'active' && <Button variant="soft" icon={Pause} className="flex-1" onClick={() => void setStatus('paused')}>{t('subs.pause')}</Button>}
          {s.status !== 'active' && <Button variant="soft" icon={Play} className="flex-1" onClick={() => void setStatus('active')}>{t('subs.resume')}</Button>}
          {s.status !== 'cancelled' && <Button variant="danger" icon={X} className="flex-1" onClick={() => setConfirm('cancel')}>{t('subs.cancel')}</Button>}
        </div>
      </div>
      {confirm === 'cancel' && <ConfirmDialog title={t('subs.cancelQ')} confirm={t('subs.cancel')} onClose={() => setConfirm(null)} onConfirm={() => { setConfirm(null); void setStatus('cancelled'); }} />}
      {confirm === 'delete' && <ConfirmDialog title={t('subs.deleteQ')} confirm={t('common.delete')} onClose={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); void repo.remove('subscriptions', rec.id).then(() => navigate('/money?seg=sub', { replace: true })); }} />}
    </SubPage>
  );
}

interface SubDraft {
  name: string;
  amountText: string;
  cycle: Cycle;
  everyDays: number;
  next: number;
  trial: number | null;
  afterTrialText: string;
  method: string;
  categoryId: string | null;
  remindDays: number | null;
  cancelUrl: string;
  note: string;
}

/** M11: new or edit subscription. */
export function SubForm() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const now = useNow();
  const { repo } = useReady();
  const toast = useToast();
  const { settings } = useSettings();
  const cats = useFinanceCategories();
  const all = useAllTransactions();
  const methodLabel = useMethodLabel();
  const remindLabel = useRemindLabel();
  const [base, setBase] = useState<Subscription | null>(null);
  const currency = base?.currency ?? (settings.currency || 'IDR');
  const digits = currencyDigits(currency);
  const [d, setD] = useState<SubDraft>(() => ({ name: '', amountText: '', cycle: 'monthly', everyDays: 30, next: startOfDay(Date.now()) + 9 * 3600_000, trial: null, afterTrialText: '', method: 'credit', categoryId: null, remindDays: 2, cancelUrl: '', note: '' }));
  const [sheet, setSheet] = useState<'next' | 'trial' | 'method' | 'category' | 'remind' | 'cancel' | 'days' | null>(null);
  const set = (p: Partial<SubDraft>) => setD((cur) => ({ ...cur, ...p }));
  const money = (n: number) => (digits === 0 ? fmtMoney(n, currency) : String(n));
  const typed = (v: string) => (digits === 0 ? (parseAmount(v) ? fmtMoney(parseAmount(v), currency) : '') : v);

  useEffect(() => {
    if (!id) return;
    void repo.get<Subscription>('subscriptions', id).then((r) => {
      if (!r || r.deleted) return;
      const s = r.data;
      setBase(s);
      setD({ name: s.name, amountText: money(s.amount), cycle: s.cycle, everyDays: s.everyDays ?? 30, next: s.nextChargeAt, trial: s.trialEndsAt, afterTrialText: s.afterTrialAmount !== null ? money(s.afterTrialAmount) : '',
        method: s.method, categoryId: s.categoryId, remindDays: s.remindDays, cancelUrl: s.cancelUrl, note: s.note });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, repo]);

  const amount = parseAmount(d.amountText, digits);
  const ok = d.name.trim().length > 0 && (amount > 0 || d.trial !== null);
  const methods = useMemo(() => [...new Set([...METHODS, ...all.map((x) => x.data.method).filter(Boolean)])], [all]);
  const catId = d.categoryId ?? cats.expense.find((c) => c.id === 'fin-fun')?.id ?? cats.expense[0]?.id ?? null;
  const cat = catId ? cats.byId.get(catId)?.data : undefined;
  const dayLabel = (t0: number) => fmtDate(t0, { day: 'numeric', month: 'long', ...(new Date(t0).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });

  const save = async () => {
    if (!ok) return;
    const sid = id ?? newId();
    const s: Subscription = {
      ...(base ?? { tags: [], links: [], status: 'active' as const }),
      name: d.name.trim(), amount, currency, cycle: d.cycle, ...(d.cycle === 'custom' ? { everyDays: d.everyDays } : { everyDays: undefined }),
      nextChargeAt: d.next, anchorAt: base && base.nextChargeAt === d.next ? base.anchorAt : d.next,
      trialEndsAt: d.trial, afterTrialAmount: d.trial !== null && d.afterTrialText ? parseAmount(d.afterTrialText, digits) : null,
      method: d.method, categoryId: catId, remindDays: d.remindDays, cancelUrl: d.cancelUrl.trim(), note: d.note
    };
    await repo.put<Subscription>('subscriptions', sid, s);
    toast({ text: t('capture.saved') });
    navigate(id ? `/money/subs/${sid}` : '/money?seg=sub', { replace: true });
  };

  const box = 'flex min-h-16 items-center gap-3 rounded-[22px] bg-(--in) px-[18px] py-2.5';
  return (
    <SubPage narrow title={t(id ? 'subs.edit' : 'subs.new')} back={id ? `/money/subs/${id}` : '/money?seg=sub'}
      footer={<Button size="lg" full icon={Check} disabled={!ok} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[640px]">
        <label className={box}>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-mut">{t('subs.name')}</span>
            <input value={d.name} onChange={(e) => set({ name: e.target.value })} autoFocus={!id} className={`${fieldInput} mt-0.5 leading-[1.35]`} />
          </span>
        </label>
        <div className="h-2.5" />
        <label className={box}>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-mut">{t('money.amount')}</span>
            <input inputMode={digits ? 'decimal' : 'numeric'} value={d.amountText} placeholder={fmtMoney(0, currency)} onChange={(e) => set({ amountText: typed(e.target.value) })}
              className="tnum mt-0.5 w-full border-0 bg-transparent p-0 text-[26px] leading-[1.35] font-extrabold text-ink outline-none placeholder:text-ln" />
          </span>
        </label>

        <SectionTitle title={t('subs.cycle')} />
        <ChipRow wrap>
          {CYCLES.map((c) => <Chip key={c} on={d.cycle === c} onClick={() => { set({ cycle: c }); if (c === 'custom') setSheet('days'); }}>{t(`subs.c_${c}`)}</Chip>)}
        </ChipRow>
        {d.cycle === 'custom' && <button type="button" onClick={() => setSheet('days')} className="mt-2 min-h-11 border-0 bg-transparent p-0 text-[15px] font-extrabold text-acc">{t('subs.everyDays', { count: d.everyDays })}</button>}

        <SectionTitle title={t('money.details')} />
        <Group>
          <Row tall={false} icon={CalendarCheck} title={t('subs.nextCharge')} value={dayLabel(d.next)} chevron onClick={() => setSheet('next')} />
          <Row tall={false} icon={Hourglass} title={t('subs.trialEnds')} value={d.trial !== null ? dayLabel(d.trial) : t('common.none')} valueTone={d.trial !== null ? 'ink' : 'mut'} chevron onClick={() => setSheet('trial')} />
          <Row tall={false} icon={Smartphone} title={t('money.method')} value={methodLabel(d.method)} chevron onClick={() => setSheet('method')} />
          <Row tall={false} icon={Tags} title={t('money.category')} value={cat?.name ?? t('common.none')} chevron onClick={() => setSheet('category')} />
          <Row tall={false} icon={Bell} title={t('subs.remind')} value={remindLabel(d.remindDays)} chevron onClick={() => setSheet('remind')} />
          <Row tall={false} icon={Link2Off} title={t('subs.cancelPage')} value={d.cancelUrl || t('common.add')} valueTone={d.cancelUrl ? 'ink' : 'mut'} chevron onClick={() => setSheet('cancel')} />
        </Group>

        <SectionTitle title={t('capture.note')} />
        <textarea rows={2} value={d.note} placeholder={t('money.addNote')} onChange={(e) => set({ note: e.target.value })} aria-label={t('capture.note')}
          className={`${fieldInput} field-sizing-content min-h-14 w-full resize-none rounded-[22px] bg-(--in) p-4 leading-[1.35]`} />
      </div>

      {(sheet === 'next' || sheet === 'trial') && (
        <Sheet onClose={() => setSheet(null)} label={t(sheet === 'next' ? 'subs.nextCharge' : 'subs.trialEnds')}>
          <SheetHeader title={t(sheet === 'next' ? 'subs.nextCharge' : 'subs.trialEnds')} onClose={() => setSheet(null)} />
          <input type="date" aria-label={t(sheet === 'next' ? 'subs.nextCharge' : 'subs.trialEnds')}
            value={sheet === 'next' ? toDateInput(d.next) : d.trial !== null ? toDateInput(d.trial) : ''}
            onChange={(e) => e.target.value && set(sheet === 'next' ? { next: fromInputs(e.target.value, '09:00') } : { trial: fromInputs(e.target.value, '09:00') })}
            className="tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          {sheet === 'trial' && d.trial !== null && (
            <label className="flex h-14 items-center gap-3 rounded-full bg-bg px-5">
              <span className="text-[15px] font-bold text-mut">{t('subs.afterTrial')}</span>
              <input inputMode={digits ? 'decimal' : 'numeric'} value={d.afterTrialText} placeholder={d.amountText || fmtMoney(0, currency)} onChange={(e) => set({ afterTrialText: typed(e.target.value) })}
                className="tnum min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[17px] font-bold text-ink outline-none" />
            </label>
          )}
          <div className="flex gap-2.5">
            {sheet === 'trial' && d.trial !== null && <Button variant="soft" className="flex-1" onClick={() => { set({ trial: null, afterTrialText: '' }); setSheet(null); }}>{t('common.remove')}</Button>}
            <Button size="lg" className="flex-1" icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
          </div>
        </Sheet>
      )}
      {sheet === 'days' && (
        <Sheet onClose={() => setSheet(null)} label={t('subs.c_custom')}>
          <SheetHeader title={t('subs.c_custom')} onClose={() => setSheet(null)} />
          <label className="flex h-14 items-center gap-3 rounded-full bg-bg px-5">
            <input autoFocus inputMode="numeric" value={d.everyDays ? String(d.everyDays) : ''} onChange={(e) => set({ everyDays: Math.min(3650, Number(e.target.value.replace(/\D/g, '')) || 0) })}
              aria-label={t('subs.days')} className="tnum w-20 border-0 bg-transparent p-0 text-[17px] font-bold text-ink outline-none" />
            <span className="text-[15px] font-bold text-mut">{t('subs.days')}</span>
          </label>
          <Button size="lg" full icon={Check} disabled={!d.everyDays} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'method' && <MethodSheet value={d.method} options={methods} onPick={(method) => { set({ method }); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'category' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.category')}>
          <SheetHeader title={t('money.category')} onClose={() => setSheet(null)} />
          <ChipRow wrap>{cats.expense.map((c) => <Chip key={c.id} dot={c.data.colour} on={catId === c.id} onClick={() => { set({ categoryId: c.id }); setSheet(null); }}>{c.data.name}</Chip>)}</ChipRow>
        </Sheet>
      )}
      {sheet === 'remind' && (
        <Sheet onClose={() => setSheet(null)} label={t('subs.remind')}>
          <SheetHeader title={t('subs.remind')} onClose={() => setSheet(null)} />
          <ChipRow wrap>{REMIND.map((r) => <Chip key={String(r)} on={d.remindDays === r} onClick={() => { set({ remindDays: r }); setSheet(null); }}>{remindLabel(r)}</Chip>)}</ChipRow>
        </Sheet>
      )}
      {sheet === 'cancel' && (
        <Sheet onClose={() => setSheet(null)} label={t('subs.cancelPage')}>
          <SheetHeader title={t('subs.cancelPage')} onClose={() => setSheet(null)} />
          <input autoFocus type="url" inputMode="url" placeholder="https://" value={d.cancelUrl} onChange={(e) => set({ cancelUrl: e.target.value })} aria-label={t('subs.cancelPage')}
            className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
    </SubPage>
  );
}
