import { describe, expect, it } from 'vitest';
import type { Split } from './money';
import { shareText, snapshotOf } from './share';

const split: Split = {
  title: 'Dinner', date: 0, currency: 'IDR', people: ['me', 'b', 'a'], payments: [{ personId: 'a', to: 'b', paidAt: 1 }], tags: [], links: [],
  shops: [{ id: 's', name: 'Sate Pak Slamet', paidBy: 'b', taxPct: 10, servicePct: 0, discount: 0, items: [
    { id: '1', name: 'Sate', qty: 2, price: 60000, people: [{ personId: 'me', share: 1 }, { personId: 'b', share: 1 }, { personId: 'a', share: 1 }] }
  ] }]
};
const names = (id: string) => ({ me: 'Me', b: 'Budi', a: 'Aisyah' })[id] ?? id;

describe('sharing a split', () => {
  it('snapshot has shares, payer and who pays whom', () => {
    const snap = snapshotOf(split, names);
    expect(snap.people).toEqual([{ name: 'Me', amount: 22000 }, { name: 'Budi', amount: 22000 }, { name: 'Aisyah', amount: 22000 }]);
    expect(snap.shops[0].paidBy).toBe('Budi');
    expect(snap.transfers).toEqual([{ from: 'Me', to: 'Budi', amount: 22000, paid: false }, { from: 'Aisyah', to: 'Budi', amount: 22000, paid: true }]);
  });

  it('writes the plain-text version', () => {
    const txt = shareText(snapshotOf(split, names), (n) => `Rp ${n}`, { total: 'Total', paid: 'paid', paidBy: (n) => `paid by ${n}`, pays: (f, t) => `${f} pays ${t}` });
    expect(txt).toBe('Dinner · Total Rp 66000\n\nSate Pak Slamet · paid by Budi\n- Sate × 2: Rp 60000 (Me, Budi, Aisyah)\n\nMe: Rp 22000\nBudi: Rp 22000\nAisyah: Rp 22000\n\nMe pays Budi: Rp 22000\nAisyah pays Budi: Rp 22000 · paid');
  });
});
