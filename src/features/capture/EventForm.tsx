import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { bareInput, Group, GroupField, GroupRow } from '../../components/Group';
import { Switch } from '../../components/ui';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import { parseTags } from '../../domain/tags';
import type { CalEvent } from '../../domain/types';
import { fmtDay, fmtTime } from '../../i18n/format';
import { fromInputs, toDateInput, toTimeInput } from './inputs';
import { CategoryChips, PickerPill } from './Pickers';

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
      const ev: CalEvent = { links: base?.links ?? [], title: title.trim(), startAt, endAt, allDay, location: location.trim(), notes, categoryId: catId, tags: parseTags(tags) };
      await repo.put<CalEvent>('events', prefill.editId ?? newId(), ev);
      toast({ text: t('capture.saved') }, 2000);
      onDone();
    };
    registerSave(loaded ? save : null, loaded && title.trim().length > 0 && !!date);
  }, [allDay, base, catId, date, end, loaded, location, notes, onDone, prefill.editId, registerSave, repo, start, t, tags, title, toast]);

  return (
    <div className="flex flex-col gap-3.5">
      <Group>
        <GroupField label={t('capture.titleLabel')}>
          <input autoFocus={!prefill.editId} className={bareInput} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('event.titlePlaceholder')} />
        </GroupField>
        <GroupField label={t('event.location')}>
          <input className={bareInput} value={location} onChange={(e) => setLocation(e.target.value)} />
        </GroupField>
      </Group>
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={t('journal.uncategorized')} label={t('capture.category')} />
      <Group>
        <GroupRow label={t('event.date')}>
          <PickerPill text={date ? fmtDay(t, fromInputs(date)) : '–'}>
            <input type="date" aria-label={t('event.date')} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </PickerPill>
        </GroupRow>
        <GroupRow label={t('capture.allDay')}>
          <Switch on={allDay} onChange={setAllDay} label={t('capture.allDay')} />
        </GroupRow>
        {!allDay && (
          <>
            <GroupRow label={t('event.start')}>
              <PickerPill text={fmtTime(fromInputs(date, start))}><input type="time" aria-label={t('event.start')} value={start} onChange={(e) => setStart(e.target.value)} /></PickerPill>
            </GroupRow>
            <GroupRow label={t('event.end')}>
              <PickerPill text={fmtTime(fromInputs(date, end))}><input type="time" aria-label={t('event.end')} value={end} onChange={(e) => setEnd(e.target.value)} /></PickerPill>
            </GroupRow>
          </>
        )}
      </Group>
      <Group>
        <GroupField label={t('event.notes')}>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${bareInput} resize-none`} />
        </GroupField>
        <GroupRow label={t('capture.tagsRow')}>
          <input className={`${bareInput} max-w-[60%] text-right`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" aria-label={t('capture.tags')} />
        </GroupRow>
      </Group>
    </div>
  );
}
