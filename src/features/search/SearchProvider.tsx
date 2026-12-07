import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAllEntries, useCategories, useEvents, useTasks } from '../../app/data';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { dayKey, endOfDay } from '../../domain/dates';
import { SearchIndex, type SearchDoc, type SearchModule } from '../../domain/search';
import { allTags } from '../../domain/tags';
import { fmtDate, fmtDateTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { fromInputs, inputCls } from '../capture/inputs';

const Ctx = createContext<{ open: () => void }>({ open: () => {} });
export const useSearch = () => useContext(Ctx);

export function SearchButton() {
  const { t } = useTranslation();
  const { open } = useSearch();
  return (
    <button aria-label={t('search.title')} onClick={open} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-accent shadow-card">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
    </button>
  );
}

export function SearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Ctx.Provider value={{ open: () => setOpen(true) }}>
      {children}
      {open && <SearchSheet onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

const MODULES: SearchModule[] = ['journal', 'tasks', 'events', 'categories'];

function SearchSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const capture = useCapture();
  const entries = useAllEntries();
  const tasks = useTasks();
  const events = useEvents();
  const cats = useCategories();
  const [q, setQ] = useState('');
  const [mods, setMods] = useState<SearchModule[]>([]);
  const [tag, setTag] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // The index lives only in memory, built from the decrypted local copy.
  const index = useMemo(() => {
    const docs: SearchDoc[] = [
      ...entries.map((e) => ({
        key: `journalEntries/${e.id}`, module: 'journal' as const, title: cats.byId.get(e.data.categoryId ?? '')?.data.name ?? '',
        text: [e.data.text, ...e.data.promptAnswers.map((a) => a.answer)].join(' '), tags: e.data.tags, date: e.data.timestamp
      })),
      ...tasks.map((x) => ({
        key: `tasks/${x.id}`, module: 'tasks' as const, title: x.data.title,
        text: [x.data.notes, ...x.data.subtasks.map((s) => s.title)].join(' '), tags: x.data.tags, date: x.data.dueAt ?? x.data.doneAt
      })),
      ...events.map((e) => ({ key: `events/${e.id}`, module: 'events' as const, title: e.data.title, text: `${e.data.location} ${e.data.notes}`, tags: e.data.tags, date: e.data.startAt })),
      ...cats.list.map((c) => ({ key: `journalCategories/${c.id}`, module: 'categories' as const, title: c.data.name, text: c.data.prompts.map((p) => p.question).join(' '), tags: [], date: null }))
    ];
    const idx = new SearchIndex();
    idx.replaceAll(docs);
    return idx;
  }, [entries, tasks, events, cats]);
  const tags = useMemo(() => allTags([...entries, ...tasks, ...events].map((r) => r.data)), [entries, tasks, events]);
  const results = index.search(q, { modules: mods, tag: tag || undefined, from: from ? fromInputs(from) : undefined, to: to ? endOfDay(fromInputs(to)) : undefined });

  const openDoc = (d: SearchDoc) => {
    const [col, id] = d.key.split('/');
    onClose();
    if (col === 'tasks') navigate(`/tasks/${id}`);
    else if (col === 'journalEntries') {
      navigate(`/journal?day=${dayKey(d.date!)}`);
      capture.open({ kind: 'journal', editId: id });
    } else if (col === 'events') capture.open({ kind: 'event', editId: id });
    else navigate(`/journal/categories/${id}`);
  };

  const chip = (on: boolean) => `min-h-10 shrink-0 rounded-full px-4 text-[14px] ${on ? 'bg-accent font-bold text-on' : 'border border-border bg-card font-semibold'}`;
  return (
    <Sheet onClose={onClose} label={t('search.title')} wide>
      <SheetHeader title={t('search.title')} cancel={t('common.close')} onCancel={onClose} />
      <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search.placeholder')} aria-label={t('search.title')} className={inputCls} />
        <div role="group" aria-label={t('search.modules')} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          <button aria-pressed={mods.length === 0} onClick={() => setMods([])} className={chip(mods.length === 0)}>{t('common.all')}</button>
          {MODULES.map((m) => (
            <button key={m} aria-pressed={mods.includes(m)} onClick={() => setMods(mods.includes(m) ? mods.filter((x) => x !== m) : [...mods, m])} className={chip(mods.includes(m))}>
              {t(`search.${m}`)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label={t('search.tag')} className={inputCls}>
            <option value="">{t('search.anyTag')}</option>
            {tags.map((g) => <option key={g.tag} value={g.tag}>#{g.tag} ({g.count})</option>)}
          </select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('search.from')} className={inputCls} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('search.to')} className={inputCls} />
        </div>
        {q.trim() && <p className="tabular m-0 px-1 text-[13px] font-bold text-muted">{t('search.results', { count: results.length })}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {results.slice(0, 50).map((d) => (
            <li key={d.key}>
              <button onClick={() => openDoc(d)} className="flex w-full flex-col gap-0.5 rounded-card border border-border bg-card px-4 py-3 text-left">
                <span className="text-[12px] font-extrabold tracking-[0.04em] text-accent uppercase">
                  {t(`search.${d.module}`)}{d.date !== null && ` · ${d.module === 'journal' ? fmtDateTime(d.date) : fmtDate(d.date, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                </span>
                {d.title && <span className="truncate text-[15px] font-bold">{d.title}</span>}
                {d.text.trim() && <span className="line-clamp-2 text-[14px] text-muted">{d.text}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
