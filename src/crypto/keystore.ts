import type { RoseDB } from '../db/dexie';

/**
 * Keeps the non-extractable data key in this device's IndexedDB so the passphrase
 * is needed once per device. The key cannot be exported by script, only used.
 */
const DK = 'dataKey';

export async function saveDeviceKey(db: RoseDB, key: CryptoKey): Promise<void> {
  if (key.extractable) throw new Error('refusing to persist an extractable key');
  await db.device.put({ k: DK, v: key });
}

export async function loadDeviceKey(db: RoseDB): Promise<CryptoKey | null> {
  const row = await db.device.get(DK);
  return (row?.v as CryptoKey | undefined) ?? null;
}

export async function forgetDeviceKey(db: RoseDB): Promise<void> {
  await db.device.delete(DK);
}
