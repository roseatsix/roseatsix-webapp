import { openJson } from '../crypto/aead';
import { reminderAad, type ReminderPayload } from '../features/reminders/reconcile';
import en from '../i18n/locales/en.json';
import id from '../i18n/locales/id.json';

export interface ShownNotification {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Push data from the Worker: owner uid, reminder id and the sealed payload. */
export interface PushData {
  u?: string;
  r?: string;
  iv?: string;
  ct?: string;
}

const fallbackText = (lang: string) => (lang.toLowerCase().startsWith('id') ? id : en).reminders.fallback;

/**
 * Turn a push into what the lock screen shows. The title is decrypted on the device with the key
 * kept in this device's IndexedDB; if that fails (signed out, key removed), a generic text is shown.
 */
export async function reminderNotification(data: PushData, loadKey: (uid: string) => Promise<CryptoKey | null>, lang: string): Promise<ShownNotification> {
  const tag = data.r ?? 'reminder';
  const generic = { title: 'roseatsix', body: fallbackText(lang), url: '/', tag };
  if (!data.u || !data.r || !data.iv || !data.ct) return generic;
  try {
    const key = await loadKey(data.u);
    if (!key) return generic;
    const p = await openJson<ReminderPayload>(key, { iv: data.iv, ct: data.ct }, reminderAad(data.u, data.r));
    return { title: p.t || generic.title, body: p.b, url: p.u.startsWith('/') ? p.u : '/', tag };
  } catch {
    return generic;
  }
}

/** Read the device key straight from IndexedDB (the service worker has no Dexie instance). */
export function loadKeyFromIdb(uid: string): Promise<CryptoKey | null> {
  return new Promise((resolve) => {
    const req = indexedDB.open(`roseatsix-${uid}`);
    req.onupgradeneeded = () => {
      // The database didn't exist: don't create it here.
      req.transaction?.abort();
    };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        if (!db.objectStoreNames.contains('device')) return resolve(null);
        const get = db.transaction('device', 'readonly').objectStore('device').get('dataKey');
        get.onsuccess = () => resolve((get.result?.v as CryptoKey | undefined) ?? null);
        get.onerror = () => resolve(null);
      } finally {
        db.close();
      }
    };
  });
}
