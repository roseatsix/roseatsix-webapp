import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Bell, CalendarCheck, Check, Fullscreen, History, ImagePlus, Layers, MapPin, Minus, PenLine, Plus, Printer, QrCode, RefreshCw, Search, ShieldCheck,
  ShoppingCart, Tags, Trash2, X
} from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, fieldInput, Group, IconButton, Row, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import {
  daysUntil, findByCode, fmtBarcode, isLow, itemPlaces, newLabelId, nextExpiry, normBarcode, placeAndChildren, replaceDueAt, stockOf, usageChart,
  type Batch, type Item, type ShoppingEntry, type UsageLog
} from '../../domain/inventory';
import { useFiles } from '../../files/FilesProvider';
import { Photo, usePhotoInput } from '../../files/PhotoPicker';
import { commitFiles, type NewFile } from '../../files/store';
import { fmtDate, fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { toDateInput, fromInputs } from '../capture/inputs';
import { useInventory, useShopping, type Inventory } from './data';
import { ITEM_ICON_CHOICES, homeIcon } from './icons';
import { printLabel } from './labels';
import { ExpiryBadge, ItemRow, itemIcon, unitLabel, useExpiryLabel } from './parts';
import { PlacePicker } from './PlacePages';
import { LinkedSection } from '../search/links';

const UNITS = ['pcs', 'kg', 'L', 'pack'];
const REPLACE = [null, 30, 90, 180, 365];
type Filter = 'expiring' | 'low' | 'unplaced' | null;

// ---------- H05 / HD1: inventory list ----------

export function InventoryList() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const now = useNow();
  const navigate = useNavigate();
  const inv = useInventory();
  const [params, setParams] = useSearchParams();
  const place = params.get('place');
  const filter = (params.get('f') as Filter) ?? null;
  const selected = params.get('item');
  const [q, setQ] = useState('');
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const top = inv.places.filter((p) => !p.data.parentId);
  const inPlace = place ? placeAndChildren(place, inv.placeMap) : null;
  const rows = inv.active.filter((it) => {
    const bs = (inv.batchesOf.get(it.id) ?? []).map((b) => b.data).filter((b) => b.qty > 0);
    const ps = itemPlaces(it.data, bs);
    if (inPlace && !ps.some((p) => inPlace.has(p))) return false;
    if (q && !`${it.data.name} ${it.data.barcodes.join(' ')}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === 'expiring') { const e = nextExpiry(bs); return e !== null && daysUntil(e, now) <= 30; }
    if (filter === 'low') return isLow(it.data, stockOf(bs)) || stockOf(bs) === 0;
    if (filter === 'unplaced') return ps.length === 0;
    return true;
  });
  // Group by the place path of the first place.
  const groups = new Map<string, LocalRecord<Item>[]>();
  for (const it of rows) {
    const p = itemPlaces(it.data, (inv.batchesOf.get(it.id) ?? []).map((b) => b.data))[0] ?? '';
    groups.set(p, [...(groups.get(p) ?? []), it]);
  }
  const ordered = [...groups].sort(([a], [b]) => (a ? placeLabel(inv, a) : '￿').localeCompare(b ? placeLabel(inv, b) : '￿'));
  // USB barcode readers type the code and press Enter.
  const onEnter = () => {
    const hit = findByCode(q, inv.items, inv.places);
    if (hit?.kind === 'item') { setQ(''); wide ? set('item', hit.id) : navigate(`/home/items/${hit.id}`); }
    else if (hit?.kind === 'place') { setQ(''); navigate(`/home/places/${hit.id}`); }
    else if (/^\d{8,14}$/.test(normBarcode(q))) navigate(`/home/items/new?code=${normBarcode(q)}`);
  };

  const chips = (
    <>
      <ChipRow>
        <Chip on={!place} onClick={() => set('place', null)}>{t('home.all')}</Chip>
        {top.map((p) => <Chip key={p.id} on={place === p.id} onClick={() => set('place', p.id)}>{p.data.name}</Chip>)}
      </ChipRow>
      <div className="h-3.5" />
      <ChipRow>
        {(['expiring', 'low', 'unplaced'] as const).map((f) => <Chip key={f} small on={filter === f} onClick={() => set('f', filter === f ? null : f)}>{t(`home.f_${f}`)}</Chip>)}
      </ChipRow>
    </>
  );
  const search = (
    <label className="flex h-[52px] items-center gap-3 rounded-full bg-(--in) px-5">
      <Search size={20} className="shrink-0 text-mut" />
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter()} placeholder={t('home.searchItems')} aria-label={t('home.searchItems')}
        className={`${fieldInput} text-[16px]`} />
    </label>
  );
  const empty = rows.length === 0 && <p className="m-0 py-4 text-[15px] font-bold text-mut">{t('home.noItems')}</p>;

  if (wide) {
    const sel = selected ? inv.itemById.get(selected) : undefined;
    return (
      <SubPage title={t('nav.home')} back="/home" actions={<IconButton icon={Plus} label={t('home.newItem')} to="/home/items/new" />}>
        <div className="mb-[18px] flex flex-wrap items-center gap-3">
          <div className="w-[320px]">{search}</div>
          <div className="min-w-0 flex-1">{chips}</div>
        </div>
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-8">
          <div className="rounded-[30px] bg-card px-3 py-3.5">
            {empty && <div className="px-[18px]">{empty}</div>}
            {ordered.map(([p, list]) => list.map((it) => {
              const bs = (inv.batchesOf.get(it.id) ?? []).map((b) => b.data);
              const on = it.id === selected;
              const I = itemIcon(it.data, it.data.categoryId ? inv.catById.get(it.data.categoryId) : undefined);
              const exp = nextExpiry(bs);
              return (
                <button key={it.id} type="button" aria-pressed={on} onClick={() => set('item', it.id)}
                  className={`flex min-h-[60px] w-full items-center gap-3.5 border-0 px-[18px] text-left text-ink ${on ? 'rounded-[18px] bg-[color-mix(in_srgb,var(--acc)_12%,var(--card))] shadow-[inset_0_0_0_2px_var(--acc)]' : 'border-b border-solid border-ln bg-transparent'}`}>
                  <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
                  <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{it.data.name}</span>
                  <span className="w-[180px] truncate text-[15px] text-mut">{p ? inv.placeMap.get(p)?.name : ''}</span>
                  <span className="tnum w-[70px] text-right text-[15px] font-bold">{fmtNumber(stockOf(bs))}</span>
                  <span className="w-[100px] text-right">{exp !== null && <ExpiryBadge at={exp} now={now} />}</span>
                </button>
              );
            }))}
          </div>
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">
            {sel ? <ItemBody rec={sel} inv={inv} /> : <p className="m-0 text-[15px] font-bold text-mut">{t('home.pickItem')}</p>}
          </div>
        </div>
      </SubPage>
    );
  }
  return (
    <SubPage title={t('nav.home')} back="/home" actions={<IconButton icon={Plus} label={t('home.newItem')} to="/home/items/new" />}>
      {search}
      <div className="h-4" />
      {chips}
      {empty}
      {ordered.map(([p, list]) => (
        <div key={p || '-'}>
          <SectionTitle title={p ? placeLabel(inv, p) : t('home.unplaced')} />
          <Group>{list.map((it) => <ItemRow key={it.id} rec={it} inv={inv} now={now} to={`/home/items/${it.id}`} />)}</Group>
        </div>
      ))}
    </SubPage>
  );
}

const placeLabel = (inv: Inventory, id: string) => {
  const names: string[] = [];
  let cur: string | null = id;
  while (cur && inv.placeMap.has(cur) && names.length < 8) { names.unshift(inv.placeMap.get(cur)!.name); cur = inv.placeMap.get(cur)!.parentId; }
  return names.join(' · ');
};

// ---------- H02: item detail ----------

export function ItemDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const wide = useIsDesktop();
  const inv = useInventory();
  const navigate = useNavigate();
  const { repo } = useReady();
  const [del, setDel] = useState(false);
  const { search } = useLocation();
  if (wide && id) return <Navigate to={`/home/items?item=${id}${search.includes('add=1') ? '&add=1' : ''}`} replace />;
  if (!inv.loaded) return null;
  const rec = id ? inv.itemById.get(id) : undefined;
  if (!rec) return <SubPage title={t('home.item')} back="/home/items"><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  return (
    <SubPage title={t('home.item')} back="/home/items"
      actions={<>
        <IconButton icon={PenLine} label={t('common.edit')} to={`/home/items/${rec.id}/edit`} />
        <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setDel(true)} />
      </>}>
      <ItemBody rec={rec} inv={inv} />
      {del && <ConfirmDialog title={t('home.deleteQ')} confirm={t('common.delete')} onClose={() => setDel(false)}
        onConfirm={() => {
          setDel(false);
          void (async () => {
            for (const b of inv.batchesOf.get(rec.id) ?? []) await repo.remove('batches', b.id);
            await repo.remove('items', rec.id);
            navigate('/home/items', { replace: true });
          })();
        }} />}
    </SubPage>
  );
}

/** Item header, stock, batches, use chart and details (H02, and the desktop pane). */
export function ItemBody({ rec, inv }: { rec: LocalRecord<Item>; inv: Inventory }) {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const { repo } = useReady();
  const toast = useToast();
  const shopping = useShopping();
  const expiryLabel = useExpiryLabel();
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState<{ kind: 'batch'; id: string | null } | null>(() => (params.get('add') ? { kind: 'batch', id: null } : null));
  useEffect(() => {
    if (!params.get('add')) return;
    const p = new URLSearchParams(params);
    p.delete('add');
    setParams(p, { replace: true });
  }, [params, setParams]);
  const it = rec.data;
  const batches = (inv.batchesOf.get(rec.id) ?? []).filter((b) => b.data.qty > 0).sort((a, b) => (a.data.expiresAt ?? Infinity) - (b.data.expiresAt ?? Infinity));
  const stock = stockOf(batches.map((b) => b.data));
  const exp = nextExpiry(batches.map((b) => b.data));
  const uses = (inv.usesOf.get(rec.id) ?? []).map((u) => u.data);
  const chart = usageChart(uses, now);
  const max = Math.max(1, ...chart.perDay);
  const cat = it.categoryId ? inv.catById.get(it.categoryId) : undefined;
  const I = itemIcon(it, cat);
  const places = itemPlaces(it, batches.map((b) => b.data));
  const due = replaceDueAt(it, rec.createdAt);
  const onList = shopping.some((e) => !e.data.done && e.data.itemId === rec.id);
  const unit = unitLabel(t, it.unit);

  const used = async () => {
    const b = batches[0];
    if (!b) return;
    const q = Math.min(1, b.data.qty);
    await repo.put<Batch>('batches', b.id, { ...b.data, qty: Math.max(0, b.data.qty - q) });
    await repo.put<UsageLog>('usageLogs', newId(), { itemId: rec.id, batchId: b.id, usedAt: Date.now(), qty: q });
    toast({ text: t('home.usedLogged') });
  };
  const buy = async () => {
    if (onList) return;
    await repo.put<ShoppingEntry>('shoppingList', newId(), { text: it.name, itemId: rec.id, qty: Math.max(1, (it.lowStockAt ?? 1) - stock), unit: it.unit, done: false, doneAt: null });
    toast({ text: t('home.addedToList') });
  };
  const replaced = async () => {
    await repo.put<Item>('items', rec.id, { ...it, lastReplacedAt: Date.now(), history: [...(it.history ?? []), { action: 'replace', at: Date.now(), reason: '' }] });
    toast({ text: t('home.replacedToast') });
  };

  return (
    <div className={wide ? '' : 'max-w-[640px]'}>
      <div className="flex items-center gap-4">
        {it.attachments?.[0] ? <Photo att={it.attachments[0]} className="size-[72px] shrink-0 rounded-[24px]" /> : (
          <span className="flex size-[72px] shrink-0 items-center justify-center rounded-[24px] bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><I size={30} /></span>
        )}
        <div className="min-w-0">
          <div className="text-[24px] font-extrabold tracking-[-0.03em]">{it.name}</div>
          <div className="mt-[3px] text-[14px] text-mut">{places.map((p) => placeLabel(inv, p)).join(', ') || t('home.unplaced')}</div>
        </div>
        {wide && <span className="flex-1" />}
        {wide && <IconButton icon={PenLine} label={t('common.edit')} to={`/home/items/${rec.id}/edit`} />}
      </div>
      <div className="mt-[18px] flex gap-2.5">
        <div className="flex-1 rounded-[22px] bg-(--in) p-4">
          <div className={`tnum text-[34px] leading-[1.05] font-extrabold tracking-[-0.035em] whitespace-nowrap ${isLow(it, stock) ? 'text-warn' : ''}`}>{fmtNumber(stock)}</div>
          <div className="mt-1 text-[14px] font-semibold text-mut">{it.unit === 'pcs' ? t('home.inStock') : `${unit} · ${t('home.inStock')}`}</div>
        </div>
        <div className="flex-1 rounded-[22px] bg-(--in) p-4">
          <div className="tnum text-[34px] leading-[1.05] font-extrabold tracking-[-0.035em] whitespace-nowrap">{exp !== null ? expiryLabel(exp, now) : '–'}</div>
          <div className="mt-1 text-[14px] font-semibold text-mut">{t('home.nextExpiry')}</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2.5">
        <Button icon={Minus} className="flex-1" disabled={stock <= 0} onClick={() => void used()}>{t('home.usedToday')}</Button>
        <Button variant="soft" icon={onList ? Check : ShoppingCart} className="flex-1" onClick={() => void buy()}>{t(onList ? 'home.onList' : 'home.buy')}</Button>
      </div>

      <SectionTitle title={t('home.batches')} action={<IconButton icon={Plus} label={t('home.addBatch')} className="-my-2 text-acc" onClick={() => setSheet({ kind: 'batch', id: null })} />} />
      {batches.length === 0 ? <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('home.outOfStock')}</p> : (
        <Group>
          {batches.map((b) => {
            const sub = [b.data.purchasedAt ? t('home.bought', { date: fmtDate(b.data.purchasedAt, { day: 'numeric', month: 'short' }) }) : '', b.data.shop, b.data.placeId && places.length > 1 ? inv.placeMap.get(b.data.placeId)?.name : ''].filter(Boolean).join(' · ');
            return (
              <Row key={b.id} icon={Layers} title={`${fmtNumber(b.data.qty)} ${unit}`} sub={sub} onClick={() => setSheet({ kind: 'batch', id: b.id })}
                value={b.data.expiresAt !== null ? <ExpiryBadge at={b.data.expiresAt} now={now} withDate /> : undefined} />
            );
          })}
        </Group>
      )}

      <SectionTitle title={t('home.usedLast30')} action={<span className="tnum text-[15px] font-bold text-mut">{`${fmtNumber(chart.total)} ${unit}`}</span>} />
      <section className="rounded-[26px] bg-(--in) p-[18px]">
        <div className="flex h-[84px] items-end gap-[3px]" role="img" aria-label={t('home.usedLast30')}>
          {chart.perDay.map((n, i) => <span key={i} className="flex-1 rounded-[4px]" style={{ height: n ? Math.max(8, (n / max) * 84) : 4, background: n ? 'var(--acc)' : 'color-mix(in srgb, var(--ink) 12%, transparent)' }} />)}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] font-semibold text-mut">
          <span>{fmtDate(now - 29 * 86400_000, { day: 'numeric', month: 'short' })}</span>
          <span>{t('common.today')}</span>
        </div>
      </section>

      <SectionTitle title={t('money.details')} />
      <Group>
        <Row tall={false} icon={MapPin} title={t('home.place')} value={it.placeId ? placeLabel(inv, it.placeId) : t('common.none')} valueTone={it.placeId ? 'ink' : 'mut'} to={it.placeId ? `/home/places/${it.placeId}` : undefined} chevron={!!it.placeId} />
        {cat && <Row tall={false} icon={Tags} title={t('home.category')} value={cat.name} />}
        {it.barcodes.filter((c) => !c.includes('/q/')).map((c) => <Row key={c} tall={false} icon={Fullscreen} title={t('home.barcode')} value={fmtBarcode(c)} />)}
        <Row tall={false} icon={Bell} title={t('home.keepAtLeast')} value={it.lowStockAt !== null ? `${fmtNumber(it.lowStockAt)} ${unit}` : t('common.none')} valueTone={it.lowStockAt !== null ? 'ink' : 'mut'} to={`/home/items/${rec.id}/edit`} chevron />
        {it.replaceEveryDays && (
          <Row tall={false} icon={RefreshCw} title={t('home.replaceEvery', { count: it.replaceEveryDays })}
            sub={due !== null ? t('home.dueOn', { date: fmtDate(due, { day: 'numeric', month: 'short', year: 'numeric' }) }) : undefined}
            right={<Button variant="soft" className="h-11 bg-card px-4" onClick={() => void replaced()}>{t('home.replaced')}</Button>} />
        )}
        {it.warrantyEnd !== null && <Row tall={false} icon={ShieldCheck} title={t('home.warranty')} value={fmtDate(it.warrantyEnd, { day: 'numeric', month: 'short', year: 'numeric' })} />}
        <Row tall={false} icon={QrCode} title={t('home.qrLabel')} value={t('home.print')} chevron onClick={() => void printItemLabel(rec, inv, repo, t)} />
      </Group>
      {it.note && (
        <>
          <SectionTitle title={t('capture.note')} />
          <div className="rounded-[22px] bg-(--in) px-4 py-3.5 text-[16px] font-semibold whitespace-pre-wrap">{it.note}</div>
        </>
      )}
      {!!it.history?.length && (
        <>
          <SectionTitle title={t('home.history')} />
          <Group>{[...it.history].reverse().slice(0, 10).map((h, i) => <Row key={i} tall={false} icon={History} title={t(`home.a_${h.action}`)} sub={h.reason} value={fmtDate(h.at, { day: 'numeric', month: 'short', year: 'numeric' })} />)}</Group>
        </>
      )}

      <LinkedSection collection="items" id={rec.id} own={rec.data.links ?? []} onChange={(links) => void repo.put<Item>('items', rec.id, { ...rec.data, links })} />
      {sheet?.kind === 'batch' && <BatchSheet item={rec} inv={inv} batch={sheet.id ? batches.find((b) => b.id === sheet.id) ?? null : null} onClose={() => setSheet(null)} />}
    </div>
  );
}

async function printItemLabel(rec: LocalRecord<Item>, inv: Inventory, repo: ReturnType<typeof useReady>['repo'], t: (k: string) => string) {
  let label = rec.data.qrLabelId;
  if (!label) {
    label = newLabelId();
    await repo.put<Item>('items', rec.id, { ...rec.data, qrLabelId: label });
  }
  await printLabel({ id: label, title: rec.data.name, sub: rec.data.placeId ? placeLabel(inv, rec.data.placeId) : '' }, t);
}

/** Add or edit one batch: quantity, expiry, opened, place, price and shop; "Used up" removes it. */
function BatchSheet({ item, inv, batch, onClose }: { item: LocalRecord<Item>; inv: Inventory; batch: LocalRecord<Batch> | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const b = batch?.data;
  const [qty, setQty] = useState(b ? String(b.qty) : '1');
  const [expires, setExpires] = useState(b?.expiresAt ? toDateInput(b.expiresAt) : '');
  const [opened, setOpened] = useState(b?.openedAt ? toDateInput(b.openedAt) : '');
  const [placeId, setPlaceId] = useState<string | null>(b?.placeId ?? item.data.placeId);
  const [shop, setShop] = useState(b?.shop ?? '');
  const [pick, setPick] = useState(false);
  const n = Number(qty.replace(',', '.')) || 0;
  const save = async () => {
    const data: Batch = {
      ...(b ?? { itemId: item.id, purchasedAt: Date.now(), price: null, transactionId: null }),
      qty: n, placeId, shop: shop.trim(), expiresAt: expires ? fromInputs(expires, '09:00') : null, openedAt: opened ? fromInputs(opened, '09:00') : null
    } as Batch;
    if (n <= 0 && batch) await repo.remove('batches', batch.id);
    else if (n > 0) await repo.put<Batch>('batches', batch?.id ?? newId(), data);
    onClose();
  };
  const line = 'flex min-h-14 items-center gap-3 rounded-[22px] bg-bg px-5';
  const input = 'tnum min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[17px] font-bold text-ink outline-none';
  return (
    <Sheet onClose={onClose} label={t('home.batch')}>
      <SheetHeader title={t(batch ? 'home.batch' : 'home.addBatch')} onClose={onClose} />
      <div className="flex items-center gap-3">
        <IconButton icon={Minus} label={t('home.less')} onClick={() => setQty(String(Math.max(0, n - 1)))} />
        <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} aria-label={t('home.quantity')}
          className="tnum h-14 min-w-0 flex-1 rounded-full border-0 bg-bg text-center text-[26px] font-extrabold text-ink outline-none" />
        <IconButton icon={Plus} label={t('home.more')} onClick={() => setQty(String(n + 1))} />
        <span className="w-12 text-[15px] font-bold text-mut">{unitLabel(t, item.data.unit)}</span>
      </div>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('home.expires')}</span><input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={input} /></label>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('home.opened')}</span><input type="date" value={opened} onChange={(e) => setOpened(e.target.value)} className={input} /></label>
      <button type="button" onClick={() => setPick(true)} className={`${line} border-0 text-left text-ink`}>
        <span className="flex-1 text-[16px] font-semibold">{t('home.place')}</span>
        <span className="truncate text-[15px] font-bold">{placeId ? placeLabel(inv, placeId) : t('common.none')}</span>
      </button>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('home.shop')}</span><input value={shop} onChange={(e) => setShop(e.target.value)} className={input} /></label>
      <div className="flex gap-2.5">
        {batch && <Button variant="danger" icon={X} onClick={() => { void repo.remove('batches', batch.id).then(onClose); }}>{t('home.usedUp')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} onClick={() => void save()}>{t('common.done')}</Button>
      </div>
      {pick && <PlacePicker inv={inv} value={placeId} onPick={(p) => { setPlaceId(p); setPick(false); }} onClose={() => setPick(false)} />}
    </Sheet>
  );
}

// ---------- H03: new / edit item ----------

interface Draft {
  name: string;
  placeId: string | null;
  categoryId: string | null;
  icon: string | undefined;
  qty: string;
  unit: string;
  expires: string;
  lowStockAt: string;
  replaceEveryDays: number | null;
  warrantyEnd: string;
  barcode: string;
  note: string;
  photos: (NewFile | NonNullable<Item['attachments']>[number])[];
  label: boolean;
}

/** H03: `/home/items/new` (optionally `?code=`, `?place=`, `?name=`), `/home/items/:id/edit`. */
export function ItemForm() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const inv = useInventory();
  const [base, setBase] = useState<LocalRecord<Item> | null>(null);
  const [d, setD] = useState<Draft>(() => ({
    name: params.get('name') ?? '', placeId: params.get('place'), categoryId: null, icon: undefined, qty: '1', unit: 'pcs', expires: '', lowStockAt: '', replaceEveryDays: null,
    warrantyEnd: '', barcode: params.get('code') ?? '', note: '', photos: [], label: false
  }));
  const [sheet, setSheet] = useState<'place' | 'category' | 'icon' | 'replace' | 'more' | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setD((c) => ({ ...c, ...p }));
  const photo = usePhotoInput((ps) => set({ photos: [...d.photos, ...ps].slice(0, 1) }), false);
  const loaded = useRef(false);

  useEffect(() => {
    if (!id || loaded.current || !inv.loaded) return;
    const r = inv.itemById.get(id);
    if (!r) return;
    loaded.current = true;
    setBase(r);
    const x = r.data;
    setD({
      name: x.name, placeId: x.placeId, categoryId: x.categoryId, icon: x.icon, qty: '', unit: x.unit, expires: '', lowStockAt: x.lowStockAt !== null ? String(x.lowStockAt) : '',
      replaceEveryDays: x.replaceEveryDays, warrantyEnd: x.warrantyEnd ? toDateInput(x.warrantyEnd) : '', barcode: x.barcodes.filter((c) => !c.includes('/q/')).join(', '),
      note: x.note, photos: x.attachments ?? [], label: !!x.qrLabelId
    });
  }, [id, inv]);

  // Name from Open Food Facts / Open Products Facts for an unknown barcode (sends only the code).
  const [lookedUp, setLookedUp] = useState(false);
  useEffect(() => {
    const code = params.get('code');
    if (id || !code || lookedUp || !navigator.onLine) return;
    setLookedUp(true);
    void lookupBarcode(code).then((name) => { if (name) setD((c) => (c.name ? c : { ...c, name })); });
  }, [id, params, lookedUp]);

  const cat = d.categoryId ? inv.catById.get(d.categoryId) : undefined;
  const Icon = homeIcon(d.icon ?? cat?.icon);
  const ok = d.name.trim().length > 0;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const itemId = id ?? newId();
      const attachments = await commitFiles({ db, key, uid }, d.photos, base?.data.attachments);
      const codes = d.barcode.split(/[,;\n]/).map(normBarcode).filter(Boolean);
      const item: Item = {
        ...(base?.data ?? { tags: [], links: [], status: 'active' as const, lastReplacedAt: null, qrLabelId: null }),
        name: d.name.trim(), placeId: d.placeId, categoryId: d.categoryId, icon: d.icon, unit: d.unit,
        lowStockAt: d.lowStockAt ? Number(d.lowStockAt) : null, replaceEveryDays: d.replaceEveryDays,
        warrantyEnd: d.warrantyEnd ? fromInputs(d.warrantyEnd, '09:00') : null, barcodes: codes, note: d.note,
        qrLabelId: base?.data.qrLabelId ?? (d.label ? newLabelId() : null),
        ...(attachments.length ? { attachments } : { attachments: undefined })
      };
      await repo.put<Item>('items', itemId, item);
      const n = Number(d.qty.replace(',', '.')) || 0;
      if (!id && n > 0)
        await repo.put<Batch>('batches', newId(), { itemId, qty: n, placeId: d.placeId, purchasedAt: Date.now(), expiresAt: d.expires ? fromInputs(d.expires, '09:00') : null, openedAt: null, price: null, shop: '', transactionId: null });
      if (d.photos.some((p) => 'bytes' in p)) files.saved();
      toast({ text: t('capture.saved') });
      if (d.label && !base?.data.qrLabelId) await printLabel({ id: item.qrLabelId!, title: item.name, sub: d.placeId ? placeLabel(inv, d.placeId) : '' }, t);
      navigate(`/home/items/${itemId}`, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const box = 'flex min-h-16 items-center gap-3 rounded-[22px] bg-(--in) px-[18px] py-2.5';
  return (
    <SubPage narrow title={t(id ? 'home.editItem' : 'home.newItem')} back={id ? `/home/items/${id}` : '/home'}
      footer={<Button size="lg" full icon={Check} disabled={!ok || busy} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[640px]">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => (d.photos.length ? set({ photos: [] }) : photo.open())} aria-label={t('home.photo')}
            className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[22px] border-0 bg-(--in) p-0 text-acc">
            {d.photos[0] ? <Photo att={d.photos[0]} className="size-full" /> : <ImagePlus size={24} />}
          </button>
          <label className={`${box} flex-1`}>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-mut">{t('home.name')}</span>
              <input value={d.name} onChange={(e) => set({ name: e.target.value })} autoFocus={!id && !d.name} className={`${fieldInput} mt-0.5 leading-[1.35]`} />
            </span>
          </label>
        </div>
        {photo.input}
        <div className="h-2.5" />
        <button type="button" onClick={() => setSheet('place')} className={`${box} w-full border-0 text-left text-ink`}>
          <MapPin size={22} className="shrink-0 text-mut" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-mut">{t('home.place')}</span>
            <span className="block truncate text-[17px] leading-[1.35] font-semibold">{d.placeId ? placeLabel(inv, d.placeId) : <span className="text-mut">{t('common.none')}</span>}</span>
          </span>
        </button>

        {!id && (
          <>
            <SectionTitle title={t('home.quantity')} />
            <div className="flex items-center gap-2.5">
              <label className={`${box} w-28 shrink-0`}>
                <input inputMode="decimal" value={d.qty} onChange={(e) => set({ qty: e.target.value.replace(/[^\d.,]/g, '') })} aria-label={t('home.quantity')}
                  className="tnum w-full border-0 bg-transparent p-0 text-[26px] leading-[1.35] font-extrabold text-ink outline-none" />
              </label>
              <ChipRow wrap>{UNITS.map((u) => <Chip key={u} small on={d.unit === u} onClick={() => set({ unit: u })}>{t(`home.u_${u}`)}</Chip>)}</ChipRow>
            </div>
            <SectionTitle title={t('home.expiry')} />
            <Group>
              <label className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln">
                <span className="flex w-[26px] justify-center text-acc"><CalendarCheck size={22} /></span>
                <span className="flex-1 text-[16px] font-semibold">{t('home.expires')}</span>
                <input type="date" value={d.expires} onChange={(e) => set({ expires: e.target.value })} aria-label={t('home.expires')}
                  className="tnum border-0 bg-transparent p-0 text-right text-[15px] font-bold text-ink outline-none" />
              </label>
              <Row tall={false} icon={Bell} title={t('home.remind')} value={t('home.remindDays')} />
            </Group>
          </>
        )}
        {id && <div className="h-2.5" />}
        {id && <Row tall={false} icon={Bell} title={t('home.unit')} right={<ChipRow>{UNITS.map((u) => <Chip key={u} small on={d.unit === u} onClick={() => set({ unit: u })}>{t(`home.u_${u}`)}</Chip>)}</ChipRow>} />}

        <SectionTitle title={t('money.details')} />
        <Group>
          <Row tall={false} icon={Tags} title={t('home.category')} value={cat?.name ?? t('common.none')} valueTone={cat ? 'ink' : 'mut'} chevron onClick={() => setSheet('category')} />
          <Row tall={false} icon={Icon} title={t('home.icon')} chevron onClick={() => setSheet('icon')} />
          <label className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln">
            <span className="flex w-[26px] justify-center text-acc"><Bell size={22} /></span>
            <span className="flex-1 text-[16px] font-semibold">{t('home.keepAtLeast')}</span>
            <input inputMode="numeric" value={d.lowStockAt} placeholder="–" onChange={(e) => set({ lowStockAt: e.target.value.replace(/\D/g, '') })} aria-label={t('home.keepAtLeast')}
              className="tnum w-16 border-0 bg-transparent p-0 text-right text-[15px] font-bold text-ink outline-none" />
            <span className="text-[15px] font-bold text-mut">{unitLabel(t, d.unit)}</span>
          </label>
          <Row tall={false} icon={RefreshCw} title={t('home.replaceEveryLabel')} value={d.replaceEveryDays ? t('home.everyDays', { count: d.replaceEveryDays }) : t('common.none')} valueTone={d.replaceEveryDays ? 'ink' : 'mut'} chevron onClick={() => setSheet('replace')} />
          <label className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln">
            <span className="flex w-[26px] justify-center text-acc"><ShieldCheck size={22} /></span>
            <span className="flex-1 text-[16px] font-semibold">{t('home.warranty')}</span>
            <input type="date" value={d.warrantyEnd} onChange={(e) => set({ warrantyEnd: e.target.value })} aria-label={t('home.warranty')} className="tnum border-0 bg-transparent p-0 text-right text-[16px] font-bold text-ink outline-none" />
          </label>
          <label className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln">
            <span className="flex w-[26px] justify-center text-acc"><Fullscreen size={22} /></span>
            <span className="flex-1 text-[16px] font-semibold">{t('home.barcode')}</span>
            <input inputMode="numeric" value={d.barcode} placeholder="–" onChange={(e) => set({ barcode: e.target.value })} aria-label={t('home.barcode')} className="tnum w-44 border-0 bg-transparent p-0 text-right text-[16px] font-bold text-ink outline-none" />
          </label>
        </Group>

        <SectionTitle title={t('home.label')} />
        <div className="flex items-center gap-3.5 rounded-[26px] bg-(--in) p-4">
          <div className="flex size-[84px] shrink-0 items-center justify-center rounded-[14px] bg-white text-[#222]"><QrCode size={68} /></div>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold">{t('home.qrLabel')}</div>
            <div className="mt-0.5 text-[14px] text-mut">{t(base?.data.qrLabelId ? 'home.labelExists' : 'home.labelWhenSaved')}</div>
          </div>
          {base?.data.qrLabelId ? <Button variant="soft" icon={Printer} className="h-11 bg-card px-4" onClick={() => void printItemLabel(base, inv, repo, t)}>{t('home.print')}</Button>
            : <Button variant={d.label ? 'primary' : 'soft'} icon={d.label ? Check : Printer} className={`h-11 px-4 ${d.label ? '' : 'bg-card'}`} onClick={() => set({ label: !d.label })}>{t('home.print')}</Button>}
        </div>

        <SectionTitle title={t('capture.note')} />
        <div className="rounded-[22px] bg-(--in) p-4">
          <textarea rows={2} value={d.note} onChange={(e) => set({ note: e.target.value })} aria-label={t('capture.note')} placeholder={t('money.addNote')}
            className={`${fieldInput} field-sizing-content block min-h-6 w-full resize-none leading-[1.35]`} />
        </div>
      </div>

      {sheet === 'place' && <PlacePicker inv={inv} value={d.placeId} onPick={(p) => { set({ placeId: p }); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'category' && (
        <Sheet onClose={() => setSheet(null)} label={t('home.category')}>
          <SheetHeader title={t('home.category')} onClose={() => setSheet(null)} />
          <ChipRow wrap>
            {inv.cats.map((c) => { const CI = homeIcon(c.data.icon); return <Chip key={c.id} icon={CI} on={d.categoryId === c.id} onClick={() => { set({ categoryId: c.id }); setSheet(null); }}>{c.data.name}</Chip>; })}
          </ChipRow>
        </Sheet>
      )}
      {sheet === 'icon' && (
        <Sheet onClose={() => setSheet(null)} label={t('home.icon')}>
          <SheetHeader title={t('home.icon')} onClose={() => setSheet(null)} />
          <div className="grid grid-cols-6 gap-2">
            {ITEM_ICON_CHOICES.map((n) => { const II = homeIcon(n); const on = (d.icon ?? cat?.icon) === n; return (
              <button key={n} type="button" aria-pressed={on} aria-label={n} onClick={() => { set({ icon: n }); setSheet(null); }}
                className={`flex aspect-square items-center justify-center rounded-[16px] border-0 ${on ? 'bg-acc text-onacc' : 'bg-bg text-ink'}`}><II size={22} /></button>
            ); })}
          </div>
        </Sheet>
      )}
      {sheet === 'replace' && (
        <Sheet onClose={() => setSheet(null)} label={t('home.replaceEveryLabel')}>
          <SheetHeader title={t('home.replaceEveryLabel')} onClose={() => setSheet(null)} />
          <ChipRow wrap>{REPLACE.map((r) => <Chip key={String(r)} on={d.replaceEveryDays === r} onClick={() => { set({ replaceEveryDays: r }); setSheet(null); }}>{r ? t('home.everyDays', { count: r }) : t('common.none')}</Chip>)}</ChipRow>
        </Sheet>
      )}
    </SubPage>
  );
}

/** Product name for a barcode from Open Food Facts, then Open Products Facts. */
export async function lookupBarcode(code: string): Promise<string | null> {
  for (const host of ['world.openfoodfacts.org', 'world.openproductsfacts.org']) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`https://${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,quantity`, { signal: ctl.signal });
      clearTimeout(timer);
      if (!r.ok) continue;
      const j = (await r.json()) as { status?: number; product?: { product_name?: string; brands?: string; quantity?: string } };
      const p = j.product;
      if (j.status === 1 && p?.product_name) return [p.brands?.split(',')[0]?.trim(), p.product_name.trim(), p.quantity?.trim()].filter(Boolean).join(' ');
    } catch {
      // offline or blocked: the name stays empty
    }
  }
  return null;
}
