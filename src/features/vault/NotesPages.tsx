import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Check, NotebookPen, Paperclip, Plus, Search, Trash2 } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { ConfirmDialog } from '../../components/Sheet';
import { Button, Group, IconButton, Row } from '../../components/ui';
import { newId } from '../../db/ops';
import { startOfDay } from '../../domain/dates';
import type { Link } from '../../domain/types';
import { noteSnippet, noteTitle, type Note } from '../../domain/vault';
import { fmtDate } from '../../i18n/format';
import { LinkedSection } from '../search/links';
import { LinkPicker } from '../search/LinkPicker';
import { useNotes } from './data';

const BASE = '/tools/notes';

/** "Today", "3 Dec", or "3 Dec 2025" for another year. */
export function useEditedText() {
  const { t } = useTranslation();
  const now = useNow();
  return (at: number) =>
    startOfDay(at) === startOfDay(now) ? t('common.today')
      : fmtDate(at, new Date(at).getFullYear() === new Date(now).getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** V05: every note, last edited first. */
export function NotesList() {
  const { t } = useTranslation();
  const notes = useNotes();
  const edited = useEditedText();
  return (
    <SubPage narrow title={t('tools.notes')} back="/tools" actions={<IconButton icon={Search} label={t('search.title')} to="/search?in=notes" />}
      footer={<Button size="lg" full icon={Plus} to={`${BASE}/new`}>{t('notes.new')}</Button>}>
      {notes.loaded && notes.list.length === 0 && <p className="m-0 py-4 text-[15px] font-bold text-mut">{t('notes.none')}</p>}
      {notes.list.length > 0 && (
        <Group className="grp">
          {notes.list.map((n) => (
            <Row key={n.id} icon={NotebookPen} title={noteTitle(n.data) || t('notes.untitled')} sub={noteSnippet(n.data)} value={edited(n.editedAt)} chevron to={`${BASE}/${n.id}`} />
          ))}
        </Group>
      )}
    </SubPage>
  );
}

/**
 * V06: `/tools/notes/:id`, `/tools/notes/new` (optionally `?link=collection/id` to start it on a record).
 * Saves as you type; Done goes back.
 */
export function NoteEditor() {
  const { t } = useTranslation();
  const { id: routeId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { repo } = useReady();
  const notes = useNotes();
  const edited = useEditedText();
  const [id] = useState(() => routeId ?? newId());
  const rec = notes.list.find((n) => n.id === id);
  const start = params.get('link');
  const [d, setD] = useState<Note | null>(() => (routeId ? null : { title: '', body: '', tags: [], links: start && start.includes('/') ? [{ collection: start.split('/')[0], id: start.split('/')[1] }] : [] }));
  const [del, setDel] = useState(false);
  const [picking, setPicking] = useState(false);
  const dirty = useRef(false);
  const back = params.get('back') ?? BASE;
  // Back to where the note was opened from (one history step), else to `back`.
  const leave = () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate(back, { replace: true }));

  useEffect(() => {
    if (d === null && rec) setD(rec.data);
  }, [d, rec]);

  // Save a moment after typing stops; a new note is stored once it has any text.
  useEffect(() => {
    if (!d || !dirty.current) return;
    const h = setTimeout(() => {
      if (!d.title.trim() && !d.body.trim() && !rec) return;
      dirty.current = false;
      // A new note keeps its /new address: switching it would remount the editor mid-typing.
      void repo.put<Note>('notes', id, d);
    }, 600);
    return () => clearTimeout(h);
  }, [d, id, rec, repo]);

  const set = (p: Partial<Note>) => {
    dirty.current = true;
    setD((c) => (c ? { ...c, ...p } : c));
  };
  const done = async () => {
    if (d && dirty.current && (d.title.trim() || d.body.trim() || rec)) await repo.put<Note>('notes', id, d);
    dirty.current = false;
    leave();
  };
  if (routeId && notes.loaded && !rec && !d) return <SubPage title={t('notes.note')} back={BASE}><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  if (!d) return null;
  const links = (l: Link[]) => set({ links: l });
  return (
    <SubPage title={t('notes.note')} back={back}
      actions={<>
        <IconButton icon={Paperclip} label={t('link.title')} onClick={() => setPicking(true)} />
        <IconButton icon={Trash2} label={t('common.delete')} onClick={() => (rec ? setDel(true) : leave())} />
      </>}
      footer={<Button size="lg" full icon={Check} onClick={() => void done()}>{t('common.done')}</Button>}>
      <div className="max-w-[720px]">
        <input value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder={t('notes.title')} aria-label={t('notes.title')} autoFocus={!routeId}
          className="w-full border-0 bg-transparent p-0 text-[28px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink outline-none placeholder:text-mut" />
        <div className="mt-1 text-[14px] font-semibold text-mut">{rec ? t('notes.edited', { date: edited(rec.editedAt) }) : ' '}</div>
        <textarea value={d.body} onChange={(e) => set({ body: e.target.value })} placeholder={t('notes.body')} aria-label={t('notes.body')} rows={8}
          className="field-sizing-content mt-4 block min-h-[200px] w-full resize-none rounded-[22px] border-0 bg-(--in) px-[18px] py-4 text-[17px] leading-[1.55] text-ink outline-none" />
        {rec && <LinkedSection collection="notes" id={id} own={d.links} onChange={links} />}
        {!rec && d.links.length > 0 && <LinkedSection collection="notes" id={id} own={d.links} />}
      </div>
      {picking && <LinkPicker value={d.links} exclude={{ collection: 'notes', id }} onClose={() => setPicking(false)} onDone={(l) => { links(l); setPicking(false); }} />}
      {del && <ConfirmDialog title={t('notes.deleteQ')} confirm={t('common.delete')} onClose={() => setDel(false)}
        onConfirm={() => {
          setDel(false);
          dirty.current = false;
          void repo.remove('notes', id).then(leave);
        }} />}
    </SubPage>
  );
}
