import { describe, expect, it } from 'vitest';
import { openJson } from '../../crypto/aead';
import { desiredReminders, taskFireAt, type DesiredInput } from '../../domain/reminders';
import { encodeWindowRepeat, nextFire, parseRepeat } from '../../domain/reminderRepeat';
import type { Task } from '../../domain/types';
import { MemoryReminderStore, reconcileReminders, reminderAad, type ReminderPayload } from './reconcile';

const JKT = 'Asia/Jakarta'; // UTC+7, no DST
const jkt = (iso: string) => new Date(`${iso}+07:00`).getTime();
const rule = encodeWindowRepeat({ every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5], tz: JKT });

describe('window repeat rule', () => {
  it('encodes readable fields only and round-trips', () => {
    expect(rule).toBe('j1|120|09:00|17:00|12345|Asia/Jakarta');
    expect(parseRepeat(rule)).toEqual({ every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5], tz: JKT });
  });

  it('rejects malformed rules', () => {
    for (const bad of ['', 'x|1', 'j1|5|09:00|17:00|1|UTC', 'j1|60|18:00|17:00|1|UTC', 'j1|60|09:00|17:00||UTC', 'j1|60|09:00|17:00|8|UTC', 'j1|60|09:00|17:00|1|Nowhere/Zone', 'j1|60|9:00|17:00|1|UTC'])
      expect(parseRepeat(bad)).toBeNull();
    expect(nextFire('nope', 0)).toBeNull();
  });

  it('steps through the window on weekdays, in the rule time zone', () => {
    // 2026-12-07 is a Monday.
    expect(nextFire(rule, jkt('2026-12-07T08:00'))).toBe(jkt('2026-12-07T09:00'));
    expect(nextFire(rule, jkt('2026-12-07T09:00'))).toBe(jkt('2026-12-07T11:00'));
    expect(nextFire(rule, jkt('2026-12-07T16:59'))).toBe(jkt('2026-12-07T17:00'));
    expect(nextFire(rule, jkt('2026-12-07T17:00'))).toBe(jkt('2026-12-08T09:00'));
    // Friday evening skips the weekend.
    expect(nextFire(rule, jkt('2026-12-11T18:00'))).toBe(jkt('2026-12-14T09:00'));
  });

  it('handles a DST time zone', () => {
    const ny = encodeWindowRepeat({ every: 60, from: '09:00', to: '09:00', days: [0, 1, 2, 3, 4, 5, 6], tz: 'America/New_York' });
    // US DST starts 2026-03-08: 09:00 is 14:00Z before and 13:00Z after.
    expect(nextFire(ny, Date.parse('2026-03-07T15:00Z'))).toBe(Date.parse('2026-03-08T13:00Z'));
    expect(nextFire(ny, Date.parse('2026-03-06T15:00Z'))).toBe(Date.parse('2026-03-07T14:00Z'));
  });
});

const task = (p: Partial<Task>): Task => ({
  title: 'Pay electricity', notes: '', dueAt: null, allDay: false, priority: 0, categoryId: null, repeatRule: null,
  reminderIds: [], subtasks: [], doneAt: null, tags: [], links: [], ...p
});

const text: DesiredInput['text'] = { taskBody: () => 'Due', journalTitle: 'Time to log', journalBody: 'What did you just finish?' };

describe('desired reminders', () => {
  const now = jkt('2026-12-07T10:00');

  it('computes task fire times (before due, fixed time, all-day from 09:00)', () => {
    expect(taskFireAt(task({ dueAt: jkt('2026-12-07T14:00'), remind: { before: 15 } }))).toBe(jkt('2026-12-07T13:45'));
    expect(taskFireAt(task({ dueAt: null, remind: { at: 5 } }))).toBe(5);
    expect(taskFireAt(task({ dueAt: null, remind: { before: 0 } }))).toBeNull();
    expect(taskFireAt(task({ dueAt: jkt('2026-12-08T14:00') }))).toBeNull();
  });

  it('includes open tasks with a future reminder and the journal window; skips done and past ones', () => {
    const d = desiredReminders({
      tasks: [
        { id: 'a', task: task({ dueAt: jkt('2026-12-07T14:00'), remind: { before: 0 } }) },
        { id: 'b', task: task({ dueAt: jkt('2026-12-07T14:00'), remind: { before: 0 }, doneAt: now }) },
        { id: 'c', task: task({ dueAt: jkt('2026-12-07T09:00'), remind: { before: 0 } }) },
        { id: 'd', task: task({ dueAt: jkt('2026-12-07T14:00') }) }
      ],
      journal: { every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] },
      tz: JKT, now, text
    });
    expect(d.map((r) => r.id)).toEqual(['t-a', 'journal']);
    expect(d[0]).toMatchObject({ fireAt: jkt('2026-12-07T14:00'), repeat: null, url: '/tasks/a', title: 'Pay electricity' });
    expect(d[1]).toMatchObject({ fireAt: jkt('2026-12-07T11:00'), repeat: rule, url: '/journal?log=1' });
  });

  it('journal reminder off when every is 0 or no days', () => {
    expect(desiredReminders({ tasks: [], journal: { every: 0, from: '09:00', to: '17:00', days: [1] }, tz: JKT, now, text })).toEqual([]);
    expect(desiredReminders({ tasks: [], journal: { every: 60, from: '09:00', to: '17:00', days: [] }, tz: JKT, now, text })).toEqual([]);
  });
});

describe('reconcile', () => {
  const uid = 'u1';
  const key = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const spec = { id: 't-a', fireAt: 2000, repeat: null, title: 'Pay electricity', body: 'Due 14:00', url: '/tasks/a' };

  it('writes sealed payloads with no plaintext, then nothing when unchanged', async () => {
    const k = await key();
    const s = new MemoryReminderStore();
    expect(await reconcileReminders(s, k, uid, [spec], 1000)).toEqual({ written: 1, removed: 0 });
    const doc = s.docs.get('t-a')!;
    expect(Object.keys(doc).sort()).toEqual(['fireAt', 'id', 'payload', 'repeat']);
    expect(JSON.stringify(doc)).not.toContain('electricity');
    expect(await openJson<ReminderPayload>(k, doc.payload, reminderAad(uid, 't-a'))).toEqual({ t: 'Pay electricity', b: 'Due 14:00', u: '/tasks/a' });
    expect(await reconcileReminders(s, k, uid, [spec], 1000)).toEqual({ written: 0, removed: 0 });
  });

  it('rewrites on a new time or title and removes reminders no longer wanted', async () => {
    const k = await key();
    const s = new MemoryReminderStore();
    await reconcileReminders(s, k, uid, [spec, { ...spec, id: 't-b' }], 1000);
    expect(await reconcileReminders(s, k, uid, [{ ...spec, fireAt: 3000 }], 1000)).toEqual({ written: 1, removed: 1 });
    expect(await reconcileReminders(s, k, uid, [{ ...spec, fireAt: 3000, title: 'Pay water' }], 1000)).toEqual({ written: 1, removed: 0 });
    expect([...s.docs.keys()]).toEqual(['t-a']);
  });

  it('leaves a repeating reminder the Worker moved forward alone', async () => {
    const k = await key();
    const s = new MemoryReminderStore();
    const j = { id: 'journal', fireAt: 5000, repeat: rule, title: 'Time to log', body: 'x', url: '/journal?log=1' };
    await reconcileReminders(s, k, uid, [j], 1000);
    s.docs.set('journal', { ...s.docs.get('journal')!, fireAt: 9000 }); // the Worker advanced it
    expect(await reconcileReminders(s, k, uid, [j], 6000)).toEqual({ written: 0, removed: 0 });
    // A changed rule is rewritten.
    expect(await reconcileReminders(s, k, uid, [{ ...j, repeat: rule.replace('120', '60') }], 6000)).toEqual({ written: 1, removed: 0 });
  });

  it('rewrites a payload it cannot decrypt', async () => {
    const s = new MemoryReminderStore();
    await reconcileReminders(s, await key(), uid, [spec], 1000);
    expect(await reconcileReminders(s, await key(), uid, [spec], 1000)).toEqual({ written: 1, removed: 0 });
  });
});
