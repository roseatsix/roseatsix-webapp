import 'fake-indexeddb/auto';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { enc } from '../crypto/bytes';
import { RoseDB } from '../db/dexie';
import { Repo } from '../db/repo';
import type { Batch, Item } from '../domain/inventory';
import type { Transaction } from '../domain/money';
import type { JournalCategory, JournalEntry } from '../domain/types';
import type { Note } from '../domain/vault';
import { driveClient, type Drive, type DriveFile } from '../files/drive';
import { BadFileError } from '../files/fileCrypto';
import { readFile, saveFile, type FileCtx } from '../files/store';
import { BadArchiveError, buildArchive, readArchive, toCsv } from './archive';
import { BACKUP_PREFIX, backupDue, exportArchive, importArchive, KEEP_BACKUPS, listBackups, openBackup, restoreBackup, runBackup, sealBackup, WEEK } from './backup';

const gcmKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

/** In-memory Drive app folder. */
function memDrive(): Drive & { files: Map<string, DriveFile & { bytes: Uint8Array<ArrayBuffer> }> } {
  const files = new Map<string, DriveFile & { bytes: Uint8Array<ArrayBuffer> }>();
  let n = 0;
  return {
    files,
    async upload(name, bytes) {
      const id = `d${++n}`;
      files.set(id, { id, name, size: bytes.length, createdAt: n, bytes: bytes.slice() });
      return id;
    },
    async find(names) {
      return new Map([...files.values()].filter((f) => names.includes(f.name)).map((f) => [f.name, f.id]));
    },
    async list(prefix) {
      return [...files.values()].filter((f) => f.name.startsWith(prefix)).sort((a, b) => b.createdAt - a.createdAt).map(({ bytes: _b, ...f }) => f);
    },
    async download(id) {
      return files.get(id)!.bytes.slice();
    },
    async remove(id) {
      files.delete(id);
    }
  };
}

let n = 0;
let repo: Repo;
let ctx: FileCtx;
beforeEach(async () => {
  const db = new RoseDB(`backup-${++n}`);
  repo = new Repo(db);
  ctx = { db, key: await gcmKey(), uid: 'u1' };
});

const cat: JournalCategory = { name: 'Work', colour: '#3F7FE0', icon: 'briefcase', order: 0, archived: false, prompts: [{ id: 'p1', question: 'What did I finish?', order: 0 }, { id: 'p2', question: 'Focus', order: 1, type: 'rating' }] };
const entry = (p: Partial<JournalEntry> = {}): JournalEntry => ({ timestamp: new Date(2026, 11, 9, 9, 5).getTime(), categoryId: 'c1', text: 'Wrote the backup', promptAnswers: [{ promptId: 'p1', answer: 'Tests' }], values: { p2: 4 }, mood: null, taskId: null, tags: ['work'], links: [], ...p });
const tx: Transaction = { type: 'expense', amount: 86500, currency: 'IDR', occurredAt: Date.UTC(2026, 11, 8, 5), categoryId: 'f1', merchant: 'Warung "Bu Sri", Jl. Kenanga', method: 'Cash', note: '', tags: [], links: [] };

async function seed() {
  await repo.put('journalCategories', 'c1', cat);
  await repo.put('journalEntries', 'e1', entry());
  await repo.put('financeCategories', 'f1', { name: 'Food', icon: 'utensils', colour: '#E0752F', kind: 'expense', monthlyBudget: null, order: 0 });
  await repo.put('transactions', 't1', tx);
  await repo.put<Item>('items', 'i1', { name: 'Rice', barcodes: ['899'], qrLabelId: null, categoryId: null, placeId: null, unit: 'kg', lowStockAt: null, replaceEveryDays: null, lastReplacedAt: null, warrantyEnd: null, note: '', status: 'active', tags: [], links: [] });
  await repo.put<Batch>('batches', 'b1', { itemId: 'i1', qty: 5, placeId: null, purchasedAt: null, expiresAt: Date.UTC(2027, 0, 1), openedAt: null, price: 70000, shop: '', transactionId: null });
  await repo.put<Note>('notes', 'n1', { title: 'Car papers', body: 'STNK renews in **March**', tags: [], links: [] });
  await repo.put('testNotes', 'x1', { text: 'device test' });
  await repo.put('deviceInfo', 'dev1', { name: 'phone' });
  await repo.put('tasks', 'gone', { title: 'deleted' });
  await repo.remove('tasks', 'gone');
}

describe('archive format', () => {
  it('writes JSON per collection, CSV, Markdown and a manifest, and reads the records back', async () => {
    await seed();
    const photo = enc.encode('jpeg bytes');
    const att = await saveFile(ctx, photo, 'image/jpeg');
    await repo.put('journalEntries', 'e2', entry({ text: 'With photo', attachments: [att], timestamp: new Date(2026, 11, 9, 11, 0).getTime() }));
    const { bytes, missing } = await exportArchive(ctx, ['journal', 'money', 'home', 'vault'], Date.UTC(2026, 11, 9));
    expect(missing).toBe(0);
    const z = unzipSync(bytes);
    expect(Object.keys(z).sort()).toEqual(
      ['app/settings.json', 'app/workbenchItems.json', 'app/workbenchRuns.json', `files/${att.id}.jpg`, 'home/batches.csv', 'home/batches.json', 'home/inventoryCategories.json', 'home/items.csv', 'home/items.json', 'home/locations.json', 'home/shoppingList.json', 'home/usageLogs.json', 'journal/days/2026-12-09.md', 'journal/events.json', 'journal/habits.json', 'journal/journalCategories.json', 'journal/journalEntries.json', 'journal/reviews.json', 'journal/tasks.json', 'manifest.json', 'money/financeCategories.json', 'money/people.json', 'money/splits.json', 'money/subscriptions.csv', 'money/subscriptions.json', 'money/transactions.csv', 'money/transactions.json', 'vault/notes.json', 'vault/notes/car-papers.md', 'vault/vaultDocs.json'].sort()
    );
    // Device-only collections and deleted records are left out.
    expect(JSON.parse(strFromU8(z['journal/tasks.json']))).toEqual([]);
    expect(strFromU8(z['files/' + att.id + '.jpg'])).toBe('jpeg bytes');
    const md = strFromU8(z['journal/days/2026-12-09.md']);
    expect(md).toBe('# 2026-12-09\n\n## 09:05 Work\n\nWrote the backup\n\n- What did I finish?: Tests\n- Focus: 4\n\n#work\n\n## 11:00 Work\n\nWith photo\n\n- What did I finish?: Tests\n- Focus: 4\n\n#work\n');
    expect(strFromU8(z['money/transactions.csv'])).toBe('id,date,type,amount,currency,category,merchant,method,note,tags\r\nt1,2026-12-08T05:00:00.000Z,expense,86500,IDR,Food,"Warung ""Bu Sri"", Jl. Kenanga",Cash,,\r\n');
    expect(strFromU8(z['home/items.csv'])).toContain('i1,Rice,,,5,kg,899,,active,');
    expect(strFromU8(z['vault/notes/car-papers.md'])).toBe('# Car papers\n\nSTNK renews in **March**\n');

    const back = readArchive(bytes);
    expect(back.manifest).toMatchObject({ app: 'poppy-the-cat', format: 1, kind: 'export', counts: { journalEntries: 2, transactions: 1, tasks: 0 } });
    expect(back.records.transactions).toEqual([{ id: 't1', createdAt: expect.any(Number), editedAt: expect.any(Number), data: tx }]);
    expect(back.files).toEqual([{ id: att.id, mime: 'image/jpeg', bytes: photo }]);
  });

  it('exports only the chosen modules, counting attachments this device lacks', async () => {
    await seed();
    await repo.put('transactions', 't2', { ...tx, attachments: [{ id: 'not-here', mime: 'image/jpeg', size: 3 }] });
    const { bytes, missing } = await exportArchive(ctx, ['money'], 1);
    const names = Object.keys(unzipSync(bytes));
    expect(names.some((p) => p.startsWith('journal/') || p.startsWith('home/') || p.startsWith('vault/'))).toBe(false);
    expect(names).toContain('money/transactions.csv');
    expect(missing).toBe(1);
  });

  it('refuses anything that is not one of its archives', () => {
    expect(() => readArchive(enc.encode('not a zip'))).toThrow(BadArchiveError);
    expect(() => readArchive(buildArchive('backup', {}, 1).slice(0, 10))).toThrow(BadArchiveError);
  });

  it('quotes CSV cells only when needed', () => {
    expect(toCsv([['a', 1, null], ['x,y', 'say "hi"', 'two\nlines']])).toBe('a,1,\r\n"x,y","say ""hi""","two\nlines"\r\n');
  });
});

describe('import', () => {
  it('restores missing and deleted records, keeps newer local edits, and changes nothing the second time', async () => {
    await seed();
    const { bytes } = await exportArchive(ctx, ['journal', 'money', 'home', 'vault'], 1);

    // On this device: one entry deleted, one transaction edited after the export.
    await repo.remove('journalEntries', 'e1');
    await repo.put('transactions', 't1', { ...tx, amount: 90000 });
    await repo.db.outbox.clear();

    const first = await importArchive(repo, ctx, bytes);
    expect(first.restored).toBe(1);
    expect((await repo.get<JournalEntry>('journalEntries', 'e1'))?.data.text).toBe('Wrote the backup');
    expect((await repo.get<Transaction>('transactions', 't1'))?.data.amount).toBe(90000);
    // The restored record is queued for sync, with a new edit time so it beats the server's tombstone.
    expect((await repo.db.outbox.toArray()).map((o) => o.key)).toEqual(['journalEntries/e1']);

    const second = await importArchive(repo, ctx, bytes);
    expect(second).toEqual({ restored: 0, kept: first.restored + first.kept, files: 0 });
  });

  it('fills an empty device (a fresh install) and adds the attached files for upload', async () => {
    const photo = enc.encode('receipt');
    const att = await saveFile(ctx, photo, 'image/jpeg');
    await repo.put('transactions', 't1', { ...tx, attachments: [att] });
    const { bytes } = await exportArchive(ctx, ['money'], 1);

    const db2 = new RoseDB(`backup-fresh-${n}`);
    const repo2 = new Repo(db2);
    const ctx2 = { ...ctx, db: db2 };
    const res = await importArchive(repo2, ctx2, bytes);
    expect(res).toEqual({ restored: 1, kept: 0, files: 1 });
    expect(await readFile(ctx2, att.id)).toEqual(photo);
    expect((await db2.files.get(att.id))?.state).toBe('pending');
  });
});

describe('encrypted backup in Drive', () => {
  it('uploads only ciphertext, restores from it, and is bound to key, owner and name', async () => {
    await seed();
    const drive = memDrive();
    const done = await runBackup(ctx, drive, Date.UTC(2026, 11, 9, 7, 30));
    expect(done.name).toMatch(/^poppy-backup-20261209-073000-[0-9a-f]{4}$/);
    const stored = [...drive.files.values()][0];
    expect(stored.name).toBe(done.name);
    expect(done.size).toBe(stored.bytes.length);
    const text = new TextDecoder('latin1').decode(stored.bytes);
    for (const plain of ['Wrote the backup', 'Warung', 'manifest', 'journalEntries']) expect(text).not.toContain(plain);

    await expect(openBackup(ctx.key, 'u2', done.name, stored.bytes)).rejects.toBeInstanceOf(BadFileError);
    await expect(openBackup(ctx.key, 'u1', `${BACKUP_PREFIX}other`, stored.bytes)).rejects.toBeInstanceOf(BadFileError);
    await expect(openBackup(await gcmKey(), 'u1', done.name, stored.bytes)).rejects.toBeInstanceOf(BadFileError);
    // A backup holds records only, no CSV, Markdown or files.
    const names = Object.keys(unzipSync(await openBackup(ctx.key, 'u1', done.name, stored.bytes)));
    expect(names.every((p) => p.endsWith('.json'))).toBe(true);
    expect(names).not.toContain('app/testNotes.json');

    // Another device, same account and key, empty database.
    const db2 = new RoseDB(`backup-dev2-${n}`);
    const repo2 = new Repo(db2);
    const [file] = await listBackups(drive);
    const res = await restoreBackup(repo2, { ...ctx, db: db2 }, drive, file);
    expect(res.restored).toBe(7);
    expect((await repo2.get<Note>('notes', 'n1'))?.data.title).toBe('Car papers');
    expect(await repo2.get('deviceInfo', 'dev1')).toBeUndefined();
  });

  it(`keeps the newest ${KEEP_BACKUPS} backups and leaves other files alone`, async () => {
    const drive = memDrive();
    await drive.upload('photo-id', enc.encode('x'));
    for (let i = 0; i < 6; i++) await runBackup(ctx, drive, Date.UTC(2026, 11, 1 + i));
    const left = await listBackups(drive);
    expect(left).toHaveLength(KEEP_BACKUPS);
    expect(left[0].name).toMatch(/^poppy-backup-20261206/);
    expect(left.at(-1)!.name).toMatch(/^poppy-backup-20261203/);
    expect([...drive.files.values()].some((f) => f.name === 'photo-id')).toBe(true);
  });

  it('is due weekly unless switched off', () => {
    expect(backupDue(undefined, 0)).toBe(true);
    expect(backupDue({ lastAt: 1000 }, 1000 + WEEK - 1)).toBe(false);
    expect(backupDue({ lastAt: 1000 }, 1000 + WEEK)).toBe(true);
    expect(backupDue({ weekly: false }, 1)).toBe(false);
  });

  it('lists backups through the Drive REST API, newest first, across pages', async () => {
    const urls: string[] = [];
    const fetch = async (url: string) => {
      urls.push(url);
      const u = new URL(url);
      expect(u.searchParams.get('spaces')).toBe('appDataFolder');
      expect(u.searchParams.get('q')).toBe(`name contains '${BACKUP_PREFIX}' and trashed = false`);
      return u.searchParams.get('pageToken')
        ? Response.json({ files: [{ id: 'b', name: `${BACKUP_PREFIX}b`, size: '20', createdTime: '2026-12-09T00:00:00Z' }] })
        : Response.json({ nextPageToken: 'p2', files: [{ id: 'a', name: `${BACKUP_PREFIX}a`, size: '10', createdTime: '2026-12-02T00:00:00Z' }, { id: 'z', name: `x-${BACKUP_PREFIX}`, size: '1' }] });
    };
    const list = await driveClient(fetch, 'tok').list(BACKUP_PREFIX);
    expect(list.map((f) => [f.id, f.size])).toEqual([['b', 20], ['a', 10]]);
    expect(urls).toHaveLength(2);
  });
});

// Unused import guard for sealBackup (kept exported for the UI).
void sealBackup;
