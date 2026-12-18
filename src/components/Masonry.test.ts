import { describe, expect, it } from 'vitest';
import { balance } from './Masonry';

describe('balance', () => {
  it('puts each item in the shortest column so far, in order', () => {
    // Today's cards: Next up (tall), Habits, Day summary, Spending, Needs attention.
    expect(balance([440, 220, 150, 170, 170], 2, 24)).toEqual([0, 1, 1, 1, 0]);
    expect(balance([440, 220, 150, 170, 170], 3, 24)).toEqual([0, 1, 2, 2, 1]);
  });

  it('fills left to right when heights tie', () => {
    expect(balance([100, 100, 100], 3)).toEqual([0, 1, 2]);
    expect(balance([], 2)).toEqual([]);
  });
});
