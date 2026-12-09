import { describe, expect, it } from 'vitest';
import { desiredReminders } from './reminders';
import { daysLeft, dueDocs, emptyDoc, normRemind, noteSnippet, noteTitle, splitDocs, type VaultDoc } from './vault';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 8, 10).getTime();
const doc = (id: string, title: string, expiresIn: number | null, extra: Partial<VaultDoc> = {}) => ({ id, data: { ...emptyDoc(), title, expiresAt: expiresIn === null ? null : NOW + expiresIn * DAY, ...extra } });

describe('vault documents', () => {
  it('splits into expiring (soonest first) and others (by title)', () => {
    const docs = [doc('p', 'Passport', 600), doc('k', 'KTP', null), doc('s', 'STNK', 6), doc('b', 'BPJS', null)];
    const { expiring, other } = splitDocs(docs);
    expect(expiring.map((d) => d.id)).toEqual(['s', 'p']);
    expect(other.map((d) => d.id)).toEqual(['b', 'k']);
  });
  it('lists documents due within 60 days, expired ones included', () => {
    const docs = [doc('a', 'A', 61), doc('b', 'B', 60), doc('c', 'C', -3), doc('d', 'D', null)];
    expect(dueDocs(docs, NOW).map((d) => d.id)).toEqual(['c', 'b']);
    expect(daysLeft(NOW + 6 * DAY, NOW)).toBe(6);
    expect(daysLeft(NOW - DAY, NOW)).toBe(-1);
  });
  it('keeps remind days known, unique, largest first', () => {
    expect(normRemind([7, 30, 7, 5, 0])).toEqual([30, 7, 0]);
  });
  it('titles and snippets of notes', () => {
    expect(noteTitle({ title: '', body: '# Wifi\nrouter login', tags: [], links: [] })).toBe('Wifi');
    expect(noteSnippet({ title: 'Wifi', body: 'Wifi\n\n- router login', tags: [], links: [] })).toBe('router login');
    expect(noteSnippet({ title: 'Gifts', body: 'Citra, Budi', tags: [], links: [] })).toBe('Citra, Budi');
  });
});

describe('vault reminders', () => {
  it('fires the chosen days before expiry at 09:00 local; past ones and undated documents skipped', () => {
    const now = Date.UTC(2026, 11, 1, 3); // 1 Dec 10:00 Jakarta
    const r = desiredReminders({
      tasks: [], journal: undefined, tz: 'Asia/Jakarta', now,
      vault: [
        { id: 'stnk', title: 'STNK', expiresAt: Date.UTC(2026, 11, 14, 5), remind: [30, 7, 0] },
        { id: 'ktp', title: 'KTP', expiresAt: null, remind: [30] }
      ],
      text: { taskBody: () => '', journalTitle: '', journalBody: '', habitBody: () => '', digestTitle: '', digestBody: () => '', vaultBody: (d) => `in ${d}` }
    });
    expect(r.map((x) => [x.id, new Date(x.fireAt).toISOString(), x.title, x.body, x.url])).toEqual([
      ['v7-stnk', '2026-12-07T02:00:00.000Z', 'STNK', 'in 7', '/tools/vault/stnk'],
      ['v0-stnk', '2026-12-14T02:00:00.000Z', 'STNK', 'in 0', '/tools/vault/stnk']
    ]);
  });
});
