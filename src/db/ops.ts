import { defaultCategories, defaultFinanceCategories, defaultInventoryCategories, defaultPlaces } from '../data/defaults';
import { nextOccurrence } from '../domain/repeat';
import type { JournalEntry, Task } from '../domain/types';
import type { Lang } from '../i18n';
import type { Repo } from './repo';
import type { LocalRecord } from './types';

const uuid = () => crypto.randomUUID();

/**
 * Seed the default categories once: only when this device has never seen any category record
 * (deleted ones count), after a sync has had the chance to bring existing ones down.
 */
export async function seedDefaultCategories(repo: Repo, lang: Lang): Promise<boolean> {
  let seeded = false;
  if ((await repo.db.financeCategories.count()) === 0) {
    for (const c of defaultFinanceCategories(lang)) await repo.put('financeCategories', c.id, c.data);
    seeded = true;
  }
  if ((await repo.db.inventoryCategories.count()) === 0) {
    for (const c of defaultInventoryCategories(lang)) await repo.put('inventoryCategories', c.id, c.data);
    for (const c of defaultPlaces(lang)) await repo.put('locations', c.id, c.data);
    seeded = true;
  }
  if ((await repo.db.journalCategories.count()) > 0) return seeded;
  for (const c of defaultCategories(lang)) await repo.put('journalCategories', c.id, c.data);
  return true;
}

/**
 * Complete a task. A repeating task keeps its id and moves to the next occurrence
 * (subtasks reset); the finished occurrence is saved as a separate done task for history.
 * Returns the id of the done record.
 */
export async function completeTask(repo: Repo, id: string, now = Date.now()): Promise<string | null> {
  const rec = await repo.get<Task>('tasks', id);
  if (!rec || rec.data.doneAt !== null) return null;
  const t = rec.data;
  if (!t.repeatRule || t.dueAt === null) {
    await repo.put<Task>('tasks', id, { ...t, doneAt: now });
    return id;
  }
  const doneId = uuid();
  await repo.put<Task>('tasks', doneId, { ...t, repeatRule: null, doneAt: now, links: [...t.links, { collection: 'tasks', id }] });
  await repo.put<Task>('tasks', id, {
    ...t,
    dueAt: nextOccurrence(t.dueAt, t.repeatRule, now),
    subtasks: t.subtasks.map((s) => ({ ...s, done: false }))
  });
  return doneId;
}

export async function reopenTask(repo: Repo, id: string): Promise<void> {
  const rec = await repo.get<Task>('tasks', id);
  if (rec) await repo.put<Task>('tasks', id, { ...rec.data, doneAt: null });
}

export async function toggleSubtask(repo: Repo, taskId: string, subId: string): Promise<void> {
  const rec = await repo.get<Task>('tasks', taskId);
  if (!rec) return;
  await repo.put<Task>('tasks', taskId, { ...rec.data, subtasks: rec.data.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)) });
}

export async function saveEntry(repo: Repo, entry: JournalEntry, id: string = uuid()): Promise<string> {
  await repo.put<JournalEntry>('journalEntries', id, entry);
  return id;
}

/** Journal entries that point at a task (via taskId or links). */
export function entriesForTask(entries: LocalRecord<JournalEntry>[], taskId: string) {
  return entries
    .filter((e) => e.data.taskId === taskId || e.data.links.some((l) => l.collection === 'tasks' && l.id === taskId))
    .sort((a, b) => b.data.timestamp - a.data.timestamp);
}

export const newId = uuid;
