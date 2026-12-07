import { describe, expect, it } from 'vitest';
import { hijriMonthStarts, hijriYearsOf, holidaysIn, toHijri, type Holiday } from './calendar';
import { addDays, dayKey, endOfDay, fromDayKey, startOfDay, weekDays } from './dates';
import { buildDayLog, splitMinutes, type TimedEntry } from './journal';
import { nextAfter, nextOccurrence } from './repeat';
import { SearchIndex } from './search';
import { allTags, linksOf, normalizeTag, parseTags } from './tags';
import { doneTasks, inboxTasks, isOverdue, subtaskProgress, tasksByCategory, todayProgress, todayTasks, upcomingTasks, type TaskRow } from './tasks';
import type { JournalEntry, Task } from './types';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const ymdhm = (t: number) => {
  const d = new Date(t);
  return `${dayKey(t)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

describe('dates', () => {
  it('day keys round-trip and weeks start on the chosen day', () => {
    const t = at(2026, 12, 7, 15, 30); // Monday
    expect(dayKey(t)).toBe('2026-12-07');
    expect(fromDayKey('2026-12-07')).toBe(startOfDay(t));
    expect(endOfDay(t)).toBe(at(2026, 12, 8));
    expect(weekDays(t, 0).map(dayKey)[0]).toBe('2026-12-06'); // Sunday
    expect(weekDays(t, 1).map(dayKey)[0]).toBe('2026-12-07'); // Monday
    expect(weekDays(t, 0)).toHaveLength(7);
  });
});

describe('journal day log', () => {
  const e = (id: string, h: number, m: number, cat: string | null): TimedEntry => ({
    id,
    entry: { timestamp: at(2026, 12, 7, h, m), categoryId: cat, text: id, promptAnswers: [], mood: null, taskId: null, tags: [], links: [] } as JournalEntry
  });

  it('attributes the time between entries to the later entry and shows long spans as gaps', () => {
    const log = buildDayLog([e('c', 11, 40, 'work'), e('a', 8, 30, 'health'), e('b', 10, 5, 'study'), e('d', 15, 0, 'work')]);
    expect(log.items.map((i) => (i.kind === 'entry' ? i.id : `gap${i.minutes}`))).toEqual(['a', 'b', 'c', 'gap200', 'd']);
    // a: day start (0), b: 95 min study, c: 95 min work, d: 200 min > 2 h -> not logged
    expect(log.loggedMinutes).toBe(190);
    expect(log.unloggedMinutes).toBe(200);
    expect(log.byCategory).toEqual([
      { categoryId: 'study', minutes: 95, share: 0.5 },
      { categoryId: 'work', minutes: 95, share: 0.5 }
    ]);
  });

  it('shows the time since the last entry for today', () => {
    const log = buildDayLog([e('a', 11, 0, 'work')], { now: at(2026, 12, 7, 11, 40) });
    expect(log.items.at(-1)).toMatchObject({ kind: 'gap', minutes: 40, trailing: true });
    const short = buildDayLog([e('a', 11, 0, 'work')], { now: at(2026, 12, 7, 11, 20) });
    expect(short.items).toHaveLength(1);
  });

  it('handles an empty day and splits minutes', () => {
    expect(buildDayLog([])).toMatchObject({ items: [], loggedMinutes: 0, entries: 0, byCategory: [] });
    expect(splitMinutes(200)).toEqual({ h: 3, m: 20 });
  });
});

describe('repeat rules', () => {
  it('daily, every N days, keeps the time', () => {
    expect(ymdhm(nextAfter(at(2026, 12, 7, 17), { freq: 'daily', interval: 1 }))).toBe('2026-12-08 17:00');
    expect(ymdhm(nextAfter(at(2026, 12, 30, 9), { freq: 'daily', interval: 3 }))).toBe('2027-01-02 09:00');
  });

  it('weekly on chosen weekdays, and every 2 weeks', () => {
    const monWedFri = { freq: 'weekly' as const, interval: 1, weekdays: [1, 3, 5] };
    expect(dayKey(nextAfter(at(2026, 12, 7), monWedFri))).toBe('2026-12-09'); // Mon -> Wed
    expect(dayKey(nextAfter(at(2026, 12, 11), monWedFri))).toBe('2026-12-14'); // Fri -> Mon
    expect(dayKey(nextAfter(at(2026, 12, 11), { ...monWedFri, interval: 2 }))).toBe('2026-12-21');
    expect(dayKey(nextAfter(at(2026, 12, 7), { freq: 'weekly', interval: 1 }))).toBe('2026-12-14'); // same weekday
  });

  it('monthly clamps to month end without drifting', () => {
    const r = { freq: 'monthly' as const, interval: 1 };
    const jan31 = at(2027, 1, 31, 8);
    const feb = nextAfter(jan31, r, jan31);
    expect(dayKey(feb)).toBe('2027-02-28');
    expect(dayKey(nextAfter(feb, r, jan31))).toBe('2027-03-31');
    expect(dayKey(nextAfter(at(2028, 1, 31), r))).toBe('2028-02-29'); // leap year
  });

  it('yearly on 29 Feb falls back to 28 Feb', () => {
    const r = { freq: 'yearly' as const, interval: 1 };
    const leap = at(2028, 2, 29);
    expect(dayKey(nextAfter(leap, r, leap))).toBe('2029-02-28');
    expect(dayKey(nextAfter(at(2029, 2, 28), r, leap))).toBe('2030-02-28');
    expect(dayKey(nextAfter(at(2031, 2, 28), r, leap))).toBe('2032-02-29');
  });

  it('completing a late repeating task skips past occurrences', () => {
    const due = at(2026, 12, 1, 9);
    expect(ymdhm(nextOccurrence(due, { freq: 'daily', interval: 1 }, at(2026, 12, 7, 14)))).toBe('2026-12-07 09:00');
    expect(dayKey(nextOccurrence(due, { freq: 'weekly', interval: 1 }, at(2026, 12, 20)))).toBe('2026-12-22');
  });
});

describe('task views', () => {
  const now = at(2026, 12, 7, 12);
  const task = (p: Partial<Task>): Task => ({ title: 'x', notes: '', dueAt: null, allDay: false, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], subtasks: [], doneAt: null, tags: [], links: [], ...p });
  const rows: TaskRow[] = [
    { id: 'late', task: task({ title: 'late', dueAt: at(2026, 12, 6, 9) }) },
    { id: 'morning', task: task({ title: 'morning', dueAt: at(2026, 12, 7, 9) }) },
    { id: 'evening', task: task({ title: 'evening', dueAt: at(2026, 12, 7, 17), priority: 3, categoryId: 'work' }) },
    { id: 'allday', task: task({ title: 'allday', dueAt: at(2026, 12, 7), allDay: true }) },
    { id: 'tomorrow', task: task({ title: 'tomorrow', dueAt: at(2026, 12, 8, 9), categoryId: 'work' }) },
    { id: 'inbox-hi', task: task({ title: 'b', priority: 3 }) },
    { id: 'inbox-lo', task: task({ title: 'a' }) },
    { id: 'done', task: task({ title: 'done', dueAt: at(2026, 12, 7, 8), doneAt: at(2026, 12, 7, 10) }) },
    { id: 'done-old', task: task({ title: 'old', doneAt: at(2026, 11, 1) }) }
  ];
  const ids = (r: TaskRow[]) => r.map((x) => x.id);

  it('overdue: timed tasks past their time, all-day tasks only from earlier days', () => {
    expect(isOverdue(rows[0].task, now)).toBe(true);
    expect(isOverdue(rows[1].task, now)).toBe(true); // 09:00 today, now 12:00
    expect(isOverdue(rows[3].task, now)).toBe(false); // all day today
    expect(isOverdue(rows[7].task, now)).toBe(false); // done
  });

  it('sorts each view', () => {
    expect(ids(todayTasks(rows, now))).toEqual(['late', 'morning', 'allday', 'evening']);
    expect(ids(upcomingTasks(rows, now))).toEqual(['tomorrow']);
    expect(ids(inboxTasks(rows))).toEqual(['inbox-hi', 'inbox-lo']);
    expect(ids(doneTasks(rows))).toEqual(['done', 'done-old']);
    expect(ids(tasksByCategory(rows, now).get('work')!)).toEqual(['evening', 'tomorrow']);
    expect(todayProgress(rows, now)).toEqual({ done: 1, total: 5, overdue: 2 });
  });

  it('subtask progress', () => {
    const t = task({ subtasks: [1, 2, 3, 4, 5].map((i) => ({ id: `${i}`, title: `${i}`, done: i <= 2 })) });
    expect(subtaskProgress(t)).toEqual({ done: 2, total: 5, share: 0.4 });
    expect(subtaskProgress(task({}))).toEqual({ done: 0, total: 0, share: 0 });
  });
});

describe('calendar', () => {
  it('computes Hijri dates with Umm al-Qura', () => {
    expect(toHijri(at(2026, 12, 7))).toEqual({ y: 1448, m: 6, d: 27 });
    expect(hijriYearsOf(2026)).toEqual([1447, 1448]);
  });

  it('finds Hijri month starts in a year and applies ±1 day adjustments', () => {
    const starts = hijriMonthStarts(2026);
    expect(starts.length).toBeGreaterThanOrEqual(12);
    expect(starts.every((s) => s.day.startsWith('2026-'))).toBe(true);
    const ramadan = starts.find((s) => s.hijri.y === 1447 && s.hijri.m === 9)!;
    expect(toHijri(fromDayKey(ramadan.day))).toMatchObject({ m: 9, d: 1 });
    const adjusted = hijriMonthStarts(2026, { '1447-09': 1 }).find((s) => s.hijri.y === 1447 && s.hijri.m === 9)!;
    expect(adjusted.day).toBe(dayKey(addDays(fromDayKey(ramadan.day), 1)));
  });

  it('groups holidays by day for a year', () => {
    const list: Holiday[] = [
      { date: '2026-12-25', name: { en: 'Christmas', id: 'Natal' }, kind: 'national' },
      { date: '2026-12-24', name: { en: 'Christmas leave', id: 'Cuti bersama Natal' }, kind: 'cuti' },
      { date: '2027-01-01', name: { en: 'New Year', id: 'Tahun Baru' }, kind: 'national' }
    ];
    const m = holidaysIn(2026, list);
    expect([...m.keys()].sort()).toEqual(['2026-12-24', '2026-12-25']);
  });
});

describe('search', () => {
  it('finds by prefix and typo, filters by module, tag and date', () => {
    const idx = new SearchIndex();
    idx.replaceAll([
      { key: 'journalEntries/1', module: 'journal', title: '', text: 'Selesai rapat perencanaan dengan tim', tags: ['work'], date: at(2026, 12, 7) },
      { key: 'tasks/1', module: 'tasks', title: 'Perpanjang SIM', text: 'bawa KTP', tags: ['admin'], date: at(2026, 12, 9) },
      { key: 'tasks/2', module: 'tasks', title: 'Finish chapter 3 draft', text: '', tags: ['study'], date: null }
    ]);
    expect(idx.search('perenc').map((d) => d.key)).toEqual(['journalEntries/1']);
    expect(idx.search('chaptr').map((d) => d.key)).toEqual(['tasks/2']);
    expect(idx.search('sim', { modules: ['journal'] })).toEqual([]);
    expect(idx.search('ktp', { tag: 'admin' }).map((d) => d.key)).toEqual(['tasks/1']);
    expect(idx.search('ktp', { from: at(2026, 12, 10) })).toEqual([]);
    // No words: everything that matches the filters, newest first.
    const all = idx.search('  ');
    expect(all.length).toBe(idx.size);
    expect(all.map((d) => d.date ?? 0)).toEqual([...all.map((d) => d.date ?? 0)].sort((a, b) => b - a));
    expect(idx.search('', { tag: 'admin' }).every((d) => d.tags.includes('admin'))).toBe(true);
  });
});

describe('tags and links', () => {
  it('normalises tags and builds the shared list', () => {
    expect(normalizeTag(' #Work Trip ')).toBe('work-trip');
    expect(parseTags('#a, B  a')).toEqual(['a', 'b']);
    expect(allTags([{ tags: ['a', 'b'] }, { tags: ['b'] }, {}])).toEqual([{ tag: 'b', count: 2 }, { tag: 'a', count: 1 }]);
  });

  it('shows links both ways', () => {
    const task = { collection: 'tasks', id: 't1', links: [{ collection: 'events', id: 'e1' }] };
    const entry = { collection: 'journalEntries', id: 'j1', links: [{ collection: 'tasks', id: 't1' }] };
    expect(linksOf(task, [task, entry]).map((l) => l.id).sort()).toEqual(['e1', 'j1']);
  });
});


describe('bundled holidays', () => {
  it('match the SKB totals and are valid dates', async () => {
    const { HOLIDAYS } = await import('./calendar');
    const count = (y: number, k: string) => HOLIDAYS.filter((h) => h.date.startsWith(`${y}-`) && h.kind === k).length;
    expect([count(2026, 'national'), count(2026, 'cuti')]).toEqual([17, 8]);
    expect([count(2027, 'national'), count(2027, 'cuti')]).toEqual([18, 8]);
    for (const h of HOLIDAYS) expect(dayKey(fromDayKey(h.date))).toBe(h.date);
  });
});
