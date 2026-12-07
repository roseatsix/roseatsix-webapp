import { addDays, dayKey, startOfDay, weekDays } from './dates';

/** A daily or weekly habit; checkins are local day keys ("2026-12-08"). Encrypted like everything else. */
export interface Habit {
  name: string;
  frequency: 'daily' | 'weekly';
  checkins: string[];
  order: number;
  archived: boolean;
}

type WS = 0 | 1;

const weekOf = (t: number, ws: WS) => weekDays(t, ws).map(dayKey);

/** Done for today (daily) or for this week (weekly). */
export function isDone(h: Habit, now: number, ws: WS): boolean {
  if (h.frequency === 'daily') return h.checkins.includes(dayKey(now));
  const week = new Set(weekOf(now, ws));
  return h.checkins.some((k) => week.has(k));
}

/** Check or uncheck for today; a weekly habit unchecks the whole current week. Keeps keys sorted, no duplicates. */
export function toggle(h: Habit, now: number, ws: WS): Habit {
  if (isDone(h, now, ws)) {
    const drop = new Set(h.frequency === 'daily' ? [dayKey(now)] : weekOf(now, ws));
    return { ...h, checkins: h.checkins.filter((k) => !drop.has(k)) };
  }
  return { ...h, checkins: [...new Set([...h.checkins, dayKey(now)])].sort() };
}

/**
 * Consecutive days (daily) or weeks (weekly) done, counting back from now. An open today or this
 * week doesn't break the streak yet: counting starts from yesterday or last week.
 */
export function streak(h: Habit, now: number, ws: WS): number {
  const set = new Set(h.checkins);
  let n = 0;
  if (h.frequency === 'daily') {
    let t = startOfDay(now);
    if (!set.has(dayKey(t))) t = addDays(t, -1);
    while (set.has(dayKey(t))) {
      n++;
      t = addDays(t, -1);
    }
    return n;
  }
  let t = startOfDay(now);
  const has = (x: number) => weekOf(x, ws).some((k) => set.has(k));
  if (!has(t)) t = addDays(t, -7);
  while (has(t)) {
    n++;
    t = addDays(t, -7);
  }
  return n;
}

export function habitsProgress(list: Habit[], now: number, ws: WS) {
  return { done: list.filter((h) => isDone(h, now, ws)).length, total: list.length };
}
