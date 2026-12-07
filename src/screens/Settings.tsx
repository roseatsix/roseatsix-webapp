import type React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useReady } from '../app/session';
import { useSettings } from '../app/settings';
import { useSyncStatus } from '../app/useSync';
import { Buddy } from '../components/Buddy';
import { ThemePreview } from '../components/Garden';
import { SPECIES, type BuddyChoice } from '../theme/mascot';
import { CheckIcon, SyncIcon } from '../components/Icons';
import { Card, Pill, Row, ScreenHeader, Stat, Switch } from '../components/ui';
import { auth, firestore, signOut } from '../firebase/init';
import { disablePush } from '../push/push';
import { deviceLang, LANGS } from '../i18n';
import { fmtDateTime, fmtNumber } from '../i18n/format';
import { THEMES } from '../theme/themes';
import { GcalSection } from '../features/gcal/GcalSection';
import { NotificationsSection } from '../features/reminders/NotificationsSection';

export function Settings() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const { engine, remote, removeFromDevice, db, uid } = useReady();
  const status = useSyncStatus(engine);
  const darkThemes = THEMES.filter((th) => th.dark);
  const blocked = status.pending > 0;

  const leave = async (signOutToo: boolean) => {
    if (blocked) return;
    // Stop pushes to this device before its key and local copy are removed.
    if ((await db.device.get('push'))?.v === true) await disablePush(db, firestore, uid).catch(() => undefined);
    await removeFromDevice();
    if (signOutToo) await signOut();
  };

  return (
    <>
      <ScreenHeader title={t('settings.title')} back="/" />

      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('settings.themes')}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
        {THEMES.map((th, i) => {
          const on = settings.theme === th.slug;
          return (
            <button key={th.slug} aria-pressed={on} onClick={() => void update({ theme: th.slug })} style={{ '--i': i } as React.CSSProperties}
              className={`rise rounded-card border-2 bg-card p-1.5 text-left ${on ? 'border-accent' : 'border-border'}`}>
              <ThemePreview theme={th} />
              <span className="flex items-center justify-between px-3 pt-2.5 pb-2">
                <span className="text-[16px] font-extrabold">{th.name}</span>
                <span aria-label={on ? t('settings.selected') : undefined}
                  className={`flex size-6 items-center justify-center rounded-full ${on ? 'bg-accent text-on' : 'border-2 border-border'}`}>
                  {on && <CheckIcon size={14} />}
                </span>
              </span>
            </button>
          );
        })}
      </div>


      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('buddy.title')}</h2>
      <div className="grid grid-cols-4 gap-3 lg:grid-cols-[repeat(4,minmax(0,160px))]">
        {([...SPECIES, 'none'] as BuddyChoice[]).map((b, i) => {
          const on = settings.buddy === b;
          return (
            <button key={b} aria-pressed={on} onClick={() => void update({ buddy: b })} style={{ '--i': i } as React.CSSProperties}
              className={`rise flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-card border-2 bg-card p-2 ${on ? 'border-accent' : 'border-border'}`}>
              <span className="flex size-[60px] items-center justify-center rounded-full" style={{ background: 'radial-gradient(circle at 50% 60%, var(--tint), transparent 70%)' }}>
                {b === 'none' ? <span className="text-[22px] font-extrabold text-muted">–</span> : <Buddy species={b} size={52} decorative />}
              </span>
              <span className="text-center text-[12px] leading-tight font-bold">{b === 'none' ? t('buddy.none') : t(`buddy.${b}`)}</span>
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <Row>
          <span className="text-[16px]">{t('settings.autoNight')}</span>
          <Switch on={settings.autoNight} onChange={(v) => void update({ autoNight: v })} label={t('settings.autoNight')} />
        </Row>
        <Row>
          <label htmlFor="night" className="text-[16px]">{t('settings.nightTheme')}</label>
          <select id="night" value={settings.nightTheme} onChange={(e) => void update({ nightTheme: e.target.value })}
            className="min-h-11 rounded-full bg-fill px-4 text-[15px]">
            {darkThemes.map((th) => <option key={th.slug} value={th.slug}>{th.name}</option>)}
          </select>
        </Row>
        <Row>
          <label htmlFor="lang" className="text-[16px]">{t('settings.language')}</label>
          <select id="lang" value={settings.locale} onChange={(e) => void update({ locale: e.target.value as typeof settings.locale })}
            className="min-h-11 rounded-full bg-fill px-4 text-[15px]">
            <option value="auto">{t('settings.languageAuto', { lang: t(`languages.${deviceLang()}`) })}</option>
            {LANGS.map((l) => <option key={l} value={l}>{t(`languages.${l}`)}</option>)}
          </select>
        </Row>
      </Card>

      <NotificationsSection />
      <GcalSection />

      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('settings.sync')}</h2>
      <Card large className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-3 px-1">
          <span className={`text-[15px] font-bold ${status.state === 'error' ? 'text-hol' : 'text-muted'}`}>
            {t(`settings.state.${status.state}`)} · {t('settings.lastSync')}: {status.lastSyncAt ? fmtDateTime(status.lastSyncAt) : t('settings.never')}
          </span>
          <Pill variant="soft" onClick={() => void engine.sync()} disabled={status.state === 'syncing'}>
            <SyncIcon /> {t('settings.syncNow')}
          </Pill>
        </div>
        <div className="grid grid-cols-3 gap-3 px-1 sm:grid-cols-6">
          <Stat value={fmtNumber(status.pending)} label={t('settings.pending')} />
          <Stat value={fmtNumber(status.pushed)} label={t('settings.pushed')} />
          <Stat value={fmtNumber(status.pulled)} label={t('settings.pulled')} />
          <Stat value={fmtNumber(status.conflicts)} label={t('settings.conflicts')} />
          <Stat value={fmtNumber(status.errors)} label={t('settings.errors')} tone={status.errors ? 'warn' : undefined} />
          <Stat value={`${fmtNumber(remote.usage.reads)} / ${fmtNumber(remote.usage.writes)}`} label={`${t('settings.reads')} / ${t('settings.writes')}`} />
        </div>
        {status.lastError && status.state === 'error' && <p className="m-0 px-1 text-[13px] break-all text-hol">{status.lastError}</p>}
        <Link to="/settings/sync-test" className="flex min-h-11 items-center justify-center rounded-full bg-accent px-5 text-[15px] font-bold text-on no-underline">
          {t('settings.syncTest')}
        </Link>
      </Card>

      <h2 className="m-0 mt-2 px-1 text-[20px] font-extrabold">{t('settings.account')}</h2>
      <Card className="overflow-hidden">
        <Row><span className="truncate text-[15px] text-muted">{auth.currentUser?.email}</span></Row>
        <Row className="flex-col items-stretch py-3">
          <Pill variant="danger" disabled={blocked} onClick={() => void leave(false)}>{t('settings.lockDevice')}</Pill>
          <span className="px-1 text-[13px] text-muted">{blocked ? t('settings.pendingFirst', { n: status.pending }) : t('settings.lockNote')}</span>
        </Row>
        <Row className="py-3">
          <Pill variant="soft" className="w-full" disabled={blocked} onClick={() => void leave(true)}>{t('settings.signOut')}</Pill>
        </Row>
        <Row><span className="text-[14px] text-muted">{t('settings.version')}</span><span className="tabular text-[14px] text-muted">{__APP_VERSION__}</span></Row>
      </Card>
    </>
  );
}
