import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { Chip, FieldCard, Group, Row, SectionTitle, Switch } from '../../components/ui';
import { endOfDay, startOfDay } from '../../domain/dates';
import { DEFAULT_JOURNAL_REMINDER, isJournalReminderOn, type JournalReminder } from '../../domain/reminders';
import { encodeWindowRepeat, nextFire } from '../../domain/reminderRepeat';
import { fmtTime, weekdayNames } from '../../i18n/format';

const EVERY = [30, 60, 120, 180];

/** Times the journal reminder fires on the day of `now`. */
export function reminderSlots(r: JournalReminder, now: number, tz = Intl.DateTimeFormat().resolvedOptions().timeZone): number[] {
  if (!isJournalReminderOn(r)) return [];
  const rep = encodeWindowRepeat({ every: r.every, from: r.from, to: r.to, days: r.days, tz });
  const out: number[] = [];
  let at = startOfDay(now) - 1;
  const end = endOfDay(now);
  for (let i = 0; i < 100; i++) {
    const n = nextFire(rep, at);
    if (n === null || n > end) break;
    out.push(n);
    at = n;
  }
  return out;
}

/** J06: the journal reminder (one schedule for the whole journal), saved as it changes. */
export function RemindersPage() {
  const { t } = useTranslation();
  const now = useNow();
  const { settings, update } = useSettings();
  const r = settings.journalReminder ?? DEFAULT_JOURNAL_REMINDER;
  const set = (p: Partial<JournalReminder>) => void update({ journalReminder: { ...r, ...p } });
  const on = !r.off && r.every > 0;
  const names = weekdayNames('narrow');
  const ws = settings.weekStart ?? 1;
  const order = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  const slots = reminderSlots(r, now);
  const timeBox = (label: string, key: 'from' | 'to') => (
    <FieldCard label={label} className="flex-1">
      <input type="time" value={r[key]} aria-label={label} onChange={(e) => e.target.value && set({ [key]: e.target.value })}
        className="tnum w-full border-0 bg-transparent p-0 text-[24px] font-extrabold text-ink outline-none" />
    </FieldCard>
  );

  return (
    <SubPage narrow title={t('reminders.title')} back="/settings">
      <Group>
        <Row icon={Bell} title={t('reminders.journal')} right={<Switch on={on} label={t('reminders.journal')} onChange={(v) => set({ off: !v, every: r.every || 120 })} />} />
      </Group>
      <div className={on ? '' : 'pointer-events-none opacity-40'}>
        <SectionTitle title={t('reminders.days')} />
        <div className="flex gap-1.5" role="group" aria-label={t('reminders.days')}>
          {order.map((d) => {
            const sel = r.days.includes(d);
            return (
              <button key={d} type="button" aria-pressed={sel} aria-label={weekdayNames('long')[d]}
                onClick={() => set({ days: sel ? r.days.filter((x) => x !== d) : [...r.days, d].sort() })}
                className={`flex h-12 min-w-0 flex-1 items-center justify-center rounded-full border-0 p-0 text-[15px] font-extrabold ${sel ? 'bg-acc text-onacc' : 'bg-(--in) text-mut'}`}>
                {names[d]}
              </button>
            );
          })}
        </div>
        <SectionTitle title={t('reminders.time')} />
        <div className="flex gap-2.5">
          {timeBox(t('reminders.from'), 'from')}
          {timeBox(t('reminders.to'), 'to')}
        </div>
        <SectionTitle title={t('reminders.every')} />
        <div className="flex flex-wrap gap-2">
          {EVERY.map((m) => <Chip key={m} on={r.every === m} onClick={() => set({ every: m })}>{m < 60 ? t('reminders.chipMin', { n: m }) : t('reminders.chipH', { n: m / 60 })}</Chip>)}
        </div>
        {slots.length > 0 && (
          <>
            <SectionTitle title={t('common.today')} />
            <Group>
              {slots.map((s) => (
                <div key={s} className="flex min-h-[58px] items-center gap-3.5 border-0 border-b border-solid border-ln">
                  <span className={`flex w-[26px] justify-center ${s <= now ? 'text-mut' : 'text-acc'}`}><Bell size={22} /></span>
                  <span className="tnum flex-1 text-[16px] font-semibold">{fmtTime(s)}</span>
                  {s <= now && <span className="text-[15px] font-bold">{t('reminders.sent')}</span>}
                </div>
              ))}
            </Group>
          </>
        )}
      </div>
    </SubPage>
  );
}
