import { nextFire } from '../../../src/domain/reminderRepeat';
import { accessToken, type Fetch, type ServiceAccount } from './google';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  SERVICE_ACCOUNT: string;
}

/** Reminders more than this late (e.g. after an outage) are skipped rather than sent. */
const STALE_MS = 6 * 60 * 60 * 1000;

interface Due {
  name: string;
  uid: string;
  rid: string;
  fireAt: number;
  repeat: string | null;
  iv: string;
  ct: string;
  updateTime: string;
}

type FsValue = { integerValue?: string; doubleValue?: number; stringValue?: string; nullValue?: null; mapValue?: { fields?: Record<string, FsValue> } };

export interface RunResult {
  due: number;
  sent: number;
  skipped: number;
  advanced: number;
  removed: number;
  deadTokens: number;
  /** Devices found for the users with due reminders. */
  devices: number;
}

/** One cron tick. Reads only plaintext fireAt/repeat and passes the sealed payload through untouched. */
export async function runOnce(env: Env, fetch: Fetch, now: number): Promise<RunResult> {
  const sa = JSON.parse(env.SERVICE_ACCOUNT) as ServiceAccount;
  const token = await accessToken(sa, fetch, now);
  const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const root = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const r: RunResult = { due: 0, sent: 0, skipped: 0, advanced: 0, removed: 0, deadTokens: 0, devices: 0 };

  const q = await fetch(`${root}:runQuery`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'reminders', allDescendants: true }],
        where: { fieldFilter: { field: { fieldPath: 'fireAt' }, op: 'LESS_THAN_OR_EQUAL', value: { integerValue: String(now) } } },
        orderBy: [{ field: { fieldPath: 'fireAt' }, direction: 'ASCENDING' }],
        limit: 200
      }
    })
  });
  if (!q.ok) throw new Error(`query ${q.status}: ${await q.text()}`);
  const rows = (await q.json()) as { document?: { name: string; fields: Record<string, FsValue>; updateTime: string } }[];
  const due: Due[] = [];
  for (const row of rows) {
    const d = row.document;
    if (!d) continue;
    const m = /\/documents\/users\/([^/]+)\/reminders\/([^/]+)$/.exec(d.name);
    const p = d.fields.payload?.mapValue?.fields;
    if (!m || !p) continue;
    const f = d.fields.fireAt;
    due.push({
      name: d.name, uid: m[1], rid: m[2],
      fireAt: Number(f?.integerValue ?? f?.doubleValue ?? 0),
      repeat: d.fields.repeat?.stringValue ?? null,
      iv: p.iv?.stringValue ?? '', ct: p.ct?.stringValue ?? '',
      updateTime: d.updateTime
    });
  }
  r.due = due.length;

  const tokens = new Map<string, { name: string; token: string }[]>();
  const devicesOf = async (uid: string) => {
    if (!tokens.has(uid)) {
      const res = await fetch(`${root}/users/${uid}/devices?pageSize=50`, { headers: auth });
      const j = res.ok ? ((await res.json()) as { documents?: { name: string; fields: Record<string, FsValue> }[] }) : {};
      tokens.set(uid, (j.documents ?? []).map((d) => ({ name: d.name, token: d.fields.token?.stringValue ?? '' })).filter((d) => d.token));
      r.devices += tokens.get(uid)!.length;
    }
    return tokens.get(uid)!;
  };

  for (const d of due) {
    if (now - d.fireAt <= STALE_MS) {
      for (const dev of await devicesOf(d.uid)) {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`, {
          method: 'POST',
          headers: auth,
          body: JSON.stringify({
            message: {
              token: dev.token,
              data: { u: d.uid, r: d.rid, iv: d.iv, ct: d.ct },
              webpush: { headers: { Urgency: 'high', TTL: '86400' } }
            }
          })
        });
        if (res.ok) r.sent++;
        else {
          const body = await res.text();
          if (res.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(body)) {
            await fetch(`https://firestore.googleapis.com/v1/${dev.name}`, { method: 'DELETE', headers: auth });
            tokens.set(d.uid, (tokens.get(d.uid) ?? []).filter((x) => x !== dev));
            r.deadTokens++;
          } else console.warn('fcm', res.status, body.slice(0, 200));
        }
      }
    } else r.skipped++;

    // Move a repeating reminder forward (only fireAt changes) or delete a one-off one. The
    // updateTime precondition leaves it alone if the app rewrote it meanwhile.
    const pre = `currentDocument.updateTime=${encodeURIComponent(d.updateTime)}`;
    const next = d.repeat ? nextFire(d.repeat, Math.max(now, d.fireAt)) : null;
    if (next !== null) {
      await fetch(`https://firestore.googleapis.com/v1/${d.name}?updateMask.fieldPaths=fireAt&${pre}`, {
        method: 'PATCH',
        headers: auth,
        body: JSON.stringify({ fields: { fireAt: { integerValue: String(next) } } })
      });
      r.advanced++;
    } else {
      await fetch(`https://firestore.googleapis.com/v1/${d.name}?${pre}`, { method: 'DELETE', headers: auth });
      r.removed++;
    }
  }
  return r;
}
