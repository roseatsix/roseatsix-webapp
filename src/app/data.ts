import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import type { Habit } from '../domain/habits';
import type { CalEvent, JournalCategory, JournalEntry, Task } from '../domain/types';
import type { LocalRecord } from '../db/types';
import { useReady } from './session';

type Rec<T> = LocalRecord<T>;
const live = <T,>(rows: LocalRecord[] | undefined) => (rows ?? []).filter((r) => !r.deleted) as Rec<T>[];

export function useCategories() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.journalCategories.toArray(), [repo]);
  return useMemo(() => {
    const list = live<JournalCategory>(rows).sort((a, b) => a.data.order - b.data.order);
    const byId = new Map(list.map((c) => [c.id, c]));
    return { list, active: list.filter((c) => !c.data.archived), byId, loaded: rows !== undefined };
  }, [rows]);
}

export function useEntriesBetween(from: number, to: number) {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.journalEntries.where('data.timestamp').between(from, to, true, false).toArray(), [repo, from, to]);
  return useMemo(() => live<JournalEntry>(rows).sort((a, b) => a.data.timestamp - b.data.timestamp), [rows]);
}

export function useAllEntries() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.journalEntries.toArray(), [repo]);
  return useMemo(() => live<JournalEntry>(rows), [rows]);
}

export function useTasks() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.tasks.toArray(), [repo]);
  return useMemo(() => live<Task>(rows), [rows]);
}

export function useTask(id: string | undefined) {
  const { repo } = useReady();
  const row = useLiveQuery(() => (id ? repo.db.tasks.get(id) : undefined), [repo, id]);
  return row && !row.deleted ? (row as Rec<Task>) : row === undefined ? undefined : null;
}

/** Imported Google Calendar events (device-only). */
export function useGoogleEvents() {
  const { repo } = useReady();
  return useLiveQuery(() => repo.db.gcal.toArray(), [repo]) ?? [];
}

/** Active habits in their order. */
export function useHabits() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.habits.toArray(), [repo]);
  return useMemo(() => live<Habit>(rows).filter((r) => !r.data.archived).sort((a, b) => a.data.order - b.data.order), [rows]);
}

export function useEvents() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.events.toArray(), [repo]);
  return useMemo(() => live<CalEvent>(rows), [rows]);
}

/** Wall clock that re-renders every `ms` (for "now" lines and overdue states). */
export { useNow } from './useNow';
