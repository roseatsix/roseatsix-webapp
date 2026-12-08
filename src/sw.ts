/// <reference lib="webworker" />
// roseatsix service worker: offline precache (Workbox), the "Update available" handshake, and
// reminder push notifications decrypted on the device.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { loadKeyFromIdb, reminderNotification, type PushData } from './push/decode';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// Firebase's auth handler (/__/…) must reach the network, never the SPA fallback.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/__\//] }));
// Receipt OCR engine and language data (large; cached on first use, then offline).
registerRoute(({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/ocr/'), new CacheFirst({ cacheName: 'ocr-v1' }));
// Barcode reader (zxing wasm, hashed name): cached on first use.
registerRoute(({ url }) => url.origin === self.location.origin && url.pathname.endsWith('.wasm'), new CacheFirst({ cacheName: 'wasm-v1' }));

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('push', (e) => {
  let data: PushData = {};
  try {
    const j = e.data?.json() as { data?: PushData } & PushData;
    data = j?.data ?? j ?? {};
  } catch {
    /* not JSON: show the generic text */
  }
  // iOS requires every push to show a notification.
  e.waitUntil(
    reminderNotification(data, loadKeyFromIdb, self.navigator.language).then((n) =>
      self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/pwa-192.png', badge: '/pwa-192.png', data: { url: n.url } })
    )
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data?.url as string) || '/', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      const win = list[0] as WindowClient | undefined;
      if (win) {
        await win.focus();
        await win.navigate(url).catch(() => undefined);
        return;
      }
      await self.clients.openWindow(url);
    })
  );
});
