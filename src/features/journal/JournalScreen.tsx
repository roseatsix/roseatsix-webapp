import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, NotebookText } from 'lucide-react';
import { useCategories, useEntriesBetween, useNow } from '../../app/data';
import { TabPage } from '../../app/layout';
import { Chip, ChipRow, IconButton, Segmented, SectionTitle } from '../../components/ui';
import { addDays, dayKey, endOfDay, fromDayKey, sameDay, startOfDay } from '../../domain/dates';
import { buildDayLog } from '../../domain/journal';
import { fmtDate } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { DaySummary, JournalReminderRow, Timeline } from './Timeline';
import { MonthPane } from './MonthView';
import { YearPane } from './YearView';

export type JournalView = 'day' | 'month' | 'year';
export const JOURNAL_VIEWS: JournalView[] = ['day', 'month', 'year'];

/** Day / Month / Year switch (views of /journal) and the round Review button. */
export function JournalSwitch({ value, onChange }: { value: JournalView; onChange: (v: JournalView) => void }) {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  return (
    <div className={`flex items-center gap-2.5 ${wide ? 'mx-3 mb-6 max-w-[560px]' : 'mb-4'}`}>
      <Segmented label={t('journal.view')} value={value} onChange={onChange} className={`flex-1 ${wide ? 'bg-card' : ''}`}
        options={JOURNAL_VIEWS.map((v) => ({ value: v, label: t(`journal.${v}`) }))} />
      <Link to="/journal/review" aria-label={t('journal.review')} className={`flex size-[54px] shrink-0 items-center justify-center rounded-full text-ink no-underline ${wide ? 'bg-card' : 'bg-(--in)'}`}>
        <NotebookText size={24} />
      </Link>
    </div>
  );
}

/** Previous / label / next row (day, month, year), with an optional Today chip. */
export function NavRow({ prev, next, label, onPrev, onNext, today }: {
  prev: string; next: string; label: string; onPrev: () => void; onNext: () => void; today?: { on: boolean; go: () => void };
}) {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  return (
    <div className={`flex items-center gap-1.5 ${wide ? 'mx-3 mb-5 max-w-[560px]' : 'mb-4'}`}>
      <IconButton icon={ChevronLeft} label={prev} onClick={onPrev} />
      <div className="tnum min-w-0 flex-1 truncate text-center text-[17px] font-extrabold tracking-[-0.01em]">{label}</div>
      {today && (
        <button type="button" onClick={today.go} aria-pressed={today.on}
          className={`min-h-11 shrink-0 rounded-full border-0 bg-transparent px-0.5 text-[13px] font-extrabold`}>
          <span className={`inline-block rounded-full px-3 py-[5px] ${today.on ? 'bg-acc text-onacc' : 'bg-(--in) text-ink'}`}>{t('common.today')}</span>
        </button>
      )}
      <IconButton icon={ChevronRight} label={next} onClick={onNext} />
    </div>
  );
}

/** Journal tab: Day, Month and Year views of one page (view in the query). */
export function JournalScreen() {
  const { t } = useTranslation();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const view: JournalView = (JOURNAL_VIEWS as string[]).includes(params.get('view') ?? '') ? (params.get('view') as JournalView) : 'day';
  const setView = (v: JournalView) => setParams(v === 'day' ? {} : { view: v }, { replace: true });
  return (
    <TabPage title={t('journal.title')} subtitle={fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <JournalSwitch value={view} onChange={setView} />
      {view === 'day' ? <DayPane /> : view === 'month' ? <MonthPane /> : <YearPane />}
    </TabPage>
  );
}

/** Day view: day nav, category filter, timeline, day summary (+ the reminder on desktop). */
function DayPane() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const now = useNow();
  const wide = useIsDesktop();
  const capture = useCapture();
  const cats = useCategories();
  const [filter, setFilter] = useState<string | null>(null);

  // Opened from the journal reminder notification: go straight to logging.
  useEffect(() => {
    if (params.get('log') !== '1') return;
    setParams((p) => {
      p.delete('log');
      return p;
    }, { replace: true });
    capture.open({ kind: 'journal' });
  }, [params, capture, setParams]);

  const day = params.get('day') ? fromDayKey(params.get('day')!) : startOfDay(now);
  const isToday = sameDay(day, now);
  const entries = useEntriesBetween(day, endOfDay(day));
  const log = useMemo(() => buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), isToday ? { now } : {}), [entries, isToday, now]);
  const shown = useMemo(() => (filter ? { ...log, items: log.items.filter((i) => i.kind === 'entry' && i.entry.categoryId === filter) } : log), [log, filter]);
  const label = fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(day).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
  const goDay = (d: number) => setParams(sameDay(d, now) ? {} : { day: dayKey(d) }, { replace: true });
  const nav = (
    <NavRow prev={t('journal.prevDay')} next={t('journal.nextDay')} label={label}
      onPrev={() => goDay(addDays(day, -1))} onNext={() => goDay(addDays(day, 1))} today={{ on: isToday, go: () => goDay(now) }} />
  );

  const chips = (
    <ChipRow>
      <Chip on={filter === null} onClick={() => setFilter(null)}>{t('common.all')}</Chip>
      {cats.active.map((c) => <Chip key={c.id} on={filter === c.id} onClick={() => setFilter(filter === c.id ? null : c.id)}>{c.data.name}</Chip>)}
    </ChipRow>
  );
  const timeline = (
    <>
      <SectionTitle first title={t('journal.timeline')} />
      {shown.items.length ? <Timeline log={shown} cats={cats.byId} /> : <p className="tnum m-0 py-3 text-[15px] font-bold text-mut">{t('journal.empty')}</p>}
    </>
  );

  if (wide)
    return (
      <>
        {nav}
        <div className="px-3 pb-5">{chips}</div>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-12 px-3">
          <div>{timeline}</div>
          <div>
            <section className="flex min-w-0 flex-col gap-3.5 rounded-[30px] bg-card p-[22px]">
              <DaySummary first log={log} cats={cats.byId} oneColumn />
            </section>
            <SectionTitle title={t('journal.prompts')} />
            <JournalReminderRow />
          </div>
        </div>
      </>
    );

  return (
    <>
      {nav}
      {chips}
      <div className="h-[22px]" />
      {timeline}
      <div className="mt-2">
        <DaySummary log={log} cats={cats.byId} />
      </div>
    </>
  );
}

export const dayParam = (t: number) => `/journal?day=${dayKey(t)}`;
export const monthDayParam = (t: number) => `/journal?view=month&day=${dayKey(t)}`;
