import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Camera as CameraIcon, Check, CircleCheck, Image as ImageIcon, PackageMinus, Plus, TriangleAlert, WandSparkles, X, Zap, ZapOff } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage, useBack } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import { currencyDigits, METHODS, parseAmount, type ReceiptLine, type Transaction } from '../../domain/money';
import { addsUp, itemsSum, parseReceipt, receiptSum, type ReceiptDraft } from '../../domain/receipt';
import { useFiles } from '../../files/FilesProvider';
import { compressImage } from '../../files/image';
import { readReceipt } from '../../files/ocr';
import { commitFiles, type NewFile } from '../../files/store';
import { fmtDay, fmtMoney, fmtNumber, fmtTime } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { fromInputs, toDateInput, toTimeInput } from '../capture/inputs';
import { useAllTransactions, useFinanceCategories } from './data';
import { MethodSheet, useMethodLabel } from './TxPages';
import { useInventory, useShopping } from '../home/data';
import { receiptToInventory } from '../home/fromReceipt';

/** `inv`: also add this line to the inventory when saving. */
type Line = ReceiptLine & { inv?: boolean };
interface Review {
  photo: NewFile;
  merchant: string;
  at: number;
  method: string;
  categoryId: string | null;
  lines: Line[];
  tax: number;
  service: number;
  discount: number;
  total: number;
}

/** M01 → M02: camera (or gallery), on-device OCR, then review. `/money/scan` */
export function ScanReceipt() {
  const [review, setReview] = useState<Review | null>(null);
  const [reading, setReading] = useState<{ url: string; progress: number } | null>(null);
  const { settings } = useSettings();
  const cats = useFinanceCategories();
  const all = useAllTransactions();
  const digits = currencyDigits(settings.currency || 'IDR');

  const start = async (blob: Blob) => {
    const c = await compressImage(blob, 2000, 0.85);
    const url = URL.createObjectURL(new Blob([c.bytes], { type: c.mime }));
    const photo: NewFile = { id: crypto.randomUUID(), mime: c.mime, size: c.bytes.length, w: c.w, h: c.h, bytes: c.bytes, url };
    setReading({ url, progress: 0 });
    let draft: ReceiptDraft;
    try {
      draft = parseReceipt(await readReceipt(blob, (p) => setReading({ url, progress: p })), digits);
    } catch {
      draft = { merchant: '', date: null, items: [], tax: 0, service: 0, discount: 0, total: 0, totalFound: false };
    }
    const last = all[0]?.data.method || 'cash';
    const known = all.find((x) => draft.merchant && x.data.merchant.toLowerCase() === draft.merchant.toLowerCase())?.data;
    const categoryId = known?.categoryId ?? cats.expense.find((c) => c.id === 'fin-shopping')?.id ?? cats.expense[0]?.id ?? null;
    setReview({
      photo,
      merchant: draft.merchant,
      at: draft.date ?? Date.now(),
      method: known?.method ?? last,
      categoryId,
      lines: draft.items.map((i) => ({ id: newId(), name: i.name, qty: i.qty, price: i.qty ? i.price / i.qty : i.price, total: i.price, categoryId, ...(i.flagged ? { check: true } : {}) })),
      tax: draft.tax,
      service: draft.service,
      discount: draft.discount,
      total: draft.total
    });
    setReading(null);
  };

  if (review) return <ReviewPage review={review} setReview={setReview} onRetake={() => setReview(null)} />;
  return <Camera reading={reading} onImage={(b) => void start(b)} />;
}

function Camera({ reading, onImage }: { reading: { url: string; progress: number } | null; onImage: (b: Blob) => void }) {
  const { t } = useTranslation();
  const back = useBack('/money');
  const video = useRef<HTMLVideoElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const snap = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [torch, setTorch] = useState<boolean | null>(null);

  useEffect(() => {
    if (reading || !navigator.mediaDevices?.getUserMedia) return;
    let s: MediaStream | null = null;
    let gone = false;
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false })
      .then((ms) => {
        if (gone) return ms.getTracks().forEach((x) => x.stop());
        s = ms;
        setStream(ms);
        const caps = ms.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorch(caps?.torch ? false : null);
      })
      .catch(() => setStream(null));
    return () => {
      gone = true;
      s?.getTracks().forEach((x) => x.stop());
    };
  }, [reading]);
  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
  }, [stream]);

  const capture = async () => {
    const v = video.current;
    if (!stream || !v || !v.videoWidth) return snap.current?.click();
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (blob) onImage(blob);
  };
  const flip = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track || torch === null) return;
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => undefined);
    setTorch(!torch);
  };
  const file = (ref: React.RefObject<HTMLInputElement | null>, capture?: boolean) => (
    <input ref={ref} type="file" accept="image/*" hidden {...(capture ? { capture: 'environment' as const } : {})}
      onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ''; }} />
  );
  const glass = 'flex items-center justify-center border-0 bg-white/14 p-0 text-white';

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#2a2a33,#101014_70%)] text-white">
      {reading ? <img src={reading.url} alt="" className="absolute inset-0 size-full object-contain opacity-60" />
        : stream && <video ref={video} autoPlay playsInline muted className="absolute inset-0 size-full object-cover" />}
      <div className="absolute inset-x-0 top-0 z-[3] flex h-16 items-center gap-1.5 px-2.5 pt-[env(safe-area-inset-top)]">
        <button type="button" aria-label={t('common.close')} onClick={back} className={`${glass} size-[46px] rounded-full`}><X size={24} /></button>
        <h1 className="m-0 flex-1 text-center text-[20px] font-extrabold">{t('scan.title')}</h1>
        {torch !== null ? (
          <button type="button" aria-label={t('scan.flash')} aria-pressed={torch} onClick={() => void flip()} className={`${glass} size-[46px] rounded-full`}>{torch ? <Zap size={22} /> : <ZapOff size={22} />}</button>
        ) : <span className="size-[46px]" />}
      </div>
      <div className="pointer-events-none absolute inset-x-11 top-[120px] bottom-[220px]">
        <span className="absolute top-0 left-0 size-[46px] rounded-tl-2xl border-0 border-t-4 border-l-4 border-solid border-white" />
        <span className="absolute top-0 right-0 size-[46px] rounded-tr-2xl border-0 border-t-4 border-r-4 border-solid border-white" />
        <span className="absolute bottom-0 left-0 size-[46px] rounded-bl-2xl border-0 border-b-4 border-l-4 border-solid border-white" />
        <span className="absolute right-0 bottom-0 size-[46px] rounded-br-2xl border-0 border-r-4 border-b-4 border-solid border-white" />
      </div>
      {reading ? (
        <div className="absolute inset-x-0 bottom-0 flex h-[200px] flex-col items-center justify-center gap-3 px-10 pb-5">
          <div className="text-[17px] font-extrabold">{t('scan.reading')}</div>
          <div className="h-2 w-full max-w-[320px] overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.round(reading.progress * 100)}%` }} />
          </div>
          <div className="tnum text-[14px] font-bold opacity-80">{`${fmtNumber(Math.round(reading.progress * 100))}%`}</div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 flex h-[200px] items-center justify-around px-[30px] pb-5">
          <button type="button" aria-label={t('scan.gallery')} onClick={() => gallery.current?.click()} className={`${glass} size-14 rounded-[18px]`}><ImageIcon size={26} /></button>
          <button type="button" aria-label={t('scan.capture')} onClick={() => void capture()} className="flex size-[84px] items-center justify-center rounded-full border-[5px] border-solid border-white bg-transparent p-0">
            <span className="size-[62px] rounded-full bg-white" />
          </button>
          <button type="button" disabled className={`${glass} later min-h-14 gap-2 rounded-[18px] px-4 text-[15px] font-extrabold`}><WandSparkles size={20} />{t('scan.ai')}</button>
        </div>
      )}
      {file(gallery)}
      {file(snap, true)}
    </div>
  );
}

function ReviewPage({ review: r, setReview, onRetake }: { review: Review; setReview: (r: Review) => void; onRetake: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const now = useNow();
  const wide = useIsDesktop();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const digits = currencyDigits(currency);
  const cats = useFinanceCategories();
  const all = useAllTransactions();
  const methodLabel = useMethodLabel();
  const [sheet, setSheet] = useState<{ kind: 'line'; id: string | null } | { kind: 'merchant' | 'date' | 'method' | 'category' | 'total' | 'tax' | 'service' | 'discount' | 'photo' } | null>(null);
  const [busy, setBusy] = useState(false);
  const inv = useInventory();
  const shopping = useShopping();
  const set = (p: Partial<Review>) => setReview({ ...r, ...p });
  const draft = { items: r.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.total, flagged: !!l.check })), tax: r.tax, service: r.service, discount: r.discount, total: r.total, merchant: r.merchant, date: r.at, totalFound: true };
  const sumOk = addsUp(draft);
  const toCheck = r.lines.filter((l) => l.check).length;
  const cat = r.categoryId ? cats.byId.get(r.categoryId)?.data : undefined;
  const methods = useMemo(() => [...new Set([...METHODS, ...all.map((x) => x.data.method).filter(Boolean)])], [all]);
  const total = r.total || receiptSum(draft);

  const save = async () => {
    if (total <= 0) return;
    setBusy(true);
    try {
      const txId = newId();
      const attachments = await commitFiles({ db, key, uid }, [r.photo], undefined);
      const lines = r.lines.map(({ check: _c, inv: _i, ...l }) => l);
      await repo.put<Transaction>('transactions', txId, {
        type: 'expense', amount: total, currency, occurredAt: r.at, categoryId: r.categoryId, merchant: r.merchant.trim(), method: r.method,
        note: '', tags: [], links: [], splitId: null, subscriptionId: null, attachments,
        receipt: { lines, tax: r.tax, service: r.service, discount: r.discount, total }
      });
      const added = await receiptToInventory(repo, inv, shopping, r.lines.filter((l) => l.inv), { shop: r.merchant.trim(), at: r.at, transactionId: txId });
      toast({ text: added ? t('scan.savedToInventory', { count: added }) : t('capture.saved') });
      files.saved();
      navigate(wide ? `/money/transactions?tx=${txId}` : `/money/tx/${txId}`, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const tag = 'inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-0 bg-[color-mix(in_srgb,var(--ink)_7%,var(--card))] px-3 text-[14px] font-bold whitespace-nowrap text-ink';
  const amountRow = (k: 'tax' | 'service' | 'discount' | 'total', label: string, value: number, strong?: boolean) => (
    <button key={k} type="button" onClick={() => setSheet({ kind: k })} className="flex min-h-[58px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0">
      <span className="flex-1 text-[16px] font-semibold">{label}</span>
      <span className={`tnum whitespace-nowrap ${strong ? 'text-[20px] font-extrabold' : 'text-[15px] font-bold'}`}>{fmtMoney(k === 'discount' ? -value : value, currency)}</span>
    </button>
  );

  const header = (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => setSheet({ kind: 'photo' })} aria-label={t('scan.viewPhoto')} className="h-28 w-[84px] shrink-0 overflow-hidden rounded-[10px] border-0 bg-white p-0 shadow-[0_8px_22px_-10px_rgba(0,0,0,.35)]">
        <img src={r.photo.url} alt="" className="size-full object-cover" />
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => setSheet({ kind: 'merchant' })} className="block max-w-full truncate border-0 bg-transparent p-0 text-left text-[22px] font-extrabold tracking-[-0.02em] text-ink">
          {r.merchant || <span className="text-mut">{t('money.merchant')}</span>}
        </button>
        <button type="button" onClick={() => setSheet({ kind: 'date' })} className="mt-1 block border-0 bg-transparent p-0 text-[14px] text-mut">{`${fmtDay(t, r.at, now)}, ${fmtTime(r.at)}`}</button>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" className={tag} onClick={() => setSheet({ kind: 'method' })}>{methodLabel(r.method)}</button>
          <button type="button" className={tag} onClick={() => setSheet({ kind: 'category' })}
            style={cat ? { background: `color-mix(in srgb, ${cat.colour} 14%, var(--card))`, color: cat.colour } : undefined}>{cat?.name ?? t('money.category')}</button>
        </div>
      </div>
    </div>
  );
  const items = (
    <>
      <SectionTitle first={wide} title={t('splits.items')} />
      <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
        {r.lines.map((l) => {
          const c = l.categoryId ? cats.byId.get(l.categoryId)?.data : undefined;
          return (
            <div key={l.id} className="flex min-h-[68px] items-center gap-3 border-0 border-b border-solid border-ln last:border-b-0">
              <button type="button" onClick={() => setSheet({ kind: 'line', id: l.id })} className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-0 bg-transparent p-0 text-left text-ink">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[16px] font-semibold"><span className="truncate">{l.name}</span>{l.check && <TriangleAlert size={16} className="shrink-0 text-warn" />}</span>
                  <span className="tnum mt-0.5 flex items-center gap-2 text-[13px] text-mut">
                    {`${fmtNumber(l.qty)} × ${fmtNumber(l.price)}`}
                    {c && <span className="inline-flex items-center gap-[5px]"><span className="inline-block size-2 rounded-full" style={{ background: c.colour }} />{c.name}</span>}
                  </span>
                </span>
                <span className={`tnum text-[16px] font-bold ${l.check ? 'text-warn' : ''}`}>{fmtNumber(l.total)}</span>
              </button>
              <button type="button" aria-label={t('scan.toInventory')} aria-pressed={!!l.inv} onClick={() => set({ lines: r.lines.map((x) => (x.id === l.id ? { ...x, inv: !x.inv } : x)) })}
                className={`flex size-11 shrink-0 items-center justify-center rounded-[14px] border-0 p-0 ${l.inv ? 'bg-acc text-onacc' : 'bg-bg text-acc'}`}><PackageMinus size={20} /></button>
            </div>
          );
        })}
        <button type="button" onClick={() => setSheet({ kind: 'line', id: null })} className="flex min-h-[58px] w-full items-center gap-3 border-0 bg-transparent p-0 text-left text-[16px] font-bold text-acc">
          <Plus size={20} />{t('splits.addItem')}
        </button>
      </section>
    </>
  );
  const totals = (
    <>
      <SectionTitle title={t('splits.total')} />
      <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
        <div className="flex min-h-[58px] items-center gap-3.5 border-0 border-b border-solid border-ln">
          <span className="flex-1 text-[16px] font-semibold">{t('splits.items')}</span>
          <span className="tnum text-[15px] font-bold">{fmtMoney(itemsSum(draft), currency)}</span>
        </div>
        {amountRow('tax', t('splits.tax'), r.tax)}
        {r.service > 0 && amountRow('service', t('splits.service'), r.service)}
        {r.discount > 0 && amountRow('discount', t('splits.discount'), r.discount)}
        {amountRow('total', t('splits.total'), total, true)}
      </section>
      <div className={`mt-3 flex items-center gap-2.5 text-[15px] font-bold ${sumOk ? 'text-ok' : 'text-warn'}`}>
        {sumOk ? <CircleCheck size={20} /> : <TriangleAlert size={20} />}
        {sumOk ? t('scan.addsUp') : t('scan.differs', { amount: fmtMoney(Math.abs(receiptSum(draft) - total), currency) })}
      </div>
      {toCheck > 0 && <div className="mt-2 flex items-center gap-2.5 text-[15px] font-bold text-warn"><TriangleAlert size={20} />{t('scan.toCheck', { count: toCheck })}</div>}
    </>
  );

  const line = sheet?.kind === 'line' ? r.lines.find((l) => l.id === sheet.id) ?? null : null;
  return (
    <SubPage title={t('scan.review')} back="/money" footer={<Button size="lg" full icon={Check} disabled={busy || total <= 0} onClick={() => void save()}>{t('scan.save')}</Button>}>
      {wide ? (
        <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-8">
          <div className="sticky top-24 overflow-hidden rounded-[30px] bg-card p-4">
            <img src={r.photo.url} alt="" className="max-h-[70vh] w-full rounded-[18px] object-contain" />
            <div className="mt-3 flex gap-2.5"><Button variant="soft" className="flex-1 bg-bg" onClick={onRetake}>{t('scan.retake')}</Button><Button variant="soft" disabled icon={WandSparkles} className="flex-1 bg-bg">{t('scan.ai')}</Button></div>
          </div>
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">{header}{items}{totals}</div>
        </div>
      ) : (
        <div className="max-w-[640px]">{header}{items}{totals}</div>
      )}

      {sheet?.kind === 'line' && (
        <LineSheet line={line} digits={digits} currency={currency} cats={cats.expense.map((c) => ({ id: c.id, name: c.data.name, colour: c.data.colour }))} defaultCat={r.categoryId}
          onClose={() => setSheet(null)}
          onSave={(l) => { set({ lines: line ? r.lines.map((x) => (x.id === l.id ? l : x)) : [...r.lines, l] }); setSheet(null); }}
          onRemove={line ? () => { set({ lines: r.lines.filter((x) => x.id !== line.id) }); setSheet(null); } : undefined} />
      )}
      {sheet && ['merchant', 'total', 'tax', 'service', 'discount'].includes(sheet.kind) && (
        <TextSheet
          title={t(sheet.kind === 'merchant' ? 'money.merchant' : `splits.${sheet.kind}`)}
          money={sheet.kind !== 'merchant'}
          value={sheet.kind === 'merchant' ? r.merchant : fmtNumber(sheet.kind === 'total' ? total : r[sheet.kind as 'tax'])}
          currency={currency}
          onClose={() => setSheet(null)}
          onSave={(v) => { set(sheet.kind === 'merchant' ? { merchant: v } : { [sheet.kind]: parseAmount(v, digits) }); setSheet(null); }} />
      )}
      {sheet?.kind === 'date' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.date')}>
          <SheetHeader title={t('money.date')} onClose={() => setSheet(null)} />
          <input type="date" value={toDateInput(r.at)} aria-label={t('money.date')} onChange={(e) => e.target.value && set({ at: fromInputs(e.target.value, toTimeInput(r.at)) })}
            className="tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          <input type="time" value={toTimeInput(r.at)} aria-label={t('money.time')} onChange={(e) => e.target.value && set({ at: fromInputs(toDateInput(r.at), e.target.value) })}
            className="tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet?.kind === 'photo' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.receipt')}>
          <SheetHeader title={t('money.receipt')} onClose={() => setSheet(null)} />
          <div className="max-h-[65vh] overflow-auto rounded-[18px] bg-bg">
            <img src={r.photo.url} alt="" className="block w-full" />
          </div>
          <Button variant="soft" size="lg" full icon={CameraIcon} onClick={onRetake}>{t('scan.retake')}</Button>
        </Sheet>
      )}
      {sheet?.kind === 'method' && <MethodSheet value={r.method} options={methods} onPick={(method) => { set({ method }); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'category' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.category')}>
          <SheetHeader title={t('money.category')} onClose={() => setSheet(null)} />
          <ChipRow wrap>{cats.expense.map((c) => <Chip key={c.id} dot={c.data.colour} on={r.categoryId === c.id} onClick={() => {
            set({ categoryId: c.id, lines: r.lines.map((l) => (l.categoryId === r.categoryId ? { ...l, categoryId: c.id } : l)) });
            setSheet(null);
          }}>{c.data.name}</Chip>)}</ChipRow>
        </Sheet>
      )}
    </SubPage>
  );
}

function TextSheet({ title, value, money, currency, onSave, onClose }: { title: string; value: string; money: boolean; currency: string; onSave: (v: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(value);
  return (
    <Sheet onClose={onClose} label={title}>
      <SheetHeader title={title} onClose={onClose} />
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); onSave(v.trim()); }}>
        <input autoFocus value={v} inputMode={money ? 'numeric' : undefined} placeholder={money ? fmtMoney(0, currency) : undefined} aria-label={title}
          onChange={(e) => setV(money && currencyDigits(currency) === 0 ? (parseAmount(e.target.value) ? fmtNumber(parseAmount(e.target.value)) : '') : e.target.value)}
          className={`tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none ${money ? 'text-right' : ''}`} />
        <Button type="submit" size="lg" full icon={Check}>{t('common.done')}</Button>
      </form>
    </Sheet>
  );
}

function LineSheet({ line, digits, currency, cats, defaultCat, onSave, onRemove, onClose }: {
  line: Line | null; digits: number; currency: string; cats: { id: string; name: string; colour: string }[]; defaultCat: string | null;
  onSave: (l: Line) => void; onRemove?: () => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(line?.name ?? '');
  const [qty, setQty] = useState(String(line?.qty ?? 1));
  const [total, setTotal] = useState(line ? fmtNumber(line.total) : '');
  const [cat, setCat] = useState(line?.categoryId ?? defaultCat);
  const amount = parseAmount(total, digits);
  const q = Math.max(1, Number(qty) || 1);
  return (
    <Sheet onClose={onClose} label={t('splits.item')}>
      <SheetHeader title={t(line ? 'splits.item' : 'splits.addItem')} onClose={onClose} />
      <input autoFocus={!line} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.itemName')} aria-label={t('splits.itemName')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <div className="flex gap-2.5">
        <label className="flex h-14 w-32 items-center gap-2 rounded-full bg-bg px-5">
          <span className="font-bold text-mut">×</span>
          <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} aria-label={t('splits.qty')} className="tnum w-full border-0 bg-transparent p-0 text-[17px] font-bold text-ink outline-none" />
        </label>
        <input inputMode="numeric" value={total} placeholder={fmtMoney(0, currency)} aria-label={t('splits.price')}
          onChange={(e) => setTotal(digits === 0 ? (parseAmount(e.target.value) ? fmtNumber(parseAmount(e.target.value)) : '') : e.target.value)}
          className="tnum h-14 min-w-0 flex-1 rounded-full border-0 bg-bg px-5 text-right text-[17px] font-bold text-ink outline-none" />
      </div>
      <ChipRow wrap>{cats.map((c) => <Chip key={c.id} small dot={c.colour} on={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}</ChipRow>
      <div className="flex gap-2.5">
        {onRemove && <Button variant="danger" icon={X} onClick={onRemove}>{t('common.remove')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} disabled={!name.trim() || amount <= 0}
          onClick={() => onSave({ id: line?.id ?? newId(), name: name.trim(), qty: q, price: amount / q, total: amount, categoryId: cat })}>{t('common.done')}</Button>
      </div>
    </Sheet>
  );
}
