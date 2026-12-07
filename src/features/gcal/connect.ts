import { getRedirectResult, GoogleAuthProvider, reauthenticateWithPopup, reauthenticateWithRedirect } from 'firebase/auth';
import type { RoseDB } from '../../db/dexie';
import { auth, isStandalone } from '../../firebase/init';
import { fetchGoogleEvents } from './google';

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
}

/** Replace this device's copy: last year through next year (what the month and year views show). */
export async function importGoogleCalendar(db: RoseDB, token: string, now = Date.now()): Promise<GcalStatus> {
  const y = new Date(now).getFullYear();
  const events = await fetchGoogleEvents((u, i) => fetch(u, i), token, new Date(y - 1, 0, 1).getTime(), new Date(y + 2, 0, 1).getTime());
  const status = { at: now, count: events.length };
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
