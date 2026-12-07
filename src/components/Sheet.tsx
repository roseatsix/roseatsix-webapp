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

/** Quick-capture style sheet: floating bottom sheet on phone (inset 10, radius 36), centred 460 dialog on desktop. */
export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const m = useModal(onClose);
  return (
    <dialog {...m} aria-label={label}
      className="sh m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0 text-ink backdrop:bg-[rgba(20,10,16,.4)]">
      <div className="pointer-events-none flex h-full flex-col justify-end p-2.5 pb-[max(10px,env(safe-area-inset-bottom))] lg:items-center lg:justify-center">
        <div onClick={(e) => e.stopPropagation()}
          className="anim-rise lg:anim-pop no-scrollbar pointer-events-auto flex max-h-[min(824px,calc(100dvh-20px))] w-full flex-col gap-3.5 overflow-y-auto rounded-[36px] bg-card p-5 shadow-[0_30px_70px_-16px_rgba(0,0,0,.5)] [--in:var(--bg)] lg:w-[460px]">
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
