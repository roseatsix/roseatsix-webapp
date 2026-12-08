import { describe, expect, it } from 'vitest';
import { DAY } from './dates';
import {
  applyAction, attentionCounts, expiryLevel, findByCode, isLow, labelIdFrom, labelUrl, needsAttention, nextExpiry, placeCounts, placePath,
  shoppingSuggestions, stockOf, usageChart, type Batch, type InventoryIndex, type Item, type Place
} from './inventory';
import { desiredReminders } from './reminders';

const NOW = new Date(2026, 11, 8, 10).getTime();
const at = (days: number) => NOW + days * DAY;
const item = (name: string, extra: Partial<Item> = {}): Item => ({
  name, barcodes: [], qrLabelId: null, categoryId: null, placeId: null, unit: 'pcs', lowStockAt: null, replaceEveryDays: null, lastReplacedAt: null,
  warrantyEnd: null, note: '', status: 'active', tags: [], links: [], ...extra
});
const batch = (itemId: string, qty: number, expiresIn: number | null, extra: Partial<Batch> = {}): Batch => ({
  itemId, qty, placeId: null, purchasedAt: at(-3), expiresAt: expiresIn === null ? null : at(expiresIn), openedAt: null, price: null, shop: '', transactionId: null, ...extra
});

describe('stock and expiry', () => {
  it('sums batches, finds the next expiry and its warning level', () => {
    const bs = [batch('m', 2, 6), batch('m', 2, 25), batch('m', 0, -1)];
    expect(stockOf(bs)).toBe(4);
    expect(nextExpiry(bs)).toBe(at(6));
    expect([expiryLevel(at(-2), NOW), expiryLevel(at(0), NOW), expiryLevel(at(7), NOW), expiryLevel(at(30), NOW), expiryLevel(at(31), NOW)]).toEqual(['bad', 'bad', 'warn', 'soon', null]);
    expect(isLow(item('x', { lowStockAt: 2 }), 1)).toBe(true);
    expect(isLow(item('x', { lowStockAt: 2 }), 2)).toBe(false);
  });
});

describe('needs attention', () => {
  const ix: InventoryIndex = {
    items: [
      { id: 'milk', createdAt: at(-30), data: item('Milk') },
      { id: 'brush', createdAt: at(-100), data: item('Toothbrush', { replaceEveryDays: 90 }) },
      { id: 'jacket', createdAt: at(-400), data: item('Jacket') },
      { id: 'kept', createdAt: at(-400), data: item('Kept', { snoozedUntil: at(10) }) },
      { id: 'pills', createdAt: at(-60), data: item('Paracetamol') },
      { id: 'gone', createdAt: at(-400), data: item('Old', { status: 'tossed' }) }
    ],
    batches: [
      { id: 'b1', data: batch('milk', 2, 2) }, { id: 'b2', data: batch('milk', 2, 40) },
      { id: 'b3', data: batch('jacket', 1, null, { purchasedAt: at(-400) }) },
      { id: 'b4', data: batch('kept', 1, null, { purchasedAt: at(-400) }) },
      { id: 'b5', data: batch('pills', 1, -3) },
      { id: 'b6', data: batch('gone', 1, null, { purchasedAt: at(-400) }) }
    ],
    uses: []
  };
  it('lists expiring, expired, replacement due and unused 6+ months; skips kept and gone items', () => {
    const list = needsAttention(ix, NOW);
    expect(list.map((x) => [x.itemId, x.kind])).toEqual([['brush', 'replace'], ['pills', 'expired'], ['milk', 'expiring'], ['jacket', 'unused']]);
    expect(attentionCounts(list)).toEqual({ expiring: 2, replace: 1, unused: 1 });
  });
  it('a use in the last 6 months clears "unused"; keep snoozes; replace resets', () => {
    const used = { ...ix, uses: [{ id: 'u', data: { itemId: 'jacket', batchId: null, usedAt: at(-10), qty: 1 } }] };
    expect(needsAttention(used, NOW).some((x) => x.itemId === 'jacket')).toBe(false);
    const kept = applyAction(ix.items[2].data, 'keep', NOW);
    expect(kept.snoozedUntil).toBe(at(180));
    const replaced = applyAction(ix.items[1].data, 'replace', NOW, '');
    expect(replaced.lastReplacedAt).toBe(NOW);
    expect(replaced.history).toEqual([{ action: 'replace', at: NOW, reason: '' }]);
    expect(applyAction(ix.items[2].data, 'donate', NOW).status).toBe('donated');
  });
});

describe('shopping suggestions', () => {
  it('low stock, only expiring stock left, replacement due; not when already listed', () => {
    const ix: InventoryIndex = {
      items: [
        { id: 'rice', createdAt: at(-30), data: item('Rice', { lowStockAt: 2 }) },
        { id: 'milk', createdAt: at(-30), data: item('Milk') },
        { id: 'filter', createdAt: at(-85), data: item('Filter', { replaceEveryDays: 90 }) },
        { id: 'soap', createdAt: at(-30), data: item('Soap', { lowStockAt: 3 }) }
      ],
      batches: [{ id: 'r', data: batch('rice', 1, null) }, { id: 'm', data: batch('milk', 1, 3) }],
      uses: []
    };
    const list = [{ text: 'Soap', itemId: 'soap', qty: 3, unit: 'pcs', done: false, doneAt: null }];
    expect(shoppingSuggestions(ix, list, NOW)).toEqual([
      { itemId: 'rice', reason: 'low', qty: 1 }, { itemId: 'milk', reason: 'expiring', qty: 1 }, { itemId: 'filter', reason: 'replace', qty: 1 }
    ]);
  });
});

describe('places, use and labels', () => {
  const places = new Map<string, Place>([
    ['k', { name: 'Kitchen', parentId: null, tags: [], links: [] }],
    ['f', { name: 'Fridge', parentId: 'k', tags: [], links: [], qrLabelId: 'fridgelabel1' }],
    ['d', { name: 'Door', parentId: 'f', tags: [], links: [] }]
  ]);
  it('paths and counts include child places', () => {
    expect(placePath('d', places)).toBe('Kitchen · Fridge · Door');
    const ix: InventoryIndex = {
      items: [{ id: 'a', createdAt: 0, data: item('A') }, { id: 'b', createdAt: 0, data: item('B', { placeId: 'k' }) }],
      batches: [{ id: '1', data: batch('a', 1, null, { placeId: 'd' }) }],
      uses: []
    };
    expect(Object.fromEntries(placeCounts(ix, places))).toEqual({ d: 1, f: 1, k: 2 });
  });
  it('30-day use chart', () => {
    const c = usageChart([{ itemId: 'a', batchId: null, usedAt: NOW, qty: 2 }, { itemId: 'a', batchId: null, usedAt: at(-29), qty: 1 }, { itemId: 'a', batchId: null, usedAt: at(-30), qty: 5 }], NOW);
    expect(c.total).toBe(3);
    expect([c.perDay[0], c.perDay[29]]).toEqual([1, 2]);
  });
  it('finds items by barcode and items or places by QR label', () => {
    const items = [{ id: 'milk', data: item('Milk', { barcodes: ['8992765012345'], qrLabelId: 'abcdef123456' }) }];
    const ps = [...places].map(([id, data]) => ({ id, data }));
    expect(labelIdFrom(labelUrl('https://roseatsix.web.app', 'abcdef123456'))).toBe('abcdef123456');
    expect(findByCode('8992 7650 1234 5', items, ps)).toEqual({ kind: 'item', id: 'milk' });
    expect(findByCode('https://roseatsix.web.app/q/abcdef123456', items, ps)).toEqual({ kind: 'item', id: 'milk' });
    expect(findByCode('https://roseatsix.web.app/q/fridgelabel1', items, ps)).toEqual({ kind: 'place', id: 'f' });
    expect(findByCode('000', items, ps)).toBeNull();
  });
});

describe('inventory reminders', () => {
  it('expiry at 30, 7 and 0 days before at 09:00; replacement at 7 and 0; past ones and tossed items skipped', () => {
    const now = Date.UTC(2026, 11, 1, 3); // 1 Dec 10:00 Jakarta
    const r = desiredReminders({
      tasks: [], journal: undefined, tz: 'Asia/Jakarta', now,
      inventory: {
        items: [
          { id: 'milk', name: 'Milk', active: true, replaceDueAt: null },
          { id: 'brush', name: 'Toothbrush', active: true, replaceDueAt: Date.UTC(2026, 11, 20, 5) },
          { id: 'old', name: 'Old', active: false, replaceDueAt: Date.UTC(2026, 11, 20, 5) }
        ],
        batches: [
          { id: 'b1', itemId: 'milk', qty: 2, expiresAt: Date.UTC(2026, 11, 20, 5) },
          { id: 'b2', itemId: 'milk', qty: 0, expiresAt: Date.UTC(2026, 11, 20, 5) },
          { id: 'b3', itemId: 'old', qty: 1, expiresAt: Date.UTC(2026, 11, 20, 5) }
        ]
      },
      text: { taskBody: () => '', journalTitle: '', journalBody: '', habitBody: () => '', digestTitle: '', digestBody: () => '', invBody: (k, d) => `${k} ${d}` }
    });
    expect(r.map((x) => [x.id, new Date(x.fireAt).toISOString(), x.body, x.url])).toEqual([
      ['ie7-b1', '2026-12-13T02:00:00.000Z', 'expiry 7', '/home/items/milk'],
      ['ie0-b1', '2026-12-20T02:00:00.000Z', 'expiry 0', '/home/items/milk'],
      ['ir7-brush', '2026-12-13T02:00:00.000Z', 'replace 7', '/home/items/brush'],
      ['ir0-brush', '2026-12-20T02:00:00.000Z', 'replace 0', '/home/items/brush']
    ]);
  });
});
