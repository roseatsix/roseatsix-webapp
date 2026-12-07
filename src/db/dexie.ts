import Dexie, { type EntityTable, type Table } from 'dexie';
import type { GEvent } from '../features/gcal/google';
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
  outbox!: EntityTable<OutboxEntry, 'key'>;
  syncState!: EntityTable<SyncState, 'collection'>;
  conflicts!: EntityTable<ConflictEntry, 'key'>;
  device!: EntityTable<DeviceKV, 'k'>;
  /** Imported Google Calendar events: this device only, never synced or sent to Firestore. */
  gcal!: EntityTable<GEvent, 'id'>;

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
  }

  records(collection: string): Table<LocalRecord, string> {
    return this.table(collection);
  }
}

export function dbNameFor(uid: string) {
  return `roseatsix-${uid}`;
}
