import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Check, CircleSmall, HandCoins, Gift, Minus, Plus, Receipt, RefreshCw, Trash2, X } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, Group, Empty, fieldInput, IconButton } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import {
  applyAction, daysUntil, needsAttention, shoppingSuggestions, type Attention, type AttentionAction, type Batch, type Item, type ShoppingEntry,
  type ShoppingReason, type ShoppingSuggestion
} from '../../domain/inventory';
import { fmtNumber } from '../../i18n/format';
import { useInventory, useShopping, type Inventory } from './data';
import { itemIcon, unitLabel } from './parts';
import { addPurchase, PurchaseSheet } from './ItemPicker';

const TONE = { bad: 'var(--bad)', warn: 'var(--warn)', ok: 'var(--ok)', mut: 'var(--mut)' } as const;

/** "Expires in 2 days", "Expired 3 days ago", "Replacement due", "Not used for 7 months". */
export function useAttentionText() {
  const { t } = useTranslation();
  return (a: Attention, now: number): { text: string; tone: keyof typeof TONE; short: string } => {
    const d = daysUntil(a.at, now);
    const short = d === 0 ? t('common.today') : t('home.dShort', { n: fmtNumber(Math.abs(d)) });
    if (a.kind === 'expired') return { text: t('home.expiredAgo', { count: -d }), tone: 'bad', short };
    if (a.kind === 'expiring') return { text: d === 0 ? t('home.expiresToday') : t('home.expiresIn', { count: d }), tone: d <= 3 ? 'bad' : 'warn', short };
    if (a.kind === 'replace') return { text: t('home.replaceDue'), tone: d <= 0 ? 'bad' : 'warn', short };
    const months = Math.floor(-d / 30);
    return { text: months >= 12 ? t('home.unusedYears', { count: Math.floor(months / 12) }) : t('home.unusedMonths', { count: months }), tone: 'mut', short: '' };
  };
}

/** Runs a keep-or-toss action: toss/donate/sell empty the batches; replace empties them too for items with expiry. */
export function useAttentionAction(inv: Inventory) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  return async (itemId: string, action: AttentionAction) => {
    const rec = inv.itemById.get(itemId);
    if (!rec) return;
    const before = rec.data;
    const batches = (inv.batchesOf.get(itemId) ?? []).filter((b) => b.data.qty > 0);
    const emptied: LocalRecord<Batch>[] = [];
    if (action === 'toss' || action === 'donate' || action === 'sell') emptied.push(...batches);
    if (action === 'replace') emptied.push(...batches.filter((b) => b.data.expiresAt !== null && daysUntil(b.data.expiresAt, Date.now()) <= 14));
    for (const b of emptied) await repo.put<Batch>('batches', b.id, { ...b.data, qty: 0 });
    await repo.put<Item>('items', itemId, applyAction(before, action, Date.now()));
    toast({
      text: t(`home.done_${action}`, { name: before.name }),
      action: {
        label: t('common.undo'),
        run: () => void (async () => {
          for (const b of emptied) await repo.put<Batch>('batches', b.id, b.data);
          await repo.put<Item>('items', itemId, before);
        })()
      }
    });
  };
}

const ACTIONS: { a: AttentionAction; icon: typeof Check }[] = [
  { a: 'keep', icon: Check }, { a: 'toss', icon: Trash2 }, { a: 'donate', icon: Gift }, { a: 'sell', icon: HandCoins }, { a: 'replace', icon: RefreshCw }
];

/** Card with the item, its reason and the five actions (Home's first item and every H06 entry). */
export function AttentionCard({ a, inv, now, sub }: { a: Attention; inv: Inventory; now: number; sub?: string }) {
  const { t } = useTranslation();
  const text = useAttentionText();
  const act = useAttentionAction(inv);
  const rec = inv.itemById.get(a.itemId);
  if (!rec) return null;
  const I = itemIcon(rec.data, rec.data.categoryId ? inv.catById.get(rec.data.categoryId) : undefined);
  const r = text(a, now);
  return (
    <section className="rounded-[26px] bg-(--in) p-4">
      <Link to={`/home/items/${rec.id}`} className="flex items-center gap-3.5 text-ink no-underline">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[15px] bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><I size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-bold">{rec.data.name}</span>
          <span className="mt-[3px] inline-flex items-center gap-1.5 text-[13px] font-bold" style={{ color: TONE[r.tone] }}>
            <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: TONE[r.tone] }} />
            {sub ? `${r.text} · ${sub}` : r.text}
          </span>
        </span>
      </Link>
      <div className="mt-3.5 flex gap-2">
        {ACTIONS.map(({ a: x, icon: AI }, i) => (
          <button key={x} type="button" onClick={() => void act(rec.id, x)}
            className={`flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[18px] border-0 p-0 text-[12.5px] font-bold ${i === 0 ? 'bg-ink text-bg' : 'bg-bg text-ink'}`}>
            <AI size={20} />{t(`home.a_${x}`)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** H06: every item that needs a decision. `/home/attention` */
export function AttentionPage() {
  const { t } = useTranslation();
  const now = useNow();
  const inv = useInventory();
  const list = needsAttention(inv.ix, now);
  return (
    <SubPage narrow title={t('home.needsAttention')} back="/home">
      <div className="flex max-w-[640px] flex-col gap-3">
        {inv.loaded && list.length === 0 && <Empty icon={Check} title={t('home.nothingNeedsAttention')} />}
        {list.map((a) => <AttentionCard key={a.itemId} a={a} inv={inv} now={now} />)}
      </div>
    </SubPage>
  );
}

// ---------- shopping ----------

type ToBuy = { kind: 'entry'; rec: LocalRecord<ShoppingEntry> } | { kind: 'suggest'; s: ShoppingSuggestion };

/** The list's open entries plus the suggestions not on it. */
export function useToBuy(inv: Inventory, now: number) {
  const list = useShopping();
  const open = list.filter((e) => !e.data.done);
  const sug = shoppingSuggestions(inv.ix, list.map((e) => e.data), now).filter((s) => inv.itemById.has(s.itemId));
  const reasonOf = new Map(shoppingSuggestions(inv.ix, [], now).map((s) => [s.itemId, s.reason]));
  const toBuy: ToBuy[] = [...open.map((rec) => ({ kind: 'entry' as const, rec })), ...sug.map((s) => ({ kind: 'suggest' as const, s }))];
  return { list, toBuy, bought: list.filter((e) => e.data.done && e.data.doneAt && now - e.data.doneAt < 7 * 86400_000), reasonOf };
}

/** Tick: mark bought and add a batch to the item's stock; the toast offers an expense. */
/**
 * Tick: asks how much was bought (quantity, unit, expiry, price), adds that batch to the item's stock
 * and marks the entry bought; the toast offers the expense, linked to the same batch.
 */
export function useTick(inv: Inventory): { tick: (x: ToBuy) => void; sheet: ReactNode } {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState<ToBuy | null>(null);
  const entryOf = (x: ToBuy): ShoppingEntry => (x.kind === 'entry' ? x.rec.data : {
    text: inv.itemById.get(x.s.itemId)?.data.name ?? '', itemId: x.s.itemId, qty: x.s.qty, unit: inv.itemById.get(x.s.itemId)?.data.unit ?? 'pcs', done: false, doneAt: null
  });
  const done = async (x: ToBuy, p: { qty: number; unit: string; expiresAt: number | null; price: number | null; toInventory: boolean }) => {
    setOpen(null);
    const entry = entryOf(x);
    let itemId = entry.itemId && inv.itemById.has(entry.itemId) ? entry.itemId : null;
    if (!itemId && p.toInventory) {
      itemId = newId();
      await repo.put<Item>('items', itemId, {
        name: entry.text, barcodes: [], qrLabelId: null, categoryId: null, placeId: null, unit: p.unit, lowStockAt: null, replaceEveryDays: null, lastReplacedAt: null,
        warrantyEnd: null, note: '', status: 'active', tags: [], links: []
      });
    }
    const batchId = itemId ? await addPurchase(repo, inv, itemId, { qty: p.qty, unit: p.unit, expiresAt: p.expiresAt, price: p.price, shop: '', at: Date.now(), transactionId: null }) : null;
    await repo.put<ShoppingEntry>('shoppingList', x.kind === 'entry' ? x.rec.id : newId(), { ...entry, itemId, qty: p.qty, unit: p.unit, done: true, doneAt: Date.now(), batchId });
    const q = new URLSearchParams({ note: entry.text });
    if (p.price) q.set('amount', String(p.price));
    if (batchId) q.set('batch', batchId);
    toast({ text: t('home.boughtToast', { name: entry.text }), action: { label: t('home.addExpense'), run: () => navigate(`/money/new?${q}`) } });
  };
  const sheet = open && (() => {
    const e = entryOf(open);
    const known = !!e.itemId && inv.itemById.has(e.itemId);
    return <PurchaseSheet title={e.text} qty={e.qty} unit={e.unit} askInventory={!known} onClose={() => setOpen(null)} onDone={(p) => void done(open, p)} />;
  })();
  return { tick: setOpen, sheet };
}

function Reason({ r }: { r: ShoppingReason | undefined }) {
  const { t } = useTranslation();
  if (!r) return null;
  return <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--warn)_16%,var(--card))] px-2.5 py-1 text-[13px] font-bold whitespace-nowrap text-warn">{t(`home.r_${r}`)}</span>;
}

const entryName = (x: ToBuy, inv: Inventory) => (x.kind === 'entry' ? x.rec.data.text : inv.itemById.get(x.s.itemId)?.data.name ?? '');
const entryKey = (x: ToBuy) => (x.kind === 'entry' ? x.rec.id : `s-${x.s.itemId}`);

/** Home tab: the first rows of the shopping list. */
export function ShoppingRows({ inv, now, max = 4 }: { inv: Inventory; now: number; max?: number }) {
  const { t } = useTranslation();
  const { toBuy, reasonOf } = useToBuy(inv, now);
  const { tick, sheet: tickSheet } = useTick(inv);
  if (toBuy.length === 0) return <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('home.listEmpty')}</p>;
  return (
    <>
    <Group>
      {toBuy.slice(0, max).map((x) => {
        const id = x.kind === 'entry' ? x.rec.data.itemId : x.s.itemId;
        return (
          <div key={entryKey(x)} className="flex min-h-[60px] items-center gap-3.5 border-b border-solid border-ln">
            <button type="button" aria-label={t('home.tick')} onClick={() => tick(x)} className="-my-2 -mr-2 -ml-2.5 flex size-11 items-center justify-center border-0 bg-transparent p-0 text-mut">
              <CircleSmall size={26} />
            </button>
            <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{entryName(x, inv)}</span>
            {(() => {
              const q = x.kind === 'entry' ? x.rec.data.qty : x.s.qty;
              const u = x.kind === 'entry' ? x.rec.data.unit : inv.itemById.get(x.s.itemId)?.data.unit ?? 'pcs';
              return (q !== 1 || u !== 'pcs') && <span className="tnum text-[14px] font-bold whitespace-nowrap text-mut">{`${fmtNumber(q)} ${unitLabel(t, u)}`}</span>;
            })()}
            <Reason r={id ? reasonOf.get(id) : undefined} />
          </div>
        );
      })}
    </Group>
    {tickSheet}
    </>
  );
}

const qtyOf = (x: ToBuy, inv: Inventory) => ({
  qty: x.kind === 'entry' ? x.rec.data.qty : x.s.qty,
  unit: x.kind === 'entry' ? x.rec.data.unit : inv.itemById.get(x.s.itemId)?.data.unit ?? 'pcs'
});

/** H07: to buy, bought, add, scan receipt. `/home/shopping` */
export function ShoppingPage() {
  const { t } = useTranslation();
  const now = useNow();
  const inv = useInventory();
  const { repo } = useReady();
  const { toBuy, bought, reasonOf } = useToBuy(inv, now);
  const { tick, sheet: tickSheet } = useTick(inv);
  const [text, setText] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [editing, setEditing] = useState<ToBuy | null>(null);
  const add = async () => {
    const name = text.trim();
    if (!name) return;
    const n = Number(addQty.replace(',', '.')) > 0 ? Number(addQty.replace(',', '.')) : 1;
    setAddQty('1');
    const match = inv.active.find((it) => it.data.name.toLowerCase() === name.toLowerCase());
    // Already on the list: one more.
    const listed = toBuy.find((x): x is Extract<ToBuy, { kind: 'entry' }> => x.kind === 'entry' && (x.rec.data.text.toLowerCase() === name.toLowerCase() || (!!match && x.rec.data.itemId === match.id)));
    if (listed) {
      await repo.put<ShoppingEntry>('shoppingList', listed.rec.id, { ...listed.rec.data, qty: listed.rec.data.qty + n });
      setText('');
      return;
    }
    await repo.put<ShoppingEntry>('shoppingList', newId(), { text: match?.data.name ?? name, itemId: match?.id ?? null, qty: n, unit: match?.data.unit ?? 'pcs', done: false, doneAt: null });
    setText('');
  };
  const untick = async (rec: LocalRecord<ShoppingEntry>) => {
    if (rec.data.batchId) await repo.remove('batches', rec.data.batchId);
    await repo.put<ShoppingEntry>('shoppingList', rec.id, { ...rec.data, done: false, doneAt: null, batchId: null });
  };
  const sub = (x: ToBuy) => {
    const id = x.kind === 'entry' ? x.rec.data.itemId : x.s.itemId;
    const place = id ? inv.itemById.get(id)?.data.placeId : null;
    return place ? inv.placeMap.get(place)?.name : undefined;
  };
  return (
    <SubPage narrow title={t('home.shopping')} back="/home" footer={<Button size="lg" full icon={Receipt} to="/money/scan">{t('home.scanReceipt')}</Button>}>
      <div className="max-w-[640px]">
        <form onSubmit={(e) => { e.preventDefault(); void add(); }} className="flex min-h-16 items-center gap-3 rounded-[22px] bg-(--in) px-[18px] py-2.5">
          <Plus size={22} className="shrink-0 text-mut" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('home.addToList')} aria-label={t('home.addToList')} list="inv-names" className={fieldInput} />
          <datalist id="inv-names">{inv.active.map((it) => <option key={it.id} value={it.data.name} />)}</datalist>
          {text.trim() && (
            <>
              <input inputMode="decimal" value={addQty} onChange={(e) => setAddQty(e.target.value.replace(/[^\d.,]/g, ''))} onFocus={(e) => e.target.select()} aria-label={t('home.quantity')}
                className="tnum h-11 w-14 shrink-0 rounded-full border-0 bg-card text-center text-[16px] font-bold text-ink outline-none" />
              <Button className="h-11 px-4" onClick={() => void add()}>{t('common.add')}</Button>
            </>
          )}
        </form>
        <div className="mt-7 mb-1.5"><h2 className="m-0 text-[21px] font-extrabold tracking-[-0.02em]">{t('home.toBuy')}</h2></div>
        {toBuy.length === 0 ? <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('home.listEmpty')}</p> : (
          <Group>
            {toBuy.map((x) => {
              const id = x.kind === 'entry' ? x.rec.data.itemId : x.s.itemId;
              return (
                <div key={entryKey(x)} className="flex min-h-16 items-center gap-3.5 border-b border-solid border-ln">
                  <button type="button" aria-label={t('home.tick')} onClick={() => tick(x)} className="-m-2 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0">
                    <span className="size-7 rounded-full border-2 border-solid border-[color-mix(in_srgb,var(--ink)_25%,transparent)]" />
                  </button>
                  <button type="button" onClick={() => setEditing(x)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 self-stretch border-0 bg-transparent p-0 text-left text-ink">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{entryName(x, inv)}</span>
                      {sub(x) && <span className="tnum mt-px block truncate text-[13px] text-mut">{sub(x)}</span>}
                    </span>
                    <Reason r={id ? reasonOf.get(id) : undefined} />
                  </button>
                  <button type="button" aria-label={t('home.quantity')} onClick={() => setEditing(x)}
                    className="tnum flex h-11 shrink-0 items-center rounded-full border-0 bg-card px-3.5 text-[15px] font-bold whitespace-nowrap text-ink">
                    {`${fmtNumber(qtyOf(x, inv).qty)} ${unitLabel(t, qtyOf(x, inv).unit)}`}
                  </button>
                  {x.kind === 'entry' && <button type="button" aria-label={t('common.delete')} onClick={() => void repo.remove('shoppingList', x.rec.id)} className="-mr-2 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0 text-mut"><X size={18} /></button>}
                </div>
              );
            })}
          </Group>
        )}
        {bought.length > 0 && (
          <>
            <div className="mt-7 mb-1.5"><h2 className="m-0 text-[21px] font-extrabold tracking-[-0.02em]">{t('home.bought_')}</h2></div>
            <Group>
              {bought.map((e) => (
                <div key={e.id} className="flex min-h-[58px] items-center gap-3.5 border-b border-solid border-ln">
                  <button type="button" aria-label={t('home.untick')} onClick={() => void untick(e)} className="-m-2 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0">
                    <span className="flex size-7 items-center justify-center rounded-full bg-acc text-onacc"><Check size={16} /></span>
                  </button>
                  <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-mut line-through">{e.data.text}</span>
                  <span className="tnum text-[14px] font-bold whitespace-nowrap text-mut">{`${fmtNumber(e.data.qty)} ${unitLabel(t, e.data.unit)}`}</span>
                </div>
              ))}
            </Group>
          </>
        )}
      </div>
      {editing && <QtySheet x={editing} inv={inv} onClose={() => setEditing(null)} />}
      {tickSheet}
    </SubPage>
  );
}

const UNITS = ['pcs', 'kg', 'L', 'pack'];

/** How many to buy, and in which unit. Editing a suggestion puts it on the list. */
function QtySheet({ x, inv, onClose }: { x: ToBuy; inv: Inventory; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const item = inv.itemById.get(x.kind === 'entry' ? x.rec.data.itemId ?? '' : x.s.itemId);
  const [qty, setQty] = useState(String(x.kind === 'entry' ? x.rec.data.qty : x.s.qty));
  const [unit, setUnit] = useState(x.kind === 'entry' ? x.rec.data.unit : item?.data.unit ?? 'pcs');
  const n = Number(qty.replace(',', '.')) || 0;
  const step = unit === 'kg' || unit === 'L' ? 0.5 : 1;
  const save = async () => {
    if (n <= 0) return;
    if (x.kind === 'entry') await repo.put<ShoppingEntry>('shoppingList', x.rec.id, { ...x.rec.data, qty: n, unit });
    else await repo.put<ShoppingEntry>('shoppingList', newId(), { text: item?.data.name ?? '', itemId: x.s.itemId, qty: n, unit, done: false, doneAt: null });
    onClose();
  };
  return (
    <Sheet onClose={onClose} label={t('home.quantity')}>
      <SheetHeader title={entryName(x, inv)} onClose={onClose} />
      <div className="flex items-center gap-3">
        <IconButton icon={Minus} label={t('home.less')} onClick={() => setQty(String(Math.max(step, n - step)))} />
        <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} aria-label={t('home.quantity')}
          className="tnum h-14 min-w-0 flex-1 rounded-full border-0 bg-bg text-center text-[26px] font-extrabold text-ink outline-none" />
        <IconButton icon={Plus} label={t('home.more')} onClick={() => setQty(String(n + step))} />
      </div>
      <ChipRow wrap>{UNITS.map((u) => <Chip key={u} small on={unit === u} onClick={() => setUnit(u)}>{t(`home.u_${u}`)}</Chip>)}</ChipRow>
      <Button size="lg" full icon={Check} disabled={n <= 0} onClick={() => void save()}>{t('common.done')}</Button>
    </Sheet>
  );
}
