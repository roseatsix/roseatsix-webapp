import { useTranslation } from 'react-i18next';
import { useNow } from '../../app/data';
import { Group, Row } from '../../components/ui';
import { daysLeft, RENEWAL_TYPES, splitDocs } from '../../domain/vault';
import { fmtNumber } from '../../i18n/format';
import { TYPE_ICON, useVaultDocs } from './data';

const BASE = '/tools/vault';

/** Days left as "6 d" (red when 7 or fewer, or past). */
export function DaysLeft({ at, now, always }: { at: number; now: number; always?: boolean }) {
  const { t } = useTranslation();
  const d = daysLeft(at, now);
  if (!always && d > 60) return null;
  return <span className={`tnum text-[15px] font-bold whitespace-nowrap ${d <= 7 ? 'text-bad' : ''}`}>{d < 0 ? t('vault.expired') : t('dur.d', { d: fmtNumber(d) })}</span>;
}

/** Tools tab: documents with an expiry date, soonest first, with days left. */
export function VaultRows({ max = 4 }: { max?: number }) {
  const { t } = useTranslation();
  const now = useNow();
  const docs = useVaultDocs();
  const { expiring } = splitDocs(docs.list);
  if (!expiring.length) return <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('vault.noExpiring')}</p>;
  return (
    <Group className="grp">
      {expiring.slice(0, max).map((d) => (
        <Row key={d.id} icon={TYPE_ICON[d.data.type]} title={d.data.title} sub={t(RENEWAL_TYPES.includes(d.data.type) ? 'vault.renewal' : 'vault.expiry')}
          value={<DaysLeft at={d.data.expiresAt!} now={now} always />} to={`${BASE}/${d.id}`} />
      ))}
    </Group>
  );
}

