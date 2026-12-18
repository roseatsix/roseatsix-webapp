import { useEffect, useState } from 'react';

/** Whether a media query matches, kept up to date. */
export function useMedia(q: string) {
  const [d, setD] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setD(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return d;
}

export const useIsDesktop = () => useMedia('(min-width: 1024px)');
