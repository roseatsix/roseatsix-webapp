import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { resolveLang, type Lang } from '../i18n';
import i18n from '../i18n';
import type { LocalRecord, ModuleId, SettingsData, TodayCardId } from '../db/types';
import { DEFAULT_NIGHT_THEME, DEFAULT_THEME, themeBySlug, type ThemeInfo } from '../theme/themes';
import type { Repo } from '../db/repo';

export const DEFAULT_SETTINGS: SettingsData = {
  theme: DEFAULT_THEME,
  nightTheme: DEFAULT_NIGHT_THEME,
  autoNight: false,
  locale: 'auto',
  currency: 'IDR',
  weekStart: 0
};

const CACHE = 'roseatsix.ui';

/** Appearance cached outside the encrypted store so sign-in/unlock screens and first paint match. */
type UiCache = Pick<SettingsData, 'theme' | 'nightTheme' | 'autoNight' | 'locale'>;
export function readUiCache(): UiCache {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(CACHE) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const UI_EVENT = 'roseatsix-ui';
/** Before unlock (Setup step 1): change the cached appearance and repaint. */
export function writeUiCache(patch: Partial<UiCache>) {
  localStorage.setItem(CACHE, JSON.stringify({ ...readUiCache(), ...patch }));
  window.dispatchEvent(new Event(UI_EVENT));
}

function useDarkMode() {
  const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(mq?.matches ?? false);
  useEffect(() => {
    if (!mq) return;
    const on = () => setDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [mq]);
  return dark;
}

/** Applies theme + language to the document. */
export function useApplyAppearance(s: UiCache): { theme: ThemeInfo; lang: Lang } {
  const systemDark = useDarkMode();
  const theme = themeBySlug(s.autoNight && systemDark ? s.nightTheme : s.theme);
  const lang = resolveLang(s.locale);
  useEffect(() => {
    document.documentElement.dataset.theme = theme.slug;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.sky1 ?? theme.colors.bg ?? '#ffffff');
  }, [theme]);
  useEffect(() => {
    if (i18n.language !== lang) void i18n.changeLanguage(lang);
  }, [lang]);
  useEffect(() => {
    localStorage.setItem(CACHE, JSON.stringify({ theme: s.theme, nightTheme: s.nightTheme, autoNight: s.autoNight, locale: s.locale }));
  }, [s.theme, s.nightTheme, s.autoNight, s.locale]);
  return { theme, lang };
}

interface SettingsCtx {
  settings: SettingsData;
  theme: ThemeInfo;
  lang: Lang;
  update: (patch: Partial<SettingsData>) => Promise<void>;
}
const Ctx = createContext<SettingsCtx | null>(null);
export const useSettings = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSettings outside SettingsProvider');
  return c;
};

/** Settings live in the encrypted, synced `settings/main` record. */
export function SettingsProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const rec = useLiveQuery(() => repo.db.settings.get('main'), [repo]) as LocalRecord<SettingsData> | undefined;
  const settings: SettingsData = { ...DEFAULT_SETTINGS, ...readUiCache(), ...(rec && !rec.deleted ? rec.data : {}) };
  const { theme, lang } = useApplyAppearance(settings);
  const update = async (patch: Partial<SettingsData>) => {
    await repo.put<SettingsData>('settings', 'main', { ...settings, ...patch });
  };
  return <Ctx.Provider value={{ settings, theme, lang, update }}>{children}</Ctx.Provider>;
}

/** For screens before unlock: appearance from the local cache only. */
export function PreUnlockAppearance({ children }: { children: (theme: ThemeInfo) => ReactNode }) {
  const [ui, setUi] = useState(readUiCache);
  useEffect(() => {
    const on = () => setUi(readUiCache());
    window.addEventListener(UI_EVENT, on);
    return () => window.removeEventListener(UI_EVENT, on);
  }, []);
  const { theme } = useApplyAppearance(ui);
  return <>{children(theme)}</>;
}

/** Modules not built yet: greyed in Modules settings, always off. */
export const LATER_MODULES: ModuleId[] = ['vault'];
export const moduleOn = (s: SettingsData, id: ModuleId) => !LATER_MODULES.includes(id) && s.modules?.[id] !== false;
/** The module each bottom tab belongs to (Today always shows). */
export const TAB_MODULE: Record<string, ModuleId | null> = { '/': null, '/journal': 'journal', '/money': 'money', '/home': 'home', '/tools': 'tools' };
/** Today cards that belong to a module. */
export const CARD_MODULE: Partial<Record<TodayCardId, ModuleId>> = { spending: 'money', needsAttention: 'home' };

export const TODAY_CARD_IDS: TodayCardId[] = ['nextUp', 'habits', 'daySummary', 'spending', 'needsAttention'];
/** Phase 4+ cards: listed in Today cards settings, greyed, never shown on Today yet. */
export const LATER_CARDS: TodayCardId[] = [];

/** Today cards in the user's order, with any missing ones appended (on). */
export function todayCardsOf(s: SettingsData): { id: TodayCardId; on: boolean }[] {
  const list = (s.todayCards ?? []).filter((c) => TODAY_CARD_IDS.includes(c.id));
  // Spending and Needs attention start hidden (ST01).
  for (const id of TODAY_CARD_IDS) if (!list.some((c) => c.id === id)) list.push({ id, on: id !== 'spending' && id !== 'needsAttention' });
  return list;
}
