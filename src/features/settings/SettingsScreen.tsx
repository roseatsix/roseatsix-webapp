import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell, BellRing, Blocks, BookOpen, CalendarSync, Currency, Download, Fullscreen, KeyRound, LayoutTemplate, Lock, LogOut, Moon, Package, RefreshCw,
  Settings2, SlidersHorizontal, Smartphone, Tags, Timer, Trash2, Upload, Wallet, Wrench, FileLock
} from 'lucide-react';
import { useCategories } from '../../app/data';
import { TabPage, SubPage } from '../../app/layout';
import { useSettings, CARD_MODULE, LATER_CARDS, LATER_MODULES, moduleOn, todayCardsOf } from '../../app/settings';
import { useReady } from '../../app/session';
import { useSyncStatus } from '../../app/useSync';
import { ConfirmDialog } from '../../components/Sheet';
import { LangSwitch, ThemeGrid } from '../../components/ThemePicker';
import { ReorderList } from '../../components/Reorder';
import { Button, Group, Row, SectionTitle, Switch } from '../../components/ui';
import type { ModuleId, TodayCardId } from '../../db/types';
import { isJournalReminderOn } from '../../domain/reminders';
import { auth, firestore, signOut } from '../../firebase/init';
import { deviceLang, resolveLang } from '../../i18n';
import { fmtDate, fmtNumber, weekdayNames } from '../../i18n/format';
import { disablePush } from '../../push/push';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { THEMES } from '../../theme/themes';
import type { GcalStatus } from '../gcal/connect';
import { everyLabel } from '../journal/Timeline';
import { useLock } from '../security/lock';
import { agoLabel, autoLockLabel, bioName, ChoiceSheet } from './common';
import { usePushState } from './NotificationsPage';

const CURRENCIES = ['IDR', 'USD', 'EUR', 'SGD', 'MYR', 'JPY', 'AUD', 'GBP'];

/** Settings tab: theme and language, then the grouped settings rows. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const { settings, update } = useSettings();
  const { engine, db, uid, removeFromDevice } = useReady();
  const status = useSyncStatus(engine);
  const { prefs, lock } = useLock();
  const push = usePushState();
  const cats = useCategories();
  const gcal = useLiveQuery(async () => ((await db.device.get('gcal'))?.v as GcalStatus | undefined) ?? null, [db]);
  const [sheet, setSheet] = useState<'night' | 'leave' | 'signout' | null>(null);
  const jr = settings.journalReminder;
  const firstCat = cats.active[0];
  const blocked = status.pending > 0;

  const leave = async (signOutToo: boolean) => {
    // Stop pushes to this device before its key and local copy are removed.
    if ((await db.device.get('push'))?.v === true) await disablePush(db, firestore, uid).catch(() => undefined);
    await removeFromDevice();
    if (signOutToo) await signOut();
  };

  const left = (
    <div>
      <SectionTitle first title={t('settings.theme')} />
      <div className="mt-3.5"><ThemeGrid value={settings.theme} onChange={(theme) => void update({ theme })} /></div>
      <Group className="mt-4">
        <Row icon={Moon} title={t('settings.autoNight')} right={<Switch on={settings.autoNight} onChange={(v) => void update({ autoNight: v })} label={t('settings.autoNight')} />} />
        {settings.autoNight && <Row icon={Moon} title={t('settings.nightTheme')} value={THEMES.find((x) => x.slug === settings.nightTheme)?.name} chevron onClick={() => setSheet('night')} />}
      </Group>
      <SectionTitle title={t('settings.language')} />
      <div className="mt-3"><LangSwitch value={resolveLang(settings.locale)} surface="var(--in)" onChange={(l) => void update({ locale: l })} /></div>
    </div>
  );
  const right = (
    <div>
      <SectionTitle first={wide} title={t('settings.app')} />
      <Group>
        <Row icon={Settings2} title={t('settings.general')} value={`${settings.currency}, ${weekdayNames('long')[settings.weekStart]}`} chevron to="/settings/general" />
        <Row icon={LayoutTemplate} title={t('settings.todayCards')} chevron to="/settings/today" />
        <Row icon={Blocks} title={t('settings.modules')} chevron to="/settings/modules" />
        <Row icon={Tags} title={t('tags.title')} chevron to="/tags" />
      </Group>
      <SectionTitle title={t('nav.journal')} />
      <Group>
        <Row icon={Tags} title={t('category.title')} chevron to="/journal/categories" />
        <Row icon={SlidersHorizontal} title={t('inputs.title')} chevron disabled={!firstCat} to={firstCat ? `/journal/categories/${firstCat.id}/inputs` : undefined} />
        <Row icon={Bell} title={t('reminders.title')} value={isJournalReminderOn(jr) ? everyLabel(t, jr!.every) : t('common.off')} chevron to="/settings/reminders" />
      </Group>
      <SectionTitle title={t('settings.alerts')} />
      <Group>
        <Row icon={BellRing} title={t('notify.title')} value={push === 'on' ? t('common.on') : t('common.off')} chevron to="/settings/notifications" />
        <Row icon={CalendarSync} title={t('gcal.title')} value={gcal ? t('gcal.connected') : t('gcal.import')} chevron to="/settings/google-calendar" />
      </Group>
      <SectionTitle title={t('settings.security')} />
      <Group>
        <Row icon={Fullscreen} title={t('lock.unlockTitle')} value={prefs.mode === 'bio' && prefs.credId ? bioName(t) : t('lock.passphrase')} chevron to="/settings/security" />
        <Row icon={KeyRound} title={t('lock.passphrase')} chevron to="/settings/security/passphrase" />
        <Row icon={Currency} title={t('recovery.title')} chevron to="/settings/security/recovery" />
        <Row icon={Timer} title={t('lock.autoLock')} value={autoLockLabel(t, prefs.after)} chevron to="/settings/security" />
      </Group>
      <Button full icon={Lock} className="mt-2.5" variant="soft" onClick={lock}>{t('lock.lockNow')}</Button>
      <SectionTitle title={t('settings.data')} />
      <Group>
        <Row icon={RefreshCw} title={t('sync.title')} value={status.state === 'error' ? t('sync.failed') : agoLabel(t, status.lastSyncAt)} valueTone={status.state === 'error' ? 'bad' : 'ink'} chevron to="/settings/sync" />
        <Row icon={Download} title={t('settings.export')} chevron disabled />
        <Row icon={Upload} title={t('settings.import')} chevron disabled />
      </Group>
      <SectionTitle title={t('settings.account')} />
      <Group>
        <Row icon={Smartphone} title={auth.currentUser?.email ?? ''} sub={`${t('settings.version')} ${__APP_VERSION__}`} />
        <Row icon={LogOut} title={t('settings.signOut')} chevron disabled={blocked} sub={blocked ? t('settings.pendingFirst', { n: fmtNumber(status.pending) }) : undefined} onClick={() => setSheet('signout')} />
        <Row icon={Trash2} title={t('settings.lockDevice')} chevron disabled={blocked} onClick={() => setSheet('leave')} />
      </Group>
    </div>
  );

  return (
    <TabPage title={t('nav.settings')}>
      {wide ? <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-12 px-3">{left}{right}</div> : <>{left}{right}</>}
      {sheet === 'night' && (
        <ChoiceSheet title={t('settings.nightTheme')} value={settings.nightTheme} onClose={() => setSheet(null)} onPick={(v) => void update({ nightTheme: v })}
          options={THEMES.filter((x) => x.dark).map((x) => ({ value: x.slug, label: x.name }))} />
      )}
      {sheet === 'signout' && <ConfirmDialog title={t('settings.signOutQ')} confirm={t('settings.signOut')} tone="primary" icon={LogOut} onClose={() => setSheet(null)} onConfirm={() => void leave(true)} />}
      {sheet === 'leave' && <ConfirmDialog title={t('settings.lockDeviceQ')} confirm={t('settings.lockDevice')} onClose={() => setSheet(null)} onConfirm={() => void leave(false)} />}
    </TabPage>
  );
}

/** ST01: Today cards in order, each on or off. Spending and Needs attention arrive with Money and Home. */
export function TodayCardsPage() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const cards = todayCardsOf(settings);
  const save = (next: { id: TodayCardId; on: boolean }[]) => void update({ todayCards: next });
  return (
    <SubPage title={t('settings.todayCards')} back="/settings">
      <Group>
        <ReorderList items={cards} keyOf={(c) => c.id} onChange={save}>
          {(c, grip) => {
            const mod = CARD_MODULE[c.id];
            const later = LATER_CARDS.includes(c.id) || (!!mod && !moduleOn(settings, mod));
            return (
              <div className={`flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln ${later ? 'later' : ''}`}>
                {grip}
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{t(`today.card_${c.id}`)}</span>
                <Switch on={c.on && !later} disabled={later} label={t(`today.card_${c.id}`)} onChange={(on) => save(cards.map((x) => (x.id === c.id ? { ...x, on } : x)))} />
              </div>
            );
          }}
        </ReorderList>
      </Group>
    </SubPage>
  );
}

/** ST02: currency, date format, week start, language. */
export function GeneralPage() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const [sheet, setSheet] = useState<'currency' | 'date' | 'week' | 'lang' | null>(null);
  const sample = Date.now();
  const dateLabel = (f: 'medium' | 'numeric') => fmtDate(sample, f === 'numeric' ? { day: '2-digit', month: '2-digit', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  const langLabel = (l: string) => (l === 'en' ? 'English' : l === 'id' ? 'Bahasa Indonesia' : t('settings.languageAuto', { lang: t(`languages.${deviceLang()}`) }));
  const close = () => setSheet(null);
  return (
    <SubPage title={t('settings.general')} back="/settings">
      <Group>
        <Row icon={Wallet} title={t('settings.currency')} value={settings.currency} chevron onClick={() => setSheet('currency')} />
        <Row icon={CalendarSync} title={t('settings.dateFormat')} value={dateLabel(settings.dateFormat ?? 'medium')} chevron onClick={() => setSheet('date')} />
        <Row icon={CalendarSync} title={t('settings.weekStart')} value={weekdayNames('long')[settings.weekStart]} chevron onClick={() => setSheet('week')} />
        <Row icon={Settings2} title={t('settings.language')} value={langLabel(settings.locale)} chevron onClick={() => setSheet('lang')} />
      </Group>
      {sheet === 'currency' && <ChoiceSheet title={t('settings.currency')} value={settings.currency} onClose={close} onPick={(currency) => void update({ currency })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />}
      {sheet === 'date' && <ChoiceSheet title={t('settings.dateFormat')} value={settings.dateFormat ?? 'medium'} onClose={close} onPick={(dateFormat) => void update({ dateFormat })} options={(['medium', 'numeric'] as const).map((f) => ({ value: f, label: dateLabel(f) }))} />}
      {sheet === 'week' && <ChoiceSheet title={t('settings.weekStart')} value={settings.weekStart} onClose={close} onPick={(weekStart) => void update({ weekStart })} options={([0, 1] as const).map((d) => ({ value: d, label: weekdayNames('long')[d] }))} />}
      {sheet === 'lang' && <ChoiceSheet title={t('settings.language')} value={settings.locale} onClose={close} onPick={(locale) => void update({ locale })} options={(['auto', 'en', 'id'] as const).map((l) => ({ value: l, label: langLabel(l) }))} />}
    </SubPage>
  );
}

const MODULES: { id: ModuleId; icon: typeof BookOpen; key: string }[] = [
  { id: 'journal', icon: BookOpen, key: 'settings.mod_journal' },
  { id: 'money', icon: Wallet, key: 'nav.money' },
  { id: 'home', icon: Package, key: 'nav.home' },
  { id: 'tools', icon: Wrench, key: 'nav.tools' },
  { id: 'vault', icon: FileLock, key: 'settings.mod_vault' }
];

/** ST03: modules on or off; an off module leaves the tabs, Today, quick capture and search. Vault is greyed until it's built. */
export function ModulesPage() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  return (
    <SubPage title={t('settings.modules')} back="/settings">
      <Group>
        {MODULES.map((m) => {
          const later = LATER_MODULES.includes(m.id);
          return (
            <Row key={m.id} icon={m.icon} title={t(m.key)} className={later ? 'later' : ''}
              right={<Switch on={moduleOn(settings, m.id)} disabled={later} label={t(m.key)} onChange={(on) => void update({ modules: { ...settings.modules, [m.id]: on } })} />} />
          );
        })}
      </Group>
    </SubPage>
  );
}
