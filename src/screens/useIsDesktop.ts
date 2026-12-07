import { useEffect, useState } from 'react';

const Q = '(min-width: 1024px)';
export function useIsDesktop() {
  const [d, setD] = useState(() => matchMedia(Q).matches);
  useEffect(() => {
    const mq = matchMedia(Q);
    const on = () => setD(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return d;
}
