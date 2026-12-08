import type { OcrLine } from '../domain/receipt';

/**
 * On-device receipt OCR (Tesseract.js in a Web Worker). Engine and English + Indonesian data load
 * from this app's own /ocr/ folder; the service worker keeps them for offline use.
 */
export async function readReceipt(image: Blob, onProgress?: (p: number) => void): Promise<OcrLine[]> {
  const { createWorker, OEM } = await import('tesseract.js');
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
    const { data } = await worker.recognize(image, {}, { blocks: true });
    return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text.trim(), confidence: l.confidence }))));
  } finally {
    await worker.terminate();
  }
}
