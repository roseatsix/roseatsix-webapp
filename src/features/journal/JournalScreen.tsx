
import { useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCategories, useEntriesBetween, useNow, useTasks } from '../../app/data';
import { useSettings } from '../../app/settings';
import { useBuddyMood } from '../../app/useBuddyMood';
import { Buddy } from '../../components/Buddy';
import { ChevronIcon, ChevronLeftIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { addDays, dayKey, endOfDay, fromDayKey, sameDay, startOfDay, weekDays } from '../../domain/dates';
import { buildDayLog, type DayLog } from '../../domain/journal';
import { isScale, type JournalCategory, type JournalEntry } from '../../domain/types';
import type { LocalRecord } from '../../db/types';
import { fmtDate, fmtDur, fmtNumber, fmtPct, fmtTime } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { YearView } from './YearView';

type Cats = Map<string, LocalRecord<JournalCategory>>;
const rise = (delay: number) => ({ animation: `rise .55s cubic-bezier(.2,.8,.2,1) ${delay}s both` });
const colourOf = (cats: Cats, id: string | null) => (id && cats.get(id) ? `var(--${cats.get(id)!.data.colour})` : 'var(--gcal)');

export function JournalScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const now = useNow();
  const desktop = useIsDesktop();
  const { settings } = useSettings();
  const capture = useCapture();
  // Opened from the journal reminder notification: go straight to logging.
  const logNow = params.get('log') === '1';
  useEffect(() => {
    if (!logNow) return;
    setParams((p) => {
      p.delete('log');
      return p;
    }, { replace: true });
    capture.open({ kind: 'journal' });
  }, [logNow, capture, setParams]);
  const mood = useBuddyMood();
  const cats = useCategories();
  const tasks = useTasks();
  const day = params.get('day') ? fromDayKey(params.get('day')!) : startOfDay(now);
  const setDay = (d: number) => setParams(sameDay(d, now) ? {} : { day: dayKey(d) }, { replace: true });
  const isToday = sameDay(day, now);
  const entries = useEntriesBetween(day, endOfDay(day));
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), isToday ? { now } : {}), [entries, isToday, now]);
  const taskTitle = (id: string | null) => (id ? tasks.find((x) => x.id === id)?.data.title : undefined);
  const logAt = (ts?: number) => capture.open({ kind: 'journal', timestamp: ts ?? (isToday ? undefined : day + 12 * 3600_000) });

  const timeline = (
    <Timeline log={log} entries={entries} cats={cats.byId} isToday={isToday} desktop={desktop} taskTitle={taskTitle}
      onLog={logAt} onOpen={(id) => capture.open({ kind: 'journal', editId: id })} />
  );

  if (desktop) {
    return (
      <>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="m-0 text-[13px] font-bold tracking-[0.06em] text-muted uppercase">{fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1 className="m-0 mt-0.5 text-[34px] font-extrabold">{t('journal.title')}</h1>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/journal/categories" className="flex h-11 items-center rounded-full border border-border bg-card px-4 text-[14px] font-bold no-underline">{t('journal.catsPrompts')}</Link>
            <button onClick={() => logAt()} className="flex h-11 items-center gap-1.5 rounded-full bg-accent px-[18px] text-[14px] font-bold text-on">
              {t('journal.logNow')} <span className="text-[12px] opacity-75">{navigator.platform.startsWith('Mac') ? '⌘J' : 'Ctrl J'}</span>
            </button>
          </div>
        </header>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] items-start gap-[18px]">
          <section className="flex min-w-0 flex-col gap-3.5 rounded-card-lg border border-border bg-card p-[18px] shadow-[0_6px_18px_var(--shadow)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h2 className="m-0 text-[18px] font-extrabold">{isToday ? t('journal.dayTitle') : fmtDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}</h2>
                <button aria-label={t('journal.prevDay')} onClick={() => setDay(addDays(day, -1))} className="flex size-9 items-center justify-center rounded-full text-muted"><ChevronLeftIcon /></button>
                <button aria-label={t('journal.nextDay')} onClick={() => setDay(addDays(day, 1))} className="flex size-9 items-center justify-center rounded-full text-muted"><ChevronIcon /></button>
              </div>
              <span className="tabular text-[13px] text-muted">{t('journal.dayMeta', { count: log.entries, dur: fmtDur(t, log.loggedMinutes) })}</span>
            </div>
            {log.byCategory.length > 0 && <CategoryBar log={log} cats={cats.byId} desktop />}
            {timeline}
          </section>
          <YearView desktop onOpenDay={setDay} />
        </div>
      </>
    );
  }

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[300px]" style={{ background: 'linear-gradient(180deg, var(--sky) 0%, var(--bg) 100%)' }} />
      <header className="relative flex items-center justify-between gap-3.5" style={rise(0)}>
        <div className="flex min-w-0 items-center gap-1.5">
          {settings.buddy !== 'none' && <div className="flex size-[52px] shrink-0 items-center justify-center"><Buddy species={settings.buddy} mood={mood} size={52} /></div>}
          <div className="min-w-0">
            <p className="tabular m-0 truncate text-[12px] font-extrabold tracking-[0.08em] text-accent uppercase">
              {t('journal.kicker', { count: log.entries, dur: fmtDur(t, log.loggedMinutes) })}
            </p>
            <h1 className="m-0 text-[32px] leading-[1.05] font-extrabold tracking-[-0.6px]">{t('journal.title')}</h1>
          </div>
        </div>
        <Segmented surface="card" size="sm" label={t('journal.view')} value="day" className="w-[150px] shrink-0"
          onChange={(v) => v === 'year' && navigate('/journal/year')}
          options={[
            { value: 'day', label: t('journal.day') },
            { value: 'month', label: t('journal.month'), disabled: true },
            { value: 'year', label: t('journal.year') }
          ]} />
      </header>
      <WeekStrip day={day} now={now} weekStart={settings.weekStart} onPick={setDay} />
      {log.byCategory.length > 0 && <CategoryBar log={log} cats={cats.byId} />}
      {timeline}
      <Link to="/journal/categories" className="relative flex min-h-11 items-center justify-center text-[14px] font-bold text-accent no-underline">{t('journal.catsPrompts')}<span className="ml-1.5"><ChevronIcon /></span></Link>
    </>
  );
}

/** Seven days; the chosen day lifts; a bar under each day grows with its entry count (design JournalS). Swipe for other weeks. */
function WeekStrip({ day, now, weekStart, onPick }: { day: number; now: number; weekStart: 0 | 1; onPick: (d: number) => void }) {
  const { t } = useTranslation();
  const days = weekDays(day, weekStart);
  const week = useEntriesBetween(days[0], endOfDay(days[6]));
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of week) m.set(dayKey(e.data.timestamp), (m.get(dayKey(e.data.timestamp)) ?? 0) + 1);
    return m;
  }, [week]);
  const touch = useRef<number | null>(null);
  return (
    <div role="group" aria-label={`${t('journal.prevWeek')} / ${t('journal.nextWeek')}`} className="relative grid grid-cols-7 gap-1 text-center" style={rise(0.06)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const s = touch.current;
        touch.current = null;
        if (s === null) return;
        const dx = e.changedTouches[0].clientX - s;
        if (Math.abs(dx) > 50) onPick(addDays(day, dx < 0 ? 7 : -7));
      }}>
      {days.map((d) => {
        const on = sameDay(d, day);
        const cnt = counts.get(dayKey(d)) ?? 0;
        const sunday = new Date(d).getDay() === 0;
        return (
          <button key={d} aria-pressed={on} aria-label={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onPick(d)}
            className={`flex flex-col items-center gap-0.5 rounded-[20px] py-2 transition-[background-color,transform] duration-300 ${on ? '-translate-y-[3px] bg-accent text-on shadow-[0_8px_18px_var(--shadow)]' : sunday ? 'text-hol' : cnt ? 'text-text' : 'text-muted'}`}>
            <span className="text-[11px] font-bold opacity-80">{fmtDate(d, { weekday: 'short' })}</span>
            <span className={`tabular text-[17px] font-extrabold ${sameDay(d, now) && !on ? 'text-accent' : ''}`}>{fmtNumber(new Date(d).getDate())}</span>
            <span aria-hidden="true" className={`h-1 rounded-[2px] ${on ? 'bg-on' : 'bg-accent'}`} style={{ width: Math.min(18, cnt * 4), opacity: cnt ? 1 : 0 }} />
          </button>
        );
      })}
    </div>
  );
}

function CategoryBar({ log, cats, desktop }: { log: DayLog; cats: Cats; desktop?: boolean }) {
  const { t } = useTranslation();
  const name = (id: string | null) => (id && cats.get(id) ? cats.get(id)!.data.name : t('journal.uncategorized'));
  const bar = (
    <div className={`flex gap-[3px] overflow-hidden ${desktop ? 'h-2.5 rounded-[5px]' : 'h-3 rounded-[6px]'}`} style={{ transformOrigin: 'left', animation: 'grow .9s cubic-bezier(.2,.8,.2,1) .3s both' }}>
      {log.byCategory.map((c) => <span key={c.categoryId ?? 'none'} className={desktop ? 'rounded-[5px]' : 'rounded-[6px]'} style={{ flex: c.minutes || 1, background: colourOf(cats, c.categoryId) }} />)}
      {log.unloggedMinutes > 0 && <span className={`bg-fill ${desktop ? 'rounded-[5px]' : 'rounded-[6px]'}`} style={{ flex: log.unloggedMinutes }} />}
    </div>
  );
  const legend = (
    <div className={`flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-muted ${desktop ? '' : 'font-bold'}`}>
      {log.byCategory.map((c, i) => (
        <span key={c.categoryId ?? 'none'} className="tabular">
          <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full align-[1px]" style={{ background: colourOf(cats, c.categoryId) }} />{name(c.categoryId)} {fmtDur(t, c.minutes)}{(i === 0 || (desktop && i < log.byCategory.length - 1)) && ` · ${fmtPct(c.share)}`}
        </span>
      ))}
    </div>
  );
  if (desktop) return <>{bar}{legend}</>;
  return (
    <div className="relative flex flex-col gap-2.5 rounded-card-lg border border-border bg-card px-4 py-3.5 shadow-[0_10px_26px_var(--shadow)]" style={rise(0.12)}>
      {bar}
      {legend}
    </div>
  );
}

function Timeline({ log, entries, cats, isToday, desktop, taskTitle, onLog, onOpen }: {
  log: DayLog; entries: LocalRecord<JournalEntry>[]; cats: Cats; isToday: boolean; desktop: boolean;
  taskTitle: (id: string | null) => string | undefined; onLog: (ts?: number) => void; onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const lastId = entries.at(-1)?.id;
  if (log.items.length === 0) {
    return (
      <button onClick={() => onLog()} className={`relative flex items-center justify-between gap-3 text-left ${desktop ? '' : 'rounded-[24px] border border-border bg-card px-3.5 py-3 shadow-[0_6px_16px_var(--shadow)]'}`} style={rise(0.2)}>
        <span className="tabular text-[15px] font-bold text-muted">{t('journal.empty')}</span>
        <span className="flex min-h-11 items-center rounded-full bg-accent px-5 text-[15px] font-bold text-on">{t('journal.log')}</span>
      </button>
    );
  }
  return (
    <ol className={`relative m-0 flex list-none flex-col p-0 ${desktop ? 'gap-3' : 'gap-2.5'}`}>
      {log.items.map((it, i) => {
        if (it.kind === 'gap') {
          return (
            <li key={`gap-${i}`} style={rise(0.2 + i * 0.07)}>
              <button onClick={() => onLog(it.trailing ? undefined : it.to - 60_000)} className="flex min-h-11 w-full items-center gap-2.5 px-3.5 text-[13px] font-bold text-muted">
                <span aria-hidden="true" className="flex-1 border-t-2 border-dashed border-border" />
                <span className="tabular">{t(it.trailing ? 'journal.sinceLast' : 'journal.notLogged', { dur: fmtDur(t, it.minutes) })}</span>
                <span aria-hidden="true" className="flex-1 border-t-2 border-dashed border-border" />
              </button>
            </li>
          );
        }
        const e = it.entry;
        const cat = e.categoryId ? cats.get(e.categoryId) : undefined;
        const colour = colourOf(cats, e.categoryId);
        const prompts = cat?.data.prompts ?? [];
        const tt = taskTitle(e.taskId);
        const body = (
          <>
            {e.promptAnswers.map((a) => {
              const pr = prompts.find((p) => p.id === a.promptId);
              const q = pr?.question;
              return (
                <span key={a.promptId} className="text-[15px] leading-[1.4]">
                  {q && <span className="text-muted">{q} </span>}
                  {pr && isScale(pr) ? <span className="tabular font-bold">{t('journal.scaleValue', { n: a.answer })}</span> : a.answer}
                </span>
              );
            })}
            {e.text && <span className="text-[15px] leading-[1.4] whitespace-pre-wrap">{e.text}</span>}
            {(tt || e.tags.length > 0) && (
              <span className="flex flex-wrap gap-1.5 pt-0.5 text-[12px] font-bold text-muted">
                {tt && <span className="text-accent">{t('journal.linkedTask', { title: tt })}</span>}
                {e.tags.map((g) => <span key={g}>#{g}</span>)}
              </span>
            )}
          </>
        );
        const catLine = (
          <span className="text-[11px] font-extrabold tracking-[0.06em] uppercase" style={{ color: cat ? colour : 'var(--muted)' }}>
            {cat ? cat.data.name : t('journal.uncategorized')}
            {it.minutes > 0 && <span className="tabular font-bold tracking-normal text-muted normal-case"> · {fmtDur(t, it.minutes)}</span>}
          </span>
        );
        const dot = <span aria-hidden="true" className="size-3 rounded-full" style={{ background: colour, animation: isToday && it.id === lastId ? 'pulse 2s ease-out infinite' : undefined }} />;
        return (
          <li key={it.id} style={rise(0.2 + i * 0.07)}>
            {desktop ? (
              <button onClick={() => onOpen(it.id)} className="flex w-full gap-3 text-left">
                <span className="tabular w-11 shrink-0 pt-0.5 text-[13px] font-bold text-muted">{fmtTime(e.timestamp)}</span>
                <span className="pt-1">{dot}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">{catLine}{body}</span>
              </button>
            ) : (
              <button onClick={() => onOpen(it.id)} className="flex w-full gap-3 rounded-[24px] border border-border bg-card px-3.5 py-3 text-left shadow-[0_6px_16px_var(--shadow)]">
                <span className="flex w-11 shrink-0 flex-col items-center gap-1">
                  <span className="tabular text-[13px] font-extrabold">{fmtTime(e.timestamp)}</span>
                  {dot}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">{catLine}{body}</span>
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

