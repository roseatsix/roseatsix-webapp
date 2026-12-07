import type React from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCategories, useEntriesBetween, useNow, useTasks } from '../../app/data';
import { useSettings } from '../../app/settings';
import { useBuddyMood } from '../../app/useBuddyMood';
import { Buddy } from '../../components/Buddy';
import { Segmented } from '../../components/Segmented';
import { Card } from '../../components/ui';
import { addDays, dayKey, endOfDay, fromDayKey, sameDay, startOfDay, weekDays } from '../../domain/dates';
import { buildDayLog } from '../../domain/journal';
import type { JournalCategory } from '../../domain/types';
import type { LocalRecord } from '../../db/types';
import { fmtDate, fmtDur, fmtNumber, fmtPct, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { SearchButton } from '../search/SearchProvider';
import { YearView } from './YearView';
import { useIsDesktop } from '../../screens/useIsDesktop';

export function JournalScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const now = useNow();
  const desktop = useIsDesktop();
  const { settings } = useSettings();
  const day = params.get('day') ? fromDayKey(params.get('day')!) : startOfDay(now);
  const setDay = (d: number) => setParams(sameDay(d, now) ? {} : { day: dayKey(d) }, { replace: true });
  const entries = useEntriesBetween(day, endOfDay(day));
  const cats = useCategories();
  const tasks = useTasks();
  const capture = useCapture();
  const mood = useBuddyMood();
  const isToday = sameDay(day, now);
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), isToday ? { now } : {}), [entries, isToday, now]);
  const taskTitle = (id: string | null) => (id ? tasks.find((x) => x.id === id)?.data.title : undefined);
  const newestId = entries.at(-1)?.id;

  const dayView = (
    <div className="flex min-w-0 flex-col gap-4">
      <WeekStrip day={day} now={now} weekStart={settings.weekStart} onPick={setDay} />
      {log.byCategory.length > 0 && <CategoryBar log={log.byCategory} cats={cats.byId} />}
      <Card large className="rise overflow-hidden" style={{ '--i': 3 }}>
        {log.items.length === 0 && (
          <div className="flex items-center justify-between gap-3 p-4">
            <span className="tabular text-[15px] font-bold text-muted">{t('journal.empty')}</span>
            <button onClick={() => capture.open({ kind: 'journal', timestamp: isToday ? undefined : day + 12 * 3600_000 })}
              className="min-h-11 rounded-full bg-accent px-5 text-[15px] font-bold text-on">{t('journal.log')}</button>
          </div>
        )}
        <ol className="m-0 list-none p-0">
          {log.items.map((it, i) =>
            it.kind === 'gap' ? (
              <li key={`gap-${i}`} className="flex min-h-[52px] items-center gap-3 border-b border-dashed border-line px-4 last:border-b-0">
                <span className="tabular w-12 shrink-0 text-[13px] text-muted">{fmtTime(it.from)}</span>
                <span className="flex-1 text-[14px] font-bold text-muted">
                  {t(it.trailing ? 'journal.sinceLast' : 'journal.notLogged', { dur: fmtDur(t, it.minutes) })}
                </span>
                <button onClick={() => capture.open({ kind: 'journal', timestamp: it.trailing ? undefined : it.to - 60_000 })}
                  className="min-h-11 rounded-full bg-tint px-4 text-[14px] font-bold text-accent">{t('journal.log')}</button>
              </li>
            ) : (
              <li key={it.id} className="border-b border-line last:border-b-0">
                <EntryRow rec={entries.find((e) => e.id === it.id)!} minutes={it.minutes} cat={it.entry.categoryId ? cats.byId.get(it.entry.categoryId) : undefined}
                  taskTitle={taskTitle(it.entry.taskId)} newest={isToday && it.id === newestId} onOpen={() => capture.open({ kind: 'journal', editId: it.id })} />
              </li>
            )
          )}
        </ol>
      </Card>
    </div>
  );

  return (
    <>
      <header className="flex items-end justify-between gap-3 px-1">
        <div className="rise">
          <p className="tabular m-0 text-[13px] font-extrabold tracking-[0.08em] text-accent uppercase">
            {t('journal.kicker', { count: log.entries, dur: fmtDur(t, log.loggedMinutes) })}
          </p>
          <h1 className="m-0 text-[38px] leading-[1.05] font-extrabold tracking-[-0.8px]">{t('journal.title')}</h1>
        </div>
        <div className="flex items-center gap-2">
          {settings.buddy !== 'none' && <Buddy species={settings.buddy} mood={mood} size={52} />}
          <SearchButton />
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={t('journal.view')} value="day" className="min-w-[240px] flex-1 lg:max-w-[360px]"
          onChange={(v) => v === 'year' && navigate('/journal/year')}
          options={[
            { value: 'day', label: t('journal.day') },
            { value: 'month', label: t('journal.month'), disabled: true, badge: t('tasks.phase3') },
            { value: 'year', label: t('journal.year') }
          ]} />
        <Link to="/journal/categories" className="flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-[14px] font-bold no-underline shadow-card">
          {t('journal.categories')}
        </Link>
      </div>
      {desktop ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5">
          {dayView}
          <YearView compact onPickDay={(d) => setDay(d)} />
        </div>
      ) : (
        dayView
      )}
    </>
  );
}

function WeekStrip({ day, now, weekStart, onPick }: { day: number; now: number; weekStart: 0 | 1; onPick: (d: number) => void }) {
  const { t } = useTranslation();
  const days = weekDays(day, weekStart);
  return (
    <div className="rise flex items-center gap-1" style={{ '--i': 1 } as React.CSSProperties}>
      <button aria-label={t('journal.prevWeek')} onClick={() => onPick(addDays(day, -7))} className="flex size-11 shrink-0 items-center justify-center rounded-full text-[22px] text-muted">‹</button>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {days.map((d) => {
          const on = sameDay(d, day);
          const today = sameDay(d, now);
          return (
            <button key={d} aria-pressed={on} aria-label={fmtDate(d)} onClick={() => onPick(d)}
              className={`flex min-h-[58px] flex-col items-center justify-center rounded-[20px] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${on ? '-translate-y-1 bg-accent text-on shadow-card' : 'bg-transparent'}`}>
              <span className={`text-[11px] font-bold uppercase ${on ? '' : 'text-muted'}`}>{fmtDate(d, { weekday: 'narrow' })}</span>
              <span className={`tabular text-[17px] font-extrabold ${today && !on ? 'text-accent' : ''}`}>{fmtNumber(new Date(d).getDate())}</span>
            </button>
          );
        })}
      </div>
      <button aria-label={t('journal.nextWeek')} onClick={() => onPick(addDays(day, 7))} className="flex size-11 shrink-0 items-center justify-center rounded-full text-[22px] text-muted">›</button>
    </div>
  );
}

function CategoryBar({ log, cats }: { log: { categoryId: string | null; minutes: number; share: number }[]; cats: Map<string, LocalRecord<JournalCategory>> }) {
  const { t } = useTranslation();
  const colour = (id: string | null) => (id && cats.get(id) ? `var(--${cats.get(id)!.data.colour})` : 'var(--gcal)');
  const name = (id: string | null) => (id && cats.get(id) ? cats.get(id)!.data.name : t('journal.uncategorized'));
  return (
    <Card large className="rise flex flex-col gap-3 p-4" style={{ '--i': 2 }}>
      <div className="flex h-3 overflow-hidden rounded-full bg-fill" style={{ animation: 'grow 0.9s cubic-bezier(.2,.8,.2,1) both', transformOrigin: 'left' }}>
        {log.map((c) => <span key={c.categoryId ?? 'none'} style={{ width: `${c.share * 100}%`, background: colour(c.categoryId) }} />)}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
        {log.map((c, i) => (
          <li key={c.categoryId ?? 'none'} className="tabular flex items-center gap-1.5 text-[13px] font-bold">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: colour(c.categoryId) }} />
            {name(c.categoryId)} {fmtDur(t, c.minutes)}{i === 0 && <span className="text-muted"> · {fmtPct(c.share)}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function EntryRow({ rec, minutes, cat, taskTitle, newest, onOpen }: {
  rec: LocalRecord<import('../../domain/types').JournalEntry>; minutes: number; cat?: LocalRecord<JournalCategory>; taskTitle?: string; newest: boolean; onOpen: () => void;
}) {
  const { t } = useTranslation();
  const e = rec.data;
  const prompts = cat?.data.prompts ?? [];
  return (
    <button onClick={onOpen} className="flex w-full gap-3 px-4 py-3 text-left">
      <span className="flex w-12 shrink-0 flex-col items-start gap-1.5 pt-0.5">
        <span className="tabular text-[14px] font-bold">{fmtTime(e.timestamp)}</span>
        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: cat ? `var(--${cat.data.colour})` : 'var(--gcal)', animation: newest ? 'pulse 2s ease-out infinite' : undefined }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-x-2 text-[12px] font-extrabold tracking-[0.04em] uppercase" style={{ color: cat ? `var(--${cat.data.colour})` : 'var(--muted)' }}>
          {cat ? cat.data.name : t('journal.uncategorized')}
          {minutes > 0 && <span className="tabular font-bold text-muted normal-case">· {fmtDur(t, minutes)}</span>}
          {e.mood && <span className="tabular font-bold text-muted normal-case">· {t('journal.mood', { n: e.mood })}</span>}
        </span>
        {e.promptAnswers.map((a) => {
          const q = prompts.find((p) => p.id === a.promptId)?.question;
          return (
            <span key={a.promptId} className="text-[15px] leading-snug">
              {q && <span className="text-muted">{q} </span>}{a.answer}
            </span>
          );
        })}
        {e.text && <span className="text-[15px] leading-snug whitespace-pre-wrap">{e.text}</span>}
        {(taskTitle || e.tags.length > 0) && (
          <span className="flex flex-wrap gap-1.5 pt-0.5">
            {taskTitle && <span className="rounded-full bg-tint px-2.5 py-0.5 text-[12px] font-bold text-accent">{t('journal.linkedTask', { title: taskTitle })}</span>}
            {e.tags.map((g) => <span key={g} className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-bold text-muted">#{g}</span>)}
          </span>
        )}
      </span>
    </button>
  );
}
