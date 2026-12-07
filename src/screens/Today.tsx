import type React from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buddyReact } from '../app/buddyBus';
import { useCategories, useEntriesBetween, useEvents, useNow, useTasks } from '../app/data';
import { useReady } from '../app/session';
import { useSettings } from '../app/settings';
import { useToast } from '../app/toast';
import { useBuddyMood } from '../app/useBuddyMood';
import { Buddy } from '../components/Buddy';
import { DriftingPetals, Garden } from '../components/Garden';
import { ChevronIcon, PenIcon, SearchIcon, SettingsIcon } from '../components/Icons';
import { newId, saveEntry } from '../db/ops';
import { holidaysIn } from '../domain/calendar';
import { addDays, endOfDay, startOfDay } from '../domain/dates';
import { buildDayLog } from '../domain/journal';
import { doneTodayTasks, todayProgress, todayTasks, upcomingTasks } from '../domain/tasks';
import { isScale, type JournalCategory } from '../domain/types';
import type { LocalRecord } from '../db/types';
import { useCapture } from '../features/capture/CaptureProvider';
import { useSearch } from '../features/search/SearchProvider';
import { TaskRow } from '../features/tasks/TaskRow';
import { fmtDate, fmtDay, fmtDur, fmtNumber, fmtTime } from '../i18n/format';
import { useIsDesktop } from './useIsDesktop';

const rise = (d: number): React.CSSProperties => ({ animation: `rise 0.6s cubic-bezier(.2,.8,.2,1) ${d}s both` });
const card = 'rounded-card-lg border border-border bg-card';

export function Today() {
  const { t } = useTranslation();
  const { theme, settings } = useSettings();
  const desktop = useIsDesktop();
  const now = useNow();
  const day = startOfDay(now);
  const mood = useBuddyMood();
  const capture = useCapture();
  const search = useSearch();
  const cats = useCategories();
  const tasks = useTasks();
  const events = useEvents();
  const entries = useEntriesBetween(day, endOfDay(day));

  const rows = useMemo(() => tasks.map((r) => ({ id: r.id, task: r.data })), [tasks]);
  const byId = useMemo(() => new Map(tasks.map((r) => [r.id, r])), [tasks]);
  const p = todayProgress(rows, now);
  const list = [...todayTasks(rows, now), ...doneTodayTasks(rows, now)];
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), { now }), [entries, now]);
  const last = entries.at(-1);
  const lastCat = (last?.data.categoryId ? cats.byId.get(last.data.categoryId) : undefined) ?? cats.active[0];
  const prompt = lastCat ? [...lastCat.data.prompts].sort((a, b) => a.order - b.order).find((x) => !isScale(x))?.question : undefined;
  const coming = useComingUp(now, desktop ? 14 : 7, events, rows);

  const taskList = (dense: boolean) => (
    <>
      {list.length === 0 && <p className="tabular m-0 px-[18px] py-3 text-[15px] font-bold text-muted">{t('today.noTasks')}</p>}
      {list.slice(0, 8).map((r) => <TaskRow key={r.id} rec={byId.get(r.id)!} now={now} dense={dense} />)}
      <div className="flex justify-end px-3.5">
        <Link to="/tasks" className="flex min-h-11 items-center px-1 text-[13px] font-bold text-accent no-underline">{t('today.allTasks')}<span className="ml-1"><ChevronIcon size={12} /></span></Link>
      </div>
    </>
  );

  if (desktop) {
    return (
      <>
        <Garden theme={theme} desktop />
        <header className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="m-0 text-[13px] font-bold tracking-[0.06em] text-muted uppercase">{fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <h1 className="m-0 mt-0.5 text-[34px] font-extrabold">{t('today.title')}</h1>
          </div>
          <button onClick={search.open} className="flex h-11 min-w-0 flex-[0_1_360px] items-center gap-2.5 rounded-full border border-border bg-card px-4 text-left text-[15px] text-muted">
            <SearchIcon />
            <span className="flex-1 truncate">{t('today.searchEverything')}</span>
            <span className="rounded-[8px] bg-fill px-[7px] py-[3px] text-[12px] font-bold">{navigator.platform.startsWith('Mac') ? '⌘K' : 'Ctrl K'}</span>
          </button>
        </header>
        <div className="relative grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-[18px]">
          <div className="flex flex-col gap-[18px]">
            <QuickJournal cats={cats.active} defaultCat={lastCat} prompt={prompt} lastTime={last ? fmtTime(last.data.timestamp) : undefined} />
            <section className={`${card} flex flex-col gap-2.5 px-[18px] py-4 shadow-[0_6px_18px_var(--shadow)]`}>
              <div className="flex items-baseline justify-between">
                <h2 className="m-0 text-[17px] font-extrabold">{t('today.todayLog')}</h2>
                <Link to="/journal" className="text-[13px] font-bold text-accent no-underline">{t('today.openJournalLink')}</Link>
              </div>
              {entries.length === 0 && <p className="tabular m-0 text-[14px] text-muted">{t('journal.empty')}</p>}
              {entries.map((e) => {
                const c = e.data.categoryId ? cats.byId.get(e.data.categoryId) : undefined;
                return (
                  <button key={e.id} onClick={() => capture.open({ kind: 'journal', editId: e.id })} className="flex items-start gap-3 text-left text-[14px]">
                    <span className="tabular w-[42px] shrink-0 font-bold text-muted">{fmtTime(e.data.timestamp)}</span>
                    <span aria-hidden="true" className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: c ? `var(--${c.data.colour})` : 'var(--gcal)' }} />
                    <span className="line-clamp-2 flex-1 leading-[1.4]">{e.data.text || e.data.promptAnswers.map((a) => a.answer).join(' · ')}</span>
                  </button>
                );
              })}
            </section>
          </div>
          <section className={`${card} py-2 shadow-[0_6px_18px_var(--shadow)]`}>
            <div className="flex items-baseline justify-between px-[18px] pt-2 pb-1">
              <h2 className="m-0 text-[17px] font-extrabold">{t('today.tasks')}</h2>
              <span className="tabular text-[13px] text-muted">{t('today.tasksMeta', { n: fmtNumber(p.total), overdue: fmtNumber(p.overdue) })}</span>
            </div>
            {taskList(true)}
          </section>
          <section className={`${card} py-2 shadow-[0_6px_18px_var(--shadow)]`}>
            <div className="px-[18px] pt-2 pb-1"><h2 className="m-0 text-[17px] font-extrabold">{t('today.comingUp14')}</h2></div>
            {coming.length === 0 && <p className="tabular m-0 px-[18px] py-2 text-[14px] text-muted">{t('today.nothing')}</p>}
            {coming.slice(0, 8).map((u) => (
              <div key={u.key} className="flex min-h-[42px] items-center gap-3 px-[18px] text-[14px]">
                <span className="shrink-0 rounded-[10px] px-2 py-0.5 text-[11px] font-extrabold" style={{ color: u.colour, background: 'var(--fill)' }}>{u.kind}</span>
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="tabular shrink-0 text-[13px] font-bold text-muted">{fmtDay(t, u.at, now)}</span>
              </div>
            ))}
          </section>
        </div>
      </>
    );
  }

  return (
    <>
      <Garden theme={theme} desktop={false} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[330px]" style={{ background: 'linear-gradient(180deg, var(--sky) 0%, var(--bg) 100%)' }} />
      <DriftingPetals theme={theme} />
      <header className="relative flex h-[128px] items-start justify-between">
        <div className="pt-2" style={rise(0)}>
          <p className="m-0 text-[13px] font-extrabold tracking-[0.08em] text-accent uppercase">{fmtDate(now, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
          <h1 className="m-0 text-[44px] leading-[1.05] font-extrabold tracking-[-1px]">{t('today.title')}</h1>
          <div className="mt-2.5 flex gap-1.5">
            <span className="tabular rounded-[14px] bg-accent px-[11px] py-[5px] text-[12px] font-extrabold text-on">{t('today.left', { count: p.total - p.done })}</span>
            {p.overdue > 0 && <span className="tabular rounded-[14px] border border-border bg-card px-[11px] py-[5px] text-[12px] font-extrabold text-hol">{t('today.overduePill', { count: p.overdue })}</span>}
          </div>
        </div>
        <div className="flex items-start">
          {settings.buddy !== 'none' && (
            <div className="relative flex h-[128px] w-[132px] items-center justify-center">
              <div aria-hidden="true" className="absolute inset-2 rounded-full" style={{ background: 'radial-gradient(circle, var(--tint) 0%, transparent 70%)' }} />
              <div className="relative"><Buddy species={settings.buddy} mood={mood} size={120} /></div>
            </div>
          )}
          <Link to="/settings" aria-label={t('nav.settings')} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-accent shadow-[0_2px_8px_var(--shadow)]">
            <SettingsIcon />
          </Link>
        </div>
      </header>

      <button onClick={() => capture.open({ kind: 'journal' })}
        className="relative flex items-center gap-3.5 overflow-hidden rounded-[30px] p-[18px] text-left text-on shadow-[0_14px_30px_var(--shadow)]"
        style={{ background: 'linear-gradient(135deg, var(--accent), var(--p1))', ...rise(0.08) }}>
        <span aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.22) 50%, transparent 70%)', backgroundSize: '200% 100%', animation: 'shimmer 4s ease-in-out infinite' }} />
        <span className="relative flex flex-1 flex-col gap-1">
          <span className="text-[11px] font-extrabold tracking-[0.1em] uppercase opacity-85">{last ? t('today.journalLast', { time: fmtTime(last.data.timestamp) }) : t('today.journalTagNone')}</span>
          <span className="text-[19px] leading-[1.25] font-extrabold">{prompt ?? t('today.firstPrompt')}</span>
        </span>
        <span className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-white/25"><PenIcon /></span>
      </button>

      <section className={`relative rounded-[30px] border border-border bg-card py-2 shadow-[0_10px_26px_var(--shadow)] backdrop-blur-[16px]`} style={rise(0.16)}>
        <div className="flex items-center justify-between px-[18px] pt-2 pb-1">
          <h2 className="m-0 text-[19px] font-extrabold">{t('today.tasks')}</h2>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-16 overflow-hidden rounded-[3px] bg-fill">
              <div className="h-full origin-left rounded-[3px] bg-accent transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]" style={{ transform: `scaleX(${p.total ? p.done / p.total : 0})` }} />
            </div>
            <span className="tabular text-[13px] font-extrabold text-muted">{fmtNumber(p.done)}/{fmtNumber(p.total)}</span>
          </div>
        </div>
        {taskList(false)}
      </section>

      <div className="relative grid grid-cols-2 gap-3" style={rise(0.24)}>
        <Link to="/journal" className="flex flex-col gap-0.5 rounded-[26px] border border-border bg-card px-4 py-3.5 no-underline shadow-[0_8px_20px_var(--shadow)]">
          <span className="text-[12px] font-extrabold text-muted">{t('today.loggedToday')}</span>
          <span className="tabular text-[21px] font-extrabold">{fmtDur(t, log.loggedMinutes)}</span>
          <span className="tabular truncate text-[13px] text-muted">{t('today.loggedSub', { count: log.entries, dur: fmtDur(t, log.unloggedMinutes) })}</span>
        </Link>
        <Link to="/journal/year" className="flex flex-col gap-0.5 rounded-[26px] border border-border bg-card px-4 py-3.5 no-underline shadow-[0_8px_20px_var(--shadow)]">
          <span className="text-[12px] font-extrabold text-muted">{t('today.comingUp7')}</span>
          <span className="tabular text-[21px] font-extrabold">{t('today.items', { count: coming.length })}</span>
          <span className="truncate text-[13px] text-muted">{coming[0] ? `${coming[0].name} · ${fmtDay(t, coming[0].at, now)}` : t('today.nothing')}</span>
        </Link>
      </div>
    </>
  );
}

/** Desktop Main: type the answer to the prompt and press Enter to log it. */
function QuickJournal({ cats, defaultCat, prompt, lastTime }: { cats: LocalRecord<JournalCategory>[]; defaultCat?: LocalRecord<JournalCategory>; prompt?: string; lastTime?: string }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const [catId, setCatId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const cat = cats.find((c) => c.id === (catId ?? defaultCat?.id));
  const q = cat ? [...cat.data.prompts].sort((a, b) => a.order - b.order).find((x) => !isScale(x)) : undefined;
  const submit = async () => {
    const v = text.trim();
    if (!v) return;
    await saveEntry(repo, {
      timestamp: Date.now(), categoryId: cat?.id ?? null,
      text: q ? '' : v, promptAnswers: q ? [{ promptId: q.id, answer: v }] : [],
      mood: null, taskId: null, tags: [], links: []
    }, newId());
    setText('');
    buddyReact('wink');
    toast({ text: t('capture.saved') }, 2000);
  };
  return (
    <section className={`${card} flex flex-col gap-3 p-[18px] shadow-[0_6px_18px_var(--shadow)]`}>
      <span className="text-[11px] font-extrabold tracking-[0.08em] text-accent uppercase">{lastTime ? t('today.journalLastEntry', { time: lastTime }) : t('today.journalTagNone')}</span>
      <label className="flex flex-col gap-1.5">
        <span className="text-[18px] font-extrabold">{q?.question ?? prompt ?? t('today.firstPrompt')}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('today.typeEnter')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}
          className="h-11 rounded-[14px] border border-border bg-fill px-3.5 text-[15px] text-text outline-accent" />
      </label>
      <div className="flex flex-wrap gap-2">
        {cats.map((c) => {
          const on = c.id === cat?.id;
          return (
            <button key={c.id} aria-pressed={on} onClick={() => setCatId(c.id)}
              className={`h-8 rounded-2xl px-3.5 text-[13px] ${on ? 'bg-accent font-bold text-on' : 'bg-fill font-semibold text-text'}`}>{c.data.name}</button>
          );
        })}
      </div>
    </section>
  );
}

interface Coming { key: string; kind: string; name: string; at: number; colour: string }

/** Events, dated tasks and holidays in the next `days` days, soonest first. */
function useComingUp(now: number, days: number, events: ReturnType<typeof useEvents>, rows: { id: string; task: import('../domain/types').Task }[]): Coming[] {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const from = startOfDay(now), to = endOfDay(addDays(from, days - 1));
    const out: Coming[] = [];
    for (const e of events) if (e.data.startAt >= from && e.data.startAt <= to) out.push({ key: `e${e.id}`, kind: t('today.kindEvent'), name: e.data.title, at: e.data.startAt, colour: 'var(--accent)' });
    for (const r of upcomingTasks(rows, now)) if (r.task.dueAt !== null && r.task.dueAt <= to) out.push({ key: `t${r.id}`, kind: t('today.kindTask'), name: r.task.title, at: r.task.dueAt, colour: 'var(--study)' });
    const lang = i18n.language === 'id' ? 'id' : 'en';
    for (const y of new Set([new Date(from).getFullYear(), new Date(to).getFullYear()])) {
      for (const [k, list] of holidaysIn(y)) {
        const at = new Date(`${k}T00:00`).getTime();
        if (at >= from && at <= to) list.forEach((h, i) => out.push({ key: `h${k}${i}`, kind: t('today.kindHoliday'), name: h.name[lang], at, colour: 'var(--hol)' }));
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }, [now, days, events, rows, t, i18n.language]);
}

