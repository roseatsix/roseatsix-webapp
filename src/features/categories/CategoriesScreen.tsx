import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useCategories } from '../../app/data';
import { ChevronIcon, PlusIcon } from '../../components/Icons';
import { PageSky, TopBar } from '../../components/TopBar';
import { fmtNumber } from '../../i18n/format';

export function CategoriesScreen() {
  const { t } = useTranslation();
  const cats = useCategories();
  const navigate = useNavigate();
  const groups = [cats.active, cats.list.filter((c) => c.data.archived)];
  return (
    <div className="relative mx-auto flex w-full max-w-[640px] flex-col gap-3.5 lg:mx-0">
      <PageSky />
      <TopBar fallback="/journal" right={
        <button aria-label={t('category.new')} onClick={() => navigate('/journal/categories/new')} className="flex size-11 items-center justify-center rounded-full bg-accent text-on shadow-[0_2px_8px_var(--shadow)]"><PlusIcon size={20} /></button>
      } />
      <h1 className="relative m-0 px-1 text-[28px] font-extrabold">{t('journal.catsPrompts')}</h1>
      {groups.map((g, gi) => g.length > 0 && (
        <section key={gi} className="group-rows relative overflow-hidden rounded-[26px] border border-border bg-card" style={{ animation: `rise .6s cubic-bezier(.2,.8,.2,1) ${0.05 + gi * 0.07}s both` }}>
          {gi === 1 && <h2 className="m-0 px-4 pt-3 pb-1 text-[13px] font-extrabold tracking-[0.04em] text-muted uppercase">{t('category.archived')}</h2>}
          {g.map((c) => (
            <Link key={c.id} to={`/journal/categories/${c.id}`} className="flex min-h-[60px] items-center gap-3 px-4 no-underline">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full text-[16px] font-extrabold text-on" style={{ background: `var(--${c.data.colour})` }}>{c.data.name.charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{c.data.name}</span>
              <span className="tabular flex items-center gap-1.5 text-[15px] text-muted">{fmtNumber(c.data.prompts.length)}<ChevronIcon /></span>
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}
