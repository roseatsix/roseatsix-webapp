import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { bareInput, Group, GroupField, GroupRow } from '../../components/Group';
import { CloseIcon, MinusIcon, PlusIcon } from '../../components/Icons';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { parseTags } from '../../domain/tags';
import type { Priority, RepeatRule, Subtask, Task } from '../../domain/types';
import { fmtDay, fmtNumber, fmtTime, weekdayNames } from '../../i18n/format';
import { fromInputs, toDateInput, toTimeInput } from './inputs';
import { CategoryChips, PickerPill } from './Pickers';
import { REMIND_BEFORE } from '../../domain/reminders';
import { beforeLabel } from '../reminders/remindLabel';

export interface TaskPrefill {
  editId?: string;
  dueAt?: number;
  categoryId?: string | null;
}

type Freq = RepeatRule['freq'] | 'never';

/** Task capture (design CaptureS: title, due date, subtasks and reminder) in the grouped-row style. */
export function TaskForm({ prefill, onDone, registerSave }: {
  prefill: TaskPrefill;
  onDone: (id: string) => void;
  registerSave: (fn: (() => Promise<void>) | null, canSave: boolean) => void;
}) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const [loaded, setLoaded] = useState(!prefill.editId);
  const [base, setBase] = useState<Task | null>(null);
  const [title, setTitle] = useState('');
  const [catId, setCatId] = useState<string | null>(prefill.categoryId ?? null);
  const [date, setDate] = useState<string>(prefill.dueAt !== undefined ? toDateInput(prefill.dueAt) : '');
  const [time, setTime] = useState(''); // empty = all day
  const [priority, setPriority] = useState<Priority>(0);
  const [freq, setFreq] = useState<Freq>('never');
  const [every, setEvery] = useState(1);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSub, setNewSub] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  // Reminder: 'none', 'b<minutes before>' or 'custom' (+ customAt as date and time inputs).
  const [remind, setRemind] = useState('none');
  const [customDate, setCustomDate] = useState('');
  const [customTime, setCustomTime] = useState('09:00');

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<Task>('tasks', prefill.editId).then((r) => {
      if (r) {
        const x = r.data;
        setBase(x);
        setTitle(x.title);
        setCatId(x.categoryId);
        if (x.dueAt !== null) {
          setDate(toDateInput(x.dueAt));
          setTime(x.allDay ? '' : toTimeInput(x.dueAt));
        }
        setPriority(x.priority);
        setFreq(x.repeatRule?.freq ?? 'never');
        setEvery(x.repeatRule?.interval ?? 1);
        setWeekdays(x.repeatRule?.weekdays ?? []);
        setSubtasks(x.subtasks);
        setNotes(x.notes);
        setTags(x.tags.map((g) => `#${g}`).join(' '));
        if (x.remind && 'at' in x.remind) {
          setRemind('custom');
          setCustomDate(toDateInput(x.remind.at));
          setCustomTime(toTimeInput(x.remind.at));
        } else if (x.remind) setRemind(`b${x.remind.before}`);
      }
      setLoaded(true);
    });
  }, [prefill.editId, repo]);

  useEffect(() => {
    const save = async () => {
      const subs = newSub.trim() ? [...subtasks, { id: newId(), title: newSub.trim(), done: false }] : subtasks;
      const dueAt = date ? (time ? fromInputs(date, time) : startOfDay(fromInputs(date))) : null;
      const repeatRule: RepeatRule | null = freq === 'never' || !date ? null : { freq, interval: Math.max(1, every), ...(freq === 'weekly' && weekdays.length ? { weekdays } : {}) };
      const task: Task = {
        reminderIds: base?.reminderIds ?? [],
        remind: remind === 'custom' ? (customDate ? { at: fromInputs(customDate, customTime || '09:00') } : null)
          : remind.startsWith('b') && dueAt !== null ? { before: Number(remind.slice(1)) } : null,
        links: base?.links ?? [],
        doneAt: base?.doneAt ?? null,
        title: title.trim(),
        notes,
        dueAt,
        allDay: dueAt !== null && !time,
        priority,
        categoryId: catId,
        repeatRule,
        subtasks: subs,
        tags: parseTags(tags)
      };
      const id = prefill.editId ?? newId();
      await repo.put<Task>('tasks', id, task);
      toast({ text: t('capture.saved') }, 2000);
      onDone(id);
    };
    registerSave(loaded ? save : null, loaded && title.trim().length > 0);
  }, [base, catId, date, every, freq, loaded, newSub, notes, onDone, prefill.editId, priority, registerSave, repo, subtasks, t, tags, time, title, toast, weekdays, remind, customDate, customTime]);

  const days = weekdayNames('narrow');
  const addSub = () => {
    if (!newSub.trim()) return;
    setSubtasks([...subtasks, { id: newId(), title: newSub.trim(), done: false }]);
    setNewSub('');
  };
  const dueTs = date ? fromInputs(date, time || undefined) : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Group>
        <GroupField label={t('capture.titleLabel')}>
          <input autoFocus={!prefill.editId} className={bareInput} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('capture.titlePlaceholder')} />
        </GroupField>
      </Group>
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={t('tasks.noCategory')} label={t('capture.category')} />
      <Group>
        <GroupRow label={t('capture.due')}>
          <span className="flex items-center gap-1">
            <PickerPill text={dueTs === null ? t('capture.noDue') : fmtDay(t, dueTs)}>
              <input type="date" aria-label={t('capture.dueDate')} value={date} onChange={(e) => setDate(e.target.value)} />
            </PickerPill>
            {date && (
              <button type="button" aria-label={t('capture.clear')} onClick={() => { setDate(''); setTime(''); setFreq('never'); }} className="flex size-11 items-center justify-center"><span className="flex size-[30px] items-center justify-center rounded-full bg-fill text-muted"><CloseIcon size={13} /></span></button>
            )}
          </span>
        </GroupRow>
        {date && (
          <GroupRow label={t('capture.dueTime')}>
            <span className="flex items-center gap-1">
              <PickerPill text={time && dueTs !== null ? fmtTime(dueTs) : t('capture.allDay')}>
                <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => setTime(e.target.value)} />
              </PickerPill>
              {time && <button type="button" aria-label={t('capture.allDay')} onClick={() => setTime('')} className="flex size-11 items-center justify-center"><span className="flex size-[30px] items-center justify-center rounded-full bg-fill text-muted"><CloseIcon size={13} /></span></button>}
            </span>
          </GroupRow>
        )}
        <GroupRow label={t('capture.priority')}>
          <PickerPill muted text={t(`priority.${priority}`)}>
            <select aria-label={t('capture.priority')} value={priority} onChange={(e) => setPriority(Number(e.target.value) as Priority)}>
              {[0, 1, 2, 3].map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
            </select>
          </PickerPill>
        </GroupRow>
        {date && (
          <GroupRow label={t('capture.repeat')}>
            <PickerPill muted text={freq === 'never' ? t('repeat.never') : t(`repeat.everyN_${freq}`, { count: every })}>
              <select aria-label={t('capture.repeat')} value={freq} onChange={(e) => setFreq(e.target.value as Freq)}>
                {(['never', 'daily', 'weekly', 'monthly', 'yearly'] as const).map((f) => <option key={f} value={f}>{t(`repeat.${f}`)}</option>)}
              </select>
            </PickerPill>
          </GroupRow>
        )}
        {date && freq !== 'never' && (
          <GroupRow label={t('capture.interval')}>
            <span className="flex items-center gap-1">
              <button type="button" aria-label={t('capture.fewer')} onClick={() => setEvery(Math.max(1, every - 1))} className="flex size-11 items-center justify-center"><span className="flex size-[34px] items-center justify-center rounded-full bg-fill"><MinusIcon /></span></button>
              <span className="tabular min-w-6 text-center text-[16px] font-bold">{fmtNumber(every)}</span>
              <button type="button" aria-label={t('capture.more')} onClick={() => setEvery(Math.min(99, every + 1))} className="flex size-11 items-center justify-center"><span className="flex size-[34px] items-center justify-center rounded-full bg-fill"><PlusIcon size={16} /></span></button>
            </span>
          </GroupRow>
        )}
        {date && freq === 'weekly' && (
          <div role="group" aria-label={t('capture.repeatOn')} className="grid grid-cols-7 px-2 py-1">
            {days.map((d, i) => {
              const on = weekdays.includes(i);
              return (
                <button key={i} type="button" aria-pressed={on} onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== i) : [...weekdays, i].sort())} className="flex h-11 items-center justify-center">
                  <span className={`flex size-[34px] items-center justify-center rounded-full text-[13px] font-bold ${on ? 'bg-accent text-on' : 'bg-fill'}`}>{d}</span>
                </button>
              );
            })}
          </div>
        )}
        <GroupRow label={t('tasks.reminder')}>
          <PickerPill muted={remind === 'none'} text={remind === 'custom' ? t('tasks.remindCustom') : remind.startsWith('b') && date ? beforeLabel(t, Number(remind.slice(1))) : t('tasks.remindNone')}>
            <select aria-label={t('tasks.reminder')} value={remind.startsWith('b') && !date ? 'none' : remind}
              onChange={(e) => {
                setRemind(e.target.value);
                if (e.target.value === 'custom' && !customDate) setCustomDate(date || toDateInput(Date.now()));
              }}>
              <option value="none">{t('tasks.remindNone')}</option>
              {date && REMIND_BEFORE.map((n) => <option key={n} value={`b${n}`}>{beforeLabel(t, n)}</option>)}
              <option value="custom">{t('tasks.remindCustom')}</option>
            </select>
          </PickerPill>
        </GroupRow>
        {remind === 'custom' && (
          <GroupRow label={t('tasks.remindCustom')}>
            <span className="flex items-center gap-1.5">
              <PickerPill text={customDate ? fmtDay(t, fromInputs(customDate), Date.now()) : '—'}>
                <input type="date" aria-label={t('capture.due')} value={customDate} onChange={(e) => setCustomDate(e.target.value)} />
              </PickerPill>
              <PickerPill text={customTime}>
                <input type="time" aria-label={t('capture.time')} value={customTime} onChange={(e) => setCustomTime(e.target.value)} />
              </PickerPill>
            </span>
          </GroupRow>
        )}
      </Group>
      <Group>
        <div className="px-4 pt-3 pb-1 text-[15px] font-extrabold">{t('capture.subtasks')}</div>
        {subtasks.map((s) => (
          <div key={s.id} className="flex min-h-12 items-center gap-3 pl-4">
            <span aria-hidden="true" className="size-[22px] shrink-0 rounded-full border-2 border-muted opacity-60" />
            <input className={bareInput} value={s.title} aria-label={t('capture.subtaskPlaceholder')} onChange={(e) => setSubtasks(subtasks.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} />
            <button type="button" aria-label={t('common.delete')} onClick={() => setSubtasks(subtasks.filter((x) => x.id !== s.id))} className="flex size-11 shrink-0 items-center justify-center">
              <span className="flex size-[30px] items-center justify-center rounded-full bg-fill text-muted"><MinusIcon size={14} /></span>
            </button>
          </div>
        ))}
        <div className="flex min-h-12 items-center gap-3 pl-4">
          <span aria-hidden="true" className="shrink-0 text-accent"><PlusIcon size={20} /></span>
          <input className={bareInput} value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder={t('capture.addSubtask')} aria-label={t('capture.addSubtask')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }} onBlur={addSub} />
        </div>
      </Group>
      <Group>
        <GroupField label={t('capture.notes')}>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${bareInput} resize-none`} />
        </GroupField>
        <GroupRow label={t('capture.tagsRow')}>
          <input className={`${bareInput} max-w-[60%] text-right`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" aria-label={t('capture.tags')} />
        </GroupRow>
      </Group>
    </div>
  );
}

