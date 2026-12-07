import { useMemo } from 'react';
import { bloom, petal, CARD_GARDEN, DESKTOP_GARDEN, garden, PHONE_GARDEN, petalStroke } from '../theme/flowers';
import type { ThemeInfo } from '../theme/themes';

function Plants({ theme, w, ground, layout, stemWidth = 2.5, colors, sway }: {
  theme: ThemeInfo; w: number; ground: number; layout: typeof PHONE_GARDEN; stemWidth?: number; sway?: boolean;
  colors?: { leaf: string; p1: string; p2: string; center: string };
}) {
  const plants = useMemo(() => garden(theme.flower, w, ground, layout, theme.dark), [theme, w, ground, layout]);
  const c = colors ?? { leaf: 'var(--leaf)', p1: 'var(--p1)', p2: 'var(--p2)', center: 'var(--center)' };
  return (
    <>
      {plants.map((f, i) => (
        <g key={i} style={sway ? { transformOrigin: `${layout[i][0] * w}px ${ground}px`, animation: `sway ${3 + (i % 3) * 0.7}s ease-in-out ${-i * 0.6}s infinite alternate` } : undefined}>
          <path d={f.stem} fill="none" stroke={c.leaf} strokeWidth={stemWidth} strokeLinecap="round" />
          <path d={f.leaf} fill={c.leaf} />
          <path d={f.back} fill={c.p2} stroke={f.stroke} />
          <path d={f.front} fill={c.p1} stroke={f.stroke} />
          <path d={f.center} fill={c.center} />
        </g>
      ))}
    </>
  );
}

/** Garden along the bottom of Today. Office themes have none. */
export function Garden({ theme, desktop }: { theme: ThemeInfo; desktop: boolean }) {
  if (theme.flower === 'none') return null;
  if (desktop)
    return (
      <svg viewBox="0 0 1440 230" preserveAspectRatio="xMidYMax slice" className="pointer-events-none fixed inset-x-0 bottom-0 h-[230px] w-full" aria-hidden="true">
        <path d="M0 150 Q260 112 560 140 T1100 128 T1440 134 V230 H0Z" fill="var(--grass1)" />
        <Plants theme={theme} w={1440} ground={200} layout={DESKTOP_GARDEN} sway />
        <path d="M0 196 Q300 176 640 192 T1440 186 V230 H0Z" fill="var(--grass2)" />
      </svg>
    );
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMax slice" className="pointer-events-none fixed inset-x-0 bottom-0 h-[300px] w-full" aria-hidden="true">
      <defs>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--bg)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sky)' }} />
        </linearGradient>
      </defs>
      <rect width="390" height="300" fill="url(#haze)" />
      <path d="M0 200 Q90 172 200 194 T390 186 V300 H0Z" fill="var(--grass1)" />
      <Plants theme={theme} w={390} ground={244} layout={PHONE_GARDEN} sway />
      <path d="M0 240 Q110 226 210 238 T390 232 V300 H0Z" fill="var(--grass2)" />
    </svg>
  );
}

/** Small preview garden for a theme card, using that theme's own colours. */
export function ThemePreview({ theme }: { theme: ThemeInfo }) {
  const c = theme.colors;
  return (
    <svg width="100%" height="96" viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ background: c.sky, borderRadius: 20, display: 'block' }}>
      {theme.flower === 'none' ? (
        <g>
          <rect x="24" y="22" width="112" height="56" rx="12" fill={c.card} stroke={c.border} />
          <rect x="36" y="36" width="56" height="8" rx="4" fill={c.accent} />
          <rect x="36" y="52" width="80" height="6" rx="3" fill={c.fill} />
          <rect x="36" y="63" width="64" height="6" rx="3" fill={c.fill} />
        </g>
      ) : (
        <>
          <path d="M0 72 Q40 60 80 70 T160 66 V96 H0Z" fill={c.grass1} />
          <Plants theme={theme} w={160} ground={80} layout={CARD_GARDEN} stemWidth={2} colors={{ leaf: c.leaf, p1: c.p1, p2: c.p2, center: c.center }} />
          <path d="M0 84 Q50 78 90 84 T160 82 V96 H0Z" fill={c.grass2} />
        </>
      )}
    </svg>
  );
}

/** One bloom (logo, finished-task mark). */
export function Bloom({ theme, size = 22, label }: { theme: ThemeInfo; size?: number; label?: string }) {
  const b = useMemo(() => bloom(theme.flower, 11, 11, theme.flower === 'lavender' ? 7 : 9.5), [theme]);
  const stroke = petalStroke(theme.flower, theme.dark, true);
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={b.back} fill={theme.flower === 'none' ? 'var(--accent)' : 'var(--p2)'} stroke={stroke} />
      <path d={b.front} fill={theme.flower === 'none' ? 'var(--on)' : 'var(--p1)'} stroke={stroke} />
      {b.center && <path d={b.center} fill="var(--center)" />}
    </svg>
  );
}

const PETAL = petal(0, 0, -1.57, 9, 5, 'round');

/** Petals drifting slowly across the Today header (flower themes only), design/mobile/Spark. */
export function DriftingPetals({ theme }: { theme: ThemeInfo }) {
  if (theme.flower === 'none') return null;
  return (
    <svg viewBox="0 0 390 330" preserveAspectRatio="xMidYMin slice" className="pointer-events-none absolute inset-x-0 top-0 h-[330px] w-full" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <path key={i} d={PETAL} fill="var(--p2)"
          style={{ transformBox: 'fill-box', translate: `${60 + i * 52}px ${-10 + (i % 3) * 20}px`, animation: `drift ${9 + (i % 4) * 2}s linear ${-i * 1.7}s infinite`, opacity: 0 }} />
      ))}
    </svg>
  );
}
