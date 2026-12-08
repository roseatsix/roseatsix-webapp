/**
 * Turns OCR lines of a shop receipt into an editable draft: merchant, date, line items, tax,
 * service, discount and total. Indonesian and English receipts; IDR-style numbers ("16.000",
 * "16,000", "Rp16.000") and decimals ("3.50").
 */
export interface OcrLine {
  text: string;
  /** 0–100 */
  confidence: number;
}

export interface ReceiptItem {
  name: string;
  qty: number;
  /** Line price (qty × unit). */
  price: number;
  /** OCR was unsure, or the qty × unit maths didn't match. */
  flagged: boolean;
}

export interface ReceiptDraft {
  merchant: string;
  date: number | null;
  items: ReceiptItem[];
  tax: number;
  service: number;
  discount: number;
  /** Printed total, or the sum when none was found. */
  total: number;
  totalFound: boolean;
}

export const LOW_CONFIDENCE = 70;

const TOTAL = /\b(grand\s*total|total\s*(belanja|bayar|harga)?|jumlah|amount\s*due|tagihan)\b/i;
const SUBTOTAL = /\b(sub\s*-?\s*total|subtotal)\b/i;
const TAX = /\b(ppn|pb1|pajak|tax|vat)\b/i;
const SERVICE = /\b(service|servis|layanan|svc)\b/i;
const DISCOUNT = /\b(disc|diskon|discount|potongan|hemat|promo|voucher)\b/i;
const SKIP = /\b(tunai|cash|kembali|kembalian|change|bayar|debit|kredit|credit|card|kartu|qris|gopay|ovo|dana|shopeepay|npwp|telp|tel|phone|kasir|cashier|struk|receipt|terima\s*kasih|thank|member|poin|point|items?\s*:|qty\s*:|total\s*item|no\.?\s*\d+|jl|jalan|tgl|tanggal|date|alamat)\b/i;
const MONEY = /(-?)\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:([.,])(\d{1,2}))?\s*(-?)$/i;

/** Number at the end of a line, in whole currency units (decimals kept when the currency has them). */
export function trailingAmount(line: string, digits = 0): { value: number; rest: string } | null {
  const m = line.trim().match(MONEY);
  if (!m) return null;
  const whole = Number(m[2].replace(/[.,]/g, ''));
  // "3.50" with 0-digit currency: treat ".50" as decimals only when the currency uses them.
  let value = whole;
  if (m[4] !== undefined) {
    if (digits > 0) value = whole + Number(m[4].padEnd(2, '0')) / 100;
    else if (m[4].length === 2 && !/[.,]\d{3}/.test(m[2])) value = whole; // "12.50" in IDR: drop cents
    else value = Number(`${m[2]}${m[4]}`.replace(/[.,]/g, ''));
  }
  const neg = m[1] === '-' || m[5] === '-';
  return { value: neg ? -value : value, rest: line.trim().slice(0, m.index).trim() };
}

const DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may|mei', 'jun', 'jul', 'aug|agu|agt', 'sep', 'oct|okt', 'nov', 'dec|des'];
const DATE_WORD = new RegExp(`\\b(\\d{1,2})\\s+(${MONTHS.join('|')})[a-z]*\\.?\\s+(\\d{4})\\b`, 'i');

export function findDate(lines: string[]): number | null {
  for (const l of lines) {
    let m = l.match(DATE);
    if (m) {
      const d = Number(m[1]);
      const mo = Number(m[2]);
      const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
        const t = l.match(/\b(\d{1,2})[:.](\d{2})(?::\d{2})?\b(?![./-]\d)/);
        const time = t && l.indexOf(t[0]) > l.indexOf(m[0]) ? [Number(t[1]), Number(t[2])] : [12, 0];
        return new Date(y, mo - 1, d, time[0] < 24 ? time[0] : 12, time[1] < 60 ? time[1] : 0).getTime();
      }
    }
    m = l.match(DATE_WORD);
    if (m) {
      const mo = MONTHS.findIndex((x) => new RegExp(`^(${x})`, 'i').test(m![2]));
      if (mo >= 0) return new Date(Number(m[3]), mo, Number(m[1]), 12).getTime();
    }
  }
  return null;
}

/** "Indomie Goreng 5x", "5 x 3.200", "2 X 18,500", "Susu UHT 1L 2x". */
function splitQty(rest: string, digits: number): { name: string; qty: number; unit: number | null } {
  let m = rest.match(/^(.*?)\s*(\d{1,3})\s*[xX×@]\s*((?:rp\.?\s*)?[\d.,]+)\s*$/i);
  if (m && m[1].trim()) {
    const unit = trailingAmount(m[3], digits)?.value ?? null;
    return { name: m[1].trim(), qty: Number(m[2]), unit };
  }
  m = rest.match(/^(.*?)\s+(\d{1,3})\s*[xX×]$/);
  if (m) return { name: m[1].trim(), qty: Number(m[2]), unit: null };
  m = rest.match(/^(\d{1,3})\s*[xX×]\s+(.*)$/);
  if (m) return { name: m[2].trim(), qty: Number(m[1]), unit: null };
  return { name: rest.trim(), qty: 1, unit: null };
}

const clean = (s: string) => s.replace(/[|_*~=#]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : s);

export function parseReceipt(raw: OcrLine[], digits = 0): ReceiptDraft {
  const lines = raw.map((l) => ({ ...l, text: clean(l.text) })).filter((l) => l.text.length > 0);
  const out: ReceiptDraft = { merchant: '', date: findDate(lines.map((l) => l.text)), items: [], tax: 0, service: 0, discount: 0, total: 0, totalFound: false };

  // Merchant: first line with letters that isn't an address/phone/date line.
  const merchantLine = lines.slice(0, 5).find((l) => /[a-z]{3,}/i.test(l.text) && !/\d{4,}|jl\.?|jalan|telp|npwp|www|http/i.test(l.text) && !trailingAmount(l.text));
  out.merchant = merchantLine ? titleCase(merchantLine.text) : '';

  let pendingName: OcrLine | null = null;
  let afterTotal = false;
  for (const l of lines) {
    const amt = trailingAmount(l.text, digits);
    if (!amt || (amt.rest === '' && !pendingName)) {
      // A name on its own line; its price may follow on the next ("5 x 3.200   16.000").
      if (!amt && /[a-z]{2,}/i.test(l.text) && !SKIP.test(l.text) && !TOTAL.test(l.text) && l !== merchantLine && !DATE.test(l.text)) pendingName = l;
      continue;
    }
    const label = amt.rest;
    if (SUBTOTAL.test(label)) continue;
    if (TAX.test(label)) { out.tax = Math.abs(amt.value); continue; }
    if (SERVICE.test(label)) { out.service = Math.abs(amt.value); continue; }
    if (TOTAL.test(label)) {
      if (!out.totalFound) { out.total = Math.abs(amt.value); out.totalFound = true; }
      afterTotal = true;
      continue;
    }
    if (DISCOUNT.test(label) || amt.value < 0) { out.discount += Math.abs(amt.value); continue; }
    if (afterTotal || SKIP.test(label) || DATE_WORD.test(l.text)) continue;
    if (DATE.test(label) || /^\d+$/.test(label.replace(/\s/g, ''))) {
      // "5 x 3.200 16.000" under a name line.
      const q = label.match(/^(\d{1,3})\s*[xX×@]\s*([\d.,]+)$/);
      if (q && pendingName) {
        const unit = trailingAmount(q[2], digits)?.value ?? 0;
        out.items.push(item(pendingName.text, Number(q[1]), unit, amt.value, Math.min(pendingName.confidence, l.confidence)));
        pendingName = null;
      }
      continue;
    }
    const q = splitQty(label, digits);
    if (!/[a-z]{2,}/i.test(q.name) && pendingName) {
      const pq = label.match(/^(\d{1,3})\s*[xX×@]\s*([\d.,]+)$/);
      out.items.push(item(pendingName.text, pq ? Number(pq[1]) : 1, pq ? (trailingAmount(pq[2], digits)?.value ?? null) : null, amt.value, Math.min(pendingName.confidence, l.confidence)));
      pendingName = null;
      continue;
    }
    if (!/[a-z]{2,}/i.test(q.name)) continue;
    out.items.push(item(q.name, q.qty, q.unit, amt.value, l.confidence));
    pendingName = null;
  }
  if (!out.totalFound) out.total = receiptSum(out);
  return out;
}

function item(name: string, qty: number, unit: number | null, price: number, confidence: number): ReceiptItem {
  const mathOk = unit === null || Math.abs(unit * qty - price) < 1;
  return { name: titleCase(name.replace(/\s*[xX×]\s*$/, '').trim()), qty: Math.max(1, qty), price, flagged: confidence < LOW_CONFIDENCE || !mathOk };
}

export const itemsSum = (d: Pick<ReceiptDraft, 'items'>) => d.items.reduce((a, i) => a + i.price, 0);
export const receiptSum = (d: Pick<ReceiptDraft, 'items' | 'tax' | 'service' | 'discount'>) => itemsSum(d) + d.tax + d.service - d.discount;
/** Items plus tax and service, less discounts, equal the printed total. */
export const addsUp = (d: ReceiptDraft) => Math.abs(receiptSum(d) - d.total) < 1;
