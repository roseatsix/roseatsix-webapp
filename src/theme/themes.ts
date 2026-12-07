import tokens from '../../design/tokens.json';

export interface ThemeInfo {
  name: string; // display name, e.g. "Moonflower"
  slug: string; // data-theme value and garden art key, e.g. "moonflower"
  dark: boolean;
  colors: Record<string, string | null>;
}

export const THEMES: ThemeInfo[] = Object.entries(tokens.themes).map(([slug, t]) => ({
  name: t.name,
  slug,
  dark: t.mode === 'dark',
  colors: t.colors as Record<string, string | null>
}));

export const DEFAULT_THEME = tokens.defaultTheme;
export const DEFAULT_NIGHT_THEME = 'moonflower';

export function themeBySlug(slug: string): ThemeInfo {
  return THEMES.find((t) => t.slug === slug) ?? THEMES.find((t) => t.slug === DEFAULT_THEME)!;
}

/** Category colours from the design (defaults for Work, Travel, Eat, Personal, Health). */
export const CATEGORY_COLORS = tokens.categoryColors as Record<string, string>;
