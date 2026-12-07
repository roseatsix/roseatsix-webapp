import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buddyReact } from '../../app/buddyBus';
import { useCategories, useTasks } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { newId, saveEntry } from '../../db/ops';
import { isDone } from '../../domain/tasks';
import { parseTags } from '../../domain/tags';
import type { JournalEntry, Mood } from '../../domain/types';
import { CategoryChips } from './CategoryChips';
import { fromInputs, inputCls, labelCls, toDateInput, toTimeInput } from './inputs';

export interface JournalPrefill {
  editId?: string;
  timestamp?: number;
  taskId?: string;
  text?: string;
}

/** The journal capture form (design CaptureS). Calls onDone after saving. */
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
  const [catId, setCatId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [text, setText] = useState(prefill.text ?? '');
  const [mood, setMood] = useState<Mood | null>(null);
  const [date, setDate] = useState(toDateInput(prefill.timestamp ?? Date.now()));
  const [time, setTime] = useState(toTimeInput(prefill.timestamp ?? Date.now()));
  const [timeTouched, setTimeTouched] = useState(prefill.timestamp !== undefined);
  const [taskId, setTaskId] = useState<string | null>(prefill.taskId ?? null);
  const [tags, setTags] = useState('');
  const [base, setBase] = useState<JournalEntry | null>(null);

  // Edit: load the entry once.
  useEffect(() => {
    if (!prefill.editId) return;
    void repo.get<JournalEntry>('journalEntries', prefill.editId).then((r) => {
      if (r) {
        const e = r.data;
        setBase(e);
        setCatId(e.categoryId);
        setAnswers(Object.fromEntries(e.promptAnswers.map((a) => [a.promptId, a.answer])));
        setText(e.text);
        setMood(e.mood);
        setDate(toDateInput(e.timestamp));
        setTime(toTimeInput(e.timestamp));
        setTimeTouched(true);
        setTaskId(e.taskId);
        setTags(e.tags.map((x) => `#${x}`).join(' '));
      }
      setLoaded(true);
    });
  }, [prefill.editId, repo]);

  // New entry: default to the category of the most recent entry, else the first one.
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

  useEffect(() => {
    const save = async () => {
      const ts = timeTouched ? fromInputs(date, time) : prefill.editId ? fromInputs(date, time) : Date.now();
      const entry: JournalEntry = {
        ...(base ?? { links: [] }),
        timestamp: ts,
        categoryId: catId,
        text: text.trim(),
        promptAnswers: prompts.filter((p) => (answers[p.id] ?? '').trim()).map((p) => ({ promptId: p.id, answer: answers[p.id].trim() })),
        mood,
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
  }, [answers, base, catId, date, hasContent, loaded, mood, onDone, prefill.editId, prompts, registerSave, repo, t, tags, taskId, text, time, timeTouched, toast]);

  return (
    <div className="flex flex-col gap-4">
      <CategoryChips cats={cats.active} value={catId} onChange={setCatId} noneLabel={t('journal.uncategorized')} label={t('capture.category')} />
      {prompts.map((p) => (
        <label key={p.id} className="flex flex-col gap-1.5">
          <span className={labelCls}>{p.question}</span>
          <input className={inputCls} value={answers[p.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [p.id]: e.target.value })} />
        </label>
      ))}
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.notes')}</span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('capture.notesPlaceholder')}
          className="w-full rounded-[18px] border border-border bg-card p-4 text-[16px] outline-none focus:border-accent" />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.mood')}</span>
        <div className="grid grid-cols-5 gap-2">
          {([1, 2, 3, 4, 5] as Mood[]).map((m) => (
            <button key={m} type="button" aria-pressed={mood === m} aria-label={t('capture.moodN', { n: m })} onClick={() => setMood(mood === m ? null : m)}
              className={`tabular min-h-11 rounded-full text-[16px] font-bold ${mood === m ? 'bg-accent text-on' : 'border border-border bg-card'}`}>{m}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className={labelCls}>{t('capture.date')}</span>
          <input type="date" className={inputCls} value={date} onChange={(e) => { setDate(e.target.value); setTimeTouched(true); }} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={labelCls}>{t('capture.time')}{!timeTouched && ` · ${t('capture.now')}`}</span>
          <input type="time" className={inputCls} value={time} onChange={(e) => { setTime(e.target.value); setTimeTouched(true); }} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.linkTask')}</span>
        <select className={inputCls} value={taskId ?? ''} onChange={(e) => setTaskId(e.target.value || null)}>
          <option value="">{t('common.none')}</option>
          {openTasks.map((r) => <option key={r.id} value={r.id}>{r.data.title}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>{t('capture.tags')}</span>
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('capture.tagsPlaceholder')} autoCapitalize="none" />
      </label>
    </div>
  );
}
