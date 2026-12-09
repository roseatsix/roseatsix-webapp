import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { CapacitorShareTarget, type SharedFile } from '@capgo/capacitor-share-target';
import { handFiles, toToolFile } from '../features/toolkit/files';
import { apkFromRelease, newerVersion, RELEASES_API, type ApkInfo } from './update';

/** poppy://open/<path> (launcher shortcuts) to an app route. */
export function routeOf(url: string): string | null {
  const m = /^poppy:\/\/open(\/[^#]*)?$/.exec(url);
  return m ? m[1] || '/' : null;
}

/** Android back: close the open sheet, else go back a page, else leave the app. */
function onBack(canGoBack: boolean) {
  const dialogs = document.querySelectorAll('dialog[open]');
  const top = dialogs[dialogs.length - 1];
  if (top) return void top.dispatchEvent(new Event('cancel', { cancelable: true }));
  if (canGoBack && window.history.state?.idx > 0) window.history.back();
  else void App.minimizeApp();
}

async function sharedToTools(files: SharedFile[]) {
  const list = await Promise.all(
    files
      .filter((f) => f.mimeType === 'application/pdf' || f.mimeType.startsWith('image/'))
      .map(async (f) => {
        const blob = await (await fetch(Capacitor.convertFileSrc(f.uri))).blob();
        return toToolFile(new File([blob], f.name, { type: f.mimeType }));
      })
  );
  if (list.length) handFiles(list);
  return list.length > 0;
}

/**
 * The APK's links to Android: back button, launcher shortcuts, notification taps, files shared
 * from other apps (to Tools) and the update check. Renders the update banner.
 */
export function NativeBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    const subs = [
      App.addListener('backButton', ({ canGoBack }) => onBack(canGoBack)),
      App.addListener('appUrlOpen', ({ url }) => {
        const to = routeOf(url);
        if (to) navigate(to);
      }),
      LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
        const url = (notification.extra as { url?: string } | undefined)?.url;
        if (url?.startsWith('/')) navigate(url);
      }),
      CapacitorShareTarget.addListener('shareReceived', (e) => {
        void sharedToTools(e.files ?? []).then((ok) => ok && navigate('/tools'));
      })
    ];
    // Links that would open a new window (subscription pages, the APK download) go to the browser.
    const external = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[target=_blank]') as HTMLAnchorElement | null;
      if (!a || !/^https?:/.test(a.href)) return;
      e.preventDefault();
      window.location.href = a.href;
    };
    document.addEventListener('click', external, true);
    void App.getLaunchUrl().then((r) => {
      const to = r?.url ? routeOf(r.url) : null;
      if (to && to !== '/') navigate(to, { replace: true });
    });
    return () => {
      document.removeEventListener('click', external, true);
      subs.forEach((s) => void s.then((h) => h.remove()));
    };
  }, [navigate]);
  return <ApkUpdateBanner />;
}

/** Checks GitHub for a newer APK release on open and every 6 hours; the banner downloads it. */
function ApkUpdateBanner() {
  const { t } = useTranslation();
  const [info, setInfo] = useState<ApkInfo | null>(null);
  useEffect(() => {
    const check = () =>
      void fetch(RELEASES_API, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } })
        .then((r) => (r.ok ? r.json() : null))
        .then((r) => {
          const i = r ? apkFromRelease(r) : null;
          setInfo(i && newerVersion(i.version, __APP_VERSION__) ? i : null);
        })
        .catch(() => undefined);
    check();
    const id = setInterval(check, 6 * 3_600_000);
    return () => clearInterval(id);
  }, []);
  if (!info) return null;
  return (
    <div role="status" className="anim-fade fixed inset-x-3 top-[calc(env(safe-area-inset-top)+10px)] z-50 mx-auto flex max-w-[440px] items-center gap-3 rounded-[20px] bg-ink py-2 pr-2 pl-5 text-[15px] font-bold text-bg">
      <span className="flex-1">{t('update.available')}</span>
      <a href={info.apk} target="_blank" rel="noreferrer"
        className="flex h-11 items-center rounded-[14px] px-4 font-extrabold text-bg underline">{t('update.download')}</a>
    </div>
  );
}
