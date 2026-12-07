import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { mascot, type Mood, type Species } from '../theme/mascot';

/**
 * The garden buddy (design/mascot.svg.html). The drawing is cropped tight, so `size` is its visible size.
 * Antenna / leaf tips use the theme's front petal colour, blush the back petal colour.
 */
export function Buddy({ species, mood = 'happy', size = 120, decorative }: { species: Species; mood?: Mood; size?: number; decorative?: boolean }) {
  const { t } = useTranslation();
  const uid = useId().replace(/:/g, '');
  const m = useMemo(() => mascot(species, mood, 'var(--p2)'), [species, mood]);
  const label = `${t(`buddy.${species}`)}, ${t(`buddy.mood.${mood}`)}`;
  const tip = 'var(--p1)';
  return (
    <svg viewBox="14 16 92 92" width={size} height={size} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined} style={{ overflow: 'visible', display: 'block' }}>
      <defs>
        <clipPath id={`${uid}body`}><ellipse cx="60" cy="74" rx="26" ry="28" /></clipPath>
      </defs>
      <g style={m.motion}>
        <g transform={m.scale}>
          {species === 'bee' && (
            <>
              <g style={{ transformOrigin: '60px 56px', animation: 'flap 0.22s ease-in-out infinite' }}>
                <ellipse cx="38" cy="54" rx="13" ry="20" transform="rotate(-30 38 54)" fill="#FFFFFF" fillOpacity="0.85" stroke="#D8CDE3" strokeWidth="1.5" />
                <ellipse cx="82" cy="54" rx="13" ry="20" transform="rotate(30 82 54)" fill="#FFFFFF" fillOpacity="0.85" stroke="#D8CDE3" strokeWidth="1.5" />
              </g>
              <path d="M52 50Q47 37 43 33M68 50Q73 37 77 33" fill="none" stroke="#3B2B2E" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="43" cy="32" r="4.5" fill={tip} />
              <circle cx="77" cy="32" r="4.5" fill={tip} />
              <ellipse cx="60" cy="74" rx="26" ry="28" fill="#FFD45C" />
              <g clipPath={`url(#${uid}body)`}>
                <path d="M30 81Q60 91 90 81L90 88Q60 98 30 88Z" fill="#3B2B2E" />
                <path d="M30 92Q60 102 90 92L90 99Q60 109 30 99Z" fill="#3B2B2E" />
              </g>
              <ellipse cx="60" cy="74" rx="26" ry="28" fill="none" stroke="#E9B432" strokeWidth="2" />
            </>
          )}
          {species === 'ladybug' && (
            <>
              <path d="M53 26Q49 14 44 10M67 26Q71 14 76 10" fill="none" stroke="#2E2430" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="44" cy="10" r="4" fill={tip} />
              <circle cx="76" cy="10" r="4" fill={tip} />
              <ellipse cx="60" cy="76" rx="36" ry="30" fill="#E5484D" stroke="#C2363B" strokeWidth="2" />
              <path d="M60 62V105" stroke="#2E2430" strokeWidth="2.5" />
              <circle cx="44" cy="72" r="5.5" fill="#2E2430" />
              <circle cx="77" cy="70" r="5" fill="#2E2430" />
              <circle cx="48" cy="90" r="4.5" fill="#2E2430" />
              <circle cx="73" cy="91" r="5" fill="#2E2430" />
              <circle cx="60" cy="42" r="21" fill="#3A2E3A" />
            </>
          )}
          {species === 'sprout' && (
            <>
              <g style={{ transformOrigin: '60px 40px', animation: 'wiggle 2.6s ease-in-out infinite' }}>
                <path d="M60 40Q58 26 60 20" fill="none" stroke="#5E8C55" strokeWidth="3" strokeLinecap="round" />
                <path d="M60 26C50 12 34 14 32 22C42 30 54 30 60 26Z" fill="#7DB36A" />
                <path d="M60 22C68 8 84 8 88 16C80 26 66 27 60 22Z" fill="#94C77F" />
              </g>
              <ellipse cx="60" cy="74" rx="31" ry="33" fill="#F6E7CC" stroke="#E2C9A0" strokeWidth="2" />
            </>
          )}
          <path d={m.blush} fill={m.blushColor} fillOpacity="0.6" />
          {m.sclera && <path d={m.sclera} fill="#FFFFFF" />}
          <g style={m.blinkStyle}>
            <path d={m.eyes} fill={m.eyeColor} />
            <path d={m.shine} fill="#FFFFFF" />
          </g>
          {m.lids && <path d={m.lids} fill="none" stroke={m.line} strokeWidth="2.4" strokeLinecap="round" />}
          {m.brows && <path d={m.brows} fill="none" stroke={m.line} strokeWidth="2.2" strokeLinecap="round" />}
          {m.deco && <path d={m.deco} style={m.decoStyle} fill={m.decoFill} />}
          <path d={m.mouth} style={m.mouthStyle} fill={m.mouthFill} stroke={m.line} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {m.sleep && (
          <>
            <path d="M86 26H94L86 34H94" fill="none" stroke="#9C8AA0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'zz 2.4s ease-in-out infinite' }} />
            <path d="M97 17H102L97 22H102" fill="none" stroke="#9C8AA0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'zz 2.4s ease-in-out 0.8s infinite' }} />
          </>
        )}
      </g>
    </svg>
  );
}
