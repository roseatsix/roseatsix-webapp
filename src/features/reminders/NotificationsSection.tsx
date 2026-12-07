import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Card, Pill, Row, Switch } from '../../components/ui';
import { sealJson } from '../../crypto/aead';
import { firestore } from '../../firebase/init';
import { disablePush, enablePush, pushState, type PushState } from '../../push/push';
import { FirestoreReminderStore, pushCounts } from '../../sync/firestoreReminders';
import { fmtNumber, fmtTime } from '../../i18n/format';
import { JournalReminderEditor } from './JournalReminderEditor';
import { MANUAL_PREFIX, reminderAad, type ReminderPayload } from './reconcile';

/** Settings: push on this device, a test reminder, and the journal reminder schedule. */
export function NotificationsSection() {
  const { t } = useTranslation();
  const { db, uid, key } = useReady();
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<{ devices: number; reminders: number } | null>(null);
  const refreshCounts = () => void pushCounts(firestore, uid).then(setCounts, () => setCounts(null));

  useEffect(() => {
    void pushState(db).then(setState, () => setState('unsupported'));
    refreshCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      setState(on ? await enablePush(db, firestore, uid) : await disablePush(db, firestore, uid));
    } catch (e) {
      toast({ text: t('reminders.failed', { msg: e instanceof Error ? e.message : String(e) }) }, 5000);
    } finally {
      setBusy(false);
      refreshCounts();
    }
  };

  const sendTest = async () => {
    const id = `${MANUAL_PREFIX}test`;
    const p: ReminderPayload = { t: t('reminders.testTitle'), b: t('reminders.testBody'), u: '/settings' };
    const at = Date.now() + 20_000;
    try {
      await new FirestoreReminderStore(firestore, uid).put({ id, fireAt: at, repeat: null, payload: await sealJson(key, p, reminderAad(uid, id)) });
      toast({ text: t('reminders.testSent', { time: fmtTime(at) }) }, 5000);
    } catch (e) {
      toast({ text: t('reminders.failed', { msg: e instanceof Error ? e.message : String(e) }) }, 8000);
    }
    refreshCounts();
  };

  const hint = state && !['on', 'off'].includes(state) ? t(`reminders.${state}`) : null;
  return (
    <>
      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('reminders.title')}</h2>
      <Card className="overflow-hidden">
        <Row>
          <span className="flex min-w-0 flex-col">
            <span className="text-[16px]">{t('reminders.switch')}</span>
            {hint && <span className="text-[13px] text-muted">{hint}</span>}
          </span>
          <Switch on={state === 'on'} onChange={(v) => !busy && (state === 'on' || state === 'off') && void toggle(v)} label={t('reminders.switch')} />
        </Row>
        {counts && (
          <Row>
            <span className="text-[15px] text-muted">{t('reminders.counts')}</span>
            <span className="tabular text-[15px] font-bold">{t('reminders.countsValue', { devices: fmtNumber(counts.devices), reminders: fmtNumber(counts.reminders) })}</span>
          </Row>
        )}
        {state === 'on' && (
          <Row className="py-3">
            <Pill variant="soft" className="w-full" onClick={() => void sendTest()}>{t('reminders.test')}</Pill>
          </Row>
        )}
      </Card>
      <JournalReminderEditor />
    </>
  );
}
