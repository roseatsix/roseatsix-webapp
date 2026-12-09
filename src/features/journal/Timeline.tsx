import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Bell, Clock4, Smile } from 'lucide-react';
import { useNow, type Category } from '../../app/data';
import { useSettings } from '../../app/settings';
import { Row, SectionTitle } from '../../components/ui';
import { buildDayLog, type DayLog } from '../../domain/journal';
import { DEFAULT_JOURNAL_REMINDER, isJournalReminderOn } from '../../domain/reminders';
import { encodeWindowRepeat, nextFire } from '../../domain/reminderRepeat';
import { entryRating } from '../../domain/types';
import type { JournalEntry } from '../../domain/types';
import type { LocalRecord } from '../../db/types';
import { fmtDur, fmtTime, weekdayNames } from '../../i18n/format';
import { entryTitle } from './entryModel';

type Cats = Map<string, Category>;

export function useDayLog(entries: LocalRecord<JournalEntry>[], live: boolean) {
  const now = useNow();
  return buildDayLog(entries.map((e) => ({ id: e.id, entry: e.data })), live ? { now } : {});
}

/** Timeline (Journal Day): time, colour dot on a line, category, rating, text; dashed "not logged" gaps. */
export function Timeline({ log, cats }: { log: DayLog; cats: Cats }) {
  const { t } = useTranslation();
  const items = log.items;
  return (
    <div>
      {items.map((it, i) => {
        const first = i === 0;
        const last = i === items.length - 1;
        if (it.kind === 'gap')
          return (
            <div key={`g${it.from}`} className="flex gap-3">
              <div className="w-[46px] shrink-0" />
              <div className="flex w-3.5 shrink-0 justify-center"><span className={`w-0.5 ${last ? '' : 'bg-ln'}`} /></div>
              <div className="flex-1 pt-1 pb-3.5">
                <span className="tnum inline-flex min-h-[38px] items-center gap-2 rounded-full border-[1.5px] border-dashed border-[color-mix(in_srgb,var(--ink)_25%,transparent)] px-3.5 text-[13.5px] font-bold text-mut">
                  <Clock4 size={16} />
                  {t('journal.notLogged', { dur: fmtDur(t, it.minutes) })}
                </span>
              </div>
            </div>
          );
        const cat = it.entry.categoryId ? cats.get(it.entry.categoryId) : undefined;
        const rating = entryRating(it.entry, cat?.data);
        return (
          <Link key={it.id} to={`/journal/entry/${it.id}`} className="flex gap-3 text-ink no-underline">
            <div className="tnum w-[46px] shrink-0 pt-5 text-[14px] font-bold text-mut">{fmtTime(it.entry.timestamp)}</div>
            <div className="flex w-3.5 shrink-0 flex-col items-center">
              <span className={`h-5 w-0.5 ${first ? 'bg-transparent' : 'bg-ln'}`} />
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: cat?.data.colour ?? 'var(--mut)' }} />
              <span className={`w-0.5 flex-1 ${last ? 'bg-transparent' : 'bg-ln'}`} />
            </div>
            <div className="min-w-0 flex-1 pt-3 pb-4">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold text-mut">{cat?.data.name ?? t('journal.uncategorized')}</span>
                {rating !== null && (
                  <span className="tnum ml-auto inline-flex items-center gap-1 text-[13px] font-bold text-mut"><Smile size={16} />{rating}</span>
                )}
              </div>
              <div className="mt-0.5 text-[17px] leading-[1.3] font-semibold break-words">{entryTitle(it.entry, cat?.data)}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/** Day summary: total, segmented bar with 2 px gaps, legend of time per category. */
/** `bare`: without its title (a Today card draws its own heading). */
export function DaySummary({ log, cats, oneColumn, first, bare }: { log: DayLog; cats: Cats; oneColumn?: boolean; first?: boolean; bare?: boolean }) {
  const { t } = useTranslation();
  const rows = log.byCategory;
  return (
    <div>
      {!bare && <SectionTitle first={first} title={t('journal.daySummary')} value={fmtDur(t, log.loggedMinutes)} className="items-baseline" />}
      {rows.length > 0 && (
        <>
          <div className="mt-2.5 mb-2 flex h-3.5 gap-0.5 overflow-hidden rounded-full">
            {rows.map((r) => (
              <span key={r.categoryId ?? '-'} className="h-full" style={{ width: `${r.share * 100}%`, background: (r.categoryId && cats.get(r.categoryId)?.data.colour) || 'var(--mut)' }} />
            ))}
          </div>
          <div className={`grid gap-x-6 ${oneColumn ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {rows.map((r) => {
              const c = r.categoryId ? cats.get(r.categoryId) : undefined;
              return (
                <div key={r.categoryId ?? '-'} className="flex min-h-[30px] items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: c?.data.colour ?? 'var(--mut)' }} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{c?.data.name ?? t('journal.uncategorized')}</span>
                  <span className="tnum text-[15px] font-bold">{fmtDur(t, r.minutes)}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/** "Mon to Fri, 09:00 to 17:00" */
export function windowLabel(t: TFunction, days: number[], from: string, to: string) {
  const names = weekdayNames('short');
  const s = [...days].sort();
  const run = s.length >= 3 && s.every((d, i) => i === 0 || d === s[i - 1] + 1);
  const d = s.length === 7 ? t('reminders.everyDay') : run ? t('reminders.range', { a: names[s[0]], b: names[s[s.length - 1]] }) : s.map((x) => names[x]).join(', ');
  return `${d}, ${t('reminders.range', { a: from, b: to })}`;
}

/** The journal reminder as a row (desktop Journal "Prompts"; Notifications). */
export function JournalReminderRow({ to }: { to?: string }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const now = useNow();
  const r = settings.journalReminder ?? DEFAULT_JOURNAL_REMINDER;
  const on = isJournalReminderOn(r);
  const next = on ? nextFire(encodeWindowRepeat({ ...r, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }), now) : null;
  return (
    <Row icon={Bell} to={to ?? '/settings/reminders'} title={on ? everyLabel(t, r.every) : t('reminders.off')} sub={windowLabel(t, r.days, r.from, r.to)}
      value={next ? t('reminders.next', { time: fmtTime(next) }) : undefined} />
  );
}

export function everyLabel(t: TFunction, every: number) {
  return every < 60 ? t('reminders.everyMin', { n: every }) : t('reminders.everyH', { n: every / 60 });
}

export { type Cats };
