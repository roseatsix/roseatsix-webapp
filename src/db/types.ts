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
export const SYNCED_COLLECTIONS = ['settings', 'testNotes', 'journalCategories', 'journalEntries', 'tasks', 'events', 'habits', 'reviews', 'deviceInfo', 'transactions', 'financeCategories', 'subscriptions', 'splits', 'people', 'items', 'batches', 'usageLogs', 'locations', 'inventoryCategories', 'shoppingList', 'workbenchItems', 'workbenchRuns', 'vaultDocs', 'notes'] as const;
export type CollectionName = (typeof SYNCED_COLLECTIONS)[number];

export type TodayCardId = 'nextUp' | 'habits' | 'daySummary' | 'spending' | 'needsAttention';
export type ModuleId = 'journal' | 'money' | 'home' | 'tools' | 'vault';

export interface SettingsData {
  theme: string;
  nightTheme: string;
  autoNight: boolean;
  locale: 'en' | 'id' | 'auto';
  currency: string;
  weekStart: 0 | 1;
  /** Date style (ST02): 'medium' = "8 Dec 2026", 'numeric' = "08/12/2026". */
  dateFormat?: 'medium' | 'numeric';
  /** Legacy (garden buddy, removed). */
  buddy?: string;
  /** Hijri month start shifts, e.g. { "1448-09": 1 } */
  hijriAdjust?: Record<string, number>;
  /** One journal reminder for the whole journal; missing = off. */
  journalReminder?: JournalReminder;
  /** Today cards in order with on/off (ST01). Missing = defaults. */
  todayCards?: { id: TodayCardId; on: boolean }[];
  /** Modules on/off (ST03). Missing = all on. */
  modules?: Partial<Record<ModuleId, boolean>>;
  /** Notification preferences (S01). */
  notify?: NotifySettings;
  /** Tag colours by tag name (TG02). */
  tagColors?: Record<string, string>;
  /** Encrypted Google Drive backup (ST08). */
  backup?: BackupState;
  /** Monthly spending budget (M06); missing = the sum of category budgets. */
  budget?: number | null;
}

export interface BackupState {
  /** Weekly automatic backup (missing = on). */
  weekly?: boolean;
  /** Time and size of the last backup (from any device). */
  lastAt?: number;
  size?: number;
}

export interface NotifySettings {
  /** Default reminder for new tasks with a due time, minutes before; null = none. */
  taskBefore: number | null;
  quiet: { on: boolean; from: string; to: string };
  digest: { on: boolean; at: string };
  /** Subscription charge and trial reminders (missing = on). */
  subs?: boolean;
  /** Inventory expiry and replacement reminders (missing = on). */
  inventory?: boolean;
  /** Vault document expiry reminders (missing = on). */
  vault?: boolean;
}

export const DEFAULT_NOTIFY: NotifySettings = {
  taskBefore: 30,
  quiet: { on: false, from: '22:00', to: '06:00' },
  digest: { on: false, at: '08:00' }
};

/** Weekly or monthly review (J11): reflection answers. Id: `w-YYYY-MM-DD` (week start) or `m-YYYY-MM`. */
export interface ReviewData {
  kind: 'week' | 'month';
  start: number;
  answers: { wentWell: string; change: string };
}

/** One per device (Sync → Devices): a name and when it last synced. */
export interface DeviceInfoData {
  name: string;
  kind: 'phone' | 'tablet' | 'laptop';
  lastSeen: number;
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
