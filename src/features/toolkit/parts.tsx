import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ArrowRight, FileArchive, FileText, Image as ImageIcon, Plus, X, type LucideIcon } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useToast } from '../../app/toast';
import { Button, IconButton, tone } from '../../components/ui';
import { fmtNumber } from '../../i18n/format';
import { drawable, fmtSize, handFiles, kindOf, setResult, takeFiles, toToolFile, type ToolFile } from './files';
import { openPdf, renderPage } from './pdfRender';

export const FILE_ICON: Record<string, LucideIcon> = { pdf: FileText, image: ImageIcon, heic: ImageIcon, zip: FileArchive, other: FileText };

/** "3 pages · 210 KB", "86 files · 48 MB", "3,1 MB". */
export function useFileSub() {
  const { t } = useTranslation();
  return (f: ToolFile) =>
    [
      f.pages !== undefined ? t('tk.pagesN', { count: f.pages, n: fmtNumber(f.pages) }) : null,
      f.files !== undefined ? t('tk.filesN', { count: f.files, n: fmtNumber(f.files) }) : null,
      fmtSize(f.bytes.length)
    ].filter(Boolean).join(' · ');
}

export function FileRow({ f, i, onRemove, grip }: { f: ToolFile; i: number; onRemove?: () => void; grip?: ReactNode }) {
  const { t } = useTranslation();
  const sub = useFileSub();
  const I = FILE_ICON[kindOf(f)];
  return (
    <div className={`${tone(i)} flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln`}>
      <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{f.name}</span>
        <span className="tnum mt-px block truncate text-[13px] text-mut">{sub(f)}</span>
      </span>
      {onRemove && <IconButton icon={X} size={20} label={`${t('common.remove')} ${f.name}`} className="-mr-2 text-mut" onClick={onRemove} />}
      {grip}
    </div>
  );
}

/** Reads picked or dropped files into tool files; errors become a toast. */
export function useReadFiles() {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const read = async (list: FileList | File[] | null): Promise<ToolFile[]> => {
    const all = Array.from(list ?? []);
    if (!all.length) return [];
    setBusy(true);
    try {
      return await Promise.all(all.map((f) => toToolFile(f)));
    } catch {
      toast({ text: t('tk.cantRead') });
      return [];
    } finally {
      setBusy(false);
    }
  };
  return { read, busy };
}

/** Dashed "Add files" box (T01): tap to pick, or drop files on it. */
export function AddFiles({ accept, multiple = true, onFiles, label }: { accept: string; multiple?: boolean; onFiles: (f: ToolFile[]) => void; label?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const { read, busy } = useReadFiles();
  const [over, setOver] = useState(false);
  const take = async (list: FileList | null) => {
    const f = await read(list);
    if (f.length) onFiles(multiple ? f : f.slice(0, 1));
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
        className={`flex h-24 w-full items-center justify-center gap-2.5 rounded-[26px] border-2 border-dashed bg-transparent text-[16px] font-bold text-mut disabled:opacity-50 ${over ? 'border-acc' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'}`}>
        <Plus size={22} />{label ?? t('tk.addFiles')}
      </button>
      <input ref={ref} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { void take(e.target.files); e.target.value = ''; }} />
    </>
  );
}

/** "8,4 MB now → 2,1 MB estimated". */
export function Estimate({ now, est }: { now: number; est: number | null }) {
  const { t } = useTranslation();
  return (
    <div className="mt-5 flex items-center justify-center gap-4 rounded-[26px] bg-(--in) px-5 py-4">
      <div className="text-center">
        <div className="tnum text-[22px] font-extrabold">{fmtSize(now)}</div>
        <div className="text-[13px] font-bold text-mut">{t('tk.now')}</div>
      </div>
      <ArrowRight size={22} className="text-mut" />
      <div className="text-center">
        <div className="tnum text-[22px] font-extrabold text-ok">{est === null ? '–' : fmtSize(est)}</div>
        <div className="text-[13px] font-bold text-mut">{t('tk.estimated')}</div>
      </div>
    </div>
  );
}

/** Files a tool starts with: those handed over by a result's "next" row, else none. */
export function useStartFiles(): [ToolFile[], (f: ToolFile[]) => void] {
  return useState<ToolFile[]>(() => takeFiles());
}

/** A tool screen: back to Tools, the action button at the bottom; while it runs the button shows progress. */
export function ToolPage({ title, action, icon, disabled, run, children, progress, secondary }: {
  title: string; action: string; icon: LucideIcon; disabled?: boolean; children: ReactNode; progress?: number | null;
  /** A second, soft button beside the action (OCR: Copy). */
  secondary?: ReactNode;
  /** Makes the output; null = nothing to show (an error was already reported). */
  run: () => Promise<{ file: ToolFile; count?: number } | null>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await run();
      if (r) {
        setResult({ ...r, tool: title });
        navigate('/tools/result');
      }
    } catch (e) {
      console.warn('tool failed', e);
      toast({ text: t('tk.failed') });
    } finally {
      setBusy(false);
    }
  };
  const label = busy ? (progress != null ? `${t('tk.working')} ${Math.round(progress * 100)}%` : t('tk.working')) : action;
  return (
    <SubPage title={title} back="/tools" footer={
      <div className="flex gap-2.5">
        <Button size="lg" className="flex-1" icon={icon} disabled={disabled || busy} onClick={() => void go()}>{label}</Button>
        {secondary}
      </div>
    }>
      {children}
    </SubPage>
  );
}

/** First page of a PDF or the image itself, as an object URL for previews. */
export function usePreview(f: ToolFile | undefined, width = 600): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!f) return setUrl(null);
    let live = true;
    let made: string | null = null;
    void (async () => {
      const k = kindOf(f);
      let blob: Blob | null = null;
      if (k === 'pdf') {
        const doc = await openPdf(f.bytes);
        const c = await renderPage(doc, 1, width);
        void doc.loadingTask.destroy();
        blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.85));
      } else if (k === 'image' || k === 'heic') {
        
        blob = await drawable(f);
      }
      if (live && blob) setUrl((made = URL.createObjectURL(blob)));
    })().catch(() => undefined);
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [f, width]);
  return url;
}

export { handFiles };
