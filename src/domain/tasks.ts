import { endOfDay, startOfDay } from './dates';
import type { Task } from './types';

export interface TaskRow {
  id: string;
  task: Task;
}

export type TaskView = 'today' | 'upcoming' | 'inbox' | 'category' | 'done';

export const isDone = (t: Task) => t.doneAt !== null;

/** Overdue: timed tasks past their time; all-day tasks from a previous day. */
export function isOverdue(t: Task, now: number): boolean {
  if (isDone(t) || t.dueAt === null) return false;
  return t.allDay ? t.dueAt < startOfDay(now) : t.dueAt < now;
}

function byUrgency(now: number) {
  return (a: TaskRow, b: TaskRow) =>
    Number(isOverdue(b.task, now)) - Number(isOverdue(a.task, now)) ||
    (a.task.dueAt ?? Infinity) - (b.task.dueAt ?? Infinity) ||
    b.task.priority - a.task.priority ||
    a.task.title.localeCompare(b.task.title);
}

/** Open tasks due today or earlier (overdue first). */
export function todayTasks(rows: TaskRow[], now: number): TaskRow[] {
  const end = endOfDay(now);
  return rows.filter((r) => !isDone(r.task) && r.task.dueAt !== null && r.task.dueAt < end).sort(byUrgency(now));
}

export function upcomingTasks(rows: TaskRow[], now: number): TaskRow[] {
  const end = endOfDay(now);
  return rows.filter((r) => !isDone(r.task) && r.task.dueAt !== null && r.task.dueAt >= end).sort(byUrgency(now));
}

export function inboxTasks(rows: TaskRow[]): TaskRow[] {
  return rows
    .filter((r) => !isDone(r.task) && r.task.dueAt === null)
    .sort((a, b) => b.task.priority - a.task.priority || a.task.title.localeCompare(b.task.title));
}

export function doneTasks(rows: TaskRow[]): TaskRow[] {
  return rows.filter((r) => isDone(r.task)).sort((a, b) => (b.task.doneAt ?? 0) - (a.task.doneAt ?? 0));
}

export function tasksByCategory(rows: TaskRow[], now: number): Map<string | null, TaskRow[]> {
  const out = new Map<string | null, TaskRow[]>();
  for (const r of rows.filter((x) => !isDone(x.task)).sort(byUrgency(now))) {
    const k = r.task.categoryId;
    out.set(k, [...(out.get(k) ?? []), r]);
  }
  return out;
}

/** Today's progress: tasks due today or overdue, plus those completed today. */
export function todayProgress(rows: TaskRow[], now: number): { done: number; total: number; overdue: number } {
  const s = startOfDay(now), e = endOfDay(now);
  const open = todayTasks(rows, now);
  const doneToday = rows.filter((r) => r.task.doneAt !== null && r.task.doneAt >= s && r.task.doneAt < e);
  return { done: doneToday.length, total: open.length + doneToday.length, overdue: open.filter((r) => isOverdue(r.task, now)).length };
}

export function subtaskProgress(t: Task): { done: number; total: number; share: number } {
  const total = t.subtasks.length;
  const done = t.subtasks.filter((s) => s.done).length;
  return { done, total, share: total ? done / total : 0 };
}

/** Tasks completed today, latest first (shown under today's open tasks, design Spark). */
export function doneTodayTasks(rows: TaskRow[], now: number): TaskRow[] {
  const s = startOfDay(now), e = endOfDay(now);
  return rows.filter((r) => r.task.doneAt !== null && r.task.doneAt >= s && r.task.doneAt < e).sort((a, b) => (b.task.doneAt ?? 0) - (a.task.doneAt ?? 0));
}
