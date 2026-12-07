import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buddyReact } from '../../app/buddyBus';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { CheckIcon } from '../../components/Icons';
import { completeTask, reopenTask } from '../../db/ops';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import type { JournalCategory, Task } from '../../domain/types';
import type { LocalRecord } from '../../db/types';
import { fmtDay, fmtNumber, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { CompletionBloom } from './Bloom';

/** Check off a task with the bloom pop, a buddy cheer and an undo / log-it toast. */
export function useCompleteTask() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const capture = useCapture();
  return async (id: string, title: string) => {
    const doneId = await completeTask(repo, id);
    if (!doneId) return;
    buddyReact('cheer');
    toast({ text: t('tasks.doneToast', { title }), action: { label: t('tasks.logEntry'), run: () => capture.open({ kind: 'journal', taskId: id }) } }, 6000);
  };
}

export function TaskCheck({ rec, onDone }: { rec: LocalRecord<Task>; onDone?: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const complete = useCompleteTask();
  const [popping, setPopping] = useState(false);
  const done = rec.data.doneAt !== null;
  const toggle = async () => {
    if (done) return reopenTask(repo, rec.id);
    setPopping(true);
    // Let the bloom play before the row moves (repeating tasks roll forward, others leave the view).
    setTimeout(() => {
      void complete(rec.id, rec.data.title).then(() => setPopping(false));
      onDone?.();
    }, 550);
  };
  const on = done || popping;
  return (
    <button type="button" onClick={() => void toggle()} aria-pressed={done}
      aria-label={t(done ? 'tasks.markUndone' : 'tasks.markDone', { title: rec.data.title })}
      className="relative flex size-11 shrink-0 items-center justify-center">
      <span className={`flex size-[26px] items-center justify-center rounded-full border-2 transition-colors duration-300 ${on ? 'border-accent bg-accent text-on' : 'border-muted'}`}>
        {on && !popping && <CheckIcon />}
      </span>
      {popping && <CompletionBloom />}
    </button>
  );
}

export function TaskRow({ rec, cat, now, showDay = true }: { rec: LocalRecord<Task>; cat?: LocalRecord<JournalCategory>; now: number; showDay?: boolean }) {
  const { t } = useTranslation();
  const x = rec.data;
  const overdue = isOverdue(x, now);
  const sp = subtaskProgress(x);
  const done = x.doneAt !== null;
  return (
    <div className="flex min-h-[60px] items-center gap-1 border-b border-line pr-3 pl-1 last:border-b-0">
      <TaskCheck rec={rec} />
      <Link to={`/tasks/${rec.id}`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center py-2 no-underline">
        <span className={`truncate text-[16px] font-semibold ${done ? 'text-muted line-through' : ''}`}>
          {x.priority > 0 && <span className="mr-1 font-extrabold text-hol">{'!'.repeat(x.priority)}</span>}
          {x.title}
        </span>
        <span className="tabular flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          {cat && (
            <span className="flex items-center gap-1 font-bold" style={{ color: `var(--${cat.data.colour})` }}>
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: `var(--${cat.data.colour})` }} />{cat.data.name}
            </span>
          )}
          {done && x.doneAt && <span>{t('tasks.doneAt', { when: fmtDay(t, x.doneAt, now) })}</span>}
          {!done && x.dueAt !== null && (
            <span className={overdue ? 'font-bold text-hol' : ''}>
              {showDay || overdue ? fmtDay(t, x.dueAt, now) : ''}{!x.allDay && `${showDay || overdue ? ' · ' : ''}${fmtTime(x.dueAt)}`}
            </span>
          )}
          {x.repeatRule && <span aria-label={t('tasks.repeats')}>↻</span>}
          {sp.total > 0 && <span>{fmtNumber(sp.done)}/{fmtNumber(sp.total)}</span>}
        </span>
      </Link>
    </div>
  );
}
