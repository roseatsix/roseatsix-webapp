import { describe, expect, it } from 'vitest';
import { openJson, recordAad, sealJson, sealBytes } from './aead';
import { enc, fromB64, toB64 } from './bytes';
import { deriveRaw, newKdfParams } from './kdf';
import {
  createKeyring,
  renewRecovery,
  revealRecovery,
  rewrapPassphrase,
  verifyPassphrase,
  unlockWithPassphrase,
  unlockWithRecovery,
  WrongSecretError,
  type KeyringOptions
} from './keyring';
import { isValidRecovery, newRecoveryWords, normalizeWords, recoveryEntropy } from './recovery';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const FAST: KeyringOptions = { argon: { memKiB: 64, iterations: 1, parallelism: 1 } };
const FAST_PBKDF2: KeyringOptions = { kdf: 'pbkdf2-sha256', pbkdf2Iterations: 1000 };

async function gcmKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

describe('KDF known answers', () => {
  it('Argon2id matches the reference implementation vector', async () => {
    const raw = await deriveRaw('password', {
      alg: 'argon2id',
      salt: toB64(enc.encode('somesalt')),
      memKiB: 65536,
      iterations: 2,
      parallelism: 1
    });
    expect(hex(raw)).toBe('09316115d5cf24ed5a15a31a3ba326e5cf32edc24702987c02b6566f61913cf7');
  });

  it('PBKDF2-SHA256 matches an independent implementation', async () => {
    const raw = await deriveRaw('correct horse', {
      alg: 'pbkdf2-sha256',
      salt: toB64(enc.encode('saltsaltsaltsalt')),
      iterations: 1000
    });
    expect(hex(raw)).toBe('041b3ed7e3dab252ed04f50b52bf3f95089cbd5b878843cccf48bc3232c26f33');
  });

  it('defaults to Argon2id 64 MiB with a fresh 16-byte salt', async () => {
    const a = await newKdfParams();
    const b = await newKdfParams();
    expect(a).toMatchObject({ alg: 'argon2id', memKiB: 65536, iterations: 3, parallelism: 1 });
    expect(fromB64(a.salt)).toHaveLength(16);
    expect(a.salt).not.toBe(b.salt);
  });

  it('PBKDF2 fallback uses 600k iterations', async () => {
    expect(await newKdfParams('pbkdf2-sha256')).toMatchObject({ alg: 'pbkdf2-sha256', iterations: 600000 });
  });

  it('normalises passphrase unicode (NFKC)', async () => {
    const p = await newKdfParams('pbkdf2-sha256');
    const q = { ...p, iterations: 1000 };
    expect(hex(await deriveRaw('Cafe\u0301', q))).toBe(hex(await deriveRaw('Caf\u00e9', q)));
  });
});

describe('AEAD records', () => {
  it('round-trips JSON', async () => {
    const k = await gcmKey();
    const aad = recordAad('u1', 'notes', 'n1', 3);
    const value = { title: 'Belanja', amount: 86500, tags: ['a', 'b'] };
    expect(await openJson(k, await sealJson(k, value, aad), aad)).toEqual(value);
  });

  it('ciphertext contains no plaintext and IVs are unique', async () => {
    const k = await gcmKey();
    const aad = recordAad('u1', 'notes', 'n1', 1);
    const ivs = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = await sealJson(k, { secret: 'my-plaintext-secret' }, aad);
      expect(fromB64(s.iv)).toHaveLength(12);
      ivs.add(s.iv);
      expect(atob(s.ct)).not.toContain('my-plaintext-secret');
    }
    expect(ivs.size).toBe(200);
  });

  it('rejects tampered ciphertext', async () => {
    const k = await gcmKey();
    const aad = recordAad('u1', 'notes', 'n1', 1);
    const s = await sealBytes(k, enc.encode('hello'), aad);
    const ct = fromB64(s.ct);
    ct[0] ^= 1;
    await expect(openJson(k, { ...s, ct: toB64(ct) }, aad)).rejects.toThrow();
  });

  it('rejects swapped IV', async () => {
    const k = await gcmKey();
    const aad = recordAad('u1', 'notes', 'n1', 1);
    const a = await sealJson(k, 1, aad);
    const b = await sealJson(k, 1, aad);
    await expect(openJson(k, { iv: b.iv, ct: a.ct }, aad)).rejects.toThrow();
  });

  it('rejects ciphertext moved to another user, collection, record or version', async () => {
    const k = await gcmKey();
    const s = await sealJson(k, { x: 1 }, recordAad('u1', 'notes', 'n1', 2));
    for (const aad of [
      recordAad('u2', 'notes', 'n1', 2),
      recordAad('u1', 'tasks', 'n1', 2),
      recordAad('u1', 'notes', 'n2', 2),
      recordAad('u1', 'notes', 'n1', 1)
    ]) {
      await expect(openJson(k, s, aad)).rejects.toThrow();
    }
  });

  it('rejects the wrong key', async () => {
    const aad = recordAad('u1', 'notes', 'n1', 1);
    const s = await sealJson(await gcmKey(), 1, aad);
    await expect(openJson(await gcmKey(), s, aad)).rejects.toThrow();
  });
});

describe('recovery words', () => {
  it('generates 24 valid BIP39 words that encode the entropy', () => {
    const { words, entropy } = newRecoveryWords();
    expect(words).toHaveLength(24);
    expect(isValidRecovery(words)).toBe(true);
    expect(hex(recoveryEntropy(words.join(' ')))).toBe(hex(entropy));
  });

  it('accepts extra whitespace, commas and capitals', () => {
    const { words } = newRecoveryWords();
    const messy = '  ' + words.map((w, i) => (i % 2 ? w.toUpperCase() : w)).join(' ,\n ') + ' ';
    expect(normalizeWords(messy)).toBe(words.join(' '));
    expect(isValidRecovery(messy)).toBe(true);
  });

  it('rejects a bad checksum, a wrong word count and unknown words', () => {
    const { words } = newRecoveryWords();
    // The last word carries the 8-bit checksum; of the 2048 words exactly 8 are valid there,
    // so at least one of these three replacements must fail.
    const results = ['abandon', 'ability', 'able'].filter((w) => w !== words[23]).map((w) => isValidRecovery([...words.slice(0, 23), w]));
    expect(results).toContain(false);
    expect(isValidRecovery(words.slice(0, 12))).toBe(false);
    expect(isValidRecovery([...words.slice(0, 23), 'notaword'])).toBe(false);
    expect(() => recoveryEntropy('nope')).toThrow('invalid-recovery-key');
  });
});

describe('keyring', () => {
  it('stores no raw key material and unlocks with the passphrase', async () => {
    const { doc, dataKey, recoveryWords } = await createKeyring('kucing oren 42', FAST);
    expect(dataKey.extractable).toBe(false);
    const json = JSON.stringify(doc);
    expect(json).not.toContain('kucing');
    expect(json).not.toContain(recoveryWords[0] + ' ' + recoveryWords[1]);
    expect(doc.kdf.alg).toBe('argon2id');

    const aad = recordAad('u', 'c', 'i', 1);
    const sealed = await sealJson(dataKey, { hello: 'world' }, aad);
    const unlocked = await unlockWithPassphrase(doc, 'kucing oren 42');
    expect(unlocked.extractable).toBe(false);
    expect(await openJson(unlocked, sealed, aad)).toEqual({ hello: 'world' });
  });

  it('rejects a wrong passphrase', async () => {
    const { doc } = await createKeyring('right', FAST);
    await expect(unlockWithPassphrase(doc, 'wrong')).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('unlocks with the recovery words; rejects other valid words', async () => {
    const { doc, dataKey, recoveryWords } = await createKeyring('pw', FAST);
    const aad = recordAad('u', 'c', 'i', 1);
    const sealed = await sealJson(dataKey, 7, aad);
    expect(await openJson(await unlockWithRecovery(doc, recoveryWords.join(' ')), sealed, aad)).toBe(7);
    await expect(unlockWithRecovery(doc, newRecoveryWords().words)).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockWithRecovery(doc, 'garbage words')).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('works with the PBKDF2 fallback', async () => {
    const { doc, dataKey } = await createKeyring('pw', FAST_PBKDF2);
    expect(doc.kdf.alg).toBe('pbkdf2-sha256');
    const aad = recordAad('u', 'c', 'i', 1);
    const sealed = await sealJson(dataKey, 'x', aad);
    expect(await openJson(await unlockWithPassphrase(doc, 'pw'), sealed, aad)).toBe('x');
  });

  it('changes the passphrase (with old passphrase or recovery) keeping the same data key', async () => {
    const { doc, dataKey, recoveryWords } = await createKeyring('old', FAST);
    const aad = recordAad('u', 'c', 'i', 1);
    const sealed = await sealJson(dataKey, 'data', aad);

    const d2 = await rewrapPassphrase(doc, { passphrase: 'old' }, 'new', FAST);
    await expect(unlockWithPassphrase(d2, 'old')).rejects.toBeInstanceOf(WrongSecretError);
    expect(await openJson(await unlockWithPassphrase(d2, 'new'), sealed, aad)).toBe('data');
    expect(d2.recWrap).toEqual(doc.recWrap);

    const d3 = await rewrapPassphrase(d2, { recoveryWords }, 'newer', FAST);
    expect(await openJson(await unlockWithPassphrase(d3, 'newer'), sealed, aad)).toBe('data');
    await expect(rewrapPassphrase(d3, { passphrase: 'bad' }, 'x', FAST)).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('every keyring has a distinct data key', async () => {
    const a = await createKeyring('pw', FAST);
    const b = await createKeyring('pw', FAST);
    const aad = recordAad('u', 'c', 'i', 1);
    await expect(openJson(b.dataKey, await sealJson(a.dataKey, 1, aad), aad)).rejects.toThrow();
  });

  it('keeps the recovery words sealed under the data key so they can be shown again', async () => {
    const { doc, dataKey, recoveryWords } = await createKeyring('pw', FAST);
    expect(doc.recSealed).toBeDefined();
    expect(JSON.stringify(doc)).not.toContain(recoveryWords[2]);
    expect(await revealRecovery(doc, dataKey)).toEqual(recoveryWords);
    const other = await createKeyring('pw', FAST);
    await expect(revealRecovery(doc, other.dataKey)).rejects.toThrow();
    // a keyring from before this field: nothing to reveal
    const { recSealed: _drop, ...old } = doc;
    void _drop;
    expect(await revealRecovery(old, dataKey)).toBeNull();
  });

  it('renews the recovery key with the passphrase: old words stop working, data key stays', async () => {
    const { doc, dataKey, recoveryWords } = await createKeyring('pw', FAST);
    const aad = recordAad('u', 'c', 'i', 1);
    const sealed = await sealJson(dataKey, 'keep', aad);
    const { doc: d2, recoveryWords: fresh } = await renewRecovery(doc, 'pw', dataKey);
    expect(fresh).not.toEqual(recoveryWords);
    expect(d2.passWrap).toEqual(doc.passWrap);
    await expect(unlockWithRecovery(d2, recoveryWords)).rejects.toBeInstanceOf(WrongSecretError);
    expect(await openJson(await unlockWithRecovery(d2, fresh), sealed, aad)).toBe('keep');
    expect(await revealRecovery(d2, dataKey)).toEqual(fresh);
    await expect(renewRecovery(doc, 'wrong', dataKey)).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('verifies a passphrase without returning a key', async () => {
    const { doc } = await createKeyring('pw', FAST);
    expect(await verifyPassphrase(doc, 'pw')).toBe(true);
    expect(await verifyPassphrase(doc, 'nope')).toBe(false);
  });
});
