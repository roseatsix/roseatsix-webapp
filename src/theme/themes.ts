import tokens from '../../design/tokens.json';

export type Flower = 'rose' | 'sakura' | 'lavender' | 'sunflower' | 'melati' | 'lotus' | 'moon' | 'none';

export interface ThemeInfo {
  name: string; // as in tokens.json, e.g. "Office Night"
  slug: string; // data-theme value, e.g. "office-night"
  flower: Flower;
  dark: boolean;
  colors: Record<string, string>;
}

export const slugOf = (name: string) => name.toLowerCase().replace(/\s+/g, '-');

export const THEMES: ThemeInfo[] = Object.entries(tokens.themes).map(([name, t]) => ({
  name,
  slug: slugOf(name),
  flower: t.flower as Flower,
  dark: t.dark,
  colors: t.colors as Record<string, string>
}));

export const DEFAULT_THEME = 'rose';
export const DEFAULT_NIGHT_THEME = 'moonflower';

export function themeBySlug(slug: string): ThemeInfo {
  return THEMES.find((t) => t.slug === slug) ?? THEMES[0];
}
