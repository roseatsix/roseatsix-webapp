import { enc, randomBytes } from '../crypto/bytes';

/**
 * Encrypted file format (what Google Drive stores): "RSF1" | 12-byte IV | AES-256-GCM ciphertext+tag.
 * The AAD binds the file to its owner and id, so a file can't be swapped for another one.
 */
const MAGIC = enc.encode('RSF1');

export const fileAad = (uid: string, id: string) => `roseatsix/file/v1/${uid}/${id}`;

export class BadFileError extends Error {
  constructor() {
    super('bad-file');
  }
}

export async function sealFile(key: CryptoKey, uid: string, id: string, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(fileAad(uid, id)) }, key, data));
  const out = new Uint8Array(MAGIC.length + iv.length + ct.length);
  out.set(MAGIC, 0);
  out.set(iv, MAGIC.length);
  out.set(ct, MAGIC.length + iv.length);
  return out;
}

export async function openFile(key: CryptoKey, uid: string, id: string, sealed: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (sealed.length < MAGIC.length + 12 + 16 || MAGIC.some((b, i) => sealed[i] !== b)) throw new BadFileError();
  const iv = sealed.slice(MAGIC.length, MAGIC.length + 12);
  const ct = sealed.slice(MAGIC.length + 12);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(fileAad(uid, id)) }, key, ct));
  } catch {
    throw new BadFileError();
  }
}
