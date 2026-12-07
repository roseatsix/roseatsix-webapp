import { useTranslation } from 'react-i18next';
import { useSettings } from '../app/settings';
import { Buddy } from '../components/Buddy';
import { Card, ScreenHeader } from '../components/ui';

export function Placeholder({ titleKey, phase, buddy }: { titleKey: string; phase: number; buddy?: boolean }) {
  const { t } = useTranslation();
  const { settings, theme } = useSettings();
  const showBuddy = buddy && settings.buddy !== 'none';
  return (
    <>
      <ScreenHeader title={t(titleKey)}
        right={showBuddy && settings.buddy !== 'none' ? <Buddy species={settings.buddy} mood={theme.flower === 'moon' ? 'sleep' : 'happy'} size={52} /> : undefined} />
      <Card large className="rise p-5" style={{ '--i': 1 }}>
        <span className="text-[15px] font-bold text-muted">{t('placeholder.phase', { n: phase })}</span>
      </Card>
    </>
  );
}
