import { useEffect, useState } from 'react';
import type { Mood } from '../theme/mascot';

/** Short-lived buddy reactions (task done -> cheer, entry saved -> wink) shared across screens. */
type Listener = (m: Mood | null) => void;
const listeners = new Set<Listener>();
let current: Mood | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

export function buddyReact(mood: Mood, ms = 2600) {
  current = mood;
  listeners.forEach((l) => l(mood));
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    listeners.forEach((l) => l(null));
  }, ms);
}

export function useBuddyReaction(): Mood | null {
  const [m, setM] = useState<Mood | null>(current);
  useEffect(() => {
    listeners.add(setM);
    return () => {
      listeners.delete(setM);
    };
  }, []);
  return m;
}
