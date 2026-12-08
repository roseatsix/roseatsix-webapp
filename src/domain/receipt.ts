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

const TOTAL = /\b(grand\s*t[o0]ta[l1i]|t[o0]ta[l1i](\s*(belanja|bayar|harga|tagihan))?|jumlah(\s*bayar)?|amount\s*due|tagihan)\b/i;
/** "Total item 6", "Jumlah qty" — counts, not money. */
const COUNT = /\b(t[o0]ta[l1i]|jumlah|jml)\s*(item|qty|barang|brg|pcs)\b/i;
const SUBTOTAL = /\b(sub\s*-?\s*total|subtotal)\b/i;
const TAX = /\b(ppn|pb1|pajak|tax|vat)\b/i;
const SERVICE = /\b(service|servis|layanan|svc)\b/i;
const DISCOUNT = /\b(disc|diskon|discount|potongan|hemat|promo|voucher)\b/i;
const SKIP = new RegExp('\\b(' + [
  'tunai', 'cash', 'kembali', 'kembalian', 'change', 'bayar', 'pembayaran', 'debit', 'kredit', 'credit', 'card', 'kartu', 'qris', 'gopay', 'ovo', 'dana', 'shopeepay', 'linkaja', 'edc',
  'npwp', 'telp', 'tlp', 'tel', 'phone', 'hp', 'wa', 'whatsapp', 'fax', 'email', 'www', 'http', 'kode\\s*pos', 'kel', 'kec', 'kab', 'kota', 'prov', 'rt', 'rw', 'blok', 'ruko', 'gedung', 'lt',
  'jl', 'jln', 'jalan', 'alamat', 'pt', 'cv', 'tbk', 'kasir', 'cashier', 'shift', 'pos', 'terminal', 'station', 'trx', 'ref', 'id', 'no', 'nomor', 'invoice', 'inv', 'order', 'bill', 'meja', 'table',
  'pax', 'tamu', 'guest', 'waiter', 'server', 'struk', 'receipt', 'mid', 'tid', 'batch', 'appr', 'approval', 'auth', 'sn', 'serial', 'terima\\s*kasih', 'thank', 'member', 'poin', 'point', 'saldo',
  'balance', 'tgl', 'tanggal', 'date', 'jam', 'time', 'waktu', 'items?\\s*:', 'qty\\s*:'
].join('|') + ')\\b', 'i');
const MONEY = /(-?)\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:([.,])(\d{1,2}))?\s*(-?)$/i;

/**
 * OCR misreads in the price at the end of a line: letters that look like digits ("16.0O0",
 * "2l.500", "S.000"), a space after the thousands dot ("16. 000"), "Rp" stuck to the number.
 */
export function fixAmount(line: string): { text: string; fixed: boolean } {
  let t = line.replace(/(\d)([.,])\s+(\d{3})(?!\d)/g, '$1$2$3');
  const m = t.match(/(\S+)\s*$/);
  if (!m) return { text: t, fixed: false };
  const tok = m[1];
  const digits = (tok.match(/\d/g) ?? []).length;
  if (!/^-?(?:rp\.?)?[\dOoDIl|iSsBZ.,]+-?$/i.test(tok) || digits < 2 || /^[a-z]+$/i.test(tok.replace(/^rp\.?/i, ''))) return { text: t, fixed: false };
  const body = tok.replace(/^(-?)(rp\.?)?/i, '$1');
  const fixedBody = body.replace(/[OoD]/g, '0').replace(/[Il|i]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
  if (fixedBody === body) return { text: t, fixed: false };
  return { text: `${t.slice(0, t.length - m[0].length).trimEnd()} ${fixedBody}`.trim(), fixed: true };
}

/** Number at the end of a line, in whole currency units (decimals kept when the currency has them). */
export function trailingAmount(line: string, digits = 0): { value: number; rest: string; grouped: boolean; raw: string } | null {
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
  return { value: neg ? -value : value, rest: line.trim().slice(0, m.index).trim(), grouped: /[.,]\d{3}/.test(m[2]), raw: m[2] };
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

const clean = (s: string) => s.replace(/[|_*~=#;]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : s);
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
/** Looks like words: a 3+ letter word, and mostly letters. */
const wordy = (s: string) => /\p{L}{3,}/u.test(s) && letters(s) / Math.max(1, s.replace(/\s/g, '').length) >= 0.5;
/** Phone numbers, ids, postcodes: no thousands dots and a leading 0, or 7+ digits. */
const idLike = (a: { raw: string; grouped: boolean }) => !a.grouped && (/^0\d{2,}/.test(a.raw) || a.raw.length >= 7);

export function parseReceipt(raw: OcrLine[], digits = 0): ReceiptDraft {
  const lines = raw
    .map((l) => {
      const f = fixAmount(clean(l.text));
      return { ...l, text: f.text, fixed: f.fixed };
    })
    .filter((l) => l.text.length > 0);
  const texts = lines.map((l) => l.text);
  const out: ReceiptDraft = { merchant: '', date: findDate(texts), items: [], tax: 0, service: 0, discount: 0, total: 0, totalFound: false };

  // Most receipts print "16.000"; then a bare "13720" (postcode) or "1234567" (id) is not a price.
  const amounts = lines.map((l) => trailingAmount(l.text, digits));
  const groupedStyle = amounts.filter((a) => a?.grouped).length >= 2;
  const priceLike = (a: NonNullable<ReturnType<typeof trailingAmount>>) => !idLike(a) && (a.grouped || !groupedStyle || Math.abs(a.value) < 1000) && Math.abs(a.value) > 0;

  // Header (shop name, address, phone, date): up to the first date line in the top half, else up to
  // the first line that reads like an item.
  const dateAt = lines.findIndex((l, i) => i < lines.length / 2 && (DATE.test(l.text) || DATE_WORD.test(l.text)));
  const firstItem = lines.findIndex((_l, i) => amounts[i] && priceLike(amounts[i]!) && amounts[i]!.grouped && wordy(amounts[i]!.rest) && !SKIP.test(amounts[i]!.rest) && !TOTAL.test(amounts[i]!.rest));
  const headerEnd = dateAt >= 0 ? dateAt + 1 : Math.max(0, firstItem);

  const merchantLine = lines.slice(0, Math.max(3, headerEnd)).find((l) => wordy(l.text) && !SKIP.test(l.text) && !/\d{4,}/.test(l.text) && !DATE.test(l.text));
  out.merchant = merchantLine ? titleCase(merchantLine.text.replace(/[^\p{L}\p{N}&'.\- ]/gu, '').trim()) : '';

  let pendingName: (typeof lines)[number] | null = null;
  let afterTotal = false;
  lines.forEach((l, i) => {
    const amt = amounts[i];
    const header = i < headerEnd;
    if (!amt || (amt.rest === '' && !pendingName)) {
      // A name on its own line; its price may follow on the next ("2 x 24.000   48.000").
      if (!header && !afterTotal && !amt && wordy(l.text) && !SKIP.test(l.text) && !TOTAL.test(l.text) && !DATE.test(l.text)) pendingName = l;
      return;
    }
    const label = amt.rest;
    // After the total: payment, change, tax info (already in the prices), customer service lines.
    if (afterTotal || COUNT.test(label) || SUBTOTAL.test(label)) return;
    if (!priceLike(amt)) return;
    if (TAX.test(label)) { out.tax = Math.abs(amt.value); return; }
    if (SERVICE.test(label)) { out.service = Math.abs(amt.value); return; }
    if (TOTAL.test(label)) {
      if (!out.totalFound) { out.total = Math.abs(amt.value); out.totalFound = true; }
      afterTotal = true;
      return;
    }
    if (header) return;
    if (DISCOUNT.test(label) || amt.value < 0) { out.discount += Math.abs(amt.value); return; }
    if (SKIP.test(label) || DATE.test(label) || DATE_WORD.test(l.text)) return;
    const qtyOnly = label.match(/^(\d{1,3})\s*[xX×@]\s*((?:rp\.?\s*)?[\d.,]+)$/i);
    if ((qtyOnly || /^[\d\s]*$/.test(label)) && pendingName) {
      // "2 x 24.000   48.000" under a name line.
      const unit = qtyOnly ? (trailingAmount(qtyOnly[2], digits)?.value ?? null) : null;
      out.items.push(item(pendingName.text, qtyOnly ? Number(qtyOnly[1]) : 1, unit, amt.value, Math.min(pendingName.confidence, l.confidence), l.fixed));
      pendingName = null;
      return;
    }
    const q = splitQty(label, digits);
    const name = q.name.replace(/^\d{4,}\s+/, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '');
    if (!wordy(name)) return;
    out.items.push(item(name, q.qty, q.unit, amt.value, l.confidence, l.fixed));
    pendingName = null;
  });
  if (out.totalFound) out.items = out.items.filter((x) => x.price <= out.total);
  if (!out.totalFound) out.total = receiptSum(out);
  return out;
}

function item(name: string, qty: number, unit: number | null, price: number, confidence: number, fixed = false): ReceiptItem {
  const mathOk = unit === null || Math.abs(unit * qty - price) < 1;
  const clean = name.replace(/\s*[xX×]\s*$/, '').trim();
  const unsure = letters(clean) / Math.max(1, clean.replace(/\s/g, '').length) < 0.7;
  return { name: titleCase(clean), qty: Math.max(1, qty), price, flagged: confidence < LOW_CONFIDENCE || !mathOk || fixed || unsure };
}

export const itemsSum = (d: Pick<ReceiptDraft, 'items'>) => d.items.reduce((a, i) => a + i.price, 0);
export const receiptSum = (d: Pick<ReceiptDraft, 'items' | 'tax' | 'service' | 'discount'>) => itemsSum(d) + d.tax + d.service - d.discount;
/** Items plus tax and service, less discounts, equal the printed total. */
export const addsUp = (d: ReceiptDraft) => Math.abs(receiptSum(d) - d.total) < 1;
