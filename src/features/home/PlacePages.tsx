import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Check, ChevronRight, PenLine, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, fieldInput, Group, IconButton } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import { itemPlaces, newLabelId, placeAndChildren, placeCounts, placePath, type Item, type Place } from '../../domain/inventory';
import { fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useInventory, type Inventory } from './data';
import { PLACE_ICON_CHOICES, homeIcon } from './icons';
import { printLabel } from './labels';
import { ItemRow } from './parts';

/** Places in tree order with their depth. */
function tree(inv: Inventory): { rec: LocalRecord<Place>; depth: number }[] {
  const out: { rec: LocalRecord<Place>; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const p of inv.places.filter((x) => (x.data.parentId ?? null) === parent)) {
      out.push({ rec: p, depth });
      if (depth < 6) walk(p.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

function PlaceTree({ inv, q, selected, onPick }: { inv: Inventory; q: string; selected?: string; onPick?: (id: string) => void }) {
  const counts = placeCounts(inv.ix, inv.placeMap);
  const rows = tree(inv).filter(({ rec }) => !q || placePath(rec.id, inv.placeMap).toLowerCase().includes(q.toLowerCase()));
  return (
    <Group>
      {rows.map(({ rec, depth }) => {
        const I = homeIcon(rec.data.icon ?? (depth ? 'box' : 'archive'));
        const on = selected === rec.id;
        const cls = `flex min-h-[60px] w-full items-center gap-3 border-0 border-b border-solid border-ln text-left text-ink no-underline ${on ? 'rounded-[16px] bg-[color-mix(in_srgb,var(--acc)_12%,var(--card))] px-2' : 'bg-transparent'}`;
        const body = (
          <>
            <span className="flex w-[26px] shrink-0 justify-center text-acc" style={{ marginLeft: depth * 26 }}><I size={22} /></span>
            <span className={`min-w-0 flex-1 truncate text-[16px] ${depth ? 'font-semibold' : 'font-bold'}`}>{rec.data.name}</span>
            {!!counts.get(rec.id) && <span className="tnum text-[14px] font-bold text-mut">{fmtNumber(counts.get(rec.id)!)}</span>}
            <ChevronRight size={18} className="shrink-0 text-mut" />
          </>
        );
        return onPick
          ? <button key={rec.id} type="button" aria-pressed={on} onClick={() => onPick(rec.id)} className={cls}>{body}</button>
          : <Link key={rec.id} to={`/home/places/${rec.id}`} className={cls}>{body}</Link>;
      })}
    </Group>
  );
}

const searchBox = (q: string, setQ: (v: string) => void, label: string) => (
  <label className="flex min-h-16 items-center gap-3 rounded-[22px] bg-(--in) px-[18px]">
    <Search size={22} className="shrink-0 text-mut" />
    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={label} aria-label={label} className={fieldInput} />
  </label>
);

/** H04 / HD2: places tree; desktop shows the chosen place's contents beside it. `/home/places` */
export function PlacesPage() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const inv = useInventory();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const first = inv.places.find((p) => !p.data.parentId)?.id;
  if (wide) {
    const cur = sel ?? first ?? null;
    return (
      <SubPage title={t('home.places')} back="/home" actions={<IconButton icon={Plus} label={t('home.newPlace')} onClick={() => setSheet(true)} />}>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start gap-8">
          <div className="rounded-[30px] bg-card p-[18px] [--in:var(--bg)]">
            {searchBox(q, setQ, t('home.searchPlaces'))}
            <div className="h-3" />
            <PlaceTree inv={inv} q={q} selected={cur ?? undefined} onPick={setSel} />
          </div>
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">{cur && <PlaceContents id={cur} inv={inv} />}</div>
        </div>
        {sheet && <PlaceSheet inv={inv} place={null} onClose={(id) => { setSheet(false); if (id) setSel(id); }} />}
      </SubPage>
    );
  }
  return (
    <SubPage title={t('home.places')} back="/home" footer={<Button size="lg" full icon={Plus} onClick={() => setSheet(true)}>{t('home.newPlace')}</Button>}>
      <div className="max-w-[640px]">
        {searchBox(q, setQ, t('home.searchPlaces'))}
        <div className="mt-7 mb-1.5"><h2 className="m-0 text-[21px] font-extrabold tracking-[-0.02em]">{t('home.places')}</h2></div>
        <PlaceTree inv={inv} q={q} />
      </div>
      {sheet && <PlaceSheet inv={inv} place={null} onClose={(id) => { setSheet(false); if (id) navigate(`/home/places/${id}`); }} />}
    </SubPage>
  );
}

/** One place: its contents (with child places). `/home/places/:id` (QR labels on boxes open this). */
export function PlacePage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const inv = useInventory();
  if (!inv.loaded) return null;
  const p = id ? inv.placeMap.get(id) : undefined;
  if (!p || !id) return <SubPage title={t('home.places')} back="/home/places"><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  return (
    <SubPage title={p.name} back={p.parentId ? `/home/places/${p.parentId}` : '/home/places'}>
      <div className="max-w-[640px]"><PlaceContents id={id} inv={inv} heading={false} /></div>
    </SubPage>
  );
}

function PlaceContents({ id, inv, heading = true }: { id: string; inv: Inventory; heading?: boolean }) {
  const { t } = useTranslation();
  const now = useNow();
  const navigate = useNavigate();
  const { repo } = useReady();
  const [sheet, setSheet] = useState<'edit' | 'delete' | 'child' | null>(null);
  const rec = inv.places.find((x) => x.id === id);
  if (!rec) return null;
  const within = placeAndChildren(id, inv.placeMap);
  const children = inv.places.filter((x) => x.data.parentId === id);
  const items = inv.active.filter((it) => itemPlaces(it.data, (inv.batchesOf.get(it.id) ?? []).map((b) => b.data)).some((p) => within.has(p)));
  const print = async () => {
    let label = rec.data.qrLabelId;
    if (!label) {
      label = newLabelId();
      await repo.put<Place>('locations', id, { ...rec.data, qrLabelId: label });
    }
    await printLabel({ id: label, title: rec.data.name, sub: rec.data.parentId ? placePath(rec.data.parentId, inv.placeMap) : '' });
  };
  return (
    <div>
      {heading && (
        <div className="mb-3 flex items-center gap-2">
          <h2 className="m-0 min-w-0 flex-1 truncate text-[21px] font-extrabold tracking-[-0.02em]">{placePath(id, inv.placeMap)}</h2>
          <IconButton icon={PenLine} label={t('common.edit')} onClick={() => setSheet('edit')} />
          {items.length === 0 && children.length === 0 && <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setSheet('delete')} />}
        </div>
      )}
      <div className="flex flex-wrap gap-2.5">
        {!heading && <Button variant="soft" icon={PenLine} onClick={() => setSheet('edit')}>{t('common.edit')}</Button>}
        {!heading && items.length === 0 && children.length === 0 && <Button variant="soft" icon={Trash2} onClick={() => setSheet('delete')}>{t('common.delete')}</Button>}
        <Button variant="soft" icon={Printer} onClick={() => void print()}>{t('home.printLabel')}</Button>
        <Button variant="soft" icon={Plus} to={`/home/items/new?place=${id}`}>{t('home.addItem')}</Button>
        <Button variant="soft" icon={Plus} onClick={() => setSheet('child')}>{t('home.addPlaceInside')}</Button>
      </div>
      {children.length > 0 && (
        <ChipRow className="mt-4">{children.map((c) => <Chip key={c.id} small icon={homeIcon(c.data.icon ?? 'box')} onClick={() => navigate(`/home/places/${c.id}`)}>{c.data.name}</Chip>)}</ChipRow>
      )}
      <div className="h-4" />
      {items.length === 0 ? <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('home.noItems')}</p>
        : <Group>{items.map((it) => <ItemRow key={it.id} rec={it} inv={inv} now={now} to={`/home/items/${it.id}`} />)}</Group>}
      {sheet === 'edit' && <PlaceSheet inv={inv} place={rec} onClose={() => setSheet(null)} />}
      {sheet === 'child' && <PlaceSheet inv={inv} place={null} parentId={id} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <ConfirmDialog title={t('home.deletePlaceQ')} confirm={t('common.delete')} onClose={() => setSheet(null)}
        onConfirm={() => { setSheet(null); void repo.remove('locations', id).then(() => navigate(rec.data.parentId ? `/home/places/${rec.data.parentId}` : '/home/places', { replace: true })); }} />}
    </div>
  );
}

/** New or edit place: name, inside which place, icon. Calls onClose with the id when saved. */
function PlaceSheet({ inv, place, parentId = null, onClose }: { inv: Inventory; place: LocalRecord<Place> | null; parentId?: string | null; onClose: (id?: string) => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const [name, setName] = useState(place?.data.name ?? '');
  const [parent, setParent] = useState<string | null>(place ? place.data.parentId : parentId);
  const [icon, setIcon] = useState<string | undefined>(place?.data.icon);
  const [pick, setPick] = useState(false);
  const banned = place ? placeAndChildren(place.id, inv.placeMap) : new Set<string>();
  const save = async () => {
    const id = place?.id ?? newId();
    await repo.put<Place>('locations', id, { ...(place?.data ?? { tags: [], links: [], qrLabelId: null }), name: name.trim(), parentId: parent, icon });
    onClose(id);
  };
  return (
    <Sheet onClose={() => onClose()} label={t('home.place')}>
      <SheetHeader title={t(place ? 'home.editPlace' : 'home.newPlace')} onClose={() => onClose()} />
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('home.placeName')} aria-label={t('home.placeName')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <button type="button" onClick={() => setPick(true)} className="flex min-h-14 items-center gap-3 rounded-[22px] border-0 bg-bg px-5 text-left text-ink">
        <span className="flex-1 text-[16px] font-semibold">{t('home.inside')}</span>
        <span className="truncate text-[15px] font-bold">{parent ? placePath(parent, inv.placeMap) : t('common.none')}</span>
      </button>
      <div className="grid grid-cols-6 gap-2">
        {PLACE_ICON_CHOICES.map((n) => { const I = homeIcon(n); const on = icon === n; return (
          <button key={n} type="button" aria-pressed={on} aria-label={n} onClick={() => setIcon(n)}
            className={`flex aspect-square items-center justify-center rounded-[16px] border-0 ${on ? 'bg-acc text-onacc' : 'bg-bg text-ink'}`}><I size={22} /></button>
        ); })}
      </div>
      <Button size="lg" full icon={Check} disabled={!name.trim()} onClick={() => void save()}>{t('common.save')}</Button>
      {pick && <PlacePicker inv={{ ...inv, places: inv.places.filter((p) => !banned.has(p.id)) }} value={parent} onPick={(p) => { setParent(p); setPick(false); }} onClose={() => setPick(false)} />}
    </Sheet>
  );
}

/** Choose a place (or none). */
export function PlacePicker({ inv, value, onPick, onClose }: { inv: Inventory; value: string | null; onPick: (id: string | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  return (
    <Sheet onClose={onClose} label={t('home.place')}>
      <SheetHeader title={t('home.place')} onClose={onClose} />
      {inv.places.length > 8 && searchBox(q, setQ, t('home.searchPlaces'))}
      <div className="max-h-[50vh] overflow-y-auto [--in:var(--bg)]">
        <PlaceTree inv={inv} q={q} selected={value ?? undefined} onPick={onPick} />
      </div>
      <div className="flex gap-2.5">
        {value && <Button variant="soft" className="flex-1" onClick={() => onPick(null)}>{t('common.none')}</Button>}
        <Button variant="soft" icon={Plus} className="flex-1" onClick={() => setAdding(true)}>{t('home.newPlace')}</Button>
      </div>
      {adding && <PlaceSheet inv={inv} place={null} parentId={value} onClose={(id) => { setAdding(false); if (id) onPick(id); }} />}
    </Sheet>
  );
}

export type { Item };
