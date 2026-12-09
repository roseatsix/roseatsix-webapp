import type { TFunction } from 'i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Bell, Calendar, Camera, Check, ChevronLeft, ChevronRight, CloudOff, Download, File as FileIcon, FileText, Hash, Image as ImageIcon, ImageDown, Import, PenLine, Plus, Search, Share2, Tag, Trash2, X } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, Group, IconButton, Row, SectionTitle, fieldInput, tone } from '../../components/ui';
import { fromInputs, toDateInput } from '../capture/inputs';
import { daysLeft, emptyDoc, normRemind, REMIND_CHOICES, splitDocs, VAULT_TYPES, type VaultDoc, type VaultFile, type VaultType } from '../../domain/vault';
import type { LocalRecord } from '../../db/types';
import { useFileUrl } from '../../files/FileImage';
import { useFiles } from '../../files/FilesProvider';
import { compressImage } from '../../files/image';
import { commitFiles, readFile, type NewFile } from '../../files/store';
import { fmtDate, fmtNumber } from '../../i18n/format';
import { newId } from '../../db/ops';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { LinkedSection } from '../search/links';
import { getResult } from '../toolkit/files';
import { shareOrSave } from '../workbench/data';
import { TYPE_ICON, useVaultDocs, useVaultOpen } from './data';
import { DaysLeft } from './parts';
import { VaultGate } from './VaultGate';

type Rec = LocalRecord<VaultDoc>;
const BASE = '/tools/vault';

/** "Expires 14 Dec" this year, "Expires Aug 2028" later. */
function useExpiryText() {
  const { t } = useTranslation();
  return (at: number) => {
    const same = new Date(at).getFullYear() === new Date().getFullYear();
    return t('vault.expiresOn', { date: fmtDate(at, same ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' }) });
  };
}
const fullDate = (at: number) => fmtDate(at, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- V01 / VD1: list ----------

export function VaultList() {
  const { t, i18n } = useTranslation();
  const wide = useIsDesktop();
  const now = useNow();
  const docs = useVaultDocs();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') as VaultType | null;
  const sel = params.get('doc');
  const expiryText = useExpiryText();
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const shown = docs.list.filter((d) => !type || d.data.type === type);
  const { expiring, other } = splitDocs(shown, i18n.language);
  const chips = (
    <ChipRow>
      <Chip on={!type} onClick={() => set('type', null)}>{t('vault.all')}</Chip>
      {VAULT_TYPES.map((x) => <Chip key={x} on={type === x} onClick={() => set('type', x)}>{t(`vault.t_${x}`)}</Chip>)}
    </ChipRow>
  );
  const actions = <IconButton icon={Search} label={t('search.title')} to="/search?in=vault" />;
  const empty = docs.loaded && shown.length === 0 && <p className="m-0 py-4 text-[15px] font-bold text-mut">{t('vault.none')}</p>;

  if (wide) {
    const rec = sel ? docs.list.find((d) => d.id === sel) : undefined;
    return (
      <SubPage title={t('tools.vault')} back="/tools" actions={<><IconButton icon={Plus} label={t('vault.add')} to={`${BASE}/new`} />{actions}</>}>
        <div className="mb-[18px]">{chips}</div>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-8">
          <div className="rounded-[30px] bg-card px-3 py-3.5">
            {empty && <div className="px-[18px]">{empty}</div>}
            {[...expiring, ...other].map((d, i) => {
              const I = TYPE_ICON[d.data.type];
              const on = d.id === sel;
              return (
                <button key={d.id} type="button" aria-pressed={on} onClick={() => set('doc', d.id)}
                  className={`${tone(i)} flex min-h-[60px] w-full items-center gap-3.5 border-0 px-[18px] text-left text-ink ${on ? 'rounded-[18px] bg-[color-mix(in_srgb,var(--acc)_12%,var(--card))] shadow-[inset_0_0_0_2px_var(--acc)]' : 'border-b border-solid border-ln bg-transparent'}`}>
                  <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
                  <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{d.data.title}</span>
                  <span className="w-[130px] truncate text-[15px] font-semibold text-mut">{t(`vault.t_${d.data.type}`)}</span>
                  <span className={`tnum w-[110px] text-right text-[15px] font-bold ${d.data.expiresAt !== null && daysLeft(d.data.expiresAt, now) <= 7 ? 'text-bad' : ''}`}>
                    {d.data.expiresAt !== null ? (new Date(d.data.expiresAt).getFullYear() === new Date(now).getFullYear() ? fullDate(d.data.expiresAt) : fmtDate(d.data.expiresAt, { month: 'short', year: 'numeric' })) : ''}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">
            {rec ? <VaultGate title={rec.data.title}><DocBody rec={rec} /></VaultGate> : <p className="m-0 text-[15px] font-bold text-mut">{t('vault.pick')}</p>}
          </div>
        </div>
      </SubPage>
    );
  }
  return (
    <SubPage title={t('tools.vault')} back="/tools" actions={actions}
      footer={<Button size="lg" full icon={Plus} to={`${BASE}/new`}>{t('vault.add')}</Button>}>
      {chips}
      {empty}
      {expiring.length > 0 && (
        <>
          <SectionTitle title={t('vault.expiring')} />
          <Group className="grp">
            {expiring.map((d) => <Row key={d.id} icon={TYPE_ICON[d.data.type]} title={d.data.title} sub={expiryText(d.data.expiresAt!)} value={<DaysLeft at={d.data.expiresAt!} now={now} />} chevron to={`${BASE}/${d.id}`} />)}
          </Group>
        </>
      )}
      {other.length > 0 && (
        <>
          <SectionTitle title={t('vault.documents')} />
          <Group className="grp">
            {other.map((d) => <Row key={d.id} icon={TYPE_ICON[d.data.type]} title={d.data.title} sub={t(`vault.t_${d.data.type}`)} chevron to={`${BASE}/${d.id}`} />)}
          </Group>
        </>
      )}
    </SubPage>
  );
}

// ---------- V02: document ----------

export function VaultDocPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const wide = useIsDesktop();
  const docs = useVaultDocs();
  const navigate = useNavigate();
  const { repo, db } = useReady();
  const open = useVaultOpen();
  const [del, setDel] = useState(false);
  if (wide && id) return <Navigate to={`${BASE}?doc=${id}`} replace />;
  if (!docs.loaded) return null;
  const rec = docs.list.find((d) => d.id === id);
  if (!rec) return <SubPage title={t('tools.vault')} back={BASE}><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  return (
    <SubPage title={rec.data.title} back={BASE}
      actions={open ? <>
        <IconButton icon={PenLine} label={t('common.edit')} to={`${BASE}/${rec.id}/edit`} />
        <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setDel(true)} />
      </> : undefined}
      footer={open ? <DocActions rec={rec} /> : undefined}>
      <VaultGate title={rec.data.title}><DocBody rec={rec} bare /></VaultGate>
      {del && <ConfirmDialog title={t('vault.deleteQ')} confirm={t('common.delete')} onClose={() => setDel(false)}
        onConfirm={() => {
          setDel(false);
          void (async () => {
            const { trashFile } = await import('../../files/store');
            for (const f of rec.data.files) await trashFile(db, f.id);
            await repo.remove('vaultDocs', rec.id);
            navigate(BASE, { replace: true });
          })();
        }} />}
    </SubPage>
  );
}

/** Decrypted bytes of a document's files; null when one isn't on this device yet. */
async function docFiles(ctx: Parameters<typeof readFile>[0], files: VaultFile[]): Promise<File[] | null> {
  const out: File[] = [];
  for (const f of files) {
    const b = await readFile(ctx, f.id);
    if (!b) return null;
    out.push(new File([b], f.name, { type: f.mime }));
  }
  return out;
}

/** Share and Export (V02 footer): the files as they are, several as one ZIP when saving. */
function DocActions({ rec }: { rec: Rec }) {
  const { t } = useTranslation();
  const { db, key, uid } = useReady();
  const toast = useToast();
  const files = useFiles();
  const none = rec.data.files.length === 0;
  const go = async (share: boolean) => {
    const list = await docFiles({ db, key, uid }, rec.data.files);
    if (!list) return toast({ text: t('vault.notHere'), action: { label: t('files.load'), run: () => void files.connect() } });
    if (share && navigator.canShare?.({ files: list })) {
      await navigator.share({ files: list, title: rec.data.title }).catch(() => undefined);
      return;
    }
    if (list.length === 1) return void shareOrSave(list[0], false);
    const { zipFiles } = await import('../toolkit/zipOps');
    const zip = zipFiles(await Promise.all(list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))));
    await shareOrSave(new File([zip], `${rec.data.title}.zip`, { type: 'application/zip' }), false);
  };
  return (
    <div className="flex gap-2.5">
      <Button variant="soft" size="lg" className="flex-1" icon={Share2} disabled={none} onClick={() => void go(true)}>{t('bench.share')}</Button>
      <Button variant="soft" size="lg" className="flex-1" icon={Download} disabled={none} onClick={() => void go(false)}>{t('vault.export')}</Button>
    </div>
  );
}

/** The card at the top of a document: its first photo, else the type icon on a tinted card. */
function DocCard({ rec, onOpen }: { rec: Rec; onOpen?: () => void }) {
  const { t } = useTranslation();
  const img = rec.data.files.find((f) => f.mime.startsWith('image/'));
  const url = useFileUrl(img ?? { id: '-', mime: '', size: 0 });
  const I = TYPE_ICON[rec.data.type];
  const cls = 'mx-auto flex aspect-[1.58] w-full max-w-[300px] items-center justify-center overflow-hidden rounded-[22px] border-0 p-0';
  const inner = img && url ? <img src={url} alt="" className="size-full object-cover" />
    : <I size={56} strokeWidth={1.8} className="text-white" />;
  const bg = img && url ? 'bg-bg' : 'bg-[linear-gradient(135deg,color-mix(in_srgb,var(--acc)_30%,var(--card)),color-mix(in_srgb,var(--acc)_62%,var(--card)))]';
  return onOpen && img ? <button type="button" aria-label={t('vault.quickView')} onClick={onOpen} className={`${cls} ${bg}`}>{inner}</button> : <div className={`${cls} ${bg}`}>{inner}</div>;
}

/** V02 body (also the desktop pane): card, details, files and linked records. */
export function DocBody({ rec, bare }: { rec: Rec; bare?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { repo } = useReady();
  const wide = useIsDesktop();
  const [remind, setRemind] = useState(false);
  const d = rec.data;
  return (
    <div className={bare ? 'max-w-[640px]' : ''}>
      {wide && (
        <div className="mb-4 flex items-center gap-2">
          <h2 className="m-0 min-w-0 flex-1 truncate text-[24px] font-extrabold tracking-[-0.03em]">{d.title}</h2>
          <IconButton icon={PenLine} label={t('common.edit')} to={`${BASE}/${rec.id}/edit`} />
        </div>
      )}
      <DocCard rec={rec} onOpen={() => navigate(`${BASE}/quick?doc=${rec.id}`)} />
      <SectionTitle title={t('money.details')} />
      <Group>
        <Row tall={false} icon={Tag} title={t('vault.type')} value={t(`vault.t_${d.type}`)} />
        {d.number && <Row tall={false} icon={Hash} title={t('vault.number')} value={<span className="tnum select-text">{d.number}</span>} />}
        {d.issuedAt !== null && <Row tall={false} icon={Calendar} title={t('vault.issued')} value={fullDate(d.issuedAt)} />}
        {d.expiresAt !== null && <Row tall={false} icon={Calendar} title={t('vault.expires')} value={fullDate(d.expiresAt)} />}
        {d.expiresAt !== null && <Row tall={false} icon={Bell} title={t('vault.remind')} value={remindText(t, d.remind)} valueTone={d.remind.length ? 'ink' : 'mut'} chevron onClick={() => setRemind(true)} />}
      </Group>
      {d.files.length > 0 && (
        <>
          <SectionTitle title={t('vault.files')} />
          <Group>{d.files.map((f) => <DocFileRow key={f.id} f={f} to={`${BASE}/${rec.id}/file/${f.id}`} />)}</Group>
        </>
      )}
      <LinkedSection collection="vaultDocs" id={rec.id} own={d.links} onChange={(links) => void repo.put<VaultDoc>('vaultDocs', rec.id, { ...d, links })} />
      {wide && <div className="mt-6"><DocActions rec={rec} /></div>}
      {remind && <RemindSheet value={d.remind} onClose={() => setRemind(false)} onPick={(r) => { void repo.put<VaultDoc>('vaultDocs', rec.id, { ...d, remind: r }); setRemind(false); }} />}
    </div>
  );
}

export const remindText = (t: TFunction, days: number[]) =>
  days.length ? t('vault.daysBefore', { list: normRemind(days).map((d) => fmtNumber(d)).join(' · ') }) : t('common.none');

/** One file of a document: name and size; loads from Google Drive when this device doesn't have it. */
function DocFileRow({ f, to }: { f: VaultFile; to: string }) {
  const { t } = useTranslation();
  const files = useFiles();
  const url = useFileUrl(f);
  const missing = url === null;
  const { want } = files;
  useEffect(() => (missing ? want(f.id) : undefined), [missing, f.id, want]);
  const I = f.mime.startsWith('image/') ? ImageIcon : f.mime === 'application/pdf' ? FileText : FileIcon;
  if (missing) {
    const absent = files.absent.has(f.id);
    return <Row icon={absent ? CloudOff : ImageDown} title={f.name} sub={absent ? t('files.notUploaded') : t('files.load')} disabled={absent || files.busy} onClick={() => void files.connect()} />;
  }
  return <Row icon={I} title={f.name} sub={fmtSize(f.size)} chevron to={to} />;
}

const fmtSize = (n: number) =>
  n >= 1e6 ? new Intl.NumberFormat(undefined, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(n / 1e6)
    : new Intl.NumberFormat(undefined, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 }).format(Math.max(1, n / 1e3));

function RemindSheet({ value, onPick, onClose }: { value: number[]; onPick: (v: number[]) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(normRemind(value));
  return (
    <Sheet onClose={onClose} label={t('vault.remind')}>
      <SheetHeader title={t('vault.remind')} onClose={onClose} />
      <ChipRow wrap>
        {REMIND_CHOICES.map((d) => {
          const on = v.includes(d);
          return <Chip key={d} on={on} onClick={() => setV(normRemind(on ? v.filter((x) => x !== d) : [...v, d]))}>{d === 0 ? t('vault.onTheDay') : t('vault.nDays', { count: d, n: fmtNumber(d) })}</Chip>;
        })}
      </ChipRow>
      <Button size="lg" full icon={Check} onClick={() => onPick(v)}>{t('common.done')}</Button>
    </Sheet>
  );
}

// ---------- quick view and file viewer ----------

/** Shows the image (or the rendered PDF pages) of a file, full width. */
function FileView({ f }: { f: VaultFile }) {
  const url = useFileUrl(f);
  const [pages, setPages] = useState<string[]>([]);
  const pdf = f.mime === 'application/pdf';
  useEffect(() => {
    if (!pdf || !url) return;
    let live = true;
    const made: string[] = [];
    void (async () => {
      const { openPdf, renderPage } = await import('../toolkit/pdfRender');
      const doc = await openPdf(new Uint8Array(await (await fetch(url)).arrayBuffer()));
      for (let n = 1; n <= Math.min(doc.numPages, 30) && live; n++) {
        const c = await renderPage(doc, n, 1400);
        const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
        if (b) made.push(URL.createObjectURL(b));
        if (live) setPages([...made]);
      }
      void doc.loadingTask.destroy();
    })();
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [pdf, url]);
  if (!url) return <span className="block aspect-[1.58] w-full rounded-[18px] bg-(--in)" />;
  if (f.mime.startsWith('image/')) return <img src={url} alt={f.name} className="block w-full rounded-[18px] bg-white" />;
  if (pdf) return <div className="flex flex-col gap-3">{pages.map((p, i) => <img key={i} src={p} alt="" className="block w-full rounded-[12px] bg-white shadow-[0_8px_22px_-12px_rgba(0,0,0,.35)]" />)}</div>;
  return <Row icon={FileIcon} title={f.name} sub={fmtSize(f.size)} />;
}

/** `/tools/vault/:id/file/:fid`: one file, with Share and Save. */
export function VaultFilePage() {
  const { t } = useTranslation();
  const { id, fid } = useParams();
  const docs = useVaultDocs();
  const { db, key, uid } = useReady();
  const open = useVaultOpen();
  const rec = docs.list.find((d) => d.id === id);
  const f = rec?.data.files.find((x) => x.id === fid);
  if (!docs.loaded) return null;
  if (!rec || !f) return <Navigate to={BASE} replace />;
  const go = async (share: boolean) => {
    const list = await docFiles({ db, key, uid }, [f]);
    if (list) await shareOrSave(list[0], share);
  };
  return (
    <SubPage title={f.name} back={`${BASE}/${rec.id}`}
      footer={open ? <div className="flex gap-2.5">
        <Button variant="soft" size="lg" className="flex-1" icon={Share2} onClick={() => void go(true)}>{t('bench.share')}</Button>
        <Button variant="soft" size="lg" className="flex-1" icon={Download} onClick={() => void go(false)}>{t('bench.saveToFiles')}</Button>
      </div> : undefined}>
      <VaultGate title={rec.data.title}><div className="mx-auto max-w-[720px]"><FileView f={f} /></div></VaultGate>
    </SubPage>
  );
}

/** Quick view: the first file of each document (or of one, `?doc=`), one at a time, after unlocking. */
export function VaultQuickView() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const only = params.get('doc');
  const docs = useVaultDocs();
  const now = useNow();
  const list = useMemo(() => {
    const { expiring, other } = splitDocs(docs.list.filter((d) => d.data.files.length > 0));
    return [...expiring, ...other].filter((d) => !only || d.id === only);
  }, [docs.list, only]);
  const [i, setI] = useState(0);
  const at = Math.min(i, Math.max(0, list.length - 1));
  const rec = list[at];
  const touch = useRef<number | null>(null);
  const back = only ? `${BASE}/${only}` : '/tools';
  if (!docs.loaded) return null;
  return (
    <SubPage title={t('vault.quickView')} back={back}>
      <VaultGate title={only && rec ? rec.data.title : t('tools.vault')}>
        {!rec ? <p className="m-0 py-4 text-[15px] font-bold text-mut">{t('vault.noFiles')}</p> : (
          <div className="mx-auto max-w-[720px]">
            {list.length > 1 && (
              <div className="mb-3 flex items-center justify-center gap-2">
                <IconButton icon={ChevronLeft} label={t('vault.prev')} onClick={() => setI(Math.max(0, at - 1))} />
                <span className="tnum min-w-20 text-center text-[15px] font-bold">{`${fmtNumber(at + 1)} / ${fmtNumber(list.length)}`}</span>
                <IconButton icon={ChevronRight} label={t('vault.next')} onClick={() => setI(Math.min(list.length - 1, at + 1))} />
              </div>
            )}
            <div data-nogesture
              onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
              onTouchEnd={(e) => {
                if (touch.current === null) return;
                const dx = e.changedTouches[0].clientX - touch.current;
                touch.current = null;
                if (Math.abs(dx) > 50) setI(dx < 0 ? Math.min(list.length - 1, at + 1) : Math.max(0, at - 1));
              }}>
              <FileView key={rec.data.files[0].id} f={rec.data.files[0]} />
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[20px] font-extrabold">{rec.data.title}</div>
                {rec.data.number && <div className="tnum mt-0.5 text-[16px] font-bold select-text">{rec.data.number}</div>}
              </div>
              {rec.data.expiresAt !== null && <DaysLeft at={rec.data.expiresAt} now={now} always />}
            </div>
          </div>
        )}
      </VaultGate>
    </SubPage>
  );
}

// ---------- V04: add / edit ----------

type Draft = { title: string; type: VaultType; number: string; expires: string; issued: string; remind: number[]; files: (VaultFile | (NewFile & { name: string }))[] };

const nameFor = (mime: string, n: number, t: (k: string) => string) => `${t('vault.page')} ${n}.${mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg'}`;

/** `/tools/vault/new` (optionally with the latest tool result, `?import=1`), `/tools/vault/:id/edit`. */
export function VaultForm() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const docs = useVaultDocs();
  const base = id ? docs.list.find((d) => d.id === id) : undefined;
  const [d, setD] = useState<Draft>(() => ({ title: '', type: 'id', number: '', expires: '', issued: '', remind: emptyDoc().remind, files: [] }));
  const [sheet, setSheet] = useState<'remind' | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const set = (p: Partial<Draft>) => setD((c) => ({ ...c, ...p }));
  const result = getResult();
  const inputs = { scan: useRef<HTMLInputElement>(null), photo: useRef<HTMLInputElement>(null), file: useRef<HTMLInputElement>(null) };

  useEffect(() => {
    if (!id || loaded.current || !base) return;
    loaded.current = true;
    const x = base.data;
    setD({ title: x.title, type: x.type, number: x.number, expires: x.expiresAt ? toDateInput(x.expiresAt) : '', issued: x.issuedAt ? toDateInput(x.issuedAt) : '', remind: x.remind, files: x.files });
  }, [id, base]);

  const addFiles = async (list: File[]) => {
    const out: Draft['files'] = [];
    for (const [i, f] of list.entries()) {
      const n = d.files.length + i + 1;
      if (f.type.startsWith('image/') && f.type !== 'image/heic' && f.type !== 'image/heif') {
        // ID cards and papers: sharp enough to read, small enough to sync.
        const c = await compressImage(f, 2400, 0.88);
        out.push({ id: crypto.randomUUID(), mime: c.mime, size: c.bytes.length, w: c.w, h: c.h, bytes: c.bytes, url: URL.createObjectURL(new Blob([c.bytes], { type: c.mime })), name: f.name && f.name !== 'image.jpg' ? f.name.replace(/\.\w+$/, '.jpg') : nameFor(c.mime, n, t) });
      } else {
        const bytes = new Uint8Array(await f.arrayBuffer());
        out.push({ id: crypto.randomUUID(), mime: f.type || 'application/octet-stream', size: bytes.length, bytes, url: '', name: f.name || nameFor(f.type, n, t) });
      }
    }
    setD((c) => ({ ...c, files: [...c.files, ...out] }));
  };
  const importResult = () => {
    if (!result) return;
    const f = result.file;
    void addFiles([new File([f.bytes], f.name, { type: f.mime })]);
  };
  // "Save to vault" on a tool's result.
  const imported = useRef(false);
  useEffect(() => {
    if (params.get('import') && result && !imported.current) {
      imported.current = true;
      importResult();
      setD((c) => (c.title ? c : { ...c, title: result.file.name.replace(/\.\w+$/, '') }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const ok = d.title.trim().length > 0;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const docId = id ?? newId();
      const kept = await commitFiles({ db, key, uid }, d.files, base?.data.files);
      const fl: VaultFile[] = kept.map((a, i) => ({ ...a, name: d.files[i].name }));
      const doc: VaultDoc = {
        ...(base?.data ?? emptyDoc()),
        title: d.title.trim(), type: d.type, number: d.number.trim(),
        expiresAt: d.expires ? fromInputs(d.expires, '09:00') : null, issuedAt: d.issued ? fromInputs(d.issued, '09:00') : null,
        remind: normRemind(d.remind), files: fl
      };
      await repo.put<VaultDoc>('vaultDocs', docId, doc);
      if (d.files.some((f) => 'bytes' in f)) files.saved();
      toast({ text: t('capture.saved') });
      navigate(`${BASE}/${docId}`, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const tile = 'flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-[26px] border-0 bg-(--in) p-3 text-[15px] font-bold text-ink disabled:opacity-40';
  const line = 'flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln';
  const dateInput = 'tnum border-0 bg-transparent p-0 text-right text-[15px] font-bold text-ink outline-none';
  const pick = (ref: React.RefObject<HTMLInputElement | null>) => ref.current?.click();
  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length) void addFiles(list);
  };
  const form = (
    <div className="max-w-[640px]">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {([['scan', Camera, () => pick(inputs.scan)], ['photo', ImageIcon, () => pick(inputs.photo)], ['file', FileText, () => pick(inputs.file)], ['import', Import, importResult]] as const).map(([k, I, run], i) => (
          <button key={k} type="button" onClick={run} disabled={k === 'import' && !result} className={`${tone(i)} ${tile}`}>
            <span className="text-acc"><I size={26} /></span>{t(`vault.src_${k}`)}
          </button>
        ))}
      </div>
      <input ref={inputs.scan} type="file" accept="image/*" capture="environment" hidden onChange={onInput} />
      <input ref={inputs.photo} type="file" accept="image/*" multiple hidden onChange={onInput} />
      <input ref={inputs.file} type="file" accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx,.txt" multiple hidden onChange={onInput} />
      {d.files.length > 0 && (
        <Group className="mt-3">
          {d.files.map((f) => (
            <Row key={f.id} icon={f.mime.startsWith('image/') ? ImageIcon : f.mime === 'application/pdf' ? FileText : FileIcon} title={f.name} sub={fmtSize(f.size)}
              right={<IconButton icon={X} size={20} label={t('common.remove')} onClick={() => set({ files: d.files.filter((x) => x.id !== f.id) })} />} />
          ))}
        </Group>
      )}
      <SectionTitle title={t('money.details')} />
      <label className="flex min-h-16 items-center rounded-[22px] bg-(--in) px-[18px] py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold text-mut">{t('vault.name')}</span>
          <input value={d.title} onChange={(e) => set({ title: e.target.value })} autoFocus={!id} className={`${fieldInput} mt-0.5 leading-[1.35]`} />
        </span>
      </label>
      <ChipRow wrap className="mt-3">
        {VAULT_TYPES.map((x) => <Chip key={x} on={d.type === x} onClick={() => set({ type: x })}>{t(`vault.t_${x}`)}</Chip>)}
      </ChipRow>
      <Group className="mt-3">
        <label className={line}>
          <span className="flex w-[26px] justify-center text-acc"><Hash size={22} /></span>
          <span className="flex-1 text-[16px] font-semibold">{t('vault.number')}</span>
          <input value={d.number} onChange={(e) => set({ number: e.target.value })} placeholder="–" aria-label={t('vault.number')} autoCapitalize="characters" spellCheck={false}
            className="tnum w-48 border-0 bg-transparent p-0 text-right text-[15px] font-bold text-ink outline-none" />
        </label>
        <label className={line}>
          <span className="flex w-[26px] justify-center text-acc"><Calendar size={22} /></span>
          <span className="flex-1 text-[16px] font-semibold">{t('vault.expires')}</span>
          <input type="date" value={d.expires} onChange={(e) => set({ expires: e.target.value })} aria-label={t('vault.expires')} className={dateInput} />
        </label>
        <Row tall={false} icon={Bell} title={t('vault.remind')} value={remindText(t, d.remind)} valueTone={d.remind.length && d.expires ? 'ink' : 'mut'} chevron disabled={!d.expires} onClick={() => setSheet('remind')} />
      </Group>
      {sheet === 'remind' && <RemindSheet value={d.remind} onClose={() => setSheet(null)} onPick={(r) => { set({ remind: r }); setSheet(null); }} />}
    </div>
  );
  if (id && docs.loaded && !base) return <Navigate to={BASE} replace />;
  return (
    <SubPage title={t(id ? 'vault.editDoc' : 'vault.newDoc')} back={id ? `${BASE}/${id}` : BASE}
      footer={<Button size="lg" full icon={Check} disabled={!ok || busy} onClick={() => void save()}>{t('common.save')}</Button>}>
      {id ? <VaultGate title={d.title || t('tools.vault')}>{form}</VaultGate> : form}
    </SubPage>
  );
}
