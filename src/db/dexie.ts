import Dexie, { type EntityTable, type Table } from 'dexie';
import type { GEvent } from '../features/gcal/google';
import type { FileRow } from '../files/store';
import type { ConflictEntry, LocalRecord, OutboxEntry, SyncState } from './types';

export interface DeviceKV {
  k: string;
  v: unknown;
}

/** One local database per signed-in user, so switching accounts never mixes data. */
export class RoseDB extends Dexie {
  settings!: Table<LocalRecord, string>;
  testNotes!: Table<LocalRecord, string>;
  journalCategories!: Table<LocalRecord, string>;
  journalEntries!: Table<LocalRecord, string>;
  tasks!: Table<LocalRecord, string>;
  events!: Table<LocalRecord, string>;
  habits!: Table<LocalRecord, string>;
  reviews!: Table<LocalRecord, string>;
  deviceInfo!: Table<LocalRecord, string>;
  transactions!: Table<LocalRecord, string>;
  financeCategories!: Table<LocalRecord, string>;
  subscriptions!: Table<LocalRecord, string>;
  splits!: Table<LocalRecord, string>;
  people!: Table<LocalRecord, string>;
  items!: Table<LocalRecord, string>;
  batches!: Table<LocalRecord, string>;
  usageLogs!: Table<LocalRecord, string>;
  locations!: Table<LocalRecord, string>;
  inventoryCategories!: Table<LocalRecord, string>;
  shoppingList!: Table<LocalRecord, string>;
  workbenchItems!: Table<LocalRecord, string>;
  workbenchRuns!: Table<LocalRecord, string>;
  vaultDocs!: Table<LocalRecord, string>;
  notes!: Table<LocalRecord, string>;
  outbox!: EntityTable<OutboxEntry, 'key'>;
  syncState!: EntityTable<SyncState, 'collection'>;
  conflicts!: EntityTable<ConflictEntry, 'key'>;
  device!: EntityTable<DeviceKV, 'k'>;
  /** Imported Google Calendar events: this device only, never synced or sent to Firestore. */
  gcal!: EntityTable<GEvent, 'id'>;
  /** Encrypted files (photos, receipts): this device's copy and the Drive upload queue. */
  files!: EntityTable<FileRow, 'id'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      settings: 'id, editedAt',
      testNotes: 'id, editedAt, deleted',
      outbox: 'key, queuedAt',
      syncState: 'collection',
      conflicts: '++key, collection, id',
      device: 'k'
    });
    // Phase 2: journal and tasks. Indexes on decrypted fields stay on the device only.
    this.version(2).stores({
      journalCategories: 'id',
      journalEntries: 'id, data.timestamp',
      tasks: 'id, data.dueAt, data.doneAt',
      events: 'id, data.startAt'
    });
    // Phase 3: habits.
    this.version(3).stores({ habits: 'id' });
    this.version(4).stores({ gcal: 'id, startAt' });
    // Redesign: weekly/monthly reviews, device list.
    this.version(5).stores({ reviews: 'id', deviceInfo: 'id' });
    // Phase 4: encrypted files (Google Drive appDataFolder) kept on the device.
    this.version(6).stores({ files: 'id, state' });
    // Phase 4: money.
    this.version(7).stores({ transactions: 'id, data.occurredAt', financeCategories: 'id', subscriptions: 'id', splits: 'id, data.date', people: 'id' });
    // Phase 5: home inventory.
    this.version(8).stores({ items: 'id', batches: 'id, data.itemId', usageLogs: 'id, data.itemId', locations: 'id', inventoryCategories: 'id', shoppingList: 'id' });
    // Workbench: convert recipes and fill-in templates, with their runs.
    this.version(9).stores({ workbenchItems: 'id', workbenchRuns: 'id, data.itemId' });
    // Phase 6: vault documents and notes.
    this.version(10).stores({ vaultDocs: 'id', notes: 'id' });
  }

  records(collection: string): Table<LocalRecord, string> {
    return this.table(collection);
  }
}

export function dbNameFor(uid: string) {
  return `roseatsix-${uid}`;
}
