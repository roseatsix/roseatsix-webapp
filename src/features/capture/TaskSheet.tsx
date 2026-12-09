import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, CalendarCheck, CalendarDays, Check, Clock, Flag, Repeat } from 'lucide-react';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, FieldCard, fieldInput, Label } from '../../components/ui';
import { DEFAULT_NOTIFY } from '../../db/types';
import { newId } from '../../db/ops';
import { addDays, startOfDay } from '../../domain/dates';
import { DEFAULT_REMIND_TIME, REMIND_BEFORE, type TaskRemind } from '../../domain/reminders';
import type { Priority, RepeatRule, Task } from '../../domain/types';
import { beforeLabel, repeatLabel } from '../reminders/remindLabel';
import { fromInputs, toDateInput, toTimeInput } from './inputs';
import { SheetTool } from './JournalSheet';

export interface TaskPrefill {
  editId?: string;
  dueAt?: number;
  categoryId?: string | null;
}

type Due = 'none' | 'today' | 'tomorrow' | 'pick';
const FREQS: (RepeatRule['freq'] | 'never')[] = ['never', 'daily', 'weekly', 'monthly', 'yearly'];

export function emptyTask(): Task {
  return { title: '', notes: '', dueAt: null, allDay: true, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], remind: null, subtasks: [], doneAt: null, tags: [], links: [] };
}

const dueInput = `${fieldInput} tnum block min-h-6 min-w-0`;

/** Quick task (design sh_task): title, due (Today / Tomorrow / Pick), priority, Reminder and Repeat, Save. */
export function TaskSheet({ prefill, onBack, onClose }: { prefill: TaskPrefill; onBack?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const { settings } = useSettings();
  const toast = useToast();
  const [base, setBase] = useState<Task>(() => ({ ...emptyTask(), categoryId: prefill.categoryId ?? null }));
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<Due>(prefill.dueAt !== undefined ? 'pick' : 'none');
  const [date, setDate] = useState(prefill.dueAt !== undefined ? toDateInput(prefill.dueAt) : toDateInput(Date.now()));
  const [time, setTime] = useState('');
  const [priority, setPriority] = useState<Priority>(0);
  const [remind, setRemind] = useState<TaskRemind | null | undefined>(undefined); // undefined = default
  const [repeat, setRepeat] = useState<RepeatRule['freq'] | 'never'>('never');
  const [view, setView] = useState<'main' | 'remind' | 'repeat'>('main');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<Task>('tasks', prefill.editId).then((r) => {
      if (!r) return;
      const x = r.data;
      setBase(x);
      setTitle(x.title);
      if (x.dueAt !== null) {
        setDue('pick');
        setDate(toDateInput(x.dueAt));
        setTime(x.allDay ? '' : toTimeInput(x.dueAt));
      }
      setPriority(x.priority);
      setRemind(x.remind ?? null);
      setRepeat(x.repeatRule?.freq ?? 'never');
    });
  }, [prefill.editId, repo]);

  const today = startOfDay(Date.now());
  const dueDay = due === 'today' ? today : due === 'tomorrow' ? addDays(today, 1) : due === 'pick' && date ? fromInputs(date) : null;
  const dueAt = dueDay === null ? null : time ? fromInputs(toDateInput(dueDay), time) : dueDay;
  const defBefore = (settings.notify ?? DEFAULT_NOTIFY).taskBefore;
  const effRemind: TaskRemind | null = remind === undefined ? (dueAt !== null && time && defBefore !== null ? { before: defBefore } : null) : remind;

  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const rule: RepeatRule | null = repeat === 'never' || dueAt === null ? null : { ...(base.repeatRule?.freq === repeat ? base.repeatRule : {}), freq: repeat, interval: base.repeatRule?.freq === repeat ? base.repeatRule.interval : 1 };
      const task: Task = { ...base, title: title.trim(), dueAt, allDay: !time, priority, remind: effRemind, repeatRule: rule };
      await repo.put<Task>('tasks', prefill.editId ?? newId(), task);
      toast({ text: t('capture.saved') });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  if (view !== 'main')
    return (
      <Sheet onClose={onClose} label={t('capture.task')}>
        <SheetHeader title={t(view === 'remind' ? 'tasks.reminder' : 'capture.repeat')} onBack={() => setView('main')} onClose={onClose} />
        {view === 'remind' && (
            <FieldCard label={t('capture.dueTime')} icon={Clock} className="mb-2">
              <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => setTime(e.target.value)} className={`${fieldInput} tnum`} />
            </FieldCard>
        )}
        <div className="flex flex-col">
          {view === 'remind'
            ? [null, ...REMIND_BEFORE].map((b) => (
                <OptionRow key={String(b)} on={b === null ? effRemind === null : !!effRemind && 'before' in effRemind && effRemind.before === b}
                  label={b === null ? t('tasks.remindNone') : beforeLabel(t, b)}
                  onClick={() => { setRemind(b === null ? null : { before: b }); if (b !== null && !time) setTime(DEFAULT_REMIND_TIME); else setView('main'); }} />
              ))
            : FREQS.map((f) => (
                <OptionRow key={f} on={repeat === f} label={t(`repeat.${f}`)} onClick={() => { setRepeat(f); setView('main'); }} />
              ))}
        </div>
        {view === 'remind' && <Button size="lg" full icon={Check} onClick={() => setView('main')}>{t('common.done')}</Button>}
      </Sheet>
    );

  return (
    <Sheet onClose={onClose} label={t('capture.task')}>
      <SheetHeader title={t('capture.task')} onBack={onBack} onClose={onClose} />
      <input aria-label={t('capture.titleLabel')} placeholder={t('capture.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus
        onKeyDown={(e) => e.key === 'Enter' && void save()}
        className="h-[60px] w-full rounded-[22px] border-0 bg-bg px-[18px] text-[18px] font-semibold text-ink outline-none" />
      <div>
        <Label>{t('capture.due')}</Label>
        <ChipRow wrap>
          <Chip on={due === 'today'} onClick={() => setDue(due === 'today' ? 'none' : 'today')}>{t('common.today')}</Chip>
          <Chip on={due === 'tomorrow'} onClick={() => setDue(due === 'tomorrow' ? 'none' : 'tomorrow')}>{t('common.tomorrow')}</Chip>
          <Chip on={due === 'pick'} icon={CalendarCheck} onClick={() => setDue(due === 'pick' ? 'none' : 'pick')}>{t('capture.pick')}</Chip>
        </ChipRow>
        <div className="mt-2.5 flex gap-2">
          {due === 'pick' && (
            <FieldCard label={t('capture.dueDate')} icon={CalendarDays} className="min-w-0 flex-1">
              <input type="date" aria-label={t('capture.dueDate')} value={date} onChange={(e) => setDate(e.target.value)} className={dueInput} />
            </FieldCard>
          )}
          <FieldCard label={t('capture.dueTime')} icon={Clock} className="min-w-0 flex-1">
            {/* A time with no day picked means today. */}
            <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => { setTime(e.target.value); if (e.target.value && due === 'none') setDue('today'); }} className={dueInput} />
          </FieldCard>
        </div>
      </div>
      <div>
        <Label>{t('capture.priority')}</Label>
        <ChipRow wrap>
          {([1, 2, 3] as Priority[]).map((p) => (
            <Chip key={p} on={priority === p} icon={p === 3 ? Flag : undefined} onClick={() => setPriority(priority === p ? 0 : p)}>{t(`priority.${p}`)}</Chip>
          ))}
        </ChipRow>
      </div>
      <div className="flex gap-2">
        <SheetTool icon={Bell} on={!!effRemind} label={effRemind && 'before' in effRemind ? beforeLabel(t, effRemind.before) : t('tasks.reminder')} disabled={dueAt === null} onClick={() => setView('remind')} />
        <SheetTool icon={Repeat} on={repeat !== 'never'} label={repeat !== 'never' ? repeatLabel(t, { freq: repeat, interval: 1 }) : t('capture.repeat')} disabled={dueAt === null} onClick={() => setView('repeat')} />
      </div>
      <Button size="lg" full icon={Check} disabled={!title.trim() || busy} onClick={() => void save()}>{t('common.save')}</Button>
    </Sheet>
  );
}

export function OptionRow({ label, on, onClick, sub }: { label: string; on: boolean; onClick: () => void; sub?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className="flex min-h-[60px] items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-[16px] font-semibold text-ink last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {sub && <span className="block text-[13px] font-normal text-mut">{sub}</span>}
      </span>
      {on && <Check size={22} className="text-acc" />}
    </button>
  );
}
