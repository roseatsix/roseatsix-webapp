import type React from 'react';
import { useEffect, useRef } from 'react';
import { useSettings } from './settings';
import { useTranslation } from 'react-i18next';
import { Buddy } from '../components/Buddy';
import { JournalIcon, MoneyIcon, ReceiptIcon, ScanIcon, TaskIcon } from '../components/Icons';

// Each capture type arrives with its build phase; the sheet is in place from phase 1.
const ITEMS = [
  { key: 'capture.journal', Icon: JournalIcon, phase: 2 },
  { key: 'capture.task', Icon: TaskIcon, phase: 2 },
  { key: 'capture.expense', Icon: MoneyIcon, phase: 4 },
  { key: 'capture.scan', Icon: ScanIcon, phase: 5 },
  { key: 'capture.receipt', Icon: ReceiptIcon, phase: 4 }
] as const;

export function QuickCapture({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const { settings } = useSettings();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={t('capture.title')}
      className="m-0 mt-auto w-full max-w-none overflow-visible border-0 bg-transparent p-0 text-text backdrop:bg-dim lg:m-auto lg:max-w-[520px]">
      <div className="sheet-up relative rounded-t-sheet border border-border bg-bg px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] shadow-float lg:rounded-sheet lg:pb-6">
        {settings.buddy !== 'none' && (
          // Buddy peeking over the sheet's edge (design/mobile/CaptureS)
          <div className="rise absolute top-[-62px] right-[26px] size-[72px]" style={{ animationDelay: '0.45s' }}>
            <Buddy species={settings.buddy} mood="wink" size={76} />
          </div>
        )}
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fill lg:hidden" />
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="m-0 text-[22px] font-extrabold">{t('capture.title')}</h2>
          <button onClick={onClose} className="min-h-11 rounded-full px-4 font-bold text-accent">{t('capture.close')}</button>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {ITEMS.map(({ key, Icon, phase }, i) => (
            <button key={key} disabled style={{ '--i': i + 3 } as React.CSSProperties} className="rise flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-card border border-border bg-card p-2">
              <span className="flex size-11 items-center justify-center rounded-full bg-tint text-accent"><Icon /></span>
              <span className="text-[14px] font-bold">{t(key)}</span>
              <span className="text-[11px] font-bold text-muted">{t('capture.phase', { n: phase })}</span>
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
