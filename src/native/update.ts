/** Where the APK build publishes the newest version (see scripts/build-apk.mjs). */
export const UPDATE_INFO_URL = 'https://roseatsix.web.app/android/version.json';

export interface ApkInfo {
  version: string;
  apk: string;
}

/** True when `a` (x.y.z) is newer than `b`. */
export function newerVersion(a: string, b: string): boolean {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}
