import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { Asterisk, Banknote, Braces, Calculator, Check, Copy, FileDown, History, PenLine, Plus, RotateCcw, SpellCheck, Split, TextCursorInput, Trash2, X } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, FieldCard, fieldInput, Group, IconButton, Row, Segmented, Switch } from '../../components/ui';
import { newId } from '../../db/ops';
import {
  formatRupiah, formatValue, missingRequired, parseNumber, renderTemplate, syncFields,
  type Field, type FieldFormat, type FieldType, type TemplateDef, type WorkbenchItem, type WorkbenchRun
} from '../../domain/workbench';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { deleteItem, setOutput, slug, useRuns, type ItemRec } from './data';

/** "invoice_number" → "Invoice number". */
export function fieldLabel(name: string): string {
  const s = name.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const NAME_OK = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Renames a field everywhere in the template text. */
export function renameInText(text: string, from: string, to: string): string {
  const word = new RegExp(`(?<![\\p{L}\\p{N}_])${escRe(from)}(?![\\p{L}\\p{N}_])`, 'gu');
  return text.replace(/\{([^{}\n]*)\}/g, (all, body: string) => {
    const b = body.trim();
    if (b === from) return `{${to}}`;
    if (/^(=|if\s|words\s*\()/i.test(b)) return `{${body.replace(/"[^"]*"|'[^']*'|[^"']+/g, (seg) => (seg.startsWith('"') || seg.startsWith("'") ? seg : seg.replace(word, to)))}}`;
    return all;
  });
}

/* ------------------------------------------------------------------ text editor with highlighted tags */

const TAG_SPLIT = /(\{[^{}\n]*\})/g;

function Highlight({ text }: { text: string }) {
  return (
    <>
      {text.split(TAG_SPLIT).map((s, i) => (i % 2 ? <span key={i} className="rounded-[6px] bg-[color-mix(in_srgb,var(--acc)_14%,transparent)] text-acc">{s}</span> : s))}
      {'\n'}
    </>
  );
}

const editorText = 'm-0 p-4 font-[inherit] text-[16px] leading-[1.6] font-semibold break-words whitespace-pre-wrap';

function TemplateText({ value, onChange, taRef }: { value: string; onChange: (v: string) => void; taRef: React.RefObject<HTMLTextAreaElement | null> }) {
  const { t } = useTranslation();
  const back = useRef<HTMLDivElement>(null);
  return (
    <label className="relative block overflow-hidden rounded-[22px] bg-(--in)">
      <div ref={back} aria-hidden="true" className={`${editorText} pointer-events-none absolute inset-0 overflow-hidden text-ink`}><Highlight text={value} /></div>
      <textarea ref={taRef} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} aria-label={t('bench.template')}
        onScroll={(e) => { if (back.current) back.current.scrollTop = e.currentTarget.scrollTop; }}
        className={`${editorText} relative block min-h-[200px] w-full resize-y border-0 bg-transparent text-transparent caret-ink outline-none [field-sizing:content]`} />
    </label>
  );
}

/* ------------------------------------------------------------------ field settings (W07) */

const FORMATS: Record<FieldType, FieldFormat[]> = { text: [], choice: [], number: ['plain', 'thousands', 'rupiah'], date: ['long', 'short', 'iso'] };

function FormatSheet({ field, onPick, onClose }: { field: Field; onPick: (f: FieldFormat) => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet onClose={onClose} label={t('bench.format')}>
      <SheetHeader title={t('bench.format')} onClose={onClose} />
      <Group>
        {FORMATS[field.type].map((f) => (
          <Row key={f} title={t(`bench.f_${f}`)} sub={sampleOf(field.type, f)} onClick={() => onPick(f)}
            right={field.format === f ? <Check size={22} className="text-acc" /> : undefined} />
        ))}
      </Group>
    </Sheet>
  );
}

function sampleOf(type: FieldType, f: FieldFormat): string {
  if (type === 'number') return formatValue({ name: '', type, options: [], default: '', required: false, format: f, remember: false }, '1500000');
  return formatValue({ name: '', type, options: [], default: '', required: false, format: f, remember: false }, '2026-12-08');
}

/** Value input for one field (run form and default). */
function ValueInput({ field, value, onChange, label }: { field: Field; value: string; onChange: (v: string) => void; label: string }) {
  if (field.type === 'choice')
    return (
      <ChipRow wrap>
        {field.options.map((o) => <Chip key={o} on={value === o} onClick={() => onChange(value === o ? '' : o)}>{o}</Chip>)}
      </ChipRow>
    );
  if (field.type === 'date') return <input type="date" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={fieldInput} />;
  if (field.type === 'number') {
    const n = parseNumber(value);
    const shown = value === '' ? '' : field.format === 'rupiah' && n !== null ? formatRupiah(n) : field.format === 'thousands' && n !== null ? formatValue(field, value) : value;
    return (
      <input inputMode="decimal" value={shown} aria-label={label}
        onChange={(e) => {
          const raw = e.target.value;
          if (field.format === 'plain') onChange(raw.replace(/[^\d.,-]/g, ''));
          else {
            const digits = raw.replace(/[^\d,-]/g, '').replace(',', '.');
            onChange(digits);
          }
        }} className={`${fieldInput} tnum`} />
    );
  }
  return <input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={fieldInput} />;
}

function FieldSettingsBody({ field, onChange }: { field: Field; onChange: (f: Field) => void }) {
  const { t } = useTranslation();
  const [fmt, setFmt] = useState(false);
  const [opt, setOpt] = useState('');
  const addOpt = () => {
    const v = opt.trim();
    if (v && !field.options.includes(v)) onChange({ ...field, options: [...field.options, v] });
    setOpt('');
  };
  const h2 = 'mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]';
  return (
    <>
      <FieldCard label={t('bench.name')}>
        <input value={field.name} onChange={(e) => onChange({ ...field, name: e.target.value.replace(/\s+/g, '_') })} className={fieldInput} spellCheck={false} />
      </FieldCard>
      <h2 className={h2}>{t('bench.type')}</h2>
      <Segmented label={t('bench.type')} value={field.type}
        onChange={(type) => onChange({ ...field, type, format: FORMATS[type][0] ?? 'plain', default: '' })}
        options={(['text', 'number', 'date', 'choice'] as const).map((v) => ({ value: v, label: t(`bench.t_${v}`) }))} />
      {field.type === 'choice' && (
        <>
          <h2 className={h2}>{t('bench.choices')}</h2>
          <Group>
            {field.options.map((o) => (
              <Row key={o} title={o} right={<IconButton icon={X} label={t('common.delete')} onClick={() => onChange({ ...field, options: field.options.filter((x) => x !== o) })} />} />
            ))}
            <div className="flex min-h-16 items-center gap-2">
              <input value={opt} onChange={(e) => setOpt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addOpt())}
                placeholder={t('bench.addChoice')} aria-label={t('bench.addChoice')} className={`${fieldInput} flex-1`} />
              <IconButton icon={Plus} label={t('bench.addChoice')} onClick={addOpt} />
            </div>
          </Group>
        </>
      )}
      <h2 className={h2}>{t('bench.value')}</h2>
      <Group>
        {FORMATS[field.type].length > 0 && <Row icon={Banknote} title={t('bench.format')} value={t(`bench.f_${field.format}`)} valueTone="mut" chevron onClick={() => setFmt(true)} />}
        <Row icon={RotateCcw} title={t('bench.remember')} right={<Switch on={field.remember} label={t('bench.remember')} onChange={(v) => onChange({ ...field, remember: v })} />} />
        <Row icon={Asterisk} title={t('bench.required')} right={<Switch on={field.required} label={t('bench.required')} onChange={(v) => onChange({ ...field, required: v })} />} />
      </Group>
      <h2 className={h2}>{t('bench.default')}</h2>
      <FieldCard label={t('bench.default')}>
        <ValueInput field={field} value={field.default} onChange={(v) => onChange({ ...field, default: v })} label={t('bench.default')} />
      </FieldCard>
      {fmt && <FormatSheet field={field} onClose={() => setFmt(false)} onPick={(format) => { onChange({ ...field, format }); setFmt(false); }} />}
    </>
  );
}

/* ------------------------------------------------------------------ editor (W06) */

interface Draft { name: string; text: string; fields: Field[] }

function useDraft(rec: ItemRec | null) {
  const [d, setD] = useState<Draft>({ name: rec?.data.name ?? '', text: rec?.data.template?.text ?? '', fields: rec?.data.template?.fields ?? [] });
  const setText = (text: string) => setD((x) => ({ ...x, text, fields: syncFields(text, x.fields) }));
  return { d, setD, setText };
}

/** Insert buttons, the text, the field list (and a preview). */
function EditorBody({ draft, setText, setName, onField, showName = true }: {
  draft: Draft; setText: (t: string) => void; setName: (n: string) => void; onField: (name: string) => void; showName?: boolean;
}) {
  const { t } = useTranslation();
  const ta = useRef<HTMLTextAreaElement>(null);
  const insert = (snippet: string, selFrom: number, selLen: number) => {
    const el = ta.current;
    const a = el?.selectionStart ?? draft.text.length;
    const b = el?.selectionEnd ?? a;
    setText(draft.text.slice(0, a) + snippet + draft.text.slice(b));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(a + selFrom, a + selFrom + selLen);
    });
  };
  const fieldName = t('bench.fieldPlaceholder');
  const btn = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border-0 bg-(--in) px-4 text-[15px] font-bold text-ink';
  return (
    <>
      {showName && (
        <FieldCard label={t('bench.name')} className="mb-4">
          <input value={draft.name} onChange={(e) => setName(e.target.value)} className={fieldInput} />
        </FieldCard>
      )}
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
        <button type="button" className={btn} onClick={() => insert(`{${fieldName}}`, 1, fieldName.length)}><TextCursorInput size={18} />{t('bench.insField')}</button>
        <button type="button" className={btn} onClick={() => insert('{= }', 3, 0)}><Calculator size={18} />{t('bench.insCalc')}</button>
        <button type="button" className={btn} onClick={() => insert(`{if ${fieldName} = ""}{else}{end}`, 4, fieldName.length)}><Split size={18} />{t('bench.insIf')}</button>
        <button type="button" className={btn} onClick={() => insert('{words()}', 7, 0)}><SpellCheck size={18} />{t('bench.insWords')}</button>
      </div>
      <TemplateText value={draft.text} onChange={setText} taRef={ta} />
      {draft.fields.length > 0 && (
        <>
          <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.fields')}</h2>
          {draft.fields.map((f) => (
            <Row key={f.name} icon={Braces} title={f.name} sub={t(`bench.t_${f.type}`)} chevron onClick={() => onField(f.name)} />
          ))}
        </>
      )}
    </>
  );
}

/** Applies a field's new settings (and name) to the draft. */
function applyField(d: Draft, oldName: string, f: Field): Draft {
  const name = NAME_OK.test(f.name) ? f.name : oldName;
  const text = name !== oldName ? renameInText(d.text, oldName, name) : d.text;
  const fields = d.fields.map((x) => (x.name === oldName ? { ...f, name } : x));
  return { ...d, text, fields: syncFields(text, fields) };
}

function removeField(d: Draft, name: string): Draft {
  const text = d.text.replace(new RegExp(`\\{\\s*${escRe(name)}\\s*\\}`, 'g'), '');
  return { ...d, text, fields: syncFields(text, d.fields.filter((x) => x.name !== name)) };
}

/** W06 (+ W07 as a sub-screen): phone editor with Save. */
export function TemplateEditor({ rec }: { rec: ItemRec | null }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const navigate = useNavigate();
  const { d, setD, setText } = useDraft(rec);
  const [field, setField] = useState<{ old: string; f: Field } | null>(null);
  const [del, setDel] = useState(false);
  const save = async () => {
    const id = rec?.id ?? newId();
    await repo.put<WorkbenchItem>('workbenchItems', id, { kind: 'template', name: d.name.trim(), template: { text: d.text, fields: d.fields }, lastRunAt: rec?.data.lastRunAt ?? null });
    navigate(`/tools/bench/${id}`, { replace: true });
  };
  if (field)
    return (
      <SubPage title={field.f.name || field.old} onBack={() => setField(null)}
        actions={<IconButton icon={Trash2} label={t('common.delete')} onClick={() => { setD(removeField(d, field.old)); setField(null); }} />}
        footer={<Button size="lg" full icon={Check} disabled={!NAME_OK.test(field.f.name)} onClick={() => { setD(applyField(d, field.old, field.f)); setField(null); }}>{t('common.save')}</Button>}>
        <div className="max-w-[640px]"><FieldSettingsBody field={field.f} onChange={(f) => setField({ ...field, f })} /></div>
      </SubPage>
    );
  return (
    <SubPage title={t(rec ? 'bench.editTemplate' : 'bench.fillInTemplate')} back={rec ? `/tools/bench/${rec.id}` : '/tools/bench/new'}
      actions={rec && <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setDel(true)} />}
      footer={<Button size="lg" full icon={Check} disabled={!d.name.trim() || !d.text.trim()} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[640px]">
        <EditorBody draft={d} setText={setText} setName={(name) => setD({ ...d, name })}
          onField={(name) => { const f = d.fields.find((x) => x.name === name); if (f) setField({ old: name, f }); }} />
        <Preview def={{ text: d.text, fields: d.fields }} values={{}} />
      </div>
      {del && rec && <ConfirmDialog title={t('bench.deleteRecipe', { name: rec.data.name })} confirm={t('common.delete')}
        onConfirm={() => void deleteItem(repo, rec.id).then(() => navigate('/tools?view=bench', { replace: true }))} onClose={() => setDel(false)} />}
    </SubPage>
  );
}

/* ------------------------------------------------------------------ run (W05 / WD2) */

function ResultText({ def, values }: { def: TemplateDef; values: Record<string, string> }) {
  const r = renderTemplate(def, values);
  return (
    <div className="rounded-[22px] bg-(--in) p-[18px] text-[16px] leading-[1.6] font-semibold break-words whitespace-pre-wrap">
      {r.parts.map((p, i) => (p.calc ? <b key={i} className="font-extrabold">{p.text}</b> : p.error ? <span key={i} className="text-bad">{p.text}</span> : <span key={i}>{p.text}</span>))}
    </div>
  );
}

function Preview({ def, values }: { def: TemplateDef; values: Record<string, string> }) {
  const { t } = useTranslation();
  if (!def.text.trim()) return null;
  return (
    <>
      <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.preview')}</h2>
      <ResultText def={def} values={values} />
    </>
  );
}

/** Values to start with: a run from history (?run=), else defaults. */
function useStartValues(def: TemplateDef, runs: ReturnType<typeof useRuns>) {
  const [params] = useSearchParams();
  const runId = params.get('run');
  return useMemo(() => {
    const from = runId ? runs.find((r) => r.id === runId)?.data.values : undefined;
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    return Object.fromEntries(def.fields.map((f) => [f.name, from?.[f.name] ?? (f.default || (f.type === 'date' ? today : ''))]));
  }, [runId, runs.length > 0]);
}

function RunForm({ def, values, setValues, last, missing }: {
  def: TemplateDef; values: Record<string, string>; setValues: (v: Record<string, string>) => void; last: Record<string, string> | undefined; missing: string[];
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2.5">
      {def.fields.map((f) => {
        const label = fieldLabel(f.name);
        const prev = f.remember ? last?.[f.name] : undefined;
        const set = (v: string) => setValues({ ...values, [f.name]: v });
        const bad = missing.includes(f.name);
        if (f.type === 'choice')
          return (
            <div key={f.name} className="py-1">
              <div className={`mb-2 px-[18px] text-[13px] font-bold ${bad ? 'text-bad' : 'text-mut'}`}>{label}</div>
              <Segmented label={label} value={values[f.name] ?? ''} onChange={set} options={f.options.map((o) => ({ value: o, label: o }))} />
            </div>
          );
        return (
          <div key={f.name}>
            <FieldCard label={label} className={bad ? 'shadow-[inset_0_0_0_1.5px_var(--bad)]' : ''}>
              <ValueInput field={f} value={values[f.name] ?? ''} onChange={set} label={label} />
            </FieldCard>
            {prev && prev !== values[f.name] && (
              <button type="button" onClick={() => set(prev)} className="tnum mt-0.5 min-h-11 border-0 bg-transparent px-[18px] text-left text-[13px] font-bold text-mut">
                {t('bench.last', { value: formatValue(f, prev) })}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function TemplateRun({ rec }: { rec: ItemRec }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const toast = useToast();
  const navigate = useNavigate();
  const wide = useIsDesktop();
  const runs = useRuns(rec.id);
  const saved = rec.data.template!;
  // Desktop edits the template in place (saved as you type).
  const { d, setD, setText } = useDraft(rec);
  const def: TemplateDef = wide ? { text: d.text, fields: d.fields } : saved;
  const start = useStartValues(def, runs);
  const [values, setValues] = useState<Record<string, string>>(start);
  useEffect(() => setValues((v) => ({ ...start, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')) })), [start]);
  const [showMissing, setShowMissing] = useState(false);
  const [field, setField] = useState<{ old: string; f: Field } | null>(null);
  useEffect(() => {
    if (!wide) return;
    if (d.text === saved.text && d.name === rec.data.name && JSON.stringify(d.fields) === JSON.stringify(saved.fields)) return;
    const h = setTimeout(() => void repo.put<WorkbenchItem>('workbenchItems', rec.id, { ...rec.data, name: d.name.trim() || rec.data.name, template: { text: d.text, fields: d.fields } }), 600);
    return () => clearTimeout(h);
  }, [wide, d, saved, rec, repo]);
  const last = runs[0]?.data.values;
  const missing = missingRequired(def, values);

  const record = async () => {
    if (missing.length) { setShowMissing(true); return null; }
    const at = Date.now();
    const clean = Object.fromEntries(def.fields.map((f) => [f.name, values[f.name] ?? '']));
    const prev = runs[0];
    // The same values again (e.g. Copy then Save) update the latest run instead of adding one.
    if (prev && JSON.stringify(prev.data.values) === JSON.stringify(clean) && at - prev.data.runAt < 30 * 60_000)
      await repo.put<WorkbenchRun>('workbenchRuns', prev.id, { ...prev.data, runAt: at });
    else await repo.put<WorkbenchRun>('workbenchRuns', newId(), { itemId: rec.id, runAt: at, values: clean });
    await repo.put<WorkbenchItem>('workbenchItems', rec.id, { ...rec.data, ...(wide ? { template: { text: d.text, fields: d.fields } } : {}), lastRunAt: at });
    return renderTemplate(def, clean).text;
  };
  const copy = async () => {
    const text = await record();
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ text: t('bench.copied') });
    } catch {
      toast({ text: text.slice(0, 80) });
    }
  };
  const saveTxt = async () => {
    const text = await record();
    if (text === null) return;
    const key = def.fields.find((f) => f.remember && f.type !== 'date' && values[f.name]);
    const name = `${slug(d.name || rec.data.name)}${key ? `-${values[key.name].trim().replace(/[^\p{L}\p{N}]+/gu, '-')}` : ''}.txt`;
    setOutput({ file: new File([text], name.replace(/-+\./, '.'), { type: 'text/plain' }) });
    navigate('/tools/bench/result');
  };
  const footer = (
    <>
      <Button size="lg" icon={Copy} className={wide ? 'px-8' : 'flex-1'} onClick={() => void copy()}>{t('bench.copy')}</Button>
      <Button size="lg" variant="soft" icon={FileDown} onClick={() => void saveTxt()}>{t('bench.saveTxt')}</Button>
      {wide && <Button size="lg" variant="soft" icon={History} onClick={() => navigate(`/tools/bench/${rec.id}/history`)}>{t('bench.history')}</Button>}
    </>
  );
  const h2 = 'mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]';
  const form = <RunForm def={def} values={values} setValues={setValues} last={last} missing={showMissing ? missing : []} />;
  const result = (
    <>
      <h2 className={h2}>{t('bench.result')}</h2>
      <ResultText def={def} values={values} />
    </>
  );
  if (wide)
    return (
      <SubPage title={d.name || rec.data.name} back="/tools?view=bench" footer={footer}>
        <div className="grid grid-cols-2 items-start gap-10">
          <div>
            <EditorBody draft={d} setText={setText} setName={(name) => setD({ ...d, name })} showName={false}
              onField={(name) => { const f = d.fields.find((x) => x.name === name); if (f) setField({ old: name, f }); }} />
          </div>
          <div>{form}{result}</div>
        </div>
        {field && (
          <Sheet onClose={() => setField(null)} label={field.old}>
            <SheetHeader title={field.f.name || field.old} onClose={() => setField(null)} />
            <FieldSettingsBody field={field.f} onChange={(f) => setField({ ...field, f })} />
            <div className="flex gap-2.5">
              <Button variant="danger" icon={Trash2} onClick={() => { setD(removeField(d, field.old)); setField(null); }}>{t('common.delete')}</Button>
              <Button className="flex-1" icon={Check} disabled={!NAME_OK.test(field.f.name)} onClick={() => { setD(applyField(d, field.old, field.f)); setField(null); }}>{t('common.save')}</Button>
            </div>
          </Sheet>
        )}
      </SubPage>
    );
  return (
    <SubPage title={rec.data.name} back="/tools?view=bench" footer={footer}
      actions={(
        <>
          <IconButton icon={History} label={t('bench.history')} to={`/tools/bench/${rec.id}/history`} />
          <IconButton icon={PenLine} label={t('common.edit')} to={`/tools/bench/${rec.id}/edit`} />
        </>
      )}>
      {form}
      {result}
    </SubPage>
  );
}

/** Text a template run produces (history Copy). */
export function runText(def: TemplateDef, values: Record<string, string>): string {
  return renderTemplate(def, values).text;
}
