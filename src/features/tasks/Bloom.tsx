import type React from 'react';
import { useSettings } from '../../app/settings';
import { Bloom } from '../../components/Garden';

/** Completion pop: the theme's flower pops in and petals burst outward (design TaskS). */
export function CompletionBloom({ size = 30 }: { size?: number }) {
  const { theme } = useSettings();
  const petals = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return { dx: `${Math.cos(a) * 34}px`, dy: `${Math.sin(a) * 34}px` };
  });
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {petals.map((p, i) => (
        <span key={i} className="absolute size-2 rounded-full bg-accent"
          style={{ '--dx': p.dx, '--dy': p.dy, animation: 'burst 0.7s cubic-bezier(.2,.8,.2,1) both' } as React.CSSProperties} />
      ))}
      <span style={{ animation: 'pop 0.6s cubic-bezier(.2,.8,.2,1) both' }}><Bloom theme={theme} size={size} /></span>
    </span>
  );
}
