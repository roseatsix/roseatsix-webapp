import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FileImage } from './FileImage';
import { pickPhotos } from './image';
import { isNewFile, type Attachment, type NewFile } from './store';

/** A hidden photo file input: `open()` from a tap, picked photos come back compressed. */
export function usePhotoInput(onPick: (photos: NewFile[]) => void, multiple = true): { open: () => void; input: ReactNode; busy: boolean } {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const input = (
    <input ref={ref} type="file" accept="image/*" multiple={multiple} hidden
      onChange={(e) => {
        const list = e.target.files;
        setBusy(true);
        void pickPhotos(list).then(onPick).finally(() => {
          setBusy(false);
          if (ref.current) ref.current.value = '';
        });
      }} />
  );
  return { open: () => ref.current?.click(), input, busy };
}

/** One photo: an unsaved pick (preview URL) or a stored attachment. */
export function Photo({ att, className, onOpen, openLabel }: { att: Attachment; className?: string; onOpen?: () => void; openLabel?: string }) {
  if (isNewFile(att)) return <img src={att.url} alt="" className={`object-cover ${className ?? ''}`} />;
  return <FileImage att={att} className={className} onOpen={onOpen} openLabel={openLabel} />;
}

/** Thumbnails under a form's Photo row, each with a remove button. */
export function PhotoStrip({ photos, onRemove }: { photos: Attachment[]; onRemove: (id: string) => void }) {
  const { t } = useTranslation();
  if (!photos.length) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-2.5">
      {photos.map((p) => (
        <div key={p.id} className="relative size-[84px] overflow-hidden rounded-[18px]">
          <Photo att={p} className="size-full" />
          <button type="button" aria-label={t('common.remove')} onClick={() => onRemove(p.id)}
            className="absolute top-0 right-0 flex size-11 items-start justify-end border-0 bg-transparent p-1.5">
            <span className="flex size-6 items-center justify-center rounded-full bg-ink text-card"><X size={14} /></span>
          </button>
        </div>
      ))}
    </div>
  );
}
