import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Banknote, BookOpen, CalendarDays, CalendarRange, CircleCheck, FileLock, NotebookPen, Package, Repeat, RotateCcw, Search, SearchX, Tag, Users, Wallet, X } from 'lucide-react';
import { useAllEntries, useCategories, useEntry, useEvents, useNow, useTasks } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { moduleOn, useSettings } from '../../app/settings';
import type { ModuleId } from '../../db/types';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, Group, Row, SectionTitle, type Icon } from '../../components/ui';
import { addDays, startOfDay } from '../../domain/dates';
import { SearchIndex, type SearchDoc, type SearchModule } from '../../domain/search';
import { allTags } from '../../domain/tags';
import { fmtDate, fmtDay, fmtMoney, fmtTime } from '../../i18n/format';
import { useAllTransactions, useFinanceCategories, useSplits, useSubscriptions } from '../money/data';
import { useInventory } from '../home/data';
import { useNotes, useVaultDocs } from '../vault/data';
import { noteSnippet, noteTitle } from '../../domain/vault';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { OptionRow } from '../capture/TaskSheet';
import { EntryBody } from '../journal/EntryPages';
import { entryTitle } from '../journal/entryModel';
import { TaskBody } from '../tasks/TaskDetail';

type Mod = 'all' | 'journal' | 'tasks' | 'money' | 'home' | 'vault' | 'notes';
const CHIPS: Mod[] = ['all', 'journal', 'tasks', 'money', 'home', 'vault', 'notes'];
const MODS: Mod[] = ['journal', 'tasks', 'money', 'home', 'vault', 'notes'];
/** Settings module behind each chip. */
const CHIP_MODULE: Record<string, ModuleId> = { journal: 'journal', tasks: 'journal', money: 'money', home: 'home', vault: 'vault', notes: 'vault' };
type Range = 'any' | 'today' | 'week' | 'month' | 'year';
const RECENT = 'recentSearches';

function rangeOf(r: Range, now: number): [number | undefined, number | undefined] {
  const d = new Date(now);
  const today = startOfDay(now);
  if (r === 'today') return [today, addDays(today, 1)];
  if (r === 'week') return [addDays(today, -6), addDays(today, 1)];
  if (r === 'month') return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()];
  if (r === 'year') return [new Date(d.getFullYear(), 0, 1).getTime(), new Date(d.getFullYear() + 1, 0, 1).getTime()];
  return [undefined, undefined];
}

/** The in-memory index over the decrypted local copy (never stored). */
function useIndex() {
  const entries = useAllEntries();
  const tasks = useTasks();
  const events = useEvents();
  const cats = useCategories();
  const txs = useAllTransactions();
  const fcats = useFinanceCategories();
  const splits = useSplits();
  const subs = useSubscriptions();
  const inv = useInventory();
  const vaultDocs = useVaultDocs();
  const notes = useNotes();
  const { settings } = useSettings();
  return useMemo(() => {
    const vault = moduleOn(settings, 'vault');
    const money = moduleOn(settings, 'money');
    const home = moduleOn(settings, 'home');
    const journal = moduleOn(settings, 'journal');
    const docs: SearchDoc[] = [
      ...(journal ? entries : []).map((e) => ({
        key: `journalEntries/${e.id}`, module: 'journal' as const, title: entryTitle(e.data, e.data.categoryId ? cats.byId.get(e.data.categoryId)?.data : undefined),
        text: [cats.byId.get(e.data.categoryId ?? '')?.data.name ?? '', e.data.text, ...e.data.promptAnswers.map((a) => a.answer)].join(' '), tags: e.data.tags, date: e.data.timestamp
      })),
      ...(journal ? tasks : []).map((x) => ({ key: `tasks/${x.id}`, module: 'tasks' as const, title: x.data.title, text: [x.data.notes, ...x.data.subtasks.map((s) => s.title)].join(' '), tags: x.data.tags, date: x.data.dueAt ?? x.data.doneAt })),
      ...events.map((e) => ({ key: `events/${e.id}`, module: 'events' as const, title: e.data.title, text: `${e.data.location} ${e.data.notes}`, tags: e.data.tags, date: e.data.startAt })),
      ...(money ? txs : []).map((x) => ({
        key: `transactions/${x.id}`, module: 'money' as const, title: x.data.merchant || (x.data.categoryId ? fcats.byId.get(x.data.categoryId)?.data.name : '') || '',
        text: [x.data.note, x.data.categoryId ? fcats.byId.get(x.data.categoryId)?.data.name : '', x.data.method].filter(Boolean).join(' '), tags: x.data.tags, date: x.data.occurredAt
      })),
      ...(money ? splits : []).map((x) => ({
        key: `splits/${x.id}`, module: 'money' as const, title: x.data.title,
        text: x.data.shops.flatMap((sh) => [sh.name, ...sh.items.map((i) => i.name)]).join(' '), tags: x.data.tags, date: x.data.date
      })),
      ...(money ? subs : []).map((x) => ({ key: `subscriptions/${x.id}`, module: 'money' as const, title: x.data.name, text: x.data.method, tags: x.data.tags, date: null })),
      ...(home ? inv.items : []).map((x) => ({
        key: `items/${x.id}`, module: 'home' as const, title: x.data.name,
        text: [x.data.note, x.data.placeId ? inv.placeMap.get(x.data.placeId)?.name : '', x.data.categoryId ? inv.catById.get(x.data.categoryId)?.name : ''].filter(Boolean).join(' '), tags: x.data.tags, date: null
      })),
      ...(vault ? vaultDocs.list : []).map((x) => ({ key: `vaultDocs/${x.id}`, module: 'vault' as const, title: x.data.title, text: [x.data.number, ...x.data.files.map((f) => f.name)].join(' '), tags: x.data.tags, date: x.data.expiresAt })),
      ...(vault ? notes.list : []).map((x) => ({ key: `notes/${x.id}`, module: 'notes' as const, title: noteTitle(x.data), text: x.data.body, tags: x.data.tags, date: x.editedAt }))
    ];
    const idx = new SearchIndex();
    idx.replaceAll(docs);
    return { idx, tags: allTags(docs.map((d) => ({ tags: d.tags }))) };
  }, [entries, tasks, events, cats, txs, fcats, splits, subs, inv, vaultDocs, notes, settings]);
}

const MOD_OF: Record<SearchModule, { icon: Icon; title: string }> = {
  journal: { icon: BookOpen, title: 'nav.journal' },
  tasks: { icon: CircleCheck, title: 'nav.tasks' },
  events: { icon: CalendarDays, title: 'cal.event' },
  categories: { icon: Tag, title: 'journal.categories' },
  money: { icon: Wallet, title: 'nav.money' },
  home: { icon: Package, title: 'nav.home' },
  vault: { icon: FileLock, title: 'tools.vault' },
  notes: { icon: NotebookPen, title: 'tools.notes' }
};
const COL_ICON: Record<string, Icon> = { transactions: Banknote, splits: Users, subscriptions: Repeat };

/** SR01–SR03 / SRD1: search everything on this device, with module chips, tag and date filters, recent queries. */
export function SearchPage() {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const navigate = useNavigate();
  const capture = useCapture();
  const { repo } = useReady();
  const [params, setParams] = useSearchParams();
  const cats = useCategories();
  const tasks = useTasks();
  const { idx, tags } = useIndex();
  const { settings } = useSettings();
  const txs = useAllTransactions();
  const subs = useSubscriptions();
  const splits = useSplits();
  const inv = useInventory();
  const vaultDocs = useVaultDocs();
  const notes = useNotes();
  const q = params.get('q') ?? '';
  const mod = ((MODS as string[]).includes(params.get('in') ?? '') ? params.get('in') : 'all') as Mod;
  const tag = params.get('tag') ?? '';
  const range = (params.get('range') ?? 'any') as Range;
  const [sheet, setSheet] = useState<'tag' | 'range' | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const recent = (useLiveQuery(async () => ((await repo.db.device.get(RECENT))?.v as string[] | undefined) ?? [], [repo]) ?? []) as string[];

  const setP = (k: string, v: string | null) =>
    setParams((p) => {
      if (v) p.set(k, v);
      else p.delete(k);
      return p;
    }, { replace: true });
  const remember = (s: string) => {
    const v = s.trim();
    if (v) void repo.db.device.put({ k: RECENT, v: [v, ...recent.filter((x) => x !== v)].slice(0, 8) });
  };

  const [from, to] = rangeOf(range, now);
  const results = useMemo(() => {
    const filter = { modules: mod === 'all' ? undefined : ([mod] as SearchModule[]), tag: tag || undefined, from, to };
    // Filters alone also list matches (newest first).
    if (!q.trim() && !tag && range === 'any') return [];
    return idx.search(q, filter);
  }, [idx, q, mod, tag, from, to, range]);
  const groups = useMemo(() => {
    const m = new Map<SearchModule, SearchDoc[]>();
    for (const d of results.slice(0, 120)) m.set(d.module, [...(m.get(d.module) ?? []), d]);
    return [...m];
  }, [results]);

  const sub = (d: SearchDoc) => {
    const [col, id] = d.key.split('/');
    if (col === 'journalEntries') {
      const c = cats.list.find((x) => d.text.startsWith(x.data.name));
      return [c?.data.name, d.date !== null && `${fmtDay(t, d.date, now).toLowerCase()} ${fmtTime(d.date)}`].filter(Boolean).join(', ');
    }
    if (col === 'tasks') {
      const x = tasks.find((y) => y.id === id)?.data;
      return x?.doneAt ? t('cal.taskDone') : x?.dueAt ? t('search.due', { day: fmtDay(t, x.dueAt, now) }) : t('cal.task');
    }
    if (col === 'transactions') {
      const x = txs.find((y) => y.id === id)?.data;
      return x ? `${fmtMoney(x.amount, x.currency)} · ${fmtDate(x.occurredAt, { day: 'numeric', month: 'short' })}` : '';
    }
    if (col === 'subscriptions') {
      const x = subs.find((y) => y.id === id)?.data;
      return x ? `${fmtMoney(x.amount, x.currency)} · ${fmtDate(x.nextChargeAt, { day: 'numeric', month: 'short' })}` : '';
    }
    if (col === 'splits') {
      const x = splits.find((y) => y.id === id)?.data;
      return x ? `${fmtDate(x.date, { day: 'numeric', month: 'short' })} · ${t('splits.peopleN', { count: x.people.length })}` : '';
    }
    if (col === 'items') {
      const x = inv.itemById.get(id)?.data;
      return x?.placeId ? inv.placeMap.get(x.placeId)?.name ?? '' : '';
    }
    if (col === 'vaultDocs') {
      const x = vaultDocs.list.find((y) => y.id === id)?.data;
      return x ? [t(`vault.t_${x.type}`), x.expiresAt !== null && t('vault.expiresOn', { date: fmtDate(x.expiresAt, { day: 'numeric', month: 'short', year: 'numeric' }) })].filter(Boolean).join(' · ') : '';
    }
    if (col === 'notes') {
      const x = notes.list.find((y) => y.id === id)?.data;
      return x ? noteSnippet(x) : '';
    }
    return d.date !== null ? fmtDate(d.date, { day: 'numeric', month: 'short' }) : '';
  };
  const colourOf = (d: SearchDoc) => {
    const [col, id] = d.key.split('/');
    if (col === 'tasks') {
      const c = tasks.find((y) => y.id === id)?.data.categoryId;
      return (c && cats.byId.get(c)?.data.colour) || 'var(--acc)';
    }
    if (col === 'journalEntries') return cats.list.find((x) => d.text.startsWith(x.data.name))?.data.colour ?? 'var(--mut)';
    return 'var(--acc)';
  };
  const open = (d: SearchDoc) => {
    remember(q);
    const [col, id] = d.key.split('/');
    if (wide && (col === 'journalEntries' || col === 'tasks')) return setPreview(d.key);
    if (col === 'tasks') navigate(`/tasks/${id}`);
    else if (col === 'journalEntries') navigate(`/journal/entry/${id}`);
    else if (col === 'transactions') navigate(`/money/tx/${id}`);
    else if (col === 'splits') navigate(`/money/splits/${id}`);
    else if (col === 'subscriptions') navigate(`/money/subs/${id}`);
    else if (col === 'items') navigate(`/home/items/${id}`);
    else if (col === 'vaultDocs') navigate(`/tools/vault/${id}`);
    else if (col === 'notes') navigate(`/tools/notes/${id}`);
    else capture.open({ kind: 'event', editId: id });
  };

  const field = (
    <form className="flex h-14 items-center gap-2.5 rounded-full bg-(--in) pr-1.5 pl-4 text-mut" role="search" onSubmit={(e) => { e.preventDefault(); remember(q); }}>
      <Search size={22} className="shrink-0" />
      <input type="search" autoFocus value={q} onChange={(e) => setP('q', e.target.value || null)} placeholder={t('search.placeholder')} aria-label={t('search.title')}
        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] font-semibold text-ink outline-none [&::-webkit-search-cancel-button]:hidden" />
      {q && <button type="button" aria-label={t('search.clear')} onClick={() => setP('q', null)} className="flex size-11 items-center justify-center border-0 bg-transparent p-0 text-mut"><X size={20} /></button>}
    </form>
  );
  const chips = (
    <ChipRow>
      {CHIPS.filter((c) => c === 'all' || moduleOn(settings, CHIP_MODULE[c])).map((c) => (
        <Chip key={c} small on={mod === c} onClick={() => setP('in', c === 'all' ? null : c)}>{t(`search.m_${c}`)}</Chip>
      ))}
    </ChipRow>
  );
  const pills = (tag || range !== 'any') && (
    <div className="mt-3 flex flex-wrap gap-2">
      {tag && <FilterPill label={t('search.tagIs', { tag })} onClear={() => setP('tag', null)} />}
      {range !== 'any' && <FilterPill label={t(`search.r_${range}`)} onClear={() => setP('range', null)} />}
    </div>
  );
  const active = q.trim() || tag || range !== 'any';

  const body = !active ? (
    <>
      {recent.length > 0 && (
        <>
          <SectionTitle title={t('search.recent')} />
          <Group>{recent.map((r) => <Row key={r} icon={RotateCcw} title={r} chevron onClick={() => setP('q', r)} />)}</Group>
        </>
      )}
    </>
  ) : results.length === 0 ? (
    <div className="flex flex-col items-center pt-16 pb-5">
      <span className="flex size-[96px] items-center justify-center rounded-full bg-(--in) text-mut"><SearchX size={44} /></span>
      <div className="mt-5 text-[20px] font-extrabold">{t('search.none')}</div>
      {(tag || range !== 'any' || mod !== 'all') && (
        <Button variant="soft" size="lg" icon={X} className="mt-5" onClick={() => setParams(q ? { q } : {}, { replace: true })}>{t('search.clearFilters')}</Button>
      )}
    </div>
  ) : (
    groups.map(([m, docs]) => (
      <div key={m}>
        <SectionTitle title={t(MOD_OF[m].title)} />
        <Group>
          {docs.map((d) => {
            const I = COL_ICON[d.key.split('/')[0]] ?? MOD_OF[m].icon;
            const c = colourOf(d);
            return (
              <button key={d.key} type="button" onClick={() => open(d)} aria-current={preview === d.key ? 'true' : undefined}
                className={`flex min-h-16 w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink ${preview === d.key ? 'font-bold' : ''}`}>
                <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[13px]" style={{ background: `color-mix(in srgb, ${c} 16%, var(--sf))`, color: c }}><I size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{d.title || d.text}</span>
                  <span className="tnum mt-px block truncate text-[13px] text-mut">{sub(d)}</span>
                </span>
              </button>
            );
          })}
        </Group>
      </div>
    ))
  );
  const filters = (
    <>
      <SectionTitle title={t('search.filters')} />
      <Group>
        <Row icon={Tag} title={t('search.tag')} value={tag || t('search.any')} valueTone={tag ? 'ink' : 'mut'} chevron onClick={() => setSheet('tag')} />
        <Row icon={CalendarRange} title={t('search.dateRange')} value={t(`search.r_${range}`)} valueTone={range === 'any' ? 'mut' : 'ink'} chevron onClick={() => setSheet('range')} />
      </Group>
    </>
  );
  const sheets = (
    <>
      {sheet === 'tag' && (
        <Sheet onClose={() => setSheet(null)} label={t('search.tag')}>
          <SheetHeader title={t('search.tag')} onClose={() => setSheet(null)} />
          <div className="flex max-h-[50vh] flex-col overflow-y-auto">
            <OptionRow on={!tag} label={t('search.any')} onClick={() => { setP('tag', null); setSheet(null); }} />
            {tags.map((g) => <OptionRow key={g.tag} on={tag === g.tag} label={g.tag} sub={String(g.count)} onClick={() => { setP('tag', g.tag); setSheet(null); }} />)}
          </div>
        </Sheet>
      )}
      {sheet === 'range' && (
        <Sheet onClose={() => setSheet(null)} label={t('search.dateRange')}>
          <SheetHeader title={t('search.dateRange')} onClose={() => setSheet(null)} />
          <div className="flex flex-col">
            {(['any', 'today', 'week', 'month', 'year'] as Range[]).map((r) => (
              <OptionRow key={r} on={range === r} label={t(`search.r_${r}`)} onClick={() => { setP('range', r === 'any' ? null : r); setSheet(null); }} />
            ))}
          </div>
        </Sheet>
      )}
    </>
  );

  if (wide)
    return (
      <SubPage title={t('search.title')} back="/">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start gap-12">
          <div>
            {field}
            <div className="h-4" />
            {chips}
            {pills}
            {body}
            {!active && filters}
          </div>
          <div className="sticky top-24">{preview ? <Preview k={preview} /> : <div className="min-h-[200px] rounded-[30px] bg-card" aria-hidden="true" />}</div>
        </div>
        {sheets}
      </SubPage>
    );

  return (
    <SubPage title={t('search.title')} back="/">
      {field}
      <div className="h-4" />
      {chips}
      {pills}
      {body}
      {!active && filters}
      {sheets}
    </SubPage>
  );
}

function Preview({ k }: { k: string }) {
  const [col, id] = k.split('/');
  if (col === 'tasks') return <TaskBody id={id} card />;
  return <EntryPreview id={id} />;
}

function EntryPreview({ id }: { id: string }) {
  const { t } = useTranslation();
  const rec = useEntry(id);
  if (!rec) return null;
  return (
    <div className="rounded-[30px] bg-card p-7 [--in:var(--bg)]">
      <EntryBody rec={rec} />
      <Link to={`/journal/entry/${id}`} className="mt-6 inline-flex h-14 items-center rounded-full bg-acc px-6 text-[16px] font-extrabold text-onacc no-underline">{t('search.open')}</Link>
    </div>
  );
}

function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onClear} aria-label={`${label}, ${t('search.clear')}`}
      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-0 bg-[color-mix(in_srgb,var(--ink)_7%,var(--sf))] px-3 text-[14px] font-bold whitespace-nowrap text-ink">
      {label}
      <X size={14} />
    </button>
  );
}
