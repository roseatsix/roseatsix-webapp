import { useEffect, useRef, type ReactNode } from 'react';

/** Bottom sheet on phones, centred dialog on desktop; slides up (design CaptureS). */
export function Sheet({ onClose, label, children, wide }: { onClose: () => void; label: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()} aria-label={label}
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-visible border-0 bg-transparent p-0 text-text backdrop:bg-dim lg:m-auto lg:max-h-[86dvh] ${wide ? 'lg:max-w-[720px]' : 'lg:max-w-[560px]'}`}>
      <div className="sheet-up relative flex max-h-[92dvh] flex-col rounded-t-sheet border border-border bg-bg shadow-float lg:max-h-[86dvh] lg:rounded-sheet">
        {children}
      </div>
    </dialog>
  );
}

/** Sheet header: Cancel · title · primary action. */
export function SheetHeader({ title, cancel, onCancel, action }: { title: string; cancel: string; onCancel: () => void; action?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 px-3 pt-3 pb-2">
      <button type="button" onClick={onCancel} className="min-h-11 min-w-16 rounded-full px-3 text-left text-[16px] font-semibold text-accent">{cancel}</button>
      <h2 className="m-0 truncate text-[17px] font-bold">{title}</h2>
      <div className="flex min-w-16 justify-end">{action}</div>
    </div>
  );
}
