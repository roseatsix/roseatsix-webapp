import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Card, Pill, Row } from '../../components/ui';
import { fmtDateTime, fmtNumber } from '../../i18n/format';
import { importGoogleCalendar, pendingToken, removeGoogleCalendar, requestCalendarToken, type GcalStatus } from './connect';

/** Settings: import Google Calendar (read-only, device-only), refresh or remove it. */
export function GcalSection() {
  const { t } = useTranslation();
  const { db } = useReady();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const status = useLiveQuery(async () => ((await db.device.get('gcal'))?.v as GcalStatus | undefined) ?? null, [db]);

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
  useEffect(() => {
    void run(pendingToken);
  }, []);

  return (
    <>
      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('gcal.title')}</h2>
      <Card className="overflow-hidden">
        <Row>
          <span className="flex min-w-0 flex-col">
            <span className="tabular truncate text-[16px]">{status ? t('gcal.status', { count: fmtNumber(status.count), when: fmtDateTime(status.at) }) : t('gcal.none')}</span>
            <span className="text-[13px] text-muted">{t('gcal.note')}</span>
          </span>
          <Pill onClick={() => void run(requestCalendarToken)} disabled={busy}>{status ? t('gcal.refresh') : t('gcal.import')}</Pill>
        </Row>
        {status && (
          <Row className="py-3">
            <Pill variant="danger" className="w-full" disabled={busy} onClick={() => void removeGoogleCalendar(db)}>{t('gcal.remove')}</Pill>
          </Row>
        )}
      </Card>
    </>
  );
}
