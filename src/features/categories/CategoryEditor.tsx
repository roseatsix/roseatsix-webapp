import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useCategories, useEntriesBetween, useNow } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { bareInput, Group, GroupRow } from '../../components/Group';
import { DragIcon, MinusIcon, PlusIcon } from '../../components/Icons';
import { PageSky, TopBar } from '../../components/TopBar';
import { newId } from '../../db/ops';
import { buildDayLog } from '../../domain/journal';
import { COLOUR_ROLES, isScale, type JournalCategory, type Prompt } from '../../domain/types';
import { fmtDur, fmtNumber, weekdayNames } from '../../i18n/format';
import { PickerPill } from '../capture/Pickers';

const ROW = 50;
const rise = (d: number) => ({ animation: `rise .6s cubic-bezier(.2,.8,.2,1) ${d}s both` });

/** "Mon–Fri" for a run of 3+ days, else "Mon, Wed". */
function daysLabel(days: number[], names: string[], none: string) {
  const s = [...days].sort();
  if (s.length === 0) return none;
  const run = s.length >= 3 && s.every((d, i) => i === 0 || d === s[i - 1] + 1);
  return run ? `${names[s[0]]}–${names[s[s.length - 1]]}` : s.map((d) => names[d]).join(', ');
}

/** Journal category editor (design CategoryS). */
export function CategoryEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const { t } = useTranslation();
  const { repo } = useReady();
  const navigate = useNavigate();
  const toast = useToast();
  const cats = useCategories();
  const now = useNow();
  const [cat, setCat] = useState<JournalCategory | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [editTimes, setEditTimes] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [drag, setDrag] = useState<{ id: string; start: number; dy: number } | null>(null);

  useEffect(() => {
    if (cat || !cats.loaded) return;
    if (isNew) setCat({ name: '', colour: 'accent', icon: '', prompts: [], promptSchedule: { everyMinutes: null, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] }, order: cats.list.length, archived: false });
    else if (id && cats.byId.has(id)) setCat(cats.byId.get(id)!.data);
  }, [cat, cats, id, isNew]);

  // This month's numbers for this category.
  const d = new Date(now);
  const monthEntries = useEntriesBetween(new Date(d.getFullYear(), d.getMonth(), 1).getTime(), now + 1);
  const stats = useMemo(() => {
    const byDay = new Map<string, typeof monthEntries>();
    for (const e of monthEntries) {
      const k = new Date(e.data.timestamp).toDateString();
      byDay.set(k, [...(byDay.get(k) ?? []), e]);
    }
    let minutes = 0, count = 0;
    for (const list of byDay.values()) {
      minutes += buildDayLog(list.map((e) => ({ id: e.id, entry: e.data }))).byCategory.find((c) => c.categoryId === id)?.minutes ?? 0;
      count += list.filter((e) => e.data.categoryId === id).length;
    }
    return { minutes, count };
  }, [monthEntries, id]);
  const listRef = useRef<HTMLDivElement>(null);

  if (!cat) return <TopBar fallback="/journal/categories" />;
  const set = (p: Partial<JournalCategory>) => setCat({ ...cat, ...p });
  const prompts = [...cat.prompts].sort((a, b) => a.order - b.order);
  const setPrompts = (list: Prompt[]) => set({ prompts: list.map((p, i) => ({ ...p, order: i })) });
  const move = (from: number, to: number) => {
    const list = [...prompts];
    const [p] = list.splice(from, 1);
    list.splice(Math.max(0, Math.min(list.length, to)), 0, p);
    setPrompts(list);
  };
  const addPrompt = () => {
    const p: Prompt = { id: newId(), question: '', order: prompts.length, kind: 'text' };
    setPrompts([...prompts, p]);
    setFocusId(p.id);
  };
  const names = weekdayNames('short');
  const sched = cat.promptSchedule;
  const name = cat.name.trim();

  const save = async () => {
    if (!name) return;
    const data: JournalCategory = { ...cat, name, icon: name.charAt(0).toUpperCase(), prompts: prompts.filter((p) => p.question.trim()).map((p, i) => ({ ...p, question: p.question.trim(), order: i })) };
    await repo.put<JournalCategory>('journalCategories', isNew ? newId() : id!, data);
    toast({ text: t('capture.saved') }, 2000);
    navigate('/journal/categories');
  };
  const archive = async () => {
    if (isNew) return;
    if (!cat.archived && !confirmArchive) return setConfirmArchive(true);
    await repo.put<JournalCategory>('journalCategories', id!, { ...cat, archived: !cat.archived });
    navigate('/journal/categories');
  };

  // Drag to reorder by the handle (pointer events work with touch and mouse).
  const dragTarget = (from: number, dy: number) => Math.max(0, Math.min(prompts.length - 1, from + Math.round(dy / ROW)));

  return (
    <div className="relative mx-auto flex w-full max-w-[640px] flex-col gap-3.5 lg:mx-0">
      <PageSky />
      <TopBar fallback="/journal/categories"
        center={<span className="text-[13px] font-bold text-muted">{t('category.title')}</span>}
        right={<button onClick={() => void save()} disabled={!name} className="flex h-11 items-center rounded-full bg-accent px-[18px] text-[14px] font-bold text-on disabled:opacity-45">{t('common.done')}</button>} />

      <div className="relative flex items-center gap-3 px-1">
        <span aria-hidden="true" className="flex size-[52px] shrink-0 items-center justify-center rounded-full text-[22px] font-extrabold text-on transition-colors duration-300" style={{ background: `var(--${cat.colour})` }}>
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <input value={cat.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('category.namePlaceholder')} aria-label={t('category.name')} autoFocus={isNew}
            className="w-full border-0 bg-transparent p-0 text-[28px] font-extrabold text-text outline-none placeholder:text-muted" />
          {!isNew && <p className="tabular m-0 mt-0.5 text-[13px] text-muted">{t('category.statsMonth', { entries: fmtNumber(stats.count), dur: fmtDur(t, stats.minutes) })}</p>}
        </div>
      </div>

      <section className="relative flex flex-col gap-2.5 rounded-[26px] border border-border bg-card px-4 py-3" style={rise(0.05)}>
        <h2 className="m-0 text-[15px] font-extrabold">{t('category.colour')}</h2>
        <div role="radiogroup" aria-label={t('category.colour')} className="flex flex-wrap gap-1">
          {COLOUR_ROLES.map((r) => (
            <button key={r} role="radio" aria-checked={cat.colour === r} aria-label={t(`category.colours.${r}`)} onClick={() => set({ colour: r })} className="flex size-11 items-center justify-center">
              <span className="size-9 rounded-full transition-shadow duration-300"
                style={{ background: `var(--${r})`, boxShadow: cat.colour === r ? `0 0 0 3px var(--card), 0 0 0 5px var(--${r})` : undefined }} />
            </button>
          ))}
        </div>
      </section>

      <section className="relative rounded-[26px] border border-border bg-card py-1.5 shadow-[0_8px_20px_var(--shadow)]" style={rise(0.12)}>
        <div className="flex items-baseline justify-between px-[18px] pt-2 pb-1">
          <h2 className="m-0 text-[17px] font-extrabold">{t('category.prompts')}</h2>
          <span className="text-[13px] text-muted">{t('category.promptsHint')}</span>
        </div>
        <div ref={listRef} className="relative">
          {prompts.map((p, i) => {
            const dragging = drag?.id === p.id;
            const target = drag ? dragTarget(prompts.findIndex((x) => x.id === drag.id), drag.dy) : -1;
            const from = drag ? prompts.findIndex((x) => x.id === drag.id) : -1;
            // Rows between the dragged row's old and new place slide out of the way.
            const shift = drag && !dragging ? (from < i && i <= target ? -ROW : target <= i && i < from ? ROW : 0) : 0;
            return (
              <div key={p.id} className={`flex h-[50px] items-center gap-2 pr-2 pl-2 ${dragging ? 'relative z-10 rounded-[16px] bg-card shadow-[0_8px_20px_var(--shadow)]' : 'transition-transform duration-200'}`}
                style={{ transform: `translateY(${dragging ? drag.dy : shift}px)` }}>
                <button aria-label={t('category.drag', { q: p.question })} className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ id: p.id, start: e.clientY, dy: 0 }); }}
                  onPointerMove={(e) => drag?.id === p.id && setDrag({ ...drag, dy: e.clientY - drag.start })}
                  onPointerUp={() => { if (drag) move(i, dragTarget(i, drag.dy)); setDrag(null); }}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); move(i, i - 1); }
                    if (e.key === 'ArrowDown' && i < prompts.length - 1) { e.preventDefault(); move(i, i + 1); }
                  }}>
                  <DragIcon />
                </button>
                <input className={`${bareInput} text-[15px]`} value={p.question} placeholder={t('category.promptPlaceholder')} aria-label={t('category.prompts')}
                  autoFocus={focusId === p.id}
                  onChange={(e) => setPrompts(prompts.map((x) => (x.id === p.id ? { ...x, question: e.target.value } : x)))} />
                <button aria-pressed={isScale(p)} aria-label={t('category.scaleToggle', { q: p.question })}
                  onClick={() => setPrompts(prompts.map((x) => (x.id === p.id ? { ...x, kind: isScale(x) ? 'text' : 'scale' } : x)))}
                  className="flex h-11 shrink-0 items-center">
                  <span className={`tabular rounded-[12px] px-2.5 py-1 text-[12px] font-extrabold transition-colors duration-300 ${isScale(p) ? 'bg-accent text-on' : 'bg-fill text-muted'}`}>{t('category.scale')}</span>
                </button>
                <button aria-label={t('category.removePrompt')} onClick={() => setPrompts(prompts.filter((x) => x.id !== p.id))} className="flex size-11 shrink-0 items-center justify-center">
                  <span className="flex size-[30px] items-center justify-center rounded-full bg-fill text-muted"><MinusIcon size={14} /></span>
                </button>
              </div>
            );
          })}
        </div>
        <button onClick={addPrompt} className="flex h-12 w-full items-center gap-2.5 px-[18px] text-[15px] font-bold text-accent">
          <span aria-hidden="true"><PlusIcon size={20} /></span>{t('category.addPrompt')}
        </button>
      </section>

      <Group style={rise(0.19)}>
        <GroupRow label={t('category.remind')}>
          <PickerPill muted text={sched.everyMinutes === null ? t('category.off') : t('category.everyH', { n: sched.everyMinutes / 60 })}>
            <select aria-label={t('category.remind')} value={String(sched.everyMinutes)} onChange={(e) => set({ promptSchedule: { ...sched, everyMinutes: e.target.value === 'null' ? null : Number(e.target.value) } })}>
              {[null, 60, 120, 180].map((m) => <option key={String(m)} value={String(m)}>{m === null ? t('category.off') : t('category.everyH', { n: m / 60 })}</option>)}
            </select>
          </PickerPill>
        </GroupRow>
        {sched.everyMinutes !== null && (
          <GroupRow label={t('category.between')} onClick={() => setEditTimes(!editTimes)}
            value={t('category.betweenValue', { from: sched.from, to: sched.to, days: daysLabel(sched.days, names, t('category.noDays')) })} chevron />
        )}
        {sched.everyMinutes !== null && editTimes && (
          <div className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <PickerPill text={sched.from}><input type="time" aria-label={t('event.start')} value={sched.from} onChange={(e) => set({ promptSchedule: { ...sched, from: e.target.value } })} /></PickerPill>
              <span className="text-muted">–</span>
              <PickerPill text={sched.to}><input type="time" aria-label={t('event.end')} value={sched.to} onChange={(e) => set({ promptSchedule: { ...sched, to: e.target.value } })} /></PickerPill>
            </div>
            <div role="group" aria-label={t('category.days')} className="grid grid-cols-7">
              {weekdayNames('narrow').map((dn, i) => {
                const on = sched.days.includes(i);
                return (
                  <button key={i} aria-pressed={on} onClick={() => set({ promptSchedule: { ...sched, days: on ? sched.days.filter((x) => x !== i) : [...sched.days, i].sort() } })} className="flex h-11 items-center justify-center">
                    <span className={`flex size-[34px] items-center justify-center rounded-full text-[13px] font-bold ${on ? 'bg-accent text-on' : 'bg-fill'}`}>{dn}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Group>
      {sched.everyMinutes !== null && <p className="relative m-0 -mt-1.5 px-4 text-[12px] text-muted">{t('category.reminderNote')}</p>}

      {!isNew && (
        <button onClick={() => void archive()} className={`relative min-h-11 self-center rounded-full px-5 text-[15px] font-bold ${cat.archived ? 'text-accent' : 'text-hol'}`}>
          {cat.archived ? t('category.unarchive') : confirmArchive ? t('category.confirmArchive') : t('category.archive')}
        </button>
      )}
    </div>
  );
}
