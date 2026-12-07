import { argon2id } from 'hash-wasm';
import { enc, fromB64, randomBytes, toB64 } from './bytes';

export type KdfParams =
  | { alg: 'argon2id'; salt: string; memKiB: number; iterations: number; parallelism: number }
  | { alg: 'pbkdf2-sha256'; salt: string; iterations: number };

export const ARGON2_DEFAULT = { memKiB: 64 * 1024, iterations: 3, parallelism: 1 };
export const PBKDF2_ITERATIONS = 600_000;

export async function newKdfParams(
  prefer: 'argon2id' | 'pbkdf2-sha256' = 'argon2id',
  argon = ARGON2_DEFAULT
): Promise<KdfParams> {
  const salt = toB64(randomBytes(16));
  if (prefer === 'argon2id') {
    try {
      // Probe that WebAssembly Argon2 works on this device before committing to it.
      await argon2id({ password: 'probe', salt: randomBytes(16), memorySize: 8, iterations: 1, parallelism: 1, hashLength: 32, outputType: 'binary' });
      return { alg: 'argon2id', salt, ...argon };
    } catch {
      /* fall back */
    }
  }
  return { alg: 'pbkdf2-sha256', salt, iterations: PBKDF2_ITERATIONS };
}

/** Raw 32-byte output of the passphrase KDF (exported for known-answer tests). */
export async function deriveRaw(passphrase: string, p: KdfParams): Promise<Uint8Array<ArrayBuffer>> {
  const pw = enc.encode(passphrase.normalize('NFKC'));
  let raw: Uint8Array<ArrayBuffer>;
  if (p.alg === 'argon2id') {
    raw = (await argon2id({
      password: pw,
      salt: fromB64(p.salt),
      memorySize: p.memKiB,
      iterations: p.iterations,
      parallelism: p.parallelism,
      hashLength: 32,
      outputType: 'binary'
    })) as Uint8Array<ArrayBuffer>;
  } else {
    const base = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
    raw = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(p.salt), iterations: p.iterations }, base, 256)
    );
  }
  return raw;
}

/** Stretch a passphrase into a non-extractable AES-GCM wrapping key. */
export async function deriveWrappingKey(passphrase: string, p: KdfParams): Promise<CryptoKey> {
  const raw = await deriveRaw(passphrase, p);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  raw.fill(0);
  return key;
}

/** HKDF for high-entropy secrets (the recovery key). */
export async function hkdfWrappingKey(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
