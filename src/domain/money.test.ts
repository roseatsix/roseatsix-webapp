import { describe, expect, it } from 'vitest';
import { budgetSummary, chargeAmount, computeSplit, isSettled, ME, monthTotals, nextCharge, owedToMe, perMonth, recentMerchants, subscriptionTotals, type FinanceCategory, type Split, type Subscription, type Transaction } from './money';

const tx = (p: Partial<Transaction>): Transaction => ({ type: 'expense', amount: 0, currency: 'IDR', occurredAt: 0, categoryId: null, merchant: '', method: 'Cash', note: '', tags: [], links: [], ...p });
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

describe('month totals and budgets', () => {
  it('sums spending by category and income separately, per month and currency', () => {
    const list = [
      tx({ amount: 140800, categoryId: 'food', occurredAt: at(2026, 12, 8) }),
      tx({ amount: 28000, categoryId: 'transport', occurredAt: at(2026, 12, 8) }),
      tx({ amount: 16000, categoryId: 'food', occurredAt: at(2026, 12, 1) }),
      tx({ amount: 99, categoryId: 'food', occurredAt: at(2026, 11, 30) }),
      tx({ amount: 5, currency: 'USD', occurredAt: at(2026, 12, 2) }),
      tx({ type: 'income', amount: 9000000, occurredAt: at(2026, 12, 1) })
    ];
    const r = monthTotals(list, at(2026, 12, 1) - 12 * 3600_000, at(2027, 1, 1) - 12 * 3600_000, 'IDR');
    expect(r.spent).toBe(184800);
    expect(r.income).toBe(9000000);
    expect(r.byCategory.get('food')).toBe(156800);
    expect(r.count).toBe(4);
  });

  it('shows the part of the monthly budget not given to a category', () => {
    const c = (b: number | null): FinanceCategory => ({ name: 'x', icon: 'tag', colour: '#000', kind: 'expense', monthlyBudget: b, order: 0 });
    expect(budgetSummary(7000000, [c(2000000), c(800000), c(1500000), c(1000000), c(500000), c(700000)])).toEqual({ budget: 7000000, assigned: 6500000, unassigned: 500000 });
    expect(budgetSummary(null, [c(100), c(null)])).toEqual({ budget: 100, assigned: 100, unassigned: 0 });
  });

  it('suggests the most used recent merchants', () => {
    const now = at(2026, 12, 8);
    const list = [tx({ merchant: 'Gojek', occurredAt: now }), tx({ merchant: 'Alfamart', occurredAt: now - 1 }), tx({ merchant: 'Alfamart', occurredAt: now - 2 }), tx({ merchant: 'Old', occurredAt: now - 200 * 86400_000 })];
    expect(recentMerchants(list, now)).toEqual(['Alfamart', 'Gojek']);
  });
});

describe('subscriptions', () => {
  const sub = (p: Partial<Subscription>): Subscription => ({ name: 'S', amount: 54990, currency: 'IDR', cycle: 'monthly', nextChargeAt: at(2026, 12, 15), trialEndsAt: null, afterTrialAmount: null, method: '', categoryId: null, remindDays: 2, cancelUrl: '', note: '', status: 'active', tags: [], links: [], ...p });

  it('moves to the next charge, keeping the day of the month', () => {
    const jan31 = at(2027, 1, 31);
    const feb = nextCharge({ cycle: 'monthly', anchorAt: jan31 }, jan31);
    expect(new Date(feb).getDate()).toBe(28);
    expect(new Date(nextCharge({ cycle: 'monthly', anchorAt: jan31 }, feb)).getDate()).toBe(31);
    expect(nextCharge({ cycle: 'weekly' }, at(2026, 12, 1))).toBe(at(2026, 12, 8));
    expect(nextCharge({ cycle: 'custom', everyDays: 10 }, at(2026, 12, 1))).toBe(at(2026, 12, 11));
    expect(new Date(nextCharge({ cycle: 'yearly' }, at(2026, 12, 15))).getFullYear()).toBe(2027);
  });

  it('counts yearly plans as 1/12 a month; cancelled ones as yearly savings', () => {
    expect(perMonth({ amount: 120, cycle: 'yearly' })).toBe(10);
    expect(perMonth({ amount: 12, cycle: 'weekly' })).toBe(52);
    const t = subscriptionTotals([sub({}), sub({ amount: 600000, cycle: 'yearly' }), sub({ status: 'cancelled', amount: 186000 }), sub({ status: 'paused' })], 'IDR');
    expect(t.month).toBe(54990 + 50000);
    expect(t.year).toBe((54990 + 50000) * 12);
    expect(t.saved).toBe(186000 * 12);
  });

  it('charges the after-trial amount once the trial has ended', () => {
    const s = sub({ amount: 0, trialEndsAt: at(2026, 12, 20), afterTrialAmount: 186000, nextChargeAt: at(2026, 12, 20) });
    expect(chargeAmount(s)).toBe(186000);
    expect(chargeAmount(s, at(2026, 12, 10))).toBe(0);
  });
});

describe('bill splitting', () => {
  // M08: Sate Pak Slamet, tax 10% and service 5% of the items.
  const all = ['me', 'budi', 'aisyah', 'citra'];
  const eq = (...ids: string[]) => ids.map((personId) => ({ personId, share: 1 }));
  const dinner: Split = {
    title: 'Dinner', date: 0, currency: 'IDR', people: all, payments: [{ personId: 'budi', paidAt: 1 }], tags: [], links: [],
    shops: [{ id: 's', name: 'Sate Pak Slamet', taxPct: 10, servicePct: 5, discount: 0, items: [
      { id: '1', name: 'Sate ayam', qty: 2, price: 48000, people: eq('me', 'budi') },
      { id: '2', name: 'Sate kambing', qty: 3, price: 75000, people: eq('me', 'aisyah', 'citra') },
      { id: '3', name: 'Gule kambing', qty: 1, price: 32000, people: eq('budi') },
      { id: '4', name: 'Nasi', qty: 4, price: 20000, people: eq(...all) },
      { id: '5', name: 'Es teh', qty: 4, price: 24000, people: eq(...all) }
    ] }]
  };

  it('matches the design: items 199.000, tax 19.900, service 9.950, total 228.850', () => {
    const r = computeSplit(dinner);
    expect([r.items, r.tax, r.service, r.total]).toEqual([199000, 19900, 9950, 228850]);
    expect(r.byPerson.get('budi')).toBe(77050);
    expect(r.byPerson.get('aisyah')).toBe(41400);
    expect(r.byPerson.get('citra')).toBe(41400);
    expect([...r.byPerson.values()].reduce((a, b) => a + b, 0)).toBe(228850);
    expect(owedToMe(dinner)).toBe(82800);
    expect(isSettled(dinner)).toBe(false);
  });

  it('applies a discount proportionally, honours custom shares, and rounding lands on Me', () => {
    const s: Split = { ...dinner, payments: [], people: [ME, 'a', 'b'], shops: [{ id: 'x', name: 'Cafe', taxPct: 0, servicePct: 0, discount: 100, items: [
      { id: '1', name: 'Cake', qty: 1, price: 1000, people: [{ personId: 'a', share: 2 }, { personId: 'b', share: 1 }] },
      { id: '2', name: 'Tea', qty: 1, price: 1000, people: eq(ME, 'a', 'b') }
    ] }] };
    const r = computeSplit(s);
    expect(r.total).toBe(1900);
    expect(r.byPerson.get('a')).toBe(950); // (666.67 + 333.33) × 0.95
    expect(r.byPerson.get('b')).toBe(633);
    expect([...r.byPerson.values()].reduce((x, y) => x + y, 0)).toBe(1900);
  });

  it('keeps unassigned items out of the shares', () => {
    const s: Split = { ...dinner, people: [ME, 'a'], shops: [{ id: 'x', name: 'X', taxPct: 0, servicePct: 0, discount: 0, items: [
      { id: '1', name: 'A', qty: 1, price: 500, people: eq('a') },
      { id: '2', name: 'B', qty: 1, price: 300, people: [] }
    ] }] };
    const r = computeSplit(s);
    expect(r.unassigned).toBe(300);
    expect(r.byPerson.get('a')).toBe(500);
    expect(r.byPerson.get(ME)).toBe(0);
  });
});

describe('settling up across shops', () => {
  const eq = (...ids: string[]) => ids.map((personId) => ({ personId, share: 1 }));
  const base = { title: 'Trip', date: 0, currency: 'IDR', tags: [], links: [] };
  it('each shop has its own payer; balances become the fewest transfers', async () => {
    const { settle, iOwe } = await import('./money');
    const s: Split = { ...base, people: [ME, 'b', 'c'], payments: [], shops: [
      { id: '1', name: 'Dinner', paidBy: 'b', taxPct: 0, servicePct: 0, discount: 0, items: [{ id: 'x', name: 'Food', qty: 1, price: 90000, people: eq(ME, 'b', 'c') }] },
      { id: '2', name: 'Coffee', paidBy: ME, taxPct: 0, servicePct: 0, discount: 0, items: [{ id: 'y', name: 'Kopi', qty: 1, price: 30000, people: eq(ME, 'b', 'c') }] }
    ] };
    // Me: paid 30k, owes 40k → -10k. b: paid 90k, owes 40k → +50k. c: -40k.
    expect(settle(s).map((x) => [x.from, x.to, x.amount])).toEqual([['c', 'b', 40000], [ME, 'b', 10000]]);
    expect(iOwe(s)).toBe(10000);
    expect(owedToMe(s)).toBe(0);
    const paid = { ...s, payments: [{ personId: 'c', to: 'b', paidAt: 1 }, { personId: ME, to: 'b', paidAt: 2 }] };
    expect(isSettled(paid)).toBe(true);
  });

  it('half shares, people with nothing, unassigned items stay with the payer', async () => {
    const { settle } = await import('./money');
    const s: Split = { ...base, people: [ME, 'b', 'z'], payments: [], shops: [
      { id: '1', name: 'Cafe', taxPct: 0, servicePct: 0, discount: 0, items: [
        { id: 'x', name: 'Cake', qty: 1, price: 30000, people: [{ personId: ME, share: 1 }, { personId: 'b', share: 0.5 }] },
        { id: 'y', name: 'Mystery', qty: 1, price: 5000, people: [] }
      ] }
    ] };
    expect(computeSplit(s).byPerson.get('b')).toBe(10000);
    expect(settle(s).map((x) => [x.from, x.to, x.amount])).toEqual([['b', ME, 10000]]);
  });
});

describe('amount input', () => {
  it('reads typed amounts', async () => {
    const { parseAmount } = await import('./money');
    expect(parseAmount('Rp 140.800')).toBe(140800);
    expect(parseAmount('140,800')).toBe(140800);
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('12.50', 2)).toBe(12.5);
    expect(parseAmount('12,5', 2)).toBe(12.5);
    expect(parseAmount('1.000', 2)).toBe(1000);
    expect(parseAmount('1,234.56', 2)).toBe(1234.56);
  });
});

describe('subscription reminders', () => {
  it('reminds at 09:00 the set days before a charge and a trial end; none when off or not active', async () => {
    const { desiredReminders } = await import('./reminders');
    const base: Subscription = { name: 'Netflix', amount: 186000, currency: 'IDR', cycle: 'monthly', nextChargeAt: Date.UTC(2026, 11, 20, 3), trialEndsAt: Date.UTC(2026, 11, 15, 3), afterTrialAmount: null, method: '', categoryId: null, remindDays: 2, cancelUrl: '', note: '', status: 'active', tags: [], links: [] };
    const run = (sub: Subscription, quiet?: { on: boolean; from: string; to: string }) =>
      desiredReminders({ tasks: [], subs: [{ id: 'n', sub }], journal: undefined, quiet, tz: 'Asia/Jakarta', now: Date.UTC(2026, 11, 1), text: { taskBody: () => '', journalTitle: '', journalBody: '', habitBody: () => '', digestTitle: '', digestBody: () => '', subBody: (_s, k) => k } });
    const r = run(base);
    expect(r.map((x) => [x.id, x.fireAt, x.body, x.url])).toEqual([
      ['sc-n', Date.UTC(2026, 11, 18, 2), 'charge', '/money/subs/n'], // 18 Dec 09:00 WIB
      ['st-n', Date.UTC(2026, 11, 13, 2), 'trial', '/money/subs/n']
    ]);
    expect(run({ ...base, remindDays: null })).toEqual([]);
    expect(run({ ...base, status: 'paused' })).toEqual([]);
    expect(run(base, { on: true, from: '08:00', to: '10:00' })[0].fireAt).toBe(Date.UTC(2026, 11, 18, 3));
  });
});

describe('charging a subscription', () => {
  it('records the expense and moves to the next charge; a finished trial switches to the after-trial price', async () => {
    const { chargeSubscription } = await import('./money');
    const s: Subscription = { name: 'Netflix', amount: 0, currency: 'IDR', cycle: 'monthly', nextChargeAt: at(2027, 1, 31), trialEndsAt: at(2027, 1, 31), afterTrialAmount: 186000, method: 'credit', categoryId: 'fin-fun', remindDays: 2, cancelUrl: '', note: '', status: 'active', tags: [], links: [] };
    const { tx, next } = chargeSubscription(s, at(2027, 2, 2));
    expect(tx).toMatchObject({ type: 'expense', amount: 186000, merchant: 'Netflix', method: 'credit', categoryId: 'fin-fun', occurredAt: at(2027, 1, 31) });
    expect(new Date(next.nextChargeAt).getDate()).toBe(28);
    expect(next).toMatchObject({ amount: 186000, trialEndsAt: null, afterTrialAmount: null });
    const again = chargeSubscription(next, at(2027, 3, 1));
    expect(new Date(again.next.nextChargeAt).getDate()).toBe(31);
  });
});
