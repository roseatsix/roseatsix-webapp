import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHabits, useNow } from '../../app/data';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { bareInput } from '../../components/Group';
import { MinusIcon, PlusIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { PageSky, TopBar } from '../../components/TopBar';
import { newId } from '../../db/ops';
import { addDays, dayKey, startOfDay } from '../../domain/dates';
import { habitsProgress, isDone, streak, type Habit } from '../../domain/habits';
import { fmtDate, fmtNumber } from '../../i18n/format';

const card = 'rounded-[26px] border border-border bg-card shadow-[0_6px_18px_var(--shadow)]';

/** Manage habits: name, daily or weekly, streak and the last 7 days (no mockup; CategoryS style). */
export function HabitsScreen() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const { settings } = useSettings();
  const now = useNow();
  const habits = useHabits();
  const ws = settings.weekStart;
  const [name, setName] = useState('');
  const [freq, setFreq] = useState<Habit['frequency']>('daily');
  const [confirm, setConfirm] = useState<string | null>(null);
  const p = habitsProgress(habits.map((h) => h.data), now, ws);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now), i - 6));

  const add = async () => {
    const n = name.trim();
    if (!n) return;
    const order = habits.reduce((m, h) => Math.max(m, h.data.order + 1), 0);
    await repo.put<Habit>('habits', newId(), { name: n, frequency: freq, checkins: [], order, archived: false });
    setName('');
  };
  const save = (id: string, h: Habit, patch: Partial<Habit>) => void repo.put<Habit>('habits', id, { ...h, ...patch });
  const remove = async (id: string, h: Habit) => {
    if (confirm !== id) return setConfirm(id);
    setConfirm(null);
    await repo.put<Habit>('habits', id, { ...h, archived: true });
  };

  return (
    <>
      <PageSky />
      <TopBar fallback="/" center={<span className="text-[17px] font-extrabold">{t('habits.title')}</span>} />
      <div className="relative px-1">
        <p className="tabular m-0 text-[13px] font-extrabold tracking-[0.08em] text-accent uppercase">{t('habits.kicker', { done: fmtNumber(p.done), total: fmtNumber(p.total) })}</p>
        <h1 className="m-0 text-[32px] leading-[1.05] font-extrabold tracking-[-0.6px]">{t('habits.title')}</h1>
      </div>

      {habits.length === 0 && <p className="relative m-0 px-1 text-[15px] text-muted">{t('habits.empty')}</p>}
      <div className="relative flex flex-col gap-3 lg:grid lg:grid-cols-2">
        {habits.map((h) => {
          const s = streak(h.data, now, ws);
          const done = new Set(h.data.checkins);
          return (
            <section key={h.id} className={`${card} flex flex-col gap-2 px-4 py-3`}>
              <div className="flex items-center gap-2">
                <input aria-label={t('habits.name')} defaultValue={h.data.name} className={`${bareInput} min-w-0 flex-1 text-[17px] font-extrabold`}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== h.data.name && save(h.id, h.data, { name: e.target.value.trim() })} />
                <button aria-label={t('habits.remove', { name: h.data.name })} onClick={() => void remove(h.id, h.data)} className="flex size-11 shrink-0 items-center justify-center">
                  <span className={`flex size-[30px] items-center justify-center rounded-full ${confirm === h.id ? 'bg-hol text-on' : 'bg-fill text-hol'}`}><MinusIcon /></span>
                </button>
              </div>
              {confirm === h.id && <p className="m-0 -mt-1 text-[13px] font-bold text-hol">{t('habits.confirmRemove')}</p>}
              <div className="flex items-center justify-between gap-3">
                <span className="tabular text-[22px] font-extrabold">{t(h.data.frequency === 'daily' ? 'habits.streakDays' : 'habits.streakWeeks', { count: s })}</span>
                <Segmented size="sm" surface="fill" label={t('habits.frequency')} value={h.data.frequency} className="w-[170px] shrink-0"
                  onChange={(v) => save(h.id, h.data, { frequency: v as Habit['frequency'] })}
                  options={[{ value: 'daily', label: t('habits.daily') }, { value: 'weekly', label: t('habits.weekly') }]} />
              </div>
              <div role="list" aria-label={t('habits.last7')} className="grid grid-cols-7 gap-1">
                {last7.map((d) => {
                  const k = dayKey(d);
                  const on = done.has(k);
                  return (
                    <span role="listitem" key={k} aria-label={`${fmtDate(d, { weekday: 'long' })}${on ? `, ${t('habits.checked')}` : ''}`} className="flex flex-col items-center gap-1">
                      <span aria-hidden="true" className="text-[11px] font-bold text-muted">{fmtDate(d, { weekday: 'narrow' })}</span>
                      <span aria-hidden="true" className={`size-[22px] rounded-full ${on ? 'bg-accent' : 'bg-fill'} ${k === dayKey(now) ? 'ring-2 ring-accent/40' : ''}`} />
                    </span>
                  );
                })}
              </div>
              <span className="sr-only">{isDone(h.data, now, ws) ? t('habits.done', { name: h.data.name }) : ''}</span>
            </section>
          );
        })}
      </div>

      <section className={`${card} relative flex flex-col gap-2 px-4 py-3`}>
        <input aria-label={t('habits.name')} placeholder={t('habits.placeholder')} value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()} className={`${bareInput} text-[17px]`} />
        <div className="flex items-center justify-between gap-3">
          <Segmented size="sm" surface="fill" label={t('habits.frequency')} value={freq} className="w-[170px]" onChange={(v) => setFreq(v as Habit['frequency'])}
            options={[{ value: 'daily', label: t('habits.daily') }, { value: 'weekly', label: t('habits.weekly') }]} />
          <button onClick={() => void add()} disabled={!name.trim()} className="flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-[15px] font-bold text-on disabled:opacity-45">
            <PlusIcon size={18} />{t('habits.add')}
          </button>
        </div>
      </section>
    </>
  );
}
