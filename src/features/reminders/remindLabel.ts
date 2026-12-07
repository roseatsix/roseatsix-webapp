import type { TFunction } from 'i18next';
import type { TaskRemind } from '../../domain/reminders';
import { fmtDay, fmtTime, weekdayNames } from '../../i18n/format';

export function beforeLabel(t: TFunction, n: number) {
  if (n === 0) return t('tasks.remindAt');
  if (n === 60) return t('tasks.remindHour');
  if (n === 1440) return t('tasks.remindDay');
  return t('tasks.remindMin', { n });
}

/** "15 min before", "Tomorrow · 08:00" or "None". */
export function remindLabel(t: TFunction, r: TaskRemind | null | undefined, now: number) {
  if (!r) return t('tasks.remindNone');
  return 'at' in r ? `${fmtDay(t, r.at, now)} · ${fmtTime(r.at)}` : beforeLabel(t, r.before);
}

/** "Every day", "Every Friday", "Every 2 weeks". */
export function repeatLabel(t: TFunction, r: { freq: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number; weekdays?: number[] } | null | undefined) {
  if (!r) return t('repeat.never');
  if (r.freq === 'weekly' && r.interval === 1 && r.weekdays?.length) {
    const names = weekdayNames('long');
    return t('repeat.everyDays', { days: [...r.weekdays].sort().map((d) => names[d]).join(', ') });
  }
  return t(`repeat.every_${r.freq}`, { count: r.interval });
}
