import { useMemo } from 'react';
import type { Mood } from '../theme/mascot';
import { todayProgress } from '../domain/tasks';
import { useBuddyReaction } from './buddyBus';
import { useNow, useTasks } from './data';
import { useSettings } from './settings';

/**
 * The buddy's mood right now: a short reaction (cheer, wink) wins; otherwise heart eyes when all of
 * today's tasks are done, worried when something is overdue, asleep on Moonflower, else happy.
 */
export function useBuddyMood(): Mood {
  const reaction = useBuddyReaction();
  const tasks = useTasks();
  const now = useNow();
  const { theme } = useSettings();
  const p = useMemo(() => todayProgress(tasks.map((r) => ({ id: r.id, task: r.data })), now), [tasks, now]);
  if (reaction) return reaction;
  if (theme.flower === 'moon') return 'sleep';
  if (p.total > 0 && p.done === p.total) return 'love';
  if (p.overdue > 0) return 'worried';
  return 'happy';
}
