// Getting the app back when it can't start: a failed script load after a deploy, a crash, or a
// start-up that never finishes (index.html's watchdog). See also the inline script in index.html.

const KEY = 'poppy.reloadedAt';

/** Reload, at most once a minute (so a page that fails every time doesn't loop). */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* no storage: reload anyway */
  }
  location.reload();
  return true;
}

/**
 * Start over from the server: drop the service worker and its cached files, then reload. Local
 * data (IndexedDB) and sign-in stay. Offline there is nothing newer to load, so it only reloads.
 */
export async function freshReload() {
  if (navigator.onLine) {
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
      const keys = 'caches' in window ? await caches.keys() : [];
      await Promise.all(keys.filter((k) => k.startsWith('workbox-precache')).map((k) => caches.delete(k)));
    } catch {
      /* reload anyway */
    }
  }
  location.reload();
}

/** A lazy-loaded file that no longer exists after a deploy (Vite's preload error): reload once. */
export function reloadOnStaleChunks() {
  window.addEventListener('vite:preloadError', (e) => {
    if (reloadOnce()) e.preventDefault();
  });
}
