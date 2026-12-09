import type { RoseDB } from '../db/dexie';
import type { Repo } from '../db/repo';
import type { CollectionName, LocalRecord } from '../db/types';
import type { Drive, DriveFile } from '../files/drive';
import { openFile, sealFile } from '../files/fileCrypto';
import { hasFile, readFile, saveFile, type FileCtx } from '../files/store';
import { attachmentIds, BACKED_UP, buildArchive, MODULE_COLLECTIONS, readArchive, type ArchiveFile, type ExportModule, type Records } from './archive';

/** Encrypted backups in the Drive app folder are named poppy-backup-YYYYMMDD-HHMMSS-xxxx. */
export const BACKUP_PREFIX = 'poppy-backup-';
/** Backups kept in Drive; older ones are deleted after a new one is uploaded. */
export const KEEP_BACKUPS = 4;
export { backupDue, WEEK } from './due';



const pad = (n: number) => String(n).padStart(2, '0');
export function backupName(at: number): string {
  const d = new Date(at);
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `${BACKUP_PREFIX}${stamp}-${crypto.randomUUID().slice(0, 4)}`;
}

async function collect(db: RoseDB, collections: CollectionName[]): Promise<Records> {
  const out: Records = {};
  for (const c of collections) out[c] = (await db.records(c).toArray()) as LocalRecord[];
  return out;
}

/** Encrypt the backup ZIP with the data key; the file name is bound in (it can't be swapped for another). */
export const sealBackup = (key: CryptoKey, uid: string, name: string, zip: Uint8Array) => sealFile(key, uid, name, new Uint8Array(zip));
export const openBackup = (key: CryptoKey, uid: string, name: string, sealed: Uint8Array<ArrayBuffer>) => openFile(key, uid, name, sealed);

/** Make a backup of every synced record, upload it, then keep only the newest KEEP_BACKUPS. */
export async function runBackup(ctx: FileCtx, drive: Drive, now = Date.now()): Promise<{ name: string; size: number; at: number }> {
  const zip = buildArchive('backup', await collect(ctx.db, BACKED_UP), now);
  const name = backupName(now);
  const sealed = await sealBackup(ctx.key, ctx.uid, name, zip);
  await drive.upload(name, sealed);
  const all = await drive.list(BACKUP_PREFIX);
  const keep = new Set(all.slice(0, KEEP_BACKUPS).map((f) => f.id));
  if (all.some((f) => f.name === name))
    for (const f of all) if (!keep.has(f.id) && f.name !== name) await drive.remove(f.id);
  return { name, size: sealed.length, at: now };
}

export const listBackups = (drive: Drive) => drive.list(BACKUP_PREFIX);

export interface ImportResult {
  /** Records written (new, deleted here, or older here). */
  restored: number;
  /** Records skipped because this device has the same or a newer edit. */
  kept: number;
  /** Attachments added from the archive. */
  files: number;
}

/** Merge an archive into the local database (see Repo.restore). Safe to run twice. */
export async function importArchive(repo: Repo, ctx: FileCtx, bytes: Uint8Array): Promise<ImportResult> {
  const { records, files } = readArchive(bytes);
  const res: ImportResult = { restored: 0, kept: 0, files: 0 };
  for (const c of BACKED_UP)
    for (const r of records[c] ?? []) {
      if (await repo.restore(c, r)) res.restored++;
      else res.kept++;
    }
  for (const f of files)
    if (!(await hasFile(ctx.db, f.id))) {
      await saveFile(ctx, new Uint8Array(f.bytes), f.mime, {}, f.id);
      res.files++;
    }
  return res;
}

export async function restoreBackup(repo: Repo, ctx: FileCtx, drive: Drive, file: DriveFile): Promise<ImportResult> {
  const zip = await openBackup(ctx.key, ctx.uid, file.name, await drive.download(file.id));
  return importArchive(repo, ctx, zip);
}

/** The export ZIP for the chosen modules (settings and workbench always). `missing` = attachments not on this device. */
export async function exportArchive(ctx: FileCtx, modules: ExportModule[], now = Date.now()): Promise<{ bytes: Uint8Array; missing: number }> {
  const cols = [...modules.flatMap((m) => MODULE_COLLECTIONS[m]), ...MODULE_COLLECTIONS.app];
  const records = await collect(ctx.db, cols);
  const files: ArchiveFile[] = [];
  let missing = 0;
  const mimes = mimeById(records);
  for (const id of attachmentIds(records)) {
    const bytes = await readFile(ctx, id).catch(() => null);
    if (bytes) files.push({ id, mime: mimes.get(id) ?? 'application/octet-stream', bytes });
    else missing++;
  }
  return { bytes: buildArchive('export', records, now, files), missing };
}

function mimeById(records: Records): Map<string, string> {
  const out = new Map<string, string>();
  for (const rs of Object.values(records))
    for (const r of rs ?? []) {
      const d = r.data as { attachments?: { id: string; mime: string }[]; files?: { id: string; mime: string }[] } | null;
      for (const a of [...(d?.attachments ?? []), ...(Array.isArray(d?.files) ? d.files : [])]) if (a?.mime) out.set(a.id, a.mime);
    }
  return out;
}

export const exportFileName = (now: number) => {
  const d = new Date(now);
  return `poppy-export-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.zip`;
};
