import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import small from '../theme/gardens/small';
import { CAT_ART, catTransform, type CatPose } from './catArt';
import iconSvg from '../../design/icon/poppy-the-cat-app-icon.svg?raw';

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
export function GardenScene({ theme, wide, className, viewBox, cat }: { theme: string; wide: boolean; className?: string; viewBox?: string; cat?: CatPose }) {
  const art = useGardenArt(theme);
  const uid = useId().replace(/:/g, '');
  const top = wide ? -90 : -70;
  const [leaving, setLeaving] = useState<CatPose | null>(null);
  // Read in a layout effect: the new page renders before Today unmounts, but its layout effects run
  // after Today's layout cleanups (which hand over the pose), and before paint.
  useLayoutEffect(() => {
    const pose = cat ? null : takeLeavingCat();
    if (pose) setLeaving(pose); // StrictMode runs this twice; the second run finds nothing
  }, []);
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
      {cat ? <Poppy pose={cat} theme={theme} wide={wide} /> : leaving && <Poppy pose={leaving} theme={theme} wide={wide} gone={() => setLeaving(null)} />}
      <path d={hill(FRONT)} fill="var(--h2)" />
    </svg>
  );
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Each tab has its own garden, so leaving Today unmounts the cat at once. Its pose is handed to the
 * next garden that mounts soon after (without a cat of its own), which plays the exit there.
 */
let lastCat: { pose: CatPose; at: number } | null = null;
function takeLeavingCat(): CatPose | null {
  const c = lastCat;
  lastCat = null;
  if (!c || Date.now() - c.at > 1000 || reducedMotion()) return null;
  return c.pose;
}

/**
 * Poppy the cat. Hops up from behind the front hill when the garden appears; when the pose changes
 * (sitting to sleeping or back) the old pose sinks behind the hill and the new one hops up. With
 * `gone` it only sinks (leaving Today), then calls `gone`.
 */
function Poppy({ pose, theme, wide, gone }: { pose: CatPose; theme: string; wide: boolean; gone?: () => void }) {
  const [shown, setShown] = useState(pose);
  const [leaving, setLeaving] = useState(!!gone);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  useEffect(() => {
    if (gone) return;
    if (pose === shown) setLeaving(false);
    else if (reducedMotion()) setShown(pose);
    else setLeaving(true);
  }, [pose, shown, gone]);
  useLayoutEffect(() => {
    lastCat = null;
    return () => {
      if (!gone) lastCat = { pose: shownRef.current, at: Date.now() };
    };
  }, [gone]);
  return (
    <g className="cat" transform={catTransform(shown, theme, wide)}>
      <g key={shown} className={leaving ? 'cat-out' : 'cat-in'} dangerouslySetInnerHTML={{ __html: CAT_ART[shown] }}
        onAnimationEnd={(e) => {
          if (!leaving || e.target !== e.currentTarget) return;
          if (gone) gone();
          else setShown(pose);
        }} />
    </g>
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

/** The app icon (design/icon, built by scripts/build-icons.ts) with the theme's sky and hill colours. */
const ICON = iconSvg
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace('stop-color="#D6E9F5"', 'stop-color="var(--sk1)"')
  .replace('stop-color="#FCF7F0"', 'stop-color="var(--sk2)"')
  .replace('fill="#C9E6B8"', 'fill="var(--h1)"')
  .replace('fill="#9BD07F"', 'fill="var(--h2)"')
  .replace(/(id="|url\(#)ais/g, '$1XS')
  .replace(/(id="|url\(#)aic/g, '$1XC');

export function AppIcon({ size }: { size: number }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Poppy the Cat" className="shrink-0"
      dangerouslySetInnerHTML={{ __html: ICON.replace(/XS/g, `xs${uid}`).replace(/XC/g, `xc${uid}`) }} />
  );
}
