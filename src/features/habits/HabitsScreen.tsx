import { useEffect, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Archive, ArchiveRestore, ArchiveX, Bell, CalendarCheck, Check, ChevronRight, Clock4, Flame, PenLine, Plus, Undo2 } from 'lucide-react';
import { useAllHabits, useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { iconByName } from '../../components/iconNames';
import { ConfirmDialog } from '../../components/Sheet';
import { Button, FieldCard, fieldInput, Group, IconButton, Row, SectionTitle, Segmented, Switch } from '../../components/ui';
import type { LocalRecord } from '../../db/types';
import { newId } from '../../db/ops';
import { dayKey, daysInMonth, startOfDay } from '../../domain/dates';
import { bestStreak, doneThisMonth, HABIT_ICONS, habitDays, isDone, isScheduled, streak, toggle, type Habit, type HabitRepeat } from '../../domain/habits';
import { fmtDate, fmtNumber, weekdayNames } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';

type Rec = LocalRecord<Habit>;

export function scheduleLabel(t: TFunction, h: Habit) {
  const d = habitDays(h);
  const base = d.length === 7 ? t('repeat.every_daily', { count: 1 }) : h.repeat === 'weekdays' ? t('habits.weekdays') : d.map((x) => weekdayNames('short')[x]).join(', ');
  return h.remindAt ? `${base}, ${h.remindAt}` : base;
}

/** Habit row (HB03): round icon (accent with check when done today), name, schedule, streak. */
function HabitRow({ r, now, active }: { r: Rec; now: number; active?: boolean }) {
  const { t } = useTranslation();
  const done = isDone(r.data, now);
  const I = iconByName(r.data.icon ?? 'check');
  return (
    <Link to={`/habits/${r.id}`} replace={active !== undefined}
      className={`flex min-h-[68px] items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline ${active ? '-mx-3 rounded-[18px] border-transparent bg-[color-mix(in_srgb,var(--acc)_14%,var(--sf))] px-3' : ''}`}>
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${done ? 'bg-acc text-onacc' : 'bg-(--sf) text-mut'}`}>{done ? <Check size={22} /> : <I size={22} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{r.data.name}</span>
        <span className="block truncate text-[13px] text-mut">{scheduleLabel(t, { ...r.data, remindAt: null })}</span>
      </span>
      <span className="tnum inline-flex items-center gap-1 text-[15px] font-bold text-mut"><Flame size={16} />{fmtNumber(streak(r.data, now))}</span>
      <ChevronRight size={20} className="text-mut" />
    </Link>
  );
}

/** HB03 (and HBD1 on desktop with the selected habit beside the list). */
export function HabitsScreen({ selectedId: picked }: { selectedId?: string } = {}) {
  const { t } = useTranslation();
  const now = useNow();
  const wide = useIsDesktop();
  const all = useAllHabits();
  const active = all.filter((h) => !h.data.archived);
  const archived = all.filter((h) => h.data.archived);
  // Desktop: with nothing picked, the detail pane shows the first habit.
  const selectedId = picked ?? (wide ? active[0]?.id : undefined);
  const list = (
    <>
      <SectionTitle first title={t('common.today')} />
      {active.length > 0 ? (
        <Group>{active.map((r) => <HabitRow key={r.id} r={r} now={now} active={wide ? r.id === selectedId : undefined} />)}</Group>
      ) : (
        <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('habits.none')}</p>
      )}
      {archived.length > 0 && (
        <>
          <SectionTitle title={t('category.archived')} />
          <Group>
            {archived.map((r) => (
              <Row key={r.id} icon={ArchiveX} title={r.data.name} chevron to={`/habits/${r.id}`}
                sub={r.data.archivedAt ? t('habits.stopped', { date: fmtDate(r.data.archivedAt, { day: 'numeric', month: 'short' }) }) : undefined} />
            ))}
          </Group>
        </>
      )}
    </>
  );
  const newBtn = <Button size="lg" full icon={Plus} to="/habits/new">{t('habits.new')}</Button>;
  if (wide)
    return (
      <SubPage title={t('habits.title')} back="/">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start gap-12">
          <div>
            {list}
            <div className="mt-6 max-w-[320px]">{newBtn}</div>
          </div>
          {selectedId && (
            <div className="sticky top-24">
              <div className="rounded-[30px] bg-card p-7 [--in:var(--bg)] [--sf:var(--card)]"><HabitBody id={selectedId} card /></div>
            </div>
          )}
        </div>
      </SubPage>
    );
  return <SubPage title={t('habits.title')} back="/" footer={newBtn}>{list}</SubPage>;
}

/** Month calendar of check-ins: done = accent, today ringed, missed scheduled days faint. */
function HabitMonth({ h, now }: { h: Habit; now: number }) {
  const { settings } = useSettings();
  const d = new Date(now);
  const y = d.getFullYear(), m = d.getMonth();
  const ws = settings.weekStart ?? 1;
  const order = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  const lead = (new Date(y, m, 1).getDay() - ws + 7) % 7;
  const names = weekdayNames('narrow');
  const today = dayKey(now);
  return (
    <section className="rounded-[26px] bg-(--in) p-[18px]">
      <div className="grid grid-cols-7 justify-items-center gap-y-2.5">
        {order.map((x) => <span key={x} className="text-[13px] font-bold text-mut">{names[x]}</span>)}
      </div>
      <div className="mt-2.5 grid grid-cols-7 justify-items-center gap-y-2.5">
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: daysInMonth(y, m) }, (_, i) => {
          const t = new Date(y, m, i + 1).getTime();
          const k = dayKey(t);
          const done = h.checkins.includes(k);
          const missed = !done && k < today && isScheduled(h, t);
          return (
            <span key={k} className={`tnum flex size-[34px] items-center justify-center rounded-full text-[13px] font-bold ${done ? 'bg-acc text-onacc' : missed ? 'bg-[color-mix(in_srgb,var(--ink)_8%,var(--sf))]' : 'text-mut'}`}
              style={k === today ? { boxShadow: '0 0 0 2.5px var(--acc)' } : undefined}>
              {i + 1}
            </span>
          );
        })}
      </div>
    </section>
  );
}

function StatBox({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-[22px] bg-(--in) px-4 py-3.5">
      <div className="tnum text-[30px] leading-[1.05] font-extrabold tracking-[-0.035em]">{fmtNumber(value)}</div>
      <div className="mt-1 text-[14px] font-semibold text-mut">{label}</div>
    </div>
  );
}

function useToggleToday(r: Rec | undefined) {
  const { repo } = useReady();
  return () => r && void repo.put<Habit>('habits', r.id, toggle(r.data, Date.now()));
}

/** HB01 body. */
function HabitBody({ id, card }: { id: string; card?: boolean }) {
  const { t } = useTranslation();
  const now = useNow();
  const all = useAllHabits();
  const r = all.find((x) => x.id === id);
  const flip = useToggleToday(r);
  if (!r) return null;
  const h = r.data;
  const done = isDone(h, now);
  const I = iconByName(h.icon ?? 'check');
  return (
    <>
      <div className="flex items-center gap-4">
        <span className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-acc text-onacc"><I size={34} /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[26px] font-extrabold tracking-[-0.03em]">{h.name}</div>
          <div className="mt-[3px] text-[14px] text-mut">{scheduleLabel(t, h)}</div>
        </div>
        {card && <IconButton icon={PenLine} label={t('common.edit')} to={`/habits/${id}/edit`} />}
      </div>
      <div className="mt-5 flex gap-2.5">
        <StatBox value={streak(h, now)} label={t('habits.current')} />
        <StatBox value={bestStreak(h)} label={t('habits.best')} />
        <StatBox value={doneThisMonth(h, now)} label={t('habits.thisMonth')} />
      </div>
      <SectionTitle title={fmtDate(now, { month: 'long' })} />
      <HabitMonth h={h} now={now} />
      <SectionTitle title={t('habits.schedule')} />
      <Group>
        <Row icon={CalendarCheck} title={t('capture.repeat')} value={scheduleLabel(t, { ...h, remindAt: null })} chevron to={`/habits/${id}/edit`} />
        <Row icon={Bell} title={t('tasks.reminder')} value={h.remindAt ?? t('reminders.off')} chevron to={`/habits/${id}/edit`} />
      </Group>
      {card && !h.archived && (
        <div className="mt-6">
          <Button size="lg" full icon={done ? Undo2 : Check} onClick={flip}>{t(done ? 'habits.undoToday' : 'habits.doneToday')}</Button>
        </div>
      )}
    </>
  );
}

/** HB01 page (phone); desktop shows HBD1. */
export function HabitDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const wide = useIsDesktop();
  const now = useNow();
  const all = useAllHabits();
  const r = all.find((x) => x.id === id);
  const flip = useToggleToday(r);
  if (wide) return <HabitsScreen selectedId={id} />;
  const done = r ? isDone(r.data, now) : false;
  return (
    <SubPage title={r?.data.name ?? t('habits.title')} back="/habits"
      actions={r && <IconButton icon={PenLine} label={t('common.edit')} to={`/habits/${r.id}/edit`} />}
      footer={r && !r.data.archived ? <Button size="lg" full icon={done ? Undo2 : Check} onClick={flip}>{t(done ? 'habits.undoToday' : 'habits.doneToday')}</Button> : undefined}>
      {id && <HabitBody id={id} />}
    </SubPage>
  );
}

/** HB02: name, icon, repeat (Daily / Weekdays / Custom days), reminder. `/habits/new` or `/habits/:id/edit`. */
export function HabitEdit() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const { settings } = useSettings();
  const all = useAllHabits();
  const [h, setH] = useState<Habit | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (h) return;
    if (!id) setH({ name: '', icon: 'footprints', repeat: 'daily', days: [], remindAt: null, checkins: [], order: all.length, archived: false });
    else {
      const r = all.find((x) => x.id === id);
      if (r) setH({ ...r.data, repeat: r.data.repeat ?? 'daily' });
    }
  }, [h, id, all]);
  if (!h) return <SubPage narrow title={t('habits.title')} back="/habits">{null}</SubPage>;
  const set = (p: Partial<Habit>) => setH({ ...h, ...p });
  const days = habitDays(h);
  const ws = settings.weekStart ?? 1;
  const order = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  const names = weekdayNames('narrow');

  const save = async () => {
    if (!h.name.trim()) return;
    const { frequency: _f, ...rest } = h;
    void _f;
    const saveId = id ?? newId();
    await repo.put<Habit>('habits', saveId, { ...rest, name: h.name.trim(), days: h.repeat === 'custom' ? h.days : [] });
    toast({ text: t('capture.saved') });
    navigate(`/habits/${saveId}`, { replace: true });
  };

  return (
    <SubPage narrow title={id ? h.name || t('habits.title') : t('habits.new')} back={id ? `/habits/${id}` : '/habits'}
      actions={id && <IconButton icon={h.archived ? ArchiveRestore : Archive} label={t(h.archived ? 'category.restore' : 'category.archive')} onClick={() => setConfirm(true)} />}
      footer={<Button size="lg" full icon={Check} disabled={!h.name.trim()} onClick={() => void save()}>{t('common.save')}</Button>}>
      <FieldCard label={t('habits.name')}>
        <input value={h.name} onChange={(e) => set({ name: e.target.value })} autoFocus={!id} placeholder={t('habits.name')} className={fieldInput} />
      </FieldCard>
      <SectionTitle title={t('category.icon')} />
      <div className="grid grid-cols-6 gap-2.5" role="radiogroup" aria-label={t('category.icon')}>
        {HABIT_ICONS.map((name) => {
          const I = iconByName(name);
          const on = h.icon === name;
          return (
            <button key={name} type="button" role="radio" aria-checked={on} aria-label={name} onClick={() => set({ icon: name })}
              className={`flex h-[50px] items-center justify-center rounded-2xl border-0 p-0 ${on ? 'bg-ink text-(--sf)' : 'bg-(--in) text-ink'}`}>
              <I size={22} />
            </button>
          );
        })}
      </div>
      <SectionTitle title={t('capture.repeat')} />
      <Segmented label={t('capture.repeat')} value={h.repeat ?? 'daily'} onChange={(v: HabitRepeat) => set({ repeat: v, days: v === 'custom' ? days : h.days })}
        options={[{ value: 'daily', label: t('habits.daily') }, { value: 'weekdays', label: t('habits.weekdays') }, { value: 'custom', label: t('habits.custom') }]} />
      <div className="mt-3.5 flex justify-between gap-2" role="group" aria-label={t('reminders.days')}>
        {order.map((d) => {
          const sel = days.includes(d);
          return (
            <button key={d} type="button" aria-pressed={sel} aria-label={weekdayNames('long')[d]} disabled={h.repeat !== 'custom'}
              onClick={() => set({ days: sel ? days.filter((x) => x !== d) : [...days, d] })}
              className={`flex size-11 items-center justify-center rounded-full border-0 p-0 text-[14px] font-extrabold ${sel ? 'bg-acc text-onacc' : 'bg-(--in) text-mut'} disabled:opacity-100`}>
              {names[d]}
            </button>
          );
        })}
      </div>
      <SectionTitle title={t('tasks.reminder')} />
      <Group>
        <Row icon={Bell} title={t('habits.remind')} right={<Switch on={!!h.remindAt} label={t('habits.remind')} onChange={(v) => set({ remindAt: v ? (h.remindAt ?? '07:00') : null })} />} />
        <label className={`flex min-h-[58px] items-center gap-3.5 ${h.remindAt ? '' : 'pointer-events-none opacity-40'}`}>
          <span className="flex w-[26px] justify-center text-acc"><Clock4 size={22} /></span>
          <span className="flex-1 text-[16px] font-semibold">{t('reminders.time')}</span>
          <input type="time" value={h.remindAt ?? '07:00'} aria-label={t('reminders.time')} onChange={(e) => e.target.value && set({ remindAt: e.target.value })}
            className="tnum border-0 bg-transparent p-0 text-right text-[15px] font-bold text-ink outline-none" />
        </label>
      </Group>
      {confirm && id && (
        <ConfirmDialog title={t(h.archived ? 'habits.restoreQ' : 'habits.archiveQ')} detail={h.name} confirm={t(h.archived ? 'category.restore' : 'category.archive')}
          tone={h.archived ? 'primary' : 'danger'} icon={h.archived ? ArchiveRestore : Archive} onClose={() => setConfirm(false)}
          onConfirm={() => {
            const r = all.find((x) => x.id === id);
            if (!r) return;
            void repo.put<Habit>('habits', id, { ...r.data, archived: !r.data.archived, archivedAt: r.data.archived ? null : startOfDay(Date.now()) }).then(() => navigate('/habits', { replace: true }));
          }} />
      )}
    </SubPage>
  );
}
