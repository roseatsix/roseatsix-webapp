import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useCategories, useEntriesBetween, useNow } from '../../app/data';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Segmented } from '../../components/Segmented';
import { Card, Pill, ScreenHeader, Stat } from '../../components/ui';
import { newId } from '../../db/ops';
import { buildDayLog } from '../../domain/journal';
import { COLOUR_ROLES, type ColourRole, type JournalCategory, type Prompt } from '../../domain/types';
import { fmtDur, fmtNumber, weekdayNames } from '../../i18n/format';
import { inputCls, labelCls } from '../capture/inputs';

const EVERY = [null, 60, 120, 180] as const;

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
  const [newPrompt, setNewPrompt] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (cat || !cats.loaded) return;
    if (isNew) {
      setCat({ name: '', colour: 'accent', icon: '', prompts: [], promptSchedule: { everyMinutes: null, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] }, order: cats.list.length, archived: false });
    } else if (id && cats.byId.has(id)) setCat(cats.byId.get(id)!.data);
  }, [cat, cats, id, isNew]);

  // This month's numbers for this category.
  const d = new Date(now);
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const monthEntries = useEntriesBetween(monthStart, now + 1);
  const stats = useMemo(() => {
    const byDay = new Map<string, typeof monthEntries>();
    for (const e of monthEntries) {
      const k = new Date(e.data.timestamp).toDateString();
      byDay.set(k, [...(byDay.get(k) ?? []), e]);
    }
    let minutes = 0, count = 0;
    for (const list of byDay.values()) {
      const log = buildDayLog(list.map((e) => ({ id: e.id, entry: e.data })));
      minutes += log.byCategory.find((c) => c.categoryId === id)?.minutes ?? 0;
      count += list.filter((e) => e.data.categoryId === id).length;
    }
    return { minutes, count };
  }, [monthEntries, id]);

  if (!cat) return <ScreenHeader back="/journal/categories" title={t('category.title')} />;
  const set = (p: Partial<JournalCategory>) => setCat({ ...cat, ...p });
  const prompts = [...cat.prompts].sort((a, b) => a.order - b.order);
  const setPrompts = (list: Prompt[]) => set({ prompts: list.map((p, i) => ({ ...p, order: i })) });
  const move = (i: number, dir: -1 | 1) => {
    const list = [...prompts];
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    setPrompts(list);
  };
  const addPrompt = () => {
    if (!newPrompt.trim()) return;
    setPrompts([...prompts, { id: newId(), question: newPrompt.trim(), order: prompts.length }]);
    setNewPrompt('');
  };
  const days = weekdayNames('narrow');
  const sched = cat.promptSchedule;

  const save = async () => {
    const pending = newPrompt.trim() ? [...prompts, { id: newId(), question: newPrompt.trim(), order: prompts.length }] : prompts;
    const data = { ...cat, name: cat.name.trim(), icon: (cat.icon.trim() || cat.name.trim().charAt(0)).toUpperCase().slice(0, 2), prompts: pending };
    await repo.put<JournalCategory>('journalCategories', isNew ? newId() : id!, data);
    toast({ text: t('capture.saved') }, 2000);
    navigate('/journal/categories');
  };
  const archive = async () => {
    if (isNew) return;
    if (!cat.archived && !confirmDel) return setConfirmDel(true);
    await repo.put<JournalCategory>('journalCategories', id!, { ...cat, archived: !cat.archived });
    navigate('/journal/categories');
  };

  return (
    <>
      <ScreenHeader back="/journal/categories" kicker={t('category.title')} title={cat.name || t('category.new')}
        right={<Pill onClick={() => void save()} disabled={!cat.name.trim()}>{t('common.save')}</Pill>} />
      {!isNew && (
        <Card large className="rise grid grid-cols-2 gap-3 p-4" style={{ '--i': 0 }}>
          <Stat value={fmtNumber(stats.count)} label={t('category.statEntries')} />
          <Stat value={fmtDur(t, stats.minutes)} label={t('category.statTime')} />
        </Card>
      )}
      <Card large className="rise flex flex-col gap-4 p-4" style={{ '--i': 1 }}>
        <div className="grid grid-cols-[1fr_88px] gap-3">
          <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('category.name')}</span>
            <input className={inputCls} value={cat.name} onChange={(e) => set({ name: e.target.value })} autoFocus={isNew} /></label>
          <label className="flex flex-col gap-1.5"><span className={labelCls}>{t('category.icon')}</span>
            <input className={`${inputCls} text-center`} maxLength={2} value={cat.icon} onChange={(e) => set({ icon: e.target.value })} /></label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>{t('category.colour')}</span>
          <div role="radiogroup" aria-label={t('category.colour')} className="flex flex-wrap gap-2">
            {COLOUR_ROLES.map((r: ColourRole) => (
              <button key={r} role="radio" aria-checked={cat.colour === r} aria-label={t(`category.colours.${r}`)} onClick={() => set({ colour: r })}
                className="flex size-11 items-center justify-center rounded-full">
                <span className={`size-8 rounded-full transition-transform duration-300 ${cat.colour === r ? 'scale-110 ring-[3px] ring-text ring-offset-2 ring-offset-card' : ''}`} style={{ background: `var(--${r})` }} />
              </button>
            ))}
          </div>
        </div>
      </Card>
      <Card large className="rise flex flex-col gap-2 p-4" style={{ '--i': 2 }}>
        <div className="flex items-baseline justify-between px-1">
          <h2 className="m-0 text-[16px] font-extrabold">{t('category.prompts')}</h2>
          <span className="text-[12px] text-muted">{t('category.promptsHint')}</span>
        </div>
        {prompts.map((p, i) => (
          <div key={p.id} className="flex items-center gap-1.5">
            <input className={inputCls} aria-label={t('category.prompts')} value={p.question} onChange={(e) => setPrompts(prompts.map((x) => (x.id === p.id ? { ...x, question: e.target.value } : x)))} />
            <button aria-label={t('category.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill disabled:opacity-35">↑</button>
            <button aria-label={t('category.moveDown')} disabled={i === prompts.length - 1} onClick={() => move(i, 1)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill disabled:opacity-35">↓</button>
            <button aria-label={t('category.removePrompt')} onClick={() => setPrompts(prompts.filter((x) => x.id !== p.id))} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-[20px] font-bold text-hol">−</button>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <input className={inputCls} value={newPrompt} onChange={(e) => setNewPrompt(e.target.value)} placeholder={t('category.promptPlaceholder')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPrompt(); } }} />
          <button aria-label={t('category.addPrompt')} onClick={addPrompt} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-[22px] font-bold text-on">+</button>
        </div>
      </Card>
      <Card large className="rise flex flex-col gap-3 p-4" style={{ '--i': 3 }}>
        <div className="flex items-baseline justify-between px-1">
          <h2 className="m-0 text-[16px] font-extrabold">{t('category.remind')}</h2>
          <span className="text-[12px] font-bold text-muted">{t('tasks.phase3')}</span>
        </div>
        <Segmented label={t('category.remind')} value={String(sched.everyMinutes)} onChange={(v) => set({ promptSchedule: { ...sched, everyMinutes: v === 'null' ? null : Number(v) } })}
          options={EVERY.map((m) => ({ value: String(m), label: m === null ? t('category.off') : t('category.everyH', { n: m / 60 }) }))} />
        {sched.everyMinutes !== null && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <input type="time" aria-label={t('event.start')} className={inputCls} value={sched.from} onChange={(e) => set({ promptSchedule: { ...sched, from: e.target.value } })} />
              <input type="time" aria-label={t('event.end')} className={inputCls} value={sched.to} onChange={(e) => set({ promptSchedule: { ...sched, to: e.target.value } })} />
            </div>
            <div role="group" aria-label={t('category.days')} className="grid grid-cols-7 gap-1.5">
              {days.map((dn, i) => {
                const on = sched.days.includes(i);
                return (
                  <button key={i} aria-pressed={on} onClick={() => set({ promptSchedule: { ...sched, days: on ? sched.days.filter((x) => x !== i) : [...sched.days, i].sort() } })}
                    className={`min-h-11 rounded-full text-[14px] font-bold ${on ? 'bg-accent text-on' : 'border border-border bg-card'}`}>{dn}</button>
                );
              })}
            </div>
          </>
        )}
        <span className="px-1 text-[12px] text-muted">{t('category.reminderNote')}</span>
      </Card>
      {!isNew && (
        <Pill variant={cat.archived ? 'soft' : 'danger'} onClick={() => void archive()}>
          {cat.archived ? t('category.unarchive') : confirmDel ? t('category.confirmArchive') : t('category.archive')}
        </Pill>
      )}
    </>
  );
}
