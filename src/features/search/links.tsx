import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { Banknote, BookOpen, ChevronRight, CircleCheck, Package, Repeat, Users } from 'lucide-react';
import { useAllEntries, useCategories, useNow, useTasks } from '../../app/data';
import { SectionTitle, Group, type Icon } from '../../components/ui';
import type { Link } from '../../domain/types';
import { fmtDate, fmtDay, fmtMoney, fmtTime } from '../../i18n/format';
import { entryTitle } from '../journal/entryModel';
import { useAllTransactions, useFinanceCategories, useSplits, useSubscriptions } from '../money/data';
import { useInventory } from '../home/data';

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
      return null;
    };
  }, [t, now, entries, tasks, cats, txs, fcats, splits, subs, inv]);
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

/** "Linked" on a money or home record: the journal entries that link to it. */
export function Backlinks({ collection, id }: { collection: string; id: string }) {
  const { t } = useTranslation();
  const entries = useAllEntries();
  const info = useLinkInfo();
  const rows = entries
    .filter((e) => e.data.links?.some((l) => l.collection === collection && l.id === id))
    .sort((a, b) => b.data.timestamp - a.data.timestamp)
    .map((e) => info({ collection: 'journalEntries', id: e.id }))
    .filter((x): x is LinkInfo => !!x);
  if (rows.length === 0) return null;
  return (
    <>
      <SectionTitle title={t('journal.linked')} />
      <Group>{rows.map((r) => <LinkRow key={r.to} info={r} />)}</Group>
    </>
  );
}
