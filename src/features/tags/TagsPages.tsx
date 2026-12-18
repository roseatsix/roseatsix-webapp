import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { BookOpen, CalendarDays, Check, ChevronRight, CircleCheck, Merge, Plus, Search, Trash2 } from 'lucide-react';
import { useAllEntries, useCategories, useEvents, useTasks } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useSettings } from '../../app/settings';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, FieldCard, fieldInput, Group, IconButton, InputBox, Row, SectionTitle, type Icon } from '../../components/ui';
import type { Repo } from '../../db/repo';
import type { CollectionName } from '../../db/types';
import { allTags, normalizeTag } from '../../domain/tags';
import { CATEGORY_PALETTE, type Shared } from '../../domain/types';
import { fmtNumber } from '../../i18n/format';
import { OptionRow } from '../capture/TaskSheet';
import { entryTitle } from '../journal/entryModel';

const TAGGED: CollectionName[] = ['journalEntries', 'tasks', 'events'];

/** Rename (to = new name), merge (to = existing tag) or remove (to = null) a tag on every record. */
export async function retag(repo: Repo, from: string, to: string | null) {
  for (const col of TAGGED) {
    const rows = await repo.db.table(col).toArray();
    for (const r of rows as { id: string; deleted: boolean; data: Shared }[]) {
      if (r.deleted || !r.data.tags?.includes(from)) continue;
      const tags = [...new Set(r.data.tags.map((x) => (x === from ? to : x)).filter((x): x is string => !!x))];
      await repo.put(col, r.id, { ...r.data, tags });
    }
  }
}

export function useTagList() {
  const entries = useAllEntries();
  const tasks = useTasks();
  const events = useEvents();
  const { settings } = useSettings();
  return useMemo(() => {
    const used = allTags([...entries, ...tasks, ...events].map((r) => r.data));
    const extra = Object.keys(settings.tagColors ?? {}).filter((k) => !used.some((u) => u.tag === k)).map((tag) => ({ tag, count: 0 }));
    return [...used, ...extra].sort((a, b) => a.tag.localeCompare(b.tag));
  }, [entries, tasks, events, settings.tagColors]);
}

export const tagColour = (tagColors: Record<string, string> | undefined, tag: string) => {
  if (tagColors?.[tag]) return tagColors[tag];
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CATEGORY_PALETTE[h % CATEGORY_PALETTE.length];
};

/** TG01: tags with how often each is used. */
export function TagsScreen() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const tags = useTagList();
  const [q, setQ] = useState('');
  const shown = tags.filter((x) => !q || x.tag.includes(normalizeTag(q)));
  return (
    <SubPage narrow title={t('tags.title')} back="/settings" footer={<Button size="lg" full icon={Plus} to="/tags/new">{t('tags.new')}</Button>}>
      <InputBox icon={Search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tags.search')} aria-label={t('tags.search')} />
      <div className="h-1.5" />
      {shown.length > 0 && (
        <Group>
          {shown.map((x) => (
            <Row key={x.tag} to={`/tags/${encodeURIComponent(x.tag)}`} title={x.tag} value={fmtNumber(x.count)} chevron
              lead={<span className="flex w-[26px] shrink-0 justify-center"><span className="size-3.5 rounded-full" style={{ background: tagColour(settings.tagColors, x.tag) }} /></span>} />
          ))}
        </Group>
      )}
    </SubPage>
  );
}

/** TG02: name, colour, where it is used, merge, delete. `/tags/:tag` or `/tags/new`. */
export function TagDetail() {
  const { t } = useTranslation();
  const { tag: param } = useParams();
  const isNew = param === 'new';
  const tag = isNew ? '' : decodeURIComponent(param ?? '');
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const { settings, update } = useSettings();
  const entries = useAllEntries();
  const tasks = useTasks();
  const events = useEvents();
  const cats = useCategories();
  const tags = useTagList();
  const [name, setName] = useState(tag);
  const [colour, setColour] = useState(tagColour(settings.tagColors, tag || 'x'));
  const [sheet, setSheet] = useState<'merge' | 'delete' | null>(null);

  const used: { key: string; icon: Icon; colour: string; title: string; sub: string; to?: string }[] = [
    ...entries.filter((e) => e.data.tags.includes(tag)).map((e) => {
      const c = e.data.categoryId ? cats.byId.get(e.data.categoryId) : undefined;
      return { key: `j${e.id}`, icon: BookOpen, colour: c?.data.colour ?? 'var(--mut)', title: entryTitle(e.data, c?.data), sub: t('nav.journal'), to: `/journal/entry/${e.id}` };
    }),
    ...tasks.filter((x) => x.data.tags.includes(tag)).map((x) => ({ key: `t${x.id}`, icon: CircleCheck, colour: (x.data.categoryId && cats.byId.get(x.data.categoryId)?.data.colour) || 'var(--acc)', title: x.data.title, sub: t('nav.tasks'), to: `/tasks/${x.id}` })),
    ...events.filter((e) => e.data.tags.includes(tag)).map((e) => ({ key: `e${e.id}`, icon: CalendarDays, colour: 'var(--acc)', title: e.data.title, sub: t('cal.event') }))
  ];

  const colours = (patch: Record<string, string | undefined>) => {
    const next: Record<string, string> = { ...(settings.tagColors ?? {}) };
    for (const [k, v] of Object.entries(patch)) if (v) next[k] = v; else delete next[k];
    return update({ tagColors: next });
  };
  const save = async () => {
    const n = normalizeTag(name);
    if (!n) return;
    if (!isNew && n !== tag) await retag(repo, tag, n);
    await colours({ ...(n !== tag ? { [tag]: undefined } : {}), [n]: colour });
    toast({ text: t('capture.saved') });
    navigate('/tags', { replace: true });
  };

  return (
    <SubPage narrow title={isNew ? t('tags.new') : tag} back="/tags"
      actions={!isNew && <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setSheet('delete')} />}
      footer={<Button size="lg" full icon={Check} disabled={!normalizeTag(name)} onClick={() => void save()}>{t('common.save')}</Button>}>
      <FieldCard label={t('category.name')}>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={isNew} placeholder={t('category.name')} className={fieldInput} />
      </FieldCard>
      <SectionTitle title={t('category.colour')} />
      <div className="flex flex-wrap gap-2.5 p-1" role="radiogroup" aria-label={t('category.colour')}>
        {CATEGORY_PALETTE.map((hex) => (
          <button key={hex} type="button" role="radio" aria-checked={colour === hex} aria-label={hex} onClick={() => setColour(hex)}
            className="flex size-11 items-center justify-center rounded-full border-0 p-0 text-white"
            style={{ background: hex, boxShadow: colour === hex ? '0 0 0 3px var(--sf), 0 0 0 6px var(--ink)' : undefined }}>
            {colour === hex && <Check size={22} />}
          </button>
        ))}
      </div>
      {used.length > 0 && (
        <>
          <SectionTitle title={t('tags.usedIn')} value={fmtNumber(used.length)} />
          <Group>
            {used.map((u) => {
              const body = (
                <>
                  <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[13px]" style={{ background: `color-mix(in srgb, ${u.colour} 16%, var(--sf))`, color: u.colour }}><u.icon size={20} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{u.title}</span>
                    <span className="mt-px block text-[13px] text-mut">{u.sub}</span>
                  </span>
                  {u.to && <ChevronRight size={20} className="shrink-0 text-mut" />}
                </>
              );
              const cls = 'flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline';
              return u.to ? <Link key={u.key} to={u.to} className={cls}>{body}</Link> : <div key={u.key} className={cls}>{body}</div>;
            })}
          </Group>
        </>
      )}
      {!isNew && (
        <>
          <SectionTitle title={t('tags.manage')} />
          <Group><Row icon={Merge} title={t('tags.merge')} chevron disabled={tags.length < 2} onClick={() => setSheet('merge')} /></Group>
        </>
      )}
      {sheet === 'merge' && (
        <Sheet onClose={() => setSheet(null)} label={t('tags.merge')}>
          <SheetHeader title={t('tags.merge')} onClose={() => setSheet(null)} />
          <div className="flex max-h-[50vh] flex-col overflow-y-auto">
            {tags.filter((x) => x.tag !== tag).map((x) => (
              <OptionRow key={x.tag} on={false} label={x.tag} sub={fmtNumber(x.count)} onClick={() => void retag(repo, tag, x.tag).then(() => colours({ [tag]: undefined })).then(() => {
                toast({ text: t('tags.merged', { a: tag, b: x.tag }) });
                navigate(`/tags/${encodeURIComponent(x.tag)}`, { replace: true });
              })} />
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'delete' && (
        <ConfirmDialog title={t('tags.deleteQ')} detail={t('tags.deleteDetail', { n: fmtNumber(used.length) })} confirm={t('common.delete')} onClose={() => setSheet(null)}
          onConfirm={() => void retag(repo, tag, null).then(() => colours({ [tag]: undefined })).then(() => navigate('/tags', { replace: true }))} />
      )}
    </SubPage>
  );
}
