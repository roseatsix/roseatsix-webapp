import type React from 'react';
import { useSettings } from '../../app/settings';
import { Bloom } from '../../components/Garden';

const DIRS = [[14, -16], [18, 2], [10, 16], [-10, 16], [-18, 2], [-14, -16]];

/** The theme's mini bloom that replaces a ticked circle (design Spark), with an optional petal burst. */
export function DoneBloom({ size = 26, burst }: { size?: number; burst?: boolean }) {
  const { theme } = useSettings();
  return (
    <span aria-hidden="true" className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <span style={{ animation: burst ? 'pop 0.5s cubic-bezier(.3,1.6,.5,1) both' : undefined, display: 'flex' }}><Bloom theme={theme} size={size} /></span>
      {burst && DIRS.map(([dx, dy], k) => (
        <span key={k} className="absolute top-1/2 left-1/2 -mt-[3px] -ml-[3px] size-1.5 rounded-[3px]"
          style={{ background: `var(--${k % 2 ? 'p1' : 'p2'})`, '--dx': `${dx}px`, '--dy': `${dy}px`, animation: 'burst 0.7s ease-out forwards' } as React.CSSProperties} />
      ))}
    </span>
  );
}
