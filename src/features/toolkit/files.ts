import { fmtBytes } from '../../i18n/format';
import type { Bytes } from './pdfOps';
import { runOp } from './run';

/** A file picked into a tool: kept in memory for this session only, never uploaded. */
export interface ToolFile {
  id: string;
  name: string;
  mime: string;
  bytes: Bytes;
  /** PDF page count. */
  pages?: number;
  /** ZIP file count. */
  files?: number;
}

export type FileKind = 'pdf' | 'image' | 'heic' | 'zip' | 'other';
export function kindOf(f: { name: string; mime: string }): FileKind {
  if (f.mime === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
  if (/heic|heif/i.test(f.mime) || /\.(heic|heif)$/i.test(f.name)) return 'heic';
  if (f.mime.startsWith('image/')) return 'image';
  if (/zip/.test(f.mime) || /\.zip$/i.test(f.name)) return 'zip';
  return 'other';
}

export const ACCEPT = {
  pdf: 'application/pdf,.pdf',
  image: 'image/*,.heic,.heif',
  pdfOrImage: 'application/pdf,.pdf,image/*,.heic,.heif',
  zip: 'application/zip,.zip'
};

export async function toToolFile(f: File | { name: string; type: string; bytes: Bytes }): Promise<ToolFile> {
  const bytes = f instanceof Blob ? (new Uint8Array(await f.arrayBuffer()) as Bytes) : f.bytes;
  const t: ToolFile = { id: crypto.randomUUID(), name: f.name, mime: f.type || guessMime(f.name), bytes };
  const kind = kindOf(t);
  if (kind === 'pdf') {
    t.mime = 'application/pdf';
    t.pages = await runOp('pageCount', bytes.slice()).catch(() => undefined);
  } else if (kind === 'zip') t.files = await runOp('zipInfo', bytes.slice()).then((z) => z.files).catch(() => undefined);
  return t;
}

function guessMime(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', zip: 'application/zip' }[ext] ?? 'application/octet-stream';
}

/** An image the browser can draw: HEIC is converted to JPEG on the page (heic2any). */
export async function drawable(f: ToolFile): Promise<Blob> {
  const blob = new Blob([f.bytes], { type: f.mime });
  if (kindOf(f) !== 'heic') return blob;
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob, toType: 'image/jpeg', quality: 0.92 });
  return Array.isArray(out) ? out[0] : out;
}

/** "210 KB", "1,2 MB" in the current locale. */
export const fmtSize = fmtBytes;

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '');

/** The result of a tool, shown on the result screen; also handed to the next tool. */
export interface ToolResult { file: ToolFile; tool: string; count?: number }
let result: ToolResult | null = null;
let handoff: ToolFile[] | null = null;
export const setResult = (r: ToolResult) => { result = r; };
export const getResult = () => result;
/** Files a tool starts with (from "Split this file" on a result). */
const handoffSubs = new Set<() => void>();
const handoffChanged = () => handoffSubs.forEach((f) => f());
export const handFiles = (f: ToolFile[]) => { handoff = f; handoffChanged(); };
export function takeFiles(): ToolFile[] {
  const f = handoff ?? [];
  handoff = null;
  handoffChanged();
  return f;
}
/** Files waiting for a tool (shared from another app), without taking them; and change events. */
// One empty array, so useSyncExternalStore sees the same snapshot each time (a new [] re-renders forever).
const NONE: ToolFile[] = [];
export const peekFiles = (): ToolFile[] => handoff ?? NONE;
export function onHandoff(f: () => void): () => void {
  handoffSubs.add(f);
  return () => void handoffSubs.delete(f);
}

export const asFile = (t: ToolFile) => new File([t.bytes], t.name, { type: t.mime });
