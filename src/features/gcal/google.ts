/**
 * Google Calendar, read-only. Events are kept on this device only (Dexie `gcal` table), never
 * written to Firestore. Pure fetch + parse so it can be tested without Google.
 */
export interface GEvent {
  id: string;
  calendar: string;
  title: string;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
  location: string;
  link: string;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const API = 'https://www.googleapis.com/calendar/v3';

interface ApiEvent {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

/** All-day dates are local calendar days; timed events carry their own offset. */
function when(x: { date?: string; dateTime?: string } | undefined): { t: number; allDay: boolean } | null {
  if (x?.dateTime) return { t: Date.parse(x.dateTime), allDay: false };
  if (x?.date) return { t: new Date(`${x.date}T00:00`).getTime(), allDay: true };
  return null;
}

export function parseEvent(calendar: string, e: ApiEvent): GEvent | null {
  if (e.status === 'cancelled') return null;
  const s = when(e.start);
  if (!s || Number.isNaN(s.t)) return null;
  const end = when(e.end);
  return {
    id: `${calendar}:${e.id}`,
    calendar,
    title: e.summary ?? '',
    startAt: s.t,
    // Google's all-day end date is exclusive; keep the last day it covers.
    endAt: end ? (end.allDay ? end.t - 1 : end.t) : null,
    allDay: s.allDay,
    location: e.location ?? '',
    link: e.htmlLink?.startsWith('https://') ? e.htmlLink : ''
  };
}

async function getJson<T>(fetch: Fetch, url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401 || res.status === 403) throw new Error('gcal-auth');
  if (!res.ok) throw new Error(`gcal-${res.status}`);
  return (await res.json()) as T;
}

export interface GCalendar {
  id: string;
  name: string;
  /** Shown in Google Calendar (or the primary one). */
  selected: boolean;
  colour?: string;
}

export async function listCalendars(fetch: Fetch, token: string): Promise<GCalendar[]> {
  const cals = await getJson<{ items?: { id: string; summary?: string; summaryOverride?: string; selected?: boolean; primary?: boolean; backgroundColor?: string }[] }>(fetch, `${API}/users/me/calendarList?minAccessRole=reader&maxResults=250`, token);
  return (cals.items ?? []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary || c.id, selected: !!(c.selected || c.primary), colour: c.backgroundColor }));
}

/**
 * Events within [from, to) from the given calendar ids, or by default every calendar the user has
 * selected in Google Calendar.
 */
export async function fetchGoogleEvents(fetch: Fetch, token: string, from: number, to: number, only?: string[]): Promise<GEvent[]> {
  const cals = await listCalendars(fetch, token);
  const out: GEvent[] = [];
  for (const c of cals.filter((x) => (only ? only.includes(x.id) : x.selected))) {
    let page: string | undefined;
    do {
      const q = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '2500' });
      if (page) q.set('pageToken', page);
      const r = await getJson<{ items?: ApiEvent[]; nextPageToken?: string }>(fetch, `${API}/calendars/${encodeURIComponent(c.id)}/events?${q}`, token);
      for (const e of r.items ?? []) {
        const g = parseEvent(c.id, e);
        if (g) out.push(g);
      }
      page = r.nextPageToken;
    } while (page);
  }
  return out;
}
