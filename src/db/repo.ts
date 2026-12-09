import type { RoseDB } from './dexie';
import type { CollectionName, LocalRecord } from './types';

type Listener = () => void;

/**
 * The only read/write API for the UI. Every write lands in Dexie and the outbox in one
 * transaction, so nothing is lost if the app closes before sync.
 */
export class Repo {
  private listeners = new Set<Listener>();

  constructor(
    readonly db: RoseDB,
    private now: () => number = Date.now
  ) {}

  /** Called after every local write (the sync engine subscribes to push soon). */
  onChange(l: Listener) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  async get<T>(collection: CollectionName, id: string): Promise<LocalRecord<T> | undefined> {
    const r = (await this.db.records(collection).get(id)) as LocalRecord<T> | undefined;
    return r && !r.deleted ? r : undefined;
  }

  async list<T>(collection: CollectionName): Promise<LocalRecord<T>[]> {
    const all = (await this.db.records(collection).toArray()) as LocalRecord<T>[];
    return all.filter((r) => !r.deleted);
  }

  async put<T>(collection: CollectionName, id: string, data: T): Promise<LocalRecord<T>> {
    return this.write(collection, id, (prev) => ({
      id,
      createdAt: prev?.createdAt ?? this.now(),
      editedAt: this.nextEditedAt(prev),
      deleted: false,
      version: prev?.version ?? 0,
      data
    }));
  }

  async remove(collection: CollectionName, id: string): Promise<void> {
    await this.write(collection, id, (prev) =>
      prev ? { ...prev, deleted: true, editedAt: this.nextEditedAt(prev), data: null } : null
    );
  }

  /**
   * Bring back a record from an export or backup. Written only when this device doesn't have it,
   * has deleted it, or has an older edit; then it counts as a new edit (so it wins over the
   * server's copy). Returns whether it was written. Running the same import twice writes nothing.
   */
  async restore<T>(collection: CollectionName, rec: { id: string; createdAt: number; editedAt: number; data: T }): Promise<boolean> {
    let wrote = false;
    await this.write(collection, rec.id, (prev) => {
      if (prev && !prev.deleted && prev.editedAt >= rec.editedAt) return null;
      wrote = true;
      return { id: rec.id, createdAt: rec.createdAt, editedAt: this.nextEditedAt(prev), deleted: false, version: prev?.version ?? 0, data: rec.data };
    });
    return wrote;
  }

  /** editedAt never goes backwards for a record, even if the device clock does. */
  private nextEditedAt(prev?: LocalRecord) {
    return Math.max(this.now(), (prev?.editedAt ?? 0) + 1);
  }

  private async write<T>(
    collection: CollectionName,
    id: string,
    make: (prev: LocalRecord | undefined) => LocalRecord | null
  ): Promise<LocalRecord<T>> {
    const table = this.db.records(collection);
    const rec = await this.db.transaction('rw', table, this.db.outbox, async () => {
      const next = make(await table.get(id));
      if (!next) return null;
      await table.put(next);
      await this.db.outbox.put({ key: `${collection}/${id}`, collection, id, queuedAt: this.now() });
      return next;
    });
    this.listeners.forEach((l) => l());
    return rec as LocalRecord<T>;
  }
}
