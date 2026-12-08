import { useEffect, useId, useState } from 'react';
import small from '../theme/gardens/small';

/** Garden art per theme, loaded on demand (each file is one inlined, sway-split SVG group). */
const loaders = import.meta.glob<{ default: string }>(['../theme/gardens/*.ts', '!../theme/gardens/small.ts']);
const cache = new Map<string, string>();

export function useGardenArt(theme: string): string | null {
  const [art, setArt] = useState<string | null>(cache.get(theme) ?? null);
  useEffect(() => {
    if (cache.has(theme)) return setArt(cache.get(theme)!);
    const load = loaders[`../theme/gardens/${theme}.ts`];
    if (!load) return setArt(null);
    let live = true;
    void load().then((m) => {
      cache.set(theme, m.default);
      if (live) setArt(m.default);
    });
    return () => {
      live = false;
    };
  }, [theme]);
  return art;
}

/** Placement of the art (1280 x 720 units) per layout, from design/README.md "Gardens". */
const TREE_SHIFT: Record<string, { phone: number; desktop: number }> = {
  sakura: { phone: -128, desktop: 350 },
  wisteria: { phone: -148, desktop: 340 }
};
function offsets(theme: string, wide: boolean): number[] {
  const tree = TREE_SHIFT[theme];
  if (tree) return [wide ? tree.desktop : tree.phone];
  return wide ? [-2560, -1280, 0, 1280, 2560] : [-1280, 0, 1280];
}

/**
 * The design's hill curves (x -400 to 1700), repeated sideways every 2100 units. Each copy ends at
 * the height the next one starts, so the joins (outside the design's -320 to 1600 view) are smooth.
 */
const BACK = (d: number) => `L${-400 + d} 560 C${-100 + d} 470 ${250 + d} 600 ${600 + d} 520 S${1200 + d} 470 ${1700 + d} 560`;
const FRONT = (d: number) => `L${-400 + d} 650 C${-100 + d} 610 ${250 + d} 690 ${640 + d} 650 S${1250 + d} 620 ${1700 + d} 650`;
const hill = (seg: (d: number) => string) => `M-4600 900 ${[-4200, -2100, 0, 2100, 4200].map(seg).join(' ')} L5900 900Z`;

const STARS = [
  [-300, -30], [-163, 31], [-26, 92], [111, 13], [248, 74], [385, -5], [522, 56],
  [659, -23], [796, 38], [933, 99], [1070, 20], [1207, 81], [1344, 2], [1481, 63]
];

/**
 * The theme's garden scene: sky, stars (dark themes), a drifting cloud, sun or moon, back hill,
 * the swaying garden, front hill. Phone shows the centre of the art; desktop the wide strip.
 * The design's viewBox is fitted to the height ("meet") and the scene carries on sideways
 * (overflow visible), so a wider window shows more garden instead of cropping the sun and clouds.
 */
export function GardenScene({ theme, wide, className, viewBox }: { theme: string; wide: boolean; className?: string; viewBox?: string }) {
  const art = useGardenArt(theme);
  const uid = useId().replace(/:/g, '');
  const top = wide ? -90 : -70;
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMid meet" overflow="visible"
      viewBox={viewBox ?? (wide ? '-320 -90 1920 790' : '180 -70 920 790')}>
      <defs>
        <linearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sk1)" />
          <stop offset="1" stopColor="var(--sk2)" />
        </linearGradient>
      </defs>
      <rect x="-4000" y={top} width="9280" height="790" fill={`url(#sky${uid})`} />
      {[-3562, -1781, 0, 1781, 3562].flatMap((dx) => STARS.map(([x, y]) => <circle key={`${dx}:${x}`} cx={x + dx} cy={y} r="3.2" fill="var(--star)" />))}
      <g className="cl">
        <ellipse cx={wide ? 120 : 280} cy="-20" rx="90" ry="26" fill="var(--card)" opacity=".7" />
        <ellipse cx={wide ? 160 : 320} cy="-40" rx="56" ry="22" fill="var(--card)" opacity=".7" />
      </g>
      <circle cx={wide ? 1380 : 1000} cy="20" r="58" fill="var(--fc)" opacity=".9" />
      <path d={hill(BACK)} fill="var(--h1)" />
      {art && (
        <>
          <defs dangerouslySetInnerHTML={{ __html: art }} />
          {offsets(theme, wide).map((x) => <use key={x} href={`#art-${theme}`} x={x} />)}
        </>
      )}
      <path d={hill(FRONT)} fill="var(--h2)" />
    </svg>
  );
}

/** Theme picker preview (design: a tile with sky/hill bands and the art cropped to 288 90 704 640). */
const PREVIEW_SHIFT: Record<string, number> = { sakura: -240, wisteria: -200 };
export function GardenPreview({ theme, sky }: { theme: string; sky: string }) {
  const art = useGardenArt(theme);
  return (
    <svg className="absolute inset-0 size-full" viewBox="288 90 704 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect x="0" y="0" width="1280" height="720" fill={sky} />
      {art && (
        <>
          <defs dangerouslySetInnerHTML={{ __html: art }} />
          <use href={`#art-${theme}`} x={PREVIEW_SHIFT[theme] ?? 0} />
        </>
      )}
    </svg>
  );
}

/** Lock and setup screens: sky, two hills and four small swaying flowers in the theme colours. */
export function SmallGarden({ height, className }: { height: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const g = height - 430; // the flowers are drawn for a 430-high scene
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 390 ${height}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={`sk${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sk1)" />
          <stop offset="1" stopColor="var(--sk2)" />
        </linearGradient>
      </defs>
      <rect width="390" height={height} fill={`url(#sk${uid})`} />
      <path d={`M0 ${360 + g} C90 ${320 + g} 220 ${390 + g} 390 ${344 + g} V${height} H0Z`} fill="var(--h1)" />
      <path d={`M0 ${394 + g} C110 ${368 + g} 250 ${416 + g} 390 ${386 + g} V${height} H0Z`} fill="var(--h2)" />
      <g transform={`translate(0 ${g})`} dangerouslySetInnerHTML={{ __html: small }} />
    </svg>
  );
}

/** The app icon (design/icon/roseatsix-app-icon.svg): fixed colours, the same in every theme. */
const ICON = '<defs><linearGradient id="XS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD0DA"/><stop offset="1" stop-color="#FFF4F1"/></linearGradient><clipPath id="XC"><rect width="100" height="100" rx="24"/></clipPath></defs><g clip-path="url(#XC)"><rect width="100" height="100" fill="url(#XS)"/><path d="M0 66 C22 52 42 64 60 57 S88 54 100 60 V100 H0Z" fill="#CBE8CF"/><path d="M0 80 C26 69 50 84 76 75 S94 78 100 78 V100 H0Z" fill="#9CD0A8"/><path d="M50 86 C47 74 49 62 50 52" stroke="#6FB483" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M50 74 C58 70 65 71 69 75 C62 80 55 79 50 74Z M50 68 C42 64 35 65 31 69 C38 74 45 73 50 68Z" fill="#6FB483"/><g transform="translate(50 38)"><path d="M0-25 C-8-34-22-33-26-24 C-36-26-42-14-35-5 C-40 4-33 15-23 15 C-21 24-9 28 0 22 C9 28 21 24 23 15 C33 15 40 4 35-5 C42-14 36-26 26-24 C22-33 8-34 0-25Z" fill="#D9536A"/><path d="M-26-24 C-36-26-42-14-35-5 C-31 2-24 4-18 3 C-26-6-28-16-26-24Z M26-24 C36-26 42-14 35-5 C31 2 24 4 18 3 C26-6 28-16 26-24Z" fill="#E46B7D"/><path d="M-18-12 C-14-22 0-26 10-20 C20-22 24-10 16-1 C10 6-4 8-12 4 C-18 1-20-6-18-12Z" fill="#C94960"/><path d="M-11-9 C-7-16 3-18 9-13 C14-11 14-3 8 1 C2 5-7 4-10-1 C-12-4-12-6-11-9Z" fill="#A3283F"/><path d="M-5-8 C-2-12 5-11 6-7 C6-3 0-1-3-3 C-6-4-6-6-5-8Z" fill="#8F2036"/><path d="M-24 6 C-16 14 0 17 16 10 C8 20-14 22-24 6Z" fill="#EE8F9C" opacity=".9"/></g></g><rect x=".75" y=".75" width="98.5" height="98.5" rx="23.5" fill="none" stroke="rgba(58,34,48,.12)" stroke-width="1.5"/>';
export function AppIcon({ size }: { size: number }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="roseatsix" className="shrink-0"
      dangerouslySetInnerHTML={{ __html: ICON.replace(/XS/g, `xs${uid}`).replace(/XC/g, `xc${uid}`) }} />
  );
}
