import type { RoseDB } from '../db/dexie';
import { newId } from '../db/ops';
import type { Repo } from '../db/repo';
import type { DeviceInfoData } from '../db/types';

const EVERY = 6 * 3600_000;

export function describeDevice(ua = navigator.userAgent, touch = navigator.maxTouchPoints): Pick<DeviceInfoData, 'name' | 'kind'> {
  if (/iPhone/.test(ua)) return { name: 'iPhone', kind: 'phone' };
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return { name: 'iPad', kind: 'tablet' };
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? { name: 'Android', kind: 'phone' } : { name: 'Android', kind: 'tablet' };
  if (/Macintosh/.test(ua)) return { name: 'Mac', kind: 'laptop' };
  if (/Windows/.test(ua)) return { name: 'Windows', kind: 'laptop' };
  if (/CrOS/.test(ua)) return { name: 'Chromebook', kind: 'laptop' };
  return { name: 'Linux', kind: 'laptop' };
}

export async function deviceId(db: RoseDB): Promise<string> {
  const cur = (await db.device.get('deviceId'))?.v as string | undefined;
  if (cur) return cur;
  const id = newId();
  await db.device.put({ k: 'deviceId', v: id });
  return id;
}

/** Sync → Devices: this device's name and when it was last seen, written at most every 6 hours. */
export async function heartbeat(repo: Repo, now = Date.now()) {
  const db = repo.db;
  const last = ((await db.device.get('deviceSeen'))?.v as number | undefined) ?? 0;
  if (now - last < EVERY) return;
  const id = await deviceId(db);
  const prev = await repo.get<DeviceInfoData>('deviceInfo', id);
  await repo.put<DeviceInfoData>('deviceInfo', id, { ...describeDevice(), ...(prev?.data.name ? { name: prev.data.name } : {}), lastSeen: now });
  await db.device.put({ k: 'deviceSeen', v: now });
}
