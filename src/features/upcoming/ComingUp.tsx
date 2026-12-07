import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useCategories, useEvents, useNow, useTasks } from '../../app/data';
import { Group } from '../../components/Group';
import { ChevronIcon } from '../../components/Icons';
import { Sheet, SheetBody, SheetHeader } from '../../components/Sheet';
import { holidaysIn } from '../../domain/calendar';
import { addDays, dayKey, endOfDay, startOfDay } from '../../domain/dates';
import { upcomingTasks } from '../../domain/tasks';
import { fmtDay, fmtTime } from '../../i18n/format';
import { useCapture } from '../capture/CaptureProvider';

export interface Coming {
  key: string;
  type: 'event' | 'task' | 'holiday';
  id?: string;
  kind: string;
  name: string;
  at: number;
  allDay: boolean;
  colour: string;
}

/** Events, dated tasks and holidays from today through the next `days` days, soonest first. */
export function useComingUp(days: number): Coming[] {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const events = useEvents();
  const tasks = useTasks();
  const cats = useCategories();
  return useMemo(() => {
    const from = startOfDay(now), to = endOfDay(addDays(from, days - 1));
    const colour = (c: string | null, fallback: string) => (c && cats.byId.get(c) ? `var(--${cats.byId.get(c)!.data.colour})` : fallback);
    const out: Coming[] = [];
    for (const e of events) {
      if (e.data.startAt >= from && e.data.startAt <= to)
        out.push({ key: `e${e.id}`, type: 'event', id: e.id, kind: t('today.kindEvent'), name: e.data.title, at: e.data.startAt, allDay: e.data.allDay, colour: colour(e.data.categoryId, 'var(--accent)') });
    }
    for (const r of upcomingTasks(tasks.map((x) => ({ id: x.id, task: x.data })), now)) {
      if (r.task.dueAt !== null && r.task.dueAt <= to)
        out.push({ key: `t${r.id}`, type: 'task', id: r.id, kind: t('today.kindTask'), name: r.task.title, at: r.task.dueAt, allDay: r.task.allDay, colour: colour(r.task.categoryId, 'var(--study)') });
    }
    const lang = i18n.language === 'id' ? 'id' : 'en';
    for (const y of new Set([new Date(from).getFullYear(), new Date(to).getFullYear()])) {
      for (const [k, list] of holidaysIn(y)) {
        const at = new Date(`${k}T00:00`).getTime();
        if (at >= from && at <= to) list.forEach((h, i) => out.push({ key: `h${k}${i}`, type: 'holiday', kind: t('today.kindHoliday'), name: h.name[lang], at, allDay: true, colour: 'var(--hol)' }));
      }
    }
    return out.sort((a, b) => a.at - b.at || Number(b.allDay) - Number(a.allDay));
  }, [now, days, events, tasks, cats, t, i18n.language]);
}

/** Opens an item: an event in its dialog, a task on its page. Holidays have nothing to open. */
export function useOpenComing() {
  const capture = useCapture();
  const navigate = useNavigate();
  return (c: Coming, before?: () => void) => {
    if (c.type === 'holiday') return;
    before?.();
    if (c.type === 'event') capture.open({ kind: 'event', editId: c.id });
    else navigate(`/tasks/${c.id}`);
  };
}

/** Everything in the next 30 days, grouped by day (until the phase 3 month view). */
export function ComingUpSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const navigate = useNavigate();
  const capture = useCapture();
  const items = useComingUp(30);
  const open = useOpenComing();
  const days = useMemo(() => {
    const m = new Map<string, Coming[]>();
    for (const c of items) m.set(dayKey(c.at), [...(m.get(dayKey(c.at)) ?? []), c]);
    return [...m.entries()];
  }, [items]);
  return (
    <Sheet onClose={onClose} label={t('today.comingUp30')}>
      <SheetHeader title={t('today.comingUp30')} cancel={t('common.close')} onCancel={onClose} />
      <SheetBody>
        {days.length === 0 && <p className="tabular m-0 px-1 text-[15px] font-bold text-muted">{t('today.nothing')}</p>}
        {days.map(([k, list]) => (
          <div key={k} className="flex flex-col gap-1.5">
            <h3 className="m-0 px-1 text-[13px] font-extrabold tracking-[0.06em] text-muted uppercase">{fmtDay(t, list[0].at, now)}</h3>
            <Group>
              {list.map((c) => {
                const inner = (
                  <>
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: c.colour }} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={`truncate text-[16px] ${c.type === 'holiday' ? 'font-semibold text-hol' : ''}`}>{c.name}</span>
                      <span className="text-[12px] font-bold text-muted">{c.kind}</span>
                    </span>
                    {!c.allDay && <span className="tabular shrink-0 text-[15px] text-muted">{fmtTime(c.at)}</span>}
                  </>
                );
                return c.type === 'holiday' ? (
                  <div key={c.key} className="flex min-h-[56px] items-center gap-3 px-4">{inner}</div>
                ) : (
                  <button key={c.key} onClick={() => open(c, onClose)} className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left">
                    {inner}
                    <span className="shrink-0 text-muted"><ChevronIcon /></span>
                  </button>
                );
              })}
            </Group>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => { onClose(); capture.open({ kind: 'event' }); }} className="min-h-11 rounded-full bg-accent px-4 text-[15px] font-bold text-on">{t('year.addEvent')}</button>
          <button onClick={() => { onClose(); navigate('/journal/month'); }} className="min-h-11 rounded-full bg-fill px-4 text-[15px] font-bold">{t('year.monthView')}</button>
        </div>
      </SheetBody>
    </Sheet>
  );
}
