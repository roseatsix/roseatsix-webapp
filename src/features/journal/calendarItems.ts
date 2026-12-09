import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, CalendarCheck, CalendarDays, CircleCheck, Flag } from 'lucide-react';
import { useCategories, useEntriesBetween, useEvents, useGoogleEvents, useTasks } from '../../app/data';
import type { Icon } from '../../components/ui';
import { holidaysIn } from '../../domain/calendar';
import { dayKey } from '../../domain/dates';
import { entryTitle } from './entryModel';
import { moduleOn, useSettings } from '../../app/settings';
import { TYPE_ICON, useVaultDocs } from '../vault/data';

export type CalLayer = 'journal' | 'tasks' | 'own' | 'google' | 'holidays' | 'vault';

export const GCAL_COLOUR = '#9AA0A6';

export interface CalItem {
  key: string;
  layer: CalLayer;
  day: string;
  at: number;
  allDay: boolean;
  title: string;
  sub: string;
  colour: string;
  icon: Icon;
  done?: boolean;
  /** Route to open, or an own event / Google event id. */
  to?: string;
  eventId?: string;
}

/** Everything on the calendar between two times, by day key, each day sorted (all-day first). */
export function useCalendarItems(from: number, to: number, opts: { journal?: boolean } = { journal: true }) {
  const { t, i18n } = useTranslation();
  const cats = useCategories();
  const entries = useEntriesBetween(opts.journal ? from : 0, opts.journal ? to : -1);
  const tasks = useTasks();
  const events = useEvents();
  const gcal = useGoogleEvents();
  const docs = useVaultDocs();
  const { settings } = useSettings();
  const vault = moduleOn(settings, 'vault');
  return useMemo(() => {
    const lang = i18n.language === 'id' ? 'id' : 'en';
    const colourOf = (id: string | null, fb: string) => (id && cats.byId.get(id)?.data.colour) || fb;
    const out: CalItem[] = [];
    const inRange = (x: number) => x >= from && x <= to;
    if (opts.journal)
      for (const e of entries) {
        const c = e.data.categoryId ? cats.byId.get(e.data.categoryId) : undefined;
        out.push({ key: `j${e.id}`, layer: 'journal', day: dayKey(e.data.timestamp), at: e.data.timestamp, allDay: false, title: entryTitle(e.data, c?.data), sub: c?.data.name ?? t('journal.uncategorized'), colour: c?.data.colour ?? 'var(--mut)', icon: BookOpen, to: `/journal/entry/${e.id}` });
      }
    for (const x of tasks) {
      const at = x.data.doneAt ?? x.data.dueAt;
      if (x.data.dueAt === null || !inRange(x.data.doneAt !== null ? x.data.doneAt : x.data.dueAt) || at === null) continue;
      const done = x.data.doneAt !== null;
      out.push({ key: `t${x.id}`, layer: 'tasks', day: dayKey(done ? x.data.doneAt! : x.data.dueAt), at: done ? x.data.doneAt! : x.data.dueAt, allDay: !done && x.data.allDay, title: x.data.title, sub: done ? t('cal.taskDone') : t('cal.task'), colour: colourOf(x.data.categoryId, 'var(--acc)'), icon: CircleCheck, done, to: `/tasks/${x.id}` });
    }
    for (const e of events)
      if (inRange(e.data.startAt))
        out.push({ key: `e${e.id}`, layer: 'own', day: dayKey(e.data.startAt), at: e.data.startAt, allDay: e.data.allDay, title: e.data.title, sub: e.data.categoryId ? (cats.byId.get(e.data.categoryId)?.data.name ?? t('cal.event')) : t('cal.event'), colour: colourOf(e.data.categoryId, 'var(--acc)'), icon: CalendarDays, eventId: e.id });
    for (const g of gcal)
      if (inRange(g.startAt))
        out.push({ key: `g${g.id}`, layer: 'google', day: dayKey(g.startAt), at: g.startAt, allDay: g.allDay, title: g.title, sub: t('cal.google'), colour: GCAL_COLOUR, icon: CalendarCheck, eventId: g.id });
    if (vault)
      for (const d of docs.list)
        if (d.data.expiresAt !== null && inRange(d.data.expiresAt))
          out.push({ key: `v${d.id}`, layer: 'vault', day: dayKey(d.data.expiresAt), at: d.data.expiresAt, allDay: true, title: d.data.title, sub: t('cal.vaultExpires'), colour: 'var(--acc)', icon: TYPE_ICON[d.data.type], to: `/tools/vault/${d.id}` });
    for (let y = new Date(from).getFullYear(); y <= new Date(to).getFullYear(); y++)
      for (const [k, list] of holidaysIn(y)) {
        const at = new Date(`${k}T00:00`).getTime();
        if (inRange(at)) list.forEach((h, i) => out.push({ key: `h${k}${i}`, layer: 'holidays', day: k, at, allDay: true, title: h.name[lang], sub: t(h.kind === 'cuti' ? 'cal.leave' : 'cal.holiday'), colour: 'var(--warn)', icon: Flag }));
      }
    const byDay = new Map<string, CalItem[]>();
    for (const it of out.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.at - b.at)) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);
    return byDay;
  }, [from, to, opts.journal, entries, tasks, events, gcal, docs, vault, cats, t, i18n.language]);
}
