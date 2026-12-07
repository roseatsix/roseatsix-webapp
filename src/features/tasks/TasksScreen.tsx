import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useCategories, useNow, useTasks } from '../../app/data';
import { Segmented } from '../../components/Segmented';
import { Card, ScreenHeader, Stat } from '../../components/ui';
import { doneTasks, inboxTasks, tasksByCategory, todayProgress, todayTasks, upcomingTasks, type TaskRow as Row, type TaskView } from '../../domain/tasks';
import { fmtNumber } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { SearchButton } from '../search/SearchProvider';
import { TaskRow } from './TaskRow';

const VIEWS: TaskView[] = ['today', 'upcoming', 'inbox', 'category', 'done'];

export function TasksScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const view = (VIEWS.includes(params.get('view') as TaskView) ? params.get('view') : 'today') as TaskView;
  const now = useNow();
  const recs = useTasks();
  const cats = useCategories();
  const capture = useCapture();
  const byId = useMemo(() => new Map(recs.map((r) => [r.id, r])), [recs]);
  const rows: Row[] = useMemo(() => recs.map((r) => ({ id: r.id, task: r.data })), [recs]);
  const p = todayProgress(rows, now);
  const open = rows.filter((r) => r.task.doneAt === null).length;

  const list = (items: Row[], showDay = true) =>
    items.length === 0 ? (
      <p className="tabular m-0 p-4 text-[15px] font-bold text-muted">{t('tasks.empty')}</p>
    ) : (
      items.map((r) => <TaskRow key={r.id} rec={byId.get(r.id)!} now={now} showDay={showDay} cat={r.task.categoryId ? cats.byId.get(r.task.categoryId) : undefined} />)
    );

  let body;
  if (view === 'category') {
    const groups = tasksByCategory(rows, now);
    const order = [...cats.list.map((c) => c.id as string | null), null].filter((k) => groups.has(k));
    body = order.length === 0 ? <Card large>{list([])}</Card> : order.map((k, i) => {
      const c = k ? cats.byId.get(k) : undefined;
      return (
        <Card key={k ?? 'none'} large className="rise overflow-hidden" style={{ '--i': i + 2 }}>
          <h2 className="m-0 flex items-center gap-2 px-4 pt-3 pb-1 text-[13px] font-extrabold tracking-[0.04em] uppercase" style={{ color: c ? `var(--${c.data.colour})` : 'var(--muted)' }}>
            {c ? c.data.name : t('tasks.noCategory')} <span className="tabular text-muted">{fmtNumber(groups.get(k)!.length)}</span>
          </h2>
          {list(groups.get(k)!)}
        </Card>
      );
    });
  } else {
    const items = view === 'today' ? todayTasks(rows, now) : view === 'upcoming' ? upcomingTasks(rows, now) : view === 'inbox' ? inboxTasks(rows) : doneTasks(rows).slice(0, 200);
    body = <Card large className="rise overflow-hidden" style={{ '--i': 2 }}>{list(items, view !== 'today')}</Card>;
  }

  return (
    <>
      <ScreenHeader title={t('tasks.title')} back="/" right={<SearchButton />} />
      <Card large className="rise grid grid-cols-3 gap-3 p-4" style={{ '--i': 0 }}>
        <Stat value={`${fmtNumber(p.done)}/${fmtNumber(p.total)}`} label={t('tasks.today')} />
        <Stat value={fmtNumber(p.overdue)} label={t('tasks.overdue')} tone={p.overdue ? 'warn' : undefined} />
        <Stat value={fmtNumber(open)} label={t('tasks.upcoming') + ' + ' + t('tasks.inbox')} />
      </Card>
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
        <Segmented label={t('tasks.view')} value={view} className="min-w-[520px] lg:max-w-[640px]"
          onChange={(v) => setParams(v === 'today' ? {} : { view: v }, { replace: true })}
          options={VIEWS.map((v) => ({ value: v, label: t(`tasks.${v}`) }))} />
      </div>
      {body}
      <button onClick={() => capture.open({ kind: 'task', dueAt: view === 'today' ? now : undefined })}
        className="flex min-h-11 items-center justify-center self-start rounded-full bg-accent px-5 text-[15px] font-bold text-on shadow-card">
        + {t('capture.newTask')}
      </button>
    </>
  );
}
