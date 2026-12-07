import { useEffect, useState } from 'react';
import type { SyncEngine, SyncStatus } from '../sync/engine';

export function useSyncStatus(engine: SyncEngine): SyncStatus {
  const [s, setS] = useState(engine.getStatus());
  useEffect(() => engine.subscribe(setS), [engine]);
  return s;
}
