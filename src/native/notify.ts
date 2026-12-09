import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { nextFire } from '../domain/reminderRepeat';
import type { ReminderSpec } from '../domain/reminders';
import i18n from '../i18n';

/**
 * Reminders in the APK: scheduled on the phone as local notifications from the decrypted reminder
 * list (the same list the Worker gets, sealed). Repeating ones are expanded ahead; each run replaces
 * everything pending, so edits, deletes and settings changes all land.
 */
const CHANNEL = 'reminders';
/** How far ahead repeats are laid out, and the most notifications pending at once (Android caps alarms). */
const AHEAD = 14 * 86_400_000;
const MAX = 300;

let channel: Promise<void> | null = null;
const ensureChannel = () =>
  (channel ??= LocalNotifications.createChannel({ id: CHANNEL, name: i18n.t('reminders.title'), importance: 4, visibility: 0, vibration: true }).catch(() => undefined));

/** A stable 31-bit id per reminder occurrence. */
export function notifId(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 1) || 1;
}

/** Every occurrence to schedule: one-offs as given, repeats laid out for two weeks. Pure. */
export function occurrences(specs: ReminderSpec[], now: number): { key: string; at: number; spec: ReminderSpec }[] {
  const out: { key: string; at: number; spec: ReminderSpec }[] = [];
  for (const s of specs) {
    if (s.fireAt > now) out.push({ key: `${s.id}@${s.fireAt}`, at: s.fireAt, spec: s });
    if (!s.repeat) continue;
    let at: number | null = Math.max(s.fireAt, now);
    for (let i = 0; i < 200; i++) {
      at = nextFire(s.repeat, at);
      if (at === null || at > now + AHEAD) break;
      out.push({ key: `${s.id}@${at}`, at, spec: s });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX);
}

export async function scheduleLocal(specs: ReminderSpec[], now = Date.now()) {
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await ensureChannel();
  await cancelLocal();
  const list: LocalNotificationSchema[] = occurrences(specs, now).map(({ key, at, spec }) => ({
    id: notifId(key),
    title: spec.title,
    body: spec.body,
    schedule: { at: new Date(at), allowWhileIdle: true },
    channelId: CHANNEL,
    extra: { url: spec.url }
  }));
  if (list.length) await LocalNotifications.schedule({ notifications: list });
}

export async function cancelLocal() {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
}

/** One notification in `ms` (the Notifications page's test). */
export async function testLocal(title: string, body: string, url: string, ms: number) {
  await ensureChannel();
  await LocalNotifications.schedule({ notifications: [{ id: notifId(`test@${Date.now()}`), title, body, schedule: { at: new Date(Date.now() + ms), allowWhileIdle: true }, channelId: CHANNEL, extra: { url } }] });
}

export async function localPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  const p = (await LocalNotifications.checkPermissions()).display;
  return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt';
}
export async function askLocalPermission(): Promise<boolean> {
  return (await LocalNotifications.requestPermissions()).display === 'granted';
}
