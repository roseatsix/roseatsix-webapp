import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../app/settings';
import { Group, GroupRow } from '../../components/Group';
import { DEFAULT_JOURNAL_REMINDER, type JournalReminder } from '../../domain/reminders';
import { weekdayNames } from '../../i18n/format';
import { PickerPill } from '../capture/Pickers';

export function daysLabel(days: number[], names: string[], none: string) {
  const s = [...days].sort();
  if (s.length === 0) return none;
  const run = s.length >= 3 && s.every((d, i) => i === 0 || d === s[i - 1] + 1);
  return run ? `${names[s[0]]}–${names[s[s.length - 1]]}` : s.map((d) => names[d]).join(', ');
}

/** One reminder schedule for the whole journal (was per category in phase 2). */
export function JournalReminderEditor() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const [editTimes, setEditTimes] = useState(false);
  const r = settings.journalReminder ?? DEFAULT_JOURNAL_REMINDER;
  const set = (p: Partial<JournalReminder>) => void update({ journalReminder: { ...r, ...p } });
  const names = weekdayNames('short');
  const on = r.every > 0;
  return (
    <Group>
      <GroupRow label={t('reminders.journal')}>
        <PickerPill muted text={on ? t('category.everyH', { n: r.every / 60 }) : t('category.off')}>
          <select aria-label={t('reminders.journal')} value={String(r.every)} onChange={(e) => set({ every: Number(e.target.value) })}>
            {[0, 60, 120, 180].map((m) => <option key={m} value={String(m)}>{m === 0 ? t('category.off') : t('category.everyH', { n: m / 60 })}</option>)}
          </select>
        </PickerPill>
      </GroupRow>
      {on && (
        <GroupRow label={t('category.between')} onClick={() => setEditTimes(!editTimes)}
          value={t('category.betweenValue', { from: r.from, to: r.to, days: daysLabel(r.days, names, t('category.noDays')) })} chevron />
      )}
      {on && editTimes && (
        <div className="flex flex-col gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <PickerPill text={r.from}><input type="time" aria-label={t('event.start')} value={r.from} onChange={(e) => e.target.value && e.target.value <= r.to && set({ from: e.target.value })} /></PickerPill>
            <span aria-hidden="true" className="text-muted">–</span>
            <PickerPill text={r.to}><input type="time" aria-label={t('event.end')} value={r.to} onChange={(e) => e.target.value && e.target.value >= r.from && set({ to: e.target.value })} /></PickerPill>
          </div>
          <div role="group" aria-label={t('category.days')} className="grid grid-cols-7">
            {weekdayNames('narrow').map((dn, i) => {
              const sel = r.days.includes(i);
              return (
                <button key={i} aria-pressed={sel} onClick={() => set({ days: sel ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })} className="flex h-11 items-center justify-center">
                  <span className={`flex size-[34px] items-center justify-center rounded-full text-[13px] font-bold ${sel ? 'bg-accent text-on' : 'bg-fill'}`}>{dn}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Group>
  );
}
