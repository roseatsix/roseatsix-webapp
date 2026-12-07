import { useEffect, useRef, type ReactNode } from 'react';
import { CheckIcon, CloseIcon } from './Icons';

/** Bottom sheet on phones (design CaptureS: handle, 38 px top corners, slides up); centred dialog on desktop. */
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
      <div className="sheet-up relative flex max-h-[92dvh] flex-col gap-3.5 rounded-t-[38px] bg-bg px-4 pt-2 shadow-[0_-10px_30px_var(--shadow)] lg:max-h-[86dvh] lg:rounded-[38px]">
        <div aria-hidden="true" className="h-[5px] w-9 shrink-0 self-center rounded-full bg-muted opacity-40 lg:hidden" />
        {children}
      </div>
    </dialog>
  );
}

/** Sheet header: round ✕ · title · round ✓ (design CaptureS). */
export function SheetHeader({ title, cancel, onCancel, save, onSave, canSave = true }: {
  title: string; cancel: string; onCancel: () => void; save?: string; onSave?: () => void; canSave?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 px-1">
      <button type="button" aria-label={cancel} onClick={onCancel} className="flex size-11 items-center justify-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-fill text-text"><CloseIcon /></span>
      </button>
      <h2 className="m-0 truncate text-[17px] font-semibold">{title}</h2>
      {onSave ? (
        <button type="button" aria-label={save} onClick={onSave} disabled={!canSave} className="flex size-11 items-center justify-center disabled:opacity-40">
          <span className="flex size-10 items-center justify-center rounded-full bg-accent text-on"><CheckIcon size={18} /></span>
        </button>
      ) : (
        <span className="size-11" />
      )}
    </div>
  );
}

/** Scrollable sheet body. */
export function SheetBody({ children }: { children: ReactNode }) {
  return <div className="-mx-4 flex flex-col gap-3.5 overflow-y-auto px-4 pb-[max(34px,env(safe-area-inset-bottom))]">{children}</div>;
}
