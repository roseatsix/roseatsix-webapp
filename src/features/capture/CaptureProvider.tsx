import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { moduleOn, useSettings } from '../../app/settings';
import type { ModuleId } from '../../db/types';
import { Banknote, ChevronRight, CircleCheck, PenLine, Receipt, ScanBarcode } from 'lucide-react';
import { Sheet, SheetHeader } from '../../components/Sheet';
import type { Icon } from '../../components/ui';
import type { EntryDraft } from '../journal/entryModel';
import { EventSheet, type EventPrefill } from './EventSheet';
import { JournalSheet, type JournalPrefill } from './JournalSheet';
import { TaskSheet, type TaskPrefill } from './TaskSheet';

export type CaptureRequest =
  | { kind: 'menu' }
  | ({ kind: 'journal' } & JournalPrefill)
  | ({ kind: 'task' } & TaskPrefill)
  | ({ kind: 'event' } & EventPrefill);

interface CaptureCtx {
  open: (r: CaptureRequest) => void;
  close: () => void;
}
const Ctx = createContext<CaptureCtx>({ open: () => {}, close: () => {} });
export const useCapture = () => useContext(Ctx);

/** An unsaved quick journal entry survives a detour (e.g. adding an input) for 15 minutes. */
const draftStore: { draft: EntryDraft | null; at: number } = { draft: null, at: 0 };
export function keepDraft(d: EntryDraft | null) {
  draftStore.draft = d;
  draftStore.at = Date.now();
}
export function takeDraft(): EntryDraft | null {
  const d = Date.now() - draftStore.at < 15 * 60_000 ? draftStore.draft : null;
  draftStore.draft = null;
  return d;
}

export function CaptureProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<CaptureRequest | null>(null);
  const seq = useRef(0);
  const open = useCallback((r: CaptureRequest) => {
    seq.current++;
    setReq(r);
  }, []);
  const close = useCallback(() => setReq(null), []);
  return (
    <Ctx.Provider value={{ open, close }}>
      {children}
      {req && <CaptureSheet key={seq.current} req={req} open={open} close={close} />}
    </Ctx.Provider>
  );
}

const MENU: { kind: 'journal' | 'task' | 'expense' | 'scan' | 'receipt'; icon: Icon; mod: ModuleId; later?: boolean }[] = [
  { kind: 'journal', icon: PenLine, mod: 'journal' },
  { kind: 'task', icon: CircleCheck, mod: 'journal' },
  { kind: 'expense', icon: Banknote, mod: 'money' },
  { kind: 'scan', icon: ScanBarcode, mod: 'home' },
  { kind: 'receipt', icon: Receipt, mod: 'money' }
];

function CaptureSheet({ req, open, close }: { req: CaptureRequest; open: (r: CaptureRequest) => void; close: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const pick = (kind: (typeof MENU)[number]['kind']) => {
    if (kind === 'journal' || kind === 'task') return open({ kind });
    close();
    navigate(kind === 'expense' ? '/money/new' : kind === 'scan' ? '/home/scan' : '/money/scan');
  };
  const toMenu = () => open({ kind: 'menu' });
  if (req.kind === 'journal') return <JournalSheet prefill={req} onBack={'editId' in req && req.editId ? undefined : toMenu} onClose={close} />;
  if (req.kind === 'task') return <TaskSheet prefill={req} onBack={req.editId ? undefined : toMenu} onClose={close} />;
  if (req.kind === 'event') return <EventSheet prefill={req} onClose={close} />;
  return (
    <Sheet onClose={close} label={t('capture.title')}>
      <SheetHeader title={t('nav.new')} onClose={close} />
      <div className="flex flex-col">
        {MENU.filter((m) => moduleOn(settings, m.mod)).map((m) => (
          <button key={m.kind} type="button" disabled={m.later} onClick={() => pick(m.kind)}
            className={`flex h-16 items-center gap-4 border-0 border-b border-solid border-ln bg-transparent px-1 text-left text-[18px] font-bold text-ink last:border-b-0 ${m.later ? 'later' : ''}`}>
            <span className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><m.icon size={22} /></span>
            <span className="flex-1">{t(`capture.${m.kind}`)}</span>
            <ChevronRight size={20} className="text-mut" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}
