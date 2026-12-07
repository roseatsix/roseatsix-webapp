import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCategories, useEvents, useGoogleEvents, useNow, useTasks } from '../../app/data';
import { useSettings } from '../../app/settings';
import { ChevronIcon, BackIcon, PlusIcon } from '../../components/Icons';
import { hijriLabel, hijriMonthStarts, holidaysIn, toHijri } from '../../domain/calendar';
import { dayKey, daysInMonth, fromDayKey } from '../../domain/dates';
import { fmtDate, fmtNumber, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { TaskRow } from '../tasks/TaskRow';
import { chevron, GoogleRow, groupGoogle, LegendChips, SWATCH } from './YearView';

type Layer = 'events' | 'google' | 'tasks' | 'holidays' | 'hijri';

const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;

/**
 * Month grid with dots per day (events by category colour, tasks), red Sundays and holidays,
 * green underline on Hijri month starts; the picked day's items listed below (beside, on desktop).
 */
export function MonthView() {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const navigate = useNavigate();
  const capture = useCapture();
  const { settings } = useSettings();
  const events = useEvents();
  const tasks = useTasks();
  const cats = useCategories();
  const [params, setParams] = useSearchParams();
  const lang = i18n.language === 'id' ? 'id' : 'en';
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ events: true, google: true, tasks: true, holidays: true, hijri: true });
  const google = useGoogleEvents();
  const touch = useRef<{ x: number; y: number } | null>(null);

  const todayKey = dayKey(now);
  const mParam = /^\d{4}-\d{2}$/.exec(params.get('m') ?? '')?.[0];
  const [year, month] = mParam ? [Number(mParam.slice(0, 4)), Number(mParam.slice(5)) - 1] : [new Date(now).getFullYear(), new Date(now).getMonth()];
  const picked = params.get('day') && params.get('day')!.startsWith(monthKey(year, month)) ? params.get('day')! : year === new Date(now).getFullYear() && month === new Date(now).getMonth() ? todayKey : `${monthKey(year, month)}-01`;

  const go = (y: number, m: number, day?: string) => {
    const d = new Date(y, m, 1);
    const next = new URLSearchParams();
    next.set('m', monthKey(d.getFullYear(), d.getMonth()));
    if (day) next.set('day', day);
    setParams(next, { replace: true });
  };
  const shift = (n: number) => go(year, month + n);

  const holidays = useMemo(() => holidaysIn(year), [year]);
  const hijri = useMemo(() => new Map(hijriMonthStarts(year, settings.hijriAdjust ?? {}).map((h) => [h.day, h])), [year, settings.hijriAdjust]);
  const prefix = monthKey(year, month);
  const evByDay = useMemo(() => {
    const m = new Map<string, typeof events>();
    for (const e of events) {
      const k = dayKey(e.data.startAt);
      if (k.startsWith(prefix)) m.set(k, [...(m.get(k) ?? []), e]);
    }
    for (const list of m.values()) list.sort((a, b) => Number(b.data.allDay) - Number(a.data.allDay) || a.data.startAt - b.data.startAt);
    return m;
  }, [events, prefix]);
  const tasksByDay = useMemo(() => {
    const m = new Map<string, typeof tasks>();
    for (const r of tasks) {
      if (r.data.dueAt === null) continue;
      const k = dayKey(r.data.dueAt);
      if (k.startsWith(prefix)) m.set(k, [...(m.get(k) ?? []), r]);
    }
    for (const list of m.values()) list.sort((a, b) => Number(a.data.doneAt !== null) - Number(b.data.doneAt !== null) || a.data.dueAt! - b.data.dueAt!);
    return m;
  }, [tasks, prefix]);
  const gByDay = useMemo(() => groupGoogle(google, prefix), [google, prefix]);
  const colourOf = (catId: string | null, fallback = 'var(--accent)') => (catId && cats.byId.get(catId) ? `var(--${cats.byId.get(catId)!.data.colour})` : fallback);

  const first = new Date(year, month, 1).getTime();
  const last = new Date(year, month, daysInMonth(year, month)).getTime();
  const hStart = hijriLabel(first, lang), hEnd = hijriLabel(last, lang);
  const lead = (new Date(year, month, 1).getDay() - settings.weekStart + 7) % 7;
  const weekdays = Array.from({ length: 7 }, (_, i) => fmtDate(new Date(2023, 0, 1 + ((i + settings.weekStart) % 7)), { weekday: 'narrow' }));

  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1);
  };

  const nav = (
    <div className="flex items-center gap-2">
      <button aria-label={t('year.prevMonth')} onClick={() => shift(-1)} className="flex size-11 items-center justify-center"><span className="flex size-10 items-center justify-center rounded-full bg-fill">{chevron('l')}</span></button>
      <div className="min-w-[150px] text-center">
        <h1 className="m-0 text-[24px] leading-[1.1] font-extrabold text-accent">{fmtDate(first, { month: 'long', year: 'numeric' })}</h1>
        <p className="tabular m-0 text-[11px] text-muted">{hStart === hEnd ? hStart : `${hijriLabel(first, lang, false)} – ${hEnd}`}</p>
      </div>
      <button aria-label={t('year.nextMonth')} onClick={() => shift(1)} className="flex size-11 items-center justify-center"><span className="flex size-10 items-center justify-center rounded-full bg-fill">{chevron('r')}</span></button>
    </div>
  );

  const legend = (
    <LegendChips wrap layers={layers} setLayers={setLayers} items={[
      { key: 'events', swatch: SWATCH.events, label: t('year.legendEvents') },
      ...(google.length ? [{ key: 'google' as const, swatch: SWATCH.google, label: t('gcal.legend') }] : []),
      { key: 'tasks', swatch: SWATCH.tasks, label: t('year.legendTasks') },
      { key: 'holidays', swatch: SWATCH.holidays, label: t('year.legendHolidays') },
      { key: 'hijri', swatch: SWATCH.hijri, label: t('year.legendHijri') }
    ]} />
  );

  const grid = (
    <section aria-label={fmtDate(first, { month: 'long', year: 'numeric' })} className="rounded-card-lg border border-border bg-card p-3 shadow-[0_6px_18px_var(--shadow)]"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={onTouchEnd}>
      <div aria-hidden="true" className="grid grid-cols-7 pb-1">
        {weekdays.map((w, i) => <span key={i} className={`text-center text-[12px] font-bold ${(i + settings.weekStart) % 7 === 0 ? 'text-hol' : 'text-muted'}`}>{w}</span>)}
      </div>
      <div key={prefix} className="grid grid-cols-7 gap-y-1" style={{ animation: 'rise .45s cubic-bezier(.2,.8,.2,1) both' }}>
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: daysInMonth(year, month) }, (_, i) => {
          const t0 = new Date(year, month, i + 1).getTime();
          const k = dayKey(t0);
          const sunday = new Date(t0).getDay() === 0;
          const hol = layers.holidays && ((holidays.get(k)?.length ?? 0) > 0 || sunday);
          const hs = layers.hijri && hijri.has(k);
          const dots = [
            ...(layers.events ? (evByDay.get(k) ?? []).map((e) => colourOf(e.data.categoryId)) : []),
            ...(layers.google ? (gByDay.get(k) ?? []).map(() => 'var(--gcal)') : []),
            ...(layers.tasks ? (tasksByDay.get(k) ?? []).filter((r) => r.data.doneAt === null).map(() => 'var(--study)') : [])
          ];
          const isToday = k === todayKey;
          const sel = k === picked;
          return (
            <button key={k} onClick={() => go(year, month, k)} aria-pressed={sel}
              aria-label={`${fmtDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}${dots.length ? `, ${fmtNumber(dots.length)}` : ''}`}
              className={`flex h-[52px] flex-col items-center justify-center gap-1 rounded-[16px] transition-colors duration-300 lg:h-[72px] ${sel && !isToday ? 'bg-tint' : ''}`}>
              <span className={`tabular flex size-[30px] items-center justify-center text-[15px] lg:text-[16px] ${isToday ? 'rounded-[10px] bg-accent font-bold text-on' : hol ? 'font-bold text-hol' : sel ? 'font-bold text-accent' : 'text-text'}`}>
                <span className={hs ? 'border-b-2 border-health' : ''}>{i + 1}</span>
              </span>
              <span className="flex h-1 gap-[3px]">
                {dots.slice(0, 4).map((c, j) => <span key={j} className="size-1 rounded-[2px]" style={{ background: c }} />)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const d = fromDayKey(picked);
  const dayHol = layers.holidays ? holidays.get(picked) ?? [] : [];
  const dayEv = evByDay.get(picked) ?? [];
  const dayTasks = tasksByDay.get(picked) ?? [];
  const dayG = layers.google ? gByDay.get(picked) ?? [] : [];
  const hs = hijri.get(picked);
  const h = toHijri(d);
  const list = (
    <section aria-label={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })} className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="m-0 text-[17px] font-extrabold">{fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        <span className={`tabular text-[13px] font-bold ${hs ? 'text-health' : 'text-muted'}`}>{fmtNumber(h.d)} {hijriLabel(d, lang, false)}</span>
      </div>
      {dayHol.length + dayEv.length + dayG.length + dayTasks.length === 0 ? (
        <p className="m-0 px-1 text-[14px] text-muted">{t('year.nothingDay')}</p>
      ) : (
        <div className="group-rows overflow-hidden rounded-[26px] border border-border bg-card shadow-[0_6px_18px_var(--shadow)]">
          {dayHol.map((x, i) => (
            <div key={`h${i}`} className="flex min-h-[52px] items-center gap-3 px-4">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] bg-hol" />
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-hol">{x.name[lang]}</span>
              {x.kind === 'cuti' && <span className="shrink-0 text-[13px] text-muted">{t('year.cuti')}</span>}
            </div>
          ))}
          {dayEv.map((e) => (
            <button key={e.id} onClick={() => capture.open({ kind: 'event', editId: e.id })} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: colourOf(e.data.categoryId) }} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[16px]">{e.data.title}</span>
                {e.data.location && <span className="truncate text-[12px] text-muted">{e.data.location}</span>}
              </span>
              <span className="tabular shrink-0 text-[15px] text-muted">{e.data.allDay ? t('capture.allDay') : fmtTime(e.data.startAt)}</span>
              <span className="shrink-0 text-muted"><ChevronIcon /></span>
            </button>
          ))}
          {dayG.map((g) => <GoogleRow key={g.id} g={g} />)}
          {dayTasks.map((r) => <TaskRow key={r.id} rec={r} now={now} />)}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => capture.open({ kind: 'event', day: d })} className="min-h-11 rounded-full bg-accent px-4 text-[15px] font-bold text-on">{t('year.addEvent')}</button>
        <button onClick={() => navigate(`/journal?day=${dayKey(d)}`)} className="min-h-11 rounded-full bg-fill px-4 text-[15px] font-bold">{t('year.openDay')}</button>
      </div>
    </section>
  );

  return (
    <>
      <div className="flex items-center justify-between">
        <Link to="/journal" aria-label={t('common.back')} className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_1px_3px_var(--line)]"><BackIcon /></Link>
        {nav}
        <button aria-label={t('year.addEvent')} onClick={() => capture.open({ kind: 'event', day: d })}
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_1px_3px_var(--line)]"><PlusIcon size={20} /></button>
      </div>
      {legend}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {grid}
        {list}
      </div>
    </>
  );
}
