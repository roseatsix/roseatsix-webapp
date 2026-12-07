import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentData,
  type Firestore
} from 'firebase/firestore';
import type { KeyringDoc } from '../crypto/keyring';
import type { CollectionName, RemoteDoc, RemoteWrite } from '../db/types';
import type { Remote } from './remote';

export interface Usage {
  reads: number;
  writes: number;
}

function toRemote(data: DocumentData): RemoteDoc {
  const u = data.updatedAt as Timestamp | null;
  return {
    id: data.id,
    createdAt: data.createdAt,
    updatedAt: u ? u.toMillis() : 0,
    deleted: data.deleted,
    version: data.version,
    payload: { iv: data.payload.iv, ct: data.payload.ct }
  };
}

/** Firestore at users/{uid}/{collection}/{id}. Only ciphertext and the allowed metadata are written. */
export class FirestoreRemote implements Remote {
  readonly usage: Usage = { reads: 0, writes: 0 };

  constructor(
    private fs: Firestore,
    private uid: string
  ) {}

  private col(c: string) {
    return collection(this.fs, 'users', this.uid, c);
  }

  private keyringRef() {
    return doc(this.fs, 'users', this.uid, 'keyring', 'main');
  }

  async transact(c: CollectionName, id: string, decide: (cur: RemoteDoc | null) => Promise<RemoteWrite | null>) {
    const ref = doc(this.col(c), id);
    await runTransaction(this.fs, async (tx) => {
      const snap = await tx.get(ref);
      this.usage.reads++;
      const w = await decide(snap.exists() ? toRemote(snap.data()) : null);
      if (w) {
        tx.set(ref, {
          id: w.id,
          createdAt: w.createdAt,
          updatedAt: serverTimestamp(),
          deleted: w.deleted,
          version: w.version,
          payload: { iv: w.payload.iv, ct: w.payload.ct }
        });
        this.usage.writes++;
      }
    });
  }

  private sinceQuery(c: CollectionName, sinceMs: number) {
    return query(this.col(c), where('updatedAt', '>', Timestamp.fromMillis(sinceMs)), orderBy('updatedAt'));
  }

  async pullSince(c: CollectionName, sinceMs: number) {
    const snap = await getDocs(this.sinceQuery(c, sinceMs));
    this.usage.reads += Math.max(1, snap.size); // an empty query still costs one read
    return snap.docs.map((d) => toRemote(d.data()));
  }

  listen(c: CollectionName, sinceMs: number, onDocs: (d: RemoteDoc[]) => void, onError: (e: unknown) => void) {
    return onSnapshot(
      this.sinceQuery(c, sinceMs),
      (snap) => {
        const changed = snap
          .docChanges()
          .filter((ch) => ch.type !== 'removed' && !ch.doc.metadata.hasPendingWrites)
          .map((ch) => toRemote(ch.doc.data()));
        this.usage.reads += changed.length;
        if (changed.length) onDocs(changed);
      },
      onError
    );
  }

  async getKeyring() {
    const snap = await getDoc(this.keyringRef());
    this.usage.reads++;
    return snap.exists() ? (snap.data() as KeyringDoc) : null;
  }

  async putKeyring(k: KeyringDoc, expectExisting: boolean) {
    const ref = this.keyringRef();
    await runTransaction(this.fs, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists() !== expectExisting) throw new Error(expectExisting ? 'keyring-missing' : 'keyring-exists');
      tx.set(ref, k);
    });
    this.usage.writes++;
  }
}
