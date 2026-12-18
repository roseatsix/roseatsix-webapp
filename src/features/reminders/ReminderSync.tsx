import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { desiredReminders } from '../../domain/reminders';
import type { Task } from '../../domain/types';
import { firestore } from '../../firebase/init';
import { fmtDay, fmtMoney, fmtNumber, fmtTime } from '../../i18n/format';
import { chargeAmount, type Subscription } from '../../domain/money';
import type { Habit } from '../../domain/habits';
import { replaceDueAt, type Batch, type Item } from '../../domain/inventory';
import type { VaultDoc } from '../../domain/vault';
import { moduleOn } from '../../app/settings';
import { DEFAULT_NOTIFY } from '../../db/types';
import { refreshPush } from '../../push/push';
import { FirestoreReminderStore } from '../../sync/firestoreReminders';
import { reconcileReminders } from './reconcile';
import { isNative } from '../../native/platform';

/** Fired after the notifications switch changes, so the APK reschedules at once. */
export const REMINDERS_CHANGED = 'poppy:reminders';

/**
 * Keeps users/{uid}/reminders in step with tasks and the journal reminder setting. Runs after the
 * first successful sync (so it never works from a half-loaded copy) and a moment after each change.
 */
export function ReminderSync() {
  const { t } = useTranslation();
  const { repo, engine, key, uid, db } = useReady();
  const { settings } = useSettings();
  const notify = { ...DEFAULT_NOTIFY, ...settings.notify };
  const vaultOn = moduleOn(settings, 'vault');
  const latest = useRef({ t, journal: settings.journalReminder, notify, vaultOn });
  latest.current = { t, journal: settings.journalReminder, notify, vaultOn };

  useEffect(() => {
    const store = new FirestoreReminderStore(firestore, uid);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    let again = false;
    const run = async () => {
      if (busy) return void (again = true);
      // The Worker's copy needs the network and a full first sync; the APK's own alarms need neither.
      const remote = navigator.onLine && engine.getStatus().lastSyncAt !== null;
      if (!remote && !isNative) return;
      busy = true;
      try {
        const now = Date.now();
        const { t, journal, notify, vaultOn } = latest.current;
        const tasks = (await repo.list<Task>('tasks')).map((r) => ({ id: r.id, task: r.data }));
        const habits = (await repo.list<Habit>('habits')).map((r) => ({ id: r.id, habit: r.data }));
        const subs = notify.subs === false ? [] : (await repo.list<Subscription>('subscriptions')).map((r) => ({ id: r.id, sub: r.data }));
        const inventory = notify.inventory === false ? undefined : {
          items: (await repo.list<Item>('items')).map((r) => ({ id: r.id, name: r.data.name, active: r.data.status === 'active', replaceDueAt: replaceDueAt(r.data, r.createdAt) })),
          batches: (await repo.list<Batch>('batches')).map((r) => ({ id: r.id, itemId: r.data.itemId, qty: r.data.qty, expiresAt: r.data.expiresAt }))
        };
        const vault = notify.vault === false || !vaultOn ? [] : (await repo.list<VaultDoc>('vaultDocs')).map((r) => ({ id: r.id, title: r.data.title, expiresAt: r.data.expiresAt, remind: r.data.remind }));
        const desired = desiredReminders({
          tasks, habits, subs, inventory, vault, journal, now, quiet: notify.quiet, digest: notify.digest,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          text: {
            taskBody: (task) => (task.dueAt === null ? '' : t('reminders.due', { when: task.allDay ? fmtDay(t, task.dueAt, now) : `${fmtDay(t, task.dueAt, now)} · ${fmtTime(task.dueAt)}` })),
            journalTitle: t('reminders.journalTitle'),
            journalBody: t('reminders.journalBody'),
            habitBody: () => t('reminders.habitBody'),
            digestTitle: t('reminders.digestTitle'),
            digestBody: (c) => t('reminders.digestBody', { due: fmtNumber(c.due), overdue: fmtNumber(c.overdue), habits: fmtNumber(c.habits) }),
            invBody: (kind, days) => (kind === 'expiry' ? (days === 0 ? t('home.expiresToday') : t('home.expiresIn', { count: days })) : days === 0 ? t('home.replaceDue') : t('home.replaceIn', { count: days })),
            vaultBody: (days) => (days === 0 ? t('vault.expiresToday') : t('vault.expiresIn', { count: days, n: fmtNumber(days) })),
            subBody: (sub, kind, at) => t(kind === 'trial' ? 'reminders.trialEnds' : 'reminders.charge', { when: fmtDay(t, at, now), amount: fmtMoney(chargeAmount(sub, at), sub.currency) })
          }
        });
        if (isNative) {
          const { cancelLocal, scheduleLocal } = await import('../../native/notify');
          if ((await db.device.get('push'))?.v === true) await scheduleLocal(desired, now);
          else await cancelLocal();
        }
        if (remote) await reconcileReminders(store, key, uid, desired, now);
      } catch (e) {
        console.warn('roseatsix: reminders not updated', e);
      } finally {
        busy = false;
        if (again) {
          again = false;
          soon();
        }
      }
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), 1500);
    };
    // Push token check: after the first sync, and when the app comes back (at most hourly).
    let pushAt = 0;
    const checkPush = () => {
      if (!navigator.onLine || Date.now() - pushAt < 3_600_000) return;
      pushAt = Date.now();
      void refreshPush(db, firestore, uid).catch(() => { pushAt = 0; });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') checkPush(); };
    let synced = engine.getStatus().lastSyncAt !== null;
    if (synced) checkPush();
    const offSync = engine.subscribe((s) => {
      if (!synced && s.lastSyncAt !== null) {
        synced = true;
        soon();
        checkPush();
      }
    });
    document.addEventListener('visibilitychange', onVisible);
    const offChange = repo.onChange(soon);
    window.addEventListener('online', soon);
    window.addEventListener(REMINDERS_CHANGED, soon);
    soon();
    return () => {
      clearTimeout(timer);
      offSync();
      offChange();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', soon);
      window.removeEventListener(REMINDERS_CHANGED, soon);
    };
  }, [db, engine, key, repo, uid]);

  return null;
}
