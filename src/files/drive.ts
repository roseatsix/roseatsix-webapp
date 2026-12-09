/**
 * Google Drive REST client for the hidden app folder (scope drive.appdata). Files are named by
 * the attachment id, so any device can find a file from the (encrypted) record that points to it.
 * Only encrypted bytes are sent.
 */
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';

/** The access token expired or was refused: ask Google again. */
export class DriveAuthError extends Error {
  constructor() {
    super('drive-auth');
  }
}
export class DriveError extends Error {
  constructor(public status: number) {
    super(`drive-${status}`);
  }
}

export interface DriveFile {
  id: string;
  name: string;
  size: number;
  createdAt: number;
}

export interface Drive {
  upload(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<string>;
  /** Drive ids by file name (missing names are left out). */
  find(names: string[]): Promise<Map<string, string>>;
  /** Files whose name starts with `prefix`, newest first. */
  list(prefix: string): Promise<DriveFile[]>;
  download(driveId: string): Promise<Uint8Array<ArrayBuffer>>;
  remove(driveId: string): Promise<void>;
}

export function driveClient(fetch: Fetch, token: string): Drive {
  const auth = { Authorization: `Bearer ${token}` };
  const check = async (r: Response) => {
    if (r.status === 401 || r.status === 403) throw new DriveAuthError();
    if (!r.ok && r.status !== 404) throw new DriveError(r.status);
    return r;
  };
  return {
    async upload(name, bytes) {
      const b = `rs${crypto.randomUUID().replace(/-/g, '')}`;
      const meta = JSON.stringify({ name, parents: ['appDataFolder'] });
      const body = new Blob([
        `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`,
        bytes,
        `\r\n--${b}--`
      ]);
      const r = await check(await fetch(UPLOAD, { method: 'POST', headers: { ...auth, 'Content-Type': `multipart/related; boundary=${b}` }, body }));
      if (!r.ok) throw new DriveError(r.status);
      return ((await r.json()) as { id: string }).id;
    },
    async find(names) {
      const out = new Map<string, string>();
      for (let i = 0; i < names.length; i += 40) {
        const part = names.slice(i, i + 40).filter((n) => /^[\w-]+$/.test(n));
        if (!part.length) continue;
        const q = part.map((n) => `name = '${n}'`).join(' or ');
        const url = `${API}?spaces=appDataFolder&pageSize=1000&fields=files(id,name)&q=${encodeURIComponent(`(${q}) and trashed = false`)}`;
        const r = await check(await fetch(url, { headers: auth }));
        if (!r.ok) continue;
        for (const f of ((await r.json()) as { files?: { id: string; name: string }[] }).files ?? []) out.set(f.name, f.id);
      }
      return out;
    },
    async list(prefix) {
      if (!/^[\w-]+$/.test(prefix)) throw new Error('bad-prefix');
      const out: DriveFile[] = [];
      let page = '';
      do {
        const q = encodeURIComponent(`name contains '${prefix}' and trashed = false`);
        const url = `${API}?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,size,createdTime)&q=${q}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`;
        const r = await check(await fetch(url, { headers: auth }));
        if (!r.ok) break;
        const body = (await r.json()) as { nextPageToken?: string; files?: { id: string; name: string; size?: string; createdTime?: string }[] };
        for (const f of body.files ?? [])
          if (f.name.startsWith(prefix)) out.push({ id: f.id, name: f.name, size: Number(f.size ?? 0), createdAt: f.createdTime ? Date.parse(f.createdTime) : 0 });
        page = body.nextPageToken ?? '';
      } while (page);
      return out.sort((a, b) => b.createdAt - a.createdAt || (a.name < b.name ? 1 : -1));
    },
    async download(driveId) {
      const r = await check(await fetch(`${API}/${encodeURIComponent(driveId)}?alt=media`, { headers: auth }));
      if (!r.ok) throw new DriveError(r.status);
      return new Uint8Array(await r.arrayBuffer());
    },
    async remove(driveId) {
      await check(await fetch(`${API}/${encodeURIComponent(driveId)}`, { method: 'DELETE', headers: auth }));
    }
  };
}
