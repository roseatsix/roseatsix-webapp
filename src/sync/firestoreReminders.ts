import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { RemoteReminder, ReminderStore } from '../features/reminders/reconcile';

/** users/{uid}/reminders on Firestore. Only fireAt, repeat, payload and the server time are written. */
export class FirestoreReminderStore implements ReminderStore {
  constructor(
    private fs: Firestore,
    private uid: string
  ) {}

  private col() {
    return collection(this.fs, 'users', this.uid, 'reminders');
  }

  async list(): Promise<RemoteReminder[]> {
    const snap = await getDocs(this.col());
    return snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, fireAt: x.fireAt, repeat: x.repeat ?? null, payload: { iv: x.payload.iv, ct: x.payload.ct } };
    });
  }

  async put(r: RemoteReminder) {
    await setDoc(doc(this.col(), r.id), { fireAt: r.fireAt, repeat: r.repeat, payload: { iv: r.payload.iv, ct: r.payload.ct }, updatedAt: serverTimestamp() });
  }

  async remove(id: string) {
    await deleteDoc(doc(this.col(), id));
  }
}

/** Counts for the Notifications card: registered devices and scheduled reminders. */
export async function pushCounts(fs: Firestore, uid: string) {
  const [d, r] = await Promise.all([
    getCountFromServer(collection(fs, 'users', uid, 'devices')),
    getCountFromServer(collection(fs, 'users', uid, 'reminders'))
  ]);
  return { devices: d.data().count, reminders: r.data().count };
}

/** Register (or refresh) this device's FCM token; delete it to stop pushes here. */
export async function saveDeviceToken(fs: Firestore, uid: string, deviceId: string, token: string) {
  await setDoc(doc(fs, 'users', uid, 'devices', deviceId), { token, updatedAt: serverTimestamp() });
}

/** The token stored for this device, or null when there is none (the reminder worker deletes dead ones). */
export async function readDeviceToken(fs: Firestore, uid: string, deviceId: string): Promise<string | null> {
  const snap = await getDoc(doc(fs, 'users', uid, 'devices', deviceId));
  return snap.exists() ? ((snap.data().token as string | undefined) ?? null) : null;
}

export async function deleteDeviceToken(fs: Firestore, uid: string, deviceId: string) {
  await deleteDoc(doc(fs, 'users', uid, 'devices', deviceId));
}
