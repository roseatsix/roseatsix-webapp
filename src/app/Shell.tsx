import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Bloom } from '../components/Garden';
import { HomeIcon, JournalIcon, MoneyIcon, PlusIcon, SettingsIcon, TaskIcon, TodayIcon, ToolsIcon } from '../components/Icons';
import { Pill } from '../components/ui';
import { useCapture } from '../features/capture/CaptureProvider';
import { useSettings } from './settings';

const TABS = [
  { to: '/', key: 'nav.today', Icon: TodayIcon },
  { to: '/journal', key: 'nav.journal', Icon: JournalIcon },
  { to: '/money', key: 'nav.money', Icon: MoneyIcon },
  { to: '/home', key: 'nav.home', Icon: HomeIcon },
  { to: '/tools', key: 'nav.tools', Icon: ToolsIcon }
] as const;
// Desktop sidebar adds Tasks after Today.
const SIDEBAR = [TABS[0], { to: '/tasks', key: 'nav.tasks', Icon: TaskIcon }, ...TABS.slice(1)] as const;

function UpdateBanner() {
  const { t } = useTranslation();
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Check for a new version every hour while open.
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000);
    }
  });
  if (!needRefresh) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-50 mx-auto flex max-w-[440px] items-center justify-between gap-3 rounded-full border border-border bg-card py-1.5 pr-1.5 pl-5 shadow-float lg:right-6 lg:left-auto">
      <span className="text-[15px] font-bold">{t('update.available')}</span>
      <Pill onClick={() => void updateServiceWorker(true)}>{t('update.reload')}</Pill>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { theme } = useSettings();
  const capture = useCapture();
  const navigate = useNavigate();
  const openCapture = () => capture.open({ kind: 'journal' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'n') {
        e.preventDefault();
        capture.open({ kind: 'journal' });
      } else if (k === 'j') {
        e.preventDefault();
        navigate('/journal');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capture, navigate]);

  return (
    <div className="flex min-h-dvh">
      <UpdateBanner />

      {/* Desktop sidebar (>= 1024 px) */}
      <aside className="sticky top-0 z-10 hidden h-dvh w-[236px] shrink-0 flex-col gap-1.5 px-4 py-7 lg:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-[18px]">
          <Bloom theme={theme} size={30} />
          <span className="text-[20px] font-extrabold tracking-[-0.2px]">{t('app.name')}</span>
        </div>
        <button onClick={openCapture} className="mb-3.5 flex h-[46px] items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-bold text-on shadow-card">
          <PlusIcon size={18} />
          {t('nav.new')} <span className="text-[13px] font-semibold opacity-75">{navigator.platform.startsWith('Mac') ? '⌘N' : 'Ctrl N'}</span>
        </button>
        <nav aria-label={t('nav.main')} className="flex flex-col gap-1">
          {SIDEBAR.map(({ to, key, Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => `flex h-11 items-center gap-3 rounded-full px-3.5 text-[15px] no-underline ${isActive ? 'bg-tint font-extrabold text-accent' : 'font-semibold text-text'}`}>
              <Icon size={20} />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="flex-1" />
        <NavLink to="/settings"
          // Card surface so it stays readable over the garden at the bottom of Today.
          className={({ isActive }) => `flex h-11 items-center gap-3 rounded-full border px-3.5 text-[15px] font-semibold no-underline shadow-card ${isActive ? 'border-accent bg-tint text-accent' : 'border-border bg-card text-text'}`}>
          <SettingsIcon size={20} />
          {t('nav.settings')}
        </NavLink>
      </aside>

      <main className="relative z-[1] min-w-0 flex-1 px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[170px] lg:px-8 lg:pt-7 lg:pb-[250px]">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-4 lg:mx-0 lg:gap-5">{children}</div>
      </main>

      {/* Phone: quick-capture button + floating tab bar */}
      <button aria-label={t('capture.open')} onClick={openCapture}
        className="fixed right-5 bottom-[calc(104px+env(safe-area-inset-bottom)*0.5)] z-30 flex size-[58px] items-center justify-center rounded-full bg-accent text-on shadow-float lg:hidden">
        <PlusIcon />
      </button>
      <nav aria-label={t('nav.main')}
        className="blur-bar fixed inset-x-3.5 bottom-[max(26px,env(safe-area-inset-bottom))] z-30 grid h-[66px] grid-cols-5 rounded-full border border-border bg-bar p-1 shadow-float lg:hidden">
        {TABS.map(({ to, key, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'}
            className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] no-underline ${isActive ? 'bg-tint font-bold text-accent' : 'font-medium text-text'}`}>
            <Icon />
            {t(key)}
          </NavLink>
        ))}
      </nav>

    </div>
  );
}
