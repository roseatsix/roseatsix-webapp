import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, serverTimestamp, setDoc, deleteDoc, Timestamp, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createKeyring } from '../../src/crypto/keyring';
import { RoseDB } from '../../src/db/dexie';
import { Repo } from '../../src/db/repo';
import { SyncEngine } from '../../src/sync/engine';
import { FirestoreRemote } from '../../src/sync/firestoreRemote';

let env: RulesTestEnvironment;
const FAST = { argon: { memKiB: 64, iterations: 1, parallelism: 1 } };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-roseatsix',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 }
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const fsFor = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const validDoc = (id: string, version = 1) => ({
  id,
  createdAt: 1,
  updatedAt: serverTimestamp(),
  deleted: false,
  version,
  payload: { iv: 'AAAAAAAAAAAAAAAA', ct: 'abcd' }
});

describe('security rules', () => {
  it('owner can write a valid record; other users and anonymous cannot read or write it', async () => {
    const alice = fsFor('alice');
    await assertSucceeds(setDoc(doc(alice, 'users/alice/testNotes/n1'), validDoc('n1')));
    await assertSucceeds(getDoc(doc(alice, 'users/alice/testNotes/n1')));
    const bob = fsFor('bob');
    await assertFails(getDoc(doc(bob, 'users/alice/testNotes/n1')));
    await assertFails(setDoc(doc(bob, 'users/alice/testNotes/n2'), validDoc('n2')));
    const anon = env.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(anon, 'users/alice/testNotes/n1')));
  });

  it('rejects plaintext fields, client clocks, version jumps, unknown collections and hard deletes', async () => {
    const a = fsFor('alice');
    const ref = doc(a, 'users/alice/testNotes/n1');
    await assertFails(setDoc(ref, { ...validDoc('n1'), title: 'plaintext!' }));
    await assertFails(setDoc(ref, { ...validDoc('n1'), updatedAt: Timestamp.now() }));
    await assertFails(setDoc(ref, validDoc('n1', 2)));
    await assertFails(setDoc(ref, { ...validDoc('n1'), payload: { iv: 'AAAAAAAAAAAAAAAA', ct: 'x', text: 'leak' } }));
    await assertFails(setDoc(ref, validDoc('other-id')));
    await assertFails(setDoc(doc(a, 'users/alice/diary/n1'), validDoc('n1')));
    await assertSucceeds(setDoc(ref, validDoc('n1')));
    await assertFails(setDoc(ref, validDoc('n1', 1))); // must be version + 1
    await assertFails(setDoc(ref, { ...validDoc('n1', 2), createdAt: 99 }));
    await assertSucceeds(setDoc(ref, validDoc('n1', 2)));
    await assertFails(deleteDoc(ref));
  });

  it('allows the phase 2, 3 and 4 collections with the same constraints', async () => {
    const a = fsFor('alice');
    for (const c of ['journalCategories', 'journalEntries', 'tasks', 'events', 'habits', 'reviews', 'transactions', 'financeCategories', 'subscriptions', 'splits', 'people']) {
      await assertSucceeds(setDoc(doc(a, `users/alice/${c}/x`), validDoc('x')));
      await assertFails(setDoc(doc(a, `users/alice/${c}/y`), { ...validDoc('y'), title: 'plaintext' }));
      await assertFails(getDoc(doc(fsFor('bob'), `users/alice/${c}/x`)));
    }
  });

  it('keyring: owner only, no deletes, no extra fields', async () => {
    const { doc: k } = await createKeyring('pw', FAST);
    const a = fsFor('alice');
    await assertFails(setDoc(doc(a, 'users/alice/keyring/main'), { ...k, passphrase: 'pw' }));
    await assertFails(setDoc(doc(a, 'users/alice/keyring/main'), { ...k, recSealed: { words: 'maple orbit' } }));
    await assertSucceeds(setDoc(doc(a, 'users/alice/keyring/main'), k));
    await assertFails(getDoc(doc(fsFor('bob'), 'users/alice/keyring/main')));
    await assertFails(deleteDoc(doc(a, 'users/alice/keyring/main')));
  });
});

describe('shared split links', () => {
  const share = (owner: string, days = 90) => ({
    owner,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + days * 86400_000),
    payload: { iv: 'AAAAAAAAAAAAAAAA', ct: 'abcd' }
  });
  it('anyone can read a link by id until it expires; only the owner creates and revokes; no listing', async () => {
    const alice = fsFor('alice');
    const anon = env.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertSucceeds(setDoc(doc(alice, 'shares/s1'), share('alice')));
    await assertSucceeds(getDoc(doc(anon, 'shares/s1')));
    await assertFails(getDocs(collection(anon, 'shares')));
    await assertFails(getDocs(collection(alice, 'shares')));
    await assertFails(setDoc(doc(fsFor('bob'), 'shares/s2'), share('alice')));
    await assertFails(setDoc(doc(anon, 'shares/s3'), share('alice')));
    await assertFails(setDoc(doc(alice, 'shares/s4'), { ...share('alice'), title: 'Dinner' }));
    await assertFails(setDoc(doc(alice, 'shares/s5'), share('alice', 200)));
    await assertFails(setDoc(doc(alice, 'shares/s1'), share('alice')));
    await assertFails(deleteDoc(doc(fsFor('bob'), 'shares/s1')));
    await assertFails(deleteDoc(doc(anon, 'shares/s1')));
    await assertSucceeds(deleteDoc(doc(alice, 'shares/s1')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'shares/old'), { ...share('alice'), expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    });
    await assertFails(getDoc(doc(anon, 'shares/old')));
  });
});

describe('reminder and device rules', () => {
  const rem = (p: Record<string, unknown> = {}) => ({ fireAt: 1765000000000, repeat: null, payload: { iv: 'AAAAAAAAAAAAAAAA', ct: 'abcd' }, updatedAt: serverTimestamp(), ...p });

  it('reminders: owner only, plaintext limited to fireAt and repeat, hard delete allowed', async () => {
    const a = fsFor('alice');
    const ref = doc(a, 'users/alice/reminders/t-1');
    await assertSucceeds(setDoc(ref, rem()));
    await assertSucceeds(setDoc(ref, rem({ repeat: 'j1|120|09:00|17:00|12345|Asia/Jakarta' })));
    await assertFails(setDoc(ref, rem({ title: 'Pay electricity' })));
    await assertFails(setDoc(ref, rem({ fireAt: 'soon' })));
    await assertFails(setDoc(ref, rem({ repeat: 7 })));
    await assertFails(setDoc(ref, rem({ updatedAt: Timestamp.now() })));
    await assertFails(setDoc(ref, rem({ payload: { iv: 'AAAAAAAAAAAAAAAA', ct: 'x', t: 'leak' } })));
    await assertFails(setDoc(doc(fsFor('bob'), 'users/alice/reminders/t-2'), rem()));
    await assertFails(getDoc(doc(fsFor('bob'), 'users/alice/reminders/t-1')));
    await assertSucceeds(deleteDoc(ref));
  });

  it('devices: owner only, token and server time only', async () => {
    const a = fsFor('alice');
    const ref = doc(a, 'users/alice/devices/d1');
    await assertSucceeds(setDoc(ref, { token: 'fcm-token', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { token: 'fcm-token', updatedAt: serverTimestamp(), name: 'iPhone' }));
    await assertFails(setDoc(ref, { token: '', updatedAt: serverTimestamp() }));
    await assertFails(getDoc(doc(fsFor('bob'), 'users/alice/devices/d1')));
    await assertSucceeds(deleteDoc(ref));
  });
});

describe('sync over the Firestore emulator', () => {
  it('two devices sync through Firestore and the stored documents are ciphertext only', async () => {
    const fs = fsFor('alice');
    const remote = new FirestoreRemote(fs, 'alice');
    const { doc: k, dataKey } = await createKeyring('passphrase', FAST);
    await remote.putKeyring(k, false);
    await expect(remote.putKeyring(k, false)).rejects.toThrow();

    const mk = (name: string) => {
      const db = new RoseDB(name);
      const repo = new Repo(db);
      return { db, repo, engine: new SyncEngine({ db, remote, uid: 'alice', key: dataKey, collections: ['settings', 'testNotes'] }) };
    };
    const laptop = mk('emu-laptop');
    const phone = mk('emu-phone');
    await laptop.repo.put('testNotes', 'n1', { text: 'Sync test dari laptop' });
    await laptop.repo.put('settings', 'main', { theme: 'Sakura', locale: 'id' });
    await laptop.engine.sync();
    expect(laptop.engine.getStatus().state).toBe('idle');

    await phone.engine.sync();
    expect((await phone.repo.get<{ text: string }>('testNotes', 'n1'))?.data.text).toBe('Sync test dari laptop');

    await phone.repo.put('testNotes', 'n1', { text: 'edited on phone' });
    await phone.engine.sync();
    await laptop.engine.sync();
    expect((await laptop.repo.get<{ text: string }>('testNotes', 'n1'))?.data.text).toBe('edited on phone');

    const raw = await getDocs(collection(fs, 'users/alice/testNotes'));
    const stored = JSON.stringify(raw.docs.map((d) => d.data()));
    for (const plain of ['Sync test', 'laptop', 'phone', 'text']) expect(stored).not.toContain(plain);
    expect(raw.docs[0].data().version).toBe(2);
    expect(raw.docs[0].data().updatedAt).toBeInstanceOf(Timestamp);

    // A wiped phone unlocks with the passphrase from the keyring and re-downloads.
    const { unlockWithPassphrase } = await import('../../src/crypto/keyring');
    const key2 = await unlockWithPassphrase((await remote.getKeyring())!, 'passphrase');
    const db3 = new RoseDB('emu-wiped');
    await new SyncEngine({ db: db3, remote, uid: 'alice', key: key2, collections: ['settings', 'testNotes'] }).sync();
    expect(await db3.testNotes.count()).toBe(1);
  });
});
