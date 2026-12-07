import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Segmented } from '../../components/Segmented';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { parseTags } from '../../domain/tags';
import type { Priority, RepeatRule, Subtask, Task } from '../../domain/types';
import { weekdayNames } from '../../i18n/format';
import { CategoryChips } from './CategoryChips';
import { fromInputs, inputCls, labelCls, toDateInput, toTimeInput } from './inputs';

export interface TaskPrefill {
  editId?: string;
  dueAt?: number;
  categoryId?: string | null;
}

type Freq = RepeatRule['freq'] | 'never';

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
  const [hasDue, setHasDue] = useState(prefill.dueAt !== undefined);
  const [date, setDate] = useState(toDateInput(prefill.dueAt ?? Date.now()));
  const [time, setTime] = useState(''); // empty = all day
  const [priority, setPriority] = useState<Priority>(0);
  const [freq, setFreq] = useState<Freq>('never');
  const [every, setEvery] = useState(1);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSub, setNewSub] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<Task>('tasks', prefill.editId).then((r) => {
      if (r) {
        const x = r.data;
        setBase(x);
        setTitle(x.title);
        setCatId(x.categoryId);
        setHasDue(x.dueAt !== null);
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
      }
      setLoaded(true);
    });
  }, [prefill.editId, repo]);

  useEffect(() => {
    const save = async () => {
      const subs = newSub.trim() ? [...subtasks, { id: newId(), title: newSub.trim(), done: false }] : subtasks;
      const dueAt = hasDue ? (time ? fromInputs(date, time) : startOfDay(fromInputs(date))) : null;
      const repeatRule: RepeatRule | null = freq === 'never' || !hasDue ? null : { freq, interval: Math.max(1, every), ...(freq === 'weekly' && weekdays.length ? { weekdays } : {}) };
      const task: Task = {
        ...(base ?? { reminderIds: [], links: [], doneAt: null }),
        title: title.trim(),
        notes,
        dueAt,
        allDay: hasDue && !time,
        priority,
        categoryId: catId,
        repeatRule,
        subtasks: subs,
        tags: parseTags(tags)
      } as Task;
      const id = prefill.editId ?? newId();
      await repo.put<Task>('tasks', id, task);
      toast({ text: t('capture.saved') }, 2000);
      onDone(id);
    };
    registerSave(loaded ? save : null, loaded && title.trim().length > 0);
  }, [base, catId, date, freq, hasDue, every, loaded, newSub, notes, onDone, prefill.editId, priority, registerSave, repo, subtasks, t, tags, time, title, toast, weekdays]);

  const days = weekdayNames('narrow');
  const addSub = () => {
    if (!newSub.trim()) return;
    setSubtasks([...subtasks, { id: newId(), title: newSub.trim(), done: false }]);
    setNewSub('');
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.titleLabel')}</span>
        <input autoFocus={!prefill.editId} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('capture.titlePlaceholder')} />
      </label>
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={t('tasks.noCategory')} label={t('capture.category')} />

      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.due')}</span>
        <Segmented label={t('capture.due')} value={hasDue ? 'date' : 'none'} onChange={(v) => setHasDue(v === 'date')}
          options={[{ value: 'none', label: t('capture.noDue') }, { value: 'date', label: t('capture.date') }]} />
        {hasDue && (
          <div className="grid grid-cols-2 gap-3">
            <input type="date" aria-label={t('capture.date')} className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            <input type="time" aria-label={t('capture.dueTime')} className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        )}
        {hasDue && !time && <span className="px-1 text-[13px] text-muted">{t('capture.allDay')}</span>}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.priority')}</span>
        <Segmented label={t('capture.priority')} value={String(priority) as '0'} onChange={(v) => setPriority(Number(v) as Priority)}
          options={(['0', '1', '2', '3'] as const).map((p) => ({ value: p, label: t(`priority.${p}`) }))} />
      </div>

      {hasDue && (
        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>{t('capture.repeat')}</span>
          <select className={inputCls} value={freq} onChange={(e) => setFreq(e.target.value as Freq)}>
            {(['never', 'daily', 'weekly', 'monthly', 'yearly'] as const).map((f) => <option key={f} value={f}>{t(`repeat.${f}`)}</option>)}
          </select>
          {freq !== 'never' && (
            <label className="flex items-center gap-3 px-1">
              <span className="text-[15px]">{t('repeat.every')}</span>
              <input type="number" min={1} max={99} inputMode="numeric" className={`${inputCls} w-24`} value={every} onChange={(e) => setEvery(Number(e.target.value) || 1)} />
              <span className="text-[15px] text-muted">{t(`repeat.everyN_${freq}`, { count: every })}</span>
            </label>
          )}
          {freq === 'weekly' && (
            <div role="group" aria-label={t('repeat.on')} className="grid grid-cols-7 gap-1.5">
              {days.map((d, i) => {
                const on = weekdays.includes(i);
                return (
                  <button key={i} type="button" aria-pressed={on} onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== i) : [...weekdays, i].sort())}
                    className={`min-h-11 rounded-full text-[14px] font-bold ${on ? 'bg-accent text-on' : 'border border-border bg-card'}`}>{d}</button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.subtasks')}</span>
        {subtasks.map((s) => (
          <div key={s.id} className="flex items-center gap-2">
            <input className={inputCls} value={s.title} aria-label={t('capture.subtaskPlaceholder')}
              onChange={(e) => setSubtasks(subtasks.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} />
            <button type="button" aria-label={t('common.delete')} onClick={() => setSubtasks(subtasks.filter((x) => x.id !== s.id))}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-[20px] font-bold text-hol">−</button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <input className={inputCls} value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder={t('capture.subtaskPlaceholder')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }} />
          <button type="button" aria-label={t('capture.addSubtask')} onClick={addSub}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-[22px] font-bold text-on">+</button>
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.notes')}</span>
        <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-[18px] border border-border bg-card p-4 text-[16px] outline-none focus:border-accent" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.tags')}</span>
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" />
      </label>
    </div>
  );
}
