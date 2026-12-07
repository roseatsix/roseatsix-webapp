import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { randomBytes } from './bytes';

/** 24 words = 256 bits of entropy + 8-bit checksum. */
export function newRecoveryWords(): { words: string[]; entropy: Uint8Array<ArrayBuffer> } {
  const entropy = randomBytes(32);
  return { words: entropyToMnemonic(entropy, wordlist).split(' '), entropy };
}

export function normalizeWords(input: string | string[]): string {
  const list = Array.isArray(input) ? input : input.split(/[\s,]+/);
  return list.map((w) => w.trim().toLowerCase()).filter(Boolean).join(' ');
}

export function isValidRecovery(input: string | string[]): boolean {
  const m = normalizeWords(input);
  return m.split(' ').length === 24 && validateMnemonic(m, wordlist);
}

export function recoveryEntropy(input: string | string[]): Uint8Array<ArrayBuffer> {
  const m = normalizeWords(input);
  if (!isValidRecovery(m)) throw new Error('invalid-recovery-key');
  return new Uint8Array(mnemonicToEntropy(m, wordlist));
}
