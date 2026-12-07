import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCategories, useEntriesBetween, useEvents, useNow, useTasks } from '../app/data';
import { useSettings } from '../app/settings';
import { useBuddyMood } from '../app/useBuddyMood';
import { Buddy } from '../components/Buddy';
import { DriftingPetals, Garden } from '../components/Garden';
import { SettingsIcon } from '../components/Icons';
import { Card, Stat } from '../components/ui';
import { addDays, endOfDay, startOfDay } from '../domain/dates';
import { buildDayLog } from '../domain/journal';
import { todayProgress, todayTasks, upcomingTasks } from '../domain/tasks';
import { useCapture } from '../features/capture/CaptureProvider';
import { SearchButton } from '../features/search/SearchProvider';
import { TaskRow } from '../features/tasks/TaskRow';
import { fmtDate, fmtDur, fmtNumber, fmtTime } from '../i18n/format';
import { useIsDesktop } from './useIsDesktop';

export function Today() {
  const { t } = useTranslation();
  const { theme, settings } = useSettings();
  const desktop = useIsDesktop();
  const now = useNow();
  const day = startOfDay(now);
  const mood = useBuddyMood();
  const capture = useCapture();
  const cats = useCategories();
  const tasks = useTasks();
  const events = useEvents();
  const entries = useEntriesBetween(day, endOfDay(day));

  const rows = useMemo(() => tasks.map((r) => ({ id: r.id, task: r.data })), [tasks]);
  const byId = useMemo(() => new Map(tasks.map((r) => [r.id, r])), [tasks]);
  const p = todayProgress(rows, now);
  const todays = todayTasks(rows, now);
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), { now }), [entries, now]);
  const last = entries.at(-1);
  const lastCat = last?.data.categoryId ? cats.byId.get(last.data.categoryId) : cats.active[0];
  const prompt = lastCat ? [...lastCat.data.prompts].sort((a, b) => a.order - b.order)[0]?.question : undefined;
  const weekEnd = endOfDay(addDays(day, 6));
  const nextEvents = events.filter((e) => e.data.startAt >= day && e.data.startAt <= weekEnd).length;
  const nextTasks = upcomingTasks(rows, now).filter((r) => r.task.dueAt !== null && r.task.dueAt <= weekEnd).length;
  const colour = (id: string | null) => (id && cats.byId.get(id) ? `var(--${cats.byId.get(id)!.data.colour})` : 'var(--gcal)');

  return (
    <>
      <Garden theme={theme} desktop={desktop} />
      {/* Sky wash + drifting petals behind the header (design/mobile/Spark) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[330px]" style={{ background: 'linear-gradient(180deg, var(--sky) 0%, var(--bg) 100%)' }} />
      <DriftingPetals theme={theme} />
      <header className="relative flex min-h-[128px] items-start justify-between gap-3">
        <div className="rise pt-2">
          <p className="m-0 text-[13px] font-extrabold tracking-[0.08em] text-accent uppercase">
            {fmtDate(now, desktop ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
          <h1 className="m-0 text-[44px] leading-[1.05] font-extrabold tracking-[-1px]">{t('today.title')}</h1>
        </div>
        <div className="flex items-start gap-2">
          {settings.buddy !== 'none' && (
            <div className="relative flex h-[128px] w-[132px] items-center justify-center">
              <div aria-hidden="true" className="absolute inset-2 rounded-full" style={{ background: 'radial-gradient(circle, var(--tint) 0%, transparent 70%)' }} />
              <div className="relative"><Buddy species={settings.buddy} mood={mood} size={120} /></div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <SearchButton />
            <Link to="/settings" aria-label={t('nav.settings')} className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-accent shadow-card lg:hidden">
              <SettingsIcon />
            </Link>
          </div>
        </div>
      </header>
      <div className="relative grid grid-cols-1 items-start gap-3 lg:grid-cols-3 lg:gap-5">
        {/* Journal prompt */}
        <Card large className="rise flex flex-col gap-3 p-4" style={{ '--i': 1 }}>
          <p className="m-0 px-1 text-[12px] font-extrabold tracking-[0.04em] uppercase" style={{ color: lastCat ? `var(--${lastCat.data.colour})` : 'var(--accent)' }}>
            {last && lastCat ? t('today.journalTag', { cat: lastCat.data.name, time: fmtTime(last.data.timestamp) }) : t('today.journalTagNone')}
          </p>
          <p className="m-0 px-1 text-[22px] leading-tight font-extrabold">{prompt ?? t('today.firstPrompt')}</p>
          <button onClick={() => capture.open({ kind: 'journal' })} className="min-h-11 self-start rounded-full bg-accent px-5 text-[15px] font-bold text-on">{t('today.write')}</button>
        </Card>

        {/* Tasks */}
        <Card large className="rise overflow-hidden lg:row-span-2" style={{ '--i': 2 }}>
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
            <h2 className="m-0 text-[18px] font-extrabold">{t('today.tasks')}</h2>
            <div className="flex gap-1.5">
              {p.overdue > 0 && <span className="tabular rounded-full bg-fill px-2.5 py-1 text-[12px] font-bold text-hol">{t('today.overduePill', { count: p.overdue })}</span>}
              {p.total > 0 && <span className="tabular rounded-full bg-tint px-2.5 py-1 text-[12px] font-bold text-accent">{t('today.progressPill', { done: fmtNumber(p.done), total: fmtNumber(p.total) })}</span>}
            </div>
          </div>
          {p.total > 0 && (
            <div className="mx-4 mb-1 h-2 overflow-hidden rounded-full bg-fill">
              <div className="h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]" style={{ transform: `scaleX(${p.done / p.total})` }} />
            </div>
          )}
          {todays.length === 0 && <p className="tabular m-0 px-4 py-3 text-[15px] font-bold text-muted">{t('today.noTasks')}</p>}
          {todays.slice(0, 7).map((r) => (
            <TaskRow key={r.id} rec={byId.get(r.id)!} now={now} showDay={false} cat={r.task.categoryId ? cats.byId.get(r.task.categoryId) : undefined} />
          ))}
          <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5">
            <button onClick={() => capture.open({ kind: 'task', dueAt: now })} className="min-h-11 rounded-full px-3 text-[15px] font-bold text-accent">+ {t('capture.task')}</button>
            <Link to="/tasks" className="flex min-h-11 items-center rounded-full px-3 text-[15px] font-bold text-accent no-underline">{t('today.allTasks')} ›</Link>
          </div>
        </Card>

        {/* Day log */}
        <Card large className="rise flex flex-col gap-3 p-4" style={{ '--i': 3 }}>
          <div className="flex items-baseline justify-between px-1">
            <h2 className="m-0 text-[18px] font-extrabold">{t('today.dayLog')}</h2>
            <Link to="/journal" className="flex min-h-11 items-center px-1 text-[15px] font-bold text-accent no-underline">{t('today.openJournal')} ›</Link>
          </div>
          <div className="grid grid-cols-3 gap-3 px-1">
            <Stat value={fmtNumber(log.entries)} label={t('today.entries')} />
            <Stat value={fmtDur(t, log.loggedMinutes)} label={t('today.logged')} />
            <Stat value={fmtDur(t, log.unloggedMinutes)} label={t('today.notLogged')} />
          </div>
          {log.byCategory.length > 0 && (
            <div className="flex h-3 overflow-hidden rounded-full bg-fill" style={{ animation: 'grow 0.9s cubic-bezier(.2,.8,.2,1) both', transformOrigin: 'left' }}>
              {log.byCategory.map((c) => <span key={c.categoryId ?? 'none'} style={{ width: `${c.share * 100}%`, background: colour(c.categoryId) }} />)}
            </div>
          )}
        </Card>

        {/* Next 7 days */}
        <Card large className="rise flex flex-col gap-3 p-4" style={{ '--i': 4 }}>
          <div className="flex items-baseline justify-between px-1">
            <h2 className="m-0 text-[18px] font-extrabold">{t('today.next7')}</h2>
            <Link to="/journal/year" className="flex min-h-11 items-center px-1 text-[15px] font-bold text-accent no-underline">{t('year.title')} ›</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 px-1">
            <Stat value={fmtNumber(nextEvents)} label={t('today.events')} />
            <Stat value={fmtNumber(nextTasks)} label={t('today.tasksDue')} />
          </div>
        </Card>
      </div>
    </>
  );
}
