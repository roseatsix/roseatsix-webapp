import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReady } from '../app/session';
import { TrashIcon } from '../components/Icons';
import { Card, Pill, ScreenHeader } from '../components/ui';
import type { LocalRecord, TestNoteData } from '../db/types';
import { fmtDateTime } from '../i18n/format';

/** Phase 1 acceptance: add/edit notes on one device, see them on the other. */
export function SyncTest() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const notes = (useLiveQuery(() => repo.db.testNotes.filter((r) => !r.deleted).toArray(), [repo]) ?? []) as LocalRecord<TestNoteData>[];
  const pending = useLiveQuery(() => repo.db.outbox.toArray(), [repo]) ?? [];
  const pendingIds = new Set(pending.map((p) => p.key));
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  notes.sort((a, b) => b.editedAt - a.editedAt);

  const add = async () => {
    if (!text.trim()) return;
    await repo.put<TestNoteData>('testNotes', crypto.randomUUID(), { text: text.trim() });
    setText('');
  };

  return (
    <>
      <ScreenHeader title={t('syncTest.title')} back="/settings"
        right={<span className="tabular pb-1.5 text-[15px] font-bold text-muted">{notes.length ? t('syncTest.count', { count: notes.length }) : t('syncTest.empty')}</span>} />
      <Card large className="p-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('syncTest.placeholder')} aria-label={t('syncTest.placeholder')}
            className="min-h-12 min-w-0 flex-1 rounded-full border border-border bg-fill px-4 text-[16px] outline-none focus:border-accent" />
          <Pill type="submit" disabled={!text.trim()}>{t('syncTest.add')}</Pill>
        </form>
      </Card>
      <Card large className="overflow-hidden">
        {notes.map((n) => (
          <div key={n.id} className="flex min-h-[60px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0">
            {editing?.id === n.id ? (
              <form className="flex flex-1 gap-2" onSubmit={async (e) => { e.preventDefault(); await repo.put('testNotes', n.id, { text: editing.text }); setEditing(null); }}>
                <input autoFocus value={editing.text} onChange={(e) => setEditing({ id: n.id, text: e.target.value })} aria-label={t('syncTest.edit')}
                  className="min-h-11 min-w-0 flex-1 rounded-full border border-border bg-fill px-4 text-[16px] outline-none focus:border-accent" />
                <Pill type="submit">{t('syncTest.save')}</Pill>
                <Pill type="button" variant="ghost" onClick={() => setEditing(null)}>{t('syncTest.cancel')}</Pill>
              </form>
            ) : (
              <>
                <button className="flex min-h-11 min-w-0 flex-1 flex-col items-start text-left" onClick={() => setEditing({ id: n.id, text: n.data.text })} aria-label={`${t('syncTest.edit')}: ${n.data.text}`}>
                  <span className="w-full truncate text-[16px]">{n.data.text}</span>
                  <span className="tabular text-[12px] text-muted">
                    {fmtDateTime(n.editedAt)} · {t('syncTest.version', { v: n.version })}
                    {pendingIds.has(`testNotes/${n.id}`) ? ' · ↑' : ''}
                  </span>
                </button>
                <button aria-label={t('syncTest.delete')} onClick={() => void repo.remove('testNotes', n.id)} className="flex size-11 items-center justify-center rounded-full text-hol">
                  <TrashIcon />
                </button>
              </>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
