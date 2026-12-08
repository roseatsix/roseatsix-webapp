import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useNow } from '../../app/data';
import { useSettings } from '../../app/settings';
import { Chip, ChipRow } from '../../components/ui';
import { hijriLabel, hijriMonthStarts } from '../../domain/calendar';
import { dayKey, daysInMonth, endOfDay, fromDayKey, startOfDay } from '../../domain/dates';
import { fmtDate, intlLocale } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCalendarItems, type CalLayer } from './calendarItems';
import { NavRow } from './JournalScreen';
import { CalRow } from './MonthView';

type YLayer = 'own' | 'google' | 'holidays' | 'hijri';
const HIJRI = '#8A63E0';

/** Journal Year view: 12 mini months; weekends red, holidays amber, underlines for events and Hijri month starts. */
export function YearPane() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const { settings } = useSettings();
  const [params, setParams] = useSearchParams();
  const year = Number(/^\d{4}$/.exec(params.get('y') ?? '')?.[0] ?? new Date(now).getFullYear());
  const [on, setOn] = useState<Record<YLayer, boolean>>({ own: true, google: false, holidays: true, hijri: false });
  const [picked, setPicked] = useState(dayKey(now));

  const from = new Date(year, 0, 1).getTime();
  const to = new Date(year + 1, 0, 1).getTime() - 1;
  const items = useCalendarItems(from, to, { journal: false });
  const hijri = useMemo(() => new Map(hijriMonthStarts(year, settings.hijriAdjust ?? {}).map((h) => [h.day, h])), [year, settings.hijriAdjust]);
  const pickedItems = useCalendarItems(startOfDay(fromDayKey(picked)), endOfDay(fromDayKey(picked)));

  const ws = settings.weekStart ?? 1;
  const todayKey = dayKey(now);
  const layerOn = (l: CalLayer) => (l === 'own' ? on.own : l === 'google' ? on.google : false);

  const open = (k: string) => {
    if (wide) setPicked(k);
    else setParams({ view: 'month', day: k });
  };

  const months = Array.from({ length: 12 }, (_, m) => {
    const lead = (new Date(year, m, 1).getDay() - ws + 7) % 7;
    const n = daysInMonth(year, m);
    return (
      <div key={m}>
        <div className={`mb-1 font-extrabold ${wide ? 'text-[15px]' : 'text-[13px]'}`}>{fmtDate(new Date(year, m, 1).getTime(), { month: wide ? 'long' : 'short' })}</div>
        <div className="grid grid-cols-7">
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: n }, (_, i) => {
            const d = i + 1;
            const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const its = items.get(k) ?? [];
            const wd = new Date(year, m, d).getDay();
            const tone = on.holidays && its.some((x) => x.layer === 'holidays') ? 'font-extrabold text-warn' : wd === 0 || wd === 6 ? 'font-extrabold text-bad' : 'font-semibold text-ink';
            const line = (on.hijri && hijri.has(k) ? HIJRI : null) ?? its.find((x) => layerOn(x.layer))?.colour;
            const isToday = k === todayKey;
            const lbl = [fmtDate(fromDayKey(k), { day: 'numeric', month: 'long' }), ...its.filter((x) => x.layer === 'holidays' || layerOn(x.layer)).map((x) => x.title), ...(on.hijri && hijri.has(k) ? [hijriLabel(fromDayKey(k), intlLocale())] : [])].join(', ');
            return (
              <button key={k} type="button" onClick={() => open(k)} aria-label={lbl} aria-current={isToday ? 'date' : undefined}
                className={`tnum border-0 bg-transparent p-0 text-center ${wide ? 'text-[12px] leading-[26px]' : 'text-[10px] leading-6'} ${tone} ${wide && picked === k && !isToday ? 'rounded-full bg-(--in)' : ''}`}
                style={line && !isToday ? { boxShadow: `inset 0 -2px 0 ${line}` } : undefined}>
                {isToday ? <span className={`inline-block rounded-full bg-acc text-onacc ${wide ? 'size-[22px] leading-[22px]' : 'size-[18px] leading-[18px]'}`}>{d}</span> : d}
              </button>
            );
          })}
        </div>
      </div>
    );
  });

  const chips = (
    <ChipRow>
      {(['own', 'google', 'holidays', 'hijri'] as YLayer[]).map((l) => (
        <Chip key={l} small on={on[l]} onClick={() => setOn({ ...on, [l]: !on[l] })}>{t(`cal.y_${l}`)}</Chip>
      ))}
    </ChipRow>
  );
  const nav = <NavRow prev={t('cal.prevYear')} next={t('cal.nextYear')} label={String(year)}
    onPrev={() => setParams({ view: 'year', y: String(year - 1) }, { replace: true })} onNext={() => setParams({ view: 'year', y: String(year + 1) }, { replace: true })} />;

  if (wide) {
    const list = [...pickedItems.values()].flat();
    return (
      <>
        {nav}
        <div className="px-3">{chips}</div>
        <div className="mt-6 grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start gap-12 px-3">
          <div className="grid grid-cols-4 gap-[26px]">{months}</div>
          <div className="sticky top-24">
            <div className="text-[22px] font-extrabold tracking-[-0.02em]">{fmtDate(fromDayKey(picked), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <div className="mt-2">
              {list.length ? list.map((it) => <CalRow key={it.key} it={it} />) : <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('today.nothing')}</p>}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {nav}
      {chips}
      <div className="h-4" />
      <div className="grid grid-cols-3 gap-5">{months}</div>
    </>
  );
}
