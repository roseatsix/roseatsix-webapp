import type { JournalReminder } from '../domain/reminders';
/** Local (decrypted, device-only) record. */
export interface LocalRecord<T = unknown> {
  id: string;
  createdAt: number;
  /** Device clock time of the last local edit; travels encrypted, decides last-write-wins. */
  editedAt: number;
  deleted: boolean;
  /** Remote version this copy is based on (0 = never pushed). */
  version: number;
  data: T;
}

/**
 * What Firestore stores at users/{uid}/{collection}/{id}. Only these fields are plaintext.
 * updatedAt is the server's commit time (enforced by security rules) and is the sync cursor.
 */
export interface RemoteDoc {
  id: string;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  version: number;
  payload: { iv: string; ct: string };
}

/** Same as RemoteDoc but the server assigns updatedAt. */
export type RemoteWrite = Omit<RemoteDoc, 'updatedAt'>;

/** Decrypted payload contents. */
export interface Payload<T = unknown> {
  d: T;
  e: number; // editedAt
}

/** Synced collections. Also add each one to the Dexie schema and firestore.rules `synced()`. */
export const SYNCED_COLLECTIONS = ['settings', 'testNotes', 'journalCategories', 'journalEntries', 'tasks', 'events', 'habits'] as const;
export type CollectionName = (typeof SYNCED_COLLECTIONS)[number];

export interface SettingsData {
  theme: string;
  nightTheme: string;
  autoNight: boolean;
  locale: 'en' | 'id' | 'auto';
  currency: string;
  weekStart: 0 | 1;
  buddy: 'bee' | 'ladybug' | 'sprout' | 'none';
  /** Hijri month start shifts, e.g. { "1448-09": 1 } */
  hijriAdjust?: Record<string, number>;
  /** One journal reminder for the whole journal; missing = off. */
  journalReminder?: JournalReminder;
}

export interface TestNoteData {
  text: string;
}

export interface OutboxEntry {
  key: string; // `${collection}/${id}`: one pending push per record, so edits coalesce
  collection: CollectionName;
  id: string;
  queuedAt: number;
}

export interface SyncState {
  collection: CollectionName;
  lastPull: number; // highest server updatedAt applied
}

export interface ConflictEntry {
  key?: number;
  collection: CollectionName;
  id: string;
  /** The losing version, kept as history. */
  lost: { editedAt: number; deleted: boolean; data: unknown };
  at: number;
}
