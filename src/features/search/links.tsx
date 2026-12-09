import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useLocation } from 'react-router';
import { Banknote, BookOpen, ChevronRight, CircleCheck, Link2, NotebookPen, Package, Repeat, Users } from 'lucide-react';
import { useAllEntries, useCategories, useNow, useTasks } from '../../app/data';
import { SectionTitle, Group, type Icon } from '../../components/ui';
import type { Link } from '../../domain/types';
import { fmtDate, fmtDay, fmtMoney, fmtTime } from '../../i18n/format';
import { entryTitle } from '../journal/entryModel';
import { useAllTransactions, useFinanceCategories, useSplits, useSubscriptions } from '../money/data';
import { useInventory } from '../home/data';
import { LinkPicker } from './LinkPicker';
import { moduleOn, useSettings } from '../../app/settings';
import { TYPE_ICON, useNotes, useVaultDocs } from '../vault/data';
import { noteSnippet, noteTitle } from '../../domain/vault';

export interface LinkInfo {
  link: Link;
  icon: Icon;
  title: string;
  sub: string;
  to: string;
}

/** Turns links to any module's records into rows (icon, title, sub line, route). Deleted records drop out. */
export function useLinkInfo() {
  const { t } = useTranslation();
  const now = useNow();
  const entries = useAllEntries();
  const tasks = useTasks();
  const cats = useCategories();
  const txs = useAllTransactions();
  const fcats = useFinanceCategories();
  const splits = useSplits();
  const subs = useSubscriptions();
  const inv = useInventory();
  const docs = useVaultDocs();
  const notes = useNotes();
  return useMemo(() => {
    const short = (at: number) => fmtDate(at, { day: 'numeric', month: 'short' });
    return (l: Link): LinkInfo | null => {
      if (l.collection === 'tasks') {
        const x = tasks.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: CircleCheck, title: x.title, sub: x.dueAt !== null ? t('search.due', { day: fmtDay(t, x.dueAt, now) }) : t('cal.task'), to: `/tasks/${l.id}` } : null;
      }
      if (l.collection === 'journalEntries') {
        const e = entries.find((y) => y.id === l.id)?.data;
        return e ? { link: l, icon: BookOpen, title: entryTitle(e, e.categoryId ? cats.byId.get(e.categoryId)?.data : undefined), sub: `${fmtDay(t, e.timestamp, now)}, ${fmtTime(e.timestamp)}`, to: `/journal/entry/${l.id}` } : null;
      }
      if (l.collection === 'transactions') {
        const x = txs.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: Banknote, title: x.merchant || (x.categoryId ? fcats.byId.get(x.categoryId)?.data.name : '') || t('money.expense'), sub: `${fmtMoney(x.amount, x.currency)} · ${short(x.occurredAt)}`, to: `/money/tx/${l.id}` } : null;
      }
      if (l.collection === 'splits') {
        const x = splits.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: Users, title: x.title, sub: `${short(x.date)} · ${t('splits.peopleN', { count: x.people.length })}`, to: `/money/splits/${l.id}` } : null;
      }
      if (l.collection === 'subscriptions') {
        const x = subs.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: Repeat, title: x.name, sub: `${fmtMoney(x.amount, x.currency)} · ${short(x.nextChargeAt)}`, to: `/money/subs/${l.id}` } : null;
      }
      if (l.collection === 'items') {
        const x = inv.itemById.get(l.id)?.data;
        return x ? { link: l, icon: Package, title: x.name, sub: x.placeId ? inv.placeMap.get(x.placeId)?.name ?? '' : '', to: `/home/items/${l.id}` } : null;
      }
      if (l.collection === 'vaultDocs') {
        const x = docs.list.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: TYPE_ICON[x.type], title: x.title, sub: t('tools.vault'), to: `/tools/vault/${l.id}` } : null;
      }
      if (l.collection === 'notes') {
        const x = notes.list.find((y) => y.id === l.id)?.data;
        return x ? { link: l, icon: NotebookPen, title: noteTitle(x) || t('notes.untitled'), sub: noteSnippet(x) || t('notes.note'), to: `/tools/notes/${l.id}` } : null;
      }
      return null;
    };
  }, [t, now, entries, tasks, cats, txs, fcats, splits, subs, inv, docs, notes]);
}

export function LinkRow({ info }: { info: LinkInfo }) {
  const I = info.icon;
  return (
    <RouterLink to={info.to} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
      <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{info.title}</span>
        {info.sub && <span className="tnum mt-px block truncate text-[13px] text-mut">{info.sub}</span>}
      </span>
      <ChevronRight size={20} className="shrink-0 text-mut" />
    </RouterLink>
  );
}

const keyOf = (l: Link) => `${l.collection}/${l.id}`;

/** Records (journal entries, expenses, items, vault documents, notes) whose own links point at this one. */
export function useIncoming(collection: string, id: string): Link[] {
  const entries = useAllEntries();
  const txs = useAllTransactions();
  const inv = useInventory();
  const docs = useVaultDocs();
  const notes = useNotes();
  return useMemo(() => {
    const hit = (links: Link[] | undefined) => !!links?.some((l) => l.collection === collection && l.id === id);
    return [
      ...entries.filter((e) => hit(e.data.links)).sort((a, b) => b.data.timestamp - a.data.timestamp).map((e) => ({ collection: 'journalEntries', id: e.id })),
      ...txs.filter((x) => hit(x.data.links)).map((x) => ({ collection: 'transactions', id: x.id })),
      ...inv.items.filter((x) => hit(x.data.links)).map((x) => ({ collection: 'items', id: x.id })),
      ...docs.list.filter((x) => hit(x.data.links)).map((x) => ({ collection: 'vaultDocs', id: x.id })),
      ...notes.list.filter((x) => hit(x.data.links)).map((x) => ({ collection: 'notes', id: x.id }))
    ];
  }, [entries, txs, inv, docs, notes, collection, id]);
}

/**
 * "Linked" on a record: its own links and the records that link to it, one list.
 * With `onChange`, a Link row opens the picker for the record's own links.
 */
export function LinkedSection({ collection, id, own = [], onChange, skip = [] }: { collection: string; id: string; own?: Link[]; onChange?: (links: Link[]) => void; skip?: string[] }) {
  const { t } = useTranslation();
  const info = useLinkInfo();
  const incoming = useIncoming(collection, id);
  const [picking, setPicking] = useState(false);
  const { pathname, search } = useLocation();
  const { settings } = useSettings();
  // Any record can have notes: a new note starts linked to it, and Done comes back here.
  const notes = onChange && collection !== 'notes' && moduleOn(settings, 'vault');
  const seen = new Set<string>();
  const rows = [...own, ...incoming]
    .filter((l) => !skip.includes(l.collection) && !seen.has(keyOf(l)) && !!seen.add(keyOf(l)))
    .map((l) => info(l))
    .filter((x): x is LinkInfo => !!x);
  if (rows.length === 0 && !onChange) return null;
  return (
    <>
      <SectionTitle title={t('journal.linked')} />
      <Group>
        {rows.map((r) => <LinkRow key={r.to} info={r} />)}
        {notes && (
          <RouterLink to={`/tools/notes/new?link=${collection}/${id}&back=${encodeURIComponent(pathname + search)}`}
            className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline">
            <span className="flex w-[26px] shrink-0 justify-center text-acc"><NotebookPen size={22} /></span>
            <span className="flex-1 text-[16px] font-semibold">{t('notes.new')}</span>
            <ChevronRight size={20} className="shrink-0 text-mut" />
          </RouterLink>
        )}
        {onChange && (
          <button type="button" onClick={() => setPicking(true)} className="flex min-h-[60px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0">
            <span className="flex w-[26px] shrink-0 justify-center text-acc"><Link2 size={22} /></span>
            <span className="flex-1 text-[16px] font-semibold">{t('link.title')}</span>
            {own.length > 0 && <span className="tnum text-[15px] font-bold text-mut">{own.length}</span>}
            <ChevronRight size={20} className="shrink-0 text-mut" />
          </button>
        )}
      </Group>
      {picking && onChange && (
        <LinkPicker value={own} exclude={{ collection, id }} onClose={() => setPicking(false)} onDone={(links) => { onChange(links); setPicking(false); }} />
      )}
    </>
  );
}
