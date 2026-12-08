/** Shrinks a picked photo on the device before it is encrypted: longest side 1600 px, JPEG. */
export async function compressImage(file: Blob, max = 1600, quality = 0.82): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', quality));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg', w, h };
}

/** Picked image files → compressed, unsaved attachments with preview URLs. */
export async function pickPhotos(files: FileList | null): Promise<import('./store').NewFile[]> {
  const out: import('./store').NewFile[] = [];
  for (const f of Array.from(files ?? [])) {
    if (!f.type.startsWith('image/')) continue;
    const c = await compressImage(f);
    out.push({ id: crypto.randomUUID(), mime: c.mime, size: c.bytes.length, w: c.w, h: c.h, bytes: c.bytes, url: URL.createObjectURL(new Blob([c.bytes], { type: c.mime })) });
  }
  return out;
}
