import { degrees, PDFDocument, PDFName, PDFNumber, PDFRawStream, rgb, StandardFonts } from 'pdf-lib';

/**
 * PDF work for the document tools (pdf-lib only, no DOM): runs in the toolkit Web Worker and in tests.
 * Image re-encoding is passed in, so the worker can use OffscreenCanvas and tests a stub.
 */

export type Bytes = Uint8Array<ArrayBuffer>;
export interface InFile { name: string; mime: string; bytes: Bytes }

const A4_W = 595.28;
const out = async (doc: PDFDocument): Promise<Bytes> => (await doc.save({ useObjectStreams: true })) as Bytes;

export async function pageCount(bytes: Bytes): Promise<number> {
  return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
}

/** One PDF from PDFs (all pages, in order) and JPEG/PNG images (one page each, A4 width). */
export async function mergeFiles(files: InFile[]): Promise<Bytes> {
  const doc = await PDFDocument.create();
  for (const f of files) {
    if (f.mime === 'application/pdf') {
      const src = await PDFDocument.load(f.bytes, { ignoreEncryption: true });
      for (const p of await doc.copyPages(src, src.getPageIndices())) doc.addPage(p);
    } else {
      const img = f.mime === 'image/png' ? await doc.embedPng(f.bytes) : await doc.embedJpg(f.bytes);
      const scale = A4_W / img.width;
      const page = doc.addPage([A4_W, img.height * scale]);
      page.drawImage(img, { x: 0, y: 0, width: A4_W, height: img.height * scale });
    }
  }
  return out(doc);
}

/** One PDF per group of page numbers (1-based). */
export async function splitPdf(bytes: Bytes, groups: number[][]): Promise<Bytes[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const res: Bytes[] = [];
  for (const g of groups) {
    const doc = await PDFDocument.create();
    for (const p of await doc.copyPages(src, g.map((n) => n - 1))) doc.addPage(p);
    res.push(await out(doc));
  }
  return res;
}

/** "1-3, 5, 8-" → [[1,2,3],[5],[8..count]]; null when a part is not a valid range. */
export function parseRanges(text: string, count: number): number[][] | null {
  const parts = text.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const groups: number[][] = [];
  for (const part of parts) {
    const m = /^(\d+)?\s*(?:[-–]\s*(\d+)?)?$/.exec(part);
    if (!m || (!m[1] && !m[2])) return null;
    const dash = /[-–]/.test(part);
    const a = m[1] ? Number(m[1]) : 1;
    const b = dash ? (m[2] ? Number(m[2]) : count) : a;
    if (a < 1 || b > count || a > b) return null;
    groups.push(Array.from({ length: b - a + 1 }, (_, i) => a + i));
  }
  return groups;
}

/** Pages in groups of n: 10 pages, n = 4 → 1-4, 5-8, 9-10. */
export function everyN(n: number, count: number): number[][] {
  const g: number[][] = [];
  for (let i = 1; i <= count; i += Math.max(1, n)) g.push(Array.from({ length: Math.min(n, count - i + 1) }, (_, k) => i + k));
  return g;
}

export interface WatermarkOpts { text: string; angle: number; opacity: number; size: 'small' | 'medium' | 'large' }
const WM_SIZE = { small: 0.08, medium: 0.12, large: 0.17 };

/** Text across the middle of every page: grey, rotated, see-through. */
export async function watermarkPdf(bytes: Bytes, o: WatermarkOpts): Promise<Bytes> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.min(width, height) * WM_SIZE[o.size];
    const w = font.widthOfTextAtSize(o.text, size);
    const rad = (o.angle * Math.PI) / 180;
    // Rotate about the text centre, placed at the page centre.
    const x = width / 2 - (Math.cos(rad) * w) / 2 + (Math.sin(rad) * size * 0.35);
    const y = height / 2 - (Math.sin(rad) * w) / 2 - (Math.cos(rad) * size * 0.35);
    page.drawText(o.text, { x, y, size, font, color: rgb(0.45, 0.45, 0.45), opacity: o.opacity, rotate: degrees(o.angle) });
  }
  return out(doc);
}

/** Re-encodes one JPEG (bytes, quality 0–1, longest side) → smaller JPEG with its size, or null to keep it. */
export type Reencode = (jpeg: Bytes, quality: number, maxSide: number) => Promise<{ bytes: Bytes; w: number; h: number } | null>;
export type PdfQuality = 'small' | 'medium' | 'high';
export const PDF_QUALITY: Record<PdfQuality, { q: number; side: number }> = { small: { q: 0.5, side: 1200 }, medium: { q: 0.65, side: 1800 }, high: { q: 0.8, side: 2600 } };

/** Re-encodes the JPEG images inside a PDF (text and vectors stay as they are) and repacks the file. */
export async function compressPdf(bytes: Bytes, quality: PdfQuality, reencode: Reencode): Promise<Bytes> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const { q, side } = PDF_QUALITY[quality];
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (d.get(PDFName.of('Subtype')) !== PDFName.of('Image') || d.get(PDFName.of('Filter')) !== PDFName.of('DCTDecode')) continue;
    // CMYK JPEGs and images with decode arrays are left alone (browsers decode them differently).
    const cs = d.get(PDFName.of('ColorSpace'));
    if (cs && cs !== PDFName.of('DeviceRGB') && cs !== PDFName.of('DeviceGray')) continue;
    if (d.get(PDFName.of('Decode'))) continue;
    const res = await reencode(obj.contents as Bytes, q, side).catch(() => null);
    if (!res || res.bytes.length >= obj.contents.length) continue;
    const nd = d.clone(doc.context);
    nd.set(PDFName.of('Width'), PDFNumber.of(res.w));
    nd.set(PDFName.of('Height'), PDFNumber.of(res.h));
    nd.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
    nd.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
    nd.set(PDFName.of('Length'), PDFNumber.of(res.bytes.length));
    doc.context.assign(ref, PDFRawStream.of(nd, res.bytes));
  }
  const next = await out(doc);
  return next.length < bytes.length ? next : bytes;
}

/** Bytes of the JPEG images inside a PDF (for the size estimate). */
export async function jpegBytes(bytes: Bytes): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  let n = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects())
    if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') && obj.dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode')) n += obj.contents.length;
  return n;
}

/** One page per image (JPEG/PNG), each page the size of its image: for flattened (redacted) pages and searchable PDFs. */
export async function imagesToPdf(pages: { mime: string; bytes: Bytes; w: number; h: number; text?: { str: string; x: number; y: number; size: number }[] }[]): Promise<Bytes> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const p of pages) {
    const img = p.mime === 'image/png' ? await doc.embedPng(p.bytes) : await doc.embedJpg(p.bytes);
    const scale = A4_W / p.w;
    const ph = p.h * scale;
    const page = doc.addPage([A4_W, ph]);
    page.drawImage(img, { x: 0, y: 0, width: A4_W, height: ph });
    // Invisible text layer (OCR words) so the PDF can be searched and copied.
    for (const w of p.text ?? []) {
      const clean = w.str.replace(/[^\x20-\x7E -ÿ]/g, '');
      if (clean) page.drawText(clean, { x: w.x * scale, y: ph - (w.y + w.size) * scale, size: Math.max(1, w.size * scale), font, opacity: 0 });
    }
  }
  return out(doc);
}

/** Page numbers → "2-4, 7" (for the picked-pages field). */
export function toRanges(pages: number[]): string {
  const s = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
}
