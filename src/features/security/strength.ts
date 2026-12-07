/** Passphrase strength, 0 (empty) to 4, from length and character variety. */
export function strength(p: string): 0 | 1 | 2 | 3 | 4 {
  if (!p) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(p)).length;
  const words = p.trim().split(/\s+/).length;
  let s = p.length >= 20 ? 3 : p.length >= 14 ? 2 : p.length >= 10 ? 1 : 0;
  if (kinds >= 3 || words >= 4) s++;
  return Math.max(1, Math.min(4, s)) as 1 | 2 | 3 | 4;
}
