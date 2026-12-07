// Local-time date helpers. A "day key" is YYYY-MM-DD in the device's time zone.

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export function startOfDay(t: number | Date): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Start of the next day (DST-safe: uses the calendar, not +24 h). */
export function endOfDay(t: number | Date): number {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function addDays(t: number, n: number): number {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromDayKey(k: string): number {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function sameDay(a: number, b: number) {
  return startOfDay(a) === startOfDay(b);
}

/** The 7 days of the week containing t, starting on weekStart (0 = Sunday). */
export function weekDays(t: number, weekStart: 0 | 1): number[] {
  const s = startOfDay(t);
  const dow = new Date(s).getDay();
  const back = (dow - weekStart + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(s, i - back));
}

export function daysInMonth(y: number, m0: number) {
  return new Date(y, m0 + 1, 0).getDate();
}

/** "HH:MM" -> minutes after midnight. */
export function hm(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}
