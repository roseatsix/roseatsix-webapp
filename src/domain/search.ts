import MiniSearch from 'minisearch';

export type SearchModule = 'journal' | 'tasks' | 'events' | 'categories' | 'money' | 'home' | 'vault' | 'notes';

export interface SearchDoc {
  key: string; // `${collection}/${id}`
  module: SearchModule;
  title: string;
  text: string;
  tags: string[];
  date: number | null;
}

export interface SearchFilter {
  modules?: SearchModule[];
  tag?: string;
  from?: number;
  to?: number; // exclusive
}

/** On-device full-text index over decrypted records. Never synced. */
export class SearchIndex {
  private ms = new MiniSearch<SearchDoc>({
    idField: 'key',
    fields: ['title', 'text', 'tags'],
    storeFields: ['key', 'module', 'title', 'text', 'tags', 'date'],
    searchOptions: { boost: { title: 2, tags: 1.5 }, prefix: true, fuzzy: (term) => (term.length >= 4 ? 0.2 : false), combineWith: 'AND' },
    // Treat tags as whole words; split everything else on non-letters (Unicode-aware).
    tokenize: (s) => s.split(/[^\p{L}\p{N}#]+/u).filter(Boolean)
  });

  replaceAll(docs: SearchDoc[]) {
    this.ms.removeAll();
    this.ms.addAll(docs);
  }

  search(q: string, f: SearchFilter = {}): SearchDoc[] {
    const match = (d: SearchDoc) =>
      (!f.modules?.length || f.modules.includes(d.module)) &&
      (!f.tag || d.tags.includes(f.tag)) &&
      (f.from === undefined || (d.date !== null && d.date >= f.from)) &&
      (f.to === undefined || (d.date !== null && d.date < f.to));
    if (!q.trim()) {
      // No words: everything matching the filters, newest first.
      const all = this.ms.search(MiniSearch.wildcard, { filter: (r) => match(r as unknown as SearchDoc) }) as unknown as SearchDoc[];
      return all.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
    }
    return this.ms.search(q.trim(), { filter: (r) => match(r as unknown as SearchDoc) }) as unknown as SearchDoc[];
  }

  get size() {
    return this.ms.documentCount;
  }
}
