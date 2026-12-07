import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CloudOff, WifiLow } from 'lucide-react';
import { useReady } from '../../app/session';
import { useOnline, useSyncStatus } from '../../app/useSync';
import { fmtNumber } from '../../i18n/format';

/** SH04: offline (with changes waiting) or a failed sync, above a tab's content. */
export function SyncBanner() {
  const { t } = useTranslation();
  const { engine } = useReady();
  const s = useSyncStatus(engine);
  const online = useOnline();
  if (online && s.state !== 'error') return null;
  const offline = !online || s.state === 'offline';
  return (
    <div className="mb-2 flex items-center gap-3 rounded-[22px] bg-[color-mix(in_srgb,var(--warn)_14%,var(--card))] py-3.5 pr-3.5 pl-[18px] text-ink">
      <span className="flex text-warn">{offline ? <WifiLow size={24} /> : <CloudOff size={24} />}</span>
      <span className="tnum flex-1 text-[15px] font-bold">
        {offline ? (s.pending ? t('sync.offlineWaiting', { n: fmtNumber(s.pending), count: s.pending }) : t('sync.offline')) : t('sync.failed')}
      </span>
      <Link to="/settings/sync" className="inline-flex h-10 items-center rounded-xl bg-bg px-3.5 text-[14px] font-extrabold text-ink no-underline">{t('sync.syncNow')}</Link>
    </div>
  );
}
