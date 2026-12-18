import type { Firestore } from 'firebase/firestore';
import type { RoseDB } from '../db/dexie';
import { deleteDeviceToken, readDeviceToken, saveDeviceToken } from '../sync/firestoreReminders';
import { isNative } from '../native/platform';

export type PushState = 'on' | 'off' | 'denied' | 'unsupported' | 'needsInstall' | 'notConfigured';

const VAPID = import.meta.env.VITE_FB_VAPID_KEY as string | undefined;

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
const standalone = () => (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

async function deviceId(db: RoseDB): Promise<string> {
  const row = await db.device.get('deviceId');
  if (row) return row.v as string;
  const id = crypto.randomUUID();
  await db.device.put({ k: 'deviceId', v: id });
  return id;
}

/** What the notifications switch should show on this device. */
export async function pushState(db: RoseDB): Promise<PushState> {
  if (isNative) {
    // The APK shows reminders as local notifications scheduled on the phone (no FCM token).
    const p = await (await import('../native/notify')).localPermission();
    if (p === 'denied') return 'denied';
    return (await db.device.get('push'))?.v === true && p === 'granted' ? 'on' : 'off';
  }
  if (!VAPID) return 'notConfigured';
  if (isIOS() && !standalone()) return 'needsInstall';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  const { isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return (await db.device.get('push'))?.v === true && Notification.permission === 'granted' ? 'on' : 'off';
}

async function currentToken(): Promise<string> {
  const [{ getMessaging, getToken }, { app }] = await Promise.all([import('firebase/messaging'), import('../firebase/init')]);
  const reg = await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
}

/** Ask permission, get this device's FCM token and register it. Must run from a tap (iOS). */
export async function enablePush(db: RoseDB, fs: Firestore, uid: string): Promise<PushState> {
  if (isNative) {
    if (!(await (await import('../native/notify')).askLocalPermission())) return 'denied';
    await db.device.put({ k: 'push', v: true });
    return 'on';
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const token = await currentToken();
  await saveDeviceToken(fs, uid, await deviceId(db), token);
  await db.device.bulkPut([{ k: 'push', v: true }, { k: 'pushToken', v: token }]);
  return 'on';
}

export async function disablePush(db: RoseDB, fs: Firestore, uid: string): Promise<PushState> {
  if (isNative) {
    await (await import('../native/notify')).cancelLocal();
    await db.device.put({ k: 'push', v: false });
    return 'off';
  }
  await deleteDeviceToken(fs, uid, await deviceId(db));
  try {
    const [{ getMessaging, deleteToken }, { app }] = await Promise.all([import('firebase/messaging'), import('../firebase/init')]);
    await deleteToken(getMessaging(app));
  } catch {
    /* already gone */
  }
  await db.device.bulkPut([{ k: 'push', v: false }, { k: 'pushToken', v: null }]);
  return 'off';
}

/**
 * On app open and resume: make sure the server has a live token for this device. Tokens rotate,
 * and the reminder worker deletes a device's token once FCM reports it dead (after a service
 * worker update, or when iOS drops the push subscription). Firebase can keep handing back that
 * dead token, so when the server copy is gone, get a fresh one before saving.
 */
export async function refreshPush(db: RoseDB, fs: Firestore, uid: string) {
  if (isNative) return;
  if ((await pushState(db)) !== 'on') return;
  const id = await deviceId(db);
  const onServer = await readDeviceToken(fs, uid, id);
  let token = await currentToken();
  if (!onServer && token === (await db.device.get('pushToken'))?.v) {
    const [{ getMessaging, deleteToken }, { app }] = await Promise.all([import('firebase/messaging'), import('../firebase/init')]);
    await deleteToken(getMessaging(app)).catch(() => undefined);
    token = await currentToken();
  }
  if (onServer !== token) await saveDeviceToken(fs, uid, id, token);
  await db.device.put({ k: 'pushToken', v: token });
}
