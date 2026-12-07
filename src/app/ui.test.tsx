// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { RoseDB } from '../db/dexie';
import { Repo } from '../db/repo';
import { SyncEngine } from '../sync/engine';
import { MemoryServer } from '../sync/memoryRemote';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: () => ({ needRefresh: [false], updateServiceWorker: () => {} }) }));
vi.mock('../firebase/init', () => ({ auth: { currentUser: { email: 'me@example.com' } }, signOut: async () => {}, firestore: {}, isStandalone: () => false }));

const ready: Record<string, unknown> = {};
vi.mock('./session', () => ({ useReady: () => ready, useVault: () => ready }));

beforeAll(async () => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const db = new RoseDB('ui-test');
  const repo = new Repo(db);
  const server = new MemoryServer();
  const engine = new SyncEngine({ db, remote: server.remote(), uid: 'u', key, collections: ['settings', 'testNotes'] });
  Object.assign(ready, { repo, engine, db, remote: { usage: { reads: 0, writes: 0 } }, removeFromDevice: async () => {} });
  await import('../i18n');
});

let root: Root;
let el: HTMLDivElement;
afterEach(() => act(() => root.unmount()));

async function render(path: string) {
  const { SettingsProvider } = await import('./settings');
  const { Shell } = await import('./Shell');
  const { Today } = await import('../screens/Today');
  const { Settings } = await import('../screens/Settings');
  const { SyncTest } = await import('../screens/SyncTest');
  const { ToastProvider } = await import('./toast');
  const { CaptureProvider } = await import('../features/capture/CaptureProvider');
  const { SearchProvider } = await import('../features/search/SearchProvider');
  const { JournalScreen } = await import('../features/journal/JournalScreen');
  const { YearScreen } = await import('../features/journal/YearScreen');
  const { MonthView } = await import('../features/journal/MonthView');
  const { HabitsScreen } = await import('../features/habits/HabitsScreen');
  const { CategoriesScreen } = await import('../features/categories/CategoriesScreen');
  const { CategoryEditor } = await import('../features/categories/CategoryEditor');
  const { TasksScreen } = await import('../features/tasks/TasksScreen');
  const { TaskDetail } = await import('../features/tasks/TaskDetail');
  el = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <SettingsProvider repo={ready.repo as Repo}>
          <ToastProvider><CaptureProvider><SearchProvider>
          <Shell>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/journal" element={<JournalScreen />} />
              <Route path="/journal/year" element={<YearScreen />} />
              <Route path="/journal/month" element={<MonthView />} />
              <Route path="/habits" element={<HabitsScreen />} />
              <Route path="/journal/categories" element={<CategoriesScreen />} />
              <Route path="/journal/categories/:id" element={<CategoryEditor />} />
              <Route path="/tasks" element={<TasksScreen />} />
              <Route path="/tasks/:id" element={<TaskDetail />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/sync-test" element={<SyncTest />} />
            </Routes>
          </Shell>
          </SearchProvider></CaptureProvider></ToastProvider>
        </SettingsProvider>
      </MemoryRouter>
    );
  });
  await act(() => new Promise((r) => setTimeout(r, 50)));
}

const wait = () => act(() => new Promise((r) => setTimeout(r, 80)));
const byText = (t: string) => [...el.querySelectorAll('button,a,option,h1,h2,span')].find((n) => n.textContent?.trim() === t) as HTMLElement | undefined;

describe('app shell', () => {
  it('renders Today with tab bar, sidebar and garden', async () => {
    await render('/');
    expect(el.querySelector('h1')?.textContent).toBe('Today');
    expect(el.querySelectorAll('nav')).toHaveLength(2); // sidebar + tab bar
    expect(el.querySelector('svg path[fill="var(--grass1)"]')).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('rose');
  });

  it('switches all 9 themes and the language from Settings, persisted in the encrypted settings record', async () => {
    await render('/settings');
    const cards = [...el.querySelectorAll('button[aria-pressed]')].filter((b) => b.querySelector('svg[viewBox="0 0 160 96"]'));
    expect(cards).toHaveLength(9);
    for (const slug of ['sakura', 'lavender', 'sunflower', 'melati', 'lotus', 'office', 'office-night', 'moonflower', 'rose']) {
      const name = slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
      await act(async () => byText(name)!.closest('button')!.click());
      await wait();
      expect(document.documentElement.dataset.theme).toBe(slug);
    }
    const select = el.querySelector('#lang') as HTMLSelectElement;
    await act(async () => {
      select.value = 'id';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await wait();
    expect(el.querySelector('h1')?.textContent).toBe('Pengaturan');
    expect(byText('Hari ini')).toBeTruthy();
    const rec = await (ready.repo as Repo).get<{ locale: string; theme: string }>('settings', 'main');
    expect(rec?.data).toMatchObject({ locale: 'id', theme: 'rose' });
    expect(await (ready.db as RoseDB).outbox.get('settings/main')).toBeTruthy();
  });

  it('shows the buddy on Today and switches it from Settings', async () => {
    const repo = ready.repo as Repo;
    const cur = await repo.get<Record<string, unknown>>('settings', 'main');
    await repo.put('settings', 'main', { ...cur?.data, locale: 'en' });
    await render('/');
    expect(el.querySelector('svg[aria-label="Pollen the bee, happy"]')).toBeTruthy();
    root.unmount();
    await render('/settings');
    await act(async () => byText('Bud the sprout')!.closest('button')!.click());
    await wait();
    expect((await (ready.repo as Repo).get<{ buddy: string }>('settings', 'main'))?.data.buddy).toBe('sprout');
    await act(async () => byText('None')!.closest('button')!.click());
    await wait();
    root.unmount();
    await render('/');
    expect(el.querySelector('svg[aria-label*="the "]')).toBeNull();
  });

  it('adds a note on the sync test screen', async () => {
    await render('/settings/sync-test');
    const input = el.querySelector('input') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(input, 'hello from test');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => input.form!.requestSubmit());
    await wait();
    expect(el.textContent).toContain('hello from test');
  });
});

describe('phase 2: journal, tasks, year, categories, search', () => {
  const repo = () => ready.repo as Repo;
  const setInput = (node: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('seeds the five default categories and saves a journal entry from quick capture', async () => {
    const { seedDefaultCategories } = await import('../db/ops');
    const i18n = (await import('../i18n')).default;
    await act(() => i18n.changeLanguage('en'));
    await seedDefaultCategories(repo(), 'en');
    await render('/journal');
    expect(el.querySelector('h1')?.textContent).toBe('Journal');
    await act(async () => (el.querySelector('button[aria-label="Quick capture"]') as HTMLElement).click());
    await wait();
    for (const n of ['Work', 'Travel', 'Eat', 'Personal', 'Health']) expect(byText(n)).toBeTruthy();
    expect(byText('What did I just finish?')).toBeTruthy(); // Work prompt (first category)
    setInput(el.querySelector('textarea')!, 'Wrote the year view');
    await wait();
    await act(async () => (el.querySelector('button[aria-label="Save"]') as HTMLElement).click());
    await wait();
    const entries = (await repo().list('journalEntries')) as { data: { text: string; categoryId: string } }[];
    expect(entries.map((e) => e.data)).toEqual([expect.objectContaining({ text: 'Wrote the year view', categoryId: 'cat-work' })]);
    expect(el.textContent).toContain('Wrote the year view');
    expect(el.textContent).toContain('1 entry');
    // The first entry of a day has no logged time yet: no empty category-time card.
    expect(el.querySelector('[style*="grow"]')).toBeNull();
  });

  it('shows a task due today on Today and completes it with the bloom', async () => {
    const id = 'task-1';
    await repo().put('tasks', id, { title: 'Pay electricity', notes: '', dueAt: Date.now(), allDay: true, priority: 2, categoryId: 'cat-personal', repeatRule: null, reminderIds: [], subtasks: [], doneAt: null, tags: [], links: [] });
    await render('/');
    expect(el.querySelector('a[href="/tasks/task-1"]')?.textContent).toContain('Pay electricity');
    expect(el.textContent).toContain('1 left');
    await act(async () => (el.querySelector('button[aria-label^="Mark “Pay electricity” done"]') as HTMLElement).click());
    await act(() => new Promise((r) => setTimeout(r, 700)));
    const rec = (await repo().get('tasks', id)) as { data: { doneAt: number | null } };
    expect(rec.data.doneAt).not.toBeNull();
    expect(el.textContent).toContain('0 left');
    expect(el.textContent).toContain('Done');
    expect(el.textContent).toContain('Done: Pay electricity');
  });

  it('renders the task list views and the task detail', async () => {
    await render('/tasks?view=done');
    expect(el.querySelector('a[href="/tasks/task-1"]')?.textContent).toContain('Pay electricity');
    await render('/tasks/task-1');
    expect(el.querySelector('h1')?.textContent).toBe('Pay electricity');
    expect(byText('Reopen')).toBeTruthy();
  });

  it('renders the year view with 12 months and red holidays', async () => {
    await render('/journal/year');
    const year = new Date().getFullYear();
    expect(el.textContent).toContain(String(year));
    expect(el.querySelectorAll('section[aria-label]').length).toBe(12);
    expect(el.querySelectorAll('span.text-hol').length).toBeGreaterThan(52); // Sundays + holidays
  });

  it('edits a category: adds a prompt and saves', async () => {
    await render('/journal/categories/cat-eat');
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Add prompt'))!.click());
    const inputs = el.querySelectorAll('input[placeholder="New question"]');
    setInput(inputs[inputs.length - 1] as HTMLInputElement, 'Where did I eat?');
    await wait();
    await act(async () => byText('Done')!.click());
    await wait();
    const c = (await repo().get('journalCategories', 'cat-eat')) as { data: { prompts: { question: string; order: number }[] } };
    expect(c.data.prompts.map((p) => p.question)).toEqual(['What did I eat?', 'How do I feel after eating?', 'Where did I eat?']);
  });

  it('searches across modules with Ctrl+K', async () => {
    await render('/');
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })));
    await wait();
    setInput(el.querySelector('input[type="search"]')!, 'electric');
    await wait();
    expect(el.textContent).toContain('1 result');
    expect(el.textContent).toContain('Pay electricity');
  });

  it('adds a new task from quick capture', async () => {
    await render('/');
    await act(async () => (el.querySelector('button[aria-label="Quick capture"]') as HTMLElement).click());
    await wait();
    await act(async () => byText('Task')!.click());
    await wait();
    setInput(el.querySelector('input[placeholder="What needs doing?"]')!, 'Buy stamps');
    await wait();
    const save = el.querySelector('button[aria-label="Save"]') as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    await wait();
    const all = (await repo().list('tasks')) as { data: { title: string } }[];
    expect(all.map((x) => x.data.title)).toContain('Buy stamps');
  });

  it('desktop sidebar has only the five design items (no Tasks)', async () => {
    await render('/');
    const aside = el.querySelector('aside nav')!;
    expect([...aside.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Today', 'Journal', 'Money', 'Home', 'Tools']);
  });

  it('marks Hijri month starts with a straight underline, not a rounded one', async () => {
    await render('/journal/year');
    const marks = [...el.querySelectorAll('span.border-health')];
    expect(marks.length).toBeGreaterThan(10);
    for (const m of marks) if (!m.className.includes('bg-accent')) expect(m.className).not.toMatch(/rounded/);
  });

  it('a prompt set to 1–5 in the category editor is answered on a scale in capture', async () => {
    await render('/journal/categories/cat-eat');
    await act(async () => (el.querySelector('button[aria-label="1–5 scale for “How do I feel after eating?”"]') as HTMLElement).click());
    await act(async () => byText('Done')!.click());
    await wait();
    await render('/journal');
    await act(async () => (el.querySelector('button[aria-label="Quick capture"]') as HTMLElement).click());
    await wait();
    await act(async () => byText('Eat')!.closest('button')!.click());
    await wait();
    expect(el.textContent).not.toContain('Mood');
    await act(async () => (el.querySelector('button[aria-label="How do I feel after eating?: 4"]') as HTMLElement).click());
    await act(async () => (el.querySelector('button[aria-label="Save"]') as HTMLElement).click());
    await wait();
    const all = (await repo().list('journalEntries')) as { data: { categoryId: string; promptAnswers: { promptId: string; answer: string }[] } }[];
    const eat = all.find((e) => e.data.categoryId === 'cat-eat')!;
    expect(eat.data.promptAnswers).toEqual([{ promptId: 'cat-eat-p2', answer: '4' }]);
    expect(el.textContent).toContain('4/5');
  });

  it('opens an upcoming event in its dialog from the Today coming-up list', async () => {
    const at = new Date(); at.setHours(23, 0, 0, 0);
    await repo().put('events', 'ev-1', { title: 'Dinner with Sari', startAt: at.getTime(), endAt: null, allDay: false, location: '', notes: '', categoryId: null, tags: [], links: [] });
    await render('/');
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Coming up · 7 d'))!.click());
    await wait();
    expect(el.textContent).toContain('Coming up · 30 days');
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Dinner with Sari') && b.textContent.includes('Event'))!.click());
    await wait();
    expect(el.textContent).toContain('Edit event');
    expect((el.querySelector('input[placeholder="Event title"]') as HTMLInputElement).value).toBe('Dinner with Sari');
  });

  it('sets a task reminder in capture and shows it on the task page', async () => {
    const pick = (sel: HTMLSelectElement, v: string) => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, v);
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    };
    await render('/');
    await act(async () => (el.querySelector('button[aria-label="Quick capture"]') as HTMLElement).click());
    await wait();
    await act(async () => byText('Task')!.click());
    await wait();
    setInput(el.querySelector('input[placeholder="What needs doing?"]')!, 'Pay electricity');
    setInput(el.querySelector('input[type="date"]')!, '2030-01-02');
    await wait();
    await act(async () => pick(el.querySelector('select[aria-label="Reminder"]')!, 'b15'));
    await wait();
    expect(el.textContent).toContain('15 min before');
    await act(async () => (el.querySelector('button[aria-label="Save"]') as HTMLElement).click());
    await wait();
    const all = (await repo().list('tasks')) as { id: string; data: { title: string; remind?: unknown } }[];
    const task = all.find((x) => x.data.title === 'Pay electricity')!;
    expect(task.data.remind).toEqual({ before: 15 });
    await render(`/tasks/${task.id}`);
    expect(el.textContent).toContain('15 min before');
  });

  it('has one journal reminder in Settings, none per category', async () => {
    await render('/journal/categories/cat-eat');
    expect(el.textContent).not.toContain('Remind');
    await render('/settings');
    expect(el.textContent).toContain('Notifications on this device');
    const sel = el.querySelector('select[aria-label="Journal reminder"]') as HTMLSelectElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, '120');
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await wait();
    const st = (await repo().list('settings')) as { data: { journalReminder?: { every: number; days: number[] } } }[];
    expect(st[0].data.journalReminder).toMatchObject({ every: 120, from: '09:00', to: '17:00', days: [1, 2, 3, 4, 5] });
    expect(el.textContent).toContain('Every 2 h');
  });

  it('month view lists the picked day: holiday, event and task; the event opens its dialog', async () => {
    const at = new Date(2027, 0, 1, 19, 0).getTime();
    await repo().put('events', 'ev-m', { title: 'Fireworks', startAt: at, endAt: null, allDay: false, location: 'Monas', notes: '', categoryId: null, tags: [], links: [] });
    await repo().put('tasks', 'tk-m', { title: 'Buy confetti', notes: '', dueAt: new Date(2027, 0, 1).getTime(), allDay: true, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], subtasks: [], doneAt: null, tags: [], links: [] });
    await render('/journal/month?m=2027-01&day=2027-01-01');
    expect(el.textContent).toContain('January 2027');
    expect(el.textContent).toContain('Fireworks');
    expect(el.textContent).toContain('Buy confetti');
    // 1 January is a holiday (red, listed).
    expect(el.querySelector('.text-hol')).not.toBeNull();
    await act(async () => (el.querySelector('button[aria-label="Next month"]') as HTMLElement).click());
    await wait();
    expect(el.textContent).toContain('February 2027');
    expect(el.textContent).not.toContain('Fireworks');
    await act(async () => (el.querySelector('button[aria-label="Previous month"]') as HTMLElement).click());
    await wait();
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Fireworks'))!.click());
    await wait();
    expect(el.textContent).toContain('Edit event');
  });

  it('adds a habit, checks it from Today and counts the streak', async () => {
    await render('/habits');
    setInput(el.querySelector('input[placeholder="e.g. Drink water"]')!, 'Water');
    await wait();
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Add habit')!.click());
    await wait();
    const hs = (await repo().list('habits')) as { id: string; data: { name: string; frequency: string; checkins: string[] } }[];
    expect(hs.map((h) => [h.data.name, h.data.frequency])).toEqual([['Water', 'daily']]);
    expect(el.textContent).toContain('0 day streak');

    await render('/');
    const pill = [...el.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent === 'Water') as HTMLButtonElement;
    expect(pill.getAttribute('aria-pressed')).toBe('false');
    await act(async () => pill.click());
    await wait();
    const after = (await repo().get('habits', hs[0].id)) as { data: { checkins: string[] } };
    expect(after.data.checkins).toHaveLength(1);
    expect(el.textContent).toContain('1/1');
    await render('/habits');
    expect(el.textContent).toContain('1 day streak');
  });

  it('shows imported Google events (device-only) as grey dots and rows in the month view', async () => {
    await repo().db.gcal.put({ id: 'primary:1', calendar: 'primary', title: 'Team sync', startAt: new Date(2027, 0, 5, 10).getTime(), endAt: null, allDay: false, location: 'Zoom', link: 'https://calendar.google.com/e' });
    await render('/journal/month?m=2027-01&day=2027-01-05');
    expect(el.textContent).toContain('Team sync');
    expect(el.querySelector('button[aria-pressed][aria-label="Google"], button[aria-pressed]')).not.toBeNull();
    expect([...el.querySelectorAll('button[aria-pressed]')].some((b) => b.textContent === 'Google')).toBe(true);
    expect((el.querySelector('a[href="https://calendar.google.com/e"]') as HTMLAnchorElement).rel).toContain('noopener');
    // Not a synced collection: nothing queued for Firestore.
    expect((await repo().db.outbox.toArray()).some((o) => o.collection === ('gcal' as never))).toBe(false);
    await render('/settings');
    expect(el.textContent).toContain('Google Calendar');
  });
});
