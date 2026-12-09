import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Copy, EyeOff, FileArchive, FileText, Trash2, Undo2 } from 'lucide-react';
import { useToast } from '../../app/toast';
import { Button, Group, IconButton, Row, SectionTitle, Segmented, Switch } from '../../components/ui';
import { readDocument, type OcrPage } from '../../files/ocr';
import { fmtNumber } from '../../i18n/format';
import { ACCEPT, baseName, drawable, kindOf, toToolFile, type ToolFile } from './files';
import { encode } from './imageOps';
import { AddFiles, Estimate, FileRow, ToolPage, useStartFiles } from './parts';
import type { Bytes } from './pdfOps';
import { openPdf, renderPage } from './pdfRender';
import { runOp } from './run';
import type { ZipLevel } from './zipOps';

const made = (name: string, mime: string, bytes: Bytes) => toToolFile({ name, type: mime, bytes });
const PAGE_W = 1700;

/** Pages of a PDF, or the image, as canvases (PDF pages about 200 dpi). */
async function pageCanvases(f: ToolFile, onPage?: (i: number, n: number) => void): Promise<HTMLCanvasElement[]> {
  if (kindOf(f) === 'pdf') {
    const doc = await openPdf(f.bytes);
    const out: HTMLCanvasElement[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      out.push(await renderPage(doc, n, PAGE_W));
      onPage?.(n, doc.numPages);
    }
    void doc.loadingTask.destroy();
    return out;
  }
  const bmp = await createImageBitmap(await drawable(f));
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0);
  bmp.close();
  return [c];
}
const jpeg = async (c: HTMLCanvasElement, q = 0.85) => new Uint8Array(await (await encode(c, 'image/jpeg', q)).arrayBuffer()) as Bytes;

/** T06: reads the text of a photo or PDF on the device (Indonesian + English); copy it or save a searchable PDF. */
export function OcrTool() {
  const { t } = useTranslation();
  const toast = useToast();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start[0]);
  const [pages, setPages] = useState<{ canvas: HTMLCanvasElement; ocr: OcrPage }[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    setPages(null);
    if (!file) return;
    let live = true;
    setProgress(0);
    void (async () => {
      const canvases = await pageCanvases(file);
      const blobs = await Promise.all(canvases.map((c) => encode(c, 'image/png')));
      const ocr = await readDocument(blobs, (p) => live && setProgress(p));
      if (live) setPages(canvases.map((canvas, i) => ({ canvas, ocr: ocr[i] })));
    })().catch(() => toast({ text: t('tk.failed') })).finally(() => live && setProgress(null));
    return () => { live = false; };
  }, [file, t, toast]);
  const text = pages?.map((p) => p.ocr.text).join('\n\n') ?? '';
  const copy = () => void navigator.clipboard.writeText(text).then(() => toast({ text: t('tk.copied') }));
  return (
    <ToolPage title={t('tools.ocr')} action={t('tk.savePdf')} icon={FileText} disabled={!pages}
      secondary={<Button size="lg" variant="soft" icon={Copy} disabled={!text} onClick={copy}>{t('tk.copy')}</Button>}
      run={async () => {
        if (!file || !pages) return null;
        const bytes = await runOp('imagesToPdf', await Promise.all(pages.map(async (p) => ({ mime: 'image/jpeg', bytes: await jpeg(p.canvas), w: p.canvas.width, h: p.canvas.height, text: p.ocr.words }))));
        return { file: await made(`${baseName(file.name)} OCR.pdf`, 'application/pdf', bytes) };
      }}>
      {file ? <Group><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group> : <AddFiles accept={ACCEPT.pdfOrImage} multiple={false} onFiles={(f) => setFile(f[0])} />}
      {file && (
        <section className="mt-3 flex items-center justify-between rounded-[22px] bg-(--in) px-[18px] py-4 text-[15px] font-bold">
          <span>{t('tk.ocrLang')}</span>
          <span className="tnum text-mut">{t('tk.pagesN', { count: file.pages ?? 1, n: fmtNumber(file.pages ?? 1) })}</span>
        </section>
      )}
      {file && (
        <>
          <SectionTitle title={t('tk.text')} action={pages && <IconButton icon={Copy} size={20} label={t('tk.copy')} className="-my-2 ml-auto text-acc" onClick={copy} />} />
          <div className="min-h-32 rounded-[22px] bg-(--in) px-[18px] py-4 text-[16px] leading-[1.45] whitespace-pre-wrap select-text">
            {progress !== null ? <span className="tnum font-bold text-mut">{`${t('tk.working')} ${Math.round(progress * 100)}%`}</span> : text}
          </div>
        </>
      )}
    </ToolPage>
  );
}

type Mode = 'box' | 'pixelate' | 'blur';
interface Box { page: number; x: number; y: number; w: number; h: number; mode: Mode }

/** Covers one box on a page canvas: solid black, big pixels, or a strong blur (from downscaling, so it also works where canvas filters don't). */
function cover(c: HTMLCanvasElement, b: Box) {
  const g = c.getContext('2d')!;
  const x = Math.round(b.x * c.width), y = Math.round(b.y * c.height);
  const w = Math.max(1, Math.round(b.w * c.width)), h = Math.max(1, Math.round(b.h * c.height));
  if (b.mode === 'box') {
    g.fillStyle = '#000000';
    g.fillRect(x, y, w, h);
    return;
  }
  const f = b.mode === 'pixelate' ? Math.max(12, Math.round(Math.min(w, h) / 6)) : Math.max(8, Math.round(Math.min(w, h) / 10));
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(w / f));
  small.height = Math.max(1, Math.round(h / f));
  const s = small.getContext('2d')!;
  s.imageSmoothingEnabled = true;
  s.drawImage(c, x, y, w, h, 0, 0, small.width, small.height);
  g.save();
  g.imageSmoothingEnabled = b.mode === 'blur';
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
  g.restore();
}

/** T08: draw boxes over details; the copy is flattened to images so hidden text can't be recovered. */
export function HideDetailsTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start[0]);
  const [pages, setPages] = useState<HTMLCanvasElement[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState<Mode>('box');
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [draft, setDraft] = useState<Box | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    setPages([]); setBoxes([]); setPage(0);
    if (!file) return;
    let live = true;
    const made: string[] = [];
    void pageCanvases(file).then(async (cs) => {
      for (const c of cs) made.push(URL.createObjectURL(await encode(c, 'image/jpeg', 0.8)));
      if (live) { setPages(cs); setUrls(made); }
    });
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [file]);
  const at = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const shape = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({ page, mode, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const style = (b: Box): React.CSSProperties => ({
    left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`,
    background: b.mode === 'box' ? '#000' : 'color-mix(in srgb, var(--ink) 35%, transparent)',
    backdropFilter: b.mode === 'blur' ? 'blur(8px)' : b.mode === 'pixelate' ? 'blur(3px) contrast(1.4)' : undefined
  });
  const pdf = file && kindOf(file) === 'pdf';
  return (
    <ToolPage title={t('tools.hideDetails')} action={t('tk.saveCopy')} icon={EyeOff} disabled={!pages.length || !boxes.length}
      run={async () => {
        if (!file) return null;
        // Fresh canvases, so the preview stays as it was.
        const cs = await pageCanvases(file);
        for (const b of boxes) cover(cs[b.page], b);
        if (pdf) {
          const bytes = await runOp('imagesToPdf', await Promise.all(cs.map(async (c) => ({ mime: 'image/jpeg', bytes: await jpeg(c, 0.88), w: c.width, h: c.height }))));
          return { file: await made(`${baseName(file.name)} hidden.pdf`, 'application/pdf', bytes) };
        }
        const png = file.mime === 'image/png';
        const blob = await encode(cs[0], png ? 'image/png' : 'image/jpeg', 0.9);
        return { file: await made(`${baseName(file.name)} hidden.${png ? 'png' : 'jpg'}`, blob.type, new Uint8Array(await blob.arrayBuffer()) as Bytes) };
      }}>
      {!file && <AddFiles accept={ACCEPT.pdfOrImage} multiple={false} onFiles={(f) => setFile(f[0])} />}
      {file && (
        <>
          {pdf && pages.length > 1 && (
            <div className="mb-2 flex items-center justify-center gap-2">
              <IconButton icon={ChevronLeft} label={t('tk.prevPage')} onClick={() => setPage(Math.max(0, page - 1))} />
              <span className="tnum min-w-20 text-center text-[15px] font-bold">{`${fmtNumber(page + 1)} / ${fmtNumber(pages.length)}`}</span>
              <IconButton icon={ChevronRight} label={t('tk.nextPage')} onClick={() => setPage(Math.min(pages.length - 1, page + 1))} />
            </div>
          )}
          <div className="flex justify-center rounded-[22px] bg-(--in) p-3">
            {urls[page] ? (
              <div ref={area} data-nogesture className="relative touch-none select-none"
                onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); from.current = at(e); setDraft(shape(from.current, from.current)); }}
                onPointerMove={(e) => from.current && setDraft(shape(from.current, at(e)))}
                onPointerUp={(e) => {
                  if (from.current) {
                    const b = shape(from.current, at(e));
                    if (b.w > 0.01 && b.h > 0.005) setBoxes([...boxes, b]);
                  }
                  from.current = null;
                  setDraft(null);
                }}>
                <img src={urls[page]} alt="" draggable={false} className="block max-h-[420px] max-w-full rounded-[8px]" />
                {[...boxes.filter((b) => b.page === page), ...(draft ? [draft] : [])].map((b, i) => <span key={i} className="absolute" style={style(b)} />)}
              </div>
            ) : <span className="h-[300px] w-[220px] rounded-[8px] bg-(--sf)" />}
          </div>
          <Group className="mt-3"><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group>
        </>
      )}
      <SectionTitle title={t('tk.mode')} />
      <Segmented label={t('tk.mode')} value={mode} onChange={setMode} options={[{ value: 'box', label: t('tk.drawBox') }, { value: 'pixelate', label: t('tk.pixelate') }, { value: 'blur', label: t('tk.blur') }]} />
      <Group className="mt-3">
        <Row icon={Undo2} title={t('tk.undoBox')} disabled={!boxes.length} onClick={() => setBoxes(boxes.slice(0, -1))} />
        <Row icon={Trash2} title={t('tk.clearAll')} disabled={!boxes.length} onClick={() => setBoxes([])} />
      </Group>
    </ToolPage>
  );
}

/** T09: recompresses a ZIP; optionally re-encodes the photos and PDFs inside. The result is made ahead, so the estimate is the real size. */
export function ShrinkZipTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start.find((f) => kindOf(f) === 'zip'));
  const [level, setLevel] = useState<ZipLevel>('normal');
  const [images, setImages] = useState(true);
  const [pdfs, setPdfs] = useState(true);
  const [res, setRes] = useState<{ key: string; bytes: Bytes } | null>(null);
  const key = `${file?.id}:${level}:${images}:${pdfs}`;
  useEffect(() => {
    if (!file) return;
    let live = true;
    const h = setTimeout(() => {
      void runOp('shrinkZip', file.bytes.slice(), { level, images, pdfs }).then((bytes) => live && setRes({ key, bytes })).catch(() => undefined);
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [file, level, images, pdfs, key]);
  const ready = res?.key === key ? res.bytes : null;
  return (
    <ToolPage title={t('tools.shrinkZip')} action={t('tools.shrinkZip')} icon={FileArchive} disabled={!file}
      run={async () => {
        if (!file) return null;
        const bytes = ready ?? (await runOp('shrinkZip', file.bytes.slice(), { level, images, pdfs }));
        return { file: await made(file.name, 'application/zip', bytes) };
      }}>
      {file ? <Group><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group> : <AddFiles accept={ACCEPT.zip} multiple={false} onFiles={(f) => setFile(f[0])} />}
      <SectionTitle title={t('tk.level')} />
      <Segmented label={t('tk.level')} value={level} onChange={setLevel} options={(['fast', 'normal', 'max'] as ZipLevel[]).map((x) => ({ value: x, label: t(`tk.${x}`) }))} />
      <SectionTitle title={t('tk.insideZip')} />
      <Group>
        <Row title={t('tk.compressImages')} right={<Switch on={images} label={t('tk.compressImages')} onChange={setImages} />} />
        <Row title={t('tk.compressPdfs')} right={<Switch on={pdfs} label={t('tk.compressPdfs')} onChange={setPdfs} />} />
      </Group>
      {file && <Estimate now={file.bytes.length} est={ready ? ready.length : null} />}
    </ToolPage>
  );
}
