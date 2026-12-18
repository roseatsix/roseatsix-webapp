import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';
import { RoseDB } from '../db/dexie';

// FCM: getToken hands back `current` until deleteToken drops it, then a fresh one.
const fcm = { current: 'tok-1', next: 'tok-2', deleted: 0 };
vi.mock('firebase/messaging', () => ({
  isSupported: async () => true,
  getMessaging: () => ({}),
  getToken: async () => fcm.current,
  deleteToken: async () => {
    fcm.deleted++;
    fcm.current = fcm.next;
  }
}));
vi.mock('../firebase/init', () => ({ app: {} }));

// The devices doc on the server.
const server: { token: string | null; saves: string[] } = { token: null, saves: [] };
vi.mock('../sync/firestoreReminders', () => ({
  readDeviceToken: async () => server.token,
  saveDeviceToken: async (_fs: unknown, _uid: string, _id: string, token: string) => {
    server.token = token;
    server.saves.push(token);
  },
  deleteDeviceToken: async () => {
    server.token = null;
  }
}));

vi.stubEnv('VITE_FB_VAPID_KEY', 'vapid');
Object.assign(globalThis, {
  Notification: { permission: 'granted' },
  PushManager: class {},
  matchMedia: () => ({ matches: true })
});
Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: { ready: Promise.resolve({}) }, configurable: true });
(globalThis as { window?: unknown }).window = globalThis;

const fs = {} as Firestore;
let db: RoseDB;
let n = 0;

beforeEach(async () => {
  Object.assign(fcm, { current: 'tok-1', next: 'tok-2', deleted: 0 });
  Object.assign(server, { token: null, saves: [] });
  db = new RoseDB(`push-${++n}`);
  await db.device.bulkPut([{ k: 'push', v: true }, { k: 'pushToken', v: 'tok-1' }, { k: 'deviceId', v: 'dev-1' }]);
});

describe('refreshPush', () => {
  it('does nothing when the server already has the current token', async () => {
    const { refreshPush } = await import('./push');
    server.token = 'tok-1';
    await refreshPush(db, fs, 'u');
    expect(server.saves).toEqual([]);
    expect(fcm.deleted).toBe(0);
  });

  it('saves a rotated token', async () => {
    const { refreshPush } = await import('./push');
    server.token = 'tok-1';
    fcm.current = 'tok-9';
    await refreshPush(db, fs, 'u');
    expect(server.saves).toEqual(['tok-9']);
    expect((await db.device.get('pushToken'))?.v).toBe('tok-9');
  });

  it('gets a fresh token when the worker deleted the dead one', async () => {
    const { refreshPush } = await import('./push');
    // Server copy gone, and FCM still returns the token this device saved before.
    await refreshPush(db, fs, 'u');
    expect(fcm.deleted).toBe(1);
    expect(server.saves).toEqual(['tok-2']);
    expect((await db.device.get('pushToken'))?.v).toBe('tok-2');
  });

  it('skips when notifications are off on this device', async () => {
    const { refreshPush } = await import('./push');
    await db.device.put({ k: 'push', v: false });
    await refreshPush(db, fs, 'u');
    expect(server.saves).toEqual([]);
  });
});
