import { addDays, daysInMonth, startOfDay } from './dates';
import type { RepeatRule } from './types';

function withTimeOf(dayStart: number, timeSource: number): number {
  const d = new Date(dayStart);
  const s = new Date(timeSource);
  d.setHours(s.getHours(), s.getMinutes(), 0, 0);
  return d.getTime();
}

/** Same day-of-month in another month, clamped to the month's length (31 Jan -> 28/29 Feb). */
function monthShift(t: number, months: number, anchorDay: number): number {
  const d = new Date(t);
  const y = d.getFullYear();
  const m = d.getMonth() + months;
  const target = new Date(y, m, 1, d.getHours(), d.getMinutes());
  target.setDate(Math.min(anchorDay, daysInMonth(target.getFullYear(), target.getMonth())));
  return target.getTime();
}

/** One step after `due` according to the rule. `anchor` is the original due date (keeps day-of-month). */
export function nextAfter(due: number, rule: RepeatRule, anchor: number = due): number {
  const n = Math.max(1, Math.floor(rule.interval || 1));
  switch (rule.freq) {
    case 'daily':
      return withTimeOf(addDays(startOfDay(due), n), due);
    case 'weekly': {
      const days = rule.weekdays?.length ? [...new Set(rule.weekdays)].sort() : [new Date(anchor).getDay()];
      const dow = new Date(due).getDay();
      const later = days.find((d) => d > dow);
      if (later !== undefined) return withTimeOf(addDays(startOfDay(due), later - dow), due);
      // first chosen weekday of the week n weeks later
      const weekStartOfDue = addDays(startOfDay(due), -dow);
      return withTimeOf(addDays(weekStartOfDue, 7 * n + days[0]), due);
    }
    case 'monthly':
      return monthShift(due, n, new Date(anchor).getDate());
    case 'yearly':
      return monthShift(due, 12 * n, new Date(anchor).getDate());
  }
}

/**
 * The next due date when a repeating task is completed: the first occurrence after `due`
 * that is not in the past, so finishing a late task does not create a backlog.
 */
export function nextOccurrence(due: number, rule: RepeatRule, now: number, anchor: number = due): number {
  let next = nextAfter(due, rule, anchor);
  for (let i = 0; i < 2000 && next < startOfDay(now); i++) next = nextAfter(next, rule, anchor);
  return next;
}
