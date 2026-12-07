import { getRedirectResult, GoogleAuthProvider, reauthenticateWithPopup, reauthenticateWithRedirect } from 'firebase/auth';
import type { RoseDB } from '../../db/dexie';
import { auth, isStandalone } from '../../firebase/init';
import { fetchGoogleEvents, listCalendars, type GCalendar } from './google';

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const PENDING = 'roseatsix.gcalPending';

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

/**
 * A short-lived (1 h) read-only Calendar token for the signed-in Google account. Not stored.
 * Installed iPhone app: goes through a redirect and comes back to Settings (see pendingToken).
 */
export async function requestCalendarToken(): Promise<string | 'redirecting'> {
  const user = auth.currentUser;
  if (!user) throw new Error('signed-out');
  const provider = new GoogleAuthProvider();
  provider.addScope(SCOPE);
  if (isStandalone() && isIOS()) {
    sessionStorage.setItem(PENDING, '1');
    await reauthenticateWithRedirect(user, provider);
    return 'redirecting';
  }
  const res = await reauthenticateWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(res)?.accessToken;
  if (!token) throw new Error('gcal-no-token');
  return token;
}

/** After the iPhone redirect: the token from the result, once. */
export async function pendingToken(): Promise<string | null> {
  if (!sessionStorage.getItem(PENDING)) return null;
  sessionStorage.removeItem(PENDING);
  const res = await getRedirectResult(auth);
  return (res && GoogleAuthProvider.credentialFromResult(res)?.accessToken) || null;
}

export interface GcalStatus {
  at: number;
  count: number;
  /** The Google account (shown on this device only). */
  email?: string | null;
  calendars?: GCalendar[];
}

/** This device's choices (S03): calendars to leave out and how far ahead to import. */
export interface GcalPrefs {
  hidden: string[];
  months: 3 | 6 | 12 | 24;
}
export const DEFAULT_GCAL_PREFS: GcalPrefs = { hidden: [], months: 12 };

export async function gcalPrefs(db: RoseDB): Promise<GcalPrefs> {
  return { ...DEFAULT_GCAL_PREFS, ...((await db.device.get('gcalPrefs'))?.v as Partial<GcalPrefs> | undefined) };
}

/** Replace this device's copy: from the start of last year through the chosen months ahead. */
export async function importGoogleCalendar(db: RoseDB, token: string, now = Date.now()): Promise<GcalStatus> {
  const y = new Date(now).getFullYear();
  const prefs = await gcalPrefs(db);
  const f = (u: string, i?: RequestInit) => fetch(u, i);
  const calendars = await listCalendars(f, token);
  const only = calendars.filter((c) => c.selected && !prefs.hidden.includes(c.id)).map((c) => c.id);
  const d = new Date(now);
  const events = await fetchGoogleEvents(f, token, new Date(y - 1, 0, 1).getTime(), new Date(d.getFullYear(), d.getMonth() + prefs.months, d.getDate()).getTime(), only);
  const status: GcalStatus = { at: now, count: events.length, email: auth.currentUser?.email ?? null, calendars: calendars.filter((c) => c.selected) };
  await db.transaction('rw', db.gcal, db.device, async () => {
    await db.gcal.clear();
    await db.gcal.bulkPut(events);
    await db.device.put({ k: 'gcal', v: status });
  });
  return status;
}

export async function removeGoogleCalendar(db: RoseDB) {
  await db.transaction('rw', db.gcal, db.device, async () => {
    await db.gcal.clear();
    await db.device.delete('gcal');
  });
}
