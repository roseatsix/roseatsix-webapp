import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { fmtDay, fmtTime } from '../../i18n/format';
import { OptionRow } from '../capture/TaskSheet';

/** A sheet with a list of choices (one is checked). */
export function ChoiceSheet<T>({ title, options, value, onPick, onClose, footer }: {
  title: string;
  options: { value: T; label: string; sub?: string }[];
  value: T;
  onPick: (v: T) => void;
  onClose: () => void;
  footer?: ReactNode;
}) {
  return (
    <Sheet onClose={onClose} label={title}>
      <SheetHeader title={title} onClose={onClose} />
      <div className="flex max-h-[56vh] flex-col overflow-y-auto">
        {options.map((o, i) => (
          <OptionRow key={i} label={o.label} sub={o.sub} on={Object.is(o.value, value) || JSON.stringify(o.value) === JSON.stringify(value)} onClick={() => { onPick(o.value); onClose(); }} />
        ))}
      </div>
      {footer}
    </Sheet>
  );
}

/** "Just now", a time today, or a day and time. */
export function agoLabel(t: TFunction, ts: number | null, now = Date.now()): string {
  if (ts === null) return t('sync.never');
  if (now - ts < 60_000) return t('sync.justNow');
  return `${fmtDay(t, ts, now)}, ${fmtTime(ts)}`;
}

export const isApple = () => /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent);
/** "Face ID" on Apple devices, "Fingerprint" elsewhere. */
export const bioName = (t: TFunction) => (isApple() ? t('lock.faceId') : t('lock.fingerprint'));

export const autoLockLabel = (t: TFunction, after: number) =>
  after < 0 ? t('lock.never') : after === 0 ? t('lock.immediately') : after < 60 ? t('lock.min', { n: after }) : t('lock.hours', { n: after / 60 });
