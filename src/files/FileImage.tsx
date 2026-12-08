import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, ImageDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../app/session';
import { useFiles } from './FilesProvider';
import { openFile } from './fileCrypto';
import type { Attachment } from './store';

/** Decrypted object URL for an attachment: undefined while loading, null when this device doesn't have it. */
export function useFileUrl(att: Attachment): string | null | undefined {
  const { db, key, uid } = useReady();
  const row = useLiveQuery(async () => (await db.files.get(att.id)) ?? null, [db, att.id], 'loading' as const);
  const sealed = row === 'loading' ? undefined : row && row.state !== 'trash' ? row.sealed : null;
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (sealed === undefined) return;
    if (!sealed) return setUrl(null);
    let live = true;
    let made: string | null = null;
    void openFile(key, uid, att.id, sealed).then(
      (bytes) => {
        made = URL.createObjectURL(new Blob([bytes], { type: att.mime }));
        if (live) setUrl(made);
        else URL.revokeObjectURL(made);
      },
      () => live && setUrl(null)
    );
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [sealed, key, uid, att.id, att.mime]);
  return sealed === undefined ? undefined : url;
}

/** A photo from encrypted storage; when this device doesn't have it, a tap loads it from Google Drive. */
export function FileImage({ att, className, alt = '', onOpen, openLabel }: { att: Attachment; className?: string; alt?: string; onOpen?: () => void; openLabel?: string }) {
  const { t } = useTranslation();
  const files = useFiles();
  const url = useFileUrl(att);
  const missing = url === null;
  const { want } = files;
  useEffect(() => (missing ? want(att.id) : undefined), [missing, att.id, want]);
  if (url && onOpen)
    return (
      <button type="button" aria-label={openLabel} onClick={onOpen} className={`overflow-hidden border-0 bg-transparent p-0 ${className ?? ''}`}>
        <img src={url} alt={alt} className="size-full object-cover" />
      </button>
    );
  if (url) return <img src={url} alt={alt} className={`object-cover ${className ?? ''}`} />;
  if (url === undefined) return <span className={`block bg-bg ${className ?? ''}`} />;
  const absent = files.absent.has(att.id);
  return (
    <button type="button" disabled={absent || files.busy} onClick={() => void files.connect()}
      aria-label={absent ? t('files.notUploaded') : t('files.load')}
      className={`flex items-center justify-center border-0 bg-bg text-mut disabled:opacity-60 ${className ?? ''}`}>
      {absent ? <CloudOff size={24} /> : <ImageDown size={24} />}
    </button>
  );
}
