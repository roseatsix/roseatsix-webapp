import { unzipSync, zipSync, type Zippable } from 'fflate';
import { compressPdf, type Bytes, type PdfQuality, type Reencode } from './pdfOps';

/** ZIP work for the document tools (fflate, no DOM): pack outputs, and shrink an existing ZIP. */

export function zipFiles(files: { name: string; bytes: Bytes }[]): Bytes {
  const z: Zippable = {};
  const used = new Set<string>();
  for (const f of files) {
    let name = f.name;
    for (let i = 2; used.has(name); i++) name = f.name.replace(/(\.[^.]+)?$/, `-${i}$1`);
    used.add(name);
    z[name] = [f.bytes, { level: 0 }];
  }
  return zipSync(z) as Bytes;
}

export function zipInfo(bytes: Bytes): { files: number; size: number } {
  const all = unzipSync(bytes);
  return { files: Object.keys(all).filter((k) => !k.endsWith('/')).length, size: bytes.length };
}

export type ZipLevel = 'fast' | 'normal' | 'max';
const LEVEL = { fast: 1, normal: 6, max: 9 } as const;
const isJpeg = (n: string) => /\.(jpe?g)$/i.test(n);

/**
 * Recompresses every entry at the chosen level; optionally re-encodes JPEG photos and the images in PDFs
 * first. Already-compressed formats (images, video, archives) are stored, which is smaller than deflating them.
 */
export async function shrinkZip(bytes: Bytes, o: { level: ZipLevel; images: boolean; pdfs: boolean; reencode: Reencode }, onProgress?: (p: number) => void): Promise<Bytes> {
  const all = unzipSync(bytes);
  const names = Object.keys(all);
  const z: Zippable = {};
  const q: PdfQuality = o.level === 'max' ? 'small' : o.level === 'normal' ? 'medium' : 'high';
  for (const [i, name] of names.entries()) {
    let data = all[name] as Bytes;
    if (!name.endsWith('/')) {
      if (o.images && isJpeg(name)) {
        const { q: quality, side } = { small: { q: 0.6, side: 2000 }, medium: { q: 0.72, side: 2600 }, high: { q: 0.82, side: 3600 } }[q];
        const r = await o.reencode(data, quality, side).catch(() => null);
        if (r && r.bytes.length < data.length) data = r.bytes;
      } else if (o.pdfs && /\.pdf$/i.test(name)) {
        data = await compressPdf(data, q, o.reencode).catch(() => data);
      }
    }
    const stored = /\.(jpe?g|png|gif|webp|heic|mp4|mov|mp3|m4a|zip|gz|7z|rar|docx|xlsx|pptx)$/i.test(name);
    z[name] = [data, { level: stored ? 0 : LEVEL[o.level] }];
    onProgress?.((i + 1) / names.length);
  }
  const res = zipSync(z) as Bytes;
  return res.length < bytes.length ? res : bytes;
}
