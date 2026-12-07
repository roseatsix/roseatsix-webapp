import { encodeWindowRepeat, nextFire } from './reminderRepeat';
import type { Task } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Task reminder: minutes before the due time, or a fixed time. All-day tasks count from 09:00. */
export type TaskRemind = { before: number } | { at: number };

export const REMIND_BEFORE = [0, 5, 15, 30, 60, 1440] as const;

/** One journal reminder for the whole journal (Settings). every 0 = off. */
export interface JournalReminder {
  every: number;
  from: string;
  to: string;
  days: number[];
}

export const DEFAULT_JOURNAL_REMINDER: JournalReminder = { every: 0, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] };

/** What should exist in users/{uid}/reminders. Title, body and url are encrypted before upload. */
export interface ReminderSpec {
  id: string;
  fireAt: number;
  repeat: string | null;
  title: string;
  body: string;
  url: string;
}

/** When a task's reminder fires, or null if it has none. */
export function taskFireAt(task: Pick<Task, 'dueAt' | 'allDay' | 'remind'>): number | null {
  const r = task.remind;
  if (!r) return null;
  if ('at' in r) return r.at;
  if (task.dueAt === null) return null;
  return (task.allDay ? task.dueAt + 9 * HOUR : task.dueAt) - r.before * MIN;
}

export const taskReminderId = (taskId: string) => `t-${taskId}`;
export const JOURNAL_REMINDER_ID = 'journal';

export interface DesiredInput {
  tasks: { id: string; task: Task }[];
  journal: JournalReminder | undefined;
  tz: string;
  now: number;
  text: {
    taskBody: (task: Task, fireAt: number) => string;
    journalTitle: string;
    journalBody: string;
  };
}

/** Every reminder that should be scheduled now. Past one-off reminders are never (re)written. */
export function desiredReminders({ tasks, journal, tz, now, text }: DesiredInput): ReminderSpec[] {
  const out: ReminderSpec[] = [];
  for (const { id, task } of tasks) {
    if (task.doneAt !== null) continue;
    const at = taskFireAt(task);
    if (at === null || at <= now) continue;
    out.push({ id: taskReminderId(id), fireAt: at, repeat: null, title: task.title, body: text.taskBody(task, at), url: `/tasks/${id}` });
  }
  if (journal && journal.every > 0 && journal.days.length) {
    const repeat = encodeWindowRepeat({ ...journal, tz });
    const at = nextFire(repeat, now);
    if (at !== null) out.push({ id: JOURNAL_REMINDER_ID, fireAt: at, repeat, title: text.journalTitle, body: text.journalBody, url: '/journal?log=1' });
  }
  return out;
}
