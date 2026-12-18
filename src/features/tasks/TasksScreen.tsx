import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Inbox, Plus, Search } from 'lucide-react';
import { useCategories, useNow, useTasks, type Category } from '../../app/data';
import { SubPage } from '../../app/layout';
import { Button, Chip, ChipRow, IconButton, SectionTitle } from '../../components/ui';
import { doneTasks, doneTodayTasks, inboxTasks, isOverdue, tasksByCategory, todayTasks, upcomingTasks, type TaskRow, type TaskView } from '../../domain/tasks';
import { fmtDay } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { TaskBody } from './TaskDetail';
import { TaskItem } from './taskParts';

const VIEWS: TaskView[] = ['today', 'upcoming', 'inbox', 'category', 'done'];

function useView(): [TaskView, (v: TaskView) => void] {
  const [params, setParams] = useSearchParams();
  const v = (VIEWS.includes(params.get('view') as TaskView) ? params.get('view') : 'today') as TaskView;
  return [v, (next) => setParams((p) => { p.set('view', next); return p; }, { replace: true })];
}

/** The sections of one task view: [title, rows]. */
function useSections(view: TaskView, now: number, cats: Map<string, Category>): { key: string; title: string; rows: TaskRow[] }[] {
  const { t } = useTranslation();
  const tasks = useTasks();
  return useMemo(() => {
    const rows = tasks.map((x) => ({ id: x.id, task: x.data }));
    if (view === 'today') {
      const open = todayTasks(rows, now);
      return [
        { key: 'o', title: t('tasks.overdue'), rows: open.filter((r) => isOverdue(r.task, now)) },
        { key: 't', title: t('tasks.today'), rows: [...open.filter((r) => !isOverdue(r.task, now)), ...doneTodayTasks(rows, now)] }
      ].filter((s) => s.rows.length);
    }
    if (view === 'upcoming') {
      const m = new Map<string, TaskRow[]>();
      for (const r of upcomingTasks(rows, now)) {
        const k = fmtDay(t, r.task.dueAt!, now);
        m.set(k, [...(m.get(k) ?? []), r]);
      }
      return [...m].map(([k, r]) => ({ key: k, title: k, rows: r }));
    }
    if (view === 'inbox') return [{ key: 'i', title: '', rows: inboxTasks(rows) }].filter((s) => s.rows.length);
    if (view === 'done') return [{ key: 'd', title: '', rows: doneTasks(rows).slice(0, 200) }].filter((s) => s.rows.length);
    return [...tasksByCategory(rows, now)].map(([k, r]) => ({ key: k ?? '-', title: (k && cats.get(k)?.data.name) || t('tasks.noCategory'), rows: r }));
  }, [tasks, view, now, cats, t]);
}

/** J07 / JD2: task views. On desktop the selected task (`selected`) shows beside the list. */
export function TasksScreen({ selectedId: picked }: { selectedId?: string } = {}) {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const cats = useCategories();
  const [view, setView] = useView();
  const sections = useSections(view, now, cats.byId);
  // Desktop: with nothing picked, the detail pane shows the first task in the list.
  const selectedId = picked ?? (wide ? sections.find((x) => x.rows.length)?.rows[0]?.id : undefined);

  const chips = (
    <ChipRow>
      {VIEWS.map((v) => <Chip key={v} on={view === v} onClick={() => setView(v)}>{t(`tasks.${v}`)}</Chip>)}
    </ChipRow>
  );
  const list = sections.length ? (
    sections.map((s, i) => (
      <div key={s.key}>
        {s.title && <SectionTitle title={s.title} className={i === 0 ? 'mt-6' : 'mt-7'} />}
        {!s.title && <div className="h-4" />}
        {s.rows.map((r) => <TaskItem key={r.id} id={r.id} task={r.task} cat={r.task.categoryId ? cats.byId.get(r.task.categoryId) : undefined} now={now} active={r.id === selectedId} replace={wide} />)}
      </div>
    ))
  ) : (
    <div className="flex flex-col items-center pt-24 pb-5">
      <span className="flex size-[104px] items-center justify-center rounded-full bg-(--in) text-acc"><Inbox size={48} /></span>
      <div className="mt-5 text-[20px] font-extrabold">{t(`tasks.empty_${view}`)}</div>
    </div>
  );
  const newBtn = <Button size="lg" full icon={Plus} to="/tasks/new">{t('tasks.new')}</Button>;

  if (wide)
    return (
      <SubPage title={t('tasks.title')} back="/">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start gap-12">
          <div>
            {chips}
            {list}
            <div className="mt-6 max-w-[320px]">{newBtn}</div>
          </div>
          {selectedId && <div className="sticky top-24"><TaskBody id={selectedId} /></div>}
        </div>
      </SubPage>
    );

  return (
    <SubPage title={t('tasks.title')} back="/" actions={<IconButton icon={Search} label={t('common.search')} to="/search?in=tasks" />} footer={newBtn}>
      {chips}
      {list}
    </SubPage>
  );
}


