import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buddyReact } from '../../app/buddyBus';
import { useHabits, useNow } from '../../app/data';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { habitsProgress, isDone, toggle, type Habit } from '../../domain/habits';
import { fmtNumber } from '../../i18n/format';

/** Today's habits as pills (design Main): tap to check for today (or this week). */
export function HabitsCard({ desktop, style }: { desktop?: boolean; style?: React.CSSProperties }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const { settings } = useSettings();
  const now = useNow();
  const habits = useHabits();
  const ws = settings.weekStart;
  const p = habitsProgress(habits.map((h) => h.data), now, ws);

  const tap = async (id: string, h: Habit) => {
    const next = toggle(h, now, ws);
    await repo.put<Habit>('habits', id, next);
    if (isDone(next, now, ws) && p.done + 1 === p.total) buddyReact('cheer');
  };

  const pills = habits.length === 0 ? (
    <Link to="/habits" className="flex h-11 flex-1 items-center justify-center rounded-full bg-fill text-[14px] font-bold text-accent no-underline">{t('habits.addFirst')}</Link>
  ) : habits.map((h) => {
    const on = isDone(h.data, now, ws);
    return (
      <button key={h.id} aria-pressed={on} onClick={() => void tap(h.id, h.data)}
        className="flex h-11 min-w-[72px] flex-1 items-center justify-center">
        <span className={`flex h-9 w-full items-center justify-center truncate rounded-full px-3 text-[14px] transition-[background-color,color,transform] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] active:scale-95 ${on ? 'bg-accent font-bold text-on' : 'bg-fill font-semibold text-text'}`}>
          {h.data.name}
        </span>
      </button>
    );
  });

  const count = <span className="tabular text-[13px] font-semibold text-muted">{fmtNumber(p.done)}/{fmtNumber(p.total)}</span>;
  if (desktop) {
    return (
      <section style={style} className="flex flex-col gap-2.5 rounded-[28px] border border-border bg-card px-[18px] py-3.5 shadow-[0_6px_18px_var(--shadow)]">
        <div className="flex items-baseline justify-between">
          <Link to="/habits" className="text-[17px] font-extrabold text-text no-underline">{t('habits.title')}</Link>
          {habits.length > 0 && count}
        </div>
        <div className="flex flex-wrap gap-x-2">{pills}</div>
      </section>
    );
  }
  return (
    <section style={style} className="relative flex flex-wrap items-center gap-x-2 rounded-[24px] border border-border bg-card px-3 py-1 shadow-[0_6px_18px_var(--shadow)]">
      <Link to="/habits" className="flex h-11 items-center gap-1.5 px-1 text-[15px] font-extrabold text-text no-underline">
        {t('habits.title')} {habits.length > 0 && count}
      </Link>
      {pills}
    </section>
  );
}
