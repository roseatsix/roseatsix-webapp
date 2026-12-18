import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellOff, BellRing, BookOpen, CircleCheck, FileLock, LayoutTemplate, Moon, Newspaper, PackageOpen, Repeat1, Smartphone } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Group, Label, Row, SectionTitle, Switch } from '../../components/ui';
import { sealJson } from '../../crypto/aead';
import { DEFAULT_NOTIFY, type NotifySettings } from '../../db/types';
import { DEFAULT_JOURNAL_REMINDER, isJournalReminderOn, REMIND_BEFORE } from '../../domain/reminders';
import { firestore } from '../../firebase/init';
import { fmtTime } from '../../i18n/format';
import { disablePush, enablePush, pushState, type PushState } from '../../push/push';
import { FirestoreReminderStore } from '../../sync/firestoreReminders';
import { everyLabel, windowLabel } from '../journal/Timeline';
import { MANUAL_PREFIX, reminderAad, type ReminderPayload } from '../reminders/reconcile';
import { REMINDERS_CHANGED } from '../reminders/ReminderSync';
import { isNative } from '../../native/platform';
import { beforeLabel } from '../reminders/remindLabel';
import { ChoiceSheet } from './common';

/** Push on this device: 'on', 'off', or why it can't be on. */
export function usePushState(): PushState | null {
  const { db } = useReady();
  const [s, setS] = useState<PushState | null>(null);
  useEffect(() => void pushState(db).then(setS, () => setS('unsupported')), [db]);
  return s;
}

const timeBox = 'tnum h-12 min-w-0 flex-1 rounded-2xl border-0 bg-(--in) px-3.5 text-[16px] font-semibold text-ink outline-none';

/** S01 (on) and S02 (off). */
export function NotificationsPage() {
  const { t } = useTranslation();
  const { db, uid, key } = useReady();
  const toast = useToast();
  const { settings, update } = useSettings();
  const initial = usePushState();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'off' | 'task' | 'digest' | 'quiet' | null>(null);
  const cur = state ?? initial;
  const n: NotifySettings = { ...DEFAULT_NOTIFY, ...settings.notify };
  const setN = (p: Partial<NotifySettings>) => void update({ notify: { ...n, ...p } });
  const jr = settings.journalReminder ?? DEFAULT_JOURNAL_REMINDER;

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      setState(on ? await enablePush(db, firestore, uid) : await disablePush(db, firestore, uid));
      window.dispatchEvent(new Event(REMINDERS_CHANGED));
    } catch (e) {
      toast({ text: t('reminders.failed', { msg: e instanceof Error ? e.message : String(e) }) }, 5000);
    } finally {
      setBusy(false);
    }
  };
  const sendTest = async () => {
    const id = `${MANUAL_PREFIX}test`;
    const p: ReminderPayload = { t: t('reminders.testTitle'), b: t('reminders.testBody'), u: '/settings/notifications' };
    const at = Date.now() + 20_000;
    try {
      if (isNative) {
        await (await import('../../native/notify')).testLocal(p.t, p.b, p.u, at - Date.now());
        toast({ text: t('reminders.testSent', { time: fmtTime(at) }) }, 5000);
        return;
      }
      await new FirestoreReminderStore(firestore, uid).put({ id, fireAt: at, repeat: null, payload: await sealJson(key, p, reminderAad(uid, id)) });
      toast({ text: t('reminders.testSent', { time: fmtTime(at) }) }, 5000);
    } catch (e) {
      toast({ text: t('reminders.failed', { msg: e instanceof Error ? e.message : String(e) }) }, 8000);
    }
  };

  if (cur === null) return <SubPage narrow title={t('notify.title')} back="/settings"><div /></SubPage>;

  if (cur !== 'on')
    return (
      <SubPage narrow title={t('notify.title')} back="/settings"
        footer={<Button size="lg" full icon={BellRing} disabled={busy || cur !== 'off'} onClick={() => void toggle(true)}>{t('notify.turnOn')}</Button>}>
        <div className="flex flex-col items-center pt-[60px] pb-5">
          <span className="flex size-24 items-center justify-center rounded-full bg-(--in) text-acc"><BellOff size={46} /></span>
          <div className="mt-5 text-[22px] font-extrabold">{t('notify.offTitle')}</div>
        </div>
        <Group>
          <Row icon={Smartphone} title={t('notify.thisDevice')} value={t(`notify.state_${cur}`)} />
          {cur === 'needsInstall' && <Row icon={LayoutTemplate} title={t('notify.addHome')} sub={t('notify.addHomeSub')} />}
        </Group>
      </SubPage>
    );

  return (
    <SubPage narrow title={t('notify.title')} back="/settings">
      <Group>
        <Row icon={Smartphone} title={t('notify.thisDevice')} value={t('notify.allowed')} chevron onClick={() => setSheet('off')} />
      </Group>
      <Button full variant="soft" icon={BellRing} className="mt-2.5" onClick={() => void sendTest()}>{t('notify.sendTest')}</Button>

      <SectionTitle title={t('notify.alerts')} />
      <Group>
        <Row icon={BookOpen} title={t('reminders.title')} to="/settings/reminders"
          sub={isJournalReminderOn(jr) ? `${everyLabel(t, jr.every)}, ${jr.from}–${jr.to}` : windowLabel(t, jr.days, jr.from, jr.to)}
          right={<Switch on={isJournalReminderOn(jr)} label={t('reminders.title')} onChange={(on) => void update({ journalReminder: { ...jr, off: !on, days: jr.days.length ? jr.days : [1, 2, 3, 4, 5] } })} />} />
        <Row icon={CircleCheck} title={t('nav.tasks')} sub={n.taskBefore === null ? t('common.off') : beforeLabel(t, n.taskBefore)} onClick={() => setSheet('task')}
          right={<Switch on={n.taskBefore !== null} label={t('nav.tasks')} onChange={(on) => setN({ taskBefore: on ? 30 : null })} />} />
        <Row icon={Repeat1} title={t('notify.subscriptions')} right={<Switch on={n.subs !== false} label={t('notify.subscriptions')} onChange={(on) => setN({ subs: on })} />} />
        <Row icon={PackageOpen} title={t('notify.inventory')} sub={t('home.remindDays')} right={<Switch on={n.inventory !== false} label={t('notify.inventory')} onChange={(on) => setN({ inventory: on })} />} />
        <Row icon={FileLock} title={t('notify.vault')} sub={t('vault.remindPerDoc')} right={<Switch on={n.vault !== false} label={t('notify.vault')} onChange={(on) => setN({ vault: on })} />} />
      </Group>

      <SectionTitle title={t('notify.delivery')} />
      <Group>
        <Row icon={Newspaper} title={t('notify.digest')} sub={n.digest.at} onClick={() => setSheet('digest')}
          right={<Switch on={n.digest.on} label={t('notify.digest')} onChange={(on) => setN({ digest: { ...n.digest, on } })} />} />
        <Row icon={Moon} title={t('notify.quiet')} value={n.quiet.on ? `${n.quiet.from}–${n.quiet.to}` : t('common.off')} chevron onClick={() => setSheet('quiet')} />
      </Group>

      {sheet === 'off' && (
        <ConfirmDialog title={t('notify.turnOffQ')} confirm={t('notify.turnOff')} onClose={() => setSheet(null)} onConfirm={() => { setSheet(null); void toggle(false); }} />
      )}
      {sheet === 'task' && (
        <ChoiceSheet title={t('nav.tasks')} value={n.taskBefore} onClose={() => setSheet(null)} onPick={(taskBefore) => setN({ taskBefore })}
          options={[{ value: null, label: t('common.off') }, ...REMIND_BEFORE.map((b) => ({ value: b as number | null, label: beforeLabel(t, b) }))]} />
      )}
      {sheet === 'digest' && (
        <Sheet onClose={() => setSheet(null)} label={t('notify.digest')}>
          <SheetHeader title={t('notify.digest')} onClose={() => setSheet(null)} />
          <Row icon={Newspaper} title={t('notify.digest')} right={<Switch on={n.digest.on} label={t('notify.digest')} onChange={(on) => setN({ digest: { ...n.digest, on } })} />} />
          <div><Label>{t('notify.at')}</Label><input type="time" aria-label={t('notify.at')} value={n.digest.at} onChange={(e) => e.target.value && setN({ digest: { ...n.digest, at: e.target.value } })} className={`${timeBox} w-full`} /></div>
          <Button size="lg" full onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
      {sheet === 'quiet' && (
        <Sheet onClose={() => setSheet(null)} label={t('notify.quiet')}>
          <SheetHeader title={t('notify.quiet')} onClose={() => setSheet(null)} />
          <Row icon={Moon} title={t('notify.quiet')} right={<Switch on={n.quiet.on} label={t('notify.quiet')} onChange={(on) => setN({ quiet: { ...n.quiet, on } })} />} />
          <div className="flex gap-2">
            <div className="flex-1"><Label>{t('reminders.from')}</Label><input type="time" aria-label={t('reminders.from')} value={n.quiet.from} onChange={(e) => e.target.value && setN({ quiet: { ...n.quiet, from: e.target.value } })} className={`${timeBox} w-full`} /></div>
            <div className="flex-1"><Label>{t('reminders.to')}</Label><input type="time" aria-label={t('reminders.to')} value={n.quiet.to} onChange={(e) => e.target.value && setN({ quiet: { ...n.quiet, to: e.target.value } })} className={`${timeBox} w-full`} /></div>
          </div>
          <Button size="lg" full onClick={() => setSheet(null)}>{t('common.done')}</Button>
        </Sheet>
      )}
    </SubPage>
  );
}
