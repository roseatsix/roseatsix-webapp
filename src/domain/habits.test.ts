import { describe, expect, it } from 'vitest';
import { habitsProgress, isDone, streak, toggle, type Habit } from './habits';

const at = (d: string) => new Date(`${d}T10:00`).getTime();
const h = (p: Partial<Habit>): Habit => ({ name: 'Water', frequency: 'daily', checkins: [], order: 0, archived: false, ...p });

describe('habits', () => {
  it('daily: toggles today only, no duplicates', () => {
    const now = at('2026-12-08');
    const a = toggle(h({}), now, 1);
    expect(a.checkins).toEqual(['2026-12-08']);
    expect(isDone(a, now, 1)).toBe(true);
    expect(isDone(a, at('2026-12-09'), 1)).toBe(false);
    expect(toggle(a, now, 1).checkins).toEqual([]);
  });

  it('daily streak counts back from today, or from yesterday while today is open', () => {
    const x = h({ checkins: ['2026-12-04', '2026-12-06', '2026-12-07'] });
    expect(streak(x, at('2026-12-08'), 1)).toBe(2);
    expect(streak(toggle(x, at('2026-12-08'), 1), at('2026-12-08'), 1)).toBe(3);
    expect(streak(x, at('2026-12-09'), 1)).toBe(0);
  });

  it('weekly: any day this week counts; unchecking clears the week; streak by weeks', () => {
    // Monday-start weeks: 2026-12-07 (Mon) … 2026-12-13 (Sun).
    const w = h({ frequency: 'weekly', checkins: ['2026-11-25', '2026-12-02', '2026-12-09'] });
    expect(isDone(w, at('2026-12-13'), 1)).toBe(true);
    expect(isDone(w, at('2026-12-14'), 1)).toBe(false);
    expect(streak(w, at('2026-12-13'), 1)).toBe(3);
    expect(streak(w, at('2026-12-15'), 1)).toBe(3); // this week still open
    expect(toggle(w, at('2026-12-12'), 1).checkins).toEqual(['2026-11-25', '2026-12-02']);
    // Sunday-start weeks put 2026-12-13 (Sun) in a new week.
    expect(isDone(w, at('2026-12-13'), 0)).toBe(false);
  });

  it('progress counts habits done for today or this week', () => {
    const now = at('2026-12-08');
    expect(habitsProgress([h({ checkins: ['2026-12-08'] }), h({}), h({ frequency: 'weekly', checkins: ['2026-12-07'] })], now, 1)).toEqual({ done: 2, total: 3 });
  });
});
