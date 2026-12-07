import type { JournalCategory } from '../../domain/types';
import type { LocalRecord } from '../../db/types';

export function CategoryChips({ cats, value, onChange, noneLabel, label }: {
  cats: LocalRecord<JournalCategory>[]; value: string | null; onChange: (id: string | null) => void; noneLabel?: string; label: string;
}) {
  const chip = (on: boolean) => `flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] ${on ? 'border-transparent bg-accent font-bold text-on' : 'border-border bg-card font-semibold'}`;
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {noneLabel && (
        <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={chip(value === null)}>{noneLabel}</button>
      )}
      {cats.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)} className={chip(value === c.id)}>
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: value === c.id ? 'var(--on)' : `var(--${c.data.colour})` }} />
          {c.data.name}
        </button>
      ))}
    </div>
  );
}
