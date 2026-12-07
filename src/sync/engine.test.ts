import { beforeEach, describe, expect, it } from 'vitest';
import { RoseDB } from '../db/dexie';
import { Repo } from '../db/repo';
import type { CollectionName, LocalRecord, TestNoteData } from '../db/types';
import { SyncEngine } from './engine';
import { MemoryServer } from './memoryRemote';
import type { Remote } from './remote';

const UID = 'user-1';
let n = 0;

async function newKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

interface Device {
  db: RoseDB;
  repo: Repo;
  engine: SyncEngine;
  clock: { t: number };
}

function device(server: MemoryServer, key: CryptoKey, opts: { clock?: number; remote?: Remote; dbName?: string } = {}): Device {
  const clock = { t: opts.clock ?? 1_700_000_000_000 };
  const now = () => clock.t;
  const db = new RoseDB(opts.dbName ?? `test-${++n}`);
  const repo = new Repo(db, now);
  const engine = new SyncEngine({ db, remote: opts.remote ?? server.remote(), uid: UID, key, collections: ['settings', 'testNotes'], now });
  return { db, repo, engine, clock };
}

const note = (d: Device, id: string) => d.repo.get<TestNoteData>('testNotes', id);
const texts = async (d: Device) => (await d.repo.list<TestNoteData>('testNotes')).map((r) => r.data.text).sort();

let server: MemoryServer;
let key: CryptoKey;
beforeEach(async () => {
  server = new MemoryServer();
  key = await newKey();
});

describe('sync engine', () => {
  it('syncs a record from one device to another; the server holds only ciphertext', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'rahasia: beli susu' });
    await a.repo.put('settings', 'main', { theme: 'Lavender', locale: 'id' });
    await a.engine.sync();
    await b.engine.sync();

    expect((await note(b, 'n1'))?.data.text).toBe('rahasia: beli susu');
    expect((await b.repo.get<{ theme: string }>('settings', 'main'))?.data.theme).toBe('Lavender');

    const stored = JSON.stringify(server.all());
    for (const plain of ['rahasia', 'susu', 'Lavender', 'theme', 'text']) expect(stored).not.toContain(plain);
    for (const doc of server.all()) {
      expect(Object.keys(doc).sort()).toEqual(['createdAt', 'deleted', 'id', 'payload', 'updatedAt', 'version']);
    }
    expect(a.engine.getStatus()).toMatchObject({ state: 'idle', pending: 0 });
  });

  it('coalesces repeated offline edits into one write', async () => {
    const a = device(server, key);
    for (let i = 0; i < 5; i++) {
      a.clock.t += 1000;
      await a.repo.put('testNotes', 'n1', { text: `draft ${i}` });
    }
    expect(await a.db.outbox.count()).toBe(1);
    await a.engine.sync();
    expect(server.writes).toBe(1);
    expect(server.all('testNotes')[0].version).toBe(1);
  });

  it('keeps edits made offline and pushes them later', async () => {
    const a = device(server, key);
    const b = device(server, key);
    server.online = false;
    await a.repo.put('testNotes', 'n1', { text: 'offline' });
    await a.engine.sync();
    expect(a.engine.getStatus()).toMatchObject({ state: 'offline', pending: 1 });
    server.online = true;
    await a.engine.sync();
    await b.engine.sync();
    expect(await texts(b)).toEqual(['offline']);
  });

  it('does not miss an old offline edit pushed after another device already pulled (clock skew)', async () => {
    const a = device(server, key, { clock: 1_700_000_000_000 - 86_400_000 }); // a day behind
    const b = device(server, key);
    await b.repo.put('testNotes', 'b1', { text: 'from b' });
    await b.engine.sync();
    await a.repo.put('testNotes', 'a1', { text: 'from a, old clock' });
    await a.engine.sync();
    await b.engine.sync();
    expect(await texts(b)).toEqual(['from a, old clock', 'from b']);
  });

  it('last write wins by edit time: newer local edit overwrites, older remote kept as history', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'v1' });
    await a.engine.sync();
    await b.engine.sync();

    a.clock.t += 1000;
    await a.repo.put('testNotes', 'n1', { text: 'a edit (older)' });
    b.clock.t += 2000;
    await b.repo.put('testNotes', 'n1', { text: 'b edit (newer)' });

    await a.engine.sync(); // a pushes v2
    await b.engine.sync(); // b sees v2 != base v1, b is newer -> writes v3
    await a.engine.sync();

    expect((await note(a, 'n1'))?.data.text).toBe('b edit (newer)');
    expect((await note(b, 'n1'))?.data.text).toBe('b edit (newer)');
    const hist = await b.db.conflicts.toArray();
    expect(hist).toHaveLength(1);
    expect(hist[0].lost.data).toEqual({ text: 'a edit (older)' });
    expect(server.all('testNotes')[0].version).toBe(3);
  });

  it('an older local edit loses on push and is kept as history', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'v1' });
    await a.engine.sync();
    await b.engine.sync();

    b.clock.t += 5000;
    await b.repo.put('testNotes', 'n1', { text: 'b newer' });
    await b.engine.sync();
    a.clock.t += 1000;
    await a.repo.put('testNotes', 'n1', { text: 'a older' });
    await a.engine.sync();

    expect((await note(a, 'n1'))?.data.text).toBe('b newer');
    expect(await a.db.outbox.count()).toBe(0);
    expect((await a.db.conflicts.toArray()).map((c) => c.lost.data)).toEqual([{ text: 'a older' }]);
  });

  it('a pull does not overwrite a newer pending local edit', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'v1' });
    await a.engine.sync();
    await b.engine.sync();
    a.clock.t += 1000;
    await a.repo.put('testNotes', 'n1', { text: 'a remote' });
    await a.engine.sync();
    b.clock.t += 5000;
    await b.repo.put('testNotes', 'n1', { text: 'b pending' });
    await b.engine.pull(); // pull only, before pushing
    expect((await note(b, 'n1'))?.data.text).toBe('b pending');
    expect((await b.db.records('testNotes').get('n1'))?.version).toBe(2);
    await b.engine.sync();
    await a.engine.sync();
    expect((await note(a, 'n1'))?.data.text).toBe('b pending');
  });

  it('syncs deletes and clears content from the payload', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'to delete' });
    await a.engine.sync();
    await b.engine.sync();
    await b.repo.remove('testNotes', 'n1');
    await b.engine.sync();
    await a.engine.sync();
    expect(await note(a, 'n1')).toBeUndefined();
    expect(((await a.db.records('testNotes').get('n1')) as LocalRecord).data).toBeNull();
    expect(server.all('testNotes')[0].deleted).toBe(true);
  });

  it('a wiped device re-downloads everything', async () => {
    const a = device(server, key);
    for (let i = 0; i < 25; i++) await a.repo.put('testNotes', `n${i}`, { text: `note ${i}` });
    await a.engine.sync();
    const fresh = device(server, key);
    await fresh.engine.sync();
    expect(await fresh.repo.list('testNotes')).toHaveLength(25);
  });

  it('skips records that fail to decrypt and keeps syncing the rest', async () => {
    const a = device(server, key);
    await a.repo.put('testNotes', 'good', { text: 'ok' });
    await a.repo.put('testNotes', 'bad', { text: 'x' });
    await a.engine.sync();
    const bad = server.docs.get('testNotes/bad')!;
    bad.payload = { ...bad.payload, ct: server.docs.get('testNotes/good')!.payload.ct };
    const b = device(server, key);
    await b.engine.sync();
    expect(await texts(b)).toEqual(['ok']);
    expect(b.engine.getStatus().errors).toBe(1);
  });

  it('a device with a different key cannot read anything', async () => {
    const a = device(server, key);
    await a.repo.put('testNotes', 'n1', { text: 'secret' });
    await a.engine.sync();
    const intruder = device(server, await newKey());
    await intruder.engine.sync();
    expect(await intruder.repo.list('testNotes')).toHaveLength(0);
    expect(intruder.engine.getStatus().errors).toBe(1);
  });

  it('keeps an edit made while its previous version was being pushed', async () => {
    const a: Device = {} as Device;
    const inner = server.remote();
    const racing: Remote = {
      ...inner,
      pullSince: inner.pullSince.bind(inner),
      getKeyring: inner.getKeyring.bind(inner),
      putKeyring: inner.putKeyring.bind(inner),
      async transact(c: CollectionName, id: string, decide) {
        await inner.transact(c, id, decide);
        a.clock.t += 10;
        await a.repo.put('testNotes', 'n1', { text: 'edited mid-push' });
      }
    };
    Object.assign(a, device(server, key, { remote: racing }));
    await a.repo.put('testNotes', 'n1', { text: 'first' });
    await a.engine.push();
    expect(await a.db.outbox.count()).toBe(1);
    expect((await a.db.records('testNotes').get('n1'))?.version).toBe(1);
    Object.assign(a, { engine: new SyncEngine({ db: a.db, remote: inner, uid: UID, key, collections: ['testNotes'], now: () => a.clock.t }) });
    await a.engine.sync();
    const b = device(server, key);
    await b.engine.sync();
    expect((await note(b, 'n1'))?.data.text).toBe('edited mid-push');
  });

  it('applies live updates from the listener', async () => {
    const a = device(server, key);
    const b = device(server, key);
    await b.engine.listen();
    await a.repo.put('testNotes', 'n1', { text: 'live' });
    await a.engine.sync();
    await new Promise((r) => setTimeout(r, 20));
    expect(await texts(b)).toEqual(['live']);
    b.engine.stopListening();
  });

  it('pulls only what changed since the last sync', async () => {
    const a = device(server, key);
    for (let i = 0; i < 10; i++) await a.repo.put('testNotes', `n${i}`, { text: `${i}` });
    await a.engine.sync();
    const b = device(server, key);
    await b.engine.sync();
    const before = b.engine.getStatus().pulled;
    await b.engine.sync();
    expect(b.engine.getStatus().pulled).toBe(before);
  });
});
