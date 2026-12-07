import type { KeyringDoc } from '../crypto/keyring';
import type { CollectionName, RemoteDoc, RemoteWrite } from '../db/types';
import { RemoteRejected, type Remote } from './remote';

/** In-memory "server" shared by simulated devices. Enforces the same invariants as firestore.rules. */
export class MemoryServer {
  docs = new Map<string, RemoteDoc>();
  keyring: KeyringDoc | null = null;
  clock = 1_000_000;
  online = true;
  reads = 0;
  writes = 0;
  private listeners = new Set<{ collection: CollectionName; since: number; cb: (d: RemoteDoc[]) => void }>();

  tick() {
    return ++this.clock;
  }

  all(collection?: CollectionName) {
    return [...this.docs.entries()].filter(([k]) => !collection || k.startsWith(collection + '/')).map(([, v]) => v);
  }

  commit(collection: CollectionName, w: RemoteWrite) {
    const key = `${collection}/${w.id}`;
    const cur = this.docs.get(key);
    const expected = (cur?.version ?? 0) + 1;
    if (w.version !== expected) throw new RemoteRejected(`version must be ${expected}, got ${w.version}`);
    const allowed = ['id', 'createdAt', 'deleted', 'version', 'payload'].sort().join();
    if (Object.keys(w).sort().join() !== allowed) throw new RemoteRejected('unexpected fields');
    const doc: RemoteDoc = { ...structuredClone(w), updatedAt: this.tick() };
    this.docs.set(key, doc);
    this.writes++;
    for (const l of this.listeners) if (l.collection === collection) l.cb([structuredClone(doc)]);
  }

  remote(): MemoryRemote {
    return new MemoryRemote(this);
  }

  addListener(l: { collection: CollectionName; since: number; cb: (d: RemoteDoc[]) => void }) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export class MemoryRemote implements Remote {
  constructor(private server: MemoryServer) {}

  private check() {
    if (!this.server.online) throw new Error('offline');
  }

  async transact(collection: CollectionName, id: string, decide: (c: RemoteDoc | null) => Promise<RemoteWrite | null>) {
    this.check();
    const key = `${collection}/${id}`;
    const before = this.server.docs.get(key) ?? null;
    this.server.reads++;
    const w = await decide(before ? structuredClone(before) : null);
    this.check();
    // Optimistic concurrency like Firestore: abort if the doc changed during decide.
    if ((this.server.docs.get(key) ?? null) !== before) throw new Error('transaction-contention');
    if (w) this.server.commit(collection, w);
  }

  async pullSince(collection: CollectionName, sinceMs: number) {
    this.check();
    const out = this.server
      .all(collection)
      .filter((d) => d.updatedAt > sinceMs)
      .sort((a, b) => a.updatedAt - b.updatedAt);
    this.server.reads += Math.max(1, out.length);
    return structuredClone(out);
  }

  listen(collection: CollectionName, since: number, cb: (d: RemoteDoc[]) => void) {
    return this.server.addListener({ collection, since, cb });
  }

  async getKeyring() {
    this.check();
    return this.server.keyring ? structuredClone(this.server.keyring) : null;
  }

  async putKeyring(doc: KeyringDoc, expectExisting: boolean) {
    this.check();
    if (!expectExisting && this.server.keyring) throw new RemoteRejected('keyring exists');
    this.server.keyring = structuredClone(doc);
  }
}
