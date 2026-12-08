import type { Attachment } from '../files/store';
import { addDays, DAY } from './dates';
import { nextAfter } from './repeat';
import type { Shared } from './types';

// Decrypted payload shapes for phase 4 (everything here is encrypted in Firestore).

export type TxType = 'expense' | 'income';

/** A receipt line (M02). `total` = qty × price unless the receipt says otherwise. */
export interface ReceiptLine {
  id: string;
  name: string;
  qty: number;
  price: number;
  total: number;
  categoryId: string | null;
  /** OCR was unsure about this line. */
  check?: boolean;
}

export interface Receipt {
  lines: ReceiptLine[];
  tax: number;
  service: number;
  discount: number;
  total: number;
}

export interface Transaction extends Shared {
  type: TxType;
  /** In the currency's major unit (IDR has no minor unit). */
  amount: number;
  currency: string;
  occurredAt: number;
  categoryId: string | null;
  merchant: string;
  /** Payment method name: Cash, Debit, Credit card, E-wallet, or the user's own (GoPay). */
  method: string;
  note: string;
  /** Receipt photo (encrypted file in Google Drive). */
  attachments?: Attachment[];
  receipt?: Receipt;
  splitId?: string | null;
  subscriptionId?: string | null;
}

export interface FinanceCategory {
  name: string;
  /** Lucide icon name (see money/icons.tsx). */
  icon: string;
  colour: string;
  kind: TxType;
  monthlyBudget: number | null;
  order: number;
  archived?: boolean;
}

export type Cycle = 'weekly' | 'monthly' | 'yearly' | 'custom';
export type SubStatus = 'active' | 'paused' | 'cancelled';

export interface Subscription extends Shared {
  name: string;
  amount: number;
  currency: string;
  cycle: Cycle;
  /** Custom cycle length in days. */
  everyDays?: number;
  nextChargeAt: number;
  /** Day of month the charges keep (31 stays 31 after February). */
  anchorAt?: number;
  trialEndsAt: number | null;
  afterTrialAmount: number | null;
  method: string;
  categoryId: string | null;
  /** Days before the charge (and the trial end) to remind; null = no reminder. */
  remindDays: number | null;
  cancelUrl: string;
  note: string;
  status: SubStatus;
  cancelledAt?: number | null;
}

export interface SplitItem {
  id: string;
  name: string;
  qty: number;
  /** Line total. */
  price: number;
  /** Who shares it; share = weight (equal split = all 1). */
  people: { personId: string; share: number }[];
}
export interface SplitShop {
  id: string;
  name: string;
  items: SplitItem[];
  /** Percent of the items total. */
  taxPct: number;
  servicePct: number;
  /** Amount off, spread over people by their item share. */
  discount: number;
  /** Who paid this shop's bill (default Me). */
  paidBy?: string;
}
export interface Split extends Shared {
  title: string;
  date: number;
  currency: string;
  /** People in this split; 'me' is always there. */
  people: string[];
  shops: SplitShop[];
  /** Settled transfers: `personId` paid `to` (default Me) back. */
  payments: { personId: string; to?: string; paidAt: number }[];
  /** Your share, saved as an expense. */
  expenseId?: string | null;
}

export interface Person {
  name: string;
  payInfo: string;
}

export const ME = 'me';

// ---------- months, totals, budgets ----------

export function monthStart(y: number, m0: number) {
  return new Date(y, m0, 1).getTime();
}
export function monthRange(t: number): [number, number] {
  const d = new Date(t);
  return [monthStart(d.getFullYear(), d.getMonth()), monthStart(d.getFullYear(), d.getMonth() + 1)];
}

export interface MonthTotals {
  spent: number;
  income: number;
  byCategory: Map<string | null, number>;
  count: number;
}

/** Totals of one type of transaction in [from, to), one currency. */
export function monthTotals(txs: Transaction[], from: number, to: number, currency: string): MonthTotals {
  const out: MonthTotals = { spent: 0, income: 0, byCategory: new Map(), count: 0 };
  for (const x of txs) {
    if (x.occurredAt < from || x.occurredAt >= to || x.currency !== currency) continue;
    out.count++;
    if (x.type === 'income') out.income += x.amount;
    else {
      out.spent += x.amount;
      out.byCategory.set(x.categoryId, (out.byCategory.get(x.categoryId) ?? 0) + x.amount);
    }
  }
  return out;
}

/** Sum of category budgets, and what the overall budget leaves unassigned (M06). */
export function budgetSummary(total: number | null, cats: FinanceCategory[]) {
  const assigned = cats.filter((c) => c.kind === 'expense' && !c.archived).reduce((s, c) => s + (c.monthlyBudget ?? 0), 0);
  const budget = total ?? assigned;
  return { budget, assigned, unassigned: Math.max(0, budget - assigned) };
}

/** Recent merchants, most used in the last 90 days first. */
export function recentMerchants(txs: Transaction[], now: number, n = 6): string[] {
  const score = new Map<string, { c: number; last: number }>();
  for (const x of txs) {
    const m = x.merchant.trim();
    if (!m || x.occurredAt < now - 90 * DAY) continue;
    const s = score.get(m) ?? { c: 0, last: 0 };
    score.set(m, { c: s.c + 1, last: Math.max(s.last, x.occurredAt) });
  }
  return [...score].sort((a, b) => b[1].c - a[1].c || b[1].last - a[1].last).slice(0, n).map(([m]) => m);
}

// ---------- subscriptions ----------

/** One cycle after `t`. */
export function nextCharge(sub: Pick<Subscription, 'cycle' | 'everyDays' | 'anchorAt'>, t: number): number {
  switch (sub.cycle) {
    case 'weekly':
      return addDays(t, 7);
    case 'custom':
      return addDays(t, Math.max(1, sub.everyDays ?? 30));
    case 'monthly':
      return nextAfter(t, { freq: 'monthly', interval: 1 }, sub.anchorAt ?? t);
    case 'yearly':
      return nextAfter(t, { freq: 'yearly', interval: 1 }, sub.anchorAt ?? t);
  }
}

/** Monthly cost (yearly plans count as 1/12). */
export function perMonth(sub: Pick<Subscription, 'amount' | 'cycle' | 'everyDays'>): number {
  switch (sub.cycle) {
    case 'weekly':
      return (sub.amount * 52) / 12;
    case 'monthly':
      return sub.amount;
    case 'yearly':
      return sub.amount / 12;
    case 'custom':
      return (sub.amount * 365) / Math.max(1, sub.everyDays ?? 30) / 12;
  }
}
export const perYear = (sub: Pick<Subscription, 'amount' | 'cycle' | 'everyDays'>) => perMonth(sub) * 12;

/** The amount of the charge due at `at` (the after-trial price once the trial has ended). */
export function chargeAmount(sub: Subscription, at = sub.nextChargeAt): number {
  return sub.trialEndsAt !== null && sub.afterTrialAmount !== null && at >= sub.trialEndsAt ? sub.afterTrialAmount : sub.amount;
}

/** Totals of active subscriptions (in one currency); cancelled ones count as yearly savings. */
export function subscriptionTotals(subs: Subscription[], currency: string) {
  const mine = subs.filter((s) => s.currency === currency);
  const active = mine.filter((s) => s.status === 'active');
  const month = active.reduce((s, x) => s + perMonth(x), 0);
  return { month, year: month * 12, saved: mine.filter((s) => s.status === 'cancelled').reduce((s, x) => s + perYear(x), 0) };
}

/** Charges past their date, waiting for "Charged?" (M10). */
export const isDue = (sub: Subscription, now: number) => sub.status === 'active' && sub.nextChargeAt <= now;

// ---------- splits ----------

const roundTo = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

export interface SplitResult {
  /** Items, tax, service, discount and total per shop and overall. */
  items: number;
  tax: number;
  service: number;
  discount: number;
  total: number;
  /** What each person's share comes to (rounded; sums to the total). */
  byPerson: Map<string, number>;
  /** Items nobody is assigned to (their cost is left out of byPerson). */
  unassigned: number;
}

/**
 * Each item is split by its people's weights; tax and service follow each person's items,
 * a discount comes off in the same proportion. Rounding goes to `digits` (0 for IDR) and the
 * remainder lands on Me so the shares add up to the total.
 */
export function computeSplit(split: Pick<Split, 'people' | 'shops'>, digits = 0): SplitResult {
  const raw = new Map<string, number>(split.people.map((p) => [p, 0]));
  let items = 0;
  let tax = 0;
  let service = 0;
  let discount = 0;
  let unassigned = 0;
  for (const shop of split.shops) {
    const sub = shop.items.reduce((s, i) => s + i.price, 0);
    const shopTax = (sub * shop.taxPct) / 100;
    const shopService = (sub * shop.servicePct) / 100;
    const factor = sub > 0 ? (sub + shopTax + shopService - shop.discount) / sub : 0;
    items += sub;
    tax += shopTax;
    service += shopService;
    discount += shop.discount;
    for (const it of shop.items) {
      const w = it.people.reduce((s, p) => s + p.share, 0);
      if (w <= 0) {
        unassigned += it.price * factor;
        continue;
      }
      for (const p of it.people) raw.set(p.personId, (raw.get(p.personId) ?? 0) + ((it.price * p.share) / w) * factor);
    }
  }
  const total = roundTo(items + tax + service - discount, digits);
  const byPerson = new Map([...raw].map(([p, v]) => [p, roundTo(v, digits)]));
  const assignedTotal = roundTo(total - unassigned, digits);
  const diff = roundTo(assignedTotal - [...byPerson.values()].reduce((s, v) => s + v, 0), digits);
  if (diff !== 0) byPerson.set(ME, roundTo((byPerson.get(ME) ?? 0) + diff, digits));
  return { items: roundTo(items, digits), tax: roundTo(tax, digits), service: roundTo(service, digits), discount: roundTo(discount, digits), total, byPerson, unassigned: roundTo(unassigned, digits) };
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
  paid: boolean;
}

export const payerOf = (shop: SplitShop) => shop.paidBy ?? ME;

/**
 * Who pays whom: each shop's payer is owed that shop's bill, everyone owes their share, and the
 * balances are settled with the fewest transfers (largest debt to largest credit). Items nobody is
 * assigned to stay with the shop's payer.
 */
export function settle(split: Pick<Split, 'people' | 'shops' | 'payments'>, digits = 0): Transfer[] {
  const r = computeSplit(split, digits);
  const credit = new Map<string, number>();
  for (const shop of split.shops) {
    const sub = shop.items.reduce((a, i) => a + i.price, 0);
    if (sub <= 0) continue;
    const factor = (sub + (sub * (shop.taxPct + shop.servicePct)) / 100 - shop.discount) / sub;
    const assigned = shop.items.filter((i) => i.people.some((p) => p.share > 0)).reduce((a, i) => a + i.price, 0) * factor;
    const payer = split.people.includes(payerOf(shop)) ? payerOf(shop) : ME;
    credit.set(payer, (credit.get(payer) ?? 0) + assigned);
  }
  const owed = [...r.byPerson.values()].reduce((a, v) => a + v, 0);
  const rounded = new Map([...credit].map(([p, v]) => [p, roundTo(v, digits)]));
  const diff = roundTo(owed - [...rounded.values()].reduce((a, v) => a + v, 0), digits);
  const first = [...rounded.keys()][0];
  if (first !== undefined && diff !== 0) rounded.set(first, roundTo(rounded.get(first)! + diff, digits));
  const net = split.people.map((p) => ({ p, v: roundTo((rounded.get(p) ?? 0) - (r.byPerson.get(p) ?? 0), digits) }));
  const debtors = net.filter((x) => x.v < 0).map((x) => ({ ...x, v: -x.v })).sort((a, b) => b.v - a.v);
  const creditors = net.filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = roundTo(Math.min(debtors[i].v, creditors[j].v), digits);
    if (amount > 0) {
      const from = debtors[i].p;
      const to = creditors[j].p;
      out.push({ from, to, amount, paid: split.payments.some((x) => x.personId === from && (x.to ?? ME) === to) });
    }
    debtors[i].v = roundTo(debtors[i].v - amount, digits);
    creditors[j].v = roundTo(creditors[j].v - amount, digits);
    if (debtors[i].v <= 0) i++;
    if (creditors[j].v <= 0) j++;
  }
  return out;
}

/** Not yet paid back to you. */
export const owedToMe = (split: Split, digits = 0) => settle(split, digits).filter((x) => x.to === ME && !x.paid).reduce((a, x) => a + x.amount, 0);
/** You still have to pay back. */
export const iOwe = (split: Split, digits = 0) => settle(split, digits).filter((x) => x.from === ME && !x.paid).reduce((a, x) => a + x.amount, 0);
export const isSettled = (split: Split, digits = 0) => computeSplit(split, digits).total > 0 && settle(split, digits).every((x) => x.paid);

/** Fraction digits of a currency (IDR 0, USD 2). */
export const currencyDigits = (currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

// ---------- input ----------

/** Typed amount → number. IDR (no decimals): digits only. Others: the last "," or "." is the decimal point. */
export function parseAmount(s: string, digits = 0): number {
  const t = s.replace(/[^\d.,]/g, '');
  if (!t) return 0;
  if (digits === 0) return Number(t.replace(/[.,]/g, '')) || 0;
  const i = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  const tail = i >= 0 ? t.slice(i + 1) : '';
  // "1.000" in a 2-decimal currency is a thousands separator, not a decimal.
  if (i < 0 || tail.length > digits) return Number(t.replace(/[.,]/g, '')) || 0;
  return Number(`${t.slice(0, i).replace(/[.,]/g, '')}.${tail}`) || 0;
}

/** Built-in payment methods (stored by id; anything else is the user's own name, e.g. GoPay). */
export const METHODS = ['cash', 'debit', 'credit', 'ewallet'] as const;

/**
 * "Charged" (M10): the expense for the charge due now, and the subscription moved to its next
 * charge. Once a trial has ended its after-trial price becomes the price.
 */
export function chargeSubscription(sub: Subscription, now: number): { tx: Transaction; next: Subscription } {
  const at = sub.nextChargeAt;
  const amount = chargeAmount(sub, at);
  const trialOver = sub.trialEndsAt !== null && at >= sub.trialEndsAt;
  const tx: Transaction = {
    type: 'expense', amount, currency: sub.currency, occurredAt: Math.min(at, now), categoryId: sub.categoryId, merchant: sub.name,
    method: sub.method, note: '', tags: [], links: [], subscriptionId: null
  };
  const next: Subscription = {
    ...sub,
    anchorAt: sub.anchorAt ?? at,
    nextChargeAt: nextCharge({ ...sub, anchorAt: sub.anchorAt ?? at }, at),
    ...(trialOver ? { amount: sub.afterTrialAmount ?? sub.amount, trialEndsAt: null, afterTrialAmount: null } : {})
  };
  return { tx, next };
}
