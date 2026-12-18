import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, CalendarRange, CalendarSync, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Button, Group, Row, SectionTitle, Switch } from '../../components/ui';
import { fmtNumber } from '../../i18n/format';
import { DEFAULT_GCAL_PREFS, importGoogleCalendar, pendingToken, removeGoogleCalendar, requestCalendarToken, type GcalPrefs, type GcalStatus } from '../gcal/connect';
import { agoLabel, ChoiceSheet } from './common';

/** S03 (connected) and S04 (not yet): read-only import that stays on this device. */
export function GcalPage() {
  const { t } = useTranslation();
  const { db } = useReady();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const status = useLiveQuery(async () => ((await db.device.get('gcal'))?.v as GcalStatus | undefined) ?? null, [db]);
  const prefs = useLiveQuery(async () => ({ ...DEFAULT_GCAL_PREFS, ...((await db.device.get('gcalPrefs'))?.v as Partial<GcalPrefs> | undefined) }), [db]) ?? DEFAULT_GCAL_PREFS;
  const setPrefs = (p: Partial<GcalPrefs>) => db.device.put({ k: 'gcalPrefs', v: { ...prefs, ...p } });

  const run = async (get: () => Promise<string | 'redirecting' | null>) => {
    setBusy(true);
    try {
      const token = await get();
      if (!token || token === 'redirecting') return;
      const s = await importGoogleCalendar(db, token);
      toast({ text: t('gcal.imported', { count: s.count }) }, 3000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/popup-closed|cancelled-popup/.test(msg)) toast({ text: msg === 'gcal-auth' ? t('gcal.authFailed') : t('gcal.failed', { msg }) }, 5000);
    } finally {
      setBusy(false);
    }
  };
  // Back from the iPhone redirect.
  useEffect(() => void run(pendingToken), []);

  if (status === undefined) return <SubPage narrow title={t('gcal.title')} back="/settings"><div /></SubPage>;

  if (!status)
    return (
      <SubPage narrow title={t('gcal.title')} back="/settings"
        footer={<Button size="lg" full icon={LogIn} disabled={busy || !navigator.onLine} onClick={() => void run(requestCalendarToken)}>{t('gcal.connect')}</Button>}>
        <div className="flex flex-col items-center pt-[60px] pb-5">
          <span className="flex size-24 items-center justify-center rounded-full bg-(--in) text-acc"><CalendarSync size={46} /></span>
        </div>
      </SubPage>
    );

  return (
    <SubPage narrow title={t('gcal.title')} back="/settings"
      footer={
        <>
          <Button size="lg" variant="soft" icon={LogOut} disabled={busy} onClick={() => void removeGoogleCalendar(db)}>{t('gcal.disconnect')}</Button>
          <Button size="lg" className="flex-1" icon={CalendarSync} disabled={busy || !navigator.onLine} onClick={() => void run(requestCalendarToken)}>{t('gcal.importNow')}</Button>
        </>
      }>
      <Group>
        <Row icon={CalendarCheck} title={t('gcal.connected')} sub={[status.email, `${t('gcal.lastImport')} ${agoLabel(t, status.at)}`, t('gcal.events', { n: fmtNumber(status.count) })].filter(Boolean).join(' · ')} />
      </Group>
      {!!status.calendars?.length && (
        <>
          <SectionTitle title={t('gcal.calendars')} />
          <Group>
            {status.calendars.map((c) => {
              const on = !prefs.hidden.includes(c.id);
              return (
                <Row key={c.id} title={c.name} lead={<span className="size-[22px] shrink-0 rounded-[7px]" style={{ background: c.colour ?? 'var(--mut)' }} />}
                  right={<Switch on={on} label={c.name} onChange={(v) => void setPrefs({ hidden: v ? prefs.hidden.filter((x) => x !== c.id) : [...prefs.hidden, c.id] })} />} />
              );
            })}
          </Group>
        </>
      )}
      <SectionTitle title={t('gcal.importTitle')} />
      <Group>
        <Row icon={CalendarRange} title={t('gcal.range')} value={t('gcal.nextMonths', { n: prefs.months })} chevron onClick={() => setSheet(true)} />
        <Row icon={RefreshCw} title={t('gcal.keepUpdated')} className="later" right={<Switch on={false} disabled label={t('gcal.keepUpdated')} onChange={() => {}} />} />
      </Group>
      {sheet && (
        <ChoiceSheet title={t('gcal.range')} value={prefs.months} onClose={() => setSheet(false)} onPick={(months) => void setPrefs({ months })}
          options={([3, 6, 12, 24] as const).map((m) => ({ value: m, label: t('gcal.nextMonths', { n: m }) }))} />
      )}
    </SubPage>
  );
}
