import type React from 'react';

export interface SegOption<V extends string> {
  value: V;
  label: string;
  disabled?: boolean;
  badge?: string;
}

/** Segmented control with a sliding pill (design: transform-only animation). */
export function Segmented<V extends string>({ options, value, onChange, label, className = '' }: {
  options: SegOption<V>[];
  value: V;
  onChange: (v: V) => void;
  label: string;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="group" aria-label={label} className={`relative grid rounded-full border border-border bg-fill p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span aria-hidden="true" className="absolute top-1 bottom-1 left-1 rounded-full bg-card shadow-card transition-transform duration-[350ms] ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${idx * 100}%)` } as React.CSSProperties} />
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onChange(o.value)}
          className={`relative z-[1] flex min-h-10 items-center justify-center gap-1 rounded-full px-2 text-[14px] disabled:opacity-45 ${o.value === value ? 'font-extrabold text-accent' : 'font-semibold text-text'}`}>
          {o.label}
          {o.badge && <span className="text-[10px] font-bold text-muted">{o.badge}</span>}
        </button>
      ))}
    </div>
  );
}
