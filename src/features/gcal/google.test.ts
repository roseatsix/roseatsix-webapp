import { describe, expect, it } from 'vitest';
import { fetchGoogleEvents, parseEvent } from './google';

describe('Google Calendar import', () => {
  it('parses timed and all-day events; skips cancelled ones', () => {
    expect(parseEvent('primary', { id: 'a', summary: 'Standup', start: { dateTime: '2026-12-08T09:00:00+07:00' }, end: { dateTime: '2026-12-08T09:15:00+07:00' }, htmlLink: 'https://calendar.google.com/x' }))
      .toEqual({ id: 'primary:a', calendar: 'primary', title: 'Standup', startAt: Date.parse('2026-12-08T02:00:00Z'), endAt: Date.parse('2026-12-08T02:15:00Z'), allDay: false, location: '', link: 'https://calendar.google.com/x' });
    const allDay = parseEvent('c', { id: 'b', start: { date: '2026-12-24' }, end: { date: '2026-12-26' }, htmlLink: 'javascript:alert(1)' })!;
    expect(allDay.allDay).toBe(true);
    expect(allDay.startAt).toBe(new Date('2026-12-24T00:00').getTime());
    expect(allDay.endAt).toBe(new Date('2026-12-26T00:00').getTime() - 1);
    expect(allDay.link).toBe('');
    expect(parseEvent('c', { id: 'x', status: 'cancelled', start: { date: '2026-12-24' } })).toBeNull();
    expect(parseEvent('c', { id: 'y' })).toBeNull();
  });

  it('reads selected calendars, follows pages, and maps auth errors', async () => {
    const urls: string[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      urls.push(url);
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer TK');
      const json = (x: unknown) => new Response(JSON.stringify(x));
      if (url.includes('calendarList')) return json({ items: [{ id: 'primary', primary: true }, { id: 'hidden@x', selected: false }, { id: 'team@group', selected: true }] });
      if (url.includes('/primary/events') && !url.includes('pageToken')) return json({ items: [{ id: '1', summary: 'A', start: { date: '2026-01-01' } }], nextPageToken: 'p2' });
      if (url.includes('/primary/events')) return json({ items: [{ id: '2', summary: 'B', start: { date: '2026-01-02' } }] });
      return json({ items: [{ id: '3', summary: 'C', start: { dateTime: '2026-01-03T10:00:00Z' } }] });
    };
    const ev = await fetchGoogleEvents(fetch, 'TK', 0, Date.parse('2028-01-01'));
    expect(ev.map((e) => e.id)).toEqual(['primary:1', 'primary:2', 'team@group:3']);
    expect(urls.some((u) => u.includes('hidden'))).toBe(false);
    expect(urls.find((u) => u.includes('team%40group'))).toContain('singleEvents=true');

    await expect(fetchGoogleEvents(async () => new Response('', { status: 401 }), 'bad', 0, 1)).rejects.toThrow('gcal-auth');
  });
});
