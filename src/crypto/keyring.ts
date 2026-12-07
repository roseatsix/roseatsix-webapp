import { openBytes, openJson, sealBytes, sealJson, type Sealed } from './aead';
import { fromB64, randomBytes, toB64 } from './bytes';
import { deriveWrappingKey, hkdfWrappingKey, newKdfParams, type KdfParams, ARGON2_DEFAULT } from './kdf';
import { newRecoveryWords, recoveryEntropy } from './recovery';

/**
 * Stored at users/{uid}/keyring/main. Contains no user content: only KDF parameters
 * and the data key wrapped twice (by passphrase and by recovery key), plus the recovery words sealed
 * under the data key itself.
 */
export interface KeyringDoc {
  v: 1;
  kdf: KdfParams;
  passWrap: Sealed;
  recSalt: string;
  recWrap: Sealed;
  createdAt: number;
  updatedAt: number;
  /** The recovery words sealed under the data key, so an unlocked device can show them again (ST06). */
  recSealed?: Sealed;
}

const DK_AAD = 'roseatsix/dk/v1';
const WORDS_AAD = 'roseatsix/recwords/v1';
const REC_INFO = 'roseatsix/recovery/v1';

async function importDataKey(raw: Uint8Array<ArrayBuffer>, extractable = false): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', extractable, ['encrypt', 'decrypt']);
}

export interface NewKeyring {
  doc: KeyringDoc;
  dataKey: CryptoKey; // non-extractable
  recoveryWords: string[];
}

export interface KeyringOptions {
  kdf?: 'argon2id' | 'pbkdf2-sha256';
  argon?: typeof ARGON2_DEFAULT;
  pbkdf2Iterations?: number; // tests only
  now?: number;
}

export async function createKeyring(passphrase: string, opts: KeyringOptions = {}): Promise<NewKeyring> {
  const raw = randomBytes(32);
  let kdf = await newKdfParams(opts.kdf, opts.argon);
  if (kdf.alg === 'pbkdf2-sha256' && opts.pbkdf2Iterations) kdf = { ...kdf, iterations: opts.pbkdf2Iterations };
  const passKey = await deriveWrappingKey(passphrase, kdf);
  const { words, entropy } = newRecoveryWords();
  const recSalt = randomBytes(16);
  const recKey = await hkdfWrappingKey(entropy, recSalt, REC_INFO);
  const now = opts.now ?? Date.now();
  const doc: KeyringDoc = {
    v: 1,
    kdf,
    passWrap: await sealBytes(passKey, raw, DK_AAD),
    recSalt: toB64(recSalt),
    recWrap: await sealBytes(recKey, raw, DK_AAD),
    createdAt: now,
    updatedAt: now
  };
  const dataKey = await importDataKey(raw);
  raw.fill(0);
  doc.recSealed = await sealJson(dataKey, words, WORDS_AAD);
  return { doc, dataKey, recoveryWords: words };
}

/** The recovery words, if this keyring keeps them sealed (keyrings made before that return null). */
export async function revealRecovery(doc: KeyringDoc, dataKey: CryptoKey): Promise<string[] | null> {
  if (!doc.recSealed) return null;
  return openJson<string[]>(dataKey, doc.recSealed, WORDS_AAD);
}

/** New recovery words (the old ones stop working). Needs the passphrase to reach the raw data key. */
export async function renewRecovery(doc: KeyringDoc, passphrase: string, dataKey: CryptoKey, now = Date.now()): Promise<{ doc: KeyringDoc; recoveryWords: string[] }> {
  const raw = await unwrap(await deriveWrappingKey(passphrase, doc.kdf), doc.passWrap);
  const { words, entropy } = newRecoveryWords();
  const recSalt = randomBytes(16);
  const recWrap = await sealBytes(await hkdfWrappingKey(entropy, recSalt, REC_INFO), raw, DK_AAD);
  raw.fill(0);
  const recSealed = await sealJson(dataKey, words, WORDS_AAD);
  return { doc: { ...doc, recSalt: toB64(recSalt), recWrap, recSealed, updatedAt: now }, recoveryWords: words };
}

/** True when the passphrase opens this keyring (the lock screen and passphrase change). */
export async function verifyPassphrase(doc: KeyringDoc, passphrase: string): Promise<boolean> {
  try {
    const raw = await unwrap(await deriveWrappingKey(passphrase, doc.kdf), doc.passWrap);
    raw.fill(0);
    return true;
  } catch (e) {
    if (e instanceof WrongSecretError) return false;
    throw e;
  }
}

export class WrongSecretError extends Error {
  constructor() {
    super('wrong-secret');
  }
}

async function unwrap(key: CryptoKey, sealed: Sealed): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return await openBytes(key, sealed, DK_AAD);
  } catch {
    throw new WrongSecretError();
  }
}

export async function unlockWithPassphrase(doc: KeyringDoc, passphrase: string): Promise<CryptoKey> {
  const raw = await unwrap(await deriveWrappingKey(passphrase, doc.kdf), doc.passWrap);
  const k = await importDataKey(raw);
  raw.fill(0);
  return k;
}

async function recoveryRaw(doc: KeyringDoc, words: string | string[]): Promise<Uint8Array<ArrayBuffer>> {
  let entropy: Uint8Array<ArrayBuffer>;
  try {
    entropy = recoveryEntropy(words);
  } catch {
    throw new WrongSecretError();
  }
  return unwrap(await hkdfWrappingKey(entropy, fromB64(doc.recSalt), REC_INFO), doc.recWrap);
}

export async function unlockWithRecovery(doc: KeyringDoc, words: string | string[]): Promise<CryptoKey> {
  const raw = await recoveryRaw(doc, words);
  const k = await importDataKey(raw);
  raw.fill(0);
  return k;
}

/** Set a new passphrase after proving knowledge of the old passphrase or the recovery key. */
export async function rewrapPassphrase(
  doc: KeyringDoc,
  proof: { passphrase: string } | { recoveryWords: string | string[] },
  newPassphrase: string,
  opts: KeyringOptions = {}
): Promise<KeyringDoc> {
  const raw =
    'passphrase' in proof
      ? await unwrap(await deriveWrappingKey(proof.passphrase, doc.kdf), doc.passWrap)
      : await recoveryRaw(doc, proof.recoveryWords);
  let kdf = await newKdfParams(opts.kdf ?? (doc.kdf.alg === 'argon2id' ? 'argon2id' : 'pbkdf2-sha256'), opts.argon);
  if (kdf.alg === 'pbkdf2-sha256' && opts.pbkdf2Iterations) kdf = { ...kdf, iterations: opts.pbkdf2Iterations };
  const passWrap = await sealBytes(await deriveWrappingKey(newPassphrase, kdf), raw, DK_AAD);
  raw.fill(0);
  return { ...doc, kdf, passWrap, updatedAt: opts.now ?? Date.now() };
}
