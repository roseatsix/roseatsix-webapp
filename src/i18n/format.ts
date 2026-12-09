import i18n from './index';

/** Intl locale for each UI language ("Senin, 7 Desember" / "Monday, 7 December"). */
export function intlLocale(lang = i18n.language): string {
  return lang === 'id' ? 'id-ID' : 'en-GB';
}

export const fmtDate = (d: Date | number, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(intlLocale(), opts).format(d);

export const fmtTime = (d: Date | number) => new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit' }).format(d);

export const fmtDateTime = (d: Date | number) =>
  new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);

/** "210 KB", "1,2 MB" in the current locale. */
export function fmtBytes(bytes: number): string {
  const mb = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(intlLocale(), { style: 'unit', unit: mb ? 'megabyte' : 'kilobyte', maximumFractionDigits: mb ? 1 : 0 }).format(mb ? bytes / 1024 / 1024 : Math.max(1, bytes / 1024));
}

export const fmtNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(intlLocale(), opts).format(n);

/** Money with the narrow symbol (Rp, $) and the currency's own decimals (none for IDR). */
export const fmtMoney = (amount: number, currency = 'IDR') => {
  const digits = currency === 'IDR' ? 0 : undefined;
  return new Intl.NumberFormat(intlLocale(), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...(digits !== undefined ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) }).format(amount);
};

/** Compact numbers: 86.5k (en) vs 86,5 rb (id). */
export const fmtCompact = (n: number) => new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);

type T = import("i18next").TFunction;

/** 200 -> "3h 20m" / "3j 20m". */
export function fmtDur(t: T, minutes: number): string {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  if (h && m) return t('dur.hm', { h: fmtNumber(h), m: fmtNumber(m) });
  if (h) return t('dur.h', { h: fmtNumber(h) });
  return t('dur.m', { m: fmtNumber(m) });
}

export const fmtPct = (share: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(share);

/** "Today", "Tomorrow", "Yesterday" or "Wed, 9 Dec". */
export function fmtDay(t: T, ts: number, now = Date.now()): string {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const d1 = new Date(ts); d1.setHours(0, 0, 0, 0);
  const diff = Math.round((d1.getTime() - d0.getTime()) / 86_400_000);
  if (diff === 0) return t('common.today');
  if (diff === 1) return t('common.tomorrow');
  if (diff === -1) return t('common.yesterday');
  return fmtDate(ts, { weekday: 'short', day: 'numeric', month: 'short', ...(d1.getFullYear() !== d0.getFullYear() ? { year: 'numeric' } : {}) });
}

/** Weekday short names in the current locale, index 0 = Sunday. */
export const weekdayNames = (style: 'narrow' | 'short' | 'long' = 'short') =>
  Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(intlLocale(), { weekday: style }).format(new Date(2026, 1, 1 + i)));
