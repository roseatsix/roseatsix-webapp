import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { CalendarCheck, Check, ChevronRight, PackageOpen, Plus, PenLine, Receipt as ReceiptIcon, Smartphone, Store, Tag, Trash2 } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, fieldInput, Group, IconButton, Row, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import { currencyDigits, METHODS, parseAmount, recentMerchants, type Transaction, type TxType } from '../../domain/money';
import { useFiles } from '../../files/FilesProvider';
import { Photo, PhotoStrip, usePhotoInput } from '../../files/PhotoPicker';
import { commitFiles, type Attachment } from '../../files/store';
import { fmtDay, fmtMoney, fmtNumber, fmtTime } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { fromInputs, toDateInput, toTimeInput } from '../capture/inputs';
import { TagPicker } from '../journal/parts';
import { useAllTransactions, useFinanceCategories, useTransaction } from './data';
import { useInventory } from '../home/data';
import { addPurchase, ItemPickerSheet, PurchaseSheet, type Purchase } from '../home/ItemPicker';
import type { Batch } from '../../domain/inventory';
import { unitLabel } from '../home/parts';
import { moneyIcon } from './icons';
import { LinkedSection } from '../search/links';

/** Label of a stored method: built-in ids are translated, the user's own names shown as typed. */
export function useMethodLabel() {
  const { t } = useTranslation();
  return (m: string) => ((METHODS as readonly string[]).includes(m) ? t(`money.m_${m}`) : m);
}

interface Draft {
  type: TxType;
  amountText: string;
  categoryId: string | null;
  merchant: string;
  at: number | null;
  method: string;
  tags: string[];
  photos: Attachment[];
  note: string;
}

/** M04: new or edit expense / income. `/money/new?type=income`, `/money/tx/:id/edit`. */
/** `?amount=` from a ticked shopping entry, in the amount field's format. */
const amountParam = (a: string | null, currency: string) => (a && Number(a) > 0 ? (currencyDigits(currency) === 0 ? fmtMoney(Number(a), currency) : a) : '');

function useTxInventory(txId: string | undefined) {
  const inv = useInventory();
  const linked = txId ? inv.ix.batches.filter((b) => b.data.transactionId === txId) : [];
  return { inv, linked };
}

export function TxForm() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const now = useNow();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const cats = useFinanceCategories();
  const all = useAllTransactions();
  const methodLabel = useMethodLabel();
  const [base, setBase] = useState<Transaction | null>(null);
  const [d, setD] = useState<Draft>(() => ({ type: params.get('type') === 'income' ? 'income' : 'expense', amountText: amountParam(params.get('amount'), currency), categoryId: null, merchant: '', at: null, method: 'cash', tags: [], photos: [], note: params.get('note') ?? '' }));
  const [sheet, setSheet] = useState<'merchant' | 'date' | 'method' | 'tags' | 'inventory' | null>(null);
  const { inv, linked } = useTxInventory(id);
  /** Item picked here, then how many (saved with the expense). */
  const [invItem, setInvItem] = useState<(Purchase & { itemId: string }) | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  /** Stock added from a ticked shopping entry, linked when this expense is saved. */
  const fromBatch = !id ? inv.ix.batches.find((b) => b.id === params.get('batch')) : undefined;
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setD((cur) => ({ ...cur, ...p }));
  const digits = currencyDigits(base?.currency ?? currency);

  useEffect(() => {
    if (!id) return;
    void repo.get<Transaction>('transactions', id).then((r) => {
      if (!r || r.deleted) return;
      const x = r.data;
      setBase(x);
      setD({ type: x.type, amountText: currencyDigits(x.currency) === 0 ? fmtMoney(x.amount, x.currency) : String(x.amount), categoryId: x.categoryId, merchant: x.merchant, at: x.occurredAt, method: x.method, tags: x.tags, photos: x.attachments ?? [], note: x.note });
    });
  }, [id, repo]);

  // New: the method used last.
  useEffect(() => {
    if (id || !all.length) return;
    setD((cur) => (cur.method === 'cash' && all[0].data.method ? { ...cur, method: all[0].data.method } : cur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, all.length > 0]);

  const grid = d.type === 'income' ? cats.income : cats.expense;
  const amount = parseAmount(d.amountText, digits);
  const merchants = useMemo(() => recentMerchants(all.map((x) => x.data), now), [all, now]);
  const methods = useMemo(() => [...new Set([...METHODS, ...all.map((x) => x.data.method).filter(Boolean)])], [all]);
  const at = d.at ?? now;
  const photo = usePhotoInput((p) => setD((cur) => ({ ...cur, photos: [...cur.photos, ...p] })), false);
  const ok = amount > 0 && !busy && !photo.busy;

  const save = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const txId = id ?? newId();
      const attachments = await commitFiles({ db, key, uid }, d.photos, base?.attachments);
      const x: Transaction = {
        ...(base ?? { links: [], splitId: null, subscriptionId: null }),
        type: d.type,
        amount,
        currency: base?.currency ?? currency,
        occurredAt: d.at ?? Date.now(),
        categoryId: d.categoryId ?? grid[0]?.id ?? null,
        merchant: d.merchant.trim(),
        method: d.method,
        note: d.note,
        tags: d.tags,
        ...(attachments.length ? { attachments } : { attachments: undefined })
      };
      await repo.put<Transaction>('transactions', txId, x);
      if (invItem)
        await addPurchase(repo, inv, invItem.itemId, { qty: invItem.qty, unit: invItem.unit, expiresAt: invItem.expiresAt, price: amount, shop: x.merchant, at: x.occurredAt, transactionId: txId });
      if (fromBatch)
        await repo.put<Batch>('batches', fromBatch.id, { ...fromBatch.data, transactionId: txId, price: fromBatch.data.price ?? amount, shop: fromBatch.data.shop || x.merchant });
      toast({ text: t('capture.saved') });
      if (d.photos.length) files.saved();
      navigate(id ? `/money/tx/${txId}` : '/money', { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage narrow title={t(id ? (d.type === 'income' ? 'money.editIncome' : 'money.editExpense') : d.type === 'income' ? 'money.newIncome' : 'money.newExpense')}
      back={id ? `/money/tx/${id}` : '/money'}
      footer={<Button size="lg" full icon={Check} disabled={!ok} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[560px]">
        <div className="text-center text-[15px] font-bold text-mut">{t('money.amount')}</div>
        <input inputMode={digits ? 'decimal' : 'numeric'} autoFocus={!id} aria-label={t('money.amount')} placeholder={fmtMoney(0, currency)}
          value={d.amountText}
          onChange={(e) => {
            const v = e.target.value;
            set({ amountText: digits === 0 ? (parseAmount(v) ? fmtMoney(parseAmount(v), currency) : '') : v });
          }}
          className="tnum mt-1 mb-[18px] w-full border-0 bg-transparent p-0 text-center text-[54px] focus-visible:outline-0 font-extrabold tracking-[-0.04em] text-ink outline-none placeholder:text-ln" />
        <div className="grid grid-cols-3 gap-2.5">
          {grid.map((c) => {
            const I = moneyIcon(c.data.icon);
            const on = (d.categoryId ?? grid[0]?.id) === c.id;
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => set({ categoryId: c.id })}
                className={`flex h-[84px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[22px] border-0 px-1 text-[14px] font-bold ${on ? 'bg-ink text-bg' : 'bg-(--in) text-ink'}`}>
                <I size={24} />
                <span className="max-w-full truncate">{c.data.name}</span>
              </button>
            );
          })}
        </div>

        <SectionTitle title={t('money.details')} />
        <Group>
          <Row tall={false} icon={Store} title={t(d.type === 'income' ? 'money.source' : 'money.merchant')} value={d.merchant || t('common.add')} valueTone={d.merchant ? 'ink' : 'mut'} chevron onClick={() => setSheet('merchant')} />
          <Row tall={false} icon={CalendarCheck} title={t('money.date')} value={`${fmtDay(t, at, now)}, ${fmtTime(at)}`} chevron onClick={() => setSheet('date')} />
          <Row tall={false} icon={Smartphone} title={t('money.method')} value={methodLabel(d.method)} chevron onClick={() => setSheet('method')} />
          <Row tall={false} icon={Tag} title={t('capture.tags')} value={d.tags.join(', ') || t('common.none')} valueTone={d.tags.length ? 'ink' : 'mut'} chevron onClick={() => setSheet('tags')} />
          <Row tall={false} icon={ReceiptIcon} title={t('money.receipt')} value={d.photos.length ? fmtNumber(d.photos.length) : t('common.add')} valueTone={d.photos.length ? 'ink' : 'mut'} chevron onClick={photo.open} />
          {d.type === 'expense' && (() => {
            const parts = [...linked, ...(fromBatch ? [fromBatch] : [])].map((b) => ({ itemId: b.data.itemId, qty: b.data.qty }));
            if (invItem) parts.push({ itemId: invItem.itemId, qty: invItem.qty });
            const names = parts.map((p) => { const it = inv.itemById.get(p.itemId); return it && `${it.data.name} · ${fmtNumber(p.qty)} ${unitLabel(t, invItem?.itemId === p.itemId ? invItem.unit : it.data.unit)}`; }).filter(Boolean);
            return <Row tall={false} icon={PackageOpen} title={t('money.inventory')} value={names.join(', ') || t('money.link')} valueTone={names.length ? 'ink' : 'mut'} chevron onClick={() => setSheet('inventory')} />;
          })()}
        </Group>
        {photo.input}
        <PhotoStrip photos={d.photos} onRemove={(pid) => set({ photos: d.photos.filter((p) => p.id !== pid) })} />

        {merchants.length > 0 && d.type === 'expense' && (
          <>
            <SectionTitle title={t('money.recentMerchants')} />
            <ChipRow>
              {merchants.map((m) => <Chip key={m} small on={d.merchant === m} onClick={() => set({ merchant: m })}>{m}</Chip>)}
            </ChipRow>
          </>
        )}
      </div>

      {sheet === 'merchant' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.merchant')}>
          <SheetHeader title={t(d.type === 'income' ? 'money.source' : 'money.merchant')} onClose={() => setSheet(null)} />
          <input autoFocus value={d.merchant} onChange={(e) => set({ merchant: e.target.value })} aria-label={t('money.merchant')}
            onKeyDown={(e) => e.key === 'Enter' && setSheet(null)}
            className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          {merchants.length > 0 && (
            <ChipRow wrap>
              {merchants.map((m) => <Chip key={m} small on={d.merchant === m} onClick={() => { set({ merchant: m }); setSheet(null); }}>{m}</Chip>)}
            </ChipRow>
          )}
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'date' && (
        <Sheet onClose={() => setSheet(null)} label={t('money.date')}>
          <SheetHeader title={t('money.date')} onClose={() => setSheet(null)} />
          <input type="datetime-local" aria-label={t('money.date')} value={`${toDateInput(at)}T${toTimeInput(at)}`}
            onChange={(e) => e.target.value && set({ at: fromInputs(e.target.value.slice(0, 10), e.target.value.slice(11, 16)) })}
            className="tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'inventory' && <ItemPickerSheet inv={inv} onPick={(i) => { setBuying(i); setSheet(null); }} onClose={() => setSheet(null)} />}
      {buying && (
        <PurchaseSheet title={inv.itemById.get(buying)?.data.name ?? ''} qty={1} unit={inv.itemById.get(buying)?.data.unit ?? 'pcs'} price={false}
          onClose={() => setBuying(null)} onDone={(p) => { setInvItem({ ...p, itemId: buying }); setBuying(null); }} />
      )}
      {sheet === 'method' && <MethodSheet value={d.method} options={methods} onPick={(method) => { set({ method }); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'tags' && (
        <Sheet onClose={() => setSheet(null)} label={t('capture.tags')}>
          <SheetHeader title={t('capture.tags')} onClose={() => setSheet(null)} />
          <TagPicker value={d.tags} onChange={(tags) => set({ tags })} />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
    </SubPage>
  );
}

/** Pick a payment method or type a new one (GoPay, OVO, a bank card). */
export function MethodSheet({ value, options, onPick, onClose }: { value: string; options: string[]; onPick: (m: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const label = useMethodLabel();
  const [own, setOwn] = useState('');
  return (
    <Sheet onClose={onClose} label={t('money.method')}>
      <SheetHeader title={t('money.method')} onClose={onClose} />
      <ChipRow wrap>
        {options.map((m) => <Chip key={m} on={value === m} onClick={() => onPick(m)}>{label(m)}</Chip>)}
      </ChipRow>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) onPick(own.trim()); }}>
        <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder={t('money.otherMethod')} aria-label={t('money.otherMethod')}
          className="h-[52px] min-w-0 flex-1 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
        <Button type="submit" disabled={!own.trim()}>{t('common.add')}</Button>
      </form>
    </Sheet>
  );
}

/** M03 body (also the right pane of the desktop transactions table). */
export function TxBody({ rec }: { rec: LocalRecord<Transaction> }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const now = useNow();
  const cats = useFinanceCategories();
  const methodLabel = useMethodLabel();
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(rec.data.note);
  const [view, setView] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const { inv, linked } = useTxInventory(rec.id);
  const x = rec.data;
  const cat = x.categoryId ? cats.byId.get(x.categoryId)?.data : undefined;
  const saveNote = async () => {
    setNoteOpen(false);
    if (note !== x.note) await repo.put<Transaction>('transactions', rec.id, { ...x, note });
  };
  return (
    <div>
      <div className="pt-1.5 pb-1 text-center">
        <div className="text-[15px] font-bold text-mut">{x.merchant || cat?.name}</div>
        <div className={`tnum mt-1.5 text-[44px] leading-[1.05] font-extrabold tracking-[-0.04em] ${x.type === 'income' ? 'text-ok' : ''}`}>
          {x.type === 'income' ? `+ ${fmtMoney(x.amount, x.currency)}` : fmtMoney(x.amount, x.currency)}
        </div>
        {cat && (
          <div className="mt-3 flex justify-center">
            <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[14px] font-bold whitespace-nowrap"
              style={{ background: `color-mix(in srgb, ${cat.colour} 14%, var(--card))`, color: cat.colour }}>{cat.name}</span>
          </div>
        )}
      </div>
      <Group className="mt-5">
        <Row tall={false} icon={CalendarCheck} title={t('money.date')} value={`${fmtDay(t, x.occurredAt, now)}, ${fmtTime(x.occurredAt)}`} />
        <Row tall={false} icon={Smartphone} title={t('money.method')} value={methodLabel(x.method)} />
        {x.merchant && <Row tall={false} icon={Store} title={t(x.type === 'income' ? 'money.source' : 'money.merchant')} value={x.merchant} />}
        {x.tags.length > 0 && <Row tall={false} icon={Tag} title={t('capture.tags')} value={x.tags.join(', ')} to={`/tags/${encodeURIComponent(x.tags[0])}`} />}
      </Group>

      {(!!x.attachments?.length || !!x.receipt) && (
        <>
          <SectionTitle title={t('money.receipt')} />
          <div className="flex flex-wrap gap-2.5">
            {x.attachments?.map((a) => <Photo key={a.id} att={a} onOpen={() => setView(a.id)} openLabel={t('money.receipt')} className="size-[84px] rounded-[18px]" />)}
            {x.receipt && (
              <div className="flex min-h-[84px] min-w-0 flex-1 items-center gap-3 rounded-[22px] bg-(--in) px-4">
                <span className="min-w-0 flex-1">
                  <span className="tnum block text-[16px] font-semibold">{t('money.itemsN', { count: x.receipt.lines.length })}</span>
                </span>
                <ChevronRight size={20} className="text-mut" />
              </div>
            )}
          </div>
        </>
      )}
      {view && (
        <Sheet onClose={() => setView(null)} label={t('money.receipt')}>
          <SheetHeader title={t('money.receipt')} onClose={() => setView(null)} />
          {x.attachments?.filter((a) => a.id === view).map((a) => <Photo key={a.id} att={a} className="max-h-[70vh] w-full rounded-[18px] object-contain" />)}
        </Sheet>
      )}

      {x.type === 'expense' && (
        <>
          <SectionTitle title={t('money.inventory')} />
          <Group>
            {linked.map((b) => {
              const it = inv.itemById.get(b.data.itemId);
              return it && <Row key={b.id} tall={false} icon={PackageOpen} title={it.data.name} value={`${fmtNumber(b.data.qty)} ${unitLabel(t, it.data.unit)}`} chevron to={`/home/items/${it.id}`} />;
            })}
            <Row tall={false} icon={Plus} title={t('money.link')} chevron onClick={() => setPicking(true)} />
          </Group>
          {picking && <ItemPickerSheet inv={inv} onClose={() => setPicking(false)}
            onPick={(i) => { setPicking(false); setBuying(i); }} />}
          {buying && (
            <PurchaseSheet title={inv.itemById.get(buying)?.data.name ?? ''} qty={1} unit={inv.itemById.get(buying)?.data.unit ?? 'pcs'} price={false} onClose={() => setBuying(null)}
              onDone={(p) => {
                const itemId = buying;
                setBuying(null);
                void addPurchase(repo, inv, itemId, { qty: p.qty, unit: p.unit, expiresAt: p.expiresAt, price: linked.length ? null : x.amount, shop: x.merchant, at: x.occurredAt, transactionId: rec.id });
              }} />
          )}
        </>
      )}

      <SectionTitle title={t('capture.note')} />
      {noteOpen ? (
        <textarea autoFocus rows={3} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => void saveNote()} aria-label={t('capture.note')}
          className={`${fieldInput} field-sizing-content min-h-[3lh] w-full resize-none rounded-[22px] bg-(--in) p-4 leading-[1.35]`} />
      ) : (
        <button type="button" onClick={() => setNoteOpen(true)}
          className={`min-h-14 w-full rounded-[22px] border-0 bg-(--in) px-4 py-3.5 text-left text-[16px] whitespace-pre-wrap ${x.note ? 'font-semibold text-ink' : 'font-medium text-mut'}`}>
          {x.note || t('money.addNote')}
        </button>
      )}
      <LinkedSection collection="transactions" id={rec.id} own={x.links ?? []} onChange={(links) => void repo.put<Transaction>('transactions', rec.id, { ...x, links })} />
    </div>
  );
}

/** Delete with confirm, then an undo toast. */
export function useDeleteTx() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  return async (rec: LocalRecord<Transaction>) => {
    await repo.remove('transactions', rec.id);
    toast({ text: t('money.deleted'), action: { label: t('common.undo'), run: () => void repo.put<Transaction>('transactions', rec.id, rec.data) } });
  };
}

/** M03: `/money/tx/:id`. */
export function TxDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const rec = useTransaction(id);
  const wide = useIsDesktop();
  const del = useDeleteTx();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (wide && id) navigate(`/money/transactions?tx=${id}`, { replace: true });
  }, [wide, id, navigate]);
  if (rec === undefined) return null;
  if (rec === null) return <SubPage title={t('money.expense')} back="/money"><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  return (
    <SubPage title={t(rec.data.type === 'income' ? 'money.income' : 'money.expense')} back="/money"
      actions={<>
        <IconButton icon={PenLine} label={t('common.edit')} to={`/money/tx/${rec.id}/edit`} />
        <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setConfirm(true)} />
      </>}>
      <TxBody rec={rec} />
      {confirm && <ConfirmDialog title={t('money.deleteQ')} confirm={t('common.delete')} onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); void del(rec).then(() => navigate('/money', { replace: true })); }} />}
    </SubPage>
  );
}
