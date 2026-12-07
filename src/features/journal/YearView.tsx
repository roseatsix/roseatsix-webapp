import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories, useEvents, useNow } from '../../app/data';
import { useSettings } from '../../app/settings';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Card } from '../../components/ui';
import { hijriLabel, hijriMonthKey, hijriMonthStarts, hijriYearsOf, holidaysIn, holidayYears, toHijri } from '../../domain/calendar';
import { dayKey, daysInMonth, fromDayKey, startOfDay } from '../../domain/dates';
import { fmtDate, fmtNumber, fmtTime, intlLocale } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';

type Layer = 'events' | 'holidays' | 'hijri';

export function YearView({ compact, onPickDay }: { compact?: boolean; onPickDay?: (d: number) => void }) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const { settings, update } = useSettings();
  const events = useEvents();
  const cats = useCategories();
  const capture = useCapture();
  const [year, setYear] = useState(new Date(now).getFullYear());
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ events: true, holidays: true, hijri: true });
  const [picked, setPicked] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const adj = settings.hijriAdjust ?? {};
  const lang = i18n.language === 'id' ? 'id' : 'en';

  const holidays = useMemo(() => holidaysIn(year), [year]);
  const adjKey = JSON.stringify(adj);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- adjKey stands for adj
  const hijri = useMemo(() => new Map(hijriMonthStarts(year, adj).map((h) => [h.day, h])), [year, adjKey]);
  const evByDay = useMemo(() => {
    const m = new Map<string, typeof events>();
    for (const e of events) {
      const k = dayKey(e.data.startAt);
      if (k.startsWith(`${year}-`)) m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [events, year]);
  const colourOf = (catId: string | null) => (catId && cats.byId.get(catId) ? `var(--${cats.byId.get(catId)!.data.colour})` : 'var(--accent)');
  const hYears = hijriYearsOf(year);
  const weekStart = settings.weekStart;
  const dows = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(intlLocale(), { weekday: 'narrow' }).format(new Date(2026, 1, 1 + ((i + weekStart) % 7))));
  const todayKey = dayKey(now);
  const noData = !holidayYears().includes(year);

  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setYear((y) => y + (dx < 0 ? 1 : -1));
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button aria-label={t('year.prev')} onClick={() => setYear(year - 1)} className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-[22px] shadow-card">‹</button>
        <div className="text-center">
          <h2 className="tabular m-0 text-[28px] leading-tight font-extrabold">{year}</h2>
          <p className="tabular m-0 text-[12px] font-bold text-health">{hYears.join('–')} H</p>
        </div>
        <div className="flex gap-2">
          <button aria-label={t('year.next')} onClick={() => setYear(year + 1)} className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-[22px] shadow-card">›</button>
          {!compact && (
            <button aria-label={t('year.addEvent')} onClick={() => capture.open({ kind: 'event' })} className="flex size-11 items-center justify-center rounded-full bg-accent text-[24px] font-bold text-on shadow-card">+</button>
          )}
        </div>
      </div>
      <div role="group" aria-label={t('year.legend')} className="flex flex-wrap gap-2">
        {(['events', 'holidays', 'hijri'] as Layer[]).map((l) => (
          <button key={l} aria-pressed={layers[l]} onClick={() => setLayers({ ...layers, [l]: !layers[l] })}
            className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold ${layers[l] ? 'border-border bg-card' : 'border-transparent bg-fill text-muted line-through'}`}>
            <span aria-hidden="true" className={`size-2.5 rounded-full ${l === 'events' ? 'bg-accent' : l === 'holidays' ? 'bg-hol' : 'bg-health'}`} />
            {t(`year.${l}`)}
          </button>
        ))}
        {noData && layers.holidays && <span className="self-center text-[12px] text-muted">{t('year.noHolidayData', { year })}</span>}
      </div>
      <Card large className="p-3" >
        <div className={`grid gap-x-3 gap-y-4 ${compact ? 'grid-cols-3 xl:grid-cols-4' : 'grid-cols-3 lg:grid-cols-4'}`}
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={onTouchEnd}>
          {Array.from({ length: 12 }, (_, m) => {
            const first = new Date(year, m, 1).getDay();
            const lead = (first - weekStart + 7) % 7;
            const n = daysInMonth(year, m);
            return (
              <section key={m} className="rise min-w-0" style={{ '--i': m } as React.CSSProperties} aria-label={fmtDate(new Date(year, m, 1), { month: 'long', year: 'numeric' })}>
                <h3 className="m-0 mb-1 text-[12px] font-extrabold text-accent">{fmtDate(new Date(year, m, 1), { month: 'short' })}</h3>
                <div className="grid grid-cols-7 text-center text-[9px] leading-none">
                  {dows.map((d, i) => <span key={i} aria-hidden="true" className="pb-1 font-bold text-muted">{d}</span>)}
                  {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
                  {Array.from({ length: n }, (_, i) => {
                    const t0 = new Date(year, m, i + 1).getTime();
                    const k = dayKey(t0);
                    const hol = layers.holidays ? holidays.get(k) : undefined;
                    const red = new Date(t0).getDay() === 0 || (hol && hol.length > 0);
                    const hs = layers.hijri ? hijri.get(k) : undefined;
                    const ev = layers.events ? evByDay.get(k) : undefined;
                    const today = k === todayKey;
                    return (
                      <button key={k} onClick={() => setPicked(k)} aria-label={fmtDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}
                        className="relative flex h-[22px] flex-col items-center justify-start pt-[3px]">
                        <span className={`tabular inline-flex size-[15px] items-center justify-center rounded-full text-[9.5px] ${today ? 'bg-accent font-extrabold text-on' : red ? 'font-bold text-hol' : ''} ${hs ? 'border-b-2 border-health' : ''}`}
                          style={today ? { animation: 'pulse 2.4s ease-out infinite' } : undefined}>
                          {i + 1}
                        </span>
                        {ev && (
                          <span className="absolute bottom-0 flex gap-[1px]">
                            {ev.slice(0, 3).map((e) => <span key={e.id} className="size-[3px] rounded-full" style={{ background: colourOf(e.data.categoryId) }} />)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </Card>
      {picked && (
        <DaySheet dayK={picked} onClose={() => setPicked(null)} lang={lang}
          holidays={holidays.get(picked) ?? []} events={evByDay.get(picked) ?? []} hijriStart={hijri.get(picked)}
          adj={adj} setAdj={(a) => void update({ hijriAdjust: a })} colourOf={colourOf}
          onOpenDay={(d) => { setPicked(null); onPickDay?.(d); }} />
      )}
    </div>
  );
}

function DaySheet({ dayK, onClose, lang, holidays, events, hijriStart, adj, setAdj, colourOf, onOpenDay }: {
  dayK: string; onClose: () => void; lang: 'en' | 'id';
  holidays: { name: { en: string; id: string }; kind: string }[];
  events: ReturnType<typeof useEvents>;
  hijriStart?: { hijri: { y: number; m: number } };
  adj: Record<string, number>; setAdj: (a: Record<string, number>) => void;
  colourOf: (c: string | null) => string; onOpenDay: (d: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const capture = useCapture();
  const d = fromDayKey(dayK);
  const h = toHijri(d);
  // Day sheet for a Hijri start lets the user shift that month's start by a day.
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
      <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <p className="tabular m-0 px-1 text-[14px] font-bold text-health">{fmtNumber(h.d)} {hijriLabel(d, i18n.language === 'id' ? 'id' : 'en')}</p>
        {holidays.map((x, i) => (
          <div key={i} className="flex items-center justify-between gap-2 rounded-card border border-border bg-card px-4 py-3">
            <span className="text-[15px] font-bold text-hol">{x.name[lang]}</span>
            {x.kind === 'cuti' && <span className="shrink-0 text-[12px] font-bold text-muted">{t('year.cuti')}</span>}
          </div>
        ))}
        {events.map((e) => (
          <button key={e.id} onClick={() => { onClose(); capture.open({ kind: 'event', editId: e.id }); }}
            className="flex items-center gap-3 rounded-card border border-border bg-card px-4 py-3 text-left">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: colourOf(e.data.categoryId) }} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-bold">{e.data.title}</span>
              <span className="tabular text-[13px] text-muted">
                {e.data.allDay ? t('capture.allDay') : `${fmtTime(e.data.startAt)}${e.data.endAt ? `–${fmtTime(e.data.endAt)}` : ''}`}{e.data.location && ` · ${e.data.location}`}
              </span>
            </span>
          </button>
        ))}
        {events.length === 0 && holidays.length === 0 && <p className="tabular m-0 px-1 text-[14px] text-muted">{t('year.noEvents')}</p>}
        {hKey && (
          <div className="flex flex-col gap-2 rounded-card border border-border bg-card p-3">
            <span className="px-1 text-[13px] font-bold text-muted">{t('year.hijriStart')} · {hijriLabel(d, i18n.language === 'id' ? 'id' : 'en')}</span>
            <div className="grid grid-cols-3 gap-2">
              {[-1, 0, 1].map((v) => (
                <button key={v} aria-pressed={shift === v} onClick={() => setShift(v)}
                  className={`min-h-11 rounded-full text-[14px] font-bold ${shift === v ? 'bg-accent text-on' : 'bg-fill'}`}>
                  {v === -1 ? t('year.shiftEarlier') : v === 1 ? t('year.shiftLater') : t('year.shiftReset')}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => { onClose(); capture.open({ kind: 'event', day: d }); }} className="min-h-11 rounded-full bg-accent px-4 text-[15px] font-bold text-on">{t('year.addEvent')}</button>
          <button onClick={() => onOpenDay(startOfDay(d))} className="min-h-11 rounded-full bg-fill px-4 text-[15px] font-bold">{t('year.openDay')}</button>
        </div>
      </div>
    </Sheet>
  );
}
