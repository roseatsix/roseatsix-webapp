/**
 * Repeat rules for reminders, as stored in plaintext `repeat` so the Cloudflare Worker can move
 * `fireAt` forward without reading any user content. Pure: shared by the app and the Worker.
 *
 * Journal format: `j1|<every minutes>|<from HH:MM>|<to HH:MM>|<weekday digits 0-6>|<IANA time zone>`
 * e.g. `j1|120|09:00|17:00|12345|Asia/Jakarta` = every 2 h from 09:00 to 17:00, Monday–Friday.
 */
export interface WindowRepeat {
  every: number;
  from: string;
  to: string;
  days: number[];
  tz: string;
}

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const toMin = (hm: string) => {
  const m = HM.exec(hm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

export function encodeWindowRepeat(r: WindowRepeat): string {
  return `j1|${r.every}|${r.from}|${r.to}|${[...new Set(r.days)].sort().join('')}|${r.tz}`;
}

export function parseRepeat(s: string): WindowRepeat | null {
  const p = s.split('|');
  if (p.length !== 6 || p[0] !== 'j1') return null;
  const every = Number(p[1]);
  const days = [...p[4]].map(Number);
  if (!Number.isInteger(every) || every < 15 || every > 24 * 60) return null;
  if (Number.isNaN(toMin(p[2])) || Number.isNaN(toMin(p[3])) || toMin(p[2]) > toMin(p[3])) return null;
  if (!days.length || days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: p[5] });
  } catch {
    return null;
  }
  return { every, from: p[2], to: p[3], days, tz: p[5] };
}

const fmts = new Map<string, Intl.DateTimeFormat>();
export function wall(t: number, tz: string) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    fmts.set(tz, f);
  }
  const o: Record<string, number> = {};
  for (const x of f.formatToParts(t)) if (x.type !== 'literal') o[x.type] = Number(x.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** UTC ms for a wall-clock time in `tz` (two passes handle offset changes). */
export function wallToUtc(y: number, mo: number, d: number, minutes: number, tz: string) {
  const guess = Date.UTC(y, mo - 1, d, 0, minutes);
  const off = (t: number) => {
    const w = wall(t, tz);
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(t / 1000) * 1000;
  };
  const first = guess - off(guess);
  return guess - off(first);
}

/** The first slot strictly after `after`, or null if the rule is invalid. */
export function nextFire(repeat: string, after: number): number | null {
  const r = parseRepeat(repeat);
  if (!r) return null;
  const w = wall(after, r.tz);
  const from = toMin(r.from), to = toMin(r.to);
  for (let i = 0; i <= 7; i++) {
    const day = new Date(Date.UTC(w.year, w.month - 1, w.day + i));
    if (!r.days.includes(day.getUTCDay())) continue;
    for (let m = from; m <= to; m += r.every) {
      const t = wallToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), m, r.tz);
      if (t > after) return t;
    }
  }
  return null;
}
