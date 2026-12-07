import { describe, expect, it } from 'vitest';
import { sealJson } from '../crypto/aead';
import { saveDeviceKey } from '../crypto/keystore';
import { RoseDB, dbNameFor } from '../db/dexie';
import { reminderAad } from '../features/reminders/reconcile';
import { loadKeyFromIdb, reminderNotification } from './decode';

const newKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

describe('push notification decoding (service worker)', () => {
  it('decrypts the title with the key read straight from the device IndexedDB', async () => {
    const key = await newKey();
    const db = new RoseDB(dbNameFor('u-sw'));
    await db.open();
    await saveDeviceKey(db, key);
    db.close();
    const sealed = await sealJson(key, { t: 'Pay electricity', b: 'Due today', u: '/tasks/a' }, reminderAad('u-sw', 't-a'));
    const n = await reminderNotification({ u: 'u-sw', r: 't-a', ...sealed }, loadKeyFromIdb, 'en-US');
    expect(n).toEqual({ title: 'Pay electricity', body: 'Due today', url: '/tasks/a', tag: 't-a' });
  });

  it('falls back to a generic text: unknown user, wrong reminder id, missing data, Indonesian', async () => {
    const key = await newKey();
    const sealed = await sealJson(key, { t: 'Secret', b: '', u: '/' }, reminderAad('u1', 't-a'));
    const generic = { title: 'roseatsix', body: 'Reminder due', url: '/' };
    expect(await reminderNotification({ u: 'nobody', r: 't-a', ...sealed }, loadKeyFromIdb, 'en')).toMatchObject(generic);
    expect(await reminderNotification({ u: 'u1', r: 't-b', ...sealed }, async () => key, 'en')).toMatchObject(generic);
    expect(await reminderNotification({}, async () => key, 'en')).toMatchObject(generic);
    expect((await reminderNotification({}, async () => key, 'id-ID')).body).toBe('Pengingat');
  });

  it('never opens an off-site link', async () => {
    const key = await newKey();
    const sealed = await sealJson(key, { t: 'x', b: '', u: 'https://evil.example' }, reminderAad('u1', 'r'));
    expect((await reminderNotification({ u: 'u1', r: 'r', ...sealed }, async () => key, 'en')).url).toBe('/');
  });
});
