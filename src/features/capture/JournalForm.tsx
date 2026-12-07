import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buddyReact } from '../../app/buddyBus';
import { useCategories, useTasks } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { bareInput, Group, GroupField, GroupRow } from '../../components/Group';
import { newId, saveEntry } from '../../db/ops';
import { isDone } from '../../domain/tasks';
import { parseTags } from '../../domain/tags';
import { isScale, type JournalEntry } from '../../domain/types';
import { fmtDay, fmtTime } from '../../i18n/format';
import { fromInputs, toDateInput, toTimeInput } from './inputs';
import { CategoryChips, PickerPill, ScalePicker } from './Pickers';

export interface JournalPrefill {
  editId?: string;
  timestamp?: number;
  taskId?: string;
  text?: string;
  categoryId?: string;
}

/** Journal capture (design CaptureS): category chips, prompts + notes card, time / task card. Scale prompts answer 1–5. */
export function JournalForm({ prefill, onDone, registerSave }: {
  prefill: JournalPrefill;
  onDone: () => void;
  registerSave: (fn: (() => Promise<void>) | null, canSave: boolean) => void;
}) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const tasks = useTasks();
  const [loaded, setLoaded] = useState(!prefill.editId);
  const [catId, setCatId] = useState<string | null>(prefill.categoryId ?? null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [text, setText] = useState(prefill.text ?? '');
  const [at, setAt] = useState<number | null>(prefill.timestamp ?? null); // null = now
  const [taskId, setTaskId] = useState<string | null>(prefill.taskId ?? null);
  const [tags, setTags] = useState('');
  const [base, setBase] = useState<JournalEntry | null>(null);
  const [clock, setClock] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<JournalEntry>('journalEntries', prefill.editId).then((r) => {
      if (r) {
        const e = r.data;
        setBase(e);
        setCatId(e.categoryId);
        setAnswers(Object.fromEntries(e.promptAnswers.map((a) => [a.promptId, a.answer])));
        setText(e.text);
        setAt(e.timestamp);
        setTaskId(e.taskId);
        setTags(e.tags.map((x) => `#${x}`).join(' '));
      }
      setLoaded(true);
    });
  }, [prefill.editId, repo]);

  // New entry: the category of the latest entry, else the first one.
  useEffect(() => {
    if (prefill.editId || catId !== null || !cats.loaded) return;
    void repo.db.journalEntries.orderBy('data.timestamp').reverse().limit(5).toArray().then((rows) => {
      const last = rows.find((r) => !r.deleted) as { data: JournalEntry } | undefined;
      const id = last?.data.categoryId && cats.byId.has(last.data.categoryId) ? last.data.categoryId : cats.active[0]?.id ?? null;
      setCatId((cur) => cur ?? id);
    });
  }, [cats, catId, prefill.editId, repo]);

  const cat = catId ? cats.byId.get(catId) : undefined;
  const prompts = useMemo(() => [...(cat?.data.prompts ?? [])].sort((a, b) => a.order - b.order), [cat]);
  const openTasks = tasks.filter((r) => !isDone(r.data) || r.id === taskId).sort((a, b) => a.data.title.localeCompare(b.data.title));
  const hasContent = text.trim().length > 0 || prompts.some((p) => (answers[p.id] ?? '').trim());
  const ts = at ?? clock;

  useEffect(() => {
    const save = async () => {
      const entry: JournalEntry = {
        timestamp: at ?? Date.now(),
        categoryId: catId,
        text: text.trim(),
        promptAnswers: prompts.filter((p) => (answers[p.id] ?? '').trim()).map((p) => ({ promptId: p.id, answer: answers[p.id].trim() })),
        mood: base?.mood ?? null,
        taskId,
        tags: parseTags(tags),
        links: base?.links ?? []
      };
      await saveEntry(repo, entry, prefill.editId ?? newId());
      buddyReact('wink');
      toast({ text: t('capture.saved') }, 2000);
      onDone();
    };
    registerSave(loaded ? save : null, loaded && hasContent);
  }, [answers, at, base, catId, hasContent, loaded, onDone, prefill.editId, prompts, registerSave, repo, t, tags, taskId, text, toast]);

  const dt = `${toDateInput(ts)}T${toTimeInput(ts)}`;
  return (
    <div className="flex flex-col gap-3.5">
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={cats.active.length ? undefined : t('journal.uncategorized')} label={t('capture.category')} />
      <Group>
        {prompts.map((p) => (
          <GroupField key={p.id} label={p.question}>
            {isScale(p) ? (
              <ScalePicker value={answers[p.id] ? Number(answers[p.id]) : null} label={(n) => t('capture.scaleN', { q: p.question, n })}
                onChange={(n) => setAnswers({ ...answers, [p.id]: n === null ? '' : String(n) })} />
            ) : (
              <input className={bareInput} value={answers[p.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [p.id]: e.target.value })} />
            )}
          </GroupField>
        ))}
        <GroupField label={t('capture.notes')}>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('capture.notesPlaceholder')} className={`${bareInput} resize-none`} />
        </GroupField>
      </Group>
      <Group>
        <GroupRow label={t('capture.time')}>
          <PickerPill text={at === null ? t('capture.nowAt', { time: fmtTime(ts) }) : `${fmtDay(t, ts)} · ${fmtTime(ts)}`}>
            <input type="datetime-local" aria-label={t('capture.time')} value={dt} onChange={(e) => {
              if (!e.target.value) return setAt(null);
              const [d, tm] = e.target.value.split('T');
              setAt(fromInputs(d, tm));
            }} />
          </PickerPill>
        </GroupRow>
        <GroupRow label={t('capture.linkTask')}>
          <PickerPill muted text={taskId ? tasks.find((x) => x.id === taskId)?.data.title ?? t('common.none') : t('common.none')}>
            <select aria-label={t('capture.linkTask')} value={taskId ?? ''} onChange={(e) => setTaskId(e.target.value || null)}>
              <option value="">{t('common.none')}</option>
              {openTasks.map((r) => <option key={r.id} value={r.id}>{r.data.title}</option>)}
            </select>
          </PickerPill>
        </GroupRow>
        <GroupRow label={t('capture.tagsRow')}>
          <input className={`${bareInput} max-w-[60%] text-right`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" aria-label={t('capture.tags')} />
        </GroupRow>
      </Group>
    </div>
  );
}
