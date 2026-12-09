import type { Bytes } from './pdfOps';

/**
 * Image work for the document tools on a canvas: OffscreenCanvas in the toolkit worker, a normal canvas on
 * the page when the browser has no OffscreenCanvas. Input is already a browser-readable image (HEIC is
 * converted on the page first).
 */

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
export type ImgFormat = 'image/jpeg' | 'image/webp' | 'image/png';

export function canvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const ctx = (c: AnyCanvas) => c.getContext('2d') as CanvasRenderingContext2D;

export async function encode(c: AnyCanvas, type: ImgFormat, quality?: number): Promise<Blob> {
  if ('convertToBlob' in c) return c.convertToBlob({ type, quality });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), type, quality));
}
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer()) as Bytes;

/** Draws an image scaled so its longest side is at most `side`. */
function drawScaled(bmp: ImageBitmap, side: number, fill?: string): AnyCanvas {
  const s = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const c = canvas(w, h);
  const g = ctx(c);
  if (fill) {
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  return c;
}

/** JPEG → smaller JPEG (for the photos inside PDFs and ZIPs). */
export async function reencodeJpeg(jpeg: Bytes, quality: number, side: number): Promise<{ bytes: Bytes; w: number; h: number } | null> {
  const bmp = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }));
  try {
    const c = drawScaled(bmp, side, '#FFFFFF');
    return { bytes: await bytesOf(await encode(c, 'image/jpeg', quality)), w: c.width, h: c.height };
  } finally {
    bmp.close();
  }
}

/**
 * Encodes at the quality asked; with a size limit, lowers quality (not below 0.4) and then the pixel size
 * until the file fits.
 */
async function fit(c: AnyCanvas, type: ImgFormat, quality: number, maxBytes: number | null): Promise<{ blob: Blob; w: number; h: number }> {
  let blob = await encode(c, type, type === 'image/png' ? undefined : quality);
  if (!maxBytes || blob.size <= maxBytes) return { blob, w: c.width, h: c.height };
  let q = quality;
  let cur = c;
  for (let i = 0; i < 14 && blob.size > maxBytes; i++) {
    if (type !== 'image/png' && q > 0.45) q -= 0.1;
    else {
      const next = canvas(Math.max(1, Math.round(cur.width * 0.85)), Math.max(1, Math.round(cur.height * 0.85)));
      const g = ctx(next);
      g.imageSmoothingQuality = 'high';
      g.drawImage(cur as CanvasImageSource, 0, 0, next.width, next.height);
      cur = next;
    }
    blob = await encode(cur, type, type === 'image/png' ? undefined : q);
  }
  return { blob, w: cur.width, h: cur.height };
}

export interface CompressOpts { format: ImgFormat; quality: number; maxBytes: number | null }
export async function compressImage(src: Blob, o: CompressOpts): Promise<{ bytes: Bytes; w: number; h: number }> {
  const bmp = await createImageBitmap(src);
  try {
    const c = drawScaled(bmp, 8000, o.format === 'image/jpeg' ? '#FFFFFF' : undefined);
    const r = await fit(c, o.format, o.quality, o.maxBytes);
    return { bytes: await bytesOf(r.blob), w: r.w, h: r.h };
  } finally {
    bmp.close();
  }
}

export const RATIOS = ['free', '1:1', '3:4', '4:3', '2:3', '3:2', '4:5', '9:16', '16:9'] as const;
export type Ratio = (typeof RATIOS)[number];
export interface ResizeOpts { ratio: Ratio; rotate: 0 | 90 | 180 | 270; flip: boolean; fit: boolean; side: number | null; format: ImgFormat; maxBytes: number | null }

/** Output size of a resize: rotated size cut (or padded, with fit) to the ratio, then the longest side limited. */
export function resizeSize(w: number, h: number, o: Pick<ResizeOpts, 'ratio' | 'rotate' | 'fit' | 'side'>): { w: number; h: number } {
  let [W, H] = o.rotate % 180 ? [h, w] : [w, h];
  if (o.ratio !== 'free') {
    const [a, b] = o.ratio.split(':').map(Number);
    const r = a / b;
    if (o.fit === W / H > r) H = W / r;
    else W = H * r;
  }
  const s = o.side ? Math.min(1, o.side / Math.max(W, H)) : 1;
  return { w: Math.max(1, Math.round(W * s)), h: Math.max(1, Math.round(H * s)) };
}

export async function resizeImage(src: Blob, o: ResizeOpts): Promise<{ bytes: Bytes; w: number; h: number }> {
  const bmp = await createImageBitmap(src);
  try {
    const { w, h } = resizeSize(bmp.width, bmp.height, o);
    const c = canvas(w, h);
    const g = ctx(c);
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.translate(w / 2, h / 2);
    g.rotate((o.rotate * Math.PI) / 180);
    if (o.flip) g.scale(-1, 1);
    // Rotated image box, scaled to cover (crop) or to fit inside (pad) the output.
    const [iw, ih] = o.rotate % 180 ? [bmp.height, bmp.width] : [bmp.width, bmp.height];
    const s = o.fit ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    g.drawImage(bmp, (-bmp.width * s) / 2, (-bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    const r = await fit(c, o.format, 0.9, o.maxBytes);
    return { bytes: await bytesOf(r.blob), w: r.w, h: r.h };
  } finally {
    bmp.close();
  }
}

/** Any readable image → JPEG/PNG/WebP at a quality (for Convert and for images going into a PDF). */
export async function convertImage(src: Blob, format: ImgFormat, quality: number, side = 8000): Promise<{ bytes: Bytes; w: number; h: number }> {
  const bmp = await createImageBitmap(src);
  try {
    const c = drawScaled(bmp, side, format === 'image/jpeg' ? '#FFFFFF' : undefined);
    return { bytes: await bytesOf(await encode(c, format, format === 'image/png' ? undefined : quality)), w: c.width, h: c.height };
  } finally {
    bmp.close();
  }
}

/** Text across the middle of an image: grey, rotated, see-through (Watermark on photos). */
export async function watermarkImage(src: Blob, o: { text: string; angle: number; opacity: number; size: 'small' | 'medium' | 'large' }, format: ImgFormat): Promise<{ bytes: Bytes; w: number; h: number }> {
  const bmp = await createImageBitmap(src);
  try {
    const c = drawScaled(bmp, 8000, format === 'image/jpeg' ? '#FFFFFF' : undefined);
    const g = ctx(c);
    const size = Math.min(c.width, c.height) * { small: 0.08, medium: 0.12, large: 0.17 }[o.size];
    g.translate(c.width / 2, c.height / 2);
    g.rotate((-o.angle * Math.PI) / 180);
    g.globalAlpha = o.opacity;
    g.fillStyle = '#737373';
    g.font = `bold ${size}px Helvetica, Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(o.text, 0, 0);
    return { bytes: await bytesOf(await encode(c, format, 0.92)), w: c.width, h: c.height };
  } finally {
    bmp.close();
  }
}
