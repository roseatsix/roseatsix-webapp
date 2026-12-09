import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, FlipHorizontal2, ImageDown, Maximize, Repeat2, RotateCw, Scaling } from 'lucide-react';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Chip, ChipRow, Group, Row, SectionTitle, Segmented } from '../../components/ui';
import { fmtNumber } from '../../i18n/format';
import { ACCEPT, baseName, drawable, fmtSize, kindOf, toToolFile, type ToolFile } from './files';
import { RATIOS, resizeSize, type ImgFormat, type Ratio } from './imageOps';
import { AddFiles, Estimate, FileRow, ToolPage, usePreview, useStartFiles } from './parts';
import { Slider } from './PdfTools';
import type { Bytes } from './pdfOps';
import { openPdf, renderPage } from './pdfRender';
import { runOp } from './run';

const made = (name: string, mime: string, bytes: Bytes) => toToolFile({ name, type: mime, bytes });
const EXT: Record<ImgFormat, string> = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' };
const LIMITS = [null, 500 * 1024, 1024 * 1024, 2 * 1024 * 1024, 5 * 1024 * 1024];
const isImage = (f: ToolFile) => kindOf(f) === 'image' || kindOf(f) === 'heic';

/** Max size picker (Off, 500 KB … 5 MB). */
function LimitRow({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = (v: number | null) => (v === null ? t('common.off') : fmtSize(v));
  return (
    <>
      <Row title={t('tk.maxSize')} value={label(value)} chevron onClick={() => setOpen(true)} />
      {open && (
        <Sheet onClose={() => setOpen(false)} label={t('tk.maxSize')}>
          <SheetHeader title={t('tk.maxSize')} onClose={() => setOpen(false)} />
          <Group>
            {LIMITS.map((v) => (
              <Row key={String(v)} title={label(v)} right={v === value ? <Check size={22} className="text-acc" /> : undefined} onClick={() => { onChange(v); setOpen(false); }} />
            ))}
          </Group>
        </Sheet>
      )}
    </>
  );
}

function ImagePreview({ url, style }: { url: string | null; style?: React.CSSProperties }) {
  return (
    <div className="flex justify-center rounded-[22px] bg-(--in) p-3">
      {url ? <img src={url} alt="" className="max-h-[320px] max-w-full rounded-[12px] object-contain" style={style} /> : <span className="h-[220px] w-[260px] rounded-[12px] bg-(--sf)" />}
    </div>
  );
}

/** T04: JPEG or WebP at a quality, optionally under a size limit; the estimate is a real encode. */
export function CompressImageTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start.find(isImage));
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp'>('image/webp');
  const [quality, setQuality] = useState(0.7);
  const [limit, setLimit] = useState<number | null>(2 * 1024 * 1024);
  const [est, setEst] = useState<number | null>(null);
  const preview = usePreview(file);
  useEffect(() => {
    setEst(null);
    if (!file) return;
    let live = true;
    const h = setTimeout(() => {
      void drawable(file).then((b) => runOp('compressImage', b, { format, quality, maxBytes: limit })).then((r) => live && setEst(r.bytes.length)).catch(() => undefined);
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [file, format, quality, limit]);
  return (
    <ToolPage title={t('tools.compressImage')} action={t('tk.compress')} icon={ImageDown} disabled={!file}
      run={async () => {
        if (!file) return null;
        const r = await runOp('compressImage', await drawable(file), { format, quality, maxBytes: limit });
        return { file: await made(`${baseName(file.name)}.${EXT[format]}`, format, r.bytes) };
      }}>
      {file ? <ImagePreview url={preview} /> : <AddFiles accept={ACCEPT.image} multiple={false} onFiles={(f) => setFile(f[0])} />}
      {file && <Group className="mt-3"><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group>}
      <SectionTitle title={t('tk.format')} />
      <Segmented label={t('tk.format')} value={format} onChange={setFormat} options={[{ value: 'image/jpeg', label: 'JPEG' }, { value: 'image/webp', label: 'WebP' }]} />
      <Group className="mt-3">
        <Slider label={t('tk.quality')} value={Math.round(quality * 100)} min={30} max={95} step={5} shown={`${fmtNumber(Math.round(quality * 100))}%`} onChange={(v) => setQuality(v / 100)} />
        <div className="-mt-1 flex justify-between pb-2 text-[13px] font-bold text-mut"><span>{t('tk.smaller')}</span><span>{t('tk.sharper')}</span></div>
      </Group>
      {file && <Estimate now={file.bytes.length} est={est} />}
      <SectionTitle title={t('tk.limit')} />
      <Group><LimitRow value={limit} onChange={setLimit} /></Group>
    </ToolPage>
  );
}

const SIDES = [null, 2048, 1440, 1080, 720];

/** T04b: ratio, rotate, flip, fit (pad instead of crop), output size and size limit. */
export function ResizeImageTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start.find(isImage));
  const [ratio, setRatio] = useState<Ratio>('free');
  const [rotate, setRotate] = useState<0 | 90 | 180 | 270>(0);
  const [flip, setFlip] = useState(false);
  const [fit, setFit] = useState(false);
  const [side, setSide] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(2 * 1024 * 1024);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [sizeSheet, setSizeSheet] = useState(false);
  const preview = usePreview(file);
  useEffect(() => {
    setDims(null);
    if (!file) return;
    void drawable(file).then(createImageBitmap).then((b) => { setDims({ w: b.width, h: b.height }); b.close(); }).catch(() => undefined);
  }, [file]);
  const out = dims ? resizeSize(dims.w, dims.h, { ratio, rotate, fit, side }) : null;
  const sizeLabel = (s: number | null) => (s === null ? t('tk.original') : fmtNumber(s));
  const format: ImgFormat = file?.mime === 'image/png' ? 'image/png' : 'image/jpeg';
  return (
    <ToolPage title={t('tools.resizeImage')} action={t('common.save')} icon={Scaling} disabled={!file}
      run={async () => {
        if (!file) return null;
        const r = await runOp('resizeImage', await drawable(file), { ratio, rotate, flip, fit, side, format, maxBytes: limit });
        return { file: await made(`${baseName(file.name)} ${r.w}x${r.h}.${EXT[format]}`, format, r.bytes) };
      }}>
      {file ? (
        <div className="flex justify-center rounded-[22px] bg-(--in) p-3">
          <div className="relative max-h-[320px] max-w-full overflow-hidden rounded-[12px] bg-white"
            style={{ aspectRatio: out ? `${out.w} / ${out.h}` : undefined, height: 300 }}>
            {preview && <img src={preview} alt="" className="absolute top-1/2 left-1/2"
              style={{
                // The rotated image covers (or fits inside) the output box, as the export does.
                width: rotate % 180 ? 300 : '100%', height: rotate % 180 ? (out ? (300 * out.w) / out.h : '100%') : '100%',
                objectFit: fit ? 'contain' : 'cover', transform: `translate(-50%, -50%) rotate(${rotate}deg) scaleX(${flip ? -1 : 1})`
              }} />}
          </div>
        </div>
      ) : (
        <AddFiles accept={ACCEPT.image} multiple={false} onFiles={(f) => setFile(f[0])} />
      )}
      {file && <Group className="mt-3"><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group>}
      <SectionTitle title={t('tk.ratio')} />
      <ChipRow>
        {RATIOS.map((r) => <Chip key={r} on={ratio === r} onClick={() => setRatio(r)}>{r === 'free' ? t('tk.free') : r}</Chip>)}
      </ChipRow>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {([[RotateCw, 'rotate', false, () => setRotate(((rotate + 90) % 360) as 0 | 90 | 180 | 270)], [FlipHorizontal2, 'flip', flip, () => setFlip(!flip)], [Maximize, 'fit', fit, () => setFit(!fit)]] as const).map(([I, k, on, act]) => (
          <button key={k} type="button" aria-pressed={k === 'rotate' ? undefined : on} onClick={act}
            className={`opt ${on ? 'on' : ''} flex min-h-12 items-center justify-center gap-2 rounded-2xl border-0 text-[15px] font-bold`}>
            <I size={20} />{t(`tk.${k}`)}
          </button>
        ))}
      </div>
      <SectionTitle title={t('tk.output')} />
      <Group>
        <Row title={t('tk.size')} value={out ? `${fmtNumber(out.w)} × ${fmtNumber(out.h)}` : undefined} chevron onClick={() => setSizeSheet(true)} />
        <LimitRow value={limit} onChange={setLimit} />
      </Group>
      {sizeSheet && (
        <Sheet onClose={() => setSizeSheet(false)} label={t('tk.size')}>
          <SheetHeader title={t('tk.size')} onClose={() => setSizeSheet(false)} />
          <Group>
            {SIDES.map((s) => {
              const d = dims ? resizeSize(dims.w, dims.h, { ratio, rotate, fit, side: s }) : null;
              return <Row key={String(s)} title={sizeLabel(s)} value={d ? `${fmtNumber(d.w)} × ${fmtNumber(d.h)}` : undefined}
                right={s === side ? <Check size={22} className="text-acc" /> : undefined} onClick={() => { setSide(s); setSizeSheet(false); }} />;
            })}
          </Group>
        </Sheet>
      )}
    </ToolPage>
  );
}

type Target = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
type Q = 'small' | 'medium' | 'high';
const Q_VALUE: Record<Q, number> = { small: 0.6, medium: 0.75, high: 0.9 };
const Q_WIDTH: Record<Q, number> = { small: 1000, medium: 1600, high: 2400 };

/** T05: images (HEIC too) and PDFs to JPG, PNG, WebP or one PDF. PDF pages become images. */
export function ConvertTool() {
  const { t } = useTranslation();
  const [files, setFiles] = useStartFiles();
  const [to, setTo] = useState<Target>('image/jpeg');
  const [q, setQ] = useState<Q>('high');
  const [progress, setProgress] = useState<number | null>(null);
  return (
    <ToolPage title={t('tools.convert')} action={t('tools.convert')} icon={Repeat2} disabled={!files.length} progress={progress}
      run={async () => {
        setProgress(0);
        try {
          if (to === 'application/pdf') {
            const parts = await Promise.all(files.map(async (f) => (kindOf(f) === 'pdf' ? { name: f.name, mime: f.mime, bytes: f.bytes.slice() } : { name: f.name, mime: 'image/jpeg', bytes: (await runOp('convertImage', await drawable(f), 'image/jpeg', Q_VALUE[q])).bytes })));
            const name = files.length === 1 ? `${baseName(files[0].name)}.pdf` : 'Converted.pdf';
            return { file: await made(name, 'application/pdf', await runOp('merge', parts)) };
          }
          const out: { name: string; bytes: Bytes }[] = [];
          for (const [i, f] of files.entries()) {
            if (kindOf(f) === 'pdf') {
              const doc = await openPdf(f.bytes);
              for (let n = 1; n <= doc.numPages; n++) {
                const c = await renderPage(doc, n, Q_WIDTH[q]);
                const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
                out.push({ name: `${baseName(f.name)} ${n}.${EXT[to]}`, bytes: (await runOp('convertImage', blob, to, Q_VALUE[q])).bytes });
                setProgress((i + n / doc.numPages) / files.length);
              }
              void doc.loadingTask.destroy();
            } else {
              out.push({ name: `${baseName(f.name)}.${EXT[to]}`, bytes: (await runOp('convertImage', await drawable(f), to, Q_VALUE[q])).bytes });
              setProgress((i + 1) / files.length);
            }
          }
          if (out.length === 1) return { file: await made(out[0].name, to, out[0].bytes) };
          return { file: await made('Converted.zip', 'application/zip', await runOp('zip', out)), count: out.length };
        } finally {
          setProgress(null);
        }
      }}>
      {files.length > 0 && (
        <Group className="mb-3">
          {files.map((f, i) => <FileRow key={f.id} f={f} i={i} onRemove={() => setFiles(files.filter((x) => x.id !== f.id))} />)}
        </Group>
      )}
      <SectionTitle first title={t('tk.convertTo')} />
      <ChipRow>
        {([['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP'], ['application/pdf', 'PDF']] as [Target, string][]).map(([v, l]) => <Chip key={v} on={to === v} onClick={() => setTo(v)}>{l}</Chip>)}
      </ChipRow>
      <SectionTitle title={t('tk.quality')} />
      <Segmented label={t('tk.quality')} value={q} onChange={setQ} options={(['small', 'medium', 'high'] as Q[]).map((x) => ({ value: x, label: t(`tk.${x}`), disabled: to === 'image/png' }))} />
      <div className="mt-5"><AddFiles accept={ACCEPT.pdfOrImage} onFiles={(f) => setFiles([...files, ...f])} /></div>
    </ToolPage>
  );
}
