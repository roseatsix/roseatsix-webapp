import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useReady } from '../app/session';
import { useSettings } from '../app/settings';
import { useSyncStatus } from '../app/useSync';
import { Buddy } from '../components/Buddy';
import { DriftingPetals, Garden } from '../components/Garden';
import { SettingsIcon } from '../components/Icons';
import { Card, Stat } from '../components/ui';
import { fmtDate, fmtNumber, fmtTime } from '../i18n/format';
import { useIsDesktop } from './useIsDesktop';

export function Today() {
  const { t } = useTranslation();
  const { repo, engine } = useReady();
  const { theme, settings } = useSettings();
  const desktop = useIsDesktop();
  const status = useSyncStatus(engine);
  const notes = useLiveQuery(() => repo.db.testNotes.filter((r) => !r.deleted).count(), [repo]) ?? 0;
  const records = useLiveQuery(async () => (await repo.db.testNotes.count()) + (await repo.db.settings.count()), [repo]) ?? 0;
  const now = new Date();

  return (
    <>
      <Garden theme={theme} desktop={desktop} />
      {/* Sky wash + drifting petals behind the header (design/mobile/Spark) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[330px]" style={{ background: 'linear-gradient(180deg, var(--sky) 0%, var(--bg) 100%)' }} />
      <DriftingPetals theme={theme} />
      <header className="relative flex min-h-[128px] items-start justify-between gap-3">
        <div className="rise pt-2">
          <p className="m-0 text-[13px] font-extrabold tracking-[0.08em] text-accent uppercase">
            {fmtDate(now, desktop ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
          <h1 className="m-0 text-[44px] leading-[1.05] font-extrabold tracking-[-1px]">{t('today.title')}</h1>
        </div>
        <div className="flex items-start gap-2">
          {settings.buddy !== 'none' && (
            <div className="relative flex h-[128px] w-[132px] items-center justify-center">
              <div aria-hidden="true" className="absolute inset-2 rounded-full" style={{ background: 'radial-gradient(circle, var(--tint) 0%, transparent 70%)' }} />
              <div className="relative">
                <Buddy species={settings.buddy} mood={theme.flower === 'moon' ? 'sleep' : 'happy'} size={120} />
              </div>
            </div>
          )}
          <Link to="/settings" aria-label={t('nav.settings')} className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-accent shadow-card lg:hidden">
            <SettingsIcon />
          </Link>
        </div>
      </header>
      <div className="relative grid grid-cols-1 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] lg:gap-5">
        <Card large className="rise flex flex-col gap-3 p-4" style={{ "--i": 1 }}>
          <div className="flex items-baseline justify-between px-1">
            <h2 className="m-0 text-[18px] font-extrabold">{t('today.sync')}</h2>
            <span className={`text-[13px] font-bold ${status.state === 'error' ? 'text-hol' : 'text-muted'}`}>{t(`settings.state.${status.state}`)}</span>
          </div>
          <div className="grid grid-cols-3 gap-3 px-1">
            <Stat value={fmtNumber(status.pending)} label={t('today.pending')} />
            <Stat value={fmtNumber(records)} label={t('today.records')} />
            <Stat value={status.lastSyncAt ? fmtTime(status.lastSyncAt) : '–'} label={t('today.lastSync')} />
          </div>
        </Card>
        <Card large className="rise flex items-center justify-between gap-3 p-4" style={{ "--i": 2 }}>
          <div className="flex flex-col gap-0.5 px-1">
            <span className="text-[12px] font-bold text-muted">{t('today.testNotes')}</span>
            <span className="tabular text-[22px] font-extrabold">{fmtNumber(notes)}</span>
            <span className="text-[13px] text-muted">{t('today.notes')}</span>
          </div>
          <Link to="/settings/sync-test" className="flex min-h-11 items-center rounded-full bg-accent px-5 text-[15px] font-bold text-on no-underline">
            {t('today.open')}
          </Link>
        </Card>
      </div>
    </>
  );
}
