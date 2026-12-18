// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { RoseDB } from '../db/dexie';
import { Repo } from '../db/repo';
import { SyncEngine } from '../sync/engine';
import { MemoryServer } from '../sync/memoryRemote';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: () => ({ needRefresh: [false], updateServiceWorker: () => {} }) }));
vi.mock('../firebase/init', () => ({ auth: { currentUser: { email: 'me@example.com' } }, signOut: async () => {}, signInWithGoogle: async () => {}, firestore: {}, isStandalone: () => false }));

const ready: Record<string, unknown> = {};
vi.mock('./session', () => ({ useReady: () => ready, useVault: () => ready }));

beforeAll(async () => {
  Element.prototype.scrollIntoView = function () {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const db = new RoseDB('ui-test');
  const repo = new Repo(db);
  const server = new MemoryServer();
  const engine = new SyncEngine({ db, remote: server.remote(), uid: 'u', key, collections: ['settings', 'journalEntries', 'tasks', 'habits'] });
  Object.assign(ready, { repo, engine, db, key, uid: 'u', remote: { usage: { reads: 0, writes: 0 }, getKeyring: async () => null }, removeFromDevice: async () => {} });
  // No lock while testing screens (the lock has its own test below).
  await db.device.put({ k: 'lock', v: { mode: 'pass', after: -1 } });
  await import('../i18n');
});

let root: Root | null = null;
let el: HTMLDivElement;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
});

async function render(path: string) {
  if (root) act(() => root!.unmount());
  const { SettingsProvider } = await import('./settings');
  const { Shell } = await import('./Shell');
  const { ToastProvider } = await import('./toast');
  const { CaptureProvider } = await import('../features/capture/CaptureProvider');
  const { LockGate } = await import('../features/security/lock');
  const { AppRoutes } = await import('../App');
  const { FilesProvider } = await import('../files/FilesProvider');
  el = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <SettingsProvider repo={ready.repo as Repo}>
          <ToastProvider>
            <LockGate>
              <FilesProvider>
                <CaptureProvider>
                  <Shell>
                    <AppRoutes />
                  </Shell>
                </CaptureProvider>
              </FilesProvider>
            </LockGate>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>
    );
  });
  await act(() => new Promise((r) => setTimeout(r, 400)));
}

/** Waits (up to 4 s) until the page shows `text`. */
async function until(text: string) {
  for (let i = 0; i < 40 && !el.textContent?.includes(text); i++) await wait(100);
  return el.textContent ?? '';
}
const wait = (ms = 80) => act(() => new Promise((r) => setTimeout(r, ms)));
const byText = (t: string) => [...el.querySelectorAll('button,a,h1,h2,span,label')].find((n) => n.textContent?.trim() === t) as HTMLElement | undefined;
const click = (n: Element | undefined | null) => act(async () => (n as HTMLElement).click());
const repo = () => ready.repo as Repo;
const setInput = (node: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(node, value);
  node.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('shell and settings', () => {
  it('renders Today with tab bar, sidebar and the garden', async () => {
    await render('/');
    expect(el.querySelector('h1')?.textContent).toBe('Today');
    expect(el.querySelectorAll('nav').length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.dataset.theme).toBe('rose');
  });

  it('switches the 8 garden themes and the language, saved in the encrypted settings record', async () => {
    await render('/settings');
    const tiles = el.querySelectorAll('[role="radiogroup"] button[role="radio"][aria-label]');
    expect(tiles.length).toBeGreaterThanOrEqual(8);
    for (const name of ['Sakura', 'Lavender', 'Sunflower', 'Melati', 'Lotus', 'Moonflower', 'Wisteria', 'Rose']) {
      await click(el.querySelector(`button[role="radio"][aria-label="${name}"]`));
      await wait();
      expect(document.documentElement.dataset.theme).toBe(name.toLowerCase());
    }
    await click(byText('Bahasa Indonesia'));
    await wait();
    expect(el.querySelector('h1')?.textContent).toBe('Pengaturan');
    const rec = await repo().get<{ locale: string; theme: string }>('settings', 'main');
    expect(rec?.data).toMatchObject({ locale: 'id', theme: 'rose' });
    expect(await (ready.db as RoseDB).outbox.get('settings/main')).toBeTruthy();
    await click(byText('English'));
    await wait();
    expect(el.querySelector('h1')?.textContent).toBe('Settings');
  });

  it('lists every module on; turning Money off removes its tab; Export opens the export page', async () => {
    await render('/settings/modules');
    expect([...el.querySelectorAll('[role=switch]')].filter((x) => (x as HTMLButtonElement).disabled)).toEqual([]);
    expect(el.querySelectorAll('[role=switch][aria-checked=true]').length).toBe(5);
    const money = el.querySelector('[role=switch][aria-label="Money"]') as HTMLElement;
    await click(money);
    await wait();
    expect([...el.querySelectorAll('nav a')].map((a) => a.textContent)).not.toContain('Money');
    await click(el.querySelector('[role=switch][aria-label="Money"]') as HTMLElement);
    await wait();
    expect([...el.querySelectorAll('nav a')].map((a) => a.textContent)).toContain('Money');
    await render('/settings/today');
    expect(el.textContent).toContain('Next up');
    expect(el.textContent).toContain('Spending');
    await render('/settings');
    expect(byText('Export')?.closest('.later')).toBeFalsy();
    expect(byText('Export')?.closest('a')?.getAttribute('href')).toBe('/tools/export');
  });

  it('shows the document tools on the Tools tab', async () => {
    await render('/tools');
    const text = await until('Merge PDF');
    expect(text).toContain('Document tools');
  });

  it('shows sync status, devices and the security page', async () => {
    await (await import('./deviceInfo')).heartbeat(repo());
    await render('/settings/sync');
    await until('This ');
    expect(el.textContent).toContain('Changes to send');
    expect(el.textContent).toMatch(/This (Windows|Mac|Linux|iPhone|Android|Chromebook|iPad)/);
    await render('/settings/security');
    expect(el.textContent).toContain('Auto-lock');
    expect(el.textContent).toContain('Never');
  });
});

describe('journal, tasks, habits, search', () => {
  it('saves a journal entry from the full form and lists it on the day', async () => {
    const { seedDefaultCategories } = await import('../db/ops');
    await seedDefaultCategories(repo(), 'en');
    await render('/journal/new');
    await until('Health');
    for (const n of ['Work', 'Travel', 'Eat', 'Personal', 'Health']) expect(byText(n)).toBeTruthy();
    setInput(el.querySelector('textarea')!, 'Wrote the year view');
    await wait();
    await click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Save'));
    await wait(150);
    const entries = (await repo().list('journalEntries')) as { data: { text: string; categoryId: string } }[];
    expect(entries.map((e) => e.data)).toEqual([expect.objectContaining({ categoryId: 'cat-work' })]);
    await render('/journal');
    expect(el.textContent).toContain('Journal');
  });

  it('adds a task, shows it on Today and completes it', async () => {
    await render('/tasks/new');
    setInput(el.querySelector('input:not([type])')!, 'Pay electricity');
    await wait();
    await click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Save'));
    await wait(150);
    const tasks = (await repo().list('tasks')) as { id: string; data: { title: string } }[];
    expect(tasks.map((x) => x.data.title)).toEqual(['Pay electricity']);
    const id = tasks[0].id;
    await repo().put('tasks', id, { ...tasks[0].data, dueAt: Date.now(), allDay: true });
    await render('/');
    expect(await until('Pay electricity')).toContain('Pay electricity');
    await click(el.querySelector('button[aria-label="Mark done"]'));
    await wait(700);
    const rec = (await repo().get('tasks', id)) as { data: { doneAt: number | null } };
    expect(rec.data.doneAt).not.toBeNull();
    await render(`/tasks/${id}`);
    expect(await until('Pay electricity')).toContain('Pay electricity');
  });

  it('asks for the due time in the reminder picker and fills in 09:00 when there is none', async () => {
    await render('/tasks/new');
    setInput(el.querySelector('input:not([type])')!, 'Renew passport');
    setInput(el.querySelector('input[type=date]')!, '2027-03-01');
    await wait();
    await click(byText('Reminder')?.closest('button'));
    await wait();
    const dialog = document.querySelector('dialog')!;
    const time = dialog.querySelector('input[type=time]') as HTMLInputElement;
    expect(time.value).toBe('');
    const options = [...dialog.querySelectorAll('button[aria-pressed]')];
    await click(options[3]); // 15 min before
    await wait();
    expect((dialog.querySelector('input[type=time]') as HTMLInputElement).value).toBe('09:00');
    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Done'));
    await wait();
    await click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Save'));
    await wait(150);
    const saved = ((await repo().list('tasks')) as { id: string; data: { title: string; allDay: boolean; dueAt: number; remind: unknown } }[]).find((x) => x.data.title === 'Renew passport')!;
    expect(saved.data).toMatchObject({ allDay: false, remind: { before: 15 } });
    expect(new Date(saved.data.dueAt).getHours()).toBe(9);
    await repo().remove('tasks', saved.id);
  });

  it(`shows at most ${5} rows in Next up, then More and Less`, async () => {
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) {
      const id = `many-${i}`;
      ids.push(id);
      await repo().put('tasks', id, { title: `Chore ${i}`, notes: '', dueAt: Date.now(), allDay: true, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], remind: null, subtasks: [], doneAt: null, tags: [], links: [] });
    }
    await render('/');
    await until('Chore');
    expect(el.querySelectorAll('button[aria-label="Mark done"]')).toHaveLength(5);
    await click(byText('More')?.closest('button'));
    expect(el.querySelectorAll('button[aria-label="Mark done"]')).toHaveLength(7);
    expect(byText('Less')).toBeTruthy();
    for (const id of ids) await repo().remove('tasks', id);
  });

  it('shows the glance strip and Poppy in the Today garden', async () => {
    await repo().put('tasks', 'glance-1', { title: 'Water plants', notes: '', dueAt: Date.now(), allDay: true, priority: 0, categoryId: null, repeatRule: null, reminderIds: [], remind: null, subtasks: [], doneAt: null, tags: [], links: [] });
    await render('/');
    await until('Water plants');
    const tiles = [...el.querySelectorAll('a[href="/tasks"], a[href="/journal"]')].map((a) => a.textContent);
    expect(tiles.some((x) => /^Tasks\d/.test(x ?? ''))).toBe(true);
    expect(tiles.some((x) => x?.startsWith('Logged'))).toBe(true);
    expect(el.querySelectorAll('svg g.cat')).toHaveLength(1);
    // Leave Today with the tab bar (same app, so the new page renders before Today unmounts).
    await click([...el.querySelectorAll('nav a[href="/journal"]')][0] as HTMLElement);
    await wait();
    // Leaving Today: the next garden plays the exit, then drops the cat.
    const out = el.querySelector('svg g.cat > g.cat-out');
    expect(out).not.toBeNull();
    await act(async () => ['animationend', 'webkitAnimationEnd'].forEach((n) => out!.dispatchEvent(new Event(n, { bubbles: true }))));
    expect(el.querySelectorAll('svg g.cat')).toHaveLength(0);
    await repo().remove('tasks', 'glance-1');
  });

  it('adds a habit and checks it today', async () => {
    await render('/habits/new');
    setInput(el.querySelector('input:not([type])')!, 'Water');
    await wait();
    await click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Save'));
    await wait(150);
    const hs = (await repo().list('habits')) as { id: string; data: { name: string; repeat?: string; checkins: string[] } }[];
    expect(hs.map((h) => h.data.name)).toEqual(['Water']);
    await render(`/habits/${hs[0].id}`);
    await until('Mark done today');
    await click([...el.querySelectorAll('button')].find((b) => /Mark done today/.test(b.textContent ?? '')));
    await wait();
    const after = (await repo().get('habits', hs[0].id)) as { data: { checkins: string[] } };
    expect(after.data.checkins).toHaveLength(1);
  });

  it('renders the year view with 12 months', async () => {
    await render('/journal?view=year&y=2027');
    expect(await until('Jan')).toContain('Dec');
  });

  it('shows imported Google events (device-only) in the month view', async () => {
    await repo().db.gcal.put({ id: 'primary:1', calendar: 'primary', title: 'Team sync', startAt: new Date(2027, 0, 5, 10).getTime(), endAt: null, allDay: false, location: 'Zoom', link: 'https://calendar.google.com/e' });
    await render('/journal?view=month&m=2027-01&day=2027-01-05');
    expect(await until('Team sync')).toContain('Team sync');
    expect((await repo().db.outbox.toArray()).some((o) => o.collection === ('gcal' as never))).toBe(false);
  });

  it('finds a task from the search page', async () => {
    await render('/search?q=electricity');
    expect(await until('Pay electricity')).toContain('Pay electricity');
  });

  it('lists tags and renames one on every record', async () => {
    const tasks = (await repo().list('tasks')) as { id: string; data: Record<string, unknown> }[];
    await repo().put('tasks', tasks[0].id, { ...tasks[0].data, tags: ['bills'] });
    await render('/tags');
    expect(await until('bills')).toContain('bills');
    const { retag } = await import('../features/tags/TagsPages');
    await retag(repo(), 'bills', 'home-bills');
    const t = (await repo().get('tasks', tasks[0].id)) as { data: { tags: string[] } };
    expect(t.data.tags).toEqual(['home-bills']);
  });
});

describe('backup and export', () => {
  it('shows the backup screen (ST08)', async () => {
    await render('/settings/backup');
    const text = await until('Weekly backup');
    for (const s of ['Last backup', 'Never', 'Restore from backup', 'Import file', 'Export data', 'Back up now']) expect(text).toContain(s);
  });

  it('exports the chosen modules as one ZIP (V07)', async () => {
    const saved: string[] = [];
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    const anchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      saved.push(this.download);
    };
    try {
      await render('/tools/export');
      const text = await until('Backup file');
      for (const s of ['Journal', 'Money', 'Home', 'Vault', 'Restore']) expect(text).toContain(s);
      await click([...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Export'));
      for (let i = 0; i < 30 && !saved.length; i++) await wait(100);
      expect(saved).toEqual([expect.stringMatching(/^poppy-export-\d{4}-\d{2}-\d{2}\.zip$/)]);
      expect(el.textContent).not.toContain('Export failed');
    } finally {
      HTMLAnchorElement.prototype.click = anchorClick;
    }
  });
});

describe('lock', () => {
  it('locks on start after the auto-lock time and unlocks with the passphrase', async () => {
    const { createKeyring } = await import('../crypto/keyring');
    const { doc } = await createKeyring('kucing oren 42', { kdf: 'pbkdf2-sha256', pbkdf2Iterations: 1000 });
    const db = ready.db as RoseDB;
    await db.device.put({ k: 'keyring', v: doc });
    await db.device.put({ k: 'lock', v: { mode: 'pass', after: 0 } });
    await render('/');
    expect(el.querySelector('h1')).toBeNull();
    const input = el.querySelector('input[type="password"]') as HTMLInputElement;
    setInput(input, 'wrong pass');
    await wait();
    await act(async () => (el.querySelector('form') as HTMLFormElement).requestSubmit());
    await wait(300);
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    setInput(input, 'kucing oren 42');
    await wait();
    await act(async () => (el.querySelector('form') as HTMLFormElement).requestSubmit());
    await wait(300);
    expect(el.querySelector('h1')?.textContent).toBe('Today');
    await db.device.put({ k: 'lock', v: { mode: 'pass', after: -1 } });
  });
});
