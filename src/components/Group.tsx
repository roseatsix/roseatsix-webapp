import type { CSSProperties, ReactNode } from 'react';
import { ChevronIcon } from './Icons';

/** iOS-style grouped card: rows separated by hairlines inset 16–18 px (design CaptureS / TaskS / CategoryS). */
export function Group({ children, className = '', style, shadow }: { children: ReactNode; className?: string; style?: CSSProperties | Record<string, string | number>; shadow?: boolean }) {
  return (
    <div style={style as CSSProperties}
      className={`overflow-hidden rounded-[26px] border border-border bg-card group-rows ${shadow ? 'shadow-[0_8px_20px_var(--shadow)]' : ''} ${className}`}>
      {children}
    </div>
  );
}

/** A label-left / value-right row, 50–52 px tall. Pass onClick to make it a button. */
export function GroupRow({ label, value, onClick, chevron, children, muted = true }: {
  label: ReactNode; value?: ReactNode; onClick?: () => void; chevron?: boolean; children?: ReactNode; muted?: boolean;
}) {
  const inner = (
    <>
      <span className="text-[16px]">{label}</span>
      {children ?? (
        <span className={`tabular flex min-w-0 items-center gap-1.5 text-[15px] ${muted ? 'text-muted' : 'font-semibold'}`}>
          <span className="truncate">{value}</span>{chevron && <span className="shrink-0 text-muted"><ChevronIcon /></span>}
        </span>
      )}
    </>
  );
  const cls = 'ml-0 flex min-h-[52px] w-full items-center justify-between gap-3 px-4 text-left';
  return onClick ? <button type="button" onClick={onClick} className={cls}>{inner}</button> : <div className={cls}>{inner}</div>;
}

/** Label-over-input row (design CaptureS prompt rows). */
export function GroupField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-0.5 px-4 pt-2.5 pb-2">
      <span className="text-[12px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

export const bareInput = 'min-h-[30px] w-full border-0 bg-transparent p-0 text-[16px] text-text outline-none placeholder:text-muted';
