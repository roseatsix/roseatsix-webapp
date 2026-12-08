import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, type Firestore } from 'firebase/firestore';
import type { Sealed } from '../crypto/aead';
import { openShare, sealShare, SHARE_DAYS, type ShareSnapshot } from '../domain/share';

/** Publish a snapshot at shares/{id}; returns the link (key after #, never sent anywhere). */
export async function publishShare(db: Firestore, uid: string, snap: ShareSnapshot): Promise<{ id: string; url: string }> {
  const id = crypto.randomUUID().replace(/-/g, '');
  const { key, payload } = await sealShare(id, snap);
  await setDoc(doc(db, 'shares', id), { owner: uid, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + SHARE_DAYS * 86400_000), payload });
  return { id, url: shareUrl(id, key) };
}

export const shareUrl = (id: string, key: string) => `${location.origin}/s/${id}#${key}`;

export async function revokeShare(db: Firestore, id: string) {
  await deleteDoc(doc(db, 'shares', id));
}

/** The snapshot behind a link, or null when it was revoked, has expired or the key is wrong. */
export async function readShare(db: Firestore, id: string, key: string): Promise<{ snap: ShareSnapshot; expiresAt: number } | null> {
  try {
    const d = await getDoc(doc(db, 'shares', id));
    if (!d.exists()) return null;
    const data = d.data() as { payload: Sealed; expiresAt: Timestamp };
    return { snap: await openShare(id, key, data.payload), expiresAt: data.expiresAt.toMillis() };
  } catch {
    return null;
  }
}
