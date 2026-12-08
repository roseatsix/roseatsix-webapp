import type { RoseDB } from '../db/dexie';
import type { Drive } from './drive';
import { openFile, sealFile } from './fileCrypto';

/** A file a record points to (inside the encrypted payload, `attachments[]`). Drive name = id. */
export interface Attachment {
  id: string;
  mime: string;
  size: number;
  w?: number;
  h?: number;
}

/**
 * Device copy of an encrypted file (Dexie `files`, never synced through Firestore).
 * pending: saved here, not yet in Drive. synced: in Drive (kept here as a cache).
 * trash: to be deleted from Drive (bytes dropped).
 */
export interface FileRow {
  id: string;
  state: 'pending' | 'synced' | 'trash';
  sealed: Uint8Array<ArrayBuffer> | null;
  at: number;
}

export interface FileCtx {
  db: RoseDB;
  key: CryptoKey;
  uid: string;
}

export async function saveFile(ctx: FileCtx, bytes: Uint8Array<ArrayBuffer>, mime: string, meta: { w?: number; h?: number } = {}, id: string = crypto.randomUUID()): Promise<Attachment> {
  const sealed = await sealFile(ctx.key, ctx.uid, id, bytes);
  await ctx.db.files.put({ id, state: 'pending', sealed, at: Date.now() });
  return { id, mime, size: bytes.length, ...meta };
}

/** Decrypted bytes if this device has the file, else null (fetch it with fetchMissing). */
export async function readFile(ctx: FileCtx, id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const row = await ctx.db.files.get(id);
  if (!row?.sealed || row.state === 'trash') return null;
  return openFile(ctx.key, ctx.uid, id, row.sealed);
}

export async function hasFile(db: RoseDB, id: string) {
  const row = await db.files.get(id);
  return !!row?.sealed && row.state !== 'trash';
}

export const pendingUploads = (db: RoseDB) => db.files.where('state').anyOf('pending', 'trash').count();

/** Remove a file from a record. Never-uploaded files go at once; uploaded ones are deleted from Drive on the next upload. */
export async function trashFile(db: RoseDB, id: string) {
  const row = await db.files.get(id);
  if (!row || row.state === 'pending') await db.files.delete(id);
  else await db.files.put({ id, state: 'trash', sealed: null, at: Date.now() });
}

/** Upload waiting files and carry out deletions. Safe to repeat: a file already in Drive is not uploaded twice. */
export async function uploadPending(db: RoseDB, drive: Drive): Promise<{ uploaded: number; removed: number }> {
  const rows = await db.files.where('state').anyOf('pending', 'trash').toArray();
  if (!rows.length) return { uploaded: 0, removed: 0 };
  const known = await drive.find(rows.map((r) => r.id));
  let uploaded = 0;
  let removed = 0;
  for (const r of rows) {
    if (r.state === 'trash') {
      const driveId = known.get(r.id);
      if (driveId) await drive.remove(driveId);
      await db.files.delete(r.id);
      removed++;
    } else {
      if (!known.has(r.id)) await drive.upload(r.id, r.sealed!);
      await db.files.update(r.id, { state: 'synced' });
      uploaded++;
    }
  }
  return { uploaded, removed };
}

/** Download files this device doesn't have yet. Returns the ids Drive doesn't have (not uploaded by their device yet). */
export async function fetchMissing(db: RoseDB, drive: Drive, ids: string[]): Promise<string[]> {
  const want: string[] = [];
  for (const id of new Set(ids)) if (!(await db.files.get(id))) want.push(id);
  if (!want.length) return [];
  const found = await drive.find(want);
  for (const id of want) {
    const driveId = found.get(id);
    if (driveId) await db.files.put({ id, state: 'synced', sealed: await drive.download(driveId), at: Date.now() });
  }
  return want.filter((id) => !found.has(id));
}

/** A photo picked in a form but not saved yet: bytes stay in memory until the record is saved. */
export interface NewFile extends Attachment {
  bytes: Uint8Array<ArrayBuffer>;
  url: string;
}
export const isNewFile = (a: Attachment): a is NewFile => 'bytes' in a;

/**
 * Store a record's files: encrypt and queue new ones, drop ones no longer listed.
 * Returns the attachments to keep in the record (without bytes).
 */
export async function commitFiles(ctx: FileCtx, next: Attachment[], before: Attachment[] = []): Promise<Attachment[]> {
  const out: Attachment[] = [];
  for (const a of next) {
    if (isNewFile(a)) out.push(await saveFile(ctx, a.bytes, a.mime, { w: a.w, h: a.h }, a.id));
    else out.push({ id: a.id, mime: a.mime, size: a.size, ...(a.w ? { w: a.w, h: a.h } : {}) });
  }
  for (const b of before) if (!next.some((a) => a.id === b.id)) await trashFile(ctx.db, b.id);
  return out;
}
