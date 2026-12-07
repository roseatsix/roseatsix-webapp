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
vi.mock('../firebase/init', () => ({ auth: { currentUser: { email: 'me@example.com' } }, signOut: async () => {} }));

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
  el = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <SettingsProvider repo={ready.repo as Repo}>
          <Shell>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/sync-test" element={<SyncTest />} />
            </Routes>
          </Shell>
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
