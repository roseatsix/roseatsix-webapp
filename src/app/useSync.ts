import { useEffect, useState } from 'react';
import type { SyncEngine, SyncStatus } from '../sync/engine';

export function useSyncStatus(engine: SyncEngine): SyncStatus {
  const [s, setS] = useState(engine.getStatus());
  useEffect(() => engine.subscribe(setS), [engine]);
  return s;
}

export function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}
