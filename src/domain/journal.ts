import { HOUR, MIN } from './dates';
import type { JournalEntry } from './types';

export interface TimedEntry {
  id: string;
  entry: JournalEntry;
}

export type TimelineItem =
  | { kind: 'entry'; id: string; entry: JournalEntry; minutes: number } // minutes attributed to this entry's category
  | { kind: 'gap'; from: number; to: number; minutes: number; trailing: boolean };

export interface DayLog {
  items: TimelineItem[]; // oldest first
  byCategory: { categoryId: string | null; minutes: number; share: number }[]; // largest first
  loggedMinutes: number;
  unloggedMinutes: number;
  entries: number;
}

export interface DayLogOptions {
  /** Spans longer than this between two entries count as not logged (default 2 h). */
  maxSpanMs?: number;
  /** Only gaps at least this long are shown (default 30 min). */
  minGapMs?: number;
  /** For today: show the time since the last entry as a trailing gap. */
  now?: number;
}

/**
 * Interstitial journaling: each entry closes the activity since the previous entry,
 * so the time between two entries belongs to the later entry's category
 * ("What did I just finish?"). Spans over maxSpan are shown as unlogged gaps instead.
 */
export function buildDayLog(entries: TimedEntry[], opts: DayLogOptions = {}): DayLog {
  const maxSpan = opts.maxSpanMs ?? 2 * HOUR;
  const minGap = opts.minGapMs ?? 30 * MIN;
  const sorted = [...entries].sort((a, b) => a.entry.timestamp - b.entry.timestamp);
  const items: TimelineItem[] = [];
  const cat = new Map<string | null, number>();
  let logged = 0;
  let unlogged = 0;

  sorted.forEach((e, i) => {
    let minutes = 0;
    if (i > 0) {
      const prev = sorted[i - 1].entry.timestamp;
      const span = e.entry.timestamp - prev;
      if (span > maxSpan) {
        const m = Math.round(span / MIN);
        unlogged += m;
        if (span >= minGap) items.push({ kind: 'gap', from: prev, to: e.entry.timestamp, minutes: m, trailing: false });
      } else {
        minutes = Math.round(span / MIN);
      }
    }
    items.push({ kind: 'entry', id: e.id, entry: e.entry, minutes });
    if (minutes > 0) {
      logged += minutes;
      cat.set(e.entry.categoryId, (cat.get(e.entry.categoryId) ?? 0) + minutes);
    }
  });

  if (opts.now !== undefined && sorted.length) {
    const last = sorted[sorted.length - 1].entry.timestamp;
    const span = opts.now - last;
    if (span >= minGap) items.push({ kind: 'gap', from: last, to: opts.now, minutes: Math.round(span / MIN), trailing: true });
  }

  const byCategory = [...cat.entries()]
    .map(([categoryId, minutes]) => ({ categoryId, minutes, share: logged ? minutes / logged : 0 }))
    .sort((a, b) => b.minutes - a.minutes);

  return { items, byCategory, loggedMinutes: logged, unloggedMinutes: unlogged, entries: sorted.length };
}

/** "3h 20m" style split, numbers only; the UI formats the units through i18n. */
export function splitMinutes(m: number): { h: number; m: number } {
  return { h: Math.floor(m / 60), m: m % 60 };
}
