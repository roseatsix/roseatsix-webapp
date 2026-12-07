import { addDays, dayKey, startOfDay } from './dates';

export type HabitRepeat = 'daily' | 'weekdays' | 'custom';

/**
 * A habit (HB01–HB03). Checkins are local day keys ("2026-12-08"). Encrypted like everything else.
 * Legacy records have `frequency` ('daily' | 'weekly') and no repeat: both read as daily.
 */
export interface Habit {
  name: string;
  icon?: string;
  repeat?: HabitRepeat;
  /** Custom: weekdays 0 (Sunday) – 6. */
  days?: number[];
  /** Reminder time "HH:MM", or null/missing for none. */
  remindAt?: string | null;
  checkins: string[];
  order: number;
  archived: boolean;
  /** When it was archived (HB03 "Stopped 14 Nov"). */
  archivedAt?: number | null;
  /** Legacy. */
  frequency?: 'daily' | 'weekly';
}

export const HABIT_ICONS = ['footprints', 'book-open', 'droplets', 'dumbbell', 'moon', 'pill', 'apple', 'bike', 'music', 'pen-line', 'brush', 'sun'];

export function habitDays(h: Habit): number[] {
  if (h.repeat === 'weekdays') return [1, 2, 3, 4, 5];
  if (h.repeat === 'custom' && h.days?.length) return [...h.days].sort();
  return [0, 1, 2, 3, 4, 5, 6];
}

export const isScheduled = (h: Habit, t: number) => habitDays(h).includes(new Date(t).getDay());

export const isDone = (h: Habit, now: number) => h.checkins.includes(dayKey(now));

/** Check or uncheck a day (default today). Keeps keys sorted, no duplicates. */
export function toggle(h: Habit, now: number): Habit {
  const k = dayKey(now);
  if (h.checkins.includes(k)) return { ...h, checkins: h.checkins.filter((x) => x !== k) };
  return { ...h, checkins: [...new Set([...h.checkins, k])].sort() };
}

/**
 * Consecutive scheduled days done, counting back from now. Unscheduled days are skipped, and an
 * open today doesn't break the streak yet.
 */
export function streak(h: Habit, now: number): number {
  const set = new Set(h.checkins);
  const days = habitDays(h);
  let t = startOfDay(now);
  if (!set.has(dayKey(t))) t = addDays(t, -1);
  let n = 0;
  for (let i = 0; i < 3660; i++, t = addDays(t, -1)) {
    if (!days.includes(new Date(t).getDay())) continue;
    if (!set.has(dayKey(t))) break;
    n++;
  }
  return n;
}

/** Longest run of scheduled days done, over all history. */
export function bestStreak(h: Habit): number {
  if (!h.checkins.length) return 0;
  const set = new Set(h.checkins);
  const days = habitDays(h);
  const keys = [...h.checkins].sort();
  const [y, m, d] = keys[0].split('-').map(Number);
  const [y2, m2, d2] = keys[keys.length - 1].split('-').map(Number);
  const end = new Date(y2, m2 - 1, d2).getTime();
  let best = 0;
  let run = 0;
  for (let t = new Date(y, m - 1, d).getTime(); t <= end; t = addDays(t, 1)) {
    if (!days.includes(new Date(t).getDay())) continue;
    if (set.has(dayKey(t))) best = Math.max(best, ++run);
    else run = 0;
  }
  return best;
}

/** Checkins within the month of `now`. */
export function doneThisMonth(h: Habit, now: number): number {
  const p = dayKey(now).slice(0, 8);
  return h.checkins.filter((k) => k.startsWith(p)).length;
}

/** Days in [from, to) on which every habit scheduled that day was done (and at least one was). */
export function fullHabitDays(list: Habit[], from: number, to: number): number {
  let n = 0;
  for (let t = startOfDay(from); t < to; t = addDays(t, 1)) {
    const due = list.filter((h) => isScheduled(h, t));
    if (due.length && due.every((h) => h.checkins.includes(dayKey(t)))) n++;
  }
  return n;
}
