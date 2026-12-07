import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Trash2 } from 'lucide-react';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Label } from '../../components/ui';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import type { CalEvent } from '../../domain/types';
import { CategoryChips } from '../journal/parts';
import { fromInputs, toDateInput, toTimeInput } from './inputs';

export interface EventPrefill {
  editId?: string;
  day?: number;
}

const field = 'tnum h-12 min-w-0 flex-1 rounded-2xl border-0 bg-bg px-3.5 text-[16px] font-semibold text-ink outline-none';

/** Own calendar event: title, date, optional time, category, notes. */
export function EventSheet({ prefill, onClose }: { prefill: EventPrefill; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const [base, setBase] = useState<CalEvent | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toDateInput(prefill.day ?? Date.now()));
  const [time, setTime] = useState('');
  const [catId, setCatId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<CalEvent>('events', prefill.editId).then((r) => {
      if (!r) return;
      setBase(r.data);
      setTitle(r.data.title);
      setDate(toDateInput(r.data.startAt));
      setTime(r.data.allDay ? '' : toTimeInput(r.data.startAt));
      setCatId(r.data.categoryId);
      setNotes(r.data.notes);
    });
  }, [prefill.editId, repo]);

  const save = async () => {
    if (!title.trim() || !date) return;
    const startAt = time ? fromInputs(date, time) : startOfDay(fromInputs(date));
    const ev: CalEvent = { tags: [], links: [], location: '', endAt: null, ...base, title: title.trim(), startAt, allDay: !time, categoryId: catId, notes: notes.trim() };
    await repo.put<CalEvent>('events', prefill.editId ?? newId(), ev);
    toast({ text: t('capture.saved') });
    onClose();
  };

  return (
    <Sheet onClose={onClose} label={t('event.title')}>
      <SheetHeader title={t(prefill.editId ? 'event.edit' : 'event.new')} onClose={onClose} />
      <input aria-label={t('capture.titleLabel')} placeholder={t('capture.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus
        className="h-[60px] w-full rounded-[22px] border-0 bg-bg px-[18px] text-[18px] font-semibold text-ink outline-none" />
      <div>
        <Label>{t('capture.date')}</Label>
        <div className="flex gap-2">
          <input type="date" aria-label={t('capture.date')} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          <input type="time" aria-label={t('capture.dueTime')} value={time} onChange={(e) => setTime(e.target.value)} className={field} />
        </div>
      </div>
      <div>
        <Label>{t('capture.category')}</Label>
        <CategoryChips cats={cats.active} value={catId} onChange={(id) => setCatId(catId === id ? null : id)} />
      </div>
      <textarea aria-label={t('capture.notes')} placeholder={t('capture.notes')} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
        className="w-full resize-none rounded-[22px] border-0 bg-bg p-4 text-[17px] text-ink outline-none" />
      <div className="flex gap-2.5">
        {prefill.editId && <Button variant="danger" size="lg" icon={Trash2} onClick={() => setConfirm(true)}>{t('common.delete')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} disabled={!title.trim()} onClick={() => void save()}>{t('common.save')}</Button>
      </div>
      {confirm && (
        <ConfirmDialog title={t('event.deleteQ')} detail={title} confirm={t('common.delete')} onClose={() => setConfirm(false)}
          onConfirm={() => void repo.remove('events', prefill.editId!).then(onClose)} />
      )}
    </Sheet>
  );
}
