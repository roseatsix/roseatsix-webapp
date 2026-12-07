import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Segmented } from '../../components/Segmented';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { parseTags } from '../../domain/tags';
import type { CalEvent } from '../../domain/types';
import { CategoryChips } from './CategoryChips';
import { fromInputs, inputCls, labelCls, toDateInput, toTimeInput } from './inputs';

export interface EventPrefill {
  editId?: string;
  day?: number;
}

export function EventForm({ prefill, onDone, registerSave }: {
  prefill: EventPrefill;
  onDone: () => void;
  registerSave: (fn: (() => Promise<void>) | null, canSave: boolean) => void;
}) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const [loaded, setLoaded] = useState(!prefill.editId);
  const [base, setBase] = useState<CalEvent | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toDateInput(prefill.day ?? Date.now()));
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [catId, setCatId] = useState<string | null>(null);
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<CalEvent>('events', prefill.editId).then((r) => {
      if (r) {
        const e = r.data;
        setBase(e);
        setTitle(e.title);
        setDate(toDateInput(e.startAt));
        setAllDay(e.allDay);
        setStart(toTimeInput(e.startAt));
        if (e.endAt) setEnd(toTimeInput(e.endAt));
        setLocation(e.location);
        setNotes(e.notes);
        setCatId(e.categoryId);
        setTags(e.tags.map((g) => `#${g}`).join(' '));
      }
      setLoaded(true);
    });
  }, [prefill.editId, repo]);

  useEffect(() => {
    const save = async () => {
      const startAt = allDay ? startOfDay(fromInputs(date)) : fromInputs(date, start);
      const endAt = allDay ? null : Math.max(startAt, fromInputs(date, end));
      const ev: CalEvent = { ...(base ?? { links: [] }), title: title.trim(), startAt, endAt, allDay, location: location.trim(), notes, categoryId: catId, tags: parseTags(tags) } as CalEvent;
      await repo.put<CalEvent>('events', prefill.editId ?? newId(), ev);
      toast({ text: t('capture.saved') }, 2000);
      onDone();
    };
    registerSave(loaded ? save : null, loaded && title.trim().length > 0);
  }, [allDay, base, catId, date, end, loaded, location, notes, onDone, prefill.editId, registerSave, repo, start, t, tags, title, toast]);

  return (
    <div className="flex flex-col gap-4">
      <input autoFocus={!prefill.editId} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('event.titlePlaceholder')} aria-label={t('capture.titleLabel')} />
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('event.date')}</span>
        <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <Segmented label={t('capture.allDay')} value={allDay ? 'all' : 'timed'} onChange={(v) => setAllDay(v === 'all')}
        options={[{ value: 'all', label: t('capture.allDay') }, { value: 'timed', label: `${t('event.start')} – ${t('event.end')}` }]} />
      {!allDay && (
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('event.start')}</span>
            <input type="time" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('event.end')}</span>
            <input type="time" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
      )}
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={t('journal.uncategorized')} label={t('capture.category')} />
      <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('event.location')}</span>
        <input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} /></label>
      <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('event.notes')}</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-[18px] border border-border bg-card p-4 text-[16px] outline-none focus:border-accent" /></label>
      <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('capture.tags')}</span>
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" /></label>
    </div>
  );
}
