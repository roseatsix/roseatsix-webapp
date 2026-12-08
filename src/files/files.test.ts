import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { RoseDB } from '../db/dexie';
import { enc } from '../crypto/bytes';
import { DriveAuthError, driveClient } from './drive';
import { BadFileError, openFile, sealFile } from './fileCrypto';
import { fetchMissing, pendingUploads, readFile, saveFile, trashFile, uploadPending } from './store';

const gcmKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

/** A fake Drive REST API (appDataFolder only) behind fetch, holding exactly the bytes it was sent. */
function fakeDrive(token = 'tok') {
  const files = new Map<string, { name: string; bytes: Uint8Array; parents: string[] }>();
  let n = 0;
  const calls: string[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url.split('?')[0]}`);
    if ((init.headers as Record<string, string>).Authorization !== `Bearer ${token}`) return new Response('', { status: 401 });
    const u = new URL(url);
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const ct = (init.headers as Record<string, string>)['Content-Type'];
      const boundary = ct.split('boundary=')[1];
      const raw = new Uint8Array(await (init.body as Blob).arrayBuffer());
      const text = new TextDecoder('latin1').decode(raw);
      const parts = text.split(`--${boundary}`);
      const meta = JSON.parse(parts[1].split('\r\n\r\n')[1].trim());
      const start = text.indexOf('\r\n\r\n', text.indexOf('application/octet-stream')) + 4;
      const end = text.lastIndexOf(`\r\n--${boundary}--`);
      const id = `d${++n}`;
      files.set(id, { name: meta.name, bytes: raw.slice(start, end), parents: meta.parents });
      return Response.json({ id });
    }
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      expect(u.searchParams.get('spaces')).toBe('appDataFolder');
      const names = [...(u.searchParams.get('q') ?? '').matchAll(/name = '([^']+)'/g)].map((m) => m[1]);
      return Response.json({ files: [...files].filter(([, f]) => names.includes(f.name)).map(([id, f]) => ({ id, name: f.name })) });
    }
    const id = decodeURIComponent(u.pathname.split('/').pop()!);
    if (!files.has(id)) return new Response('', { status: 404 });
    if (method === 'DELETE') {
      files.delete(id);
      return new Response(null, { status: 204 });
    }
    return new Response(files.get(id)!.bytes.slice());
  };
  return { files, calls, fetch: fetch as (u: string, i?: RequestInit) => Promise<Response> };
}

describe('file encryption', () => {
  it('round-trips and is bound to owner and id', async () => {
    const key = await gcmKey();
    const data = enc.encode('photo bytes '.repeat(100));
    const sealed = await sealFile(key, 'u1', 'f1', data);
    expect(new TextDecoder().decode(sealed.slice(0, 4))).toBe('RSF1');
    expect(new TextDecoder('latin1').decode(sealed)).not.toContain('photo bytes');
    expect(await openFile(key, 'u1', 'f1', sealed)).toEqual(data);
    await expect(openFile(key, 'u1', 'f2', sealed)).rejects.toBeInstanceOf(BadFileError);
    await expect(openFile(key, 'u2', 'f1', sealed)).rejects.toBeInstanceOf(BadFileError);
    await expect(openFile(await gcmKey(), 'u1', 'f1', sealed)).rejects.toBeInstanceOf(BadFileError);
    const bad = sealed.slice();
    bad[bad.length - 1] ^= 1;
    await expect(openFile(key, 'u1', 'f1', bad)).rejects.toBeInstanceOf(BadFileError);
    await expect(openFile(key, 'u1', 'f1', enc.encode('nope'))).rejects.toBeInstanceOf(BadFileError);
  });
});

describe('Drive file store', () => {
  it('queues on the device, uploads only ciphertext to appDataFolder, and another device downloads it', async () => {
    const key = await gcmKey();
    const a = { db: new RoseDB(`files-a-${Math.random()}`), key, uid: 'u' };
    const b = { db: new RoseDB(`files-b-${Math.random()}`), key, uid: 'u' };
    const drive = fakeDrive();
    const photo = enc.encode('JPEGDATA-secret-receipt');

    const att = await saveFile(a, photo, 'image/jpeg', { w: 10, h: 20 });
    expect(att).toMatchObject({ mime: 'image/jpeg', size: photo.length, w: 10, h: 20 });
    expect(await pendingUploads(a.db)).toBe(1);
    expect(await readFile(a, att.id)).toEqual(photo);

    expect(await uploadPending(a.db, driveClient(drive.fetch, 'tok'))).toEqual({ uploaded: 1, removed: 0 });
    expect(await pendingUploads(a.db)).toBe(0);
    const stored = [...drive.files.values()];
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe(att.id);
    expect(stored[0].parents).toEqual(['appDataFolder']);
    expect(new TextDecoder('latin1').decode(stored[0].bytes)).not.toContain('secret');

    // Repeating does nothing; a retry after a lost response doesn't upload twice.
    await a.db.files.update(att.id, { state: 'pending' });
    await uploadPending(a.db, driveClient(drive.fetch, 'tok'));
    expect(drive.files.size).toBe(1);

    expect(await readFile(b, att.id)).toBeNull();
    expect(await fetchMissing(b.db, driveClient(drive.fetch, 'tok'), [att.id, 'not-uploaded-yet'])).toEqual(['not-uploaded-yet']);
    expect(await readFile(b, att.id)).toEqual(photo);
  });

  it('deletes from Drive on the next upload; never-uploaded files go at once', async () => {
    const key = await gcmKey();
    const ctx = { db: new RoseDB(`files-c-${Math.random()}`), key, uid: 'u' };
    const drive = fakeDrive();
    const up = await saveFile(ctx, enc.encode('one'), 'image/jpeg');
    await uploadPending(ctx.db, driveClient(drive.fetch, 'tok'));
    const local = await saveFile(ctx, enc.encode('two'), 'image/jpeg');
    await trashFile(ctx.db, local.id);
    expect(await ctx.db.files.get(local.id)).toBeUndefined();
    await trashFile(ctx.db, up.id);
    expect(await readFile(ctx, up.id)).toBeNull();
    expect(await pendingUploads(ctx.db)).toBe(1);
    expect(await uploadPending(ctx.db, driveClient(drive.fetch, 'tok'))).toEqual({ uploaded: 0, removed: 1 });
    expect(drive.files.size).toBe(0);
    expect(await ctx.db.files.count()).toBe(0);
  });

  it('reports an expired token so the app can ask Google again; the queue stays', async () => {
    const key = await gcmKey();
    const ctx = { db: new RoseDB(`files-d-${Math.random()}`), key, uid: 'u' };
    const drive = fakeDrive('fresh');
    await saveFile(ctx, enc.encode('x'), 'image/jpeg');
    await expect(uploadPending(ctx.db, driveClient(drive.fetch, 'old'))).rejects.toBeInstanceOf(DriveAuthError);
    expect(await pendingUploads(ctx.db)).toBe(1);
    await uploadPending(ctx.db, driveClient(drive.fetch, 'fresh'));
    expect(await pendingUploads(ctx.db)).toBe(0);
  });
});

describe('journal photos', () => {
  it('saves picked photos encrypted with the entry, keeps no bytes in the record, and drops removed ones', async () => {
    const { Repo } = await import('../db/repo');
    const { emptyDraft, saveDraft, draftFromEntry } = await import('../features/journal/entryModel');
    const key = await gcmKey();
    const db = new RoseDB(`files-j-${Math.random()}`);
    const repo = new Repo(db);
    const ctx = { db, key, uid: 'u' };
    const bytes = enc.encode('jpeg');
    const pick = { id: 'p1', mime: 'image/jpeg', size: bytes.length, w: 4, h: 3, bytes, url: 'blob:x' };
    const id = await saveDraft(repo, { ...emptyDraft('cat-work'), photos: [pick] }, undefined, ctx);
    const rec = await repo.get<{ attachments: unknown[] }>('journalEntries', id);
    expect(rec?.data.attachments).toEqual([{ id: 'p1', mime: 'image/jpeg', size: 4, w: 4, h: 3 }]);
    expect(await readFile(ctx, 'p1')).toEqual(bytes);
    expect(await pendingUploads(db)).toBe(1);
    const d = draftFromEntry(rec!.data as never);
    await saveDraft(repo, { ...d, text: 'no photo now', photos: [] }, id, ctx);
    expect(await db.files.count()).toBe(0);
    expect((await repo.get<{ attachments?: unknown[] }>('journalEntries', id))?.data.attachments).toBeUndefined();
  });
});
