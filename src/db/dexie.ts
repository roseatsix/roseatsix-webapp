import Dexie, { type EntityTable, type Table } from 'dexie';
import type { ConflictEntry, LocalRecord, OutboxEntry, SyncState } from './types';

export interface DeviceKV {
  k: string;
  v: unknown;
}

/** One local database per signed-in user, so switching accounts never mixes data. */
export class RoseDB extends Dexie {
  settings!: Table<LocalRecord, string>;
  testNotes!: Table<LocalRecord, string>;
  outbox!: EntityTable<OutboxEntry, 'key'>;
  syncState!: EntityTable<SyncState, 'collection'>;
  conflicts!: EntityTable<ConflictEntry, 'key'>;
  device!: EntityTable<DeviceKV, 'k'>;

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
  }

  records(collection: string): Table<LocalRecord, string> {
    return this.table(collection);
  }
}

export function dbNameFor(uid: string) {
  return `roseatsix-${uid}`;
}
