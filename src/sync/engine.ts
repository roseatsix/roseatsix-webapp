import { openJson, recordAad, sealJson } from '../crypto/aead';
import type { RoseDB } from '../db/dexie';
import type { CollectionName, LocalRecord, OutboxEntry, Payload, RemoteDoc, RemoteWrite } from '../db/types';
import type { Remote } from './remote';

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'offline' | 'error';
  pending: number;
  lastSyncAt: number | null;
  pushed: number;
  pulled: number;
  conflicts: number;
  errors: number;
  lastError?: string;
}

export interface SyncEngineOptions {
  db: RoseDB;
  remote: Remote;
  uid: string;
  key: CryptoKey;
  collections: readonly CollectionName[];
  now?: () => number;
  /** Re-read this far behind the cursor on every pull (harmless: applying a doc is idempotent). */
  overlapMs?: number;
}

/** Local edit wins if it is newer; ties go to the remote so every device converges. */
function localWins(localEditedAt: number, remoteEditedAt: number) {
  return localEditedAt > remoteEditedAt;
}

export class SyncEngine {
  private status: SyncStatus = { state: 'idle', pending: 0, lastSyncAt: null, pushed: 0, pulled: 0, conflicts: 0, errors: 0 };
  private listeners = new Set<(s: SyncStatus) => void>();
  private running: Promise<void> | null = null;
  private again = false;
  private unlisteners: (() => void)[] = [];
  private now: () => number;
  private overlap: number;

  constructor(private o: SyncEngineOptions) {
    this.now = o.now ?? Date.now;
    this.overlap = o.overlapMs ?? 60_000;
  }

  // ---------- status ----------
  getStatus() {
    return this.status;
  }
  subscribe(l: (s: SyncStatus) => void) {
    this.listeners.add(l);
    l(this.status);
    return () => {
      this.listeners.delete(l);
    };
  }
  private set(p: Partial<SyncStatus>) {
    this.status = { ...this.status, ...p };
    this.listeners.forEach((l) => l(this.status));
  }

  // ---------- crypto ----------
  private async encrypt(collection: CollectionName, rec: LocalRecord, version: number): Promise<RemoteWrite> {
    const payload: Payload = { d: rec.deleted ? null : rec.data, e: rec.editedAt };
    return {
      id: rec.id,
      createdAt: rec.createdAt,
      deleted: rec.deleted,
      version,
      payload: await sealJson(this.o.key, payload, recordAad(this.o.uid, collection, rec.id, version))
    };
  }

  private async decrypt(collection: CollectionName, doc: RemoteDoc): Promise<LocalRecord> {
    const p = await openJson<Payload>(this.o.key, doc.payload, recordAad(this.o.uid, collection, doc.id, doc.version));
    return { id: doc.id, createdAt: doc.createdAt, editedAt: p.e, deleted: doc.deleted, version: doc.version, data: p.d };
  }

  private async logConflict(collection: CollectionName, loser: LocalRecord) {
    await this.o.db.conflicts.add({
      collection,
      id: loser.id,
      lost: { editedAt: loser.editedAt, deleted: loser.deleted, data: loser.data },
      at: this.now()
    });
    this.set({ conflicts: this.status.conflicts + 1 });
  }

  // ---------- push ----------
  async push(): Promise<void> {
    const entries = await this.o.db.outbox.orderBy('queuedAt').toArray();
    for (const entry of entries) await this.pushOne(entry);
    await this.refreshPending();
  }

  private async pushOne(entry: OutboxEntry) {
    const { db } = this.o;
    const table = db.records(entry.collection);
    const local = await table.get(entry.id);
    if (!local) {
      await db.outbox.delete(entry.key);
      return;
    }
    type Outcome = { kind: 'wrote'; version: number; overwrote: LocalRecord | null } | { kind: 'lost'; winner: LocalRecord };
    let outcome: Outcome | null = null;
    await this.o.remote.transact(entry.collection, entry.id, async (current) => {
      outcome = null;
      let overwrote: LocalRecord | null = null;
      if (current && current.version !== local.version) {
        // Someone else wrote since our base version.
        const remoteRec = await this.decrypt(entry.collection, current);
        if (!localWins(local.editedAt, remoteRec.editedAt)) {
          outcome = { kind: 'lost', winner: remoteRec };
          return null;
        }
        overwrote = remoteRec;
      }
      const version = (current?.version ?? 0) + 1;
      outcome = { kind: 'wrote', version, overwrote };
      return this.encrypt(entry.collection, local, version);
    });
    const result = outcome as Outcome | null;
    if (!result) return;

    if (result.kind === 'wrote') {
      // Advance the base version; keep any edit made while the push was in flight.
      await db.transaction('rw', table, db.outbox, async () => {
        const now = await table.get(entry.id);
        if (now) await table.put({ ...now, version: Math.max(now.version, result.version) });
        const ob = await db.outbox.get(entry.key);
        if (ob && ob.queuedAt === entry.queuedAt) await db.outbox.delete(entry.key);
      });
      if (result.overwrote) await this.logConflict(entry.collection, result.overwrote);
      this.set({ pushed: this.status.pushed + 1 });
    } else {
      await this.applyRemote(entry.collection, result.winner, true);
    }
  }

  // ---------- pull ----------
  async pull(): Promise<void> {
    for (const c of this.o.collections) {
      const st = await this.o.db.syncState.get(c);
      const since = Math.max(0, (st?.lastPull ?? 0) - this.overlap);
      const docs = await this.o.remote.pullSince(c, since);
      await this.applyDocs(c, docs);
    }
  }

  private async applyDocs(collection: CollectionName, docs: RemoteDoc[]) {
    let cursor = (await this.o.db.syncState.get(collection))?.lastPull ?? 0;
    for (const doc of docs) {
      const local = await this.o.db.records(collection).get(doc.id);
      if (!local || local.version < doc.version) {
        try {
          await this.applyRemote(collection, await this.decrypt(collection, doc), false);
        } catch (e) {
          this.set({ errors: this.status.errors + 1, lastError: 'decrypt-failed' });
          console.warn('roseatsix: could not decrypt', collection, doc.id, e);
        }
      }
      cursor = Math.max(cursor, doc.updatedAt);
    }
    await this.o.db.syncState.put({ collection, lastPull: cursor });
  }

  /**
   * Merge a newer remote version into the local copy.
   * `remoteWon` = the push already decided the remote wins.
   */
  private async applyRemote(collection: CollectionName, remote: LocalRecord, remoteWon: boolean) {
    const { db } = this.o;
    const table = db.records(collection);
    const key = `${collection}/${remote.id}`;
    let loser: LocalRecord | null = null;
    await db.transaction('rw', table, db.outbox, async () => {
      const local = await table.get(remote.id);
      if (local && local.version >= remote.version) return; // already have it
      const pending = await db.outbox.get(key);
      if (pending && local) {
        if (!remoteWon && localWins(local.editedAt, remote.editedAt)) {
          // Keep our newer edit, rebase it on the remote version; the remote version is history.
          loser = remote;
          await table.put({ ...local, version: remote.version });
          return;
        }
        loser = local;
        await db.outbox.delete(key);
      }
      await table.put(remote);
    });
    if (loser) await this.logConflict(collection, loser);
    this.set({ pulled: this.status.pulled + 1 });
  }

  // ---------- orchestration ----------
  private async refreshPending() {
    this.set({ pending: await this.o.db.outbox.count() });
  }

  /** Push then pull. Concurrent calls coalesce into one extra run. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        this.set({ state: 'syncing' });
        try {
          await this.push();
          await this.pull();
          await this.refreshPending();
          this.set({ state: 'idle', lastSyncAt: this.now(), lastError: undefined });
        } catch (e) {
          await this.refreshPending();
          const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          const msg = e instanceof Error ? e.message : String(e);
          this.set({ state: offline || msg === 'offline' ? 'offline' : 'error', lastError: msg });
          break;
        }
      } while (this.again);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Live remote updates for the open app. */
  async listen() {
    this.stopListening();
    const { remote } = this.o;
    if (!remote.listen) return;
    for (const c of this.o.collections) {
      const st = await this.o.db.syncState.get(c);
      this.unlisteners.push(
        remote.listen(
          c,
          st?.lastPull ?? 0,
          (docs) => void this.applyDocs(c, docs),
          (e) => this.set({ state: 'error', lastError: String(e) })
        )
      );
    }
  }

  stopListening() {
    this.unlisteners.forEach((u) => u());
    this.unlisteners = [];
  }
}
