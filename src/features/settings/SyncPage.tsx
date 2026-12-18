import { useFiles } from '../../files/FilesProvider';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Check, Clock4, Cloud, CloudOff, CloudUpload, Laptop, RefreshCw, Smartphone, Tablet, WifiLow } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useOnline, useSyncStatus } from '../../app/useSync';
import { Button, Group, Row, SectionTitle } from '../../components/ui';
import type { DeviceInfoData, LocalRecord } from '../../db/types';
import { fmtNumber } from '../../i18n/format';
import { agoLabel } from './common';

const KIND_ICON = { phone: Smartphone, tablet: Tablet, laptop: Laptop };

/** ST07: sync status, changes waiting, devices; SH05 when the last sync failed. */
export function SyncPage() {
  const files = useFiles();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { engine, remote, db } = useReady();
  const { settings } = useSettings();
  const s = useSyncStatus(engine);
  const online = useOnline();
  const me = useLiveQuery(async () => ((await db.device.get('deviceId'))?.v as string | undefined) ?? null, [db]);
  const devices = (useLiveQuery(() => db.deviceInfo.toArray(), [db]) ?? []) as LocalRecord<DeviceInfoData>[];
  const syncNow = () => void engine.sync();
  const busy = s.state === 'syncing';

  if (s.state === 'error' && online)
    return (
      <SubPage narrow title={t('sync.title')} back="/settings">
        <div className="flex flex-col items-center pt-24 pb-5">
          <span className="flex size-[104px] items-center justify-center rounded-full bg-(--in) text-acc"><CloudOff size={48} /></span>
          <div className="mt-[22px] text-[22px] font-extrabold">{t('sync.failed')}</div>
        </div>
        <div className="mt-2.5 flex flex-col gap-2.5">
          <Button size="lg" full icon={RefreshCw} disabled={busy} onClick={syncNow}>{t('sync.retry')}</Button>
          <Button size="lg" full variant="soft" icon={WifiLow} onClick={() => navigate('/')}>{t('sync.workOffline')}</Button>
        </div>
        <SectionTitle title={t('sync.details')} />
        <Group>
          <Row icon={Clock4} title={t('sync.lastSynced')} value={agoLabel(t, s.lastSyncAt)} />
          {s.lastError && <Row icon={CloudOff} title={t('sync.error')} sub={s.lastError} />}
        </Group>
      </SubPage>
    );

  const ok = online && s.state !== 'offline';
  return (
    <SubPage narrow title={t('sync.title')} back="/settings"
      footer={<Button size="lg" full icon={RefreshCw} disabled={busy || !online} onClick={syncNow}>{busy ? t('sync.syncing') : t('sync.syncNow')}</Button>}>
      <div className="flex items-center gap-3.5 rounded-[26px] bg-(--in) p-[18px]">
        <span className={`flex size-[52px] items-center justify-center rounded-full text-white ${ok ? 'bg-ok' : 'bg-warn'}`}>{ok ? <Check size={28} /> : <WifiLow size={28} />}</span>
        <div className="flex-1">
          <div className="text-[20px] font-extrabold">{ok ? (busy ? t('sync.syncing') : t('sync.synced')) : t('sync.offline')}</div>
          <div className="tnum text-[14px] text-mut">{agoLabel(t, s.lastSyncAt)}</div>
        </div>
      </div>
      <SectionTitle title={t('sync.waiting')} />
      <Group>
        <Row icon={RefreshCw} title={t('sync.toSend')} value={fmtNumber(s.pending)} />
        <Row icon={CloudUpload} title={t('files.waiting')} value={fmtNumber(files.pending)}
          onClick={files.pending && !files.busy ? () => void files.connect() : undefined} />
      </Group>
      <SectionTitle title={t('sync.devices')} />
      <Group>
        {devices
          .filter((d) => !d.deleted)
          .sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : b.data.lastSeen - a.data.lastSeen))
          .map((d) => (
            <Row key={d.id} icon={KIND_ICON[d.data.kind] ?? Smartphone} title={d.id === me ? t('sync.thisDevice', { name: d.data.name }) : d.data.name}
              value={d.id === me ? t('sync.now') : agoLabel(t, d.data.lastSeen)} />
          ))}
      </Group>
      <SectionTitle title={t('sync.details')} />
      <Group>
        <Row title={t('settings.pushed')} value={fmtNumber(s.pushed)} />
        <Row title={t('settings.pulled')} value={fmtNumber(s.pulled)} />
        <Row title={t('settings.conflicts')} value={fmtNumber(s.conflicts)} />
        <Row title={t('settings.errors')} value={fmtNumber(s.errors)} valueTone={s.errors ? 'bad' : 'ink'} />
        <Row title={`${t('settings.reads')} / ${t('settings.writes')}`} value={`${fmtNumber(remote.usage.reads)} / ${fmtNumber(remote.usage.writes)}`} />
      </Group>
      <SectionTitle title={t('sync.more')} />
      <Group>
        <Row icon={Cloud} title={t('sync.backup')} value={settings.backup?.weekly === false ? t('common.off') : t('sync.weekly')} chevron to="/settings/backup" />
      </Group>
    </SubPage>
  );
}
