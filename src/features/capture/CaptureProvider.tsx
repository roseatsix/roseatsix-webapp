import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { Buddy } from '../../components/Buddy';
import { Segmented } from '../../components/Segmented';
import { Sheet, SheetBody, SheetHeader } from '../../components/Sheet';
import type { CollectionName } from '../../db/types';
import { EventForm, type EventPrefill } from './EventForm';
import { JournalForm, type JournalPrefill } from './JournalForm';
import { TaskForm, type TaskPrefill } from './TaskForm';

export type CaptureRequest =
  | ({ kind: 'journal' } & JournalPrefill)
  | ({ kind: 'task' } & TaskPrefill)
  | ({ kind: 'event' } & EventPrefill);

const Ctx = createContext<{ open: (r: CaptureRequest) => void }>({ open: () => {} });
export const useCapture = () => useContext(Ctx);

type Kind = 'journal' | 'task' | 'expense' | 'scan' | 'receipt';
/** Capture types that arrive in later phases: title and hint as in design CaptureS. */
const LATER: Record<'expense' | 'scan' | 'receipt', { title: string; hint: string; phase: number }> = {
  expense: { title: 'capture.newExpense', hint: 'capture.hintExpense', phase: 4 },
  scan: { title: 'capture.scanBarcode', hint: 'capture.hintScan', phase: 5 },
  receipt: { title: 'capture.scanReceipt', hint: 'capture.hintReceipt', phase: 4 }
};

export function CaptureProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<CaptureRequest | null>(null);
  const open = useCallback((r: CaptureRequest) => setReq(r), []);
  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {req && <CaptureSheet key={JSON.stringify(req)} req={req} setReq={setReq} />}
    </Ctx.Provider>
  );
}

function CaptureSheet({ req, setReq }: { req: CaptureRequest; setReq: (r: CaptureRequest | null) => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { repo } = useReady();
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>(req.kind === 'event' ? 'journal' : req.kind);
  const saveRef = useRef<(() => Promise<void>) | null>(null);
  const [canSave, setCanSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const close = useCallback(() => setReq(null), [setReq]);
  const registerSave = useCallback((fn: (() => Promise<void>) | null, ok: boolean) => {
    saveRef.current = fn;
    setCanSave(ok && !!fn);
  }, []);

  const editId = 'editId' in req ? req.editId : undefined;
  const isEvent = req.kind === 'event';
  const later = kind in LATER ? LATER[kind as keyof typeof LATER] : null;
  const title = isEvent
    ? t(editId ? 'event.edit' : 'event.new')
    : later ? t(later.title)
    : kind === 'task' ? t(editId ? 'capture.editTask' : 'capture.newTask') : t(editId ? 'capture.editEntry' : 'capture.newEntry');
  const collection: CollectionName = isEvent ? 'events' : kind === 'task' ? 'tasks' : 'journalEntries';

  const save = async () => {
    if (!saveRef.current || busy) return;
    setBusy(true);
    try {
      await saveRef.current();
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!editId) return;
    if (!confirmDel) return setConfirmDel(true);
    await repo.remove(collection, editId);
    close();
    if (collection === 'tasks') navigate('/tasks');
  };

  return (
    <Sheet onClose={close} label={title}>
      {settings.buddy !== 'none' && !editId && (
        <div aria-hidden="true" className="pointer-events-none absolute top-[-62px] right-[26px] size-[72px]" style={{ animation: 'rise .5s cubic-bezier(.2,.8,.2,1) .45s both' }}>
          <Buddy species={settings.buddy} mood="wink" size={76} decorative />
        </div>
      )}
      <SheetHeader title={title} cancel={t('common.cancel')} onCancel={close} save={t('common.save')} onSave={later ? undefined : () => void save()} canSave={canSave && !busy} />
      <SheetBody>
        {!editId && !isEvent && (
          <Segmented label={t('capture.type')} value={kind} onChange={setKind} size="sm" className="shrink-0"
            options={(['journal', 'task', 'expense', 'scan', 'receipt'] as Kind[]).map((k) => ({ value: k, label: t(`capture.${k}`) }))} />
        )}
        {kind === 'journal' && !isEvent && <JournalForm prefill={req.kind === 'journal' ? req : {}} onDone={close} registerSave={registerSave} />}
        {kind === 'task' && !isEvent && (
          <TaskForm prefill={req.kind === 'task' ? req : {}} registerSave={registerSave} onDone={(id) => { close(); if (!editId) navigate(`/tasks/${id}`); }} />
        )}
        {isEvent && <EventForm prefill={req} onDone={close} registerSave={registerSave} />}
        {later && (
          <div className="flex h-[420px] flex-col items-center justify-center gap-1.5 rounded-[26px] border border-border bg-card p-6 text-center text-[15px] text-muted">
            <span className="text-[17px] font-semibold text-text">{title}</span>
            <span>{t(later.hint)}</span>
            <span className="text-[13px] font-bold">{t('capture.phase', { n: later.phase })}</span>
          </div>
        )}
        {editId && (
          <button type="button" onClick={() => void del()} className="min-h-11 rounded-full bg-fill px-5 text-[15px] font-bold text-hol">
            {confirmDel ? t('common.confirmDelete') : t('common.delete')}
          </button>
        )}
      </SheetBody>
    </Sheet>
  );
}
