import { SyncBanner } from '../features/sync/SyncBanner';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowDown, Bell, Check, ChevronLeft, CloudOff, Command, RefreshCw, Search, Settings as Gear } from 'lucide-react';
import { keepsScroll, usePageGestures, type PullStage } from './gestures';
import { fmtTime } from '../i18n/format';
import { GardenScene } from '../components/Garden';
import type { CatPose } from '../components/catArt';
import { IconButton } from '../components/ui';
import { useIsDesktop } from '../screens/useIsDesktop';
import { useSettings } from './settings';

/**
 * Page layouts from design/README.md "Header":
 * - TabPage: garden scene → white sheet that scrolls over it → top bar that collapses into glass.
 * - SubPage: sky gradient, small top bar with back, sheet from the top (phone); split view on desktop.
 */


/** Collapse progress p = scrollY / distance (0–1) as --p on <html>. */
function useCollapse(distance: number) {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const set = () => {
      raf = 0;
      root.style.setProperty('--p', Math.max(0, Math.min(1, window.scrollY / distance)).toFixed(3));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(set);
    };
    set();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
      root.style.setProperty('--p', '0');
    };
  }, [distance]);
}

/** Switching tab or page resets scroll to the top (a swipe keeps the position). */
export function useScrollReset() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (!keepsScroll()) window.scrollTo(0, 0);
  }, [pathname]);
}

function BarLayers({ rounded }: { rounded?: boolean }) {
  return (
    <>
      <span className={`absolute inset-0 -z-20 bg-sk1 opacity-[calc(1-var(--p)*4)] ${rounded ? 'rounded-[inherit]' : ''}`} />
      <span className="absolute inset-0 -z-10 bg-[color-mix(in_srgb,var(--sk1)_62%,transparent)] opacity-[calc(var(--p)*4)] backdrop-blur-[10px] backdrop-saturate-150" />
      <span className="absolute inset-x-0 bottom-0 -z-10 h-px bg-(--gl) opacity-[calc((var(--p)-.94)*16)]" />
    </>
  );
}

/** Desktop search field in the bar (opens search). */
function SearchField() {
  const { t } = useTranslation();
  return (
    <Link to="/search" className="flex h-[50px] w-[340px] items-center gap-2.5 rounded-full bg-card pr-3.5 pl-[18px] text-mut no-underline">
      <Search size={20} />
      <span className="flex-1 text-[15px]">{t('search.title')}</span>
      <Kbd k="K" />
    </Link>
  );
}

export function Kbd({ k, onAccent }: { k: string; onAccent?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-[3px] rounded-lg px-2 py-1 text-[12px] font-bold ${onAccent ? 'bg-[color-mix(in_srgb,var(--onacc)_22%,transparent)]' : 'bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]'}`}>
      <Command size={12} />
      {k}
    </span>
  );
}

function DesktopActions({ extra }: { extra?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <>
      {extra}
      <SearchField />
      <IconButton icon={Bell} label={t('settings.notifications')} to="/settings/notifications" />
    </>
  );
}

interface TabPageProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Extra bar actions before the defaults. */
  actions?: ReactNode;
  /** Hide the default search/settings buttons (e.g. on Settings itself). */
  noDefaults?: boolean;
  /** Poppy the cat in the garden (Today only). */
  cat?: CatPose;
  /** Greys the content (tabs of later phases). */
  later?: boolean;
}

/** Pull-to-sync indicator in the sky under the top bar (GP1 to GP5). */
function PullIndicator({ pull, stage, doneAt, onFailed }: { pull: number; stage: PullStage; doneAt: number | null; onFailed: () => void }) {
  const { t } = useTranslation();
  if (stage === 'idle') return null;
  const icon = {
    pull: <ArrowDown size={22} style={{ transform: `rotate(${Math.min(180, (pull / 90) * 180)}deg)` }} />,
    release: <ArrowDown size={22} style={{ transform: 'rotate(180deg)' }} />,
    syncing: <RefreshCw size={22} className="motion-safe:animate-spin" />,
    done: <Check size={22} />,
    failed: <CloudOff size={22} />,
    offline: <CloudOff size={22} />
  }[stage];
  const text = stage === 'done' ? t('pull.done', { time: fmtTime(doneAt ?? Date.now()) }) : t(`pull.${stage}`);
  const body = (
    <>
      <span className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--card)_70%,transparent)]">{icon}</span>
      <span className="text-[13px] font-extrabold tracking-[0.01em]">{text}</span>
    </>
  );
  const cls = 'fixed inset-x-0 top-[calc(92px+env(safe-area-inset-top))] z-20 mx-auto flex w-max flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-ink';
  return stage === 'failed' ? (
    <button type="button" onClick={onFailed} className={cls} role="status">{body}</button>
  ) : (
    <div className={`${cls} pointer-events-none`} role="status" style={{ opacity: stage === 'pull' ? Math.min(1, pull / 40) : 1 }}>{body}</div>
  );
}

export function TabPage({ title, subtitle, children, actions, noDefaults, later, cat }: TabPageProps) {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const { theme } = useSettings();
  const { pathname } = useLocation();
  const onSettings = pathname === '/settings';
  // The gear on Settings closes it (back to the previous page).
  const leave = useBack();
  const navigate = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  const g = usePageGestures(!wide, content);
  const dragging = g.stage === 'pull' || g.stage === 'release';
  const shift = { transform: g.pull ? `translateY(${g.pull}px)` : undefined, transition: dragging ? 'none' : 'transform .25s cubic-bezier(.2,.8,.2,1)' };
  useCollapse(wide ? 466 : 331);
  useScrollReset();

  if (wide)
    return (
      <div className="app relative">
        <div className="fixed top-5 right-6 left-[272px] z-0 h-[522px] overflow-hidden rounded-[44px] bg-sk1">
          <GardenScene theme={theme.slug} wide cat={cat} className="absolute top-[112px] left-0 h-[410px] w-full" />
        </div>
        <div className="relative z-[1] pl-[248px]">
          <div className="h-[542px]" />
          <div className="wide-sheet relative min-h-[calc(100dvh-76px)] rounded-t-[calc(44px*(1-var(--p)))] bg-bg pt-9 pr-9 pb-16 pl-6">
            <SyncBanner />
            <div className={`mx-auto max-w-[1240px] ${later ? 'later' : ''}`}>{children}</div>
          </div>
        </div>
        <div className="pointer-events-none fixed top-[calc(20px-var(--p)*20px)] right-[calc(24px-var(--p)*24px)] left-[calc(272px-var(--p)*24px)] z-30 flex h-[calc(112px-var(--p)*36px)] items-center gap-4 rounded-t-[calc(44px-var(--p)*44px)] pr-9 pl-3 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          <div className="min-w-0 flex-1">
            <h1 className="m-0 text-[calc(44px-var(--p)*20px)] leading-[1.05] font-extrabold tracking-[-0.035em] whitespace-nowrap">{title}</h1>
            {subtitle && (
              <div className="tnum mt-[calc(4px*(1-var(--p)))] max-h-[calc(22px*(1-var(--p)))] overflow-hidden text-[15px] font-bold whitespace-nowrap text-mut opacity-[calc(1-var(--p)*1.6)]">{subtitle}</div>
            )}
          </div>
          {!noDefaults ? <DesktopActions extra={actions} /> : actions}
          <BarLayers rounded />
        </div>
      </div>
    );

  return (
    <div className="app relative">
      <div className="fixed inset-x-0 top-0 z-0 h-[calc(423px+env(safe-area-inset-top))] bg-sk1" />
      <div className="fixed inset-x-0 top-0 z-0 h-[calc(423px+env(safe-area-inset-top))]" style={shift}>
        <GardenScene theme={theme.slug} wide={false} cat={cat} className="absolute top-[calc(88px+env(safe-area-inset-top))] left-0 h-[335px] w-full" />
      </div>
      <PullIndicator pull={g.pull} stage={g.stage} doneAt={g.doneAt} onFailed={() => { g.dismiss(); navigate('/settings/sync'); }} />
      <div className="relative z-[1]" style={shift}>
        <div className="h-[calc(395px+env(safe-area-inset-top))]" />
        <div className="relative min-h-[calc(100dvh-64px-env(safe-area-inset-top))] overflow-x-clip rounded-t-[calc(40px*(1-var(--p)))] bg-card px-[22px] pt-[26px] pb-[130px]">
          <SyncBanner />
          <div ref={content} className={later ? 'later' : ''}>{children}</div>
        </div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex h-[calc(88px-var(--p)*24px+env(safe-area-inset-top))] items-center gap-2 pt-[env(safe-area-inset-top)] pr-3 pl-[22px] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-[calc(38px-var(--p)*16px)] leading-[1.05] font-extrabold tracking-[-0.035em]">{title}</h1>
          {subtitle && (
            <div className="tnum mt-[calc(4px*(1-var(--p)))] max-h-[calc(22px*(1-var(--p)))] overflow-hidden text-[15px] font-bold whitespace-nowrap text-mut opacity-[calc(1-var(--p)*1.6)]">{subtitle}</div>
          )}
        </div>
        {actions}
        {!noDefaults && (
          <>
            <IconButton icon={Search} label={t('search.title')} to="/search" />
            {onSettings ? (
              <IconButton icon={Gear} label={t('nav.settings')} onClick={leave} className="bg-acc text-onacc" />
            ) : (
              <IconButton icon={Gear} label={t('nav.settings')} to="/settings" />
            )}
          </>
        )}
        <BarLayers />
      </div>
    </div>
  );
}

interface SubPageProps {
  title: string;
  /** Where back goes; default: history back (or /). */
  back?: string;
  /** Back handled by the page (a sub-screen inside it). */
  onBack?: () => void;
  actions?: ReactNode;
  children: ReactNode;
  /** Sticky glass footer with the main action (Save). */
  footer?: ReactNode;
  /** Desktop: content under the bar (e.g. a segmented switch). */
  barExtra?: ReactNode;
  /** Desktop: a single column of rows or a form, kept to 760 px instead of the whole sheet. */
  narrow?: boolean;
}

export function useBack(back?: string) {
  const navigate = useNavigate();
  return () => {
    if (back) navigate(back);
    else if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };
}

/** Phone: gradient sky, 64 px bar with back + 22 px title, sheet from the top. Desktop: split-view frame. */
export function SubPage({ title, back, onBack, actions, children, footer, barExtra, narrow }: SubPageProps) {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const historyBack = useBack(back);
  const goBack = onBack ?? historyBack;
  useScrollReset();

  if (wide)
    return (
      <div className="app relative min-h-dvh">
        <div className="fixed inset-0 -z-0 bg-[linear-gradient(var(--sk1),var(--sk2))_0_0/100%_190px_no-repeat,var(--bg)]" />
        <div className="fixed top-0 right-6 left-[272px] z-30 flex h-[76px] items-center gap-3">
          <IconButton icon={ChevronLeft} size={28} label={t('common.back')} onClick={goBack} />
          <h1 className="m-0 min-w-0 flex-1 truncate text-[24px] font-extrabold tracking-[-0.035em]">{title}</h1>
          {barExtra}
          {actions}
          <SearchField />
          <IconButton icon={Bell} label={t('settings.notifications')} to="/settings/notifications" />
        </div>
        <div className="relative z-[1] pt-16 pl-[248px]">
          <div className="wide-sheet min-h-[calc(100dvh-64px)] bg-bg pt-[34px] pr-9 pb-10 pl-[60px]">
            <div className={narrow ? 'max-w-[760px]' : 'max-w-[1240px]'}>{children}</div>
            {footer && <div className="mt-6 flex max-w-[520px] gap-2.5">{footer}</div>}
          </div>
        </div>
      </div>
    );

  return (
    <div className="app relative min-h-dvh">
      <div className="fixed inset-0 z-0 bg-[linear-gradient(var(--sk1),var(--sk2))]" />
      <div className="fixed inset-x-0 top-0 z-30 flex h-[calc(64px+env(safe-area-inset-top))] items-center gap-1.5 bg-sk1 px-2.5 pt-[env(safe-area-inset-top)]">
        <IconButton icon={ChevronLeft} size={28} label={t('common.back')} onClick={goBack} />
        <h1 className="m-0 min-w-0 flex-1 truncate text-[22px] font-extrabold tracking-[-0.035em]">{title}</h1>
        {actions}
      </div>
      <div className="relative z-[1] pt-[calc(60px+env(safe-area-inset-top))]">
        <div className={`min-h-[calc(100dvh-60px-env(safe-area-inset-top))] bg-card px-[22px] pt-6 ${footer ? 'pb-[130px]' : 'pb-10'}`}>{children}</div>
      </div>
      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t border-ln bg-[color-mix(in_srgb,var(--card)_92%,transparent)] px-[22px] pt-3.5 pb-[max(30px,env(safe-area-inset-bottom))] backdrop-blur-[18px]">
          {footer}
        </div>
      )}
    </div>
  );
}
