import { describe, expect, it } from 'vitest';
import { bestStreak, doneThisMonth, fullHabitDays, habitDays, isDone, streak, toggle, type Habit } from './habits';

const at = (d: string) => new Date(`${d}T10:00`).getTime();
const h = (p: Partial<Habit>): Habit => ({ name: 'Water', checkins: [], order: 0, archived: false, ...p });

describe('habits', () => {
  it('toggles today only, no duplicates', () => {
    const now = at('2026-12-08');
    const a = toggle(h({}), now);
    expect(a.checkins).toEqual(['2026-12-08']);
    expect(isDone(a, now)).toBe(true);
    expect(isDone(a, at('2026-12-09'))).toBe(false);
    expect(toggle(a, now).checkins).toEqual([]);
  });

  it('daily streak counts back from today, or from yesterday while today is open', () => {
    const x = h({ checkins: ['2026-12-04', '2026-12-06', '2026-12-07'] });
    expect(streak(x, at('2026-12-08'))).toBe(2);
    expect(streak(toggle(x, at('2026-12-08')), at('2026-12-08'))).toBe(3);
    expect(streak(x, at('2026-12-09'))).toBe(0);
  });

  it('legacy weekly habits read as daily', () => {
    expect(habitDays(h({ frequency: 'weekly' }))).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('weekday habits skip the weekend in streaks', () => {
    // 2026-12-04 Fri, 05 Sat, 06 Sun, 07 Mon
    const x = h({ repeat: 'weekdays', checkins: ['2026-12-03', '2026-12-04', '2026-12-07'] });
    expect(streak(x, at('2026-12-07'))).toBe(3);
    expect(bestStreak(x)).toBe(3);
  });

  it('custom days, best streak and month count', () => {
    const x = h({ repeat: 'custom', days: [1, 3], checkins: ['2026-11-30', '2026-12-02', '2026-12-09'] }); // Mon, Wed, Wed
    expect(streak(x, at('2026-12-10'))).toBe(1); // Mon 07 missed
    expect(bestStreak(x)).toBe(2);
    expect(doneThisMonth(x, at('2026-12-20'))).toBe(2);
  });

  it('full habit days need every scheduled habit done', () => {
    const a = h({ checkins: ['2026-12-07', '2026-12-08'] });
    const b = h({ repeat: 'custom', days: [1], checkins: ['2026-12-07'] }); // Mondays
    expect(fullHabitDays([a, b], at('2026-12-07'), at('2026-12-10'))).toBe(2);
  });
});
