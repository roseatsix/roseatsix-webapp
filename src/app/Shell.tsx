import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isNative } from '../native/platform';
const NativeBridge = lazy(() => import('../native/NativeBridge').then((m) => ({ default: m.NativeBridge })));
import { BookOpen, House, Plus, Settings as Gear, Sun, Wallet, Wrench } from 'lucide-react';
import { AppIcon } from '../components/Garden';
import { useCapture } from '../features/capture/CaptureProvider';
import { Kbd } from './layout';
import { moduleOn, TAB_MODULE, useSettings } from './settings';

const TABS = [
  { to: '/', key: 'nav.today', Icon: Sun, tone: 0 },
  { to: '/journal', key: 'nav.journal', Icon: BookOpen, tone: 1 },
  { to: '/money', key: 'nav.money', Icon: Wallet, tone: 2 },
  { to: '/home', key: 'nav.home', Icon: House, tone: 3 },
  { to: '/tools', key: 'nav.tools', Icon: Wrench, tone: 4 }
] as const;

/** Poppy: one of the four poppy colours per screen for its lone primary button and section links. */
function useScreenColour(pathname: string) {
  useEffect(() => {
    const n = [...pathname].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;
    const r = document.documentElement.style;
    r.setProperty('--pcb', `var(--pc${n})`);
    r.setProperty('--pcbd', `var(--pc${n}d)`);
    r.setProperty('--pcbo', `var(--pc${n}o)`);
  }, [pathname]);
}

/** Routes that show the phone tab bar and quick-capture button. */
const TAB_ROUTES = new Set(['/', '/journal', '/money', '/home', '/tools', '/settings']);

function UpdateBanner() {
  const { t } = useTranslation();
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000);
    }
  });
  if (!needRefresh) return null;
  return (
    <div role="status" className="anim-fade fixed inset-x-3 top-[calc(env(safe-area-inset-top)+10px)] z-50 mx-auto flex max-w-[440px] items-center gap-3 rounded-[20px] bg-ink py-2 pr-2 pl-5 text-[15px] font-bold text-bg lg:right-6 lg:left-auto">
      <span className="flex-1">{t('update.available')}</span>
      <button onClick={() => void updateServiceWorker(true)} className="h-11 rounded-[14px] border-0 bg-transparent px-4 font-extrabold text-bg underline">{t('update.reload')}</button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const capture = useCapture();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onTab = TAB_ROUTES.has(pathname);
  useScreenColour(pathname);
  const { settings } = useSettings();
  const tabs = TABS.filter(({ to }) => !TAB_MODULE[to] || moduleOn(settings, TAB_MODULE[to]!));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'n') {
        e.preventDefault();
        capture.open({ kind: 'menu' });
      } else if (k === 'k') {
        e.preventDefault();
        navigate('/search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capture, navigate]);

  return (
    <>
      {isNative ? <Suspense fallback={null}><NativeBridge /></Suspense> : <UpdateBanner />}

      {/* Desktop sidebar (≥ 1024): icon + name, New, five tabs, Settings at the bottom */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col gap-1.5 px-[18px] pt-7 pb-6 lg:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <AppIcon size={44} />
          <span className="text-[22px] font-extrabold tracking-[-0.02em] whitespace-nowrap">{t('app.name')}</span>
        </div>
        <button onClick={() => capture.open({ kind: 'menu' })}
          className="cap-d mb-4 flex h-[54px] items-center gap-2.5 rounded-full border-0 bg-acc pr-3 pl-[18px] text-[16px] font-bold text-onacc">
          <Plus size={22} />
          <span className="flex-1 text-left">{t('nav.new')}</span>
          <Kbd k="N" onAccent />
        </button>
        <nav aria-label={t('nav.main')} className="flex flex-col gap-1.5">
          {tabs.map(({ to, key, Icon, tone }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => `nv tb-${tone} ${isActive ? 'on' : ''} flex h-[52px] items-center gap-3.5 rounded-full px-[18px] text-[16px] font-bold no-underline`}>
              <Icon size={22} />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="flex-1" />
        <NavLink to="/settings" className={({ isActive }) => `nv tb-5 ${isActive ? 'on' : ''} flex h-[52px] items-center gap-3.5 rounded-full px-[18px] text-[16px] font-bold no-underline`}>
          <Gear size={22} />
          {t('nav.settings')}
        </NavLink>
      </aside>

      {children}

      {onTab && (
        <>
          <button aria-label={t('capture.open')} onClick={() => capture.open({ kind: 'menu' })}
            className="cap fixed right-5 bottom-[calc(104px+env(safe-area-inset-bottom)*0.5)] z-40 flex size-[62px] items-center justify-center rounded-full border-0 bg-acc p-0 text-onacc shadow-[0_14px_28px_-10px_color-mix(in_srgb,var(--acc)_75%,transparent)] lg:hidden">
            <Plus size={30} />
          </button>
          <nav aria-label={t('nav.main')}
            className="fixed inset-x-0 bottom-0 z-40 flex border-t border-ln bg-[color-mix(in_srgb,var(--card)_90%,transparent)] px-2.5 pt-2 pb-[max(22px,env(safe-area-inset-bottom))] backdrop-blur-[22px] lg:hidden">
            {tabs.map(({ to, key, Icon, tone }) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `tb tb-${tone} ${isActive ? 'on' : ''} flex flex-1 flex-col items-center gap-[3px] text-[11.5px] font-bold no-underline`}>
                <span className="ti flex h-[34px] w-[60px] items-center justify-center rounded-full"><Icon size={24} /></span>
                {t(key)}
              </NavLink>
            ))}
          </nav>
        </>
      )}
    </>
  );
}
