import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import { ChevronRight, type LucideProps } from 'lucide-react';
import { Link } from 'react-router';

/**
 * Building blocks from the design mockups (design/mockups/*.dc.html). Colours:
 * --sf is the sheet surface, --in an inner card on it (phone: card/bg, desktop: bg/card).
 */

export type Icon = ComponentType<LucideProps>;

/** Section title (21 / 800) with an optional muted value and a right-hand action. */
export function SectionTitle({ title, value, action, first, className = '' }: { title: ReactNode; value?: ReactNode; action?: ReactNode; first?: boolean; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${first ? '' : 'mt-[28px]'} mb-1.5 ${className}`}>
      <h2 className="m-0 min-w-0 text-[21px] font-extrabold tracking-[-0.02em]">{title}</h2>
      {value !== undefined && <span className="tnum text-[15px] font-bold text-mut">{value}</span>}
      <span className="flex-1" />
      {action}
    </div>
  );
}

/** Accent text link with a chevron (e.g. "Tasks ›" next to "Next up"). */
/** Poppy: the colour for the i-th item of a list (index mod 4); other themes ignore it. */
export const tone = (i: number) => `tone-${i % 4}`;

export function MoreLink({ to, children, onClick }: { to?: string; children: ReactNode; onClick?: () => void }) {
  const cls = 'more-l -my-1.5 -mr-2 inline-flex h-11 items-center gap-0.5 rounded-full pr-2 pl-3.5 text-[15px] font-extrabold text-acc no-underline';
  const inner = (
    <>
      {children}
      <ChevronRight size={20} />
    </>
  );
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={`${cls} border-0 bg-transparent`}>{inner}</button>;
}

/** Inner card that groups rows (radius 26, padding 6 18). */
export function Group({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`grp rounded-[26px] bg-(--in) px-[18px] py-1.5 [&>*:last-child]:border-b-0 ${className}`}>{children}</section>;
}

interface RowProps {
  icon?: Icon;
  /** A 10 px colour dot instead of an icon. */
  dot?: string;
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  valueTone?: 'mut' | 'bad' | 'ink' | 'acc';
  chevron?: boolean;
  right?: ReactNode;
  to?: string;
  onClick?: () => void;
  tall?: boolean;
  disabled?: boolean;
  className?: string;
  label?: string;
}

/** List row: leading icon (accent, 22), title 16/600, optional sub 13 muted, value 15/700, chevron. */
export function Row({ icon: I, dot, lead, title, sub, value, valueTone = 'ink', chevron, right, to, onClick, tall = true, disabled, className = '', label }: RowProps) {
  const tone = { mut: 'text-mut', bad: 'text-bad', ink: 'text-ink', acc: 'text-acc' }[valueTone];
  const main = (
    <>
      {lead}
      {I && (
        <span className="flex w-[26px] shrink-0 justify-center text-acc">
          <I size={22} />
        </span>
      )}
      {dot && <span className="size-2.5 shrink-0 rounded-full" style={{ background: dot }} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        {sub !== undefined && sub !== null && sub !== '' && <span className="tnum mt-px block truncate text-[13px] text-mut">{sub}</span>}
      </span>
      {value !== undefined && <span className={`tnum shrink-0 text-[15px] font-bold whitespace-nowrap ${tone}`}>{value}</span>}
    </>
  );
  const body = (
    <>
      {main}
      {right}
      {chevron && <ChevronRight size={20} className="shrink-0 text-mut" />}
    </>
  );
  const cls = `flex w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink no-underline ${tall ? 'min-h-16' : 'min-h-[60px]'} ${disabled ? 'later' : ''} ${className}`;
  // A control on the right (a switch) sits beside the tappable part, never inside it.
  if (right && (to || onClick) && !disabled) {
    const inner = 'flex min-w-0 flex-1 items-center gap-3.5 self-stretch border-0 bg-transparent p-0 text-left text-ink no-underline';
    return (
      <div className={cls}>
        {to ? <Link to={to} className={inner} aria-label={label}>{main}</Link> : <button type="button" onClick={onClick} className={inner} aria-label={label}>{main}</button>}
        {right}
        {chevron && <ChevronRight size={20} className="shrink-0 text-mut" />}
      </div>
    );
  }
  if (to && !disabled) return <Link to={to} className={cls} aria-label={label}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} disabled={disabled} className={cls} aria-label={label}>{body}</button>;
  return <div className={cls} aria-label={label}>{body}</div>;
}

/** Pill chip (46 high). `on` = ink background. */
export function Chip({ on, children, onClick, dot, icon: I, small, disabled, className = '' }: { on?: boolean; children: ReactNode; onClick?: () => void; dot?: string; icon?: Icon; small?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} disabled={disabled}
      className={`chp ${on ? 'on' : ''} ${disabled ? 'later' : ''} inline-flex shrink-0 items-center gap-2 rounded-full border-0 text-[15px] font-bold whitespace-nowrap ${small ? 'min-h-10 px-4' : 'min-h-[46px] px-5'} ${className}`}>
      {dot && <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: dot }} />}
      {I && <I size={18} />}
      {children}
    </button>
  );
}

/** Horizontally scrolling chip row that bleeds to the sheet edges on phone. */
export function ChipRow({ children, wrap, className = '' }: { children: ReactNode; wrap?: boolean; className?: string }) {
  return wrap ? (
    <div className={`chips flex flex-wrap gap-2 ${className}`}>{children}</div>
  ) : (
    <div className={`chips no-scrollbar -mx-[22px] flex gap-2 overflow-x-auto px-[22px] lg:mx-0 lg:px-0 ${className}`}>{children}</div>
  );
}

/** Segmented switch (accent pill on the selected option). */
export function Segmented<T extends string>({ value, options, onChange, className = '', label }: { value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void; className?: string; label?: string }) {
  return (
    <div role="tablist" aria-label={label} className={`flex rounded-full bg-(--in) p-1 ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} disabled={o.disabled} onClick={() => onChange(o.value)}
          className={`sg ${value === o.value ? 'on' : ''} ${o.disabled ? 'later' : ''} min-h-[46px] flex-1 rounded-full border-0 px-2 text-[15px] font-bold`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'danger'; icon?: Icon; size?: 'md' | 'lg'; full?: boolean; to?: string };
/** Pill button: primary (accent), soft (inner card), danger (red tint). 52 high, 56 for large. */
export function Button({ variant = 'primary', icon: I, size = 'md', full, className = '', children, to, ...p }: BtnProps) {
  const v = {
    primary: 'btn-p bg-acc text-onacc',
    soft: 'bg-(--in) text-ink',
    danger: 'bg-[color-mix(in_srgb,var(--bad)_12%,var(--card))] text-bad'
  }[variant];
  const cls = `inline-flex items-center justify-center gap-2 rounded-full border-0 px-6 font-bold no-underline disabled:opacity-40 ${size === 'lg' ? 'h-14 text-[16px] font-extrabold' : 'h-[52px] text-[16px]'} ${full ? 'w-full' : ''} ${v} ${className}`;
  if (to)
    return (
      <Link to={to} className={cls}>
        {I && <I size={20} />}
        {children}
      </Link>
    );
  return (
    <button type="button" {...p} className={cls}>
      {I && <I size={20} />}
      {children}
    </button>
  );
}

/** Round 46 px icon button for bars. */
export function IconButton({ icon: I, label, onClick, to, size = 24, className = '' }: { icon: Icon; label: string; onClick?: () => void; to?: string; size?: number; className?: string }) {
  const cls = `flex size-[46px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 text-ink ${className}`;
  return to ? (
    <Link to={to} aria-label={label} className={cls}><I size={size} /></Link>
  ) : (
    <button type="button" aria-label={label} onClick={onClick} className={cls}><I size={size} /></button>
  );
}

/** On/off switch (54 × 32, accent when on). */
export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`flex h-11 w-[54px] shrink-0 items-center border-0 bg-transparent p-0 ${disabled ? 'later' : ''}`}>
      <span className={`relative inline-block h-8 w-[54px] rounded-full transition-colors ${on ? 'bg-acc' : 'bg-ln'}`}>
        <span className={`absolute top-[3px] size-[26px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.2)] transition-[left] ${on ? 'left-[25px]' : 'left-[3px]'}`} />
      </span>
    </button>
  );
}

/** Labelled field card (J01): label 13/700 muted over the value or input. */
export function FieldCard({ label, icon: I, children, right, tall, className = '' }: { label: string; icon?: Icon; children: ReactNode; right?: ReactNode; tall?: boolean; className?: string }) {
  return (
    <label className={`flex gap-3 rounded-[22px] bg-(--in) px-[18px] ${tall ? 'min-h-28 items-start py-4' : 'min-h-16 items-center py-2.5'} ${className}`}>
      {I && <span className="flex text-mut"><I size={22} /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-mut">{label}</span>
        <span className="mt-0.5 block text-[17px] leading-[1.35] font-semibold">{children}</span>
      </span>
      {right}
    </label>
  );
}

/** Plain text input styled for a FieldCard. */
export const fieldInput = 'w-full border-0 bg-transparent p-0 text-[17px] font-semibold text-ink outline-none placeholder:font-medium';

/** Labelled input box (Setup, Lock, passphrase): 58 high, radius 20. */
export function InputBox({ icon: I, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { icon?: Icon }) {
  return (
    <label className="flex h-[58px] items-center gap-3 rounded-[20px] bg-(--in) px-4 text-mut">
      {I && <I size={22} />}
      <input {...p} className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-ink outline-none" />
    </label>
  );
}

/** Small muted label above a control group (13 / 700). */
export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[13px] font-bold text-mut">{children}</div>;
}

/** Big statistic (36 / 800) with a label under it. */
export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'bad' | 'ok' }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className={`tnum truncate text-[28px] font-extrabold tracking-[-0.03em] ${tone === 'bad' ? 'text-bad' : tone === 'ok' ? 'text-ok' : ''}`}>{value}</span>
      <span className="truncate text-[13px] font-bold text-mut">{label}</span>
    </div>
  );
}

/** Empty state: big muted icon, a label, one action. */
export function Empty({ icon: I, title, action }: { icon: Icon; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3.5 px-4 py-14 text-center">
      <span className="flex size-[88px] items-center justify-center rounded-full bg-(--in) text-mut"><I size={44} /></span>
      <div className="text-[19px] font-extrabold">{title}</div>
      {action}
    </div>
  );
}

/** Round icon tile (44, radius 15) used for "This device" style rows. */
export function IconTile({ icon: I, size = 44 }: { icon: Icon; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-[15px] bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc" style={{ width: size, height: size }}>
      <I size={22} />
    </span>
  );
}
