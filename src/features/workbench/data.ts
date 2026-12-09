import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useReady } from '../../app/session';
import type { Repo } from '../../db/repo';
import { isNative } from '../../native/platform';
import type { LocalRecord } from '../../db/types';
import type { WorkbenchItem, WorkbenchRun } from '../../domain/workbench';

export type ItemRec = LocalRecord<WorkbenchItem>;
export type RunRec = LocalRecord<WorkbenchRun>;

/** All recipes and templates, newest run first. */
export function useBenchItems() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.workbenchItems.toArray(), [repo]);
  return useMemo(() => {
    const list = ((rows ?? []).filter((r) => !r.deleted) as ItemRec[]).sort(
      (a, b) => (b.data.lastRunAt ?? b.createdAt) - (a.data.lastRunAt ?? a.createdAt)
    );
    return { loaded: rows !== undefined, list };
  }, [rows]);
}

export function useBenchItem(id: string | undefined) {
  const { repo } = useReady();
  const rec = useLiveQuery(async () => (id ? (await repo.get<WorkbenchItem>('workbenchItems', id)) ?? null : null), [repo, id]);
  return rec === undefined ? undefined : rec && !rec.deleted ? rec : null;
}

/** Runs of one recipe or template, newest first. */
export function useRuns(itemId: string | undefined) {
  const { repo } = useReady();
  const rows = useLiveQuery(
    async (): Promise<LocalRecord[]> => (itemId ? repo.db.workbenchRuns.where('data.itemId').equals(itemId).toArray() : []),
    [repo, itemId]
  );
  return useMemo(
    () => ((rows ?? []).filter((r) => !r.deleted) as RunRec[]).sort((a, b) => b.data.runAt - a.data.runAt),
    [rows]
  );
}

/** The latest file made on this device, for the result screen (never stored). */
export interface BenchOutput {
  file: File;
  /** "6 rows · 4 columns" style details. */
  rows?: number;
  cols?: number;
}

let lastOutput: BenchOutput | null = null;
export const setOutput = (o: BenchOutput) => { lastOutput = o; };
export const getOutput = () => lastOutput;

/** Share sheet when the device has one, else a download. Returns 'shared' | 'saved'. */
/** True when files can go to the system share sheet (always in the APK). */
export const canShareFiles = () => isNative || (typeof navigator !== 'undefined' && !!navigator.share);

/** Share files through the system share sheet; false when cancelled or not possible. */
export async function shareFiles(files: File[], title: string): Promise<boolean> {
  if (isNative) return (await import('../../native/files')).nativeShare(files, title);
  if (!navigator.canShare?.({ files })) return false;
  try {
    await navigator.share({ files, title });
    return true;
  } catch {
    return false;
  }
}

export async function shareOrSave(file: File, share: boolean): Promise<'shared' | 'saved' | 'cancelled'> {
  if (isNative) {
    const f = await import('../../native/files');
    if (share) return (await f.nativeShare([file], file.name)) ? 'shared' : 'cancelled';
    try {
      await f.nativeSave(file);
      return 'saved';
    } catch {
      return (await f.nativeShare([file], file.name)) ? 'shared' : 'cancelled';
    }
  }
  if (share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}

export function slug(s: string): string {
  return s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'export';
}

/** Deletes a recipe or template with its history. */
export async function deleteItem(repo: Repo, id: string) {
  const runs = await repo.db.workbenchRuns.where('data.itemId').equals(id).toArray();
  for (const r of runs) await repo.remove('workbenchRuns', r.id);
  await repo.remove('workbenchItems', id);
}

