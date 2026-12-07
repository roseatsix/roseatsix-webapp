import type React from 'react';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { Buddy } from '../../components/Buddy';
import { MoneyIcon, ReceiptIcon, ScanIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { Sheet, SheetHeader } from '../../components/Sheet';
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
const LATER: { kind: Kind; phase: number; Icon: () => React.JSX.Element }[] = [
  { kind: 'expense', phase: 4, Icon: () => <MoneyIcon /> },
  { kind: 'scan', phase: 5, Icon: () => <ScanIcon /> },
  { kind: 'receipt', phase: 4, Icon: () => <ReceiptIcon /> }
];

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
  const effective = isEvent ? 'event' : kind;
  const title = isEvent
    ? t(editId ? 'event.edit' : 'event.new')
    : kind === 'task' ? t(editId ? 'capture.editTask' : 'capture.newTask') : kind === 'journal' ? t(editId ? 'capture.editEntry' : 'capture.newEntry') : t('capture.title');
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
        <div aria-hidden="true" className="rise pointer-events-none absolute top-[-62px] right-[26px] size-[72px]" style={{ animationDelay: '0.45s' }}>
          <Buddy species={settings.buddy} mood="wink" size={76} decorative />
        </div>
      )}
      <SheetHeader title={title} cancel={t('common.cancel')} onCancel={close}
        action={(effective === 'journal' || effective === 'task' || effective === 'event') && (
          <button type="button" onClick={() => void save()} disabled={!canSave || busy}
            className="min-h-11 rounded-full bg-accent px-5 text-[16px] font-bold text-on disabled:opacity-45">{t('common.save')}</button>
        )} />
      <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-1 pb-[max(24px,env(safe-area-inset-bottom))]">
        {!editId && !isEvent && (
          <Segmented label={t('capture.type')} value={kind} onChange={setKind} className="shrink-0"
            options={[
              { value: 'journal', label: t('capture.journal') },
              { value: 'task', label: t('capture.task') },
              ...LATER.map((l) => ({ value: l.kind, label: t(`capture.${l.kind}`) }))
            ]} />
        )}
        {effective === 'journal' && <JournalForm prefill={req.kind === 'journal' ? req : {}} onDone={close} registerSave={registerSave} />}
        {effective === 'task' && (
          <TaskForm prefill={req.kind === 'task' ? req : {}} registerSave={registerSave}
            onDone={(id) => { close(); if (!editId) navigate(`/tasks/${id}`); }} />
        )}
        {effective === 'event' && <EventForm prefill={req.kind === 'event' ? req : {}} onDone={close} registerSave={registerSave} />}
        {LATER.filter((l) => l.kind === kind).map(({ kind: k, phase, Icon }) => (
          <div key={k} className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-card border border-border bg-card p-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-tint text-accent"><Icon /></span>
            <span className="text-[16px] font-bold">{t(`capture.${k}`)}</span>
            <span className="text-[13px] font-bold text-muted">{t('capture.phase', { n: phase })}</span>
          </div>
        ))}
        {editId && (
          <button type="button" onClick={() => void del()} className="min-h-11 rounded-full bg-fill px-5 text-[15px] font-bold text-hol">
            {confirmDel ? t('common.confirmDelete') : t('common.delete')}
          </button>
        )}
      </div>
    </Sheet>
  );
}
