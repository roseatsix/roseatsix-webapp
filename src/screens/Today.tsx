import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { CalendarCheck, CalendarDays, Check, ChevronRight, CircleSmall, Flame } from 'lucide-react';
import { useCategories, useEntriesBetween, useEvents, useGoogleEvents, useHabits, useNow, useTasks } from '../app/data';
import { TabPage } from '../app/layout';
import { todayCardsOf, useSettings } from '../app/settings';
import { iconByName } from '../components/iconNames';
import { MoreLink, SectionTitle } from '../components/ui';
import { dayKey, endOfDay, startOfDay } from '../domain/dates';
import { isDone as habitDone, streak } from '../domain/habits';
import { buildDayLog } from '../domain/journal';
import { isOverdue, todayTasks } from '../domain/tasks';
import { fmtDate, fmtNumber, fmtTime } from '../i18n/format';
import { useCapture } from '../features/capture/CaptureProvider';
import { DaySummary } from '../features/journal/Timeline';
import { useCompleteTask } from '../features/tasks/taskParts';
import { useIsDesktop } from './useIsDesktop';

interface NextItem {
  key: string;
  at: number;
  allDay: boolean;
  title: string;
  kind: 'task' | 'event' | 'gcal';
  id: string;
  overdue: boolean;
}

/** Overdue / today's open tasks plus today's own and Google events, soonest first. */
function useNextUp(now: number): NextItem[] {
  const tasks = useTasks();
  const events = useEvents();
  const gcal = useGoogleEvents();
  return useMemo(() => {
    const from = startOfDay(now), to = endOfDay(now);
    const out: NextItem[] = todayTasks(tasks.map((x) => ({ id: x.id, task: x.data })), now).map((r) => ({
      key: `t${r.id}`, at: r.task.dueAt!, allDay: r.task.allDay, title: r.task.title, kind: 'task', id: r.id, overdue: isOverdue(r.task, now)
    }));
    for (const e of events) if (e.data.startAt >= from && e.data.startAt <= to) out.push({ key: `e${e.id}`, at: e.data.startAt, allDay: e.data.allDay, title: e.data.title, kind: 'event', id: e.id, overdue: false });
    for (const g of gcal) if (g.startAt >= from && g.startAt <= to) out.push({ key: `g${g.id}`, at: g.startAt, allDay: g.allDay, title: g.title, kind: 'gcal', id: g.id, overdue: false });
    return out.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.at - b.at);
  }, [tasks, events, gcal, now]);
}

/** "1 d" overdue, a time, or nothing for all-day. */
function dueText(t: TFunction, it: NextItem, now: number) {
  if (it.overdue) {
    const days = Math.round((startOfDay(now) - startOfDay(it.at)) / 86_400_000);
    return days >= 1 ? t('dur.d', { d: fmtNumber(days) }) : fmtTime(it.at);
  }
  return it.allDay ? '' : fmtTime(it.at);
}

function NextUp({ now }: { now: number }) {
  const { t } = useTranslation();
  const capture = useCapture();
  const navigate = useNavigate();
  const items = useNextUp(now);
  const complete = useCompleteTask();
  const rowCls = 'flex min-h-[60px] items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0';
  return (
    <div>
      <SectionTitle first title={t('today.nextUp')} action={<MoreLink to="/tasks">{t('nav.tasks')}</MoreLink>} />
      {items.length === 0 && <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('today.nothing')}</p>}
      {items.map((it) => {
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
        const I = it.kind === 'event' ? CalendarDays : CalendarCheck;
        return (
          <button key={it.key} type="button" className={`${rowCls} w-full bg-transparent p-0 text-left`}
            onClick={() => (it.kind === 'event' ? capture.open({ kind: 'event', editId: it.id }) : navigate(`/journal/month?day=${dayKey(it.at)}`))}>
            <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
            {titleEl}
            {val}
          </button>
        );
      })}
    </div>
  );
}

function HabitsStrip({ now }: { now: number }) {
  const { t } = useTranslation();
  const habits = useHabits();
  if (habits.length === 0)
    return (
      <div>
        <SectionTitle first title={t('habits.title')} action={<MoreLink to="/habits">{t('habits.new')}</MoreLink>} />
      </div>
    );
  return (
    <div>
      <Link to="/habits" className="mb-0.5 flex items-center gap-1.5 text-ink no-underline">
        <h2 className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.02em]">{t('habits.title')}</h2>
        <ChevronRight size={22} className="text-mut" />
      </Link>
      <div className="h-3.5" />
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {habits.map((h) => {
          const done = habitDone(h.data, now);
          const I = iconByName(h.data.icon ?? 'check');
          return (
            <div key={h.id} className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5">
              <Link to={`/habits/${h.id}`} aria-label={h.data.name}
                className={`flex size-16 items-center justify-center rounded-full no-underline ${done ? 'bg-acc text-onacc' : 'border-2 border-solid border-ln bg-(--sf) text-mut'}`}>
                {done ? <Check size={28} /> : <I size={28} />}
              </Link>
              <span className="max-w-full truncate text-[14px] font-bold">{h.data.name}</span>
              <span className="tnum inline-flex items-center gap-[3px] text-[13px] font-bold text-mut"><Flame size={14} />{fmtNumber(streak(h.data, now))}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TodaySummary({ now }: { now: number }) {
  const cats = useCategories();
  const entries = useEntriesBetween(startOfDay(now), endOfDay(now));
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), { now }), [entries, now]);
  return <DaySummary first log={log} cats={cats.byId} />;
}

export function Today() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const { settings } = useSettings();
  const cards = todayCardsOf(settings).filter((c) => c.on && (c.id === 'nextUp' || c.id === 'habits' || c.id === 'daySummary'));
  const render = (id: string) => (id === 'nextUp' ? <NextUp now={now} /> : id === 'habits' ? <HabitsStrip now={now} /> : <TodaySummary now={now} />);
  const subtitle = fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' });

  if (wide) {
    const [first, ...rest] = cards;
    return (
      <TabPage title={t('nav.today')} subtitle={subtitle}>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-6 px-3">
          {first && <section className="rounded-[30px] bg-card p-[22px]">{render(first.id)}</section>}
          <div className="flex flex-col gap-6">
            {rest.map((c) => <section key={c.id} className="rounded-[30px] bg-card p-[22px]">{render(c.id)}</section>)}
          </div>
        </div>
      </TabPage>
    );
  }

  return (
    <TabPage title={t('nav.today')} subtitle={subtitle}>
      <div className="flex flex-col gap-6">
        {cards.map((c) => <div key={c.id}>{render(c.id)}</div>)}
      </div>
    </TabPage>
  );
}
