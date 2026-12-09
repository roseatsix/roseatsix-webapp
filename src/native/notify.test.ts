import { describe, expect, it } from 'vitest';
import { encodeWindowRepeat } from '../domain/reminderRepeat';
import { notifId, occurrences } from './notify';

const spec = (id: string, fireAt: number, repeat: string | null = null) => ({ id, fireAt, repeat, title: id, body: '', url: '/' });

describe('local notification schedule (APK)', () => {
  const now = Date.UTC(2026, 11, 7, 0, 0); // Monday 07:00 in Jakarta

  it('keeps future one-offs and drops past ones', () => {
    const r = occurrences([spec('a', now + 60_000), spec('b', now - 60_000)], now);
    expect(r.map((x) => x.spec.id)).toEqual(['a']);
  });

  it('lays out a repeating reminder for two weeks, in order and without duplicates', () => {
    const repeat = encodeWindowRepeat({ every: 60, from: '09:00', to: '11:00', days: [1, 2, 3, 4, 5], tz: 'Asia/Jakarta' });
    const first = Date.UTC(2026, 11, 7, 2, 0); // 09:00 Jakarta
    const r = occurrences([spec('j', first, repeat)], now);
    expect(r).toHaveLength(10 * 3); // 10 weekdays x 09:00, 10:00, 11:00
    expect(r[0].at).toBe(first);
    expect(new Set(r.map((x) => x.key)).size).toBe(r.length);
    expect(r.every((x, i) => i === 0 || x.at > r[i - 1].at)).toBe(true);
  });

  it('gives stable positive 31-bit ids', () => {
    expect(notifId('t-1@5')).toBe(notifId('t-1@5'));
    expect(notifId('t-1@5')).not.toBe(notifId('t-1@6'));
    expect(notifId('x')).toBeGreaterThan(0);
    expect(notifId('x')).toBeLessThan(2 ** 31);
  });
});
