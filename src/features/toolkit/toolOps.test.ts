import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { compressPdf, everyN, jpegBytes, mergeFiles, pageCount, parseRanges, splitPdf, toRanges, watermarkPdf, type Bytes } from './pdfOps';
import { shrinkZip, zipFiles, zipInfo } from './zipOps';

async function pdf(pages: number): Promise<Bytes> {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([200, 300]).drawText(`Page ${i + 1}`, { x: 20, y: 250, size: 14 });
  return (await d.save()) as Bytes;
}

// 1×1 white PNG and a tiny baseline JPEG.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0)) as Bytes;
const JPEG = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), (c) => c.charCodeAt(0)) as Bytes;

describe('pdf tools', () => {
  it('merges PDFs and images in order', async () => {
    const out = await mergeFiles([
      { name: 'a.pdf', mime: 'application/pdf', bytes: await pdf(3) },
      { name: 'b.png', mime: 'image/png', bytes: PNG },
      { name: 'c.pdf', mime: 'application/pdf', bytes: await pdf(2) }
    ]);
    expect(await pageCount(out)).toBe(6);
  });

  it('reads page ranges and splits', async () => {
    expect(parseRanges('1-3, 5, 8-', 10)).toEqual([[1, 2, 3], [5], [8, 9, 10]]);
    expect(parseRanges('2–4', 9)).toEqual([[2, 3, 4]]);
    expect(parseRanges('0-2', 5)).toBeNull();
    expect(parseRanges('4-2', 5)).toBeNull();
    expect(parseRanges('7', 5)).toBeNull();
    expect(parseRanges('abc', 5)).toBeNull();
    expect(toRanges([7, 2, 3, 4, 9, 10])).toBe('2-4, 7, 9-10');
    expect(parseRanges(toRanges([7, 2, 3, 4]), 9)?.flat()).toEqual([2, 3, 4, 7]);
    expect(everyN(4, 10)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10]]);
    const parts = await splitPdf(await pdf(5), [[1, 2], [5]]);
    expect(await Promise.all(parts.map(pageCount))).toEqual([2, 1]);
  });

  it('watermarks every page', async () => {
    const out = await watermarkPdf(await pdf(2), { text: 'COPY', angle: -28, opacity: 0.4, size: 'large' });
    expect(await pageCount(out)).toBe(2);
    expect(out.length).toBeGreaterThan(0);
  });

  it('re-encodes JPEG images and keeps the smaller file', async () => {
    const d = await PDFDocument.create();
    const big = new Uint8Array(20_000) as Bytes;
    big.set(JPEG);
    const img = await d.embedJpg(JPEG);
    d.addPage([100, 100]).drawImage(img, { x: 0, y: 0, width: 100, height: 100 });
    // Make the stored JPEG large, as a photo would be (images are written on save, so reload first).
    const d2 = await PDFDocument.load(await d.save());
    for (const [ref, obj] of d2.context.enumerateIndirectObjects())
      if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) d2.context.assign(ref, PDFRawStream.of(obj.dict, big));
    const src = (await d2.save()) as Bytes;
    expect(await jpegBytes(src)).toBe(20_000);
    let calls = 0;
    const out = await compressPdf(src, 'medium', async (_b, q, side) => {
      calls++;
      expect([q, side]).toEqual([0.65, 1800]);
      return { bytes: JPEG, w: 1, h: 1 };
    });
    expect(calls).toBe(1);
    expect(out.length).toBeLessThan(src.length);
    expect(await jpegBytes(out)).toBe(JPEG.length);
    // Nothing smaller: the original comes back.
    expect(await compressPdf(src, 'high', async () => null)).toBe(src);
  });
});

describe('zip tools', () => {
  it('packs outputs with unique names', () => {
    const z = zipFiles([{ name: 'a.pdf', bytes: new Uint8Array([1]) as Bytes }, { name: 'a.pdf', bytes: new Uint8Array([2]) as Bytes }]);
    expect(Object.keys(unzipSync(z))).toEqual(['a.pdf', 'a-2.pdf']);
  });

  it('shrinks a stored ZIP and keeps every file', async () => {
    const text = strToU8('hello world '.repeat(5000));
    const src = zipSync({ 'notes.txt': [text, { level: 0 }], 'dir/': new Uint8Array(0), 'dir/more.txt': [text, { level: 0 }] }) as Bytes;
    const out = await shrinkZip(src, { level: 'max', images: true, pdfs: true, reencode: async () => null });
    expect(out.length).toBeLessThan(src.length / 10);
    const files = unzipSync(out);
    expect(Object.keys(files).sort()).toEqual(['dir/', 'dir/more.txt', 'notes.txt']);
    expect(files['notes.txt'].length).toBe(text.length);
    expect(zipInfo(out).files).toBe(2);
  });
});

describe('resize size', async () => {
  const { resizeSize } = await import('./imageOps');
  it('crops or pads to the ratio, rotates and limits the longest side', () => {
    expect(resizeSize(4000, 3000, { ratio: 'free', rotate: 0, fit: false, side: null })).toEqual({ w: 4000, h: 3000 });
    expect(resizeSize(4000, 3000, { ratio: '1:1', rotate: 0, fit: false, side: null })).toEqual({ w: 3000, h: 3000 });
    expect(resizeSize(4000, 3000, { ratio: '1:1', rotate: 0, fit: true, side: null })).toEqual({ w: 4000, h: 4000 });
    expect(resizeSize(4000, 3000, { ratio: '3:4', rotate: 90, fit: false, side: 1440 })).toEqual({ w: 1080, h: 1440 });
    expect(resizeSize(1080, 1920, { ratio: '16:9', rotate: 0, fit: false, side: null })).toEqual({ w: 1080, h: 608 });
  });
});
