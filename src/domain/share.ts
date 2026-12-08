import { openJson, sealJson, type Sealed } from '../crypto/aead';
import { fromB64, randomBytes, toB64 } from '../crypto/bytes';
import { computeSplit, ME, type Split } from './money';

/**
 * Read-only bill split shared by link: https://<app>/s/<id>#<key>. The snapshot is encrypted with a
 * fresh random key that only travels in the link's # part (never sent to the server).
 */
export interface ShareSnapshot {
  v: 1;
  title: string;
  date: number;
  currency: string;
  total: number;
  shops: { name: string; items: { name: string; qty: number; price: number; people: string[] }[]; tax: number; service: number; discount: number }[];
  people: { name: string; amount: number; paid: boolean; me: boolean }[];
}

export const SHARE_DAYS = 90;
const aad = (id: string) => `roseatsix/share/v1/${id}`;
const b64url = (b: Uint8Array) => toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

export async function sealShare(id: string, snap: ShareSnapshot): Promise<{ key: string; payload: Sealed }> {
  const raw = randomBytes(32);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  return { key: b64url(raw), payload: await sealJson(key, snap, aad(id)) };
}

export async function openShare(id: string, key: string, payload: Sealed): Promise<ShareSnapshot> {
  const k = await crypto.subtle.importKey('raw', fromB64url(key), 'AES-GCM', false, ['decrypt']);
  return openJson<ShareSnapshot>(k, payload, aad(id));
}

/** What the link shows: names instead of contact ids, amounts per person, paid marks. */
export function snapshotOf(split: Split, names: (personId: string) => string, digits = 0): ShareSnapshot {
  const r = computeSplit(split, digits);
  return {
    v: 1,
    title: split.title,
    date: split.date,
    currency: split.currency,
    total: r.total,
    shops: split.shops.map((s) => {
      const sub = s.items.reduce((a, i) => a + i.price, 0);
      return {
        name: s.name,
        items: s.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, people: i.people.map((p) => names(p.personId)) })),
        tax: (sub * s.taxPct) / 100,
        service: (sub * s.servicePct) / 100,
        discount: s.discount
      };
    }),
    people: split.people.map((p) => ({ name: names(p), amount: r.byPerson.get(p) ?? 0, paid: p === ME || split.payments.some((x) => x.personId === p), me: p === ME }))
  };
}

/** Plain-text version for "Copy text". */
export function shareText(s: ShareSnapshot, fmt: (n: number) => string, labels: { total: string; paid: string; me: string }): string {
  const lines = [`${s.title} · ${labels.total} ${fmt(s.total)}`];
  for (const shop of s.shops) {
    lines.push('', shop.name);
    for (const i of shop.items) lines.push(`- ${i.name}${i.qty > 1 ? ` × ${i.qty}` : ''}: ${fmt(i.price)} (${i.people.join(', ')})`);
  }
  lines.push('');
  for (const p of s.people) lines.push(`${p.me ? labels.me : p.name}: ${fmt(p.amount)}${p.paid && !p.me ? ` · ${labels.paid}` : ''}`);
  return lines.join('\n');
}
