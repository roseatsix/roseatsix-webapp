import { computeSplit, payerOf, settle, type Split } from './money';

/** What a shared split shows (photo or text): names, shares, who pays whom, items per shop. */
export interface ShareSnapshot {
  title: string;
  date: number;
  currency: string;
  total: number;
  shops: { name: string; paidBy: string; items: { name: string; qty: number; price: number; people: string[] }[]; tax: number; service: number; discount: number }[];
  people: { name: string; amount: number }[];
  transfers: { from: string; to: string; amount: number; paid: boolean }[];
}

export function snapshotOf(split: Split, names: (personId: string) => string, digits = 0): ShareSnapshot {
  const r = computeSplit(split, digits);
  return {
    title: split.title,
    date: split.date,
    currency: split.currency,
    total: r.total,
    shops: split.shops.map((s) => {
      const sub = s.items.reduce((a, i) => a + i.price, 0);
      return {
        name: s.name,
        paidBy: names(payerOf(s)),
        items: s.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, people: i.people.filter((p) => p.share > 0).map((p) => names(p.personId)) })),
        tax: (sub * s.taxPct) / 100,
        service: (sub * s.servicePct) / 100,
        discount: s.discount
      };
    }),
    people: split.people.map((p) => ({ name: names(p), amount: r.byPerson.get(p) ?? 0 })),
    transfers: settle(split, digits).map((x) => ({ from: names(x.from), to: names(x.to), amount: x.amount, paid: x.paid }))
  };
}

export interface ShareLabels {
  total: string;
  paid: string;
  paidBy: (name: string) => string;
  pays: (from: string, to: string) => string;
}

/** Plain-text version for "Copy text". */
export function shareText(s: ShareSnapshot, fmt: (n: number) => string, l: ShareLabels): string {
  const lines = [`${s.title} · ${l.total} ${fmt(s.total)}`];
  for (const shop of s.shops) {
    lines.push('', `${shop.name} · ${l.paidBy(shop.paidBy)}`);
    for (const i of shop.items) lines.push(`- ${i.name}${i.qty > 1 ? ` × ${i.qty}` : ''}: ${fmt(i.price)} (${i.people.join(', ')})`);
  }
  lines.push('');
  for (const p of s.people) lines.push(`${p.name}: ${fmt(p.amount)}`);
  if (s.transfers.length) lines.push('');
  for (const x of s.transfers) lines.push(`${l.pays(x.from, x.to)}: ${fmt(x.amount)}${x.paid ? ` · ${l.paid}` : ''}`);
  return lines.join('\n');
}
