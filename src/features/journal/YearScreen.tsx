import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Segmented } from '../../components/Segmented';
import { dayKey } from '../../domain/dates';
import { YearView } from './YearView';

export function YearScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <h1 className="rise m-0 px-1 text-[38px] leading-[1.05] font-extrabold tracking-[-0.8px]">{t('journal.title')}</h1>
      <Segmented label={t('journal.view')} value="year" className="lg:max-w-[360px]"
        onChange={(v) => v === 'day' && navigate('/journal')}
        options={[
          { value: 'day', label: t('journal.day') },
          { value: 'month', label: t('journal.month'), disabled: true, badge: t('tasks.phase3') },
          { value: 'year', label: t('journal.year') }
        ]} />
      <YearView onPickDay={(d) => navigate(`/journal?day=${dayKey(d)}`)} />
    </>
  );
}
