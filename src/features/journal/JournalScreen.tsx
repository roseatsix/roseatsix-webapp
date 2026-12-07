import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useCategories, useEntriesBetween, useNow } from '../../app/data';
import { TabPage } from '../../app/layout';
import { Chip, ChipRow, Segmented, SectionTitle } from '../../components/ui';
import { dayKey, endOfDay, fromDayKey, sameDay, startOfDay } from '../../domain/dates';
import { buildDayLog } from '../../domain/journal';
import { fmtDate } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { DaySummary, JournalReminderRow, Timeline } from './Timeline';

export type JournalView = 'day' | 'month' | 'year' | 'review';

/** Day / Month / Year / Review switch; each view has its own route. */
export function JournalSwitch({ value, compact }: { value: JournalView; compact?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const to: Record<JournalView, string> = { day: '/journal', month: '/journal/month', year: '/journal/year', review: '/journal/review' };
  return (
    <Segmented label={t('journal.view')} value={value} onChange={(v) => navigate(to[v], { replace: value !== 'day' && v !== 'day' })}
      className={compact ? 'w-[400px] shrink-0 [--in:var(--card)]' : ''}
      options={(['day', 'month', 'year', 'review'] as JournalView[]).map((v) => ({ value: v, label: t(`journal.${v}`) }))} />
  );
}

/** Journal tab, Day view: category filter, timeline, day summary (+ the reminder on desktop). */
export function JournalScreen() {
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
  const subtitle = fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(day).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });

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
      <TabPage title={t('journal.title')} subtitle={subtitle} actions={<JournalSwitch value="day" compact />}>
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
      </TabPage>
    );

  return (
    <TabPage title={t('journal.title')} subtitle={subtitle}>
      <JournalSwitch value="day" />
      <div className="h-5" />
      {chips}
      <div className="h-[22px]" />
      {timeline}
      <div className="mt-2">
        <DaySummary log={log} cats={cats.byId} />
      </div>
    </TabPage>
  );
}

export const dayParam = (t: number) => `/journal?day=${dayKey(t)}`;
