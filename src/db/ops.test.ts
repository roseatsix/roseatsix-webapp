import { beforeEach, describe, expect, it } from 'vitest';
import { dayKey } from '../domain/dates';
import type { JournalCategory, Task } from '../domain/types';
import { RoseDB } from './dexie';
import { completeTask, entriesForTask, reopenTask, seedDefaultCategories, toggleSubtask } from './ops';
import { Repo } from './repo';

let repo: Repo;
let n = 0;
beforeEach(() => {
  repo = new Repo(new RoseDB(`ops-${++n}`));
});

const task = (p: Partial<Task>): Task => ({ title: 'x', notes: '', dueAt: null, allDay: false, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], subtasks: [], doneAt: null, tags: [], links: [], ...p });

describe('default categories', () => {
  it('seeds Work, Travel, Eat, Personal, Health once, in the chosen language', async () => {
    expect(await seedDefaultCategories(repo, 'id')).toBe(true);
    const cats = (await repo.list<JournalCategory>('journalCategories')).sort((a, b) => a.data.order - b.data.order);
    expect(cats.map((c) => c.data.name)).toEqual(['Kerja', 'Perjalanan', 'Makan', 'Pribadi', 'Kesehatan']);
    // Two short-text prompts each; Kerja, Makan and Kesehatan add a Rating prompt.
    expect(cats.map((c) => c.data.prompts.map((p) => p.type ?? 'text').join(','))).toEqual(['text,text,rating', 'text,text', 'text,text,rating', 'text,text', 'text,text,rating']);
    expect(await seedDefaultCategories(repo, 'en')).toBe(false);
  });

  it('does not re-seed after the user deleted every category', async () => {
    await seedDefaultCategories(repo, 'en');
    for (const c of await repo.list('journalCategories')) await repo.remove('journalCategories', c.id);
    expect(await seedDefaultCategories(repo, 'en')).toBe(false);
  });
});

describe('task actions', () => {
  it('completes a one-off task and can reopen it', async () => {
    await repo.put('tasks', 't', task({}));
    expect(await completeTask(repo, 't', 1000)).toBe('t');
    expect((await repo.get<Task>('tasks', 't'))?.data.doneAt).toBe(1000);
    expect(await completeTask(repo, 't', 2000)).toBeNull();
    await reopenTask(repo, 't');
    expect((await repo.get<Task>('tasks', 't'))?.data.doneAt).toBeNull();
  });

  it('moves a repeating task forward, resets subtasks and keeps a done copy', async () => {
    const due = new Date(2026, 11, 7, 9).getTime();
    await repo.put('tasks', 'r', task({ title: 'Water plants', dueAt: due, repeatRule: { freq: 'daily', interval: 2 }, subtasks: [{ id: 's', title: 's', done: true }] }));
    const doneId = await completeTask(repo, 'r', new Date(2026, 11, 7, 10).getTime());
    const next = (await repo.get<Task>('tasks', 'r'))!.data;
    expect(dayKey(next.dueAt!)).toBe('2026-12-09');
    expect(next.doneAt).toBeNull();
    expect(next.subtasks[0].done).toBe(false);
    const done = (await repo.get<Task>('tasks', doneId!))!.data;
    expect(done).toMatchObject({ title: 'Water plants', dueAt: due, repeatRule: null });
    expect(done.links).toEqual([{ collection: 'tasks', id: 'r' }]);
  });

  it('toggles subtasks and finds linked journal entries', async () => {
    await repo.put('tasks', 't', task({ subtasks: [{ id: 'a', title: 'a', done: false }] }));
    await toggleSubtask(repo, 't', 'a');
    expect((await repo.get<Task>('tasks', 't'))?.data.subtasks[0].done).toBe(true);
    const e = (id: string, ts: number, p: object) => ({ id, createdAt: 0, editedAt: 0, deleted: false, version: 0, data: { timestamp: ts, categoryId: null, text: id, promptAnswers: [], mood: null, taskId: null, tags: [], links: [], ...p } });
    const list = [e('a', 1, { taskId: 't' }), e('b', 2, { links: [{ collection: 'tasks', id: 't' }] }), e('c', 3, {})];
    expect(entriesForTask(list as never, 't').map((x) => x.id)).toEqual(['b', 'a']);
  });
});
