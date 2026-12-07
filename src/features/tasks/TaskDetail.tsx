import type React from 'react';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useAllEntries, useCategories, useNow, useTask } from '../../app/data';
import { useReady } from '../../app/session';
import { CheckIcon } from '../../components/Icons';
import { Card, Pill, ScreenHeader } from '../../components/ui';
import { entriesForTask, reopenTask, toggleSubtask } from '../../db/ops';
import { dayKey } from '../../domain/dates';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import { fmtDateTime, fmtDay, fmtNumber, fmtPct, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { CompletionBloom } from './Bloom';
import { useCompleteTask } from './TaskRow';

export function TaskDetail() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { repo } = useReady();
  const rec = useTask(id);
  const cats = useCategories();
  const entries = useAllEntries();
  const now = useNow();
  const capture = useCapture();
  const complete = useCompleteTask();
  const [popping, setPopping] = useState(false);
  const links = useMemo(() => (id ? entriesForTask(entries, id) : []), [entries, id]);

  if (rec === undefined) return null;
  if (rec === null) return <ScreenHeader title={t('tasks.title')} back="/tasks" />;
  const x = rec.data;
  const cat = x.categoryId ? cats.byId.get(x.categoryId) : undefined;
  const sp = subtaskProgress(x);
  const done = x.doneAt !== null;
  const overdue = isOverdue(x, now);

  const onComplete = () => {
    if (done) return void reopenTask(repo, rec.id);
    setPopping(true);
    setTimeout(() => void complete(rec.id, x.title).then(() => setPopping(false)), 550);
  };

  return (
    <>
      <ScreenHeader back="/tasks" kicker={cat?.data.name} title={x.title}
        right={<Pill variant="soft" onClick={() => capture.open({ kind: 'task', editId: rec.id })}>{t('common.edit')}</Pill>} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4">
          <Card large className="rise grid grid-cols-3 gap-3 p-4" style={{ '--i': 0 }}>
            <Meta label={t('capture.due')} value={x.dueAt === null ? t('capture.noDue') : `${fmtDay(t, x.dueAt, now)}${x.allDay ? '' : ` · ${fmtTime(x.dueAt)}`}`} warn={overdue} />
            <Meta label={t('capture.priority')} value={t(`priority.${x.priority}`)} />
            <Meta label={t('capture.repeat')} value={x.repeatRule ? t(`repeat.everyN_${x.repeatRule.freq}`, { count: x.repeatRule.interval }) : t('repeat.never')} />
          </Card>
          {sp.total > 0 && (
            <Card large className="rise overflow-hidden" style={{ '--i': 1 }}>
              <div className="flex flex-col gap-2 px-4 pt-4 pb-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="m-0 text-[16px] font-extrabold">{t('capture.subtasks')}</h2>
                  <span className="tabular text-[13px] font-bold text-muted">{t('tasks.progress', { done: fmtNumber(sp.done), total: fmtNumber(sp.total), pct: fmtPct(sp.share) })}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-fill">
                  <div className="h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]" style={{ transform: `scaleX(${sp.share})` }} />
                </div>
              </div>
              {x.subtasks.map((s) => (
                <button key={s.id} onClick={() => void toggleSubtask(repo, rec.id, s.id)} aria-pressed={s.done}
                  className="flex min-h-[52px] w-full items-center gap-3 border-t border-line px-4 text-left">
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${s.done ? 'border-accent bg-accent text-on' : 'border-muted'}`}>{s.done && <CheckIcon size={13} />}</span>
                  <span className={`text-[15px] ${s.done ? 'text-muted line-through' : ''}`}>{s.title}</span>
                </button>
              ))}
            </Card>
          )}
          <Card large className="rise p-4" style={{ '--i': 2 }}>
            <h2 className="m-0 mb-2 text-[16px] font-extrabold">{t('capture.notes')}</h2>
            {x.notes.trim() ? (
              <div className="md text-[15px] leading-relaxed"><ReactMarkdown remarkPlugins={[remarkGfm]}>{x.notes}</ReactMarkdown></div>
            ) : (
              <p className="m-0 text-[14px] text-muted">{t('tasks.noNotes')}</p>
            )}
            {x.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">{x.tags.map((g) => <span key={g} className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-bold text-muted">#{g}</span>)}</div>
            )}
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Card large className="rise overflow-hidden" style={{ '--i': 3 }}>
            <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
              <h2 className="m-0 text-[16px] font-extrabold">{t('tasks.journalLinks')}</h2>
              <span className="tabular text-[13px] font-bold text-muted">{t('tasks.entries', { count: links.length })}</span>
            </div>
            {links.map((e) => (
              <Link key={e.id} to={`/journal?day=${dayKey(e.data.timestamp)}`} className="flex flex-col gap-0.5 border-t border-line px-4 py-3 no-underline">
                <span className="tabular text-[12px] font-bold text-muted">{fmtDateTime(e.data.timestamp)}</span>
                <span className="line-clamp-2 text-[15px]">{e.data.text || e.data.promptAnswers.map((a) => a.answer).join(' · ')}</span>
              </Link>
            ))}
            <div className="border-t border-line p-3">
              <Pill variant="soft" className="w-full" onClick={() => capture.open({ kind: 'journal', taskId: rec.id })}>{t('tasks.logEntry')}</Pill>
            </div>
          </Card>
          <Card large className="rise flex items-center justify-between gap-3 p-4" style={{ '--i': 4 }}>
            <span className="text-[15px] font-bold">{t('tasks.reminder')}</span>
            <span className="text-[13px] font-bold text-muted">{t('tasks.phase3')}</span>
          </Card>
          <button onClick={onComplete}
            className={`relative min-h-[52px] rounded-full px-6 text-[17px] font-extrabold shadow-card ${done ? 'bg-fill text-text' : 'bg-accent text-on'}`}>
            {popping && <CompletionBloom size={40} />}
            <span style={popping ? { opacity: 0 } : undefined}>{done ? t('tasks.reopen') : t('tasks.complete')}</span>
          </button>
        </div>
      </div>
    </>
  );
}

function Meta({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate text-[12px] font-bold text-muted">{label}</span>
      <span className={`tabular text-[15px] font-extrabold ${warn ? 'text-hol' : ''}`}>{value}</span>
    </div>
  );
}
