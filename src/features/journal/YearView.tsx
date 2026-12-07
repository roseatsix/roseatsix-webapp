import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCategories, useEvents, useGoogleEvents, useNow } from '../../app/data';
import type { GEvent } from '../gcal/google';
import { useSettings } from '../../app/settings';
import { Group, GroupRow } from '../../components/Group';
import { BackIcon, ChevronIcon, PlusIcon } from '../../components/Icons';
import { Sheet, SheetBody, SheetHeader } from '../../components/Sheet';
import { hijriLabel, hijriMonthKey, hijriMonthStarts, hijriYearsOf, holidaysIn, toHijri, type HijriStart } from '../../domain/calendar';
import { dayKey, daysInMonth, fromDayKey, startOfDay } from '../../domain/dates';
import { fmtDate, fmtNumber, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';

type Layer = 'events' | 'google' | 'holidays' | 'hijri';

export const chevron = (d: 'l' | 'r') => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d === 'l' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);

/** Year navigation: previous / year / next, with the Hijri years under it (design YearS). */
function YearNav({ year, setYear, small }: { year: number; setYear: (y: number) => void; small?: boolean }) {
  const { t } = useTranslation();
  const btn = `flex items-center justify-center rounded-full bg-fill text-text ${small ? 'size-9' : 'size-10'}`;
  return (
    <div className="flex items-center gap-2">
      <button aria-label={t('year.prev')} onClick={() => setYear(year - 1)} className="flex size-11 items-center justify-center"><span className={btn}>{chevron('l')}</span></button>
      <div className="min-w-[88px] text-center">
        <h1 className={`tabular m-0 leading-[1.1] font-extrabold text-accent ${small ? 'text-[22px]' : 'text-[26px]'}`}>{year}</h1>
        <p className="tabular m-0 text-[11px] text-muted">{t('year.ah', { years: hijriYearsOf(year).join(' – ') })}</p>
      </div>
      <button aria-label={t('year.next')} onClick={() => setYear(year + 1)} className="flex size-11 items-center justify-center"><span className={btn}>{chevron('r')}</span></button>
    </div>
  );
}

/** Legend chips that toggle a calendar layer (year and month views). */
export function LegendChips<L extends string>({ items, layers, setLayers, wrap }: {
  items: { key: L; swatch: string; label: string }[];
  layers: Record<L, boolean>; setLayers: (l: Record<L, boolean>) => void; wrap?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('year.legend')} className={`flex gap-[5px] ${wrap ? 'flex-wrap' : 'justify-center'}`}>
      {items.map(({ key, swatch, label }) => (
        <button key={key} aria-pressed={layers[key]} onClick={() => setLayers({ ...layers, [key]: !layers[key] })}
          className={`flex h-[30px] items-center gap-1.5 rounded-[15px] px-2.5 text-[12px] font-medium ${layers[key] ? 'border border-border bg-card text-text shadow-[0_1px_3px_var(--line)]' : 'border border-transparent text-muted line-through'}`}>
          <span aria-hidden="true" className={`inline-block ${swatch}`} style={{ opacity: layers[key] ? 1 : 0.35 }} />
          {label}
        </button>
      ))}
    </div>
  );
}

export const SWATCH = {
  events: 'size-[9px] rounded-[5px] bg-accent',
  tasks: 'size-[9px] rounded-[5px] bg-study',
  holidays: 'size-[9px] rounded-[3px] bg-hol',
  hijri: 'h-[2.5px] w-3 rounded-[2px] bg-health',
  google: 'size-[9px] rounded-[5px] bg-gcal'
};

/** Imported Google events grouped by local day key. */
export function groupGoogle(list: GEvent[], prefix: string) {
  const m = new Map<string, GEvent[]>();
  for (const g of list) {
    const k = dayKey(g.startAt);
    if (k.startsWith(prefix)) m.set(k, [...(m.get(k) ?? []), g]);
  }
  for (const l of m.values()) l.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startAt - b.startAt);
  return m;
}

/** A read-only Google event row: grey dot, title, time; opens Google Calendar when it has a link. */
export function GoogleRow({ g }: { g: GEvent }) {
  const { t } = useTranslation();
  const inner = (
    <>
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-gcal" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[16px]">{g.title}</span>
        <span className="truncate text-[12px] text-muted">{[t('gcal.legend'), g.location].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="tabular shrink-0 text-[15px] text-muted">{g.allDay ? t('capture.allDay') : fmtTime(g.startAt)}</span>
    </>
  );
  return g.link ? (
    <a href={g.link} target="_blank" rel="noopener noreferrer" aria-label={`${g.title}, ${t('gcal.open')}`} className="flex min-h-[52px] items-center gap-3 px-4 text-text no-underline">
      {inner}<span className="shrink-0 text-muted"><ChevronIcon /></span>
    </a>
  ) : <div className="flex min-h-[52px] items-center gap-3 px-4">{inner}</div>;
}

function Legend({ layers, setLayers, wrap, google }: { layers: Record<Layer, boolean>; setLayers: (l: Record<Layer, boolean>) => void; wrap?: boolean; google: boolean }) {
  const { t } = useTranslation();
  return (
    <LegendChips wrap={wrap} layers={layers} setLayers={setLayers} items={[
      { key: 'events', swatch: SWATCH.events, label: t('year.legendEvents') },
      ...(google ? [{ key: 'google' as const, swatch: SWATCH.google, label: t('gcal.legend') }] : []),
      { key: 'holidays', swatch: SWATCH.holidays, label: t('year.legendHolidays') },
      { key: 'hijri', swatch: SWATCH.hijri, label: t('year.legendHijri') }
    ]} />
  );
}

/**
 * The whole year on one screen (design YearS phone, desktop Journal right card).
 * Red: Sundays and holidays. Green straight underline: first day of a Hijri month. Dots: events by category colour.
 */
export function YearView({ desktop, onOpenDay }: { desktop?: boolean; onOpenDay: (d: number) => void }) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const { settings, update } = useSettings();
  const events = useEvents();
  const cats = useCategories();
  const capture = useCapture();
  const [year, setYear] = useState(new Date(now).getFullYear());
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ events: true, google: true, holidays: true, hijri: true });
  const google = useGoogleEvents();
  const gByDay = useMemo(() => groupGoogle(google, `${year}-`), [google, year]);
  const [picked, setPicked] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const adj = useMemo(() => settings.hijriAdjust ?? {}, [settings.hijriAdjust]);
  const lang = i18n.language === 'id' ? 'id' : 'en';

  const holidays = useMemo(() => holidaysIn(year), [year]);
  const hijri = useMemo(() => new Map(hijriMonthStarts(year, adj).map((h) => [h.day, h])), [year, adj]);
  const evByDay = useMemo(() => {
    const m = new Map<string, typeof events>();
    for (const e of events) {
      const k = dayKey(e.data.startAt);
      if (k.startsWith(`${year}-`)) m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [events, year]);
  const colourOf = (catId: string | null) => (catId && cats.byId.get(catId) ? `var(--${cats.byId.get(catId)!.data.colour})` : 'var(--accent)');
  const weekStart = settings.weekStart;
  const today = new Date(now);
  const todayKey = dayKey(now);

  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setYear((y) => y + (dx < 0 ? 1 : -1));
  };

  const months = (
    <div className={desktop ? 'grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-x-4 gap-y-3.5' : 'grid grid-cols-3 gap-2.5 rounded-card-lg border border-border bg-card p-3'}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={onTouchEnd}>
      {Array.from({ length: 12 }, (_, m) => {
        const lead = (new Date(year, m, 1).getDay() - weekStart + 7) % 7;
        const n = daysInMonth(year, m);
        const current = year === today.getFullYear() && m === today.getMonth();
        return (
          <section key={`${year}-${m}`} aria-label={fmtDate(new Date(year, m, 1), { month: 'long', year: 'numeric' })} className="flex min-w-0 flex-col gap-0.5"
            style={{ animation: `rise .5s cubic-bezier(.2,.8,.2,1) ${0.05 + m * 0.035}s both` }}>
            <Link to={`/journal/month?m=${year}-${String(m + 1).padStart(2, '0')}`} aria-label={`${t('year.monthView')}: ${fmtDate(new Date(year, m, 1), { month: 'long', year: 'numeric' })}`}
              className={`-my-1.5 self-start py-1.5 pr-3 pl-0.5 text-[13px] font-bold no-underline ${current ? 'text-accent' : 'text-text'}`}>{fmtDate(new Date(year, m, 1), { month: 'short' })}</Link>
            <div className="grid grid-cols-7 gap-y-0.5">
              {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
              {Array.from({ length: n }, (_, i) => {
                const t0 = new Date(year, m, i + 1).getTime();
                const k = dayKey(t0);
                const sunday = new Date(t0).getDay() === 0;
                const hol = layers.holidays && ((holidays.get(k)?.length ?? 0) > 0 || sunday);
                const hs = layers.hijri && hijri.has(k);
                const ev = layers.events ? evByDay.get(k) ?? [] : [];
                const gv = layers.google ? gByDay.get(k) ?? [] : [];
                const isToday = k === todayKey;
                const num = isToday
                  ? 'bg-accent font-bold text-on rounded-[8px] animate-[pulse_2s_ease-out_infinite]'
                  : hol ? `text-hol ${sunday && !holidays.get(k)?.length ? 'font-medium' : 'font-bold'}` : 'text-text';
                return (
                  <button key={k} onClick={() => setPicked(k)} aria-label={fmtDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}
                    className={`flex flex-col items-center ${desktop ? 'h-6' : 'h-[19px]'}`}>
                    <span className={`tabular text-center ${desktop ? 'min-w-[17px] text-[12px] leading-[15px]' : 'min-w-[14px] text-[10px] leading-[13px]'} ${num} ${hs ? 'border-b-2 border-health' : ''}`}>{i + 1}</span>
                    <span className={`flex ${desktop ? 'mt-px h-1 gap-0.5' : 'mt-[1.5px] h-[3px] gap-[1.5px]'}`}>
                      {[...ev.map((e) => colourOf(e.data.categoryId)), ...gv.map(() => 'var(--gcal)')].slice(0, 3).map((c, j) => <span key={j} className={`rounded-[2px] ${desktop ? 'size-1' : 'size-[3px]'}`} style={{ background: c }} />)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );

  const sheet = picked && (
    <DaySheet dayK={picked} onClose={() => setPicked(null)} lang={lang}
      holidays={holidays.get(picked) ?? []} events={evByDay.get(picked) ?? []} google={layers.google ? gByDay.get(picked) ?? [] : []} hijriStart={hijri.get(picked)}
      adj={adj} setAdj={(a) => void update({ hijriAdjust: a })} colourOf={colourOf}
      onOpenDay={(d) => { setPicked(null); onOpenDay(d); }} />
  );

  if (desktop) {
    return (
      <section className="flex min-w-0 flex-col gap-3.5 rounded-card-lg border border-border bg-card p-[18px] shadow-[0_6px_18px_var(--shadow)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <YearNav year={year} setYear={setYear} small />
          <Legend layers={layers} setLayers={setLayers} wrap google={google.length > 0} />
        </div>
        {months}
        {sheet}
      </section>
    );
  }
  return (
    <>
      <div className="flex items-center justify-between">
        <Link to="/journal" aria-label={t('common.back')} className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_1px_3px_var(--line)]"><BackIcon /></Link>
        <YearNav year={year} setYear={setYear} />
        <button aria-label={t('year.addEvent')} onClick={() => capture.open({ kind: 'event' })}
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_1px_3px_var(--line)]"><PlusIcon size={20} /></button>
      </div>
      <Legend layers={layers} setLayers={setLayers} google={google.length > 0} />
      {months}
      {sheet}
    </>
  );
}

export function DaySheet({ dayK, onClose, lang, holidays, events, google, hijriStart, adj, setAdj, colourOf, onOpenDay }: {
  dayK: string; onClose: () => void; lang: 'en' | 'id';
  holidays: { name: { en: string; id: string }; kind: string }[];
  events: ReturnType<typeof useEvents>;
  google: GEvent[];
  hijriStart?: HijriStart;
  adj: Record<string, number>; setAdj: (a: Record<string, number>) => void;
  colourOf: (c: string | null) => string; onOpenDay: (d: number) => void;
}) {
  const { t } = useTranslation();
  const capture = useCapture();
  const d = fromDayKey(dayK);
  const h = toHijri(d);
  const hKey = hijriStart ? hijriMonthKey(hijriStart.hijri) : null;
  const shift = hKey ? adj[hKey] ?? 0 : 0;
  const setShift = (v: number) => {
    if (!hKey) return;
    const next = { ...adj };
    if (v === 0) delete next[hKey];
    else next[hKey] = v;
    setAdj(next);
  };
  return (
    <Sheet onClose={onClose} label={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
      <SheetHeader title={fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} cancel={t('common.close')} onCancel={onClose} />
      <SheetBody>
        <p className="tabular m-0 px-1 text-[14px] font-bold text-health">{fmtNumber(h.d)} {hijriLabel(d, lang)}</p>
        {(holidays.length > 0 || events.length > 0 || google.length > 0) && (
          <Group>
            {holidays.map((x, i) => (
              <GroupRow key={`h${i}`} label={<span className="font-bold text-hol">{x.name[lang]}</span>} value={x.kind === 'cuti' ? t('year.cuti') : ''} />
            ))}
            {events.map((e) => (
              <button key={e.id} onClick={() => { onClose(); capture.open({ kind: 'event', editId: e.id }); }} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: colourOf(e.data.categoryId) }} />
                <span className="min-w-0 flex-1 truncate text-[16px]">{e.data.title}</span>
                <span className="tabular shrink-0 text-[15px] text-muted">{e.data.allDay ? t('capture.allDay') : fmtTime(e.data.startAt)}</span><span className="shrink-0 text-muted"><ChevronIcon /></span>
              </button>
            ))}
            {google.map((g) => <GoogleRow key={g.id} g={g} />)}
          </Group>
        )}
        {events.length === 0 && holidays.length === 0 && google.length === 0 && <p className="tabular m-0 px-1 text-[14px] text-muted">{t('year.noEvents')}</p>}
        {hKey && (
          <Group>
            <GroupRow label={t('year.hijriStart')} value={hijriLabel(d, lang)} />
            <div className="grid grid-cols-3 gap-2 p-3">
              {[-1, 0, 1].map((v) => (
                <button key={v} aria-pressed={shift === v} onClick={() => setShift(v)}
                  className={`min-h-11 rounded-full text-[14px] font-bold ${shift === v ? 'bg-accent text-on' : 'bg-fill'}`}>
                  {v === -1 ? t('year.shiftEarlier') : v === 1 ? t('year.shiftLater') : t('year.shiftReset')}
                </button>
              ))}
            </div>
          </Group>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => { onClose(); capture.open({ kind: 'event', day: d }); }} className="min-h-11 rounded-full bg-accent px-4 text-[15px] font-bold text-on">{t('year.addEvent')}</button>
          <button onClick={() => onOpenDay(startOfDay(d))} className="min-h-11 rounded-full bg-fill px-4 text-[15px] font-bold">{t('year.openDay')}</button>
        </div>
      </SheetBody>
    </Sheet>
  );
}

