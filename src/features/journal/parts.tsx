import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus, Search } from 'lucide-react';
import { useAllEntries, useTasks, type Category } from '../../app/data';
import { Chip, ChipRow } from '../../components/ui';
import { allTags, normalizeTag } from '../../domain/tags';
import { isDone } from '../../domain/tasks';
import { fmtDay, fmtDur, fmtNumber, fmtTime } from '../../i18n/format';
import type { InputDef } from '../../domain/types';
import type { TFunction } from 'i18next';

/** Category chips with colour dots (log forms). */
export function CategoryChips({ cats, value, onChange, wrap }: { cats: Category[]; value: string | null; onChange: (id: string) => void; wrap?: boolean }) {
  return (
    <ChipRow wrap={wrap}>
      {cats.map((c) => (
        <Chip key={c.id} on={value === c.id} dot={c.data.colour} onClick={() => onChange(c.id)}>{c.data.name}</Chip>
      ))}
    </ChipRow>
  );
}

/** Rating 1–5: five equal buttons; the selected one has an ink background. Tap again to clear. */
export function RatingButtons({ value, onChange, label, large }: { value: number | undefined; onChange: (v: number | undefined) => void; label: string; large?: boolean }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${label} ${n}`} onClick={() => onChange(value === n ? undefined : n)}
          className={`tnum flex-1 rounded-2xl border-0 font-extrabold ${value === n ? 'bg-ink text-(--sf)' : large ? 'bg-(--sf) text-ink' : 'bg-bg text-ink'} ${large ? 'h-[52px] text-[20px]' : 'min-h-12 text-[17px]'}`}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** Tag picker: existing tags as chips (most used first) plus a field for a new one. */
export function TagPicker({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const { t } = useTranslation();
  const entries = useAllEntries();
  const tasks = useTasks();
  const [text, setText] = useState('');
  const known = useMemo(() => allTags([...entries.map((e) => e.data), ...tasks.map((x) => x.data)]).map((x) => x.tag), [entries, tasks]);
  const all = [...new Set([...value, ...known])];
  const toggle = (tag: string) => onChange(value.includes(tag) ? value.filter((x) => x !== tag) : [...value, tag]);
  const add = () => {
    const tag = normalizeTag(text);
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setText('');
  };
  return (
    <div className="flex flex-col gap-3.5">
      <form className="flex h-[58px] items-center gap-3 rounded-[20px] bg-(--in) pr-2 pl-4 text-mut" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Search size={22} />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('tags.newPlaceholder')} aria-label={t('tags.new')}
          className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-ink outline-none" />
        <button type="submit" aria-label={t('common.add')} disabled={!normalizeTag(text)} className="flex size-11 items-center justify-center rounded-full border-0 bg-acc text-onacc disabled:opacity-40"><Plus size={20} /></button>
      </form>
      <ChipRow wrap>
        {all.filter((x) => !text || x.includes(normalizeTag(text))).map((tag) => (
          <Chip key={tag} on={value.includes(tag)} onClick={() => toggle(tag)}>{tag}</Chip>
        ))}
      </ChipRow>
    </div>
  );
}

/** Pick one open task (or none) to link. */
export function TaskPickList({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useTranslation();
  const tasks = useTasks();
  const now = Date.now();
  const list = tasks.filter((r) => !isDone(r.data) || r.id === value).sort((a, b) => (a.data.dueAt ?? Infinity) - (b.data.dueAt ?? Infinity));
  return (
    <div className="flex flex-col">
      {list.length === 0 && <div className="py-6 text-center text-[15px] font-bold text-mut">{t('tasks.empty')}</div>}
      {list.map((r) => (
        <button key={r.id} type="button" onClick={() => onChange(value === r.id ? null : r.id)}
          className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0">
          <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${value === r.id ? 'bg-acc text-onacc' : 'border-2 border-solid border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'}`}>
            {value === r.id && <Check size={16} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold">{r.data.title}</span>
            {r.data.dueAt !== null && (
              <span className="tnum block text-[13px] text-mut">{r.data.allDay ? fmtDay(t, r.data.dueAt, now) : `${fmtDay(t, r.data.dueAt, now)} ${fmtTime(r.data.dueAt)}`}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

type InputValue = number | string | boolean | undefined;
const box = (large?: boolean) => `${large ? 'bg-(--sf)' : 'bg-bg'} h-12 rounded-2xl border-0 px-4 text-[17px] font-semibold text-ink outline-none`;
const parseNum = (s: string) => {
  const n = Number(s.trim().replace(/\s/g, '').replace(',', '.'));
  return s.trim() && Number.isFinite(n) ? n : undefined;
};

/** Number field that keeps what's typed ("1," while typing) and reports the number. */
function NumberBox({ value, onChange, label, large, suffix, className = '' }: { value: number | undefined; onChange: (v: number | undefined) => void; label: string; large?: boolean; suffix?: string; className?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value).replace('.', ','));
  useEffect(() => {
    if (parseNum(text) !== value) setText(value === undefined ? '' : String(value).replace('.', ','));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <label className={`${box(large)} flex min-w-0 items-center gap-2 ${className}`}>
      <input inputMode="decimal" value={text} aria-label={label} placeholder="0"
        onChange={(e) => { setText(e.target.value); onChange(parseNum(e.target.value)); }}
        className="tnum min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] font-semibold text-ink outline-none" />
      {suffix && <span className="shrink-0 text-[15px] font-bold text-mut">{suffix}</span>}
    </label>
  );
}

/** The control for one input in the log forms (all types). Tap a selected button or chip again to clear it. */
export function InputControl({ input, value, onChange, large }: { input: InputDef; value: InputValue; onChange: (v: InputValue) => void; large?: boolean }) {
  const { t } = useTranslation();
  const pick = (on: boolean) => `${on ? 'bg-ink text-(--sf)' : large ? 'bg-(--sf) text-ink' : 'bg-bg text-ink'} ${large ? 'h-[52px] text-[18px]' : 'min-h-12 text-[17px]'} flex-1 rounded-2xl border-0 font-extrabold`;
  switch (input.type) {
    case 'rating':
      return <RatingButtons large={large} label={input.label} value={value as number | undefined} onChange={onChange} />;
    case 'number':
      return <NumberBox large={large} label={input.label} suffix={input.unit} value={value as number | undefined} onChange={onChange} />;
    case 'yesno':
      return (
        <div className="flex gap-2" role="radiogroup" aria-label={input.label}>
          {[true, false].map((b) => (
            <button key={String(b)} type="button" role="radio" aria-checked={value === b} onClick={() => onChange(value === b ? undefined : b)} className={pick(value === b)}>
              {t(b ? 'inputs.yes' : 'inputs.no')}
            </button>
          ))}
        </div>
      );
    case 'choice':
      return (
        <ChipRow wrap>
          {(input.options ?? []).map((o) => <Chip key={o} on={value === o} onClick={() => onChange(value === o ? undefined : o)}>{o}</Chip>)}
        </ChipRow>
      );
    case 'duration': {
      const m = typeof value === 'number' ? value : undefined;
      const h = m === undefined ? undefined : Math.floor(m / 60);
      const r = m === undefined ? undefined : m % 60;
      const set = (hh: number | undefined, mm: number | undefined) => onChange(hh === undefined && mm === undefined ? undefined : Math.round((hh ?? 0) * 60 + (mm ?? 0)));
      return (
        <div className="flex gap-2">
          <NumberBox className="flex-1" large={large} label={`${input.label} ${t('inputs.hoursUnit')}`} suffix={t('inputs.hoursUnit')} value={h || undefined} onChange={(v) => set(v, r)} />
          <NumberBox className="flex-1" large={large} label={`${input.label} ${t('inputs.minutesUnit')}`} suffix={t('inputs.minutesUnit')} value={r || undefined} onChange={(v) => set(h, v)} />
        </div>
      );
    }
    case 'text':
      return <input value={(value as string | undefined) ?? ''} aria-label={input.label} onChange={(e) => onChange(e.target.value || undefined)} className={`${box(large)} w-full`} />;
  }
}

/** A stored value as text: "12.000 steps", "Yes", "1 h 30 min". */
export function inputText(t: TFunction, input: InputDef, v: number | string | boolean): string {
  if (input.type === 'yesno') return t(v ? 'inputs.yes' : 'inputs.no');
  if (input.type === 'duration' && typeof v === 'number') return fmtDur(t, v);
  if (input.type === 'number' && typeof v === 'number') return [fmtNumber(v), input.unit].filter(Boolean).join(' ');
  return String(v);
}
