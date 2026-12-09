/** Poppy (Today garden) sleeps at night (21:00 to 06:00) and once all of today's tasks are done. */
export function catPose(now: number, open: number, doneToday: number): 'sitting' | 'sleeping' {
  const h = new Date(now).getHours();
  return h >= 21 || h < 6 || (open === 0 && doneToday > 0) ? 'sleeping' : 'sitting';
}
