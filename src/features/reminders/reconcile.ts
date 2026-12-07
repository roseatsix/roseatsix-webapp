import { openJson, recordAad, sealJson, type Sealed } from '../../crypto/aead';
import type { ReminderSpec } from '../../domain/reminders';

/** users/{uid}/reminders/{id}: plaintext fireAt + repeat, everything else sealed. */
export interface RemoteReminder {
  id: string;
  fireAt: number;
  repeat: string | null;
  payload: Sealed;
}

export interface ReminderStore {
  list(): Promise<RemoteReminder[]>;
  put(r: RemoteReminder): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Reminders with this id prefix are written directly and left alone by reconcile. */
export const MANUAL_PREFIX = 'x-';

/** What the push carries, sealed: title, body and the page to open. */
export interface ReminderPayload {
  t: string;
  b: string;
  u: string;
}

/** Fixed version: reminder payloads aren't versioned records, so the AAD binds owner + id only. */
export const reminderAad = (uid: string, id: string) => recordAad(uid, 'reminders', id, 0);

const samePayload = (a: ReminderPayload, b: ReminderPayload) => a.t === b.t && a.b === b.b && a.u === b.u;

/**
 * Make the remote reminders match `desired`, writing only what changed. A repeating reminder the
 * Worker has already moved forward is left alone as long as its rule is unchanged.
 */
export async function reconcileReminders(store: ReminderStore, key: CryptoKey, uid: string, desired: ReminderSpec[], now: number) {
  const remote = new Map((await store.list()).map((r) => [r.id, r]));
  let written = 0;
  let removed = 0;
  for (const d of desired) {
    const cur = remote.get(d.id);
    remote.delete(d.id);
    const p: ReminderPayload = { t: d.title, b: d.body, u: d.url };
    if (cur && cur.repeat === d.repeat && (cur.fireAt === d.fireAt || (d.repeat !== null && cur.fireAt > now))) {
      const old = await openJson<ReminderPayload>(key, cur.payload, reminderAad(uid, d.id)).catch(() => null);
      if (old && samePayload(old, p)) continue;
    }
    await store.put({ id: d.id, fireAt: d.fireAt, repeat: d.repeat, payload: await sealJson(key, p, reminderAad(uid, d.id)) });
    written++;
  }
  for (const id of remote.keys()) {
    if (id.startsWith(MANUAL_PREFIX)) continue; // one-off reminders written directly (test reminder)
    await store.remove(id);
    removed++;
  }
  return { written, removed };
}

export class MemoryReminderStore implements ReminderStore {
  docs = new Map<string, RemoteReminder>();
  writes = 0;
  async list() {
    return [...this.docs.values()];
  }
  async put(r: RemoteReminder) {
    this.docs.set(r.id, r);
    this.writes++;
  }
  async remove(id: string) {
    this.docs.delete(id);
    this.writes++;
  }
}
