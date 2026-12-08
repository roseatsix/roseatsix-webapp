import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Bell, BookOpen, CalendarCheck, Check, ChevronRight, Ellipsis, Flag, PenLine, Repeat1, Tags, Trash2, Undo2 } from 'lucide-react';
import { useAllEntries, useCategories, useNow, useTask } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Group, IconButton, Row, SectionTitle } from '../../components/ui';
import { entriesForTask, toggleSubtask } from '../../db/ops';
import { addDays, startOfDay } from '../../domain/dates';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import type { Task } from '../../domain/types';
import { fmtDay, fmtTime } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { useCapture } from '../capture/CaptureProvider';
import { OptionRow } from '../capture/TaskSheet';
import { entryTitle } from '../journal/entryModel';
import { remindLabel, repeatLabel } from '../reminders/remindLabel';
import { CheckCircle, progressLabel, useCompleteTask } from './taskParts';
import { TasksScreen } from './TasksScreen';
import { LinkedSection } from '../search/links';

/** J08 body: title, Due / Priority / Category / Reminder / Repeat, subtasks, notes, journal links. */
export function TaskBody({ id, card }: { id: string; card?: boolean }) {
  const { t } = useTranslation();
  const now = useNow();
  const { repo } = useReady();
  const rec = useTask(id);
  const cats = useCategories();
  const entries = useAllEntries();
  const complete = useCompleteTask();
  const links = useMemo(() => entriesForTask(entries, id).sort((a, b) => a.data.timestamp - b.data.timestamp), [entries, id]);
  const actions = useTaskActions(id);
  if (!rec) return rec === null ? <p className="m-0 text-[15px] font-bold text-mut">{t('common.notFound')}</p> : null;
  const x = rec.data;
  const cat = x.categoryId ? cats.byId.get(x.categoryId) : undefined;
  const sp = subtaskProgress(x);
  const done = x.doneAt !== null;
  const edit = `/tasks/${id}/edit`;

  const body = (
    <>
      <div className="flex items-start gap-3.5">
        <button type="button" aria-label={t(done ? 'tasks.markUndone' : 'tasks.markDone')} aria-pressed={done} onClick={() => void complete(id)}
          className="-m-1 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0">
          <CheckCircle done={done} size={34} />
        </button>
        <div className={`min-w-0 flex-1 pt-0.5 text-[26px] leading-[1.15] font-extrabold tracking-[-0.03em] break-words ${done ? 'text-mut line-through' : ''}`}>{x.title}</div>
        {card && (
          <div className="-mt-1.5 -mr-2 flex">
            <IconButton icon={PenLine} label={t('common.edit')} to={edit} />
            <IconButton icon={Ellipsis} label={t('common.more')} onClick={actions.openMenu} />
          </div>
        )}
      </div>
      <Group className="mt-[18px]">
        <Row icon={CalendarCheck} title={t('capture.due')} to={edit} valueTone={isOverdue(x, now) ? 'bad' : 'ink'}
          value={x.dueAt === null ? t('capture.noDue') : `${fmtDay(t, x.dueAt, now)}${x.allDay ? '' : `, ${fmtTime(x.dueAt)}`}`} />
        <Row icon={Flag} title={t('capture.priority')} to={edit} value={x.priority ? t(`priority.${x.priority}`) : t('common.none')}
          className={x.priority === 3 ? '[&>span:first-child]:text-bad' : ''} />
        <Row icon={Tags} title={t('capture.category')} to={edit}
          value={cat ? <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: cat.data.colour }} />{cat.data.name}</span> : t('common.none')} />
        <Row icon={Bell} title={t('tasks.reminder')} to={edit} value={remindLabel(t, x.remind, now)} />
        <Row icon={Repeat1} title={t('capture.repeat')} to={edit} value={repeatLabel(t, x.repeatRule)} />
      </Group>

      {sp.total > 0 && (
        <>
          <SectionTitle title={t('capture.subtasks')} value={progressLabel(x)} className="[&>span]:order-last" />
          <div className="h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--acc)_16%,var(--sf))]">
            <div className="h-full rounded-full bg-acc transition-[width] duration-500" style={{ width: `${sp.share * 100}%` }} />
          </div>
          <div className="h-1.5" />
          <Group>
            {x.subtasks.map((s) => (
              <button key={s.id} type="button" onClick={() => void toggleSubtask(repo, id, s.id)} aria-pressed={s.done}
                className="flex min-h-[58px] w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink">
                <CheckCircle done={s.done} />
                <span className={`min-w-0 flex-1 text-[16px] font-semibold ${s.done ? 'text-mut line-through' : ''}`}>{s.title}</span>
              </button>
            ))}
          </Group>
        </>
      )}

      {x.notes.trim() && (
        <>
          <SectionTitle title={t('capture.notes')} />
          <section className="rounded-[26px] bg-(--in) p-[18px]">
            <div className="md text-[16px] leading-normal"><ReactMarkdown remarkPlugins={[remarkGfm]}>{x.notes}</ReactMarkdown></div>
          </section>
        </>
      )}

      {links.length > 0 && (
        <>
          <SectionTitle title={t('journal.title')} />
          <Group>
            {links.map((e) => (
              <Link key={e.id} to={`/journal/entry/${e.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline">
                <span className="flex w-[26px] justify-center text-acc"><BookOpen size={22} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{entryTitle(e.data, e.data.categoryId ? cats.byId.get(e.data.categoryId)?.data : undefined)}</span>
                  <span className="tnum mt-px block text-[13px] text-mut">{`${fmtDay(t, e.data.timestamp, now)}, ${fmtTime(e.data.timestamp)}`}</span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-mut" />
              </Link>
            ))}
          </Group>
        </>
      )}
      <LinkedSection collection="tasks" id={id} skip={['journalEntries']} />
      {card && <div className="mt-6 flex gap-2.5">{actions.footer(done)}</div>}
      {actions.overlays}
    </>
  );
  return card ? <div className="rounded-[30px] bg-card p-7 [--in:var(--bg)] [--sf:var(--card)]">{body}</div> : body;
}

/** Mark done / Snooze buttons, the ⋯ menu (log entry, delete) and their sheets. */
function useTaskActions(id: string) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const navigate = useNavigate();
  const capture = useCapture();
  const complete = useCompleteTask();
  const rec = useTask(id);
  const [open, setOpen] = useState<'menu' | 'snooze' | 'delete' | null>(null);
  const x = rec?.data;

  const snooze = async (to: number) => {
    if (!x) return;
    const keepTime = x.dueAt !== null && !x.allDay ? x.dueAt - startOfDay(x.dueAt) : 0;
    await repo.put<Task>('tasks', id, { ...x, dueAt: to + keepTime });
    setOpen(null);
    toast({ text: t('tasks.snoozed', { day: fmtDay(t, to + keepTime, Date.now()) }) });
  };
  const today = startOfDay(Date.now());
  const footer = (done: boolean) => (
    <>
      <Button size="lg" className="flex-1" icon={done ? Undo2 : Check} onClick={() => void complete(id)}>{t(done ? 'tasks.reopen' : 'tasks.markDone')}</Button>
      {!done && <Button size="lg" variant="soft" className="flex-1" icon={CalendarCheck} onClick={() => setOpen('snooze')}>{t('tasks.snooze')}</Button>}
    </>
  );
  const overlays = (
    <>
      {open === 'menu' && (
        <Sheet onClose={() => setOpen(null)} label={t('common.more')}>
          <SheetHeader title={x?.title ?? ''} onClose={() => setOpen(null)} />
          <Group className="px-0 [--in:transparent]">
            <Row icon={BookOpen} title={t('tasks.logEntry')} chevron onClick={() => { setOpen(null); capture.open({ kind: 'journal', taskId: id }); }} />
            <Row icon={Trash2} title={t('common.delete')} onClick={() => setOpen('delete')} className="[&>span:first-child]:text-bad" />
          </Group>
        </Sheet>
      )}
      {open === 'snooze' && (
        <Sheet onClose={() => setOpen(null)} label={t('tasks.snooze')}>
          <SheetHeader title={t('tasks.snooze')} onClose={() => setOpen(null)} />
          <div className="flex flex-col">
            <OptionRow on={false} label={t('common.tomorrow')} sub={fmtDay(t, addDays(today, 1), Date.now())} onClick={() => void snooze(addDays(today, 1))} />
            <OptionRow on={false} label={t('tasks.in3days')} sub={fmtDay(t, addDays(today, 3), Date.now())} onClick={() => void snooze(addDays(today, 3))} />
            <OptionRow on={false} label={t('tasks.nextWeek')} sub={fmtDay(t, addDays(today, 7), Date.now())} onClick={() => void snooze(addDays(today, 7))} />
          </div>
        </Sheet>
      )}
      {open === 'delete' && x && (
        <ConfirmDialog title={t('tasks.deleteQ')} detail={x.title} confirm={t('common.delete')} onClose={() => setOpen(null)}
          onConfirm={() => {
            const data = x;
            void repo.remove('tasks', id).then(() => {
              setOpen(null);
              navigate('/tasks', { replace: true });
              toast({ text: t('tasks.deleted'), action: { label: t('common.undo'), run: () => void repo.put<Task>('tasks', id, data) } });
            });
          }} />
      )}
    </>
  );
  return { footer, overlays, openMenu: () => setOpen('menu') };
}

/** J08 page (phone); on desktop the task list with this task beside it (JD2). */
export function TaskDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const wide = useIsDesktop();
  const rec = useTask(id);
  const actions = useTaskActions(id ?? '');
  if (wide) return <TasksScreen selectedId={id} />;
  return (
    <SubPage title={t('tasks.task')} back="/tasks"
      actions={rec && (
        <>
          <IconButton icon={PenLine} label={t('common.edit')} to={`/tasks/${id}/edit`} />
          <IconButton icon={Ellipsis} label={t('common.more')} onClick={actions.openMenu} />
        </>
      )}
      footer={rec ? actions.footer(rec.data.doneAt !== null) : undefined}>
      {id && <TaskBody id={id} />}
      {actions.overlays}
    </SubPage>
  );
}
