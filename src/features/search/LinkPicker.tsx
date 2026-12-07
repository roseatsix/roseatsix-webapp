import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Search } from 'lucide-react';
import { useAllEntries, useCategories, useNow, useTasks } from '../../app/data';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, Group, SectionTitle } from '../../components/ui';
import { isOverdue } from '../../domain/tasks';
import type { Link } from '../../domain/types';
import { fmtDay, fmtTime } from '../../i18n/format';
import { entryTitle } from '../journal/entryModel';
import { CheckCircle } from '../tasks/taskParts';

type Mod = 'all' | 'journal' | 'tasks';

/** LK01: pick records to link (journal entries and tasks; later modules greyed). */
export function LinkPicker({ value, exclude, onDone, onClose, start = 'all' }: { value: Link[]; exclude?: Link; onDone: (links: Link[]) => void; onClose: () => void; start?: Mod }) {
  const { t } = useTranslation();
  const now = useNow();
  const entries = useAllEntries();
  const tasks = useTasks();
  const cats = useCategories();
  const [q, setQ] = useState('');
  const [mod, setMod] = useState<Mod>(start);
  const [sel, setSel] = useState<Link[]>(value);
  const key = (l: Link) => `${l.collection}/${l.id}`;
  const on = (l: Link) => sel.some((x) => key(x) === key(l));
  const flip = (l: Link) => setSel(on(l) ? sel.filter((x) => key(x) !== key(l)) : [...sel, l]);
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());

  const groups = useMemo(() => {
    const out: { title: string; rows: { link: Link; title: string; sub: string }[] }[] = [];
    if (mod !== 'journal')
      out.push({
        title: t('nav.tasks'),
        rows: tasks
          .filter((x) => x.data.doneAt === null || on({ collection: 'tasks', id: x.id }))
          .filter((x) => match(x.data.title))
          .sort((a, b) => (a.data.dueAt ?? Infinity) - (b.data.dueAt ?? Infinity))
          .slice(0, 60)
          .map((x) => ({
            link: { collection: 'tasks', id: x.id },
            title: x.data.title,
            sub: isOverdue(x.data, now) ? t('tasks.overdue') : x.data.dueAt !== null ? t('search.due', { day: `${fmtDay(t, x.data.dueAt, now).toLowerCase()}${x.data.allDay ? '' : ` ${fmtTime(x.data.dueAt)}`}` }) : t('cal.task')
          }))
      });
    if (mod !== 'tasks')
      out.push({
        title: t('nav.journal'),
        rows: [...entries]
          .reverse()
          .map((e) => ({ e, title: entryTitle(e.data, e.data.categoryId ? cats.byId.get(e.data.categoryId)?.data : undefined) }))
          .filter((x) => match(x.title))
          .slice(0, 60)
          .map(({ e, title }) => ({ link: { collection: 'journalEntries', id: e.id }, title, sub: `${fmtDay(t, e.data.timestamp, now)}, ${fmtTime(e.data.timestamp)}` }))
      });
    return out.map((g) => ({ ...g, rows: g.rows.filter((r) => !exclude || key(r.link) !== key(exclude)) })).filter((g) => g.rows.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod, q, tasks, entries, cats, now, t, sel]);

  return (
    <Sheet onClose={onClose} label={t('link.title')}>
      <SheetHeader title={t('link.title')} onClose={onClose} />
      <label className="flex h-14 shrink-0 items-center gap-2.5 rounded-full bg-bg px-4 text-mut">
        <Search size={22} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('link.search')} aria-label={t('link.search')}
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] font-semibold text-ink outline-none" />
      </label>
      <ChipRow>
        {(['all', 'journal', 'tasks', 'money', 'home', 'vault', 'notes'] as const).map((m) => (
          <Chip key={m} small on={mod === m} disabled={m !== 'all' && m !== 'journal' && m !== 'tasks'} onClick={() => setMod(m as Mod)}>{t(`search.m_${m}`)}</Chip>
        ))}
      </ChipRow>
      <div className="-mx-1 max-h-[46vh] overflow-y-auto px-1 [--in:var(--bg)]">
        {groups.map((g, i) => (
          <div key={g.title}>
            <SectionTitle first={i === 0} title={g.title} />
            <Group>
              {g.rows.map((r) => (
                <button key={key(r.link)} type="button" aria-pressed={on(r.link)} onClick={() => flip(r.link)}
                  className="flex min-h-16 w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink">
                  <CheckCircle done={on(r.link)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{r.title}</span>
                    <span className="tnum mt-px block truncate text-[13px] text-mut">{r.sub}</span>
                  </span>
                </button>
              ))}
            </Group>
          </div>
        ))}
      </div>
      <Button size="lg" full icon={Link2} onClick={() => onDone(sel)}>{t('link.linkN', { n: sel.length })}</Button>
    </Sheet>
  );
}
