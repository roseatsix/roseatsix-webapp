import type { Subscription } from './money';
import { habitDays, type Habit } from './habits';
import { encodeWindowRepeat, nextFire, toMin, wall, wallToUtc } from './reminderRepeat';
import type { Task } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Task reminder: minutes before the due time, or a fixed time. All-day tasks count from 09:00. */
export type TaskRemind = { before: number } | { at: number };

export const REMIND_BEFORE = [0, 5, 15, 30, 60, 1440] as const;
/** A reminder on a task without a time fires at this time of the due day (also filled in when one is picked). */
export const DEFAULT_REMIND_TIME = '09:00';

/** One journal reminder for the whole journal (Settings). Off when `off` is set or every is 0 (legacy). */
export interface JournalReminder {
  every: number;
  from: string;
  to: string;
  days: number[];
  off?: boolean;
}

export const DEFAULT_JOURNAL_REMINDER: JournalReminder = { every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5], off: true };

export const isJournalReminderOn = (r: JournalReminder | undefined) => !!r && !r.off && r.every > 0 && r.days.length > 0;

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

export interface QuietHours {
  on: boolean;
  from: string;
  to: string;
}

export interface DigestCounts {
  /** Open tasks due that day. */
  due: number;
  /** Open tasks due before that day. */
  overdue: number;
  /** Habits scheduled that day. */
  habits: number;
}

export interface DesiredInput {
  tasks: { id: string; task: Task }[];
  habits?: { id: string; habit: Habit }[];
  /** Subscriptions: a reminder `remindDays` before each charge and before a trial ends. */
  subs?: { id: string; sub: Subscription }[];
  /** Inventory: batch expiry (30, 7 and 0 days before) and item replacement (7 and 0 days before). */
  inventory?: InventoryReminderInput;
  /** Vault documents: a reminder `remind` days before each expiry. */
  vault?: { id: string; title: string; expiresAt: number | null; remind: number[] }[];
  journal: JournalReminder | undefined;
  quiet?: QuietHours;
  digest?: { on: boolean; at: string };
  tz: string;
  now: number;
  text: {
    taskBody: (task: Task, fireAt: number) => string;
    journalTitle: string;
    journalBody: string;
    habitBody: (habit: Habit) => string;
    digestTitle: string;
    digestBody: (c: DigestCounts) => string;
    subBody?: (sub: Subscription, kind: 'charge' | 'trial', at: number) => string;
    invBody?: (kind: 'expiry' | 'replace', days: number) => string;
    vaultBody?: (days: number, expiresAt: number) => string;
  };
}

/** Subscription reminders fire at this time of day. */
export const SUB_REMIND_AT = '09:00';
export interface InventoryReminderInput {
  items: { id: string; name: string; active: boolean; replaceDueAt: number | null }[];
  batches: { id: string; itemId: string; qty: number; expiresAt: number | null }[];
}
export const INV_REMIND_AT = '09:00';
const EXPIRY_BEFORE = [30, 7, 0];
const REPLACE_BEFORE = [7, 0];
export const invReminderId = (kind: 'expiry' | 'replace', id: string, days: number) => `i${kind === 'expiry' ? 'e' : 'r'}${days}-${id}`;
export const vaultReminderId = (docId: string, days: number) => `v${days}-${docId}`;
export const VAULT_REMIND_AT = '09:00';
export const subReminderId = (subId: string, kind: 'charge' | 'trial') => `s${kind === 'trial' ? 't' : 'c'}-${subId}`;

const DAY_MIN = 24 * 60;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Quiet minute ranges within one day, [start, end). */
function quietRanges(q: QuietHours): [number, number][] {
  const a = toMin(q.from), b = toMin(q.to);
  if (Number.isNaN(a) || Number.isNaN(b) || a === b) return [];
  return a < b ? [[a, b]] : [[a, DAY_MIN], [0, b]];
}

/** Minute of day `m` moved to the end of quiet hours if inside them. */
function outOfQuiet(m: number, q: QuietHours | undefined): number {
  if (!q?.on) return m;
  for (const [a, b] of quietRanges(q)) if (m >= a && m < b) return b === DAY_MIN ? toMin(q.to) : b;
  return m;
}

/** A one-off time moved to the end of quiet hours (in `tz`) if it falls inside them. */
function shiftOutOfQuiet(t: number, q: QuietHours | undefined, tz: string): number {
  if (!q?.on) return t;
  const w = wall(t, tz);
  const m = w.hour * 60 + w.minute;
  const to = outOfQuiet(m, q);
  if (to === m) return t;
  return wallToUtc(w.year, w.month, w.day + (to < m ? 1 : 0), to, tz);
}

/** The journal window minus quiet hours: the largest remaining part (inclusive times), or null. */
export function clipWindow(from: string, to: string, q: QuietHours | undefined): { from: string; to: string } | null {
  if (!q?.on) return { from, to };
  let parts: [number, number][] = [[toMin(from), toMin(to) + 1]];
  for (const [a, b] of quietRanges(q))
    parts = parts.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [...(x < a ? [[x, a] as [number, number]] : []), ...(b < y ? [[b, y] as [number, number]] : [])]));
  const best = parts.sort((p, r) => r[1] - r[0] - (p[1] - p[0]))[0];
  return best ? { from: hm(best[0]), to: hm(best[1] - 1) } : null;
}

export const habitReminderId = (habitId: string) => `h-${habitId}`;
const DIGEST_DAYS = 7;

/** Every reminder that should be scheduled now. Past one-off reminders are never (re)written. */
export function desiredReminders({ tasks, habits = [], subs = [], inventory, vault = [], journal, quiet, digest, tz, now, text }: DesiredInput): ReminderSpec[] {
  const out: ReminderSpec[] = [];
  for (const { id, task } of tasks) {
    if (task.doneAt !== null) continue;
    const raw = taskFireAt(task);
    if (raw === null) continue;
    const at = shiftOutOfQuiet(raw, quiet, tz);
    if (at <= now) continue;
    out.push({ id: taskReminderId(id), fireAt: at, repeat: null, title: task.title, body: text.taskBody(task, raw), url: `/tasks/${id}` });
  }
  if (journal && isJournalReminderOn(journal)) {
    const w = clipWindow(journal.from, journal.to, quiet);
    if (w) {
      const repeat = encodeWindowRepeat({ every: journal.every, from: w.from, to: w.to, days: journal.days, tz });
      const at = nextFire(repeat, now);
      if (at !== null) out.push({ id: JOURNAL_REMINDER_ID, fireAt: at, repeat, title: text.journalTitle, body: text.journalBody, url: '/journal?log=1' });
    }
  }
  for (const { id, habit } of habits) {
    if (habit.archived || !habit.remindAt || Number.isNaN(toMin(habit.remindAt))) continue;
    const time = hm(outOfQuiet(toMin(habit.remindAt), quiet));
    const repeat = encodeWindowRepeat({ every: 60, from: time, to: time, days: habitDays(habit), tz });
    const at = nextFire(repeat, now);
    if (at !== null) out.push({ id: habitReminderId(id), fireAt: at, repeat, title: habit.name, body: text.habitBody(habit), url: `/habits/${id}` });
  }
  for (const { id, sub } of subs) {
    if (sub.status !== 'active' || sub.remindDays === null) continue;
    const events: ['charge' | 'trial', number][] = [['charge', sub.nextChargeAt]];
    if (sub.trialEndsAt !== null) events.push(['trial', sub.trialEndsAt]);
    for (const [kind, when] of events) {
      const w = wall(when, tz);
      const at = shiftOutOfQuiet(wallToUtc(w.year, w.month, w.day - sub.remindDays, toMin(SUB_REMIND_AT), tz), quiet, tz);
      if (at <= now) continue;
      out.push({ id: subReminderId(id, kind), fireAt: at, repeat: null, title: sub.name, body: text.subBody?.(sub, kind, when) ?? '', url: `/money/subs/${id}` });
    }
  }
  if (inventory) {
    const items = new Map(inventory.items.filter((x) => x.active).map((x) => [x.id, x]));
    const plan = (kind: 'expiry' | 'replace', id: string, item: { id: string; name: string }, when: number, before: number[]) => {
      const w = wall(when, tz);
      for (const days of before) {
        const at = shiftOutOfQuiet(wallToUtc(w.year, w.month, w.day - days, toMin(INV_REMIND_AT), tz), quiet, tz);
        if (at <= now) continue;
        out.push({ id: invReminderId(kind, id, days), fireAt: at, repeat: null, title: item.name, body: text.invBody?.(kind, days) ?? '', url: `/home/items/${item.id}` });
      }
    };
    for (const b of inventory.batches) {
      const item = items.get(b.itemId);
      if (item && b.qty > 0 && b.expiresAt !== null) plan('expiry', b.id, item, b.expiresAt, EXPIRY_BEFORE);
    }
    for (const item of items.values()) if (item.replaceDueAt !== null) plan('replace', item.id, item, item.replaceDueAt, REPLACE_BEFORE);
  }
  for (const d of vault) {
    if (d.expiresAt === null) continue;
    const w = wall(d.expiresAt, tz);
    for (const days of new Set(d.remind)) {
      const at = shiftOutOfQuiet(wallToUtc(w.year, w.month, w.day - days, toMin(VAULT_REMIND_AT), tz), quiet, tz);
      if (at <= now) continue;
      out.push({ id: vaultReminderId(d.id, days), fireAt: at, repeat: null, title: d.title, body: text.vaultBody?.(days, d.expiresAt) ?? '', url: `/tools/vault/${d.id}` });
    }
  }
  if (digest?.on && !Number.isNaN(toMin(digest.at))) {
    const w = wall(now, tz);
    for (let i = 0; i <= DIGEST_DAYS; i++) {
      const at = wallToUtc(w.year, w.month, w.day + i, toMin(digest.at), tz);
      if (at <= now) continue;
      if (out.filter((r) => r.id.startsWith('d-')).length >= DIGEST_DAYS) break;
      const start = wallToUtc(w.year, w.month, w.day + i, 0, tz);
      const end = wallToUtc(w.year, w.month, w.day + i + 1, 0, tz);
      const open = tasks.filter(({ task }) => task.doneAt === null && task.dueAt !== null);
      const d = new Date(Date.UTC(w.year, w.month - 1, w.day + i));
      const c: DigestCounts = {
        due: open.filter(({ task }) => task.dueAt! >= start && task.dueAt! < end).length,
        overdue: open.filter(({ task }) => task.dueAt! < start).length,
        habits: habits.filter(({ habit }) => !habit.archived && habitDays(habit).includes(d.getUTCDay())).length
      };
      if (!c.due && !c.overdue && !c.habits) continue;
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      out.push({ id: `d-${key}`, fireAt: at, repeat: null, title: text.digestTitle, body: text.digestBody(c), url: '/' });
    }
  }
  return out;
}
