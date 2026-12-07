import { beforeEach, describe, expect, it } from 'vitest';
import { encodeWindowRepeat } from '../../../src/domain/reminderRepeat';
import { resetTokenCache, signJwt } from './google';
import { runOnce } from './run';

const PROJECT = 'demo-roseatsix';
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;

async function serviceAccount() {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
  const b64 = btoa(String.fromCharCode(...der)).replace(/(.{64})/g, '$1\n');
  return { sa: { client_email: 'worker@demo.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----\n` }, pub: kp.publicKey };
}

interface Call { url: string; method: string; body: string }

/** A fake Google: token endpoint, Firestore runQuery/list/patch/delete and FCM send. */
function fakeGoogle(docs: { uid: string; rid: string; fireAt: number; repeat: string | null }[], tokens: Record<string, string[]>, dead = new Set<string>()) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? init.body : '';
    calls.push({ url, method, body });
    const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
    if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'AT', expires_in: 3600 });
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer AT');
    if (url.endsWith(':runQuery'))
      return json(docs.map((d) => ({
        document: {
          name: `${ROOT}/users/${d.uid}/reminders/${d.rid}`,
          updateTime: '2026-12-08T01:00:00.123456Z',
          fields: { fireAt: { integerValue: String(d.fireAt) }, repeat: d.repeat ? { stringValue: d.repeat } : { nullValue: null }, payload: { mapValue: { fields: { iv: { stringValue: 'IV' }, ct: { stringValue: 'CT' } } } }, updatedAt: { timestampValue: 'x' } }
        },
        readTime: 'x'
      })));
    const dev = /users\/([^/]+)\/devices\?/.exec(url);
    if (dev) return json({ documents: (tokens[dev[1]] ?? []).map((tk, i) => ({ name: `${ROOT}/users/${dev[1]}/devices/d${i}`, fields: { token: { stringValue: tk } } })) });
    if (url.includes('fcm.googleapis.com')) {
      const tk = JSON.parse(body).message.token as string;
      return dead.has(tk) ? json({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, 404) : json({ name: 'm1' });
    }
    if (method === 'PATCH' || method === 'DELETE') return json({});
    throw new Error(`unexpected ${method} ${url}`);
  };
  return { fetch, calls };
}

describe('reminder worker', () => {
  beforeEach(() => resetTokenCache());
  const now = Date.parse('2026-12-08T02:00:00Z'); // 09:00 in Jakarta, Tuesday

  it('signs a verifiable RS256 JWT for the Firestore and FCM scopes', async () => {
    const { sa, pub } = await serviceAccount();
    const jwt = await signJwt(sa, 1000);
    const [h, c, s] = jwt.split('.');
    const un = (x: string) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pub, un(s), new TextEncoder().encode(`${h}.${c}`))).toBe(true);
    const claims = JSON.parse(new TextDecoder().decode(un(c)));
    expect(claims).toMatchObject({ iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: 1000, exp: 4600 });
    expect(claims.scope).toContain('datastore');
    expect(claims.scope).toContain('firebase.messaging');
  });

  it('sends the sealed payload to every device, deletes one-offs and advances repeats', async () => {
    const { sa } = await serviceAccount();
    const rule = encodeWindowRepeat({ every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5], tz: 'Asia/Jakarta' });
    const g = fakeGoogle(
      [{ uid: 'u1', rid: 't-a', fireAt: now - 30_000, repeat: null }, { uid: 'u1', rid: 'journal', fireAt: now, repeat: rule }],
      { u1: ['tok-phone', 'tok-laptop'] }
    );
    const r = await runOnce({ FIREBASE_PROJECT_ID: PROJECT, SERVICE_ACCOUNT: JSON.stringify(sa) }, g.fetch, now);
    expect(r).toEqual({ due: 2, sent: 4, skipped: 0, advanced: 1, removed: 1, deadTokens: 0, devices: 2 });

    const query = JSON.parse(g.calls.find((c) => c.url.endsWith(':runQuery'))!.body).structuredQuery;
    expect(query.from).toEqual([{ collectionId: 'reminders', allDescendants: true }]);
    expect(query.where.fieldFilter).toMatchObject({ op: 'LESS_THAN_OR_EQUAL', value: { integerValue: String(now) } });

    const sends = g.calls.filter((c) => c.url.includes('fcm.googleapis.com')).map((c) => JSON.parse(c.body).message);
    expect(sends[0]).toEqual({ token: 'tok-phone', data: { u: 'u1', r: 't-a', iv: 'IV', ct: 'CT' }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    // Devices are listed once per user, not once per reminder.
    expect(g.calls.filter((c) => c.url.includes('/devices?')).length).toBe(1);

    const del = g.calls.find((c) => c.method === 'DELETE')!;
    expect(del.url).toContain('/reminders/t-a?currentDocument.updateTime=');
    const patch = g.calls.find((c) => c.method === 'PATCH')!;
    expect(patch.url).toContain('/reminders/journal?updateMask.fieldPaths=fireAt&currentDocument.updateTime=');
    expect(JSON.parse(patch.body)).toEqual({ fields: { fireAt: { integerValue: String(Date.parse('2026-12-08T04:00:00Z')) } } });
  });

  it('removes unregistered tokens and skips very late reminders without sending', async () => {
    const { sa } = await serviceAccount();
    const g = fakeGoogle(
      [{ uid: 'u1', rid: 't-a', fireAt: now, repeat: null }, { uid: 'u1', rid: 't-old', fireAt: now - 7 * 3600_000, repeat: null }],
      { u1: ['tok-dead', 'tok-ok'] }, new Set(['tok-dead'])
    );
    const r = await runOnce({ FIREBASE_PROJECT_ID: PROJECT, SERVICE_ACCOUNT: JSON.stringify(sa) }, g.fetch, now);
    expect(r).toEqual({ due: 2, sent: 1, skipped: 1, advanced: 0, removed: 2, deadTokens: 1, devices: 2 });
    expect(g.calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/devices/d0'))).toBe(true);
    expect(g.calls.filter((c) => c.url.includes('fcm')).length).toBe(2);
  });

  it('reuses the access token across runs', async () => {
    const { sa } = await serviceAccount();
    const g = fakeGoogle([], {});
    const env = { FIREBASE_PROJECT_ID: PROJECT, SERVICE_ACCOUNT: JSON.stringify(sa) };
    await runOnce(env, g.fetch, now);
    await runOnce(env, g.fetch, now + 60_000);
    expect(g.calls.filter((c) => c.url.includes('oauth2')).length).toBe(1);
  });
});
