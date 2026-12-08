import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Check, ChevronRight, Clock4, Image, Link as LinkIcon, PenLine, Plus, Star, Tag, Trash2 } from 'lucide-react';
import { useCategories, useEntriesBetween, useEntry, useNow, useTasks } from '../../app/data';
import { SubPage, TabPage } from '../../app/layout';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { dayKey, endOfDay, startOfDay } from '../../domain/dates';
import { dayParam, JournalSwitch } from './JournalScreen';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, FieldCard, fieldInput, Group, IconButton, Row, SectionTitle } from '../../components/ui';
import type { LocalRecord } from '../../db/types';
import { entryValues, hasValue, type JournalEntry } from '../../domain/types';
import { fmtDate, fmtDay, fmtDur, fmtNumber, fmtTime } from '../../i18n/format';
import { takeDraft } from '../capture/CaptureProvider';
import { fromInputs, toDateInput, toTimeInput } from '../capture/inputs';
import { draftFromEntry, emptyDraft, entryTitle, hasContent, saveDraft, type EntryDraft } from './entryModel';
import { CategoryChips, InputControl, inputText, TagPicker } from './parts';
import { LinkPicker } from '../search/LinkPicker';
import { LinkRow, useIncoming, useLinkInfo, type LinkInfo } from '../search/links';
import { useFiles } from '../../files/FilesProvider';
import { Photo, PhotoStrip, usePhotoInput } from '../../files/PhotoPicker';

/** J01: new or edit entry, full form. `/journal/new` or `/journal/entry/:id/edit`. */
export function EntryForm() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo, db, key, uid } = useReady();
  const files = useFiles();
  const toast = useToast();
  const now = useNow();
  const cats = useCategories();
  const [d, setD] = useState<EntryDraft>(() => (!id && takeDraft()) || { ...emptyDraft(params.get('cat')), at: params.get('at') ? Number(params.get('at')) : null });
  const [sheet, setSheet] = useState<'tags' | 'task' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || !cats.loaded) return;
    void repo.get<JournalEntry>('journalEntries', id).then((r) => {
      if (r && !r.deleted) setD(draftFromEntry(r.data, r.data.categoryId ? cats.byId.get(r.data.categoryId)?.data : undefined));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, cats.loaded, repo]);

  useEffect(() => {
    if (id || d.catId || !cats.loaded) return;
    setD((cur) => (cur.catId ? cur : { ...cur, catId: cats.active[0]?.id ?? null }));
  }, [id, d.catId, cats]);

  const set = (p: Partial<EntryDraft>) => setD((cur) => ({ ...cur, ...p }));
  const cat = d.catId ? cats.byId.get(d.catId) : undefined;
  const at = d.at ?? now;
  const linkInfo = useLinkInfo();
  const photo = usePhotoInput((p) => setD((cur) => ({ ...cur, photos: [...cur.photos, ...p] })));

  const save = async () => {
    if (!hasContent(d) || busy || photo.busy) return;
    setBusy(true);
    try {
      const saved = await saveDraft(repo, d, id, { db, key, uid });
      toast({ text: t('capture.saved') });
      if (d.photos.length) files.saved();
      navigate(id ? `/journal/entry/${saved}` : '/journal', { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage title={t(id ? 'capture.editEntry' : 'capture.newEntry')} back={id ? `/journal/entry/${id}` : '/journal'}
      footer={<Button size="lg" full icon={Check} disabled={!hasContent(d) || busy} onClick={() => void save()}>{t('common.save')}</Button>}>
      <CategoryChips cats={cats.active} value={d.catId} onChange={(catId) => set({ catId })} />
      <div className="mt-5 flex flex-col gap-2.5">
        <FieldCard label={t('capture.time')} icon={Clock4}
          right={<button type="button" onClick={() => set({ at: null })} className="min-h-11 border-0 bg-transparent px-1 text-[15px] font-extrabold text-acc">{t('capture.now')}</button>}>
          <span className="tnum relative block">
            {`${fmtDay(t, at, now)}, ${fmtTime(at)}`}
            <input type="datetime-local" aria-label={t('capture.time')} value={`${toDateInput(at)}T${toTimeInput(at)}`}
              onChange={(e) => e.target.value && set({ at: fromInputs(e.target.value.slice(0, 10), e.target.value.slice(11, 16)) })}
              className="absolute inset-0 opacity-0" />
          </span>
        </FieldCard>
        {cat?.data.prompts.map((p) => (
          <FieldCard key={p.id} label={p.question}>
            <textarea rows={1} value={d.answers[p.id] ?? ''} placeholder={t('review.writeAnswer')} onChange={(e) => set({ answers: { ...d.answers, [p.id]: e.target.value } })}
              className={`${fieldInput} field-sizing-content resize-none leading-[1.35]`} />
          </FieldCard>
        ))}
        <FieldCard label={t('capture.note')} tall>
          <textarea rows={3} value={d.text} placeholder={t('capture.writeSomething')} onChange={(e) => set({ text: e.target.value })}
            className={`${fieldInput} field-sizing-content min-h-[3lh] resize-none leading-[1.35]`} />
        </FieldCard>
      </div>

      <SectionTitle title={t('category.inputs')} action={cat && <IconButton icon={Plus} size={22} label={t('category.addInput')} className="-my-2 -mr-2.5 text-acc" to={`/journal/categories/${cat.id}/inputs`} />} />
      {cat?.data.inputs.filter((i) => !i.off).map((i) => (
        <div key={i.id} className="mb-2.5 rounded-[26px] bg-(--in) px-[18px] py-4">
          <div className="mb-2.5 text-[13px] font-bold text-mut">{i.label}</div>
          <InputControl large input={i} value={d.values[i.id]} onChange={(v) => set({ values: { ...d.values, [i.id]: v as number } })} />
        </div>
      ))}

      <SectionTitle title={t('common.more')} />
      <Group>
        <Row icon={Tag} title={t('capture.tags')} sub={d.tags.join(', ') || undefined} chevron onClick={() => setSheet('tags')} />
        <Row icon={LinkIcon} title={t('link.title')} sub={(() => {
          const all = [...(d.taskId ? [{ collection: 'tasks', id: d.taskId }] : []), ...d.links.filter((l) => l.id !== d.taskId)].map((l) => linkInfo(l)?.title).filter(Boolean);
          return all.length ? [all[0], all.length > 1 ? t('link.more', { n: all.length - 1 }) : ''].filter(Boolean).join(', ') : undefined;
        })()} chevron onClick={() => setSheet('task')} />
        <Row icon={Image} title={t('capture.photo')} sub={d.photos.length ? fmtNumber(d.photos.length) : undefined} chevron onClick={photo.open} />
      </Group>
      {photo.input}
      <PhotoStrip photos={d.photos} onRemove={(pid) => set({ photos: d.photos.filter((p) => p.id !== pid) })} />

      {sheet === 'tags' && (
        <Sheet onClose={() => setSheet(null)} label={t('capture.tags')}>
          <SheetHeader title={t('capture.tags')} onClose={() => setSheet(null)} />
          <TagPicker value={d.tags} onChange={(tags) => set({ tags })} />
          <Button size="lg" full icon={Check} onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'task' && (
        <LinkPicker exclude={id ? { collection: 'journalEntries', id } : undefined} onClose={() => setSheet(null)}
          value={[...(d.taskId ? [{ collection: 'tasks', id: d.taskId }] : []), ...d.links.filter((l) => l.id !== d.taskId)]}
          onDone={(links) => { set({ taskId: links.find((l) => l.collection === 'tasks')?.id ?? null, links }); setSheet(null); }} />
      )}
    </SubPage>
  );
}

/** Body of J02 (also the right pane of the desktop journal split). */
export function EntryBody({ rec }: { rec: LocalRecord<JournalEntry> }) {
  const { t } = useTranslation();
  const now = useNow();
  const { repo } = useReady();
  const cats = useCategories();
  const tasks = useTasks();
  const [prevAt, setPrevAt] = useState<number | null>(null);
  const [view, setView] = useState<string | null>(null);
  const e = rec.data;
  const cat = e.categoryId ? cats.byId.get(e.categoryId) : undefined;
  const task = e.taskId ? tasks.find((x) => x.id === e.taskId) : undefined;
  const linkInfo = useLinkInfo();
  const incoming = useIncoming('journalEntries', rec.id);
  const others = [...(e.links ?? []), ...incoming]
    .filter((l, i, all) => l.id !== e.taskId && all.findIndex((y) => y.collection === l.collection && y.id === l.id) === i)
    .map((l) => linkInfo(l))
    .filter((x): x is LinkInfo => !!x);
  const values = useMemo(() => entryValues(e, cat?.data), [e, cat]);
  const title = entryTitle(e, cat?.data);

  useEffect(() => {
    void repo.db.journalEntries.where('data.timestamp').below(e.timestamp).reverse().limit(5).toArray().then((rows) => {
      const p = rows.find((r) => !r.deleted && r.id !== rec.id) as LocalRecord<JournalEntry> | undefined;
      setPrevAt(p && p.data.timestamp > e.timestamp - 24 * 3600_000 ? p.data.timestamp : null);
    });
  }, [repo, e.timestamp, rec.id]);

  const answers = (cat?.data.prompts ?? []).map((p) => ({ q: p.question, a: e.promptAnswers.find((x) => x.promptId === p.id)?.answer })).filter((x) => x.a);
  const orphan = e.promptAnswers.filter((a) => !cat?.data.prompts.some((p) => p.id === a.promptId) && !(a.promptId in values));

  return (
    <div>
      <div className="flex items-center gap-2.5 text-[15px] font-bold text-mut">
        <span className="size-3 rounded-full" style={{ background: cat?.data.colour ?? 'var(--mut)' }} />
        {cat?.data.name ?? t('journal.uncategorized')}
        <span>·</span>
        <span className="tnum">{`${fmtDay(t, e.timestamp, now)}, ${fmtTime(e.timestamp)}`}</span>
      </div>
      <div className="mt-2.5 text-[28px] leading-[1.15] font-extrabold tracking-[-0.03em] break-words">{title}</div>
      {prevAt !== null && <div className="tnum mt-1.5 text-[16px] text-mut">{t('journal.afterPrev', { dur: fmtDur(t, Math.round((e.timestamp - prevAt) / 60_000)) })}</div>}

      {(answers.length > 0 || orphan.length > 0 || (e.text && e.text !== title)) && (
        <>
          <SectionTitle title={t('journal.answers')} />
          <div className="flex flex-col gap-2.5">
            {answers.map((x) => <FieldCard key={x.q} label={x.q}><span className="whitespace-pre-wrap">{x.a}</span></FieldCard>)}
            {orphan.map((x) => <FieldCard key={x.promptId} label={t('journal.oldPrompt')}><span className="whitespace-pre-wrap">{x.answer}</span></FieldCard>)}
            {e.text && e.text !== title && <FieldCard label={t('capture.note')}><span className="whitespace-pre-wrap">{e.text}</span></FieldCard>}
          </div>
        </>
      )}

      {cat && cat.data.inputs.some((i) => hasValue(values[i.id])) && (
        <>
          <SectionTitle title={t('category.inputs')} />
          <section className="flex flex-col gap-3 rounded-[26px] bg-(--in) p-[18px]">
            {cat.data.inputs.filter((i) => hasValue(values[i.id])).map((i) => (
              i.type === 'rating' && typeof values[i.id] === 'number' ? (
                <div key={i.id} className="flex items-center gap-3.5" aria-label={`${i.label} ${values[i.id]}`}>
                  <span className="flex-1 text-[16px] font-semibold">{i.label}</span>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={24} className={n <= (values[i.id] as number) ? 'fill-warn text-warn' : 'text-ln'} />)}
                </div>
              ) : (
                <div key={i.id} className="flex min-h-7 items-center gap-3.5">
                  <span className="flex-1 text-[16px] font-semibold">{i.label}</span>
                  <span className="tnum text-right text-[16px] font-bold">{inputText(t, i, values[i.id])}</span>
                </div>
              )
            ))}
          </section>
        </>
      )}

      {(e.attachments?.length ?? 0) > 0 && (
        <>
          <SectionTitle title={t('journal.photos')} />
          <div className="grid grid-cols-3 gap-2.5">
            {e.attachments!.map((a) => (
              <Photo key={a.id} att={a} onOpen={() => setView(a.id)} openLabel={t('capture.photo')} className="aspect-square w-full rounded-[18px]" />
            ))}
          </div>
        </>
      )}
      {view && (
        <Sheet onClose={() => setView(null)} label={t('capture.photo')}>
          <SheetHeader title={t('capture.photo')} onClose={() => setView(null)} />
          {e.attachments?.filter((a) => a.id === view).map((a) => <Photo key={a.id} att={a} className="max-h-[70vh] w-full rounded-[18px] object-contain" />)}
        </Sheet>
      )}

      {(task || e.tags.length > 0 || others.length > 0) && (
        <>
          <SectionTitle title={t('journal.linked')} />
          <Group>
            {task && (
              <Link to={`/tasks/${task.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline">
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${task.data.doneAt ? 'bg-acc text-onacc' : 'border-2 border-solid border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'}`}>{task.data.doneAt && <Check size={16} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{task.data.title}</span>
                  <span className="tnum mt-px block text-[13px] text-mut">{[t('cal.task'), task.data.dueAt !== null && `${fmtDay(t, task.data.dueAt, now)}${task.data.allDay ? '' : ` ${fmtTime(task.data.dueAt)}`}`].filter(Boolean).join(' · ')}</span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-mut" />
              </Link>
            )}
            {others.map((x) => <LinkRow key={`${x.link.collection}/${x.link.id}`} info={x} />)}
            {e.tags.length > 0 && <Row icon={Tag} title={e.tags.join(', ')} to={`/tags/${encodeURIComponent(e.tags[0])}`} />}
          </Group>
        </>
      )}
    </div>
  );
}

/** Delete with confirm, then an undo toast. */
export function useDeleteEntry() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  return async (rec: LocalRecord<JournalEntry>) => {
    await repo.remove('journalEntries', rec.id);
    toast({ text: t('journal.deleted'), action: { label: t('common.undo'), run: () => void repo.put<JournalEntry>('journalEntries', rec.id, rec.data) } });
  };
}

/** J02: entry detail. */
export function EntryDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const del = useDeleteEntry();
  const rec = useEntry(id);
  const [confirm, setConfirm] = useState(false);
  const cats = useCategories();
  const wide = useIsDesktop();
  const dialog = confirm && rec && (
    <ConfirmDialog title={t('journal.deleteQ')} detail={entryTitle(rec.data, rec.data.categoryId ? cats.byId.get(rec.data.categoryId)?.data : undefined)} confirm={t('common.delete')}
      onClose={() => setConfirm(false)} onConfirm={() => void del(rec).then(() => navigate('/journal', { replace: true }))} />
  );
  if (wide && rec)
    return (
      <>
        <JournalSplit rec={rec} onDelete={() => setConfirm(true)} />
        {dialog}
      </>
    );

  return (
    <SubPage title={t('journal.entry')} back="/journal"
      actions={rec && (
        <>
          <IconButton icon={PenLine} label={t('common.edit')} to={`/journal/entry/${rec.id}/edit`} />
          <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setConfirm(true)} />
        </>
      )}>
      {rec === null && <p className="m-0 text-[15px] font-bold text-mut">{t('common.notFound')}</p>}
      {rec && <EntryBody rec={rec} />}
      {dialog}
    </SubPage>
  );
}

/** JD1: the entry's day as compact rows beside the entry (desktop). */
function JournalSplit({ rec, onDelete }: { rec: LocalRecord<JournalEntry>; onDelete: () => void }) {
  const { t } = useTranslation();
  const cats = useCategories();
  const [filter, setFilter] = useState<string | null>(null);
  const day = startOfDay(rec.data.timestamp);
  const entries = useEntriesBetween(day, endOfDay(day));
  const shown = entries.filter((e) => !filter || e.data.categoryId === filter);
  const navigate = useNavigate();
  return (
    <TabPage title={t('journal.title')} subtitle={fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-9 pl-6">
        <div>
          <JournalSwitch value="day" onChange={(v) => navigate(v === 'day' ? dayParam(day) : `/journal?view=${v}&day=${dayKey(day)}`)} />
          <ChipRow wrap>
            <Chip on={filter === null} onClick={() => setFilter(null)}>{t('common.all')}</Chip>
            {cats.active.map((c) => <Chip key={c.id} on={filter === c.id} onClick={() => setFilter(filter === c.id ? null : c.id)}>{c.data.name}</Chip>)}
          </ChipRow>
          <div className="h-[18px]" />
          <div className="flex flex-col gap-1.5">
            {shown.map((e) => {
              const c = e.data.categoryId ? cats.byId.get(e.data.categoryId) : undefined;
              const on = e.id === rec.id;
              return (
                <Link key={e.id} to={`/journal/entry/${e.id}`} replace aria-current={on ? 'true' : undefined}
                  className={`flex min-h-[68px] items-center gap-3.5 rounded-[22px] px-[18px] text-ink no-underline ${on ? 'bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] shadow-[inset_0_0_0_2px_var(--acc)]' : 'bg-card'}`}>
                  <span className="tnum w-12 shrink-0 text-[14px] font-bold text-mut">{fmtTime(e.data.timestamp)}</span>
                  <span className="size-3 shrink-0 rounded-full" style={{ background: c?.data.colour ?? 'var(--mut)' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold">{entryTitle(e.data, c?.data)}</span>
                    <span className="block text-[13px] text-mut">{c?.data.name ?? t('journal.uncategorized')}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
        <div>
          <div className="relative rounded-[30px] bg-card p-7 [--in:var(--bg)]">
            <div className="absolute top-4 right-4 flex">
              <IconButton icon={PenLine} label={t('common.edit')} to={`/journal/entry/${rec.id}/edit`} />
              <IconButton icon={Trash2} label={t('common.delete')} onClick={onDelete} />
            </div>
            <EntryBody rec={rec} />
          </div>
        </div>
      </div>
    </TabPage>
  );
}
