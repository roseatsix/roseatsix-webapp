import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Archive, ArchiveRestore, Check, ChevronRight, Hash, ListChecks, Plus, Star, Timer, ToggleLeft, Type, X } from 'lucide-react';
import { useCategories, type Category } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { iconByName } from '../../components/iconNames';
import { ReorderList } from '../../components/Reorder';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, FieldCard, fieldInput, Group, IconButton, SectionTitle, type Icon } from '../../components/ui';
import { newId } from '../../db/ops';
import { CATEGORY_ICONS, CATEGORY_PALETTE, INPUT_TYPES, type InputDef, type InputType, type JournalCategory, type Prompt } from '../../domain/types';
import { fmtNumber } from '../../i18n/format';

const INPUT_ICON: Record<InputType, Icon> = { rating: Star, number: Hash, yesno: ToggleLeft, choice: ListChecks, duration: Timer, text: Type };

function CatTile({ c, size = 44 }: { c: { colour: string; icon: string }; size?: number }) {
  const I = iconByName(c.icon);
  return (
    <span className="flex shrink-0 items-center justify-center rounded-[15px]" style={{ width: size, height: size, background: `color-mix(in srgb, ${c.colour} 16%, var(--sf))`, color: c.colour }}>
      <I size={22} />
    </span>
  );
}

/** J03: categories in order (drag to reorder), archived below. */
export function CategoriesScreen() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const cats = useCategories();
  const archived = cats.list.filter((c) => c.data.archived);
  const reorder = (next: Category[]) => {
    void Promise.all(next.map((c, i) => (c.data.order === i ? null : repo.put<JournalCategory>('journalCategories', c.id, { ...c.data, order: i }))));
  };
  const row = (c: Category, grip?: React.ReactNode) => (
    <div className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln">
      <Link to={`/journal/categories/${c.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 text-ink no-underline">
        <CatTile c={c.data} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{c.data.name}</span>
          <span className="tnum mt-px block text-[13px] text-mut">{t('category.promptsN', { count: c.data.prompts.length, n: fmtNumber(c.data.prompts.length) })}</span>
        </span>
      </Link>
      {grip}
    </div>
  );
  return (
    <SubPage narrow title={t('journal.categories')} back="/settings"
      footer={<Button variant="soft" size="lg" full icon={Plus} to="/journal/categories/new">{t('category.new')}</Button>}>
      <Group className="[&>div>div:last-child>div]:border-b-0">
        <ReorderList items={cats.active} keyOf={(c) => c.id} onChange={reorder}>{(c, grip) => row(c, grip)}</ReorderList>
      </Group>
      {archived.length > 0 && (
        <>
          <SectionTitle title={t('category.archived')} />
          <Group>{archived.map((c) => <div key={c.id}>{row(c)}</div>)}</Group>
        </>
      )}
    </SubPage>
  );
}


type Draft = JournalCategory & { inputs: InputDef[] };

/** J04: name, colour, icon, prompts (each with its answer type; reorder, edit, add). `/journal/categories/:id` or `/new`. */
export function CategoryEdit() {
  const { t } = useTranslation();
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const [c, setC] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<{ prompt: Prompt; isNew: boolean } | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (c || !cats.loaded) return;
    if (isNew) setC({ name: '', colour: CATEGORY_PALETTE[cats.list.length % CATEGORY_PALETTE.length], icon: 'tag', prompts: [], inputs: [], order: cats.list.length, archived: false });
    else {
      const r = cats.byId.get(id!);
      if (r) setC({ ...r.data });
    }
  }, [c, cats, id, isNew]);

  if (!c) return <SubPage narrow title={t('journal.categories')} back="/journal/categories">{null}</SubPage>;
  const set = (p: Partial<Draft>) => setC({ ...c, ...p });

  const save = async () => {
    if (!c.name.trim()) return;
    // Legacy separate inputs are already read as prompts: saving keeps only the prompts.
    const { promptSchedule: _s, inputs: _i, ...rest } = c;
    void _s;
    void _i;
    await repo.put<JournalCategory>('journalCategories', isNew ? newId() : id!, { ...rest, name: c.name.trim(), prompts: c.prompts.map((p, i) => ({ ...p, order: i })) });
    toast({ text: t('capture.saved') });
    navigate('/journal/categories', { replace: true });
  };

  return (
    <SubPage narrow title={isNew ? t('category.new') : c.name || t('journal.categories')} back="/journal/categories"
      actions={!isNew && <IconButton icon={c.archived ? ArchiveRestore : Archive} label={t(c.archived ? 'category.restore' : 'category.archive')} onClick={() => setConfirm(true)} />}
      footer={<Button size="lg" full icon={Check} disabled={!c.name.trim()} onClick={() => void save()}>{t('common.save')}</Button>}>
      <FieldCard label={t('category.name')}>
        <input value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('category.name')} autoFocus={isNew} className={fieldInput} />
      </FieldCard>

      <SectionTitle title={t('category.colour')} />
      <div className="flex flex-wrap gap-2.5 p-1" role="radiogroup" aria-label={t('category.colour')}>
        {CATEGORY_PALETTE.map((hex) => (
          <button key={hex} type="button" role="radio" aria-checked={c.colour === hex} aria-label={hex} onClick={() => set({ colour: hex })}
            className="flex size-11 items-center justify-center rounded-full border-0 p-0 text-white"
            style={{ background: hex, boxShadow: c.colour === hex ? '0 0 0 3px var(--sf), 0 0 0 6px var(--ink)' : undefined }}>
            {c.colour === hex && <Check size={22} />}
          </button>
        ))}
      </div>

      <SectionTitle title={t('category.icon')} />
      <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label={t('category.icon')}>
        {CATEGORY_ICONS.map((name) => {
          const I = iconByName(name);
          const on = c.icon === name;
          return (
            <button key={name} type="button" role="radio" aria-checked={on} aria-label={name} onClick={() => set({ icon: name })}
              className={`flex aspect-square items-center justify-center rounded-2xl border-0 p-0 ${on ? 'bg-ink text-(--sf)' : 'bg-(--in) text-ink'}`}>
              <I size={22} />
            </button>
          );
        })}
      </div>

      <SectionTitle title={t('category.prompts')} action={<AddLink onClick={() => setEditing({ prompt: { id: newId(), question: '', order: c.prompts.length }, isNew: true })} />} />
      {c.prompts.length > 0 && (
        <Group>
          <ReorderList items={c.prompts} keyOf={(p) => p.id} onChange={(prompts) => set({ prompts })}>
            {(p, grip) => {
              const I = INPUT_ICON[p.type ?? 'text'];
              return (
                <div className="flex items-center gap-2 border-0 border-b border-solid border-ln">
                  <button type="button" onClick={() => setEditing({ prompt: p, isNew: false })} className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 border-0 bg-transparent p-0 text-left text-ink">
                    <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{p.question}</span>
                      <span className="mt-px block truncate text-[13px] text-mut">{promptSub(t, p)}</span>
                    </span>
                  </button>
                  {grip}
                </div>
              );
            }}
          </ReorderList>
        </Group>
      )}

      {editing && (
        <PromptSheet prompt={editing.prompt} isNew={editing.isNew} onClose={() => setEditing(null)}
          onSave={(p) => {
            set({ prompts: editing.isNew ? [...c.prompts, p] : c.prompts.map((x) => (x.id === p.id ? p : x)) });
            setEditing(null);
          }}
          onRemove={editing.isNew ? undefined : () => { set({ prompts: c.prompts.filter((x) => x.id !== editing.prompt.id) }); setEditing(null); }} />
      )}
      {confirm && (
        <ConfirmDialog title={t(c.archived ? 'category.restoreQ' : 'category.archiveQ')} detail={c.name} confirm={t(c.archived ? 'category.restore' : 'category.archive')} tone={c.archived ? 'primary' : 'danger'} icon={c.archived ? ArchiveRestore : Archive}
          onClose={() => setConfirm(false)}
          onConfirm={() => void repo.put<JournalCategory>('journalCategories', id!, { ...cats.byId.get(id!)!.data, archived: !c.archived }).then(() => navigate('/journal/categories', { replace: true }))} />
      )}
    </SubPage>
  );
}

function AddLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onClick} className="-my-2 inline-flex min-h-11 items-center gap-0.5 border-0 bg-transparent p-0 text-[15px] font-extrabold text-acc">
      {t('common.add')}<ChevronRight size={18} />
    </button>
  );
}

/** "Short text", "Rating", "Number · km", "Choice · 3 options". */
function promptSub(t: TFunction, p: Prompt): string {
  const type = p.type ?? 'text';
  if (type === 'number' && p.unit) return `${t('inputs.number')} · ${p.unit}`;
  if (type === 'choice') return `${t('inputs.choice')} · ${t('inputs.optionsN', { count: p.options?.length ?? 0 })}`;
  return t(`inputs.${type}`);
}

/** One prompt: the question, its answer type, and the unit (number) or options (choice); Remove for an existing one. */
function PromptSheet({ prompt, isNew, onSave, onRemove, onClose }: { prompt: Prompt; isNew: boolean; onSave: (p: Prompt) => void; onRemove?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState(prompt.question);
  const [type, setType] = useState<InputType>(prompt.type ?? 'text');
  const [unit, setUnit] = useState(prompt.unit ?? '');
  const [options, setOptions] = useState<string[]>(prompt.options ?? []);
  const [opt, setOpt] = useState('');
  const addOpt = () => {
    const v = opt.trim();
    if (v && !options.includes(v)) setOptions([...options, v]);
    setOpt('');
  };
  const ok = question.trim() && (type !== 'choice' || options.length > 0);
  const field = 'h-14 w-full rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none';
  const done = () => {
    const { type: _t, unit: _u, options: _o, ...base } = prompt;
    void _t; void _u; void _o;
    onSave({
      ...base,
      question: question.trim(),
      ...(type !== 'text' ? { type } : {}),
      ...(type === 'number' && unit.trim() ? { unit: unit.trim() } : {}),
      ...(type === 'choice' ? { options } : {})
    });
  };
  return (
    <Sheet onClose={onClose} label={t(isNew ? 'category.addPrompt' : 'category.prompt')}>
      <SheetHeader title={t(isNew ? 'category.addPrompt' : 'category.prompt')} onClose={onClose} />
      <input value={question} onChange={(e) => setQuestion(e.target.value)} autoFocus={isNew} placeholder={t('category.promptPlaceholder')} aria-label={t('category.prompt')} className={field} />
      <div className="text-[13px] font-bold text-mut">{t('category.answer')}</div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('category.answer')}>
        {INPUT_TYPES.map((x) => {
          const I = INPUT_ICON[x];
          return (
            <button key={x} type="button" role="radio" aria-checked={type === x} onClick={() => setType(x)}
              className={`opt ${type === x ? 'on' : ''} flex min-h-12 items-center gap-2.5 rounded-2xl border-0 px-3.5 text-left text-[15px] font-bold`}>
              <I size={20} className="shrink-0" />
              <span className="truncate">{t(`inputs.${x}`)}</span>
            </button>
          );
        })}
      </div>
      {type === 'number' && (
        <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('inputs.unitPlaceholder')} aria-label={t('inputs.unit')} className={field} />
      )}
      {type === 'choice' && (
        <>
          {options.length > 0 && (
            <section className="rounded-[22px] bg-bg px-[18px] py-1">
              {options.map((o) => (
                <div key={o} className="flex min-h-[52px] items-center gap-2 border-0 border-b border-solid border-ln last:border-b-0">
                  <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{o}</span>
                  <IconButton icon={X} size={20} label={`${t('common.remove')} ${o}`} className="-mr-3 text-mut" onClick={() => setOptions(options.filter((y) => y !== o))} />
                </div>
              ))}
            </section>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addOpt(); }}>
            <input value={opt} onChange={(e) => setOpt(e.target.value)} placeholder={t('inputs.addOption')} aria-label={t('inputs.addOption')} className={`${field} min-w-0 flex-1`} />
            <Button type="submit" icon={Plus} disabled={!opt.trim()}>{t('common.add')}</Button>
          </form>
        </>
      )}
      <div className="flex gap-2.5">
        {onRemove && <Button variant="danger" icon={X} onClick={onRemove}>{t('common.remove')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} disabled={!ok} onClick={done}>{t(isNew ? 'common.add' : 'common.done')}</Button>
      </div>
    </Sheet>
  );
}
