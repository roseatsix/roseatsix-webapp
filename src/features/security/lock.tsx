import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useVault } from '../../app/session';
import type { RoseDB } from '../../db/dexie';
import { LockScreen } from './LockScreen';

/** This device's lock (ST04): how to unlock, and minutes hidden before it locks (0 = at once, -1 = never). */
export interface LockPrefs {
  mode: 'bio' | 'pass';
  credId?: string;
  after: number;
}
export const DEFAULT_LOCK: LockPrefs = { mode: 'pass', after: 5 };
export const AUTO_LOCK_OPTIONS = [0, 1, 5, 15, 60, -1];
const ACTIVE = 'roseatsix.lastActive';

export async function readLockPrefs(db: RoseDB): Promise<LockPrefs> {
  return { ...DEFAULT_LOCK, ...((await db.device.get('lock'))?.v as Partial<LockPrefs> | undefined) };
}
export const writeLockPrefs = (db: RoseDB, p: LockPrefs) => db.device.put({ k: 'lock', v: p });

export { cacheKeyring, cachedKeyring } from './keyringCache';

const due = (after: number, since: number, now = Date.now()) => after >= 0 && now - since >= after * 60_000;
const lastActive = () => Number(localStorage.getItem(ACTIVE) ?? 0);
export const touchActive = () => localStorage.setItem(ACTIVE, String(Date.now()));
const touch = touchActive;

interface LockCtx {
  prefs: LockPrefs;
  setPrefs: (p: LockPrefs) => Promise<void>;
  lock: () => void;
}
const Ctx = createContext<LockCtx | null>(null);
export function useLock() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLock outside LockGate');
  return c;
}

/** Shows the lock screen on start (after the auto-lock time) and after the app was hidden that long. */
export function LockGate({ children }: { children: ReactNode }) {
  const { db } = useVault();
  const stored = useLiveQuery(async () => (await db.device.get('lock')) ?? null, [db]);
  const prefs: LockPrefs | undefined = stored === undefined ? undefined : { ...DEFAULT_LOCK, ...((stored?.v as Partial<LockPrefs> | undefined) ?? {}) };
  const [locked, setLocked] = useState<boolean | null>(null);

  useEffect(() => {
    if (prefs && locked === null) setLocked(due(prefs.after, lastActive()));
  }, [prefs, locked]);

  const after = prefs?.after;
  useEffect(() => {
    if (after === undefined) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') touch();
      else if (due(after, lastActive())) setLocked(true);
    };
    const tick = setInterval(() => document.visibilityState === 'visible' && touch(), 20_000);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [after]);

  const lock = useCallback(() => setLocked(true), []);
  if (!prefs || locked === null) return null;
  const value: LockCtx = { prefs, setPrefs: async (p) => void (await writeLockPrefs(db, p)), lock };
  return (
    <Ctx.Provider value={value}>
      {locked ? (
        <LockScreen prefs={prefs} onUnlock={() => { touch(); setLocked(false); }} />
      ) : (
        children
      )}
    </Ctx.Provider>
  );
}
