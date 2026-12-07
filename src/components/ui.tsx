import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BackIcon } from './Icons';

/** Pass `rise` + `style={{ '--i': n }}` to rise in as the n-th card. */
export function Card({ children, className = '', large, style }: { children: ReactNode; className?: string; large?: boolean; style?: CSSProperties | Record<string, string | number> }) {
  return (
    <section style={style as CSSProperties} className={`border border-border bg-card shadow-card ${large ? 'rounded-card-lg' : 'rounded-card'} ${className}`}>
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost' | 'danger' };
export function Pill({ variant = 'primary', className = '', ...p }: BtnProps) {
  const v = {
    primary: 'bg-accent text-on font-bold',
    soft: 'bg-fill text-text font-semibold',
    ghost: 'bg-transparent text-accent font-bold',
    danger: 'bg-fill text-hol font-bold'
  }[variant];
  return (
    <button
      {...p}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] transition-opacity disabled:opacity-45 ${v} ${className}`}
    />
  );
}

export function Field({ label, error, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-1 text-[13px] font-bold text-muted">{label}</span>
      <input {...p} className="min-h-12 rounded-[18px] border border-border bg-fill px-4 text-[16px] outline-none focus:border-accent" />
      {(error || hint) && <span className={`px-1 text-[13px] ${error ? 'font-bold text-hol' : 'text-muted'}`}>{error || hint}</span>}
    </label>
  );
}

export function ScreenHeader({ title, kicker, back, right }: { title: string; kicker?: string; back?: string; right?: ReactNode }) {
  const { t } = useTranslation();
  // The back button is a sibling of the header (not inside it) so `sticky` keeps it on screen
  // for the whole page: a sticky element only sticks within its parent.
  return (
    <>
      {back && (
        <Link to={back} aria-label={t('common.back')}
          className="sticky top-[max(12px,env(safe-area-inset-top))] z-20 flex size-11 shrink-0 items-center justify-center self-start rounded-full border border-border bg-card shadow-card lg:hidden">
          <BackIcon />
        </Link>
      )}
      <div className="flex items-end justify-between gap-4 px-1">
        <div>
          {kicker && <p className="m-0 text-[13px] font-bold tracking-[0.06em] text-muted uppercase">{kicker}</p>}
          <h1 className="m-0 mt-0.5 text-[32px] font-extrabold tracking-[-0.3px] lg:text-[34px]">{title}</h1>
        </div>
        {right}
      </div>
    </>
  );
}

/** A labelled number, for stats rows. */
export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'warn' }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className={`tabular truncate text-[22px] font-extrabold ${tone === 'warn' ? 'text-hol' : ''}`}>{value}</span>
      <span className="truncate text-[12px] font-bold text-muted">{label}</span>
    </div>
  );
}

export function Row({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex min-h-[54px] items-center justify-between gap-3 border-b border-line px-4 last:border-b-0 ${className}`}>{children}</div>;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="flex h-11 w-[51px] shrink-0 items-center">
      <span className={`flex h-[31px] w-full items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-accent' : 'justify-start bg-fill'}`}>
        <span className="size-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)]" />
      </span>
    </button>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <div className="pt-safe mx-auto flex min-h-dvh w-full max-w-[440px] flex-col gap-4 px-4 pb-10">{children}</div>;
}
