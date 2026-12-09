import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const b64 = async (f: Blob) => {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const safeName = (n: string) => n.replace(/[\/:*?"<>|]+/g, '-');

/** Android share sheet with these files (copied to the app cache first). */
export async function nativeShare(files: File[], title: string): Promise<boolean> {
  const uris: string[] = [];
  for (const f of files) {
    const r = await Filesystem.writeFile({ path: `share/${Date.now()}-${safeName(f.name)}`, data: await b64(f), directory: Directory.Cache, recursive: true });
    uris.push(r.uri);
  }
  try {
    await Share.share({ title, files: uris });
    return true;
  } catch {
    return false;
  } finally {
    for (const u of uris) void Filesystem.deleteFile({ path: u }).catch(() => undefined);
  }
}

/** Saves to Documents/Poppy the Cat on the phone. */
export async function nativeSave(file: File): Promise<void> {
  await Filesystem.writeFile({ path: `Poppy the Cat/${safeName(file.name)}`, data: await b64(file), directory: Directory.Documents, recursive: true });
}
