import { dayKey } from '../../domain/dates';

export const toTimeInput = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const toDateInput = (t: number) => dayKey(t);
/** Combine "YYYY-MM-DD" and optional "HH:MM" into a local timestamp. */
export function fromInputs(date: string, time?: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm).getTime();
}

