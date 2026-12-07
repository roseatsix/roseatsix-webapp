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

/** Colour role from the theme tokens, so categories recolour with the theme. */
export type ColourRole = 'accent' | 'study' | 'health' | 'personal' | 'hol' | 'gcal';
export const COLOUR_ROLES: ColourRole[] = ['accent', 'study', 'health', 'personal', 'hol', 'gcal'];

/** A category prompt: a free-text answer, or a 1–5 scale (answer stored as "1".."5"). */
export type PromptKind = 'text' | 'scale';

export interface Prompt {
  id: string;
  question: string;
  order: number;
  /** Missing on prompts saved before scales existed: treat as 'text'. */
  kind?: PromptKind;
}

export const isScale = (p: Pick<Prompt, 'kind'>) => p.kind === 'scale';

/** Legacy per-category schedule (phase 2). Replaced by one journal reminder in Settings; ignored. */
export interface PromptSchedule {
  everyMinutes: number | null; // null = off
  from: string; // "09:00"
  to: string; // "17:00"
  days: number[]; // 0 = Sunday … 6 = Saturday
}

export interface JournalCategory {
  name: string;
  colour: ColourRole;
  icon: string; // a letter or emoji
  prompts: Prompt[];
  promptSchedule?: PromptSchedule;
  order: number;
  archived: boolean;
}

export type Mood = 1 | 2 | 3 | 4 | 5;

export interface JournalEntry extends Shared {
  timestamp: number;
  categoryId: string | null;
  text: string;
  promptAnswers: { promptId: string; answer: string }[];
  /** Unused since 1–5 scales became a prompt type; kept so older entries still load. */
  mood: Mood | null;
  taskId: string | null;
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
