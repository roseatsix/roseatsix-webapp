import { compressImage, convertImage, reencodeJpeg, resizeImage, watermarkImage, type CompressOpts, type ImgFormat, type ResizeOpts } from './imageOps';
import { compressPdf, imagesToPdf, jpegBytes, mergeFiles, pageCount, splitPdf, watermarkPdf, type Bytes, type InFile, type PdfQuality, type WatermarkOpts } from './pdfOps';
import { shrinkZip, zipFiles, zipInfo, type ZipLevel } from './zipOps';

/** Everything the toolkit worker can do; the page calls these through `runOp` (or directly without a worker). */
export const ops = {
  pageCount: (b: Bytes) => pageCount(b),
  jpegBytes: (b: Bytes) => jpegBytes(b),
  zipInfo: (b: Bytes) => zipInfo(b),
  zip: (files: { name: string; bytes: Bytes }[]) => zipFiles(files),
  /** Images other than JPEG/PNG become JPEG pages first. */
  merge: async (files: InFile[]) => {
    const ready: InFile[] = [];
    for (const f of files) {
      if (f.mime === 'application/pdf' || f.mime === 'image/jpeg' || f.mime === 'image/png') ready.push(f);
      else ready.push({ ...f, mime: 'image/jpeg', bytes: (await convertImage(new Blob([f.bytes], { type: f.mime }), 'image/jpeg', 0.9)).bytes });
    }
    return mergeFiles(ready);
  },
  split: (b: Bytes, groups: number[][]) => splitPdf(b, groups),
  watermark: (b: Bytes, o: WatermarkOpts) => watermarkPdf(b, o),
  watermarkImage: (b: Blob, o: WatermarkOpts, f: ImgFormat) => watermarkImage(b, o, f),
  compressPdf: (b: Bytes, q: PdfQuality) => compressPdf(b, q, reencodeJpeg),
  shrinkZip: (b: Bytes, o: { level: ZipLevel; images: boolean; pdfs: boolean }) => shrinkZip(b, { ...o, reencode: reencodeJpeg }),
  compressImage: (b: Blob, o: CompressOpts) => compressImage(b, o),
  resizeImage: (b: Blob, o: ResizeOpts) => resizeImage(b, o),
  convertImage: (b: Blob, f: ImgFormat, q: number) => convertImage(b, f, q),
  imagesToPdf: (pages: Parameters<typeof imagesToPdf>[0]) => imagesToPdf(pages)
};
export type Ops = typeof ops;
export type OpName = keyof Ops;
