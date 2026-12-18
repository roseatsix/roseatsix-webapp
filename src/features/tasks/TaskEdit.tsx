import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Bell, CalendarDays, Check, Clock, Flag, Plus, Repeat1, Tag, X } from 'lucide-react';
import { useCategories } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, FieldCard, fieldInput, Group, IconButton, Label, Row, SectionTitle } from '../../components/ui';
import { ReorderList } from '../../components/Reorder';
import { DEFAULT_NOTIFY } from '../../db/types';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { DEFAULT_REMIND_TIME, REMIND_BEFORE, type TaskRemind } from '../../domain/reminders';
import type { Priority, RepeatRule, Task } from '../../domain/types';
import { weekdayNames } from '../../i18n/format';
import { fromInputs, toDateInput, toTimeInput } from '../capture/inputs';
import { emptyTask, OptionRow } from '../capture/TaskSheet';
import { CategoryChips, TagPicker } from '../journal/parts';
import { beforeLabel, remindLabel, repeatLabel } from '../reminders/remindLabel';

const FREQS: RepeatRule['freq'][] = ['daily', 'weekly', 'monthly', 'yearly'];
/** Date and time inputs inside a FieldCard; a min height keeps an empty iPhone input visible. */
const dueInput = `${fieldInput} tnum block min-h-6 min-w-0`;

/** Full task form: `/tasks/new` and `/tasks/:id/edit`. */
export function TaskEdit() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo } = useReady();
  const { settings } = useSettings();
  const toast = useToast();
  const cats = useCategories();
  const [x, setX] = useState<Task>(() => ({ ...emptyTask(), categoryId: params.get('cat'), ...(params.get('due') ? { dueAt: Number(params.get('due')) } : {}) }));
  const [date, setDate] = useState(params.get('due') ? toDateInput(Number(params.get('due'))) : '');
  const [time, setTime] = useState('');
  const [remindSet, setRemindSet] = useState(false);
  const [sub, setSub] = useState('');
  const [sheet, setSheet] = useState<'remind' | 'repeat' | 'tags' | null>(null);

  useEffect(() => {
    if (!id) return;
    void repo.get<Task>('tasks', id).then((r) => {
      if (!r) return;
      setX(r.data);
      setRemindSet(true);
      if (r.data.dueAt !== null) {
        setDate(toDateInput(r.data.dueAt));
        setTime(r.data.allDay ? '' : toTimeInput(r.data.dueAt));
      }
    });
  }, [id, repo]);

  const set = (p: Partial<Task>) => setX((cur) => ({ ...cur, ...p }));
  const dueAt = date ? (time ? fromInputs(date, time) : startOfDay(fromInputs(date))) : null;
  const defBefore = (settings.notify ?? DEFAULT_NOTIFY).taskBefore;
  const remind: TaskRemind | null = remindSet ? (x.remind ?? null) : dueAt !== null && time && defBefore !== null ? { before: defBefore } : null;

  const save = async () => {
    if (!x.title.trim()) return;
    const subtasks = sub.trim() ? [...x.subtasks, { id: newId(), title: sub.trim(), done: false }] : x.subtasks;
    const task: Task = { ...x, title: x.title.trim(), dueAt, allDay: !time, remind: dueAt === null ? null : remind, repeatRule: dueAt === null ? null : x.repeatRule, subtasks };
    const saveId = id ?? newId();
    await repo.put<Task>('tasks', saveId, task);
    toast({ text: t('capture.saved') });
    navigate(`/tasks/${saveId}`, { replace: true });
  };
  const addSub = () => {
    if (!sub.trim()) return;
    set({ subtasks: [...x.subtasks, { id: newId(), title: sub.trim(), done: false }] });
    setSub('');
  };
  const names = weekdayNames('short');

  return (
    <SubPage narrow title={t(id ? 'capture.editTask' : 'capture.newTask')} back={id ? `/tasks/${id}` : '/tasks'}
      footer={<Button size="lg" full icon={Check} disabled={!x.title.trim()} onClick={() => void save()}>{t('common.save')}</Button>}>
      <FieldCard label={t('capture.titleLabel')}>
        <input value={x.title} onChange={(e) => set({ title: e.target.value })} autoFocus={!id} placeholder={t('capture.titleLabel')} className={fieldInput} />
      </FieldCard>

      <SectionTitle title={t('capture.due')} />
      <div className="flex items-center gap-2">
        <FieldCard label={t('capture.dueDate')} icon={CalendarDays} className="min-w-0 flex-1">
          <input type="date" aria-label={t('capture.dueDate')} value={date} onChange={(e) => { setDate(e.target.value); if (!e.target.value) setTime(''); }} className={dueInput} />
        </FieldCard>
        <FieldCard label={t('capture.dueTime')} icon={Clock} className="min-w-0 flex-1">
          {/* A time without a date means today. */}
          <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => { setTime(e.target.value); if (e.target.value && !date) setDate(toDateInput(Date.now())); }} className={dueInput} />
        </FieldCard>
        {date && <IconButton icon={X} label={t('capture.noDue')} className="-mr-2 shrink-0 text-mut" onClick={() => { setDate(''); setTime(''); }} />}
      </div>

      <SectionTitle title={t('capture.priority')} />
      <ChipRow wrap>
        {([1, 2, 3] as Priority[]).map((p) => (
          <Chip key={p} on={x.priority === p} icon={p === 3 ? Flag : undefined} onClick={() => set({ priority: x.priority === p ? 0 : p })}>{t(`priority.${p}`)}</Chip>
        ))}
      </ChipRow>

      <SectionTitle title={t('capture.category')} />
      <CategoryChips wrap cats={cats.active} value={x.categoryId} onChange={(c) => set({ categoryId: x.categoryId === c ? null : c })} />

      <div className="h-6" />
      <Group>
        <Row icon={Bell} title={t('tasks.reminder')} value={remindLabel(t, remind, Date.now())} chevron disabled={dueAt === null} onClick={() => setSheet('remind')} />
        <Row icon={Repeat1} title={t('capture.repeat')} value={repeatLabel(t, x.repeatRule)} chevron disabled={dueAt === null} onClick={() => setSheet('repeat')} />
        <Row icon={Tag} title={t('capture.tags')} sub={x.tags.join(', ') || undefined} chevron onClick={() => setSheet('tags')} />
      </Group>

      <SectionTitle title={t('capture.subtasks')} />
      {x.subtasks.length > 0 && (
        <Group className="mb-2.5">
          <ReorderList items={x.subtasks} keyOf={(s) => s.id} onChange={(subtasks) => set({ subtasks })}>
            {(s, grip) => (
              <div className="flex min-h-[58px] items-center gap-3.5 border-0 border-b border-solid border-ln">
                {grip}
                <input value={s.title} aria-label={t('capture.subtasks')} onChange={(e) => set({ subtasks: x.subtasks.map((y) => (y.id === s.id ? { ...y, title: e.target.value } : y)) })}
                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] font-semibold text-ink outline-none" />
                <IconButton icon={X} size={20} label={t('common.remove')} className="-mr-3 text-mut" onClick={() => set({ subtasks: x.subtasks.filter((y) => y.id !== s.id) })} />
              </div>
            )}
          </ReorderList>
        </Group>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addSub(); }}>
        <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder={t('tasks.addSubtask')} aria-label={t('tasks.addSubtask')}
          className="h-14 min-w-0 flex-1 rounded-[20px] border-0 bg-(--in) px-[18px] text-[16px] font-semibold text-ink outline-none" />
        <button type="submit" aria-label={t('common.add')} disabled={!sub.trim()} className="flex size-14 items-center justify-center rounded-full border-0 bg-acc text-onacc disabled:opacity-40"><Plus size={22} /></button>
      </form>

      <SectionTitle title={t('capture.notes')} />
      <FieldCard label={t('tasks.markdown')} tall>
        <textarea rows={4} value={x.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={t('capture.writeSomething')}
          className={`${fieldInput} field-sizing-content min-h-[4lh] resize-none leading-[1.4] font-medium`} />
      </FieldCard>

      {sheet === 'remind' && (
        <Sheet onClose={() => setSheet(null)} label={t('tasks.reminder')}>
          <SheetHeader title={t('tasks.reminder')} onClose={() => setSheet(null)} />
          <FieldCard label={t('capture.dueTime')} icon={Clock} className="mb-2">
            <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => setTime(e.target.value)} className={`${fieldInput} tnum`} />
          </FieldCard>
          <div className="flex flex-col">
            {[null, ...REMIND_BEFORE].map((b) => (
              <OptionRow key={String(b)} on={b === null ? remind === null : !!remind && 'before' in remind && remind.before === b}
                label={b === null ? t('tasks.remindNone') : beforeLabel(t, b)}
                onClick={() => { set({ remind: b === null ? null : { before: b } }); setRemindSet(true); if (b !== null && !time) setTime(DEFAULT_REMIND_TIME); else setSheet(null); }} />
            ))}
          </div>
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'repeat' && (
        <Sheet onClose={() => setSheet(null)} label={t('capture.repeat')}>
          <SheetHeader title={t('capture.repeat')} onClose={() => setSheet(null)} />
          <div className="flex flex-col">
            <OptionRow on={!x.repeatRule} label={t('repeat.never')} onClick={() => set({ repeatRule: null })} />
            {FREQS.map((f) => <OptionRow key={f} on={x.repeatRule?.freq === f} label={t(`repeat.${f}`)} onClick={() => set({ repeatRule: { freq: f, interval: x.repeatRule?.freq === f ? x.repeatRule.interval : 1 } })} />)}
          </div>
          {x.repeatRule && (
            <div className="flex flex-col gap-3">
              <div>
                <Label>{t('repeat.interval')}</Label>
                <ChipRow wrap>
                  {[1, 2, 3, 4].map((n) => <Chip key={n} small on={x.repeatRule!.interval === n} onClick={() => set({ repeatRule: { ...x.repeatRule!, interval: n } })}>{repeatLabel(t, { freq: x.repeatRule!.freq, interval: n })}</Chip>)}
                </ChipRow>
              </div>
              {x.repeatRule.freq === 'weekly' && (
                <div>
                  <Label>{t('reminders.days')}</Label>
                  <ChipRow wrap>
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const sel = x.repeatRule!.weekdays?.includes(d) ?? false;
                      const days = sel ? x.repeatRule!.weekdays!.filter((y) => y !== d) : [...(x.repeatRule!.weekdays ?? []), d];
                      return <Chip key={d} small on={sel} onClick={() => set({ repeatRule: { ...x.repeatRule!, weekdays: days.length ? days : undefined } })}>{names[d]}</Chip>;
                    })}
                  </ChipRow>
                </div>
              )}
            </div>
          )}
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'tags' && (
        <Sheet onClose={() => setSheet(null)} label={t('capture.tags')}>
          <SheetHeader title={t('capture.tags')} onClose={() => setSheet(null)} />
          <TagPicker value={x.tags} onChange={(tags) => set({ tags })} />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
    </SubPage>
  );
}
