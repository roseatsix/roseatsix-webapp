import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useCategories, useNow, useTasks } from '../../app/data';
import { PlusIcon, SearchIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { PageSky, TopBar } from '../../components/TopBar';
import { doneTasks, inboxTasks, tasksByCategory, todayProgress, todayTasks, upcomingTasks, type TaskRow as Row, type TaskView } from '../../domain/tasks';
import { fmtNumber } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { useSearch } from '../search/SearchProvider';
import { TaskRow } from './TaskRow';

const VIEWS: TaskView[] = ['today', 'upcoming', 'inbox', 'category', 'done'];
const cardCls = 'relative rounded-[30px] border border-border bg-card py-2 shadow-[0_10px_26px_var(--shadow)]';

/** All tasks, in the Spark task-card style. */
export function TasksScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const view = (VIEWS.includes(params.get('view') as TaskView) ? params.get('view') : 'today') as TaskView;
  const now = useNow();
  const recs = useTasks();
  const cats = useCategories();
  const capture = useCapture();
  const search = useSearch();
  const byId = useMemo(() => new Map(recs.map((r) => [r.id, r])), [recs]);
  const rows: Row[] = useMemo(() => recs.map((r) => ({ id: r.id, task: r.data })), [recs]);
  const p = todayProgress(rows, now);
  const open = rows.filter((r) => r.task.doneAt === null).length;

  const list = (items: Row[]) =>
    items.length === 0
      ? <p className="tabular m-0 px-[18px] py-3 text-[15px] font-bold text-muted">{t('tasks.empty')}</p>
      : items.map((r) => <TaskRow key={r.id} rec={byId.get(r.id)!} now={now} showDay={view !== 'today'} />);

  let body;
  if (view === 'category') {
    const groups = tasksByCategory(rows, now);
    const order = [...cats.list.map((c) => c.id as string | null), null].filter((k) => groups.has(k));
    body = order.length === 0 ? <section className={cardCls}>{list([])}</section> : order.map((k, i) => {
      const c = k ? cats.byId.get(k) : undefined;
      return (
        <section key={k ?? 'none'} className={cardCls} style={{ animation: `rise .6s cubic-bezier(.2,.8,.2,1) ${0.1 + i * 0.07}s both` }}>
          <div className="flex items-baseline justify-between px-[18px] pt-2 pb-1">
            <h2 className="m-0 text-[17px] font-extrabold" style={{ color: c ? `var(--${c.data.colour})` : 'var(--muted)' }}>{c ? c.data.name : t('tasks.noCategory')}</h2>
            <span className="tabular text-[13px] font-extrabold text-muted">{fmtNumber(groups.get(k)!.length)}</span>
          </div>
          {list(groups.get(k)!)}
        </section>
      );
    });
  } else {
    const items = view === 'today' ? todayTasks(rows, now) : view === 'upcoming' ? upcomingTasks(rows, now) : view === 'inbox' ? inboxTasks(rows) : doneTasks(rows).slice(0, 200);
    body = <section className={cardCls} style={{ animation: 'rise .6s cubic-bezier(.2,.8,.2,1) .1s both' }}>{list(items)}</section>;
  }

  return (
    <div className="relative flex flex-col gap-3.5 lg:max-w-[760px]">
      <PageSky />
      <TopBar fallback="/" right={
        <div className="flex gap-2">
          <button aria-label={t('search.title')} onClick={search.open} className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_2px_8px_var(--shadow)]"><SearchIcon /></button>
          <button aria-label={t('tasks.add')} onClick={() => capture.open({ kind: 'task', dueAt: view === 'today' ? now : undefined })}
            className="flex size-11 items-center justify-center rounded-full bg-accent text-on shadow-[0_2px_8px_var(--shadow)]"><PlusIcon size={20} /></button>
        </div>
      } />
      <div className="relative px-1">
        <p className="tabular m-0 text-[13px] font-bold tracking-[0.06em] text-accent uppercase">
          {t('tasks.kicker', { done: fmtNumber(p.done), total: fmtNumber(p.total), overdue: fmtNumber(p.overdue), open: fmtNumber(open) })}
        </p>
        <h1 className="m-0 mt-0.5 text-[32px] font-extrabold tracking-[-0.3px]">{t('tasks.title')}</h1>
      </div>
      <Segmented label={t('tasks.view')} value={view} size="sm" className="relative"
        onChange={(v) => setParams(v === 'today' ? {} : { view: v }, { replace: true })}
        options={VIEWS.map((v) => ({ value: v, label: t(`tasks.${v}`) }))} />
      {body}
    </div>
  );
}
