import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import small from '../theme/gardens/small';
import { CAT_ART, catTransform, type CatPose } from './catArt';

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

/** The app icon (design/icon/poppy-the-cat-app-icon.svg): the cat and poppies on the active theme's sky and hills. */
const ICON = "<defs><linearGradient id=\"XS\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"var(--sk1)\"/><stop offset=\"1\" stop-color=\"var(--sk2)\"/></linearGradient><clipPath id=\"XC\"><rect width=\"100\" height=\"100\" rx=\"24\"/></clipPath></defs><g clip-path=\"url(#XC)\"><rect width=\"100\" height=\"100\" fill=\"url(#XS)\"/><path d=\"M0 64 C22 52 42 64 60 57 S88 54 100 60 V100 H0Z\" fill=\"var(--h1)\"/><g transform=\"translate(-9 23.6) scale(.0945)\"><g><path fill=\"#2F2A33\" d=\"M772 654c71 18 126-13 137-75 9-50-17-92-30-135-14-45-10-94 16-114 17-13 42-10 51-31 11-25-3-54-25-63-26-11-57 2-76 27-35 46-38 107-23 166 11 44 25 86 13 120-10 29-36 39-63 31z\"/><path fill=\"#2F2A33\" d=\"M538 324c-54 26-93 83-111 152-18 69-18 140-5 191 7 27 28 36 57 36h290c35 0 54-17 57-48 7-65-2-144-25-207-22-61-57-104-104-124z\"/><path fill=\"#4A4350\" d=\"M544 444c12-38 40-63 78-63 37 0 67 24 80 63-36 10-56 40-64 84l-16 158-15-158c-7-44-27-74-63-84z\"/><path fill=\"#2F2A33\" d=\"M411 218c-7-54-7-125 3-175 3-17 12-26 25-24 34 4 74 34 106 62 24-8 49-11 77-11 29 0 56 4 82 12 32-30 71-58 102-63 14-2 22 7 25 24 10 50 10 119 3 173 8 69-20 115-71 139-38 18-86 26-141 26s-103-8-141-26c-51-24-79-70-70-137z\"/><path fill=\"#E9A3AE\" d=\"M446 159c-9-38-8-79 3-106 2-5 5-6 10-4 22 7 49 27 74 51-31 15-61 36-87 59z\"/><path fill=\"#E9A3AE\" d=\"M797 159c9-38 8-79-3-106-2-5-5-6-10-4-22 7-48 27-73 51 31 15 60 36 86 59z\"/><path fill=\"#4A4350\" d=\"M411 220c23 31 43 57 66 80 16 17 34 34 54 50-43 0-76-18-99-43-20-23-28-51-21-87z\"/><g><circle cx=\"536\" cy=\"229\" r=\"50\" fill=\"#F4D96B\"/><circle cx=\"707\" cy=\"229\" r=\"50\" fill=\"#F4D96B\"/><ellipse cx=\"539\" cy=\"229\" rx=\"8\" ry=\"31\" fill=\"#2F2A33\"/><ellipse cx=\"704\" cy=\"229\" rx=\"8\" ry=\"31\" fill=\"#2F2A33\"/></g><g fill=\"#E9A3AE\"><path d=\"M603 266c0-6 8-9 19-9s20 3 20 9c0 6-10 17-20 17s-19-11-19-17z\"/><path d=\"M622 277v10c0 12-8 20-19 20-9 0-15-4-18-12\" fill=\"none\" stroke=\"#E9A3AE\" stroke-width=\"9\" stroke-linecap=\"round\"/><path d=\"M622 287c0 12 9 20 20 20 9 0 15-4 18-12\" fill=\"none\" stroke=\"#E9A3AE\" stroke-width=\"9\" stroke-linecap=\"round\"/></g><g fill=\"#38323C\"><path d=\"M502 480c-9 44-13 108-8 174 1 21 13 31 36 32h68c-12-34-15-90-20-123-6-38-27-60-56-70z\"/><path d=\"M742 480c9 44 13 108 8 174-1 21-13 31-36 32h-68c12-34 15-90 20-123 6-38 27-60 56-70z\"/><ellipse cx=\"573\" cy=\"647\" rx=\"29\" ry=\"56\" fill=\"#4A4350\"/><ellipse cx=\"674\" cy=\"647\" rx=\"29\" ry=\"56\" fill=\"#4A4350\"/><path d=\"M529 679c4-22 23-36 46-36s42 14 46 36c3 14-4 24-17 24h-58c-13 0-20-10-17-24z\" fill=\"#4A4350\"/><path d=\"M625 679c4-22 23-36 47-36 23 0 42 14 46 36 3 14-4 24-17 24h-59c-13 0-20-10-17-24z\" fill=\"#4A4350\"/><path d=\"M558 672v27m33-27v27m64-27v27m33-27v27\" fill=\"none\" stroke=\"#2F2A33\" stroke-width=\"8\" stroke-linecap=\"round\"/></g></g><g fill=\"none\" stroke=\"#6BAA5C\" stroke-width=\"17\" stroke-linecap=\"round\"><path d=\"M347 690c1-68-10-131-22-190\"/><path d=\"M439 692c-2-41-2-78-1-115\"/><path d=\"M253 690c-7-38-15-69-23-99\"/><path d=\"M827 690c-1-38 0-76 2-113\"/><path d=\"M910 690c21-64 32-123 40-190\"/></g><g fill=\"#6BAA5C\"><path d=\"M346 684c-22-43-52-66-86-74-19-4-20 8-6 17-24-5-38-3-43 6-5 10 9 17 32 19-19 2-24 10-17 17 10 11 37 8 62 8 17 0 36 5 58 12z\"/><path d=\"M334 650c-26-18-47-42-61-70-8-17-10-34-2-44 10-12 24 2 33 24 3 8 6 18 9 28 1-16 6-18 11-11 7 11 11 31 16 48z\"/><path d=\"M287 611c-34-7-64-24-83-44-17-18-21-38-8-47 16-10 37 2 51 16 17 17 29 40 40 75z\"/><path d=\"M433 695c-20-39-38-58-54-64-14-6-21 2-14 14-18-7-27-4-27 5 0 10 15 18 28 22-14-1-20 5-16 12 7 11 29 11 48 10z\"/><path d=\"M437 695c14-32 29-50 42-52 9-1 11 7 7 17 14-20 29-29 40-22 12 8 0 23-15 31 12-1 16 6 9 13-9 10-29 12-47 13z\"/><path d=\"M822 695c-14-33-30-51-42-54-10-3-11 5-7 16-16-18-32-28-43-20-12 8 0 23 15 32-11-1-15 6-8 13 9 10 29 12 46 13z\"/><path d=\"M831 695c20-39 38-58 54-64 14-6 21 2 14 14 18-7 27-4 27 5 0 10-15 18-28 22 14-1 20 5 16 12-7 11-29 11-48 10z\"/><path d=\"M908 690c23-42 54-66 87-75 18-5 21 7 7 16 23-6 38-4 43 5 5 10-8 17-31 20 18 2 24 10 16 17-10 10-37 8-62 8-18 0-38 4-60 9z\"/><path d=\"M940 650c14-31 24-63 36-84 10-17 23-24 31-15 8 8 5 24-1 38 18-25 39-49 59-52 17-3 28 7 24 21-4 16-24 29-48 37 19 0 25 7 19 17-7 12-33 14-56 16-25 2-46 11-64 22z\"/></g><g><path fill=\"#E5282B\" d=\"M319 433c-36-39-34-78-8-94 24-15 55-7 73 15 15 18 13 43-1 67z\"/><path fill=\"#D92329\" d=\"M317 441c-45 1-83-10-101-30-14-16-4-39 13-49 26-16 58-8 80 12 16 15 20 38 8 67z\"/><path fill=\"#EB3032\" d=\"M322 439c18-38 49-73 79-74 28-2 48 18 50 42 2 31-25 52-57 56-27 3-51-6-72-24z\"/><path fill=\"#EF3032\" d=\"M319 438c-30-26-69-36-98-24-27 11-37 35-22 57 17 27 52 38 82 32 18 16 48 16 71 8 27-9 43-27 42-47-1-24-35-35-75-26z\"/><path fill=\"#713615\" d=\"M287 438c4-14 17-22 35-22 17 0 33 6 38 17 2 6-2 12-9 15-19-6-38-5-54 7-7-4-11-10-10-17z\"/><g fill=\"#FFD23F\"><ellipse cx=\"286\" cy=\"429\" rx=\"6\" ry=\"12\" transform=\"rotate(-49 286 429)\"/><ellipse cx=\"299\" cy=\"416\" rx=\"6\" ry=\"12\" transform=\"rotate(-31 299 416)\"/><ellipse cx=\"318\" cy=\"408\" rx=\"7\" ry=\"12\" transform=\"rotate(-9 318 408)\"/><ellipse cx=\"340\" cy=\"409\" rx=\"6\" ry=\"12\" transform=\"rotate(17 340 409)\"/><ellipse cx=\"356\" cy=\"419\" rx=\"6\" ry=\"12\" transform=\"rotate(43 356 419)\"/></g></g><g><path fill=\"#FF981F\" d=\"M438 553c-33-27-64-30-70-52-6-22 21-43 48-48 32-5 60 10 72 35 10 21-8 48-50 65z\"/><path fill=\"#FF8A1F\" d=\"M437 557c-37-31-75-42-98-24-24 18-18 51 6 73 17 16 40 22 60 20 16 22 52 24 76 2 30 4 58-11 68-34 13-30-3-56-25-70-22-14-52-5-87 33z\"/><path fill=\"#F77E19\" d=\"M439 561c-24-5-56-21-66-44-6-12-4-24 2-32-23 13-31 35-21 56 11 22 42 31 85 31z\"/><path fill=\"#743815\" d=\"M407 578c4-11 16-17 32-17s29 6 33 17c1 4-2 9-7 11-17-5-36-5-51 1-6-2-9-6-7-12z\"/><g fill=\"#FFD23F\"><ellipse cx=\"409\" cy=\"566\" rx=\"5\" ry=\"10\" transform=\"rotate(-48 409 566)\"/><ellipse cx=\"421\" cy=\"556\" rx=\"5\" ry=\"11\" transform=\"rotate(-25 421 556)\"/><ellipse cx=\"439\" cy=\"552\" rx=\"6\" ry=\"11\"/><ellipse cx=\"458\" cy=\"556\" rx=\"5\" ry=\"11\" transform=\"rotate(25 458 556)\"/><ellipse cx=\"472\" cy=\"566\" rx=\"5\" ry=\"10\" transform=\"rotate(48 472 566)\"/></g></g><g><path fill=\"#FFFFFF\" d=\"M830 563c-33-25-68-34-70-57-2-23 21-37 47-38 19-1 34 5 44 17 19-8 40-1 52 12 17 19 6 40-16 54z\"/><path fill=\"#F2F1EF\" d=\"M829 563c-26-24-52-35-68-27-15 8-14 30 1 45 19 19 41 20 67 14z\"/><path fill=\"#FFFFFF\" d=\"M830 560c-25-27-57-35-80-22-24 14-30 41-16 61 12 19 34 29 55 27 17 21 54 24 75 2 24 3 47-8 61-28 16-23 7-47-13-57-22-11-51-4-82 17z\"/><path fill=\"#F2F1EF\" d=\"M830 560c25-21 51-29 70-22 13 5 17 16 11 27-12 19-46 25-81 25z\"/><path fill=\"#713615\" d=\"M798 584c3-11 15-17 31-17s28 6 31 17c2 5-2 9-7 11-15-5-33-5-48 0-5-2-8-6-7-11z\"/><g fill=\"#FFD23F\"><ellipse cx=\"799\" cy=\"573\" rx=\"5\" ry=\"9\" transform=\"rotate(-48 799 573)\"/><ellipse cx=\"812\" cy=\"564\" rx=\"5\" ry=\"10\" transform=\"rotate(-24 812 564)\"/><ellipse cx=\"829\" cy=\"560\" rx=\"6\" ry=\"10\"/><ellipse cx=\"846\" cy=\"564\" rx=\"5\" ry=\"10\" transform=\"rotate(24 846 564)\"/><ellipse cx=\"859\" cy=\"573\" rx=\"5\" ry=\"9\" transform=\"rotate(48 859 573)\"/></g></g><g><path fill=\"#FFC02A\" d=\"M951 453c-37-29-74-41-73-65 1-23 28-31 54-30 29 1 53 14 65 34 10 18-5 42-46 61z\"/><path fill=\"#FFB91C\" d=\"M953 454c21-42 52-79 81-73 25 5 33 27 23 48-11 23-47 38-82 41z\"/><path fill=\"#FFD23F\" d=\"M954 454c-34-38-71-65-98-57-27 8-31 33-20 57 12 27 35 42 61 42 18 28 43 42 70 37 20-3 32-10 42-20 29 7 57-6 68-29 13-26-4-50-24-56-26-8-63 5-99 26z\"/><path fill=\"#FFC02A\" d=\"M953 456c-22-12-49-29-62-47-8-11-10-22-5-30-17 8-25 23-19 39 11 27 42 39 86 48z\"/><path fill=\"#713615\" d=\"M919 457c4-12 17-19 35-19 17 0 32 7 37 19 2 6-2 12-8 15-18-7-40-7-56 0-7-3-10-8-8-15z\"/><g fill=\"#FFD23F\"><ellipse cx=\"923\" cy=\"442\" rx=\"6\" ry=\"11\" transform=\"rotate(-43 923 442)\"/><ellipse cx=\"937\" cy=\"432\" rx=\"6\" ry=\"11\" transform=\"rotate(-22 937 432)\"/><ellipse cx=\"958\" cy=\"430\" rx=\"6\" ry=\"12\"/><ellipse cx=\"977\" cy=\"436\" rx=\"6\" ry=\"11\" transform=\"rotate(27 977 436)\"/><ellipse cx=\"991\" cy=\"448\" rx=\"6\" ry=\"10\" transform=\"rotate(47 991 448)\"/></g></g><g><path fill=\"#FFFFFF\" d=\"M230 567c-19-20-35-28-48-21-13 7-14 21-5 32-18 5-23 20-14 32 9 12 25 16 40 13 10 13 29 17 43 8 14 7 31 3 40-8 10-13 4-26-10-31 9-12 5-27-8-33-12-6-26 0-38 8z\"/><path fill=\"#F2F1EF\" d=\"M230 574c-17-17-37-21-47-14-8 7-4 18 7 25 12 8 26 8 40 4z\"/><path fill=\"#713615\" d=\"M208 596c2-8 10-13 22-13s21 5 23 13c1 4-1 7-5 9-11-4-23-4-35 0-4-2-6-5-5-9z\"/><g fill=\"#FFD23F\"><ellipse cx=\"210\" cy=\"588\" rx=\"4\" ry=\"7\" transform=\"rotate(-42 210 588)\"/><ellipse cx=\"219\" cy=\"582\" rx=\"4\" ry=\"8\" transform=\"rotate(-20 219 582)\"/><ellipse cx=\"231\" cy=\"580\" rx=\"4\" ry=\"8\"/><ellipse cx=\"243\" cy=\"583\" rx=\"4\" ry=\"8\" transform=\"rotate(22 243 583)\"/><ellipse cx=\"252\" cy=\"589\" rx=\"4\" ry=\"7\" transform=\"rotate(43 252 589)\"/></g></g></g><path d=\"M0 88 C26 82 50 90 76 85 S94 86 100 85 V100 H0Z\" fill=\"var(--h2)\"/></g><rect x=\".75\" y=\".75\" width=\"98.5\" height=\"98.5\" rx=\"23.5\" fill=\"none\" stroke=\"rgba(58,26,20,.12)\" stroke-width=\"1.5\"/>";
export function AppIcon({ size }: { size: number }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Poppy the Cat" className="shrink-0"
      dangerouslySetInnerHTML={{ __html: ICON.replace(/XS/g, `xs${uid}`).replace(/XC/g, `xc${uid}`) }} />
  );
}
