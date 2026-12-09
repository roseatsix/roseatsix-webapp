/** The APK is published as a GitHub release (Firebase Hosting on Spark refuses executable files). */
export const RELEASES_API = 'https://api.github.com/repos/roseatsix/roseatsix-webapp/releases/latest';

export interface ApkInfo {
  version: string;
  /** Download address of the .apk asset. */
  apk: string;
}

/** True when `a` (x.y.z) is newer than `b`. */
export function newerVersion(a: string, b: string): boolean {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

/** The newest release's version (tag vX.Y.Z) and APK asset, or null. */
export function apkFromRelease(r: { tag_name?: string; assets?: { name: string; browser_download_url: string }[] }): ApkInfo | null {
  const version = /^v?(\d+\.\d+\.\d+)$/.exec(r.tag_name ?? '')?.[1];
  const apk = r.assets?.find((a) => a.name.endsWith('.apk'))?.browser_download_url;
  return version && apk ? { version, apk } : null;
}
