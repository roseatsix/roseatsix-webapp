import type { Link, Shared } from './types';

/** "#Work Trip " -> "work-trip" (tags are case-insensitive, no spaces). */
export function normalizeTag(s: string): string {
  return s.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-');
}

export function parseTags(input: string): string[] {
  return [...new Set(input.split(/[,\s]+/).map(normalizeTag).filter(Boolean))];
}

/** One shared tag list built from every record, most used first. */
export function allTags(records: Partial<Shared>[]): { tag: string; count: number }[] {
  const c = new Map<string, number>();
  for (const r of records) for (const t of r.tags ?? []) c.set(t, (c.get(t) ?? 0) + 1);
  return [...c.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export interface Linked {
  collection: string;
  id: string;
  links: Link[];
}

/** Records that link to `target`, plus records `target` links to: links show both ways. */
export function linksOf(target: Linked, all: Linked[]): Link[] {
  const out = new Map<string, Link>();
  for (const l of target.links) out.set(`${l.collection}/${l.id}`, l);
  for (const r of all)
    if (r.links.some((l) => l.collection === target.collection && l.id === target.id)) out.set(`${r.collection}/${r.id}`, { collection: r.collection, id: r.id });
  out.delete(`${target.collection}/${target.id}`);
  return [...out.values()];
}
