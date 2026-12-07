import { useTranslation } from 'react-i18next';
import { TabPage } from '../app/layout';

/** Money, Home and Tools until their phases: the title over the garden and an empty, greyed sheet. */
export function Later({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <TabPage title={t(titleKey)} later>
      <div className="h-[40vh]" aria-hidden="true" />
    </TabPage>
  );
}
