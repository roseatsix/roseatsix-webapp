import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { Chip, ChipRow, IconButton } from '../../components/ui';
import { dayKey, daysInMonth, fromDayKey } from '../../domain/dates';
import { fmtDate, fmtNumber, fmtTime, weekdayNames } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { useCalendarItems, type CalItem, type CalLayer } from './calendarItems';
import { JournalSwitch } from './JournalScreen';

type Filter = 'all' | 'journal' | 'tasks' | 'google' | 'holidays';
const FILTERS: (Filter | 'money' | 'home' | 'vault')[] = ['all', 'journal', 'tasks', 'money', 'home', 'vault', 'google', 'holidays'];
const shows = (f: Filter, l: CalLayer) => f === 'all' || f === l;
const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;

/** Icon-tile row (Month list, Year day panel). */
export function CalRow({ it }: { it: CalItem }) {
  const capture = useCapture();
  const body = (
    <>
      <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[13px]" style={{ background: `color-mix(in srgb, ${it.colour} 16%, var(--sf))`, color: it.colour }}>
        <it.icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[16px] font-semibold ${it.done ? 'text-mut line-through' : ''}`}>{it.title}</span>
        <span className="block truncate text-[13px] text-mut">{it.sub}</span>
      </span>
      {!it.allDay && <span className="tnum text-[14px] font-bold whitespace-nowrap text-mut">{fmtTime(it.at)}</span>}
    </>
  );
  const cls = 'flex min-h-[60px] items-center gap-3 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0';
  if (it.to) return <Link to={it.to} className={cls}>{body}</Link>;
  if (it.layer === 'own')
    return <button type="button" onClick={() => capture.open({ kind: 'event', editId: it.eventId })} className={`${cls} w-full bg-transparent p-0 text-left`}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** Day header: big day number, weekday, Today pill, + own event. */
export function DayHead({ day, today }: { day: number; today: boolean }) {
  const { t } = useTranslation();
  const capture = useCapture();
  return (
    <div className="mb-2 flex items-center gap-2.5">
      <span className="tnum text-[22px] font-extrabold tracking-[-0.02em]">{fmtNumber(new Date(day).getDate())}</span>
      <span className="text-[14px] font-bold text-mut">{fmtDate(day, { weekday: 'long' })}</span>
      {today && <span className="rounded-full bg-acc px-3 py-[5px] text-[13px] font-extrabold text-onacc">{t('common.today')}</span>}
      <span className="flex-1" />
      <IconButton icon={Plus} size={20} label={t('event.new')} className="-my-2 -mr-2.5 text-mut" onClick={() => capture.open({ kind: 'event', day })} />
    </div>
  );
}

/** Journal Month view (J09 / JD4): filter chips, month grid with dots, the month's items by day. */
export function MonthView() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const { settings } = useSettings();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const list = useRef<HTMLDivElement>(null);

  const dParam = /^\d{4}-\d{2}-\d{2}$/.exec(params.get('day') ?? '')?.[0];
  const mParam = /^\d{4}-\d{2}$/.exec(params.get('m') ?? '')?.[0] ?? dParam?.slice(0, 7);
  const [year, month] = mParam ? [Number(mParam.slice(0, 4)), Number(mParam.slice(5)) - 1] : [new Date(now).getFullYear(), new Date(now).getMonth()];
  const todayKey = dayKey(now);
  const prefix = monthKey(year, month);
  const picked = dParam?.startsWith(prefix) ? dParam : todayKey.startsWith(prefix) ? todayKey : null;

  const from = new Date(year, month, 1).getTime();
  const to = new Date(year, month + 1, 1).getTime() - 1;
  const items = useCalendarItems(from, to);
  const shown = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const [k, l] of items) {
      const f = l.filter((i) => shows(filter, i.layer));
      if (f.length) m.set(k, f);
    }
    return m;
  }, [items, filter]);

  const go = (y: number, m: number) => {
    const d = new Date(y, m, 1);
    setParams({ m: monthKey(d.getFullYear(), d.getMonth()) }, { replace: true });
  };
  const pick = (k: string) => setParams({ m: prefix, day: k }, { replace: true });

  useEffect(() => {
    if (!dParam) return;
    list.current?.querySelector(`[data-day="${dParam}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [dParam]);

  const ws = settings.weekStart ?? 1;
  const names = weekdayNames('short');
  const order = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  const lead = (new Date(year, month, 1).getDay() - ws + 7) % 7;
  const n = daysInMonth(year, month);
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const grid = (
    <div>
      <div className="mb-1.5 grid grid-cols-7 text-center text-[13px] font-bold text-mut">
        {order.map((d) => <span key={d} className={d === 0 ? 'text-bad' : ''}>{names[d]}</span>)}
      </div>
      <div className="grid grid-cols-7" role="grid" aria-label={fmtDate(from, { month: 'long', year: 'numeric' })}>
        {cells.map((d, i) => {
          if (d === null) return <span key={`x${i}`} />;
          const k = `${prefix}-${String(d).padStart(2, '0')}`;
          const its = items.get(k) ?? [];
          const dots = [...new Set(its.filter((x) => shows(filter, x.layer)).map((x) => x.colour))].slice(0, 3);
          const red = new Date(year, month, d).getDay() === 0 || its.some((x) => x.layer === 'holidays');
          const isToday = k === todayKey;
          return (
            <button key={k} type="button" onClick={() => pick(k)} aria-label={fmtDate(fromDayKey(k), { day: 'numeric', month: 'long' })} aria-current={isToday ? 'date' : undefined}
              className="flex h-[52px] flex-col items-center gap-[3px] border-0 bg-transparent p-0 text-ink">
              <span className={`tnum flex size-[38px] items-center justify-center rounded-full text-[17px] font-bold ${isToday ? 'bg-acc text-onacc' : picked === k ? 'bg-(--in)' : red ? 'text-bad' : ''}`}>{d}</span>
              <span className="flex h-1.5 gap-[3px]">{dots.map((c) => <span key={c} className="inline-block size-1.5 rounded-full" style={{ background: c }} />)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const days = [...shown.keys()];
  if (picked && !days.includes(picked)) days.push(picked);
  days.sort();
  const listEl = (
    <div ref={list}>
      {days.map((k, i) => (
        <div key={k} data-day={k} className={`scroll-mt-24 ${i ? 'mt-5' : wide ? '' : 'mt-5'}`}>
          <DayHead day={fromDayKey(k)} today={k === todayKey} />
          {(shown.get(k) ?? []).length > 0 && (
            <div className="rounded-[24px] bg-(--in) px-4">
              {shown.get(k)!.map((it) => <CalRow key={it.key} it={it} />)}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  const chips = (
    <ChipRow>
      {FILTERS.map((f) => (
        <Chip key={f} small on={filter === f} disabled={f === 'money' || f === 'home' || f === 'vault'} onClick={() => setFilter(f as Filter)}>{t(`cal.f_${f}`)}</Chip>
      ))}
    </ChipRow>
  );
  const nav = (
    <>
      <IconButton icon={ChevronLeft} label={t('cal.prevMonth')} onClick={() => go(year, month - 1)} />
      <IconButton icon={ChevronRight} label={t('cal.nextMonth')} onClick={() => go(year, month + 1)} />
    </>
  );
  const title = fmtDate(from, { month: 'long', year: 'numeric' });

  if (wide)
    return (
      <SubPage title={title} back="/journal" barExtra={nav} actions={<JournalSwitch value="month" compact />}>
        {chips}
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-12">
          <div className="sticky top-24">{grid}</div>
          {listEl}
        </div>
      </SubPage>
    );

  return (
    <SubPage title={title} back="/journal" actions={nav}>
      <JournalSwitch value="month" />
      <div className="h-4" />
      {chips}
      <div className="h-[18px]" />
      {grid}
      {listEl}
    </SubPage>
  );
}
