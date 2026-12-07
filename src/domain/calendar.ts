import { addDays, dayKey } from './dates';

export interface HijriDate {
  y: number;
  m: number; // 1–12
  d: number;
}

const hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });

/** Hijri date (Umm al-Qura) of a Gregorian day, computed on the device. */
export function toHijri(t: number): HijriDate {
  const parts = hijriFmt.formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

export const hijriMonthKey = (h: { y: number; m: number }) => `${h.y}-${String(h.m).padStart(2, '0')}`;

/** Per Hijri month (key "1448-06"): shift its start by -1, 0 or +1 day to follow the local sighting. */
export type HijriAdjustments = Record<string, number>;

export interface HijriStart {
  hijri: { y: number; m: number };
  /** Gregorian day key of the 1st of that Hijri month, after adjustment. */
  day: string;
}

/** Starts of Hijri months that fall within a Gregorian year. */
export function hijriMonthStarts(year: number, adj: HijriAdjustments = {}): HijriStart[] {
  const out: HijriStart[] = [];
  // scan from a few days before Jan 1 so a +1 adjustment can move a start into the year
  let t = new Date(year - 1, 11, 29).getTime();
  const end = new Date(year + 1, 0, 3).getTime();
  while (t < end) {
    const h = toHijri(t);
    if (h.d === 1) {
      const shifted = addDays(t, adj[hijriMonthKey(h)] ?? 0);
      if (new Date(shifted).getFullYear() === year) out.push({ hijri: { y: h.y, m: h.m }, day: dayKey(shifted) });
    }
    t = addDays(t, 1);
  }
  return out;
}

/** Hijri years spanned by a Gregorian year, e.g. [1447, 1448]. */
export function hijriYearsOf(year: number): number[] {
  const a = toHijri(new Date(year, 0, 1).getTime()).y;
  const b = toHijri(new Date(year, 11, 31).getTime()).y;
  return a === b ? [a] : [a, b];
}

/** Hijri month name and year of a Gregorian day, e.g. "Jumada II 1448" / "Jumadilakhir 1448 H". */
export function hijriLabel(t: number, locale: string, withYear = true): string {
  return new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura-nu-latn`, withYear ? { month: 'long', year: 'numeric' } : { month: 'long' }).format(new Date(t));
}

// ---- Indonesian public holidays (bundled yearly JSON) ----

export interface Holiday {
  date: string; // YYYY-MM-DD
  name: { en: string; id: string };
  kind: 'national' | 'cuti'; // cuti bersama = collective leave
}

const files = import.meta.glob<{ default: Holiday[] }>('../data/holidays/id-*.json', { eager: true });

export const HOLIDAYS: Holiday[] = Object.values(files).flatMap((m) => m.default);

export function holidaysIn(year: number, list: Holiday[] = HOLIDAYS): Map<string, Holiday[]> {
  const out = new Map<string, Holiday[]>();
  for (const h of list) if (h.date.startsWith(`${year}-`)) out.set(h.date, [...(out.get(h.date) ?? []), h]);
  return out;
}

export function holidayYears(list: Holiday[] = HOLIDAYS): number[] {
  return [...new Set(list.map((h) => Number(h.date.slice(0, 4))))].sort();
}
