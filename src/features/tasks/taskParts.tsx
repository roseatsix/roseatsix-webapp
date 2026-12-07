import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Check } from 'lucide-react';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import type { Category } from '../../app/data';
import { completeTask, reopenTask } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import type { Task } from '../../domain/types';
import { fmtDay, fmtNumber, fmtPct, fmtTime } from '../../i18n/format';

/** Complete a task with an undo toast (undo restores the task as it was, and drops the done copy of a repeating one). */
export function useCompleteTask() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  return async (id: string) => {
    const before = await repo.get<Task>('tasks', id);
    if (!before) return;
    if (before.data.doneAt !== null) {
      await reopenTask(repo, id);
      return;
    }
    const doneId = await completeTask(repo, id);
    toast({
      text: t('tasks.doneToast', { title: before.data.title }),
      action: {
        label: t('common.undo'),
        run: () => void (async () => {
          await repo.put<Task>('tasks', id, before.data);
          if (doneId && doneId !== id) await repo.remove('tasks', doneId);
        })()
      }
    });
  };
}

/** Round check circle: 28 px, ink 25 % ring, or accent with a check when done. */
export function CheckCircle({ done, size = 28 }: { done: boolean; size?: number }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${done ? 'bg-acc text-onacc' : 'border-2 border-solid border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'}`} style={{ width: size, height: size }}>
      {done && <Check size={size * 0.57} />}
    </span>
  );
}

/** Due value: "1 d" (red) when overdue by days, the time, or the day for later dates. */
export function dueLabel(t: TFunction, task: Task, now: number): { text: string; bad: boolean } {
  if (task.dueAt === null) return { text: '', bad: false };
  if (isOverdue(task, now)) {
    const days = Math.round((startOfDay(now) - startOfDay(task.dueAt)) / 86_400_000);
    return { text: days >= 1 ? t('dur.d', { d: fmtNumber(days) }) : fmtTime(task.dueAt), bad: true };
  }
  if (task.dueAt < startOfDay(now) + 86_400_000) return { text: task.allDay ? '' : fmtTime(task.dueAt), bad: false };
  return { text: task.allDay ? fmtDay(t, task.dueAt, now) : `${fmtDay(t, task.dueAt, now)} ${fmtTime(task.dueAt)}`, bad: false };
}

export function progressLabel(task: Task) {
  const p = subtaskProgress(task);
  return p.total ? `${fmtNumber(p.done)}/${fmtNumber(p.total)} · ${fmtPct(p.share)}` : '';
}

/** Task row (J07): check circle, category dot + name, title, subtask progress, due. */
export function TaskItem({ id, task, cat, now, active, replace }: { id: string; task: Task; cat?: Category; now: number; active?: boolean; replace?: boolean }) {
  const { t } = useTranslation();
  const complete = useCompleteTask();
  const done = task.doneAt !== null;
  const due = dueLabel(t, task, now);
  const prog = progressLabel(task);
  return (
    <div className={`flex items-center gap-3.5 border-0 border-b border-solid border-ln ${prog ? 'min-h-16' : 'min-h-[58px]'} ${active ? '-mx-3 rounded-[18px] border-transparent bg-[color-mix(in_srgb,var(--acc)_14%,var(--sf))] px-3' : ''}`}>
      <button type="button" aria-label={t(done ? 'tasks.markUndone' : 'tasks.markDone')} aria-pressed={done} onClick={() => void complete(id)}
        className="-m-2 flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0">
        <CheckCircle done={done} />
      </button>
      <Link to={`/tasks/${id}`} replace={replace} className={`flex min-w-0 flex-1 items-center gap-3.5 self-stretch text-ink no-underline ${prog ? 'min-h-16' : 'min-h-[58px]'}`}>
        <span className="min-w-0 flex-1 py-2">
          {cat && (
            <span className="mb-0.5 flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: cat.data.colour }} />
              <span className="text-[12.5px] font-bold text-mut">{cat.data.name}</span>
            </span>
          )}
          <span className={`block truncate text-[16px] font-semibold ${done ? 'text-mut line-through' : ''}`}>{task.title}</span>
          {prog && <span className="tnum mt-px block text-[13px] text-mut">{prog}</span>}
        </span>
        {due.text && <span className={`tnum text-[15px] font-bold whitespace-nowrap ${due.bad ? 'text-bad' : 'text-ink'}`}>{due.text}</span>}
      </Link>
    </div>
  );
}
