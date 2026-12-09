import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { useOnline, useSyncStatus } from '../../app/useSync';
import { backupDue } from '../../backup/due';
import type { FileCtx } from '../../files/store';
import { DriveAuthError, driveClient, type Drive } from '../../files/drive';
import { driveToken, dropDriveToken, requestDriveToken } from '../../files/driveAuth';

/**
 * Run `fn` with Google Drive (app folder). Asks Google for access when none is held (call from a tap).
 * The installed iPhone app leaves for Google and comes back: then this returns 'redirecting'.
 */
export async function withDrive<T>(fn: (d: Drive) => Promise<T>, ask = true): Promise<T | 'redirecting' | 'no-access'> {
  const token = driveToken() ?? (ask ? await requestDriveToken() : null);
  if (!token) return 'no-access';
  if (token === 'redirecting') return token;
  try {
    return await fn(driveClient((u, i) => fetch(u, i), token));
  } catch (e) {
    if (e instanceof DriveAuthError) dropDriveToken();
    throw e;
  }
}

export function useFileCtx(): FileCtx {
  const { db, key, uid } = useReady();
  return { db, key, uid };
}

/** Back up now (ST08): upload, then record time and size in settings (synced, so other devices see it). */
export function useBackupNow() {
  const ctx = useFileCtx();
  const { settings, update } = useSettings();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (ask = true): Promise<boolean | 'redirecting'> => {
      setBusy(true);
      try {
        // Access first: the Google popup must open straight from the tap.
        const r = await withDrive(async (d) => (await import('../../backup/backup')).runBackup(ctx, d), ask);
        if (r === 'redirecting') return r;
        if (r === 'no-access') return false;
        await update({ backup: { ...settings.backup, lastAt: r.at, size: r.size } });
        return true;
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.db, ctx.key, ctx.uid, settings.backup, update]
  );
  return { run, busy };
}

const ASKED = 'poppy.backupAsked';

/**
 * Weekly backup. A PWA can't run in the background, so this checks on open and on focus, after the
 * first sync (another device may have backed up already). With Drive access held it runs quietly;
 * otherwise a toast offers it, at most once a day.
 */
export function BackupScheduler() {
  const { t } = useTranslation();
  const { engine } = useReady();
  const { settings } = useSettings();
  const toast = useToast();
  const online = useOnline();
  const { lastSyncAt } = useSyncStatus(engine);
  const { run } = useBackupNow();
  const [focus, setFocus] = useState(0);
  const running = useRef(false);

  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setFocus((n) => n + 1);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    if (!online || !lastSyncAt || running.current || !backupDue(settings.backup, Date.now())) return;
    if (driveToken()) {
      running.current = true;
      void run(false)
        .catch(() => toast({ text: t('backup.failed') }))
        .finally(() => (running.current = false));
      return;
    }
    const today = new Date().toDateString();
    if (localStorage.getItem(ASKED) === today) return;
    localStorage.setItem(ASKED, today);
    toast(
      {
        text: t('backup.weekly'),
        action: {
          label: t('backup.now'),
          run: () => void run().then((ok) => ok === true && toast({ text: t('backup.done') }), () => toast({ text: t('backup.failed') }))
        }
      },
      8000
    );
  }, [online, lastSyncAt, settings.backup, focus, run, toast, t]);

  return null;
}
