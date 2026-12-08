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
import { Button, FieldCard, fieldInput, Group, IconButton, Row, SectionTitle, Switch, type Icon } from '../../components/ui';
import { newId } from '../../db/ops';
import { BUILT_INPUTS, CATEGORY_ICONS, CATEGORY_PALETTE, INPUT_TYPES, type InputDef, type InputType, type JournalCategory } from '../../domain/types';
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
          <span className="tnum mt-px block text-[13px] text-mut">{t('category.counts', { p: fmtNumber(c.data.prompts.length), i: fmtNumber(c.data.inputs.length) })}</span>
        </span>
      </Link>
      {grip}
    </div>
  );
  return (
    <SubPage title={t('journal.categories')} back="/settings"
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

/** J04: name, colour, icon, prompts (reorder, remove, add), inputs (on/off, add). `/journal/categories/:id` or `/new`. */
export function CategoryEdit() {
  const { t } = useTranslation();
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const cats = useCategories();
  const [c, setC] = useState<Draft | null>(null);
  const [adding, setAdding] = useState<'prompt' | 'input' | null>(null);
  const [editing, setEditing] = useState<{ input: InputDef; isNew: boolean } | null>(null);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (c || !cats.loaded) return;
    if (isNew) setC({ name: '', colour: CATEGORY_PALETTE[cats.list.length % CATEGORY_PALETTE.length], icon: 'tag', prompts: [], inputs: [], order: cats.list.length, archived: false });
    else {
      const r = cats.byId.get(id!);
      if (r) setC({ ...r.data });
    }
  }, [c, cats, id, isNew]);

  if (!c) return <SubPage title={t('journal.categories')} back="/journal/categories">{null}</SubPage>;
  const set = (p: Partial<Draft>) => setC({ ...c, ...p });

  const save = async () => {
    if (!c.name.trim()) return;
    const { promptSchedule: _drop, ...rest } = c;
    void _drop;
    await repo.put<JournalCategory>('journalCategories', isNew ? newId() : id!, { ...rest, name: c.name.trim(), prompts: c.prompts.map((p, i) => ({ ...p, order: i })) });
    toast({ text: t('capture.saved') });
    navigate('/journal/categories', { replace: true });
  };
  const addPrompt = () => {
    if (!text.trim()) return;
    set({ prompts: [...c.prompts, { id: newId(), question: text.trim(), order: c.prompts.length }] });
    setText('');
    setAdding(null);
  };
  const addInput = (type: InputType) => {
    setAdding(null);
    setEditing({ input: { id: newId(), type, label: t(`inputs.${type}`) }, isNew: true });
  };

  return (
    <SubPage title={isNew ? t('category.new') : c.name || t('journal.categories')} back="/journal/categories"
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

      <SectionTitle title={t('category.prompts')} action={<AddLink onClick={() => setAdding('prompt')} />} />
      {c.prompts.length > 0 && (
        <Group>
          <ReorderList items={c.prompts} keyOf={(p) => p.id} onChange={(prompts) => set({ prompts })}>
            {(p, grip) => (
              <div className="flex min-h-[58px] items-center gap-3.5 border-0 border-b border-solid border-ln">
                {grip}
                <input value={p.question} aria-label={t('category.prompt')} onChange={(e) => set({ prompts: c.prompts.map((x) => (x.id === p.id ? { ...x, question: e.target.value } : x)) })}
                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] font-semibold text-ink outline-none" />
                <IconButton icon={X} size={20} label={t('common.remove')} className="-mr-3 text-mut" onClick={() => set({ prompts: c.prompts.filter((x) => x.id !== p.id) })} />
              </div>
            )}
          </ReorderList>
        </Group>
      )}

      <SectionTitle title={t('category.inputs')} action={<AddLink onClick={() => setAdding('input')} />} />
      {c.inputs.length > 0 && (
        <Group>
          {c.inputs.map((i) => (
            <div key={i.id} className="flex items-center gap-2 border-0 border-b border-solid border-ln last:border-b-0">
              <button type="button" onClick={() => setEditing({ input: i, isNew: false })} className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 border-0 bg-transparent p-0 text-left text-ink">
                {(() => { const I = INPUT_ICON[i.type]; return <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>; })()}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{i.label}</span>
                  <span className="mt-px block truncate text-[13px] text-mut">{inputSub(t, i)}</span>
                </span>
              </button>
              <Switch on={!i.off} label={i.label} onChange={(on) => set({ inputs: c.inputs.map((x) => (x.id === i.id ? { ...x, off: !on || undefined } : x)) })} />
            </div>
          ))}
        </Group>
      )}

      {adding === 'prompt' && (
        <Sheet onClose={() => setAdding(null)} label={t('category.addPrompt')}>
          <SheetHeader title={t('category.addPrompt')} onClose={() => setAdding(null)} />
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPrompt()} autoFocus placeholder={t('category.promptPlaceholder')}
            aria-label={t('category.prompt')} className="h-[60px] w-full rounded-[22px] border-0 bg-bg px-[18px] text-[18px] font-semibold text-ink outline-none" />
          <Button size="lg" full icon={Plus} disabled={!text.trim()} onClick={addPrompt}>{t('common.add')}</Button>
        </Sheet>
      )}
      {adding === 'input' && (
        <Sheet onClose={() => setAdding(null)} label={t('category.addInput')}>
          <SheetHeader title={t('category.addInput')} onClose={() => setAdding(null)} />
          <InputTypeList onPick={addInput} />
        </Sheet>
      )}
      {editing && (
        <InputSheet input={editing.input} isNew={editing.isNew} onClose={() => setEditing(null)}
          onSave={(def) => {
            set({ inputs: editing.isNew ? [...c.inputs, def] : c.inputs.map((x) => (x.id === def.id ? def : x)) });
            setEditing(null);
          }}
          onRemove={editing.isNew ? undefined : () => { set({ inputs: c.inputs.filter((x) => x.id !== editing.input.id) }); setEditing(null); }} />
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

/** "1 to 5", "Unit: steps", "3 options". */
function inputSub(t: TFunction, i: InputDef): string {
  if (i.type === 'number' && i.unit) return t('inputs.unitIs', { unit: i.unit });
  if (i.type === 'choice') return t('inputs.optionsN', { count: i.options?.length ?? 0 });
  return t(`inputs.${i.type}Sub`);
}

/** Label, and the unit (number) or options (choice) of one input; Remove for an existing one. */
function InputSheet({ input, isNew, onSave, onRemove, onClose }: { input: InputDef; isNew: boolean; onSave: (i: InputDef) => void; onRemove?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(input.label);
  const [unit, setUnit] = useState(input.unit ?? '');
  const [options, setOptions] = useState<string[]>(input.options ?? []);
  const [opt, setOpt] = useState('');
  const addOpt = () => {
    const v = opt.trim();
    if (v && !options.includes(v)) setOptions([...options, v]);
    setOpt('');
  };
  const ok = label.trim() && (input.type !== 'choice' || options.length > 0);
  const field = 'h-14 w-full rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none';
  return (
    <Sheet onClose={onClose} label={t(`inputs.${input.type}`)}>
      <SheetHeader title={t(`inputs.${input.type}`)} onClose={onClose} />
      <input value={label} onChange={(e) => setLabel(e.target.value)} autoFocus={isNew} placeholder={t('inputs.label')} aria-label={t('inputs.label')} className={field} />
      {input.type === 'number' && (
        <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('inputs.unitPlaceholder')} aria-label={t('inputs.unit')} className={field} />
      )}
      {input.type === 'choice' && (
        <>
          {options.length > 0 && (
            <section className="rounded-[22px] bg-bg px-[18px] py-1">
              {options.map((o) => (
                <div key={o} className="flex min-h-[52px] items-center gap-2 border-0 border-b border-solid border-ln last:border-b-0">
                  <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{o}</span>
                  <IconButton icon={X} size={20} label={`${t('common.remove')} ${o}`} className="-mr-3 text-mut" onClick={() => setOptions(options.filter((x) => x !== o))} />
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
        <Button size="lg" className="flex-1" icon={Check} disabled={!ok}
          onClick={() => onSave({ ...input, label: label.trim(), ...(input.type === 'number' ? { unit: unit.trim() || undefined } : {}), ...(input.type === 'choice' ? { options } : {}) })}>
          {t(isNew ? 'common.add' : 'common.done')}
        </Button>
      </div>
    </Sheet>
  );
}

/** J05 list: the input types. */
function InputTypeList({ onPick }: { onPick: (t: InputType) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col">
      {INPUT_TYPES.map((type) => (
        <Row key={type} icon={INPUT_ICON[type]} title={t(`inputs.${type}`)} sub={t(`inputs.${type}Sub`)} chevron disabled={!BUILT_INPUTS.includes(type)} onClick={() => onPick(type)} />
      ))}
    </div>
  );
}

/** J05 as a page (from quick capture "Input"): adds the input to the category, then goes back. */
export function AddInputPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { repo } = useReady();
  const cats = useCategories();
  const cat = id ? cats.byId.get(id) : undefined;
  const [draft, setDraft] = useState<InputDef | null>(null);
  const add = async (def: InputDef) => {
    if (!cat) return;
    await repo.put<JournalCategory>('journalCategories', cat.id, { ...cat.data, inputs: [...cat.data.inputs, def] });
    navigate(-1);
  };
  const pick = (type: InputType) => setDraft({ id: newId(), type, label: t(`inputs.${type}`) });
  return (
    <SubPage title={t('category.addInput')} back={id ? `/journal/categories/${id}` : '/journal/categories'}>
      <Group><InputTypeList onPick={pick} /></Group>
      {draft && <InputSheet input={draft} isNew onClose={() => setDraft(null)} onSave={(def) => void add(def)} />}
    </SubPage>
  );
}
