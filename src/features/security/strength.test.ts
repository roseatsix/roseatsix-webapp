import { describe, expect, it } from 'vitest';
import { strength } from './strength';

describe('passphrase strength', () => {
  it('grows with length and variety', () => {
    expect(strength('')).toBe(0);
    expect(strength('abc')).toBe(1);
    expect(strength('abcdefghij')).toBe(1);
    expect(strength('abcdefghijklmn')).toBe(2);
    expect(strength('Abcdefghijklm9')).toBe(3);
    expect(strength('kucing oren makan ikan')).toBe(4);
  });
});
