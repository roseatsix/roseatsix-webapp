import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { THEMES } from '../theme/themes';
import { GardenPreview } from './Garden';

/** Garden tiles, 3 columns on phone and 5 on desktop; the chosen one is ringed with a check. */
export function ThemeGrid({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-3 lg:grid-cols-5" role="radiogroup" aria-label={t('settings.theme')}>
      {THEMES.map((th) => {
        const on = th.slug === value;
        const c = th.colors;
        return (
          <button key={th.slug} type="button" role="radio" aria-checked={on} aria-label={th.name} onClick={() => onChange(th.slug)}
            className="flex min-w-0 flex-col items-center gap-2 border-0 bg-transparent p-0 text-ink">
            <span className="relative block aspect-[1.1] w-full overflow-hidden rounded-[22px]"
              style={{ background: `linear-gradient(180deg,${c.sky1} 0 56%,${c.hill1} 56% 74%,${c.hill2} 74%)`, boxShadow: on ? '0 0 0 3px var(--card), 0 0 0 6px var(--ink)' : undefined }}>
              <GardenPreview theme={th.slug} sky="transparent" />
              {on && <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-card"><Check size={14} /></span>}
            </span>
            <span className="text-[14px] font-bold">{th.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** English / Bahasa Indonesia pill switch. */
export function LangSwitch({ value, onChange, surface = 'var(--bg)' }: { value: string; onChange: (v: 'en' | 'id') => void; surface?: string }) {
  return (
    <div className="flex rounded-full p-1" style={{ background: surface }} role="radiogroup">
      {(['en', 'id'] as const).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l} onClick={() => onChange(l)}
          className={`min-h-[46px] flex-1 rounded-full border-0 text-[15px] font-bold ${value === l ? 'bg-acc text-onacc' : 'bg-transparent text-ink'}`}>
          {l === 'en' ? 'English' : 'Bahasa Indonesia'}
        </button>
      ))}
    </div>
  );
}
