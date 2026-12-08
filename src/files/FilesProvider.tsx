import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../app/session';
import { useToast } from '../app/toast';
import { DriveAuthError, driveClient } from './drive';
import { driveToken, dropDriveToken, pendingDriveToken, requestDriveToken } from './driveAuth';
import { fetchMissing, pendingUploads, uploadPending } from './store';

interface FilesApi {
  /** Files waiting for Google Drive (uploads and deletions). */
  pending: number;
  busy: boolean;
  /** Ids Drive doesn't have yet (their device hasn't uploaded them). */
  absent: ReadonlySet<string>;
  /** From a tap: get Drive access if needed, then upload waiting files and load wanted ones. */
  connect: () => Promise<void>;
  /** A photo on screen that this device doesn't have; fetched as soon as Drive access is held. */
  want: (id: string) => () => void;
  /** After saving files: upload now if Drive access is held, else offer it in a toast. */
  saved: () => void;
}

const Ctx = createContext<FilesApi | null>(null);
export function useFiles(): FilesApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFiles outside FilesProvider');
  return v;
}

export function FilesProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { db } = useReady();
  const toast = useToast();
  const pending = useLiveQuery(() => pendingUploads(db), [db]) ?? 0;
  const [busy, setBusy] = useState(false);
  const [absent, setAbsent] = useState<ReadonlySet<string>>(new Set());
  const [wanted, setWanted] = useState<Map<string, number>>(new Map());
  const running = useRef(false);

  const work = useCallback(
    async (token: string) => {
      if (running.current || !navigator.onLine) return;
      running.current = true;
      setBusy(true);
      try {
        const drive = driveClient((u, i) => fetch(u, i), token);
        await uploadPending(db, drive);
        const ids = [...wanted.keys()];
        if (ids.length) {
          const left = await fetchMissing(db, drive, ids);
          setAbsent(new Set(left));
        }
      } catch (e) {
        if (e instanceof DriveAuthError) dropDriveToken();
        toast({ text: t('files.failed') });
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [db, wanted, toast, t]
  );

  const connect = useCallback(async () => {
    try {
      const token = driveToken() ?? (await requestDriveToken());
      if (token !== 'redirecting') await work(token);
    } catch {
      toast({ text: t('files.failed') });
    }
  }, [work, toast, t]);

  // Back from the iPhone redirect.
  useEffect(() => {
    void pendingDriveToken().then((token) => {
      if (token) void work(token);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While access is held: keep the queue moving and fetch photos as they appear on screen.
  const wantKey = [...wanted.keys()].sort().join();
  useEffect(() => {
    const token = driveToken();
    if (token && (pending > 0 || wantKey)) void work(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, wantKey]);

  const want = useCallback((id: string) => {
    setWanted((m) => new Map(m).set(id, (m.get(id) ?? 0) + 1));
    return () =>
      setWanted((m) => {
        const n = new Map(m);
        const c = (n.get(id) ?? 1) - 1;
        if (c > 0) n.set(id, c);
        else n.delete(id);
        return n;
      });
  }, []);

  const saved = useCallback(() => {
    const token = driveToken();
    if (token) void work(token);
    else void pendingUploads(db).then((n) => n && toast({ text: t('files.toUpload', { count: n }), action: { label: t('files.upload'), run: () => void connect() } }, 8000));
  }, [db, work, toast, connect, t]);

  const api = useMemo(() => ({ pending, busy, absent, connect, want, saved }), [pending, busy, absent, connect, want, saved]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
