import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Columns for `heights` (in order): each item goes to the column that is shortest so far. */
export function balance(heights: number[], cols: number, gap = 0): number[] {
  const sum = Array<number>(cols).fill(0);
  return heights.map((h) => {
    const c = sum.indexOf(Math.min(...sum));
    sum[c] += h + gap;
    return c;
  });
}

/**
 * Equal columns, items kept in order and each placed in the shortest column (by measured height),
 * so no column ends up with everything after the first item.
 */
export function Masonry({ cols, gap, items }: { cols: number; gap: number; items: { key: string; node: ReactNode }[] }) {
  const refs = useRef(new Map<string, HTMLDivElement>());
  const [heights, setHeights] = useState<Record<string, number>>({});
  // Before the first measure, deal items out in turn.
  const measured = items.every((i) => heights[i.key] !== undefined);
  const at = measured ? balance(items.map((i) => heights[i.key]), cols, gap) : items.map((_, i) => i % cols);
  const placement = items.map((it, i) => `${it.key}:${at[i]}`).join('|');

  useLayoutEffect(() => {
    const measure = () => {
      const next: Record<string, number> = {};
      refs.current.forEach((el, k) => { next[k] = el.offsetHeight; });
      setHeights((prev) => {
        const keys = Object.keys(next);
        return keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === next[k]) ? prev : next;
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    refs.current.forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [placement, cols]);

  return (
    <div className="grid items-start" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }}>
      {Array.from({ length: cols }, (_, c) => (
        <div key={c} className="flex min-w-0 flex-col" style={{ gap }}>
          {items.map((it, i) =>
            at[i] === c ? (
              <div key={it.key} ref={(el) => { if (el) refs.current.set(it.key, el); else refs.current.delete(it.key); }}>{it.node}</div>
            ) : null
          )}
        </div>
      ))}
    </div>
  );
}
