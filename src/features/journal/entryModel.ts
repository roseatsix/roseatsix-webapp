import { newId } from '../../db/ops';
import type { Repo } from '../../db/repo';
import type { JournalCategory, JournalEntry, Link } from '../../domain/types';
import { entryValues, normCategory } from '../../domain/types';

/** Editable state of a journal entry (quick capture and the full log form share it). */
export interface EntryDraft {
  catId: string | null;
  answers: Record<string, string>;
  text: string;
  values: Record<string, number | string | boolean>;
  /** null = now (at save time). */
  at: number | null;
  taskId: string | null;
  tags: string[];
  links: Link[];
}

export const emptyDraft = (catId: string | null = null): EntryDraft => ({ catId, answers: {}, text: '', values: {}, at: null, taskId: null, tags: [], links: [] });

export function draftFromEntry(e: JournalEntry, cat?: JournalCategory & { inputs: { id: string; type: string; label: string }[] }): EntryDraft {
  return {
    catId: e.categoryId,
    answers: Object.fromEntries(e.promptAnswers.filter((a) => !cat?.inputs.some((i) => i.id === a.promptId)).map((a) => [a.promptId, a.answer])),
    text: e.text,
    values: entryValues(e, cat),
    at: e.timestamp,
    taskId: e.taskId,
    tags: e.tags,
    links: e.links
  };
}

export function hasContent(d: EntryDraft): boolean {
  return d.text.trim().length > 0 || Object.values(d.answers).some((a) => a.trim()) || Object.keys(d.values).length > 0;
}

export function entryFromDraft(d: EntryDraft, base: JournalEntry | null, now = Date.now()): JournalEntry {
  const values = Object.fromEntries(Object.entries(d.values).filter(([, v]) => v !== '' && v !== undefined));
  return {
    timestamp: d.at ?? now,
    categoryId: d.catId,
    text: d.text.trim(),
    // Legacy 1–5 scale answers are not carried over: their value now lives in `values`.
    promptAnswers: Object.entries(d.answers).filter(([, a]) => a.trim()).map(([promptId, answer]) => ({ promptId, answer: answer.trim() })),
    values,
    mood: base?.mood ?? null,
    taskId: d.taskId,
    tags: d.tags,
    links: d.links
  };
}

export async function saveDraft(repo: Repo, d: EntryDraft, editId?: string): Promise<string> {
  const base = editId ? (await repo.get<JournalEntry>('journalEntries', editId))?.data ?? null : null;
  const id = editId ?? newId();
  await repo.put<JournalEntry>('journalEntries', id, entryFromDraft(d, base));
  return id;
}

/** The line shown for an entry: the first answered prompt (in category order), else the note. */
export function entryTitle(e: JournalEntry, cat?: JournalCategory): string {
  if (cat) {
    const c = normCategory('', cat);
    for (const p of c.prompts) {
      const a = e.promptAnswers.find((x) => x.promptId === p.id)?.answer;
      if (a) return a;
    }
  }
  const any = e.promptAnswers.find((a) => !/^[1-5]$/.test(a.answer))?.answer;
  return any || e.text;
}
