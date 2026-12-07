import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useAllEntries, useCategories, useNow, useTask } from '../../app/data';
import { useReady } from '../../app/session';
import { Group, GroupRow } from '../../components/Group';
import { CheckIcon, PlusIcon } from '../../components/Icons';
import { PageSky, TopBar } from '../../components/TopBar';
import { entriesForTask, reopenTask, toggleSubtask } from '../../db/ops';
import { dayKey } from '../../domain/dates';
import { isOverdue, subtaskProgress } from '../../domain/tasks';
import { fmtDay, fmtNumber, fmtPct, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';
import { DoneBloom } from './Bloom';
import { useCompleteTask } from './TaskRow';
import { remindLabel } from '../reminders/remindLabel';

const rise = (d: number) => ({ animation: `rise .6s cubic-bezier(.2,.8,.2,1) ${d}s both` });
const cardCls = 'rounded-[26px] border border-border bg-card';

/** Task detail (design TaskS). */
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
  if (rec === null) return <TopBar fallback="/tasks" />;
  const x = rec.data;
  const cat = x.categoryId ? cats.byId.get(x.categoryId) : undefined;
  const sp = subtaskProgress(x);
  const done = x.doneAt !== null;
  const overdue = isOverdue(x, now);
  const edit = () => capture.open({ kind: 'task', editId: rec.id });
  const kicker = [cat?.data.name, x.priority > 0 ? t(`tasks.pk${x.priority}`) : null].filter(Boolean).join(' · ');

  const onComplete = () => {
    if (done) return void reopenTask(repo, rec.id);
    setPopping(true);
    setTimeout(() => void complete(rec.id, x.title).finally(() => setPopping(false)), 600);
  };

  return (
    <div className="relative mx-auto flex w-full max-w-[640px] flex-col gap-3.5 lg:mx-0">
      <PageSky />
      <TopBar fallback="/tasks" right={
        <button onClick={onComplete} className={`flex h-11 items-center gap-2 rounded-full px-[18px] text-[14px] font-bold ${done ? 'border border-border bg-card text-text' : 'bg-accent text-on'}`}>
          {popping && <DoneBloom size={20} burst />}
          {done ? t('tasks.reopen') : t('tasks.complete')}
        </button>
      } />
      <button onClick={edit} className="relative px-1 text-left">
        {kicker && <p className="m-0 text-[13px] font-bold tracking-[0.06em] uppercase" style={{ color: cat ? `var(--${cat.data.colour})` : 'var(--muted)' }}>{kicker}</p>}
        <h1 className={`m-0 mt-0.5 text-[28px] leading-[1.15] font-extrabold ${done ? 'text-muted line-through' : ''}`}>{x.title}</h1>
      </button>

      {sp.total > 0 && (
        <section className={`${cardCls} relative flex flex-col gap-2.5 px-4 py-3 shadow-[0_8px_20px_var(--shadow)]`} style={rise(0.05)}>
          <div className="flex items-baseline justify-between">
            <h2 className="m-0 text-[17px] font-extrabold">{t('capture.subtasks')}</h2>
            <span className="tabular text-[13px] font-bold text-muted">{fmtNumber(sp.done)}/{fmtNumber(sp.total)} · {fmtPct(sp.share)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-[4px] bg-fill">
            <div className="h-full origin-left rounded-[4px] bg-accent transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]" style={{ transform: `scaleX(${sp.share})` }} />
          </div>
          {x.subtasks.map((s) => (
            <button key={s.id} onClick={() => void toggleSubtask(repo, rec.id, s.id)} aria-pressed={s.done} className="flex min-h-11 items-center gap-3 text-left">
              <span className={`flex size-[22px] shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-accent text-on' : 'border-2 border-muted opacity-60'}`}>{s.done && <CheckIcon size={12} />}</span>
              <span className={`text-[15px] ${s.done ? 'text-muted line-through' : ''}`}>{s.title}</span>
            </button>
          ))}
        </section>
      )}

      <Group style={rise(0.12)}>
        <GroupRow label={t('capture.due')} onClick={edit} chevron muted={x.dueAt === null}
          value={<span className={overdue ? 'font-semibold text-hol' : ''}>{x.dueAt === null ? t('capture.noDue') : `${fmtDay(t, x.dueAt, now)}${x.allDay ? '' : `, ${fmtTime(x.dueAt)}`}`}</span>} />
        <GroupRow label={t('tasks.reminder')} onClick={edit} chevron muted={!x.remind} value={remindLabel(t, x.remind, now)} />
        <GroupRow label={t('capture.repeat')} onClick={edit} chevron
          value={x.repeatRule ? t(`repeat.everyN_${x.repeatRule.freq}`, { count: x.repeatRule.interval }) : t('repeat.never')} />
      </Group>

      <button onClick={edit} className={`${cardCls} relative flex flex-col gap-1.5 px-[18px] py-3 text-left`} style={rise(0.19)}>
        <h2 className="m-0 text-[15px] font-extrabold">{t('capture.notes')}</h2>
        {x.notes.trim()
          ? <div className="md text-[14px] leading-[1.45] text-muted"><ReactMarkdown remarkPlugins={[remarkGfm]}>{x.notes}</ReactMarkdown></div>
          : <p className="m-0 text-[14px] text-muted">{t('tasks.noNotes')}</p>}
        {x.tags.length > 0 && <p className="m-0 text-[13px] font-bold text-muted">{x.tags.map((g) => `#${g}`).join(' ')}</p>}
      </button>

      <section className={`${cardCls} relative flex flex-col gap-2 px-[18px] py-3`} style={rise(0.26)}>
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 text-[15px] font-extrabold">{t('tasks.journalLinks')}</h2>
          <span className="tabular text-[13px] text-muted">{t('tasks.entries', { count: links.length })}</span>
        </div>
        {links.map((e) => (
          <Link key={e.id} to={`/journal?day=${dayKey(e.data.timestamp)}`} className="flex gap-2.5 text-[13px] no-underline">
            <span className="tabular w-10 shrink-0 font-bold text-muted">{fmtTime(e.data.timestamp)}</span>
            <span className="flex-1">{e.data.text || e.data.promptAnswers.map((a) => a.answer).join(' · ')}</span>
          </Link>
        ))}
        <button onClick={() => capture.open({ kind: 'journal', taskId: rec.id })} className="flex min-h-11 items-center gap-2 text-[15px] font-bold text-accent"><PlusIcon size={18} />{t('tasks.logEntry')}</button>
      </section>
    </div>
  );
}
