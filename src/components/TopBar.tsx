import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { BackIcon } from './Icons';

/** Back · centre · action row (design TaskS / CategoryS). Back returns to the previous screen, else to `fallback`. */
export function TopBar({ fallback, center, right }: { fallback: string; center?: ReactNode; right?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const back = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(fallback));
  return (
    <div className="sticky top-[max(12px,env(safe-area-inset-top))] z-20 flex items-center justify-between gap-2 lg:static">
      <button aria-label={t('common.back')} onClick={back}
        className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-text shadow-[0_2px_8px_var(--shadow)]">
        <BackIcon />
      </button>
      {center}
      <div className="flex min-w-11 justify-end">{right}</div>
    </div>
  );
}

/** Soft sky glow at the top of a page (design TaskS / CategoryS backgrounds). */
export function PageSky() {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[260px]" style={{ background: 'radial-gradient(120% 100% at 50% 0%, var(--sky), transparent 70%)' }} />;
}
