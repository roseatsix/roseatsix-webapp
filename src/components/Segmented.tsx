export interface SegOption<V extends string> {
  value: V;
  label: string;
  disabled?: boolean;
}

/**
 * Segmented control with a sliding accent pill (design CaptureS / JournalS).
 * `surface="fill"` sits on the page (capture sheet); `surface="card"` is the bordered card version.
 */
export function Segmented<V extends string>({ options, value, onChange, label, className = '', surface = 'fill', size = 'md' }: {
  options: SegOption<V>[];
  value: V;
  onChange: (v: V) => void;
  label: string;
  className?: string;
  surface?: 'fill' | 'card';
  size?: 'sm' | 'md';
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  return (
    <div role="group" aria-label={label}
      className={`relative grid rounded-[20px] p-[3px] ${surface === 'card' ? 'border border-border bg-card' : 'bg-fill'} ${className}`}
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      <span aria-hidden="true" className="absolute top-[3px] bottom-[3px] left-[3px] rounded-[17px] bg-accent shadow-[0_4px_10px_var(--shadow)] transition-transform duration-[350ms] ease-[cubic-bezier(.3,1.3,.5,1)]"
        style={{ width: `calc((100% - 6px) / ${n})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={o.disabled} onClick={() => onChange(o.value)}
            className={`relative z-[1] flex min-h-11 items-center justify-center rounded-[17px] px-1 transition-colors duration-300 disabled:opacity-45 ${size === 'sm' ? 'text-[13px]' : 'text-[14px]'} ${on ? 'font-extrabold text-on' : 'font-semibold text-text'}`}>
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
