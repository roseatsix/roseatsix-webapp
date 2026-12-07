import { useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical } from 'lucide-react';

/**
 * A list reordered by dragging each row's grip (pointer events, so it works with touch).
 * Rows move live; `onChange` gets the new order when the drag ends. Arrow keys on a focused grip move by one.
 */
export function ReorderList<T>({ items, keyOf, onChange, children }: {
  items: T[];
  keyOf: (x: T) => string;
  onChange: (next: T[]) => void;
  children: (x: T, grip: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState<{ key: string; order: T[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = drag?.order ?? items;

  const move = (arr: T[], from: number, to: number) => {
    const next = [...arr];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    return next;
  };

  const down = (e: RPointerEvent, key: string) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setDrag({ key, order: items });
  };
  const over = (e: RPointerEvent) => {
    if (!drag || !box.current) return;
    const rows = [...box.current.children] as HTMLElement[];
    const from = drag.order.findIndex((x) => keyOf(x) === drag.key);
    let to = from;
    rows.forEach((r, i) => {
      const b = r.getBoundingClientRect();
      if (e.clientY >= b.top && e.clientY < b.bottom) to = i;
    });
    if (to !== from) setDrag({ ...drag, order: move(drag.order, from, to) });
  };
  const up = () => {
    if (drag && drag.order.some((x, i) => keyOf(x) !== keyOf(items[i]))) onChange(drag.order);
    setDrag(null);
  };

  return (
    <div ref={box}>
      {list.map((x, i) => {
        const k = keyOf(x);
        const grip = (
          <button type="button" aria-label={t('common.reorder')} onPointerDown={(e) => down(e, k)} onPointerMove={over} onPointerUp={up} onPointerCancel={up}
            onClick={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
              if (to < 0 || to >= list.length) return;
              e.preventDefault();
              onChange(move(list, i, to));
            }}
            className="-m-2.5 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center border-0 bg-transparent p-0 text-mut">
            <GripVertical size={22} />
          </button>
        );
        return <div key={k} className={drag?.key === k ? 'relative z-[1] opacity-80' : ''}>{children(x, grip)}</div>;
      })}
    </div>
  );
}
