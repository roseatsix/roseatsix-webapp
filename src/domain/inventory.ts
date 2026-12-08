import type { Attachment } from '../files/store';
import { DAY, startOfDay } from './dates';
import type { Shared } from './types';

// Decrypted payload shapes for phase 5 (everything here is encrypted in Firestore).

export type ItemStatus = 'active' | 'tossed' | 'donated' | 'sold';
export type AttentionAction = 'keep' | 'toss' | 'donate' | 'sell' | 'replace';

export interface Item extends Shared {
  name: string;
  /** Product barcodes (EAN/UPC…) and this app's QR label codes. */
  barcodes: string[];
  /** Printed QR label id (also in barcodes as the label URL code). */
  qrLabelId: string | null;
  categoryId: string | null;
  /** Default place for new batches (a `locations` id). */
  placeId: string | null;
  unit: string;
  /** Keep at least this many; below it the item is low stock. */
  lowStockAt: number | null;
  replaceEveryDays: number | null;
  lastReplacedAt: number | null;
  warrantyEnd: number | null;
  note: string;
  attachments?: Attachment[];
  /** Lucide icon name (see home/icons.tsx); falls back to the category's. */
  icon?: string;
  status: ItemStatus;
  /** "Keep": out of needs attention until then. */
  snoozedUntil?: number | null;
  /** Keep-or-toss decisions. */
  history?: { action: AttentionAction; at: number; reason: string }[];
}

export interface Batch {
  itemId: string;
  qty: number;
  placeId: string | null;
  purchasedAt: number | null;
  expiresAt: number | null;
  openedAt: number | null;
  price: number | null;
  shop: string;
  transactionId: string | null;
}

export interface UsageLog {
  itemId: string;
  batchId: string | null;
  usedAt: number;
  qty: number;
}

/** A room, storage or shelf/box (`locations` collection). */
export interface Place extends Shared {
  name: string;
  parentId: string | null;
  icon?: string;
  qrLabelId?: string | null;
}

export interface InventoryCategory {
  name: string;
  parentId: string | null;
  icon: string;
}

export interface ShoppingEntry {
  text: string;
  itemId: string | null;
  qty: number;
  unit: string;
  done: boolean;
  doneAt: number | null;
  /** The batch ticking it off created (removed again on untick). */
  batchId?: string | null;
}

type Rec<T> = { id: string; data: T };

// ---------- stock and expiry ----------

export const EXPIRY_WARN_DAYS = [30, 7, 0] as const;
export const ATTENTION_DAYS = 14;
export const UNUSED_DAYS = 180;
export const SNOOZE_DAYS = 180;

export const stockOf = (batches: Batch[]) => batches.reduce((a, b) => a + b.qty, 0);

/** Whole days from today to `at` (negative = past). */
export const daysUntil = (at: number, now: number) => Math.round((startOfDay(at) - startOfDay(now)) / DAY);

/** Earliest expiry among batches still in stock. */
export function nextExpiry(batches: Batch[]): number | null {
  const e = batches.filter((b) => b.qty > 0 && b.expiresAt !== null).map((b) => b.expiresAt!);
  return e.length ? Math.min(...e) : null;
}

/** Colour level of an expiry: bad (today or past), warn (≤ 7 days), soon (≤ 30 days). */
export function expiryLevel(at: number | null, now: number): 'bad' | 'warn' | 'soon' | null {
  if (at === null) return null;
  const d = daysUntil(at, now);
  return d <= 0 ? 'bad' : d <= 7 ? 'warn' : d <= 30 ? 'soon' : null;
}

export const isLow = (item: Item, stock: number) => item.lowStockAt !== null && stock < item.lowStockAt;

/** When the item is due for replacement (from the last "Replaced", else when it was added). */
export function replaceDueAt(item: Item, createdAt: number): number | null {
  if (!item.replaceEveryDays) return null;
  return startOfDay(item.lastReplacedAt ?? createdAt) + item.replaceEveryDays * DAY;
}

/** Last time the item was used (or bought, or added). */
export function lastActivity(createdAt: number, batches: Batch[], uses: UsageLog[]): number {
  return Math.max(createdAt, ...batches.map((b) => b.purchasedAt ?? 0), ...uses.map((u) => u.usedAt));
}

// ---------- needs attention ----------

export type AttentionKind = 'expired' | 'expiring' | 'replace' | 'unused';
export interface Attention {
  itemId: string;
  kind: AttentionKind;
  /** Expiry / replacement date, or last activity for unused. */
  at: number;
  batchId?: string;
}

export interface InventoryIndex {
  items: (Rec<Item> & { createdAt: number })[];
  batches: Rec<Batch>[];
  uses: Rec<UsageLog>[];
}

export function byItem<R extends { data: { itemId: string } }>(recs: R[]): Map<string, R[]> {
  const m = new Map<string, R[]>();
  for (const r of recs) m.set(r.data.itemId, [...(m.get(r.data.itemId) ?? []), r]);
  return m;
}

/**
 * Items to look at: batches expiring within 14 days (or expired), replacement due within 14 days,
 * and items in stock not used for 6+ months. "Keep" snoozes an item; only active items count.
 */
export function needsAttention({ items, batches, uses }: InventoryIndex, now: number): Attention[] {
  const bs = byItem(batches);
  const us = byItem(uses);
  const out: Attention[] = [];
  for (const it of items) {
    const item = it.data;
    if (item.status !== 'active' || (item.snoozedUntil && item.snoozedUntil > now)) continue;
    const mine = (bs.get(it.id) ?? []).filter((b) => b.data.qty > 0);
    const exp = mine.filter((b) => b.data.expiresAt !== null).sort((a, b) => a.data.expiresAt! - b.data.expiresAt!)[0];
    if (exp && daysUntil(exp.data.expiresAt!, now) <= ATTENTION_DAYS) {
      out.push({ itemId: it.id, kind: daysUntil(exp.data.expiresAt!, now) < 0 ? 'expired' : 'expiring', at: exp.data.expiresAt!, batchId: exp.id });
      continue;
    }
    const due = replaceDueAt(item, it.createdAt);
    if (due !== null && daysUntil(due, now) <= ATTENTION_DAYS) {
      out.push({ itemId: it.id, kind: 'replace', at: due });
      continue;
    }
    const last = lastActivity(it.createdAt, mine.map((b) => b.data), (us.get(it.id) ?? []).map((u) => u.data));
    if (mine.length && now - last >= UNUSED_DAYS * DAY) out.push({ itemId: it.id, kind: 'unused', at: last });
  }
  return out.sort((a, b) => (a.kind === 'unused' ? 1 : 0) - (b.kind === 'unused' ? 1 : 0) || a.at - b.at);
}

export function attentionCounts(list: Attention[]) {
  return {
    expiring: list.filter((x) => x.kind === 'expiring' || x.kind === 'expired').length,
    replace: list.filter((x) => x.kind === 'replace').length,
    unused: list.filter((x) => x.kind === 'unused').length
  };
}

/** What a keep-or-toss action does to the item (batches are emptied by the caller for toss/donate/sell). */
export function applyAction(item: Item, action: AttentionAction, now: number, reason = ''): Item {
  const history = [...(item.history ?? []), { action, at: now, reason }];
  switch (action) {
    case 'keep':
      return { ...item, history, snoozedUntil: now + SNOOZE_DAYS * DAY };
    case 'replace':
      return { ...item, history, lastReplacedAt: now, snoozedUntil: null };
    case 'toss':
      return { ...item, history, status: 'tossed' };
    case 'donate':
      return { ...item, history, status: 'donated' };
    case 'sell':
      return { ...item, history, status: 'sold' };
  }
}

// ---------- use ----------

/** Uses per day for the last `days` days (oldest first), and the total. */
export function usageChart(uses: UsageLog[], now: number, days = 30): { perDay: number[]; total: number } {
  const today = startOfDay(now);
  const perDay = Array.from({ length: days }, () => 0);
  for (const u of uses) {
    const d = Math.round((today - startOfDay(u.usedAt)) / DAY);
    if (d >= 0 && d < days) perDay[days - 1 - d] += u.qty;
  }
  return { perDay, total: perDay.reduce((a, b) => a + b, 0) };
}

// ---------- shopping ----------

export type ShoppingReason = 'low' | 'expiring' | 'replace';
export interface ShoppingSuggestion {
  itemId: string;
  reason: ShoppingReason;
  /** How many to buy to get back to "keep at least" (1 otherwise). */
  qty: number;
}

/**
 * Items that belong on the shopping list: low stock, nothing left that isn't expiring within 7 days,
 * or due for replacement within 7 days. Items already on the list (not ticked) are left out.
 */
export function shoppingSuggestions(ix: InventoryIndex, list: ShoppingEntry[], now: number): ShoppingSuggestion[] {
  const bs = byItem(ix.batches);
  const listed = new Set(list.filter((e) => !e.done && e.itemId).map((e) => e.itemId!));
  const out: ShoppingSuggestion[] = [];
  for (const it of ix.items) {
    if (it.data.status !== 'active' || listed.has(it.id)) continue;
    const mine = (bs.get(it.id) ?? []).map((b) => b.data).filter((b) => b.qty > 0);
    const stock = stockOf(mine);
    if (isLow(it.data, stock)) {
      out.push({ itemId: it.id, reason: 'low', qty: Math.max(1, it.data.lowStockAt! - stock) });
      continue;
    }
    const fresh = mine.filter((b) => b.expiresAt === null || daysUntil(b.expiresAt, now) > 7);
    if (mine.length && fresh.length === 0) {
      out.push({ itemId: it.id, reason: 'expiring', qty: 1 });
      continue;
    }
    const due = replaceDueAt(it.data, it.createdAt);
    if (due !== null && daysUntil(due, now) <= 7) out.push({ itemId: it.id, reason: 'replace', qty: 1 });
  }
  return out;
}

// ---------- places and categories ----------

/** "Kitchen · Fridge · Door" */
export function placePath(id: string | null, places: Map<string, Place>, sep = ' · '): string {
  const names: string[] = [];
  const seen = new Set<string>();
  let cur = id;
  while (cur && places.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    names.unshift(places.get(cur)!.name);
    cur = places.get(cur)!.parentId;
  }
  return names.join(sep);
}

/** The place and every place inside it. */
export function placeAndChildren(id: string, places: Map<string, Place>): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [pid, p] of places) if (p.parentId && out.has(p.parentId) && !out.has(pid)) { out.add(pid); grew = true; }
  }
  return out;
}

/** Where an item's stock is: the places of its batches, else its default place. */
export function itemPlaces(item: Item, batches: Batch[]): string[] {
  const ps = [...new Set(batches.filter((b) => b.qty > 0 && b.placeId).map((b) => b.placeId!))];
  return ps.length ? ps : item.placeId ? [item.placeId] : [];
}

/** Item count per place, counting items in child places too. */
export function placeCounts(ix: InventoryIndex, places: Map<string, Place>): Map<string, number> {
  const bs = byItem(ix.batches);
  const counts = new Map<string, number>();
  for (const it of ix.items) {
    if (it.data.status !== 'active') continue;
    const at = new Set<string>();
    for (const p of itemPlaces(it.data, (bs.get(it.id) ?? []).map((b) => b.data))) {
      let cur: string | null = p;
      const seen = new Set<string>();
      while (cur && places.has(cur) && !seen.has(cur)) {
        seen.add(cur);
        at.add(cur);
        cur = places.get(cur)!.parentId;
      }
    }
    for (const p of at) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  return counts;
}

// ---------- labels and barcodes ----------

/** QR labels encode `https://<app>/q/<id>`; any phone camera opens the item or place. */
export const labelUrl = (origin: string, id: string) => `${origin}/q/${id}`;
export function labelIdFrom(code: string): string | null {
  const m = code.trim().match(/\/q\/([A-Za-z0-9_-]{6,40})\/?$/);
  return m ? m[1] : null;
}
export const newLabelId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

/** Barcode as printed: digits only. */
export const normBarcode = (code: string) => code.replace(/\s+/g, '');
/** "8992765012345" → "8992 7650 1234 5" for display. */
export const fmtBarcode = (code: string) => (/^\d{8,14}$/.test(code) ? code.replace(/(\d{4})(?=\d)/g, '$1 ') : code);

export function findByCode(code: string, items: Rec<Item>[], places: Rec<Place>[]): { kind: 'item'; id: string } | { kind: 'place'; id: string } | null {
  const label = labelIdFrom(code);
  if (label) {
    const it = items.find((x) => x.data.qrLabelId === label);
    if (it) return { kind: 'item', id: it.id };
    const p = places.find((x) => x.data.qrLabelId === label);
    if (p) return { kind: 'place', id: p.id };
    return null;
  }
  const c = normBarcode(code);
  const it = items.find((x) => x.data.status === 'active' && x.data.barcodes.includes(c)) ?? items.find((x) => x.data.barcodes.includes(c));
  return it ? { kind: 'item', id: it.id } : null;
}
