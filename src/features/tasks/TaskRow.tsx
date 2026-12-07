import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buddyReact } from '../../app/buddyBus';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { completeTask, reopenTask } from '../../db/ops';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import { sameDay } from '../../domain/dates';
import type { Task } from '../../domain/types';
import type { LocalRecord } from '../../db/types';
import { fmtDay, fmtNumber, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { DoneBloom } from './Bloom';

/** Complete a task: buddy cheers, toast offers to log it in the journal. */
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

/** Round check (design Spark): ring → theme bloom with a petal burst. Overdue rings are accent. */
export function TaskCheck({ rec, now, size = 30 }: { rec: LocalRecord<Task>; now: number; size?: number }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const complete = useCompleteTask();
  const [popping, setPopping] = useState(false);
  const done = rec.data.doneAt !== null;
  const overdue = isOverdue(rec.data, now);
  const toggle = () => {
    if (done) return void reopenTask(repo, rec.id);
    setPopping(true);
    // Let the bloom play before the record changes (a repeating task rolls on to its next date).
    setTimeout(() => void complete(rec.id, rec.data.title).finally(() => setPopping(false)), 600);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={done}
      aria-label={t(done ? 'tasks.markUndone' : 'tasks.markDone', { title: rec.data.title })}
      className="relative -m-[7px] flex size-11 shrink-0 items-center justify-center">
      <span className="flex items-center justify-center" style={{ width: size, height: size }}>
        {done || popping ? <DoneBloom burst={popping} /> : (
          <span className={`size-6 rounded-full border-[2.5px] ${overdue ? 'border-accent' : 'border-muted opacity-55'}`} />
        )}
      </span>
    </button>
  );
}

/** One task line: check, title, meta on the right (design Spark / desktop Main). */
export function TaskRow({ rec, now, dense, showDay }: { rec: LocalRecord<Task>; now: number; dense?: boolean; showDay?: boolean }) {
  const { t } = useTranslation();
  const x = rec.data;
  const done = x.doneAt !== null;
  const overdue = isOverdue(x, now);
  const sp = subtaskProgress(x);
  let meta = '';
  let tone = 'text-muted';
  if (done) { meta = t('common.done'); tone = 'text-health'; }
  else if (overdue) { meta = t('tasks.overdue'); tone = 'text-hol'; }
  else if (x.dueAt !== null) {
    const dayPart = showDay || !sameDay(x.dueAt, now) ? fmtDay(t, x.dueAt, now) : '';
    meta = [dayPart, x.allDay ? '' : fmtTime(x.dueAt)].filter(Boolean).join(' · ');
  }
  return (
    <div className={`flex items-center gap-3 px-[18px] ${dense ? 'min-h-11' : 'min-h-12'}`}>
      <TaskCheck rec={rec} now={now} />
      <Link to={`/tasks/${rec.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 no-underline">
        <span className={`min-w-0 flex-1 truncate font-semibold transition-colors duration-300 ${dense ? 'text-[15px]' : 'text-[16px]'} ${done ? 'text-muted line-through' : ''}`}>
          {x.priority >= 2 && !done && <span className="mr-1 text-hol">{'!'.repeat(x.priority - 1)}</span>}
          {x.title}
        </span>
        {sp.total > 0 && !done && <span className="tabular shrink-0 text-[12px] font-bold text-muted">{fmtNumber(sp.done)}/{fmtNumber(sp.total)}</span>}
        {x.repeatRule && <span aria-label={t('tasks.repeats')} className="shrink-0 text-[12px] text-muted">↻</span>}
        <span className={`tabular shrink-0 text-[12px] font-extrabold ${tone}`}>{meta}</span>
      </Link>
    </div>
  );
}
