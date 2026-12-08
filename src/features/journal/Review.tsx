import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Check, Droplets, RefreshCw, Star } from 'lucide-react';
import { useAllHabits, useCategories, useEntriesBetween, useNow, useReviews, useTasks } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Button, FieldCard, fieldInput, Group, Row, SectionTitle, Segmented } from '../../components/ui';
import type { ReviewData } from '../../db/types';
import { addDays, dayKey, startOfDay } from '../../domain/dates';
import { fullHabitDays } from '../../domain/habits';
import { entryRating } from '../../domain/types';
import { fmtDate, fmtNumber } from '../../i18n/format';
import { entryTitle } from './entryModel';
import { attentionCounts, needsAttention } from '../../domain/inventory';
import { monthTotals } from '../../domain/money';
import { fmtMoney } from '../../i18n/format';
import { useInventory } from '../home/data';
import { useFinanceCategories, useTransactions } from '../money/data';
import { Bar } from '../money/parts';

type Kind = 'week' | 'month';

/** The last complete week (by week start) or month before `now`: [from, to). */
export function reviewRange(kind: Kind, now: number, weekStart: 0 | 1): [number, number] {
  if (kind === 'month') {
    const d = new Date(now);
    return [new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime()];
  }
  const today = startOfDay(now);
  const thisWeek = addDays(today, -((new Date(today).getDay() - weekStart + 7) % 7));
  return [addDays(thisWeek, -7), thisWeek];
}

export const reviewId = (kind: Kind, from: number) => (kind === 'week' ? `w-${dayKey(from)}` : `m-${dayKey(from).slice(0, 7)}`);

function StatCard({ value, label, small, later }: { value: string; label: string; small?: boolean; later?: boolean }) {
  return (
    <div className={`min-w-0 flex-1 rounded-[22px] bg-(--in) px-4 py-3.5 ${later ? 'later' : ''}`}>
      <div className={`tnum truncate leading-[1.05] font-extrabold tracking-[-0.035em] ${small ? 'text-[20px]' : 'text-[28px]'}`}>{value}</div>
      <div className="mt-1 text-[14px] font-semibold text-mut">{label}</div>
    </div>
  );
}

/** Journal Review (J11): weekly / monthly numbers, top-rated entries, reflection answers (saved encrypted). */
export function Review() {
  const { t } = useTranslation();
  const now = useNow();
  const { repo } = useReady();
  const toast = useToast();
  const { settings } = useSettings();
  const [kind, setKind] = useState<Kind>('week');
  const [from, to] = reviewRange(kind, now, settings.weekStart ?? 1);
  const id = reviewId(kind, from);
  const cats = useCategories();
  const entries = useEntriesBetween(from, to);
  const tasks = useTasks();
  const habits = useAllHabits();
  const reviews = useReviews();
  const currency = settings.currency || 'IDR';
  const txs = useTransactions(from, to);
  const fcats = useFinanceCategories();
  const inv = useInventory();
  const money = useMemo(() => monthTotals(txs.map((x) => x.data), from, to, currency), [txs, from, to, currency]);
  const byCat = [...money.byCategory].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const invCounts = attentionCounts(needsAttention(inv.ix, now));
  const saved = reviews.find((r) => r.id === id);
  const [well, setWell] = useState('');
  const [change, setChange] = useState('');
  useEffect(() => {
    setWell(saved?.data.answers.wentWell ?? '');
    setChange(saved?.data.answers.change ?? '');
  }, [id, saved?.data.answers.wentWell, saved?.data.answers.change]);

  const stats = useMemo(() => {
    const inR = (x: number | null) => x !== null && x >= from && x < to;
    const relevant = tasks.filter((x) => inR(x.data.dueAt) || inR(x.data.doneAt));
    const done = relevant.filter((x) => inR(x.data.doneAt)).length;
    const days = Math.round((to - from) / 86_400_000);
    const active = habits.filter((h) => !h.data.archivedAt || h.data.archivedAt >= from).map((h) => h.data);
    return { done, total: relevant.length, days, habitDays: fullHabitDays(active, from, Math.min(to, now)) };
  }, [tasks, habits, from, to, now]);

  const highlights = useMemo(
    () =>
      entries
        .map((e) => ({ e, cat: e.data.categoryId ? cats.byId.get(e.data.categoryId) : undefined }))
        .map((x) => ({ ...x, r: entryRating(x.e.data, x.cat?.data) }))
        .filter((x) => x.r !== null && x.r >= 4)
        .sort((a, b) => b.r! - a.r! || b.e.data.timestamp - a.e.data.timestamp)
        .slice(0, 5),
    [entries, cats]
  );

  const save = async () => {
    await repo.put<ReviewData>('reviews', id, { kind, start: from, answers: { wentWell: well.trim(), change: change.trim() } });
    toast({ text: t('capture.saved') });
  };

  const last = addDays(to, -1);
  return (
    <SubPage title={t('journal.review')} back="/journal"
      footer={<Button size="lg" full icon={Check} onClick={() => void save()}>{t('review.save')}</Button>}>
      <Segmented label={t('review.period')} value={kind} onChange={setKind}
        options={[{ value: 'week', label: t('review.weekly') }, { value: 'month', label: t('review.monthly') }]} />
      <div className="tnum my-3.5 text-[15px] font-bold text-mut">
        {kind === 'week' ? t('reminders.range', { a: fmtDate(from, { day: 'numeric', month: 'short' }), b: fmtDate(last, { day: 'numeric', month: 'short' }) }) : fmtDate(from, { month: 'long', year: 'numeric' })}
      </div>
      <div className="flex gap-2.5">
        <StatCard value={`${fmtNumber(stats.done)}/${fmtNumber(stats.total)}`} label={t('review.tasksDone')} />
        <StatCard value={fmtNumber(entries.length)} label={t('review.entries')} />
      </div>
      <div className="mt-2.5 flex gap-2.5">
        <StatCard value={`${fmtNumber(stats.habitDays)}/${fmtNumber(stats.days)}`} label={t('review.habitDays')} />
        <StatCard small value={fmtMoney(money.spent, currency)} label={t('review.spent')} />
      </div>

      <SectionTitle title={t('review.highlights')} />
      {highlights.length ? (
        <Group>
          {highlights.map(({ e, cat }) => (
            <Link key={e.id} to={`/journal/entry/${e.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline">
              <span className="size-3 shrink-0 rounded-full" style={{ background: cat?.data.colour ?? 'var(--mut)' }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{entryTitle(e.data, cat?.data)}</span>
                <span className="tnum mt-px block text-[13px] text-mut">{`${cat?.data.name ?? t('journal.uncategorized')} · ${fmtDate(e.data.timestamp, { weekday: 'short' })}`}</span>
              </span>
              <Star size={18} className="fill-warn text-warn" />
            </Link>
          ))}
        </Group>
      ) : (
        <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('review.noHighlights')}</p>
      )}

      {byCat.length > 0 && (
        <>
          <SectionTitle title={t('review.spending')} />
          <section className="flex flex-col gap-3 rounded-[26px] bg-(--in) p-[18px]">
            {byCat.map(([cid, amount]) => (
              <div key={cid ?? '-'}>
                <div className="mb-1.5 flex text-[15px] font-bold">
                  <span className="min-w-0 flex-1 truncate">{(cid ? fcats.byId.get(cid)?.data.name : undefined) ?? t('money.uncategorized')}</span>
                  <span className="tnum">{fmtMoney(amount, currency)}</span>
                </div>
                <Bar share={money.spent ? amount / money.spent : 0} />
              </div>
            ))}
          </section>
        </>
      )}
      {inv.active.length > 0 && (
        <>
          <SectionTitle title={t('review.inventory')} />
          <Group>
            <Row tall={false} icon={Droplets} title={t('review.expiring')} value={fmtNumber(invCounts.expiring)} to="/home/attention" />
            <Row tall={false} icon={RefreshCw} title={t('review.replacement')} value={fmtNumber(invCounts.replace)} to="/home/attention" />
          </Group>
        </>
      )}

      <SectionTitle title={t('review.reflect')} />
      <div className="flex flex-col gap-2.5">
        <FieldCard label={t('review.wentWell')} tall>
          <textarea rows={3} value={well} onChange={(e) => setWell(e.target.value)} placeholder={t('review.writeAnswer')} className={`${fieldInput} mt-0.5 resize-none leading-[1.35]`} />
        </FieldCard>
        <FieldCard label={t('review.change')}>
          <textarea rows={1} value={change} onChange={(e) => setChange(e.target.value)} placeholder={t('review.writeAnswer')} className={`${fieldInput} mt-0.5 resize-none leading-[1.35] field-sizing-content`} />
        </FieldCard>
      </div>
    </SubPage>
  );
}
