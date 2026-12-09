import type { OcrLine } from '../domain/receipt';

/**
 * On-device receipt OCR (Tesseract.js in a Web Worker). Engine and English + Indonesian data load
 * from this app's own /ocr/ folder; the service worker keeps them for offline use.
 */
export async function readReceipt(image: Blob, onProgress?: (p: number) => void): Promise<OcrLine[]> {
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  const prepared = await prepareReceipt(image);
  const worker = await createWorker(['ind', 'eng'], OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/',
    langPath: '/ocr',
    gzip: true,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(m.progress);
    }
  });
  try {
    // One block of text lines: keeps a name and its price (far right) on the same line.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1', user_defined_dpi: '300' });
    const { data } = await worker.recognize(prepared, {}, { blocks: true });
    return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text.trim(), confidence: l.confidence }))));
  } finally {
    await worker.terminate();
  }
}

/**
 * Receipt photo → clean black-on-white image: scaled so text is large enough, grey, then an
 * adaptive threshold (Bradley) that copes with shadows and faded thermal print.
 */
export async function prepareReceipt(image: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(image);
  const scale = Math.min(Math.max(1600 / bmp.width, 0.5), 2.5, Math.sqrt(9_000_000 / (bmp.width * bmp.height)));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const img = g.getImageData(0, 0, w, h);
  binarize(img.data, w, h);
  g.putImageData(img, 0, 0);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/png'));
}

/** In place: RGBA → black/white by comparing each pixel with its neighbourhood mean. */
export function binarize(px: Uint8ClampedArray, w: number, h: number, t = 0.15) {
  const grey = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += grey[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(w / 32));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      const s = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
      const v = grey[y * w + x] * area <= s * (1 - t) ? 0 : 255;
      const i = (y * w + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  }
}

/** One page of a document read on the device: the text, and each word's box (image pixels) for a searchable PDF. */
export interface OcrPage { text: string; words: { str: string; x: number; y: number; size: number }[] }

const MIN_CONFIDENCE = 55;

/** Reads pages one after another with one engine (Indonesian + English, automatic layout). */
export async function readDocument(pages: Blob[], onProgress?: (p: number) => void): Promise<OcrPage[]> {
  const { createWorker, OEM } = await import('tesseract.js');
  let at = 0;
  const worker = await createWorker(['ind', 'eng'], OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/',
    langPath: '/ocr',
    gzip: true,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.((at + m.progress) / pages.length);
    }
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const out: OcrPage[] = [];
    for (const [i, p] of pages.entries()) {
      at = i;
      const { data } = await worker.recognize(p, {}, { text: true, blocks: true });
      // Lines the engine is unsure of are mostly photos and patterns read as letters: leave them out.
      const paras = (data.blocks ?? []).flatMap((bl) => bl.paragraphs.map((pa) => pa.lines.filter((l) => l.confidence >= MIN_CONFIDENCE && l.text.trim())));
      const text = paras.filter((ls) => ls.length).map((ls) => ls.map((l) => l.text.trim()).join('\n')).join('\n\n');
      const words = paras.flat().flatMap((l) => l.words.filter((w) => w.confidence >= MIN_CONFIDENCE).map((w) => ({ str: w.text, x: w.bbox.x0, y: w.bbox.y0, size: w.bbox.y1 - w.bbox.y0 })));
      out.push({ text, words });
    }
    return out;
  } finally {
    await worker.terminate();
  }
}
