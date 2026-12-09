import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Combine, FileDown, Scissors, Stamp } from 'lucide-react';
import { ReorderList } from '../../components/Reorder';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { FieldCard, fieldInput, Group, Row, SectionTitle, Segmented } from '../../components/ui';
import { fmtNumber } from '../../i18n/format';
import { ACCEPT, baseName, drawable, kindOf, toToolFile, type ToolFile } from './files';
import { AddFiles, Estimate, FileRow, ToolPage, usePreview, useStartFiles } from './parts';
import { everyN, parseRanges, toRanges, type Bytes, type PdfQuality } from './pdfOps';
import { openPdf, renderPage } from './pdfRender';
import { runOp } from './run';

const pdfName = (name: string) => (/\.pdf$/i.test(name) ? name : `${name.trim() || 'Merged'}.pdf`);
const made = (name: string, mime: string, bytes: Bytes) => toToolFile({ name, type: mime, bytes });

/** T01: PDFs and images in order (drag to reorder), output file name. */
export function MergeTool() {
  const { t } = useTranslation();
  const [files, setFiles] = useStartFiles();
  const [name, setName] = useState('Merged.pdf');
  return (
    <ToolPage title={t('tools.mergePdf')} action={t('tk.merge')} icon={Combine} disabled={files.length < 1}
      run={async () => {
        const bytes = await runOp('merge', await Promise.all(files.map(async (f) => (kindOf(f) === 'heic' ? { name: f.name, mime: 'image/jpeg', bytes: new Uint8Array(await (await drawable(f)).arrayBuffer()) as Bytes } : { name: f.name, mime: f.mime, bytes: f.bytes.slice() }))));
        return { file: await made(pdfName(name), 'application/pdf', bytes) };
      }}>
      {files.length > 0 && (
        <Group className="mb-3">
          <ReorderList items={files} keyOf={(f) => f.id} onChange={setFiles}>
            {(f, grip) => <FileRow f={f} i={files.indexOf(f)} grip={grip} onRemove={() => setFiles(files.filter((x) => x.id !== f.id))} />}
          </ReorderList>
        </Group>
      )}
      <AddFiles accept={ACCEPT.pdfOrImage} onFiles={(f) => setFiles([...files, ...f])} />
      <SectionTitle title={t('tk.output')} />
      <FieldCard label={t('tk.fileName')}>
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label={t('tk.fileName')} className={fieldInput} />
      </FieldCard>
    </ToolPage>
  );
}

/** One file picked into a tool (picking again replaces it). */
function OneFile({ file, accept, onFile }: { file: ToolFile | undefined; accept: string; onFile: (f: ToolFile | undefined) => void }) {
  return file ? (
    <Group><FileRow f={file} i={0} onRemove={() => onFile(undefined)} /></Group>
  ) : (
    <AddFiles accept={accept} multiple={false} onFiles={(f) => onFile(f[0])} />
  );
}

/** Thumbnails of every page (first 60 drawn), tap to pick. */
function PageGrid({ file, picked, onToggle }: { file: ToolFile; picked: Set<number>; onToggle: (n: number) => void }) {
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    void (async () => {
      const doc = await openPdf(file.bytes);
      for (let n = 1; n <= Math.min(doc.numPages, 60) && live; n++) {
        const c = await renderPage(doc, n, 160);
        const url = URL.createObjectURL(await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.7)));
        urls.push(url);
        if (live) setThumbs([...urls]);
      }
      void doc.loadingTask.destroy();
    })().catch(() => undefined);
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [file]);
  return (
    <div className="grid grid-cols-3 gap-3 lg:grid-cols-5">
      {Array.from({ length: file.pages ?? 0 }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" aria-pressed={picked.has(n)} onClick={() => onToggle(n)}
          className="relative flex justify-center rounded-[18px] border-0 bg-(--in) px-0 py-3"
          style={{ boxShadow: picked.has(n) ? 'inset 0 0 0 2.5px var(--acc)' : undefined }}>
          {thumbs[n - 1] ? <img src={thumbs[n - 1]} alt="" className="h-[100px] w-[76px] rounded-[10px] bg-white object-contain shadow-[0_8px_22px_-10px_rgba(0,0,0,.35)]" />
            : <span className="h-[100px] w-[76px] rounded-[10px] bg-white shadow-[0_8px_22px_-10px_rgba(0,0,0,.35)]" />}
          <span className="tnum absolute right-2.5 bottom-2 text-[12px] font-extrabold text-mut">{fmtNumber(n)}</span>
          {picked.has(n) && <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-acc text-onacc"><Check size={14} /></span>}
        </button>
      ))}
    </div>
  );
}

type SplitMode = 'pages' | 'every' | 'ranges';

/** T02: picked pages into one PDF, every N pages, or one PDF per range. */
export function SplitTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start.find((f) => kindOf(f) === 'pdf'));
  const [mode, setMode] = useState<SplitMode>('pages');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [pagesText, setPagesText] = useState('');
  const [n, setN] = useState('1');
  const [ranges, setRanges] = useState('');
  const count = file?.pages ?? 0;
  const groups = useMemo((): number[][] | null => {
    if (!count) return null;
    if (mode === 'pages') {
      const g = parseRanges(pagesText, count);
      return g ? [g.flat()] : null;
    }
    if (mode === 'every') return Number(n) >= 1 ? everyN(Math.floor(Number(n)), count) : null;
    return parseRanges(ranges, count);
  }, [mode, pagesText, n, ranges, count]);
  const toggle = (p: number) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      setPagesText(toRanges([...next]));
      return next;
    });
  const typePages = (v: string) => {
    setPagesText(v);
    const g = parseRanges(v, count);
    if (g) setPicked(new Set(g.flat()));
  };
  return (
    <ToolPage title={t('tools.splitPdf')} action={t('tk.split')} icon={Scissors} disabled={!file || !groups?.length}
      run={async () => {
        if (!file || !groups) return null;
        const parts = await runOp('split', file.bytes.slice(), groups);
        const base = baseName(file.name);
        const named = parts.map((bytes, i) => ({ name: parts.length > 1 ? `${base} ${toRanges(groups[i])}.pdf` : `${base} ${toRanges(groups[0])}.pdf`, bytes }));
        if (named.length === 1) return { file: await made(named[0].name, 'application/pdf', named[0].bytes) };
        return { file: await made(`${base} split.zip`, 'application/zip', await runOp('zip', named)), count: named.length };
      }}>
      <OneFile file={file} accept={ACCEPT.pdf} onFile={(f) => { setFile(f); setPicked(new Set()); setPagesText(''); }} />
      {file && (
        <>
          <Segmented label={t('tools.splitPdf')} className="mt-5" value={mode} onChange={setMode}
            options={[{ value: 'pages', label: t('tk.pages') }, { value: 'every', label: t('tk.everyN') }, { value: 'ranges', label: t('tk.ranges') }]} />
          <div className="mt-4">
            {mode === 'pages' && <PageGrid file={file} picked={picked} onToggle={toggle} />}
            <div className="mt-4 flex flex-col gap-2.5">
              {mode === 'pages' && (
                <FieldCard label={t('tk.pages')}>
                  <input value={pagesText} onChange={(e) => typePages(e.target.value)} placeholder="2-4" inputMode="text" aria-label={t('tk.pages')} className={fieldInput} />
                </FieldCard>
              )}
              {mode === 'every' && (
                <FieldCard label={t('tk.pagesPerFile')}>
                  <input value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ''))} inputMode="numeric" aria-label={t('tk.pagesPerFile')} className={fieldInput} />
                </FieldCard>
              )}
              {mode === 'ranges' && (
                <FieldCard label={t('tk.range')}>
                  <input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="1-3, 4-6" aria-label={t('tk.range')} className={fieldInput} />
                </FieldCard>
              )}
              {groups && groups.length > 0 && (
                <div className="tnum px-1 text-[14px] font-bold text-mut">{t('tk.outputFilesN', { count: groups.length, n: fmtNumber(groups.length) })}</div>
              )}
            </div>
          </div>
        </>
      )}
    </ToolPage>
  );
}

const QUALITY: PdfQuality[] = ['small', 'medium', 'high'];
/** Share of the photo bytes left after re-encoding, for the estimate. */
const KEEP: Record<PdfQuality, number> = { small: 0.22, medium: 0.4, high: 0.65 };

/** T03: re-encodes the photos inside a PDF. */
export function CompressPdfTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start.find((f) => kindOf(f) === 'pdf'));
  const [q, setQ] = useState<PdfQuality>('medium');
  const [photos, setPhotos] = useState<number | null>(null);
  useEffect(() => {
    setPhotos(null);
    if (file) void runOp('jpegBytes', file.bytes.slice()).then(setPhotos).catch(() => setPhotos(0));
  }, [file]);
  const est = file && photos !== null ? Math.round(file.bytes.length - photos + photos * KEEP[q]) : null;
  return (
    <ToolPage title={t('tools.compressPdf')} action={t('tk.compress')} icon={FileDown} disabled={!file}
      run={async () => {
        if (!file) return null;
        const bytes = await runOp('compressPdf', file.bytes.slice(), q);
        return { file: await made(file.name, 'application/pdf', bytes) };
      }}>
      <OneFile file={file} accept={ACCEPT.pdf} onFile={setFile} />
      <SectionTitle title={t('tk.quality')} />
      <Segmented label={t('tk.quality')} value={q} onChange={setQ} options={QUALITY.map((x) => ({ value: x, label: t(`tk.${x}`) }))} />
      {file && <Estimate now={file.bytes.length} est={est} />}
    </ToolPage>
  );
}

type WmSize = 'small' | 'medium' | 'large';

/** T07: text across every page (PDF) or the photo, with angle, opacity and size. */
export function WatermarkTool() {
  const { t } = useTranslation();
  const [start] = useStartFiles();
  const [file, setFile] = useState<ToolFile | undefined>(start[0]);
  const [text, setText] = useState('COPY');
  const [angle, setAngle] = useState(-28);
  const [opacity, setOpacity] = useState(0.4);
  const [size, setSize] = useState<WmSize>('large');
  const [sizeSheet, setSizeSheet] = useState(false);
  const preview = usePreview(file, 500);
  const o = { text: text.trim(), angle: -angle, opacity, size };
  return (
    <ToolPage title={t('tools.watermark')} action={t('tk.apply')} icon={Stamp} disabled={!file || !text.trim()}
      run={async () => {
        if (!file) return null;
        if (kindOf(file) === 'pdf') return { file: await made(file.name, 'application/pdf', await runOp('watermark', file.bytes.slice(), o)) };
        
        const png = file.mime === 'image/png';
        const r = await runOp('watermarkImage', await drawable(file), o, png ? 'image/png' : 'image/jpeg');
        return { file: await made(`${baseName(file.name)}.${png ? 'png' : 'jpg'}`, png ? 'image/png' : 'image/jpeg', r.bytes) };
      }}>
      {file ? (
        <div className="relative mx-auto flex max-w-[360px] items-center justify-center overflow-hidden rounded-[18px] bg-(--in) p-3">
          {preview ? <img src={preview} alt="" className="max-h-[360px] w-full rounded-[10px] bg-white object-contain shadow-[0_8px_22px_-10px_rgba(0,0,0,.35)]" /> : <span className="h-[300px] w-[220px] rounded-[10px] bg-white" />}
          <span className="pointer-events-none absolute font-extrabold whitespace-nowrap text-[#737373]"
            style={{ transform: `rotate(${angle}deg)`, opacity, fontSize: { small: 26, medium: 40, large: 56 }[size] }}>{text}</span>
        </div>
      ) : (
        <AddFiles accept={ACCEPT.pdfOrImage} multiple={false} onFiles={(f) => setFile(f[0])} />
      )}
      {file && <Group className="mt-3"><FileRow f={file} i={0} onRemove={() => setFile(undefined)} /></Group>}
      <SectionTitle title={t('tk.text')} />
      <FieldCard label={t('tk.text')}>
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label={t('tk.text')} className={fieldInput} />
      </FieldCard>
      <SectionTitle title={t('tk.style')} />
      <Group>
        <Slider label={t('tk.angle')} value={angle} min={-90} max={90} step={1} shown={`${fmtNumber(angle)}°`} onChange={setAngle} />
        <Slider label={t('tk.opacity')} value={Math.round(opacity * 100)} min={10} max={100} step={5} shown={`${fmtNumber(Math.round(opacity * 100))}%`} onChange={(v) => setOpacity(v / 100)} />
        <Row title={t('tk.size')} value={t(`tk.${size}`)} chevron onClick={() => setSizeSheet(true)} />
      </Group>
      {sizeSheet && (
        <Sheet onClose={() => setSizeSheet(false)} label={t('tk.size')}>
          <SheetHeader title={t('tk.size')} onClose={() => setSizeSheet(false)} />
          <Group>
            {(['small', 'medium', 'large'] as WmSize[]).map((s) => (
              <Row key={s} title={t(`tk.${s}`)} right={s === size ? <Check size={22} className="text-acc" /> : undefined} onClick={() => { setSize(s); setSizeSheet(false); }} />
            ))}
          </Group>
        </Sheet>
      )}
    </ToolPage>
  );
}

/** A labelled range slider row with its value on the right. */
export function Slider({ label, value, min, max, step, shown, onChange }: { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void }) {
  return (
    <div className="border-0 border-b border-solid border-ln py-3">
      <div className="flex items-center justify-between text-[16px] font-semibold">
        <span>{label}</span>
        <span className="tnum font-bold">{shown}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-11 w-full accent-(--acc)" />
    </div>
  );
}
