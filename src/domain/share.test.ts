import { describe, expect, it } from 'vitest';
import type { Split } from './money';
import { openShare, sealShare, shareText, snapshotOf } from './share';

const split: Split = {
  title: 'Dinner', date: 0, currency: 'IDR', people: ['me', 'b', 'a'], payments: [{ personId: 'b', paidAt: 1 }], tags: [], links: [],
  shops: [{ id: 's', name: 'Sate Pak Slamet', taxPct: 10, servicePct: 0, discount: 0, items: [
    { id: '1', name: 'Sate', qty: 2, price: 60000, people: [{ personId: 'me', share: 1 }, { personId: 'b', share: 1 }, { personId: 'a', share: 1 }] }
  ] }]
};
const names = (id: string) => ({ me: 'Me', b: 'Budi', a: 'Aisyah' })[id] ?? id;

describe('shared bill links', () => {
  it('encrypts the snapshot with a fresh key that only the link carries', async () => {
    const snap = snapshotOf(split, names);
    expect(snap.people).toEqual([
      { name: 'Me', amount: 22000, paid: true, me: true },
      { name: 'Budi', amount: 22000, paid: true, me: false },
      { name: 'Aisyah', amount: 22000, paid: false, me: false }
    ]);
    const a = await sealShare('id1', snap);
    const b = await sealShare('id1', snap);
    expect(a.key).not.toBe(b.key);
    expect(a.key).toMatch(/^[\w-]{43}$/);
    expect(JSON.stringify(a.payload)).not.toContain('Aisyah');
    expect(await openShare('id1', a.key, a.payload)).toEqual(snap);
    await expect(openShare('id2', a.key, a.payload)).rejects.toThrow();
    await expect(openShare('id1', b.key, a.payload)).rejects.toThrow();
  });

  it('writes the plain-text version', () => {
    const txt = shareText(snapshotOf(split, names), (n) => `Rp ${n}`, { total: 'Total', paid: 'paid', me: 'Me' });
    expect(txt).toBe('Dinner · Total Rp 66000\n\nSate Pak Slamet\n- Sate × 2: Rp 60000 (Me, Budi, Aisyah)\n\nMe: Rp 22000\nBudi: Rp 22000 · paid\nAisyah: Rp 22000');
  });
});
