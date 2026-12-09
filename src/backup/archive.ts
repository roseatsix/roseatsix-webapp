import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { CollectionName, LocalRecord } from '../db/types';
import { SYNCED_COLLECTIONS } from '../db/types';
import { dayKey } from '../domain/dates';
import type { Batch, Item } from '../domain/inventory';
import type { Subscription, Transaction } from '../domain/money';
import type { JournalCategory, JournalEntry } from '../domain/types';
import { normCategory } from '../domain/types';
import type { Note } from '../domain/vault';

/**
 * Export and backup archive (one ZIP):
 *   manifest.json                      app, format, time, record counts
 *   <module>/<collection>.json         [{ id, createdAt, editedAt, data }] (live records only)
 *   money/*.csv, home/*.csv            finance and inventory tables (export only)
 *   journal/days/YYYY-MM-DD.md         journal entries per day (export only)
 *   vault/notes/*.md                   notes (export only)
 *   files/<id>.<ext>                   decrypted attachments (export only)
 * Import reads only manifest.json and the JSON files, so a backup is the same ZIP without the rest.
 */

export const APP_ID = 'poppy-the-cat';
export const FORMAT = 1;

export type ExportModule = 'journal' | 'money' | 'home' | 'vault';
export const EXPORT_MODULES: ExportModule[] = ['journal', 'money', 'home', 'vault'];

/** Collections per module; `app` is always included. Device-only collections are left out. */
export const MODULE_COLLECTIONS: Record<ExportModule | 'app', CollectionName[]> = {
  journal: ['journalCategories', 'journalEntries', 'tasks', 'events', 'habits', 'reviews'],
  money: ['transactions', 'financeCategories', 'subscriptions', 'splits', 'people'],
  home: ['items', 'batches', 'usageLogs', 'locations', 'inventoryCategories', 'shoppingList'],
  vault: ['vaultDocs', 'notes'],
  app: ['settings', 'workbenchItems', 'workbenchRuns']
};
const NOT_BACKED_UP: CollectionName[] = ['testNotes', 'deviceInfo'];
export const BACKED_UP: CollectionName[] = SYNCED_COLLECTIONS.filter((c) => !NOT_BACKED_UP.includes(c));

const moduleOf = (c: CollectionName) => (Object.keys(MODULE_COLLECTIONS) as (ExportModule | 'app')[]).find((m) => MODULE_COLLECTIONS[m].includes(c))!;

export interface ArchiveRecord<T = unknown> {
  id: string;
  createdAt: number;
  editedAt: number;
  data: T;
}

export interface Manifest {
  app: string;
  format: number;
  kind: 'export' | 'backup';
  at: number;
  counts: Partial<Record<CollectionName, number>>;
}

export interface ArchiveFile {
  id: string;
  mime: string;
  bytes: Uint8Array;
}

export type Records = Partial<Record<CollectionName, LocalRecord[]>>;

export class BadArchiveError extends Error {
  constructor() {
    super('bad-archive');
  }
}

const json = (v: unknown) => strToU8(JSON.stringify(v, null, 1));
const live = (rs: LocalRecord[] | undefined) => (rs ?? []).filter((r) => !r.deleted && r.data !== null);

/** The ZIP. `kind: 'backup'` writes only the manifest and JSON; `export` adds CSV, Markdown and files. */
export function buildArchive(kind: 'export' | 'backup', records: Records, at: number, files: ArchiveFile[] = []): Uint8Array {
  const zip: Zippable = {};
  const counts: Manifest['counts'] = {};
  for (const c of BACKED_UP) {
    const rs = records[c];
    if (!rs) continue;
    const out: ArchiveRecord[] = live(rs).map((r) => ({ id: r.id, createdAt: r.createdAt, editedAt: r.editedAt, data: r.data }));
    counts[c] = out.length;
    zip[`${moduleOf(c)}/${c}.json`] = json(out);
  }
  if (kind === 'export') {
    Object.assign(zip, tables(records));
    for (const f of files) zip[`files/${f.id}.${extOf(f.mime)}`] = [f.bytes, { level: 0 }];
  }
  const manifest: Manifest = { app: APP_ID, format: FORMAT, kind, at, counts };
  zip['manifest.json'] = json(manifest);
  // ZIP dates start in 1980.
  return zipSync(zip, { level: 6, mtime: Math.max(at, Date.UTC(1980, 1, 1)) });
}

/** Records (and files) from an export or backup ZIP. */
export function readArchive(bytes: Uint8Array): { manifest: Manifest; records: Partial<Record<CollectionName, ArchiveRecord[]>>; files: ArchiveFile[] } {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new BadArchiveError();
  }
  const m = entries['manifest.json'];
  if (!m) throw new BadArchiveError();
  let manifest: Manifest;
  try {
    manifest = JSON.parse(strFromU8(m)) as Manifest;
  } catch {
    throw new BadArchiveError();
  }
  if (manifest.app !== APP_ID || manifest.format > FORMAT) throw new BadArchiveError();
  const records: Partial<Record<CollectionName, ArchiveRecord[]>> = {};
  for (const c of BACKED_UP) {
    const raw = entries[`${moduleOf(c)}/${c}.json`];
    if (!raw) continue;
    const list = JSON.parse(strFromU8(raw)) as ArchiveRecord[];
    if (!Array.isArray(list)) throw new BadArchiveError();
    records[c] = list.filter((r) => typeof r?.id === 'string' && typeof r.editedAt === 'number' && r.data !== null && r.data !== undefined);
  }
  const files: ArchiveFile[] = [];
  for (const [name, data] of Object.entries(entries)) {
    const m2 = /^files\/([\w-]+)\.(\w+)$/.exec(name);
    if (m2) files.push({ id: m2[1], mime: mimeOf(m2[2]), bytes: data });
  }
  return { manifest, records, files };
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' };
export const extOf = (mime: string) => EXT[mime] ?? 'bin';
const mimeOf = (ext: string) => Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? 'application/octet-stream';

/** Attachment ids a record points to (photos, receipts, vault files). */
export function attachmentIds(records: Records): string[] {
  const ids = new Set<string>();
  for (const c of BACKED_UP)
    for (const r of live(records[c])) {
      const d = r.data as { attachments?: { id: string }[]; files?: { id: string }[] };
      for (const a of [...(d.attachments ?? []), ...(Array.isArray(d.files) ? d.files : [])]) if (a && typeof a.id === 'string') ids.add(a.id);
    }
  return [...ids];
}

// ---- CSV and Markdown (export only) ----

const iso = (ms: number | null | undefined) => (ms === null || ms === undefined ? '' : new Date(ms).toISOString());
const day = (ms: number | null | undefined) => (ms === null || ms === undefined ? '' : dayKey(ms));

/** RFC 4180 CSV with a header row; CRLF line ends. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

const nameMap = (rs: LocalRecord[] | undefined) => new Map(live(rs).map((r) => [r.id, (r.data as { name?: string }).name ?? '']));

function tables(records: Records): Zippable {
  const out: Zippable = {};
  const csv = (rows: (string | number | null | undefined)[][]) => strToU8(toCsv(rows));
  if (records.transactions) {
    const cats = nameMap(records.financeCategories);
    out['money/transactions.csv'] = csv([
      ['id', 'date', 'type', 'amount', 'currency', 'category', 'merchant', 'method', 'note', 'tags'],
      ...live(records.transactions)
        .map((r) => [r.id, r.data as Transaction] as const)
        .sort((a, b) => a[1].occurredAt - b[1].occurredAt)
        .map(([id, t]) => [id, iso(t.occurredAt), t.type, t.amount, t.currency, t.categoryId ? cats.get(t.categoryId) : '', t.merchant, t.method, t.note, (t.tags ?? []).join(' ')])
    ]);
  }
  if (records.subscriptions) {
    out['money/subscriptions.csv'] = csv([
      ['id', 'name', 'amount', 'currency', 'cycle', 'nextCharge', 'trialEnds', 'method', 'status'],
      ...live(records.subscriptions).map((r) => {
        const s = r.data as Subscription;
        return [r.id, s.name, s.amount, s.currency, s.cycle, day(s.nextChargeAt), day(s.trialEndsAt), s.method, s.status];
      })
    ]);
  }
  if (records.items) {
    const cats = nameMap(records.inventoryCategories);
    const places = nameMap(records.locations);
    const batches = live(records.batches).map((r) => [r.id, r.data as Batch] as const);
    const qty = new Map<string, number>();
    for (const [, b] of batches) qty.set(b.itemId, (qty.get(b.itemId) ?? 0) + b.qty);
    const items = live(records.items).map((r) => [r.id, r.data as Item] as const);
    const itemName = new Map(items.map(([id, i]) => [id, i.name]));
    out['home/items.csv'] = csv([
      ['id', 'name', 'category', 'place', 'quantity', 'unit', 'barcodes', 'warrantyEnd', 'status', 'note'],
      ...items.map(([id, i]) => [id, i.name, i.categoryId ? cats.get(i.categoryId) : '', i.placeId ? places.get(i.placeId) : '', qty.get(id) ?? 0, i.unit, i.barcodes.join(' '), day(i.warrantyEnd), i.status, i.note])
    ]);
    out['home/batches.csv'] = csv([
      ['id', 'item', 'quantity', 'place', 'purchased', 'expires', 'opened', 'price', 'shop'],
      ...batches.map(([id, b]) => [id, itemName.get(b.itemId) ?? '', b.qty, b.placeId ? places.get(b.placeId) : '', day(b.purchasedAt), day(b.expiresAt), day(b.openedAt), b.price, b.shop])
    ]);
  }
  if (records.journalEntries) {
    const cats = new Map(live(records.journalCategories).map((r) => [r.id, normCategory(r.id, r.data as JournalCategory)]));
    const byDay = new Map<string, JournalEntry[]>();
    for (const r of live(records.journalEntries)) {
      const e = r.data as JournalEntry;
      const k = dayKey(e.timestamp);
      byDay.set(k, [...(byDay.get(k) ?? []), e]);
    }
    for (const [k, es] of byDay) out[`journal/days/${k}.md`] = strToU8(journalDay(k, es, cats));
  }
  if (records.notes) {
    const used = new Set<string>();
    for (const r of live(records.notes)) {
      const n = r.data as Note;
      let base = slug(n.title) || r.id.slice(0, 8);
      if (used.has(base)) base = `${base}-${r.id.slice(0, 8)}`;
      used.add(base);
      out[`vault/notes/${base}.md`] = strToU8(`${n.title ? `# ${n.title}\n\n` : ''}${n.body}\n`);
    }
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60);

/** One journal day as Markdown: a heading per entry (time, category), the text, then the answers. */
export function journalDay(key: string, entries: JournalEntry[], cats: Map<string, JournalCategory>): string {
  const lines = [`# ${key}`, ''];
  for (const e of [...entries].sort((a, b) => a.timestamp - b.timestamp)) {
    const cat = e.categoryId ? cats.get(e.categoryId) : undefined;
    lines.push(`## ${hhmm(e.timestamp)}${cat ? ` ${cat.name}` : ''}`, '');
    if (e.text.trim()) lines.push(e.text.trim(), '');
    const prompts = cat?.prompts ?? [];
    const answers: string[] = [];
    for (const a of e.promptAnswers) if (a.answer.trim()) answers.push(`- ${prompts.find((p) => p.id === a.promptId)?.question ?? a.promptId}: ${a.answer.trim()}`);
    for (const [id, v] of Object.entries(e.values ?? {})) answers.push(`- ${prompts.find((p) => p.id === id)?.question ?? id}: ${String(v)}`);
    if (answers.length) lines.push(...answers, '');
    if (e.tags?.length) lines.push(e.tags.map((t) => `#${t}`).join(' '), '');
  }
  return lines.join('\n');
}
