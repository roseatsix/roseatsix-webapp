import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useCategories } from '../../app/data';
import { Card, Pill, ScreenHeader } from '../../components/ui';
import { fmtNumber } from '../../i18n/format';

export function CategoriesScreen() {
  const { t } = useTranslation();
  const cats = useCategories();
  const navigate = useNavigate();
  const groups = [cats.active, cats.list.filter((c) => c.data.archived)];
  return (
    <>
      <ScreenHeader back="/journal" title={t('journal.categories')} right={<Pill onClick={() => navigate('/journal/categories/new')}>+ {t('category.new')}</Pill>} />
      {groups.map((g, gi) => g.length > 0 && (
        <Card key={gi} large className="rise overflow-hidden" style={{ '--i': gi + 1 }}>
          {gi === 1 && <h2 className="m-0 px-4 pt-3 pb-1 text-[13px] font-extrabold tracking-[0.04em] text-muted uppercase">{t('category.archived')}</h2>}
          {g.map((c) => (
            <Link key={c.id} to={`/journal/categories/${c.id}`} className="flex min-h-[60px] items-center gap-3 border-b border-line px-4 no-underline last:border-b-0">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold text-white" style={{ background: `var(--${c.data.colour})` }}>{c.data.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[16px] font-bold">{c.data.name}</span>
                <span className="tabular text-[13px] text-muted">{fmtNumber(c.data.prompts.length)} · {t('category.prompts')}</span>
              </span>
              <span aria-hidden="true" className="text-[20px] text-muted">›</span>
            </Link>
          ))}
        </Card>
      ))}
    </>
  );
}
