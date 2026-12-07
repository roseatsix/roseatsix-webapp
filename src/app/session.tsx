import { heartbeat } from './deviceInfo';
import { cacheKeyring } from '../features/security/keyringCache';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadDeviceKey, forgetDeviceKey, saveDeviceKey } from '../crypto/keystore';
import type { KeyringDoc } from '../crypto/keyring';
import { dbNameFor, RoseDB } from '../db/dexie';
import { Repo } from '../db/repo';
import { SYNCED_COLLECTIONS } from '../db/types';
import { auth, firestore } from '../firebase/init';
import { SyncEngine } from '../sync/engine';
import { seedDefaultCategories } from '../db/ops';
import { resolveLang } from '../i18n';
import { readUiCache } from './settings';
import { FirestoreRemote } from '../sync/firestoreRemote';

// ---------- auth ----------
const AuthCtx = createContext<User | null | undefined>(undefined);
export const useUser = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return <AuthCtx.Provider value={user}>{children}</AuthCtx.Provider>;
}

// ---------- vault (keys + local db + sync) ----------
export type VaultState =
  | { kind: 'loading' }
  | { kind: 'needsSetup' }
  | { kind: 'needsUnlock'; keyring: KeyringDoc }
  | { kind: 'needsNetwork' }
  | { kind: 'error'; message: string }
  | { kind: 'ready' };

export interface Vault {
  uid: string;
  db: RoseDB;
  remote: FirestoreRemote;
  state: VaultState;
  repo: Repo | null;
  engine: SyncEngine | null;
  /** The unlocked data key (non-extractable), for features that seal data outside the sync engine. */
  key: CryptoKey | null;
  /** Store the unlocked key on this device and start syncing. */
  unlocked: (key: CryptoKey) => Promise<void>;
  /** Delete the key and the decrypted local copy from this device. */
  removeFromDevice: () => Promise<void>;
  retry: () => void;
}

const VaultCtx = createContext<Vault | null>(null);
export function useVault(): Vault {
  const v = useContext(VaultCtx);
  if (!v) throw new Error('useVault outside VaultProvider');
  return v;
}
/** Only inside the unlocked app. */
export function useReady() {
  const v = useVault();
  if (!v.repo || !v.engine || !v.key) throw new Error('vault not ready');
  return { ...v, repo: v.repo, engine: v.engine, key: v.key };
}

export function VaultProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const db = useMemo(() => new RoseDB(dbNameFor(uid)), [uid]);
  const remote = useMemo(() => new FirestoreRemote(firestore, uid), [uid]);
  const [state, setState] = useState<VaultState>({ kind: 'loading' });
  const [live, setLive] = useState<{ repo: Repo; engine: SyncEngine; key: CryptoKey } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const stopRef = useRef<() => void>(() => {});

  const start = useCallback(
    (key: CryptoKey) => {
      const repo = new Repo(db);
      const engine = new SyncEngine({ db, remote, uid, key, collections: SYNCED_COLLECTIONS });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const soon = () => {
        clearTimeout(timer);
        timer = setTimeout(() => void engine.sync(), 600);
      };
      const offChange = repo.onChange(soon);
      const onOnline = () => void engine.sync();
      const onVisible = () => {
        if (document.visibilityState === 'visible') {
          void engine.sync();
          void engine.listen();
        } else engine.stopListening(); // no listener reads while in the background
      };
      window.addEventListener('online', onOnline);
      document.addEventListener('visibilitychange', onVisible);
      // Seed the default journal categories after the first successful sync (which may bring down
      // existing ones); if the app starts offline, this waits until a sync succeeds.
      let seeded = false;
      const trySeed = () => {
        const st = engine.getStatus();
        if (seeded || st.state !== 'idle' || st.lastSyncAt === null) return;
        seeded = true;
        void seedDefaultCategories(repo, resolveLang(readUiCache().locale));
      };
      engine.subscribe(trySeed);
      void engine.sync().then(async () => {
        trySeed();
        await engine.listen();
        void heartbeat(repo).catch(() => {});
        // keep the keyring on this device so the lock screen works offline
        if (navigator.onLine) void remote.getKeyring().then((k) => k && cacheKeyring(db, k)).catch(() => {});
      });
      stopRef.current = () => {
        clearTimeout(timer);
        offChange();
        engine.stopListening();
        window.removeEventListener('online', onOnline);
        document.removeEventListener('visibilitychange', onVisible);
      };
      setLive({ repo, engine, key });
      setState({ kind: 'ready' });
    },
    [db, remote, uid]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setState({ kind: 'loading' });
      try {
        const key = await loadDeviceKey(db); // works offline
        if (cancelled) return;
        if (key) return start(key);
        if (!navigator.onLine) return setState({ kind: 'needsNetwork' });
        const keyring = await remote.getKeyring();
        if (cancelled) return;
        setState(keyring ? { kind: 'needsUnlock', keyring } : { kind: 'needsSetup' });
      } catch (e) {
        if (!cancelled) setState(navigator.onLine ? { kind: 'error', message: String(e) } : { kind: 'needsNetwork' });
      }
    })();
    return () => {
      cancelled = true;
      stopRef.current();
    };
  }, [db, remote, start, attempt]);

  const value: Vault = {
    uid,
    db,
    remote,
    state,
    repo: live?.repo ?? null,
    engine: live?.engine ?? null,
    key: live?.key ?? null,
    unlocked: async (key) => {
      await saveDeviceKey(db, key);
      start(key);
    },
    removeFromDevice: async () => {
      stopRef.current();
      await forgetDeviceKey(db);
      setLive(null);
      await db.delete();
      await db.open();
      setAttempt((a) => a + 1);
    },
    retry: () => setAttempt((a) => a + 1)
  };
  return <VaultCtx.Provider value={value}>{children}</VaultCtx.Provider>;
}
