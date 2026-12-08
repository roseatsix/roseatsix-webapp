import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Trash2, X } from 'lucide-react';
import { Button, type Icon } from './ui';

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  return {
    ref,
    onCancel: (e: React.SyntheticEvent) => {
      e.preventDefault();
      onClose();
    },
    onClick: (e: React.MouseEvent) => e.target === ref.current && onClose()
  };
}

/**
 * Phone: drag the sheet down to close it (GQ1), from the header or anywhere while its content is at the top.
 * Past 25% of its height or a fast flick closes; otherwise it springs back. The dim fades with the drag.
 */
function useDragClose(panel: React.RefObject<HTMLDivElement | null>, dim: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, state: 'idle' | 'maybe' | 'drag' | 'no' = 'idle';
    const phone = () => window.innerWidth < 1024;
    const set = (y: number, anim: boolean) => {
      el.style.transition = anim ? 'transform .22s cubic-bezier(.2,.8,.2,1)' : 'none';
      el.style.transform = y ? `translateY(${y}px)` : '';
      if (dim.current) {
        dim.current.style.transition = anim ? 'opacity .22s' : 'none';
        dim.current.style.opacity = String(Math.max(0, 1 - y / Math.max(1, el.offsetHeight)));
      }
    };
    const start = (e: TouchEvent) => {
      state = 'idle';
      if (!phone() || e.touches.length !== 1) return;
      const tg = e.target as HTMLElement;
      if (tg.closest('input, textarea, select, [role=slider]')) return;
      const inHeader = e.touches[0].clientY - el.getBoundingClientRect().top < 72;
      if (!inHeader && el.scrollTop > 0) return;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); dy = 0;
      state = 'maybe';
    };
    const move = (e: TouchEvent) => {
      if (state === 'idle' || state === 'no') return;
      const my = e.touches[0].clientY - y0, mx = e.touches[0].clientX - x0;
      if (state === 'maybe') {
        if (Math.abs(my) < 8 && Math.abs(mx) < 8) return;
        state = my > 0 && my > Math.abs(mx) ? 'drag' : 'no';
        if (state === 'no') return;
      }
      e.preventDefault();
      dy = Math.max(0, my);
      set(dy, false);
    };
    const end = () => {
      if (state !== 'drag') { state = 'idle'; return; }
      state = 'idle';
      const v = dy / Math.max(1, performance.now() - t0);
      if (dy > el.offsetHeight * 0.25 || v > 0.6) {
        set(el.offsetHeight + 40, !matchMedia('(prefers-reduced-motion: reduce)').matches);
        setTimeout(() => close.current(), 180);
      } else set(0, true);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [panel, dim]);
}

/** Quick-capture style sheet: floating bottom sheet on phone (inset 10, radius 36), centred 460 dialog on desktop. */
export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const m = useModal(onClose);
  const panel = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  useDragClose(panel, dim, onClose);
  return (
    <dialog {...m} aria-label={label}
      className="sh m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0 text-ink backdrop:bg-transparent">
      <div ref={dim} aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[rgba(20,10,16,.4)]" />
      <div className="pointer-events-none relative flex h-full flex-col justify-end p-2.5 pb-[max(10px,env(safe-area-inset-bottom))] lg:items-center lg:justify-center">
        <div ref={panel} onClick={(e) => e.stopPropagation()}
          className="anim-rise lg:anim-pop no-scrollbar pointer-events-auto flex max-h-[min(824px,calc(100dvh-20px))] w-full flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-[36px] bg-card p-5 shadow-[0_30px_70px_-16px_rgba(0,0,0,.5)] [--in:var(--bg)] lg:w-[460px]">
          <span aria-hidden="true" className="mx-auto -mt-2.5 -mb-1 block h-[5px] w-11 shrink-0 rounded-full bg-ln lg:hidden" />
          {children}
        </div>
      </div>
    </dialog>
  );
}

export function SheetHeader({ title, onBack, onClose }: { title: string; onBack?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 pb-1">
      {onBack && (
        <button type="button" aria-label={t('common.back')} onClick={onBack} className="-ml-2 flex size-11 items-center justify-center rounded-full border-0 bg-transparent p-0 text-ink">
          <ArrowLeft size={22} />
        </button>
      )}
      <h2 className="m-0 flex-1 text-[22px] font-extrabold tracking-[-0.02em]">{title}</h2>
      <button type="button" aria-label={t('common.close')} onClick={onClose} className="flex size-11 items-center justify-center rounded-full border-0 bg-bg p-0 text-ink">
        <X size={20} />
      </button>
    </div>
  );
}

/** Centred confirmation card (SH01): title, muted detail, Delete / Cancel. */
export function ConfirmDialog({ title, detail, confirm, onConfirm, onClose, tone = 'danger', icon }: { title: string; detail?: string; confirm: string; onConfirm: () => void; onClose: () => void; tone?: 'danger' | 'primary'; icon?: Icon }) {
  const { t } = useTranslation();
  const m = useModal(onClose);
  return (
    <dialog {...m} aria-label={title} className="m-auto w-[calc(100%-56px)] max-w-[420px] border-0 bg-transparent p-0 text-ink backdrop:bg-[rgba(20,10,16,.45)]">
      <div className="anim-pop rounded-[30px] bg-card p-[26px] shadow-[0_30px_70px_-16px_rgba(0,0,0,.5)] [--in:var(--bg)]">
        <div className="text-[22px] font-extrabold tracking-[-0.02em]">{title}</div>
        {detail && <div className="mt-1.5 text-[16px] text-mut">{detail}</div>}
        <div className="mt-[22px] flex gap-2.5">
          <Button variant={tone} size="lg" icon={icon ?? (tone === 'danger' ? Trash2 : Check)} className="flex-1" onClick={onConfirm}>{confirm}</Button>
          <Button variant="soft" size="lg" icon={X} className="flex-1" onClick={onClose}>{t('common.cancel')}</Button>
        </div>
      </div>
    </dialog>
  );
}
