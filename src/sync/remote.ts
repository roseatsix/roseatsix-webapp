import type { CollectionName, RemoteDoc, RemoteWrite } from '../db/types';
import type { KeyringDoc } from '../crypto/keyring';

/**
 * The only way the sync engine talks to the cloud. FirestoreRemote implements it for real;
 * MemoryRemote implements it for tests and mirrors the security rules.
 */
export interface Remote {
  /**
   * Atomically read a record and optionally write a new version.
   * `decide` returns the doc to write or null to leave the remote unchanged.
   */
  transact(
    collection: CollectionName,
    id: string,
    decide: (current: RemoteDoc | null) => Promise<RemoteWrite | null>
  ): Promise<void>;
  /** Records with server updatedAt > sinceMs, oldest first. */
  pullSince(collection: CollectionName, sinceMs: number): Promise<RemoteDoc[]>;
  /** Optional live updates while the app is open. Returns an unsubscribe function. */
  listen?(collection: CollectionName, sinceMs: number, onDocs: (docs: RemoteDoc[]) => void, onError: (e: unknown) => void): () => void;
  getKeyring(): Promise<KeyringDoc | null>;
  /** Fails if `expectExisting` is false and a keyring already exists (never overwrite keys by accident). */
  putKeyring(doc: KeyringDoc, expectExisting: boolean): Promise<void>;
}

export class RemoteRejected extends Error {}
