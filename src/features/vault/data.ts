import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useSyncExternalStore } from 'react';
import { Briefcase, Car, FileText, HeartPulse, House, IdCard } from 'lucide-react';
import { useReady } from '../../app/session';
import type { Icon } from '../../components/ui';
import type { LocalRecord } from '../../db/types';
import type { Note, VaultDoc, VaultType } from '../../domain/vault';

const live = <T,>(rows: LocalRecord[] | undefined) => (rows ?? []).filter((r) => !r.deleted) as LocalRecord<T>[];

export function useVaultDocs() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.vaultDocs.toArray(), [repo]);
  return useMemo(() => ({ list: live<VaultDoc>(rows), loaded: rows !== undefined }), [rows]);
}

/** Notes, last edited first. */
export function useNotes() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.notes.toArray(), [repo]);
  return useMemo(() => ({ list: live<Note>(rows).sort((a, b) => b.editedAt - a.editedAt), loaded: rows !== undefined }), [rows]);
}

export const TYPE_ICON: Record<VaultType, Icon> = { id: IdCard, vehicle: Car, health: HeartPulse, home: House, work: Briefcase, other: FileText };

// ---------- unlock (V03) ----------
// Opening a document's details and files needs Face ID / fingerprint or the passphrase. It stays open
// for a few minutes, and closes as soon as the app is hidden.
const OPEN_FOR = 5 * 60_000;
let openUntil = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const openVault = () => { openUntil = Date.now() + OPEN_FOR; emit(); };
export const closeVault = () => { openUntil = 0; emit(); };
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && closeVault());

export function useVaultOpen(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      const left = openUntil - Date.now();
      const timer = left > 0 ? setTimeout(f, left + 50) : undefined;
      return () => { subs.delete(f); clearTimeout(timer); };
    },
    () => openUntil > Date.now()
  );
}
