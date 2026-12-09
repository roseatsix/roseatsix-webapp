import { describe, expect, it } from 'vitest';
import { catPose } from './cat';

const at = (h: number) => new Date(2026, 11, 9, h, 0).getTime();

describe('Poppy on Today', () => {
  it('sits during the day and sleeps at night', () => {
    expect(catPose(at(10), 2, 0)).toBe('sitting');
    expect(catPose(at(20), 2, 0)).toBe('sitting');
    expect(catPose(at(21), 2, 0)).toBe('sleeping');
    expect(catPose(at(5), 0, 0)).toBe('sleeping');
  });
  it("sleeps once today's tasks are all done, not on a day with none", () => {
    expect(catPose(at(14), 0, 3)).toBe('sleeping');
    expect(catPose(at(14), 0, 0)).toBe('sitting');
    expect(catPose(at(14), 1, 3)).toBe('sitting');
  });
});
