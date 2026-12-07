import type { KeyringDoc } from '../../crypto/keyring';
import type { RoseDB } from '../../db/dexie';

/** The keyring kept on this device so the lock screen works offline. */
export async function cachedKeyring(db: RoseDB): Promise<KeyringDoc | null> {
  return ((await db.device.get('keyring'))?.v as KeyringDoc | undefined) ?? null;
}
export const cacheKeyring = (db: RoseDB, k: KeyringDoc) => db.device.put({ k: 'keyring', v: k });
