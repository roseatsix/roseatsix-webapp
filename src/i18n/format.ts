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

export const fmtNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(intlLocale(), opts).format(n);

export const fmtMoney = (amount: number, currency = 'IDR') =>
  new Intl.NumberFormat(intlLocale(), { style: 'currency', currency, maximumFractionDigits: currency === 'IDR' ? 0 : 2 }).format(amount);

/** Compact numbers: 86.5k (en) vs 86,5 rb (id). */
export const fmtCompact = (n: number) => new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
