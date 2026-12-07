import { dec, enc, fromB64, randomBytes, toB64 } from './bytes';

/** AES-256-GCM ciphertext as stored in Firestore: base64 IV (12 bytes) and ciphertext+tag. */
export interface Sealed {
  iv: string;
  ct: string;
}

export async function sealBytes(key: CryptoKey, data: Uint8Array<ArrayBuffer>, aad: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, data);
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function openBytes(key: CryptoKey, sealed: Sealed, aad: string): Promise<Uint8Array<ArrayBuffer>> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(sealed.iv), additionalData: enc.encode(aad) },
    key,
    fromB64(sealed.ct)
  );
  return new Uint8Array(pt);
}

export async function sealJson(key: CryptoKey, value: unknown, aad: string): Promise<Sealed> {
  return sealBytes(key, enc.encode(JSON.stringify(value)), aad);
}

export async function openJson<T>(key: CryptoKey, sealed: Sealed, aad: string): Promise<T> {
  return JSON.parse(dec.decode(await openBytes(key, sealed, aad))) as T;
}

/** AAD binds a record's ciphertext to its owner, location and version. */
export function recordAad(uid: string, collection: string, id: string, version: number): string {
  return `roseatsix/v1/${uid}/${collection}/${id}/${version}`;
}
