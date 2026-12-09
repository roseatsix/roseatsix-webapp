import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Bytes } from './pdfOps';

/**
 * PDF pages to canvases on the device (pdf.js, legacy build for older iOS; it runs its own worker).
 * Used for page thumbnails, PDF to images, hiding details and OCR of PDFs.
 */
let lib: Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> | null = null;
function pdfjs() {
  lib ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
    return m;
  });
  return lib;
}

export async function openPdf(bytes: Bytes): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  // pdf.js takes ownership of the buffer it gets: give it a copy.
  return m.getDocument({ data: bytes.slice() }).promise;
}

/** Page n (1-based) drawn `width` pixels wide on a white background. */
export async function renderPage(doc: PDFDocumentProxy, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const c = document.createElement('canvas');
  c.width = Math.round(viewport.width);
  c.height = Math.round(viewport.height);
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, canvas: c, viewport }).promise;
  page.cleanup();
  return c;
}
