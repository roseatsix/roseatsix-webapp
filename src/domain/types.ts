import type { Attachment } from '../files/store';
import type { TaskRemind } from './reminders';
// Decrypted payload shapes for phase 2 collections (everything here is encrypted in Firestore).

export interface Link {
  collection: string;
  id: string;
}

/** Fields every user record may carry (SPEC "Shared inside payload"). */
export interface Shared {
  tags: string[];
  links: Link[];
}

/** Legacy colour roles (phase 2); new categories store a hex colour. */
export type ColourRole = 'accent' | 'study' | 'health' | 'personal' | 'hol' | 'gcal';
const ROLE_HEX: Record<ColourRole, string> = {
  accent: '#3F7FE0',
  study: '#0E9AA7',
  personal: '#E0752F',
  hol: '#E0527A',
  health: '#2FA37A',
  gcal: '#7A7F88'
};

/** Category colour choices (J04): the five defaults plus extras. */
export const CATEGORY_PALETTE = ['#3F7FE0', '#0E9AA7', '#E0752F', '#E0527A', '#2FA37A', '#8A63E0', '#C99A06', '#7A7F88'];

export interface Prompt {
  id: string;
  question: string;
  order: number;
  /** Legacy: 'scale' prompts became Rating inputs (same id). */
  kind?: 'text' | 'scale';
}

/** Input types (J05). Only Rating exists so far; the others are greyed until built. */
export type InputType = 'rating' | 'number' | 'yesno' | 'choice' | 'duration' | 'text';
export const INPUT_TYPES: InputType[] = ['rating', 'number', 'yesno', 'choice', 'duration', 'text'];
export const BUILT_INPUTS: InputType[] = INPUT_TYPES;

export interface InputDef {
  id: string;
  type: InputType;
  label: string;
  /** Switched off in the category editor: kept, not asked. */
  off?: boolean;
  /** Number: unit shown after the value (steps, L, km). */
  unit?: string;
  /** Choice: the options to pick one from. */
  options?: string[];
}

/** Value set for an input (an empty field or a cleared choice is no value). */
export const hasValue = (v: unknown) => v !== undefined && v !== null && v !== '';

/** Legacy per-category schedule (phase 2), ignored. */
export interface PromptSchedule {
  everyMinutes: number | null;
  from: string;
  to: string;
  days: number[];
}

export interface JournalCategory {
  name: string;
  /** Hex colour; legacy records hold a ColourRole. */
  colour: string;
  /** Lucide icon name; legacy records hold a letter. */
  icon: string;
  prompts: Prompt[];
  inputs?: InputDef[];
  promptSchedule?: PromptSchedule;
  order: number;
  archived: boolean;
}

/** Icons offered for categories (J04). */
export const CATEGORY_ICONS = ['briefcase', 'plane', 'utensils', 'user', 'heart-pulse', 'book-open', 'house', 'wallet', 'sun', 'wrench', 'camera', 'zap'];
const DEFAULT_ICON: Record<string, string> = { 'cat-work': 'briefcase', 'cat-travel': 'plane', 'cat-eat': 'utensils', 'cat-personal': 'user', 'cat-health': 'heart-pulse' };

/** A category in the current shape: hex colour, icon name, text prompts, inputs (scale prompts → rating inputs). */
export function normCategory(id: string, c: JournalCategory): JournalCategory & { inputs: InputDef[] } {
  const colour = c.colour.startsWith('#') ? c.colour : (ROLE_HEX[c.colour as ColourRole] ?? '#7A7F88');
  const icon = CATEGORY_ICONS.includes(c.icon) || /^[a-z][a-z0-9-]+$/.test(c.icon) ? c.icon : (DEFAULT_ICON[id] ?? 'tag');
  const scale = c.prompts.filter((p) => p.kind === 'scale');
  const prompts = c.prompts.filter((p) => p.kind !== 'scale').sort((a, b) => a.order - b.order).map(({ id, question, order }) => ({ id, question, order }));
  const inputs = [...(c.inputs ?? []), ...scale.filter((p) => !c.inputs?.some((i) => i.id === p.id)).map((p): InputDef => ({ id: p.id, type: 'rating', label: p.question }))];
  return { ...c, colour, icon, prompts, inputs };
}

export type Mood = 1 | 2 | 3 | 4 | 5;

export interface JournalEntry extends Shared {
  timestamp: number;
  categoryId: string | null;
  text: string;
  promptAnswers: { promptId: string; answer: string }[];
  /** Input values by input id (rating: 1–5). Legacy scale answers live in promptAnswers. */
  values?: Record<string, number | string | boolean>;
  /** Legacy, unused. */
  mood: Mood | null;
  taskId: string | null;
  /** Photos (encrypted files in Google Drive). */
  attachments?: Attachment[];
}

/** Values of an entry, including legacy scale-prompt answers ("1".."5"). */
export function entryValues(e: JournalEntry, cat?: { inputs: InputDef[] }): Record<string, number | string | boolean> {
  const v: Record<string, number | string | boolean> = { ...(e.values ?? {}) };
  if (cat)
    for (const i of cat.inputs)
      if (v[i.id] === undefined) {
        const a = e.promptAnswers.find((p) => p.promptId === i.id)?.answer;
        if (a && /^[1-5]$/.test(a)) v[i.id] = Number(a);
      }
  return v;
}

/** The first rating value of an entry (shown in the timeline), or null. */
export function entryRating(e: JournalEntry, cat?: { inputs: InputDef[] }): number | null {
  if (!cat) return null;
  const v = entryValues(e, cat);
  for (const i of cat.inputs) if (i.type === 'rating' && typeof v[i.id] === 'number') return v[i.id] as number;
  return null;
}

export type Priority = 0 | 1 | 2 | 3; // none, low, medium, high

export interface RepeatRule {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number; // every N
  weekdays?: number[]; // weekly: 0–6
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task extends Shared {
  title: string;
  notes: string; // Markdown
  dueAt: number | null;
  allDay: boolean; // dueAt is the start of that day
  priority: Priority;
  categoryId: string | null;
  repeatRule: RepeatRule | null;
  reminderIds: string[]; // legacy, unused
  /** Missing or null = no reminder. */
  remind?: TaskRemind | null;
  subtasks: Subtask[];
  doneAt: number | null;
}

export interface CalEvent extends Shared {
  title: string;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
  location: string;
  notes: string;
  categoryId: string | null;
}

export const emptyShared = (): Shared => ({ tags: [], links: [] });
