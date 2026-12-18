import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { CalendarCheck, CalendarDays, Check, ChevronRight, CircleSmall, Flame, Repeat1 } from 'lucide-react';
import { useCategories, useEntriesBetween, useEvents, useGoogleEvents, useHabits, useNow, useTasks } from '../app/data';
import { TabPage } from '../app/layout';
import { CARD_MODULE, moduleOn, todayCardsOf, useSettings } from '../app/settings';
import { iconByName } from '../components/iconNames';
import { MoreLink, Stat, tone } from '../components/ui';
import { dayKey, endOfDay, startOfDay } from '../domain/dates';
import { isDone as habitDone, streak } from '../domain/habits';
import { buildDayLog } from '../domain/journal';
import { isOverdue, todayTasks } from '../domain/tasks';
import { fmtDate, fmtDur, fmtMoney, fmtNumber, fmtTime } from '../i18n/format';
import { attentionCounts, daysUntil, needsAttention } from '../domain/inventory';
import { budgetSummary, chargeAmount, monthRange, monthTotals } from '../domain/money';
import { useInventory } from '../features/home/data';
import { itemIcon } from '../features/home/parts';
import { useFinanceCategories, useSubscriptions, useTransactions } from '../features/money/data';
import { Bar, BigNumber } from '../features/money/parts';
import { useCapture } from '../features/capture/CaptureProvider';
import { DaySummary } from '../features/journal/Timeline';
import { useCompleteTask } from '../features/tasks/taskParts';
import { useIsDesktop, useMedia } from './useIsDesktop';
import { Masonry } from '../components/Masonry';
import { TYPE_ICON, useVaultDocs } from '../features/vault/data';
import { dueDocs } from '../domain/vault';
import { catPose } from '../domain/cat';

interface NextItem {
  key: string;
  at: number;
  allDay: boolean;
  title: string;
  kind: 'task' | 'event' | 'gcal' | 'sub' | 'item' | 'vault';
  id: string;
  overdue: boolean;
  /** Shown instead of the time (a charge amount). */
  value?: string;
}

/**
 * Overdue / today's open tasks, today's own and Google events, subscriptions charging within 7 days
 * inventory expiring or due for replacement within 14 days and vault documents expiring within 60 days;
 * overdue first, then soonest.
 */
function useNextUp(now: number): NextItem[] {
  const tasks = useTasks();
  const events = useEvents();
  const gcal = useGoogleEvents();
  const subs = useSubscriptions();
  const inv = useInventory();
  const docs = useVaultDocs();
  const { settings } = useSettings();
  const vault = moduleOn(settings, 'vault');
  return useMemo(() => {
    const from = startOfDay(now), to = endOfDay(now);
    const out: NextItem[] = todayTasks(tasks.map((x) => ({ id: x.id, task: x.data })), now).map((r) => ({
      key: `t${r.id}`, at: r.task.dueAt!, allDay: r.task.allDay, title: r.task.title, kind: 'task', id: r.id, overdue: isOverdue(r.task, now)
    }));
    for (const e of events) if (e.data.startAt >= from && e.data.startAt <= to) out.push({ key: `e${e.id}`, at: e.data.startAt, allDay: e.data.allDay, title: e.data.title, kind: 'event', id: e.id, overdue: false });
    for (const g of gcal) if (g.startAt >= from && g.startAt <= to) out.push({ key: `g${g.id}`, at: g.startAt, allDay: g.allDay, title: g.title, kind: 'gcal', id: g.id, overdue: false });
    for (const s of subs) {
      const d = s.data;
      if (d.status === 'active' && daysUntil(d.nextChargeAt, now) >= 0 && daysUntil(d.nextChargeAt, now) <= 7)
        out.push({ key: `s${s.id}`, at: d.nextChargeAt, allDay: true, title: d.name, kind: 'sub', id: s.id, overdue: false, value: fmtMoney(chargeAmount(d), d.currency) });
    }
    for (const a of needsAttention(inv.ix, now)) {
      const it = inv.itemById.get(a.itemId);
      if (it && a.kind !== 'unused') out.push({ key: `i${a.itemId}`, at: a.at, allDay: true, title: it.data.name, kind: 'item', id: a.itemId, overdue: daysUntil(a.at, now) < 0 });
    }
    if (vault)
      for (const d of dueDocs(docs.list, now))
        out.push({ key: `v${d.id}`, at: d.data.expiresAt!, allDay: true, title: d.data.title, kind: 'vault', id: d.id, overdue: daysUntil(d.data.expiresAt!, now) < 0 });
    return out.sort((a, b) => Number(b.overdue) - Number(a.overdue) || startOfDay(a.at) - startOfDay(b.at) || Number(a.allDay) - Number(b.allDay) || a.at - b.at);
  }, [tasks, events, gcal, subs, inv, docs, vault, now]);
}

/** "1 d" overdue, a time, or nothing for all-day. */
function dueText(t: TFunction, it: NextItem, now: number) {
  if (it.value) return it.value;
  if (it.kind === 'item' || it.kind === 'vault' || (it.kind === 'sub' && !it.overdue)) {
    const d = daysUntil(it.at, now);
    return d === 0 ? t('common.today') : t('dur.d', { d: fmtNumber(Math.abs(d)) });
  }
  if (it.overdue) {
    const days = Math.round((startOfDay(now) - startOfDay(it.at)) / 86_400_000);
    return days >= 1 ? t('dur.d', { d: fmtNumber(days) }) : fmtTime(it.at);
  }
  return it.allDay ? '' : fmtTime(it.at);
}

/** Rows shown before "More" (overdue first, then soonest). */
export const NEXT_UP_ROWS = 5;

function NextUp({ now }: { now: number }) {
  const { t } = useTranslation();
  const capture = useCapture();
  const navigate = useNavigate();
  const items = useNextUp(now);
  const inv = useInventory();
  const docs = useVaultDocs();
  const complete = useCompleteTask();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, NEXT_UP_ROWS);
  const rowBase = 'flex min-h-[60px] items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0';
  return (
    <div>
      <CardHead title={t('today.nextUp')} action={<MoreLink to="/tasks">{t('nav.tasks')}</MoreLink>} />
      {items.length === 0 && <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('today.nothing')}</p>}
      {shown.map((it, i) => {
        const rowCls = `${tone(i)} ${rowBase}`;
        const value = dueText(t, it, now);
        const val = value && <span className={`tnum text-[14px] font-bold whitespace-nowrap ${it.overdue ? 'text-bad' : 'text-mut'}`}>{value}</span>;
        const titleEl = <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{it.title}</span>;
        if (it.kind === 'task')
          return (
            <div key={it.key} className={rowCls}>
              <button type="button" aria-label={t('tasks.markDone')} onClick={() => void complete(it.id)}
                className="-my-2 -mr-2 -ml-2.5 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0 text-mut">
                <CircleSmall size={26} />
              </button>
              <Link to={`/tasks/${it.id}`} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3.5 text-ink no-underline">{titleEl}{val}</Link>
            </div>
          );
        if (it.kind === 'sub' || it.kind === 'item' || it.kind === 'vault') {
          const rec = it.kind === 'item' ? inv.itemById.get(it.id) : undefined;
          const doc = it.kind === 'vault' ? docs.list.find((d) => d.id === it.id) : undefined;
          const SI = rec ? itemIcon(rec.data, rec.data.categoryId ? inv.catById.get(rec.data.categoryId) : undefined) : doc ? TYPE_ICON[doc.data.type] : Repeat1;
          return (
            <Link key={it.key} to={it.kind === 'sub' ? `/money/subs/${it.id}` : it.kind === 'vault' ? `/tools/vault/${it.id}` : `/home/items/${it.id}`} className={rowCls}>
              <span className="flex w-[26px] shrink-0 justify-center text-acc"><SI size={22} /></span>
              {titleEl}
              {val}
            </Link>
          );
        }
        const I = it.kind === 'event' ? CalendarDays : CalendarCheck;
        return (
          <button key={it.key} type="button" className={`${rowCls} w-full bg-transparent p-0 text-left`}
            onClick={() => (it.kind === 'event' ? capture.open({ kind: 'event', editId: it.id }) : navigate(`/journal?view=month&day=${dayKey(it.at)}`))}>
            <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
            {titleEl}
            {val}
          </button>
        );
      })}
      {items.length > NEXT_UP_ROWS && (
        <div className="mt-1 flex justify-end">
          <MoreLink onClick={() => setAll(!all)}>{t(all ? 'common.less' : 'common.more')}</MoreLink>
        </div>
      )}
    </div>
  );
}

/**
 * One heading for every Today card: the section title (21 / 800), an optional value, and either a
 * chevron (the whole heading opens `to`) or an action on the right.
 */
function CardHead({ title, value, to, action }: { title: string; value?: string; to?: string; action?: React.ReactNode }) {
  const body = (
    <>
      <h2 className="m-0 min-w-0 truncate text-[21px] font-extrabold tracking-[-0.02em]">{title}</h2>
      {value && <span className="tnum text-[15px] font-bold text-mut">{value}</span>}
      <span className="flex-1" />
      {to ? <ChevronRight size={22} className="shrink-0 text-mut" /> : action}
    </>
  );
  const cls = 'mb-2 flex min-h-11 items-center gap-2 text-ink no-underline';
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** The frame of a Today card: radius 30, inner-card colour (--bg on the phone sheet, --card on desktop). */
function Card({ children }: { children: React.ReactNode }) {
  return <section className="rounded-[30px] bg-(--in) p-[18px] lg:p-[22px]">{children}</section>;
}

function HabitsStrip({ now }: { now: number }) {
  const { t } = useTranslation();
  const habits = useHabits();
  if (habits.length === 0) return <CardHead title={t('habits.title')} action={<MoreLink to="/habits">{t('habits.new')}</MoreLink>} />;
  return (
    <div>
      <CardHead title={t('habits.title')} to="/habits" />
      <div className="no-scrollbar flex gap-2 overflow-x-auto pt-1">
        {habits.map((h) => {
          const done = habitDone(h.data, now);
          const I = iconByName(h.data.icon ?? 'check');
          return (
            <div key={h.id} className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5">
              <Link to={`/habits/${h.id}`} aria-label={h.data.name}
                className={`flex size-16 items-center justify-center rounded-full no-underline ${done ? 'bg-acc text-onacc' : 'border-2 border-solid border-ln bg-card text-mut'}`}>
                {done ? <Check size={28} /> : <I size={28} />}
              </Link>
              <span className="max-w-full truncate text-[14px] font-bold">{h.data.name}</span>
              <span className="tnum inline-flex items-center gap-[3px] text-[14px] font-bold text-mut"><Flame size={14} />{fmtNumber(streak(h.data, now))}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SpendingCard({ now }: { now: number }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const [from, to] = monthRange(now);
  const txs = useTransactions(from, to);
  const cats = useFinanceCategories();
  const spent = useMemo(() => monthTotals(txs.map((x) => x.data), from, to, currency).spent, [txs, from, to, currency]);
  const { budget } = budgetSummary(settings.budget ?? null, cats.list.map((c) => c.data));
  return (
    <div>
      <CardHead title={t('today.card_spending')} value={fmtDate(now, { month: 'long' })} to="/money" />
      <BigNumber value={fmtMoney(spent, currency)} sub={budget > 0 ? t('money.budgetOf', { amount: fmtMoney(budget, currency) }) : undefined} />
      {budget > 0 && <div className="mt-2.5"><Bar share={spent / budget} tone={spent > budget ? 'bad' : 'acc'} /></div>}
    </div>
  );
}

function AttentionCard({ now }: { now: number }) {
  const { t } = useTranslation();
  const inv = useInventory();
  const c = attentionCounts(needsAttention(inv.ix, now));
  return (
    <div>
      <CardHead title={t('today.card_needsAttention')} to="/home/attention" />
      <div className="grid grid-cols-3 gap-3">
        <Stat value={fmtNumber(c.expiring)} label={t('home.f_expiring')} tone={c.expiring ? 'bad' : undefined} />
        <Stat value={fmtNumber(c.replace)} label={t('home.r_replace')} />
        <Stat value={fmtNumber(c.unused)} label={t('home.unused')} />
      </div>
    </div>
  );
}

function useDayLog(now: number) {
  const entries = useEntriesBetween(startOfDay(now), endOfDay(now));
  return useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), { now }), [entries, now]);
}

function TodaySummary({ now }: { now: number }) {
  const { t } = useTranslation();
  const cats = useCategories();
  const log = useDayLog(now);
  return (
    <div>
      <CardHead title={t('today.card_daySummary')} value={fmtDur(t, log.loggedMinutes)} to="/journal" />
      <DaySummary bare log={log} cats={cats.byId} />
    </div>
  );
}

/** Open tasks for today (with overdue), and how many of today's are done. */
function useTaskCounts(now: number) {
  const tasks = useTasks();
  return useMemo(() => {
    const open = todayTasks(tasks.map((x) => ({ id: x.id, task: x.data })), now);
    const from = startOfDay(now), to = endOfDay(now);
    const doneToday = tasks.filter((x) => x.data.doneAt !== null && x.data.doneAt >= from && x.data.doneAt <= to).length;
    return { open: open.length, overdue: open.filter((r) => isOverdue(r.task, now)).length, doneToday };
  }, [tasks, now]);
}

/** Glance strip under the title: tasks open today, habits done, time logged. Each tile opens its page. */
function Glance({ now, gap }: { now: number; gap?: number }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const tasks = useTaskCounts(now);
  const habits = useHabits();
  const log = useDayLog(now);
  const habitsDone = habits.filter((h) => habitDone(h.data, now)).length;
  const tiles: { key: string; label: string; value: string; sub?: string; bad?: boolean; to: string }[] = [
    { key: 'tasks', label: t('nav.tasks'), value: fmtNumber(tasks.open), sub: tasks.overdue ? t('today.overduePill', { count: tasks.overdue }) : undefined, bad: tasks.overdue > 0, to: '/tasks' }
  ];
  if (habits.length) tiles.push({ key: 'habits', label: t('habits.title'), value: `${fmtNumber(habitsDone)}/${fmtNumber(habits.length)}`, to: '/habits' });
  if (moduleOn(settings, 'journal')) tiles.push({ key: 'logged', label: t('today.glanceLogged'), value: fmtDur(t, log.loggedMinutes), to: '/journal' });
  return (
    <div className={`grid gap-2.5 ${tiles.length === 3 ? 'grid-cols-3' : tiles.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`} style={gap ? { gap } : undefined}>
      {tiles.map((x, i) => (
        <Link key={x.key} to={x.to} className={`${tone(i)} flex min-h-[96px] min-w-0 flex-col justify-between rounded-[26px] bg-(--in) p-4 text-ink no-underline`}>
          <span className="truncate text-[13px] font-bold text-mut">{x.label}</span>
          <span className="tnum truncate text-[28px] leading-none font-extrabold tracking-[-0.03em]">{x.value}</span>
          <span className={`tnum min-h-[18px] truncate text-[13px] font-bold ${x.bad ? 'text-bad' : 'text-mut'}`}>{x.sub ?? ''}</span>
        </Link>
      ))}
    </div>
  );
}

export function Today() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const three = useMedia('(min-width: 1440px)');
  const { settings } = useSettings();
  const counts = useTaskCounts(now);
  const cards = todayCardsOf(settings).filter((c) => c.on && (!CARD_MODULE[c.id] || moduleOn(settings, CARD_MODULE[c.id]!)));
  const render = (id: string) =>
    id === 'nextUp' ? <NextUp now={now} /> : id === 'habits' ? <HabitsStrip now={now} /> : id === 'spending' ? <SpendingCard now={now} /> : id === 'needsAttention' ? <AttentionCard now={now} /> : <TodaySummary now={now} />;
  const subtitle = fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' });
  const cat = catPose(now, counts.open, counts.doneToday);

  if (wide) {
    // Three equal columns on wide screens (the glance tiles line up with them), two below 1440 px;
    // each card goes to the shortest column so the cards spread evenly.
    const cols = Math.min(three ? 3 : 2, Math.max(cards.length, 1));
    return (
      <TabPage title={t('nav.today')} subtitle={subtitle} cat={cat}>
        <div className="flex flex-col gap-6 px-3">
          <Glance now={now} gap={24} />
          <Masonry cols={cols} gap={24} items={cards.map((c) => ({ key: c.id, node: <Card>{render(c.id)}</Card> }))} />
        </div>
      </TabPage>
    );
  }

  return (
    <TabPage title={t('nav.today')} subtitle={subtitle} cat={cat}>
      <div className="flex flex-col gap-3.5">
        <Glance now={now} />
        {cards.map((c) => <Card key={c.id}>{render(c.id)}</Card>)}
      </div>
    </TabPage>
  );
}
