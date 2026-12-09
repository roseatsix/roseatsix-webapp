import type { BackupState } from '../db/types';

export const WEEK = 7 * 86_400_000;

/** The weekly backup is due (it is on unless switched off). */
export const backupDue = (b: BackupState | undefined, now: number) => b?.weekly !== false && (!b?.lastAt || now - b.lastAt >= WEEK);
