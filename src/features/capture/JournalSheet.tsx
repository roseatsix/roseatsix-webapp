import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Check, Image, Link as LinkIcon, Plus, Tag } from 'lucide-react';
import { useCategories } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Label } from '../../components/ui';
import type { JournalEntry } from '../../domain/types';
import { draftFromEntry, emptyDraft, hasContent, saveDraft, type EntryDraft } from '../journal/entryModel';
import { CategoryChips, RatingButtons, TagPicker, TaskPickList } from '../journal/parts';
import { keepDraft, takeDraft } from './CaptureProvider';
import { useFiles } from '../../files/FilesProvider';
import { PhotoStrip, usePhotoInput } from '../../files/PhotoPicker';

export interface JournalPrefill {
  editId?: string;
  categoryId?: string;
  taskId?: string;
  timestamp?: number;
}

/** Quick journal entry (design sh_journal): category chips, first prompt, text, inputs, Photo / Tag / Task / Input, Save. */
export function JournalSheet({ prefill, onBack, onClose }: { prefill: JournalPrefill; onBack?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const navigate = useNavigate();
  const cats = useCategories();
  const [d, setD] = useState<EntryDraft>(() => {
    const kept = !prefill.editId ? takeDraft() : null;
    return kept ?? { ...emptyDraft(prefill.categoryId ?? null), taskId: prefill.taskId ?? null, at: prefill.timestamp ?? null };
  });
  const [view, setView] = useState<'main' | 'tags' | 'task'>('main');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!prefill.editId || !cats.loaded) return;
    void repo.get<JournalEntry>('journalEntries', prefill.editId).then((r) => {
      if (r) setD(draftFromEntry(r.data, r.data.categoryId ? cats.byId.get(r.data.categoryId)?.data : undefined));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill.editId, cats.loaded, repo]);

  // New entry: the category of the latest entry, else the first one.
  useEffect(() => {
    if (prefill.editId || d.catId !== null || !cats.loaded) return;
    void repo.db.journalEntries.orderBy('data.timestamp').reverse().limit(5).toArray().then((rows) => {
      const last = rows.find((r) => !r.deleted) as { data: JournalEntry } | undefined;
      const id = last?.data.categoryId && cats.byId.has(last.data.categoryId) ? last.data.categoryId : (cats.active[0]?.id ?? null);
      setD((cur) => (cur.catId ? cur : { ...cur, catId: id }));
    });
  }, [cats, d.catId, prefill.editId, repo]);

  const cat = d.catId ? cats.byId.get(d.catId) : undefined;
  const prompt = cat?.data.prompts[0];
  const set = (p: Partial<EntryDraft>) => setD((cur) => ({ ...cur, ...p }));
  const photo = usePhotoInput((p) => setD((cur) => ({ ...cur, photos: [...cur.photos, ...p] })));
  const ok = hasContent(d) && !busy && !photo.busy;

  const save = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      await saveDraft(repo, d, prefill.editId, { db, key, uid });
      keepDraft(null);
      toast({ text: t('capture.saved') });
      if (d.photos.length) files.saved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  if (view !== 'main')
    return (
      <Sheet onClose={onClose} label={t('capture.journal')}>
        <SheetHeader title={t(view === 'tags' ? 'capture.tags' : 'capture.linkTask')} onBack={() => setView('main')} onClose={onClose} />
        {view === 'tags' ? <TagPicker value={d.tags} onChange={(tags) => set({ tags })} /> : <TaskPickList value={d.taskId} onChange={(taskId) => { set({ taskId }); setView('main'); }} />}
        <Button size="lg" full icon={Check} onClick={() => setView('main')}>{t('common.done')}</Button>
      </Sheet>
    );

  return (
    <Sheet onClose={onClose} label={t('capture.journal')}>
      <SheetHeader title={t('capture.journal')} onBack={onBack} onClose={onClose} />
      <CategoryChips cats={cats.active} value={d.catId} onChange={(catId) => set({ catId })} />
      {prompt && <div className="text-[20px] font-extrabold tracking-[-0.02em]">{prompt.question}</div>}
      <textarea aria-label={prompt?.question ?? t('capture.entry')} rows={4} placeholder={t('capture.write')} autoFocus
        value={prompt ? (d.answers[prompt.id] ?? '') : d.text}
        onChange={(e) => (prompt ? set({ answers: { ...d.answers, [prompt.id]: e.target.value } }) : set({ text: e.target.value }))}
        className="w-full resize-none rounded-[22px] border-0 bg-bg p-4 text-[17px] text-ink outline-none" />
      {cat?.data.inputs.filter((i) => i.type === 'rating' && !i.off).map((i) => (
        <div key={i.id}>
          <Label>{i.label}</Label>
          <RatingButtons label={i.label} value={d.values[i.id] as number | undefined} onChange={(v) => set({ values: { ...d.values, [i.id]: v as number } })} />
        </div>
      ))}
      <div className="flex gap-2">
        <SheetTool icon={Image} label={d.photos.length ? `${t('capture.photo')} ${d.photos.length}` : t('capture.photo')} on={d.photos.length > 0} onClick={photo.open} />
        <SheetTool icon={Tag} label={d.tags.length ? d.tags.join(', ') : t('capture.tag')} on={d.tags.length > 0} onClick={() => setView('tags')} />
        <SheetTool icon={LinkIcon} label={t('capture.task')} on={!!d.taskId} onClick={() => setView('task')} />
        <SheetTool icon={Plus} label={t('capture.input')} disabled={!cat}
          onClick={() => { keepDraft(d); onClose(); navigate(`/journal/categories/${d.catId}/inputs`); }} />
      </div>
      {photo.input}
      <PhotoStrip photos={d.photos} onRemove={(pid) => set({ photos: d.photos.filter((p) => p.id !== pid) })} />
      <Button size="lg" full icon={Check} disabled={!ok} onClick={() => void save()}>{t('common.save')}</Button>
    </Sheet>
  );
}

function SheetTool({ icon: I, label, onClick, disabled, on }: { icon: typeof Tag; label: string; onClick?: () => void; disabled?: boolean; on?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border-0 px-2 text-[14px] font-bold ${on ? 'bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc' : 'bg-bg text-ink'} ${disabled ? 'later' : ''}`}>
      <I size={18} className="shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

export { SheetTool };
