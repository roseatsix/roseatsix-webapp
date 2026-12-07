import type { ReactNode } from 'react';
import type { JournalCategory } from '../../domain/types';
import type { LocalRecord } from '../../db/types';

/**
 * A value pill (design CaptureS "Now · 11:52") with a native picker laid invisibly over it,
 * so tapping opens the iOS / Android date, time or list picker.
 */
export function PickerPill({ text, children, muted }: { text: ReactNode; children: ReactNode; muted?: boolean }) {
  return (
    <span className={`tabular relative flex min-h-11 items-center ${muted ? 'text-[15px] text-muted' : ''}`}>
      <span className={muted ? '' : 'rounded-[14px] bg-fill px-3 py-1.5 text-[15px]'}>{text}</span>
      <span className="absolute inset-0 [&>*]:absolute [&>*]:inset-0 [&>*]:h-full [&>*]:w-full [&>*]:cursor-pointer [&>*]:opacity-0">{children}</span>
    </span>
  );
}

/** Category chips, 36 px, wrapping (design CaptureS). */
export function CategoryChips({ cats, value, onChange, noneLabel, label }: {
  cats: LocalRecord<JournalCategory>[]; value: string | null; onChange: (id: string | null) => void; noneLabel?: string; label: string;
}) {
  const chip = (on: boolean) => `flex h-9 items-center rounded-[18px] px-4 text-[14px] ${on ? 'bg-accent font-semibold text-on' : 'border border-border bg-card text-text'}`;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-2 px-1">
      {cats.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)} className="flex min-h-11 items-center">
          <span className={chip(value === c.id)}>{c.data.name}</span>
        </button>
      ))}
      {noneLabel && (
        <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className="flex min-h-11 items-center">
          <span className={chip(value === null)}>{noneLabel}</span>
        </button>
      )}
    </div>
  );
}

/** Mood 1–5: 34 px circles inside 44 px targets (design CaptureS). */
export function MoodPicker<V extends number>({ value, onChange, label, values }: { value: V | null; onChange: (v: V | null) => void; label: (n: V) => string; values: V[] }) {
  return (
    <span className="flex">
      {values.map((m) => (
        <button key={m} type="button" aria-pressed={value === m} aria-label={label(m)} onClick={() => onChange(value === m ? null : m)} className="flex size-11 items-center justify-center">
          <span className={`tabular flex size-[34px] items-center justify-center rounded-full text-[14px] ${value === m ? 'bg-accent font-bold text-on' : 'bg-fill text-text'}`}>{m}</span>
        </button>
      ))}
    </span>
  );
}
