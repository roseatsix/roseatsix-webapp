import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ArrowDownToLine, Check, ChevronRight, Eraser, FileDown, FileSpreadsheet, FileUp, History, PenLine, Trash2, Type, X } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { Sheet, SheetHeader, ConfirmDialog } from '../../components/Sheet';
import { Button, FieldCard, fieldInput, Group, IconButton, Label, Row, Segmented, Switch } from '../../components/ui';
import { ReorderList } from '../../components/Reorder';
import { newId } from '../../db/ops';
import {
  byPosition, convertText, DEFAULT_ALLOWED, dividersOf, outputName, parseHeader, toCsv, cellValue,
  type Column, type ConvertDef, type ColType, type WorkbenchItem, type WorkbenchRun
} from '../../domain/workbench';
import { buildXlsx, XLSX_TYPE } from '../../files/xlsx';
import { fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { deleteItem, setOutput, slug, type ItemRec } from './data';

const mono = 'font-mono text-[12px] leading-5 whitespace-pre';

/** The pasted text with kept, skipped and removed marked (W03). */
function MarkedText({ def, text }: { def: ConvertDef; text: string }) {
  const r = useMemo(() => convertText(def, text), [def, text]);
  return (
    <div className="no-scrollbar overflow-x-auto rounded-[22px] bg-(--in) px-1 py-3">
      {r.lines.map((l, i) => {
        const base = `${mono} border-0 border-l-[3px] border-solid px-2`;
        if (l.kind === 'header') return <div key={i} className={`${base} border-acc bg-[color-mix(in_srgb,var(--acc)_14%,transparent)] font-extrabold`}>{l.text}</div>;
        if (l.kind === 'kept') {
          const gone = new Set(l.removed);
          return (
            <div key={i} className={`${base} border-acc bg-[color-mix(in_srgb,var(--acc)_7%,transparent)]`}>
              {gone.size ? [...l.text].map((ch, k) => (gone.has(k) ? <span key={k} className="rounded-[3px] bg-[color-mix(in_srgb,var(--bad)_30%,transparent)] text-bad">{ch === ' ' ? '·' : ch}</span> : ch)) : l.text}
            </div>
          );
        }
        return <div key={i} className={`${base} border-transparent line-through decoration-[color-mix(in_srgb,var(--ink)_35%,transparent)] opacity-40`}>{l.text || ' '}</div>;
      })}
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="tnum inline-flex min-h-[34px] items-center rounded-full bg-[color-mix(in_srgb,var(--ink)_7%,var(--card))] px-3 text-[14px] font-bold whitespace-nowrap">{children}</span>;
}

function TablePreview({ def, rows }: { def: ConvertDef; rows: string[][] }) {
  return (
    <div className="no-scrollbar overflow-x-auto rounded-[22px] bg-(--in) px-1.5 py-1">
      <table className="w-full border-collapse">
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-0 border-b border-solid border-ln last:border-b-0">
              {r.map((v, ci) => (
                <td key={ci} className={`tnum px-[5px] py-2.5 whitespace-nowrap ${ri === 0 ? 'text-[12px] font-extrabold text-mut' : 'text-[12.5px] font-semibold'}`}
                  style={{ textAlign: def.columns[ci]?.align ?? 'left' }}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Builds the export file and records the run (counts only). */
function useExport(rec: ItemRec | null | undefined) {
  const { repo } = useReady();
  const navigate = useNavigate();
  return async (format: 'xlsx' | 'csv', text: string, source: string | null) => {
    if (!rec?.data.convert) return;
    const def = rec.data.convert;
    const r = convertText(def, text);
    const name = outputName(def.fileName || slug(rec.data.name), format);
    const file = format === 'csv'
      ? new File([toCsv(def.columns, r.rows)], name, { type: 'text/csv' })
      : new File([buildXlsx(r.rows.map((row, ri) => row.map((v, ci) => cellValue(def.columns[ci], v, ri === 0))), def.columns.map((c) => c.align), rec.data.name) as BlobPart], name, { type: XLSX_TYPE });
    const at = Date.now();
    await repo.put<WorkbenchRun>('workbenchRuns', newId(), { itemId: rec.id, runAt: at, source, kept: r.kept, skipped: r.skipped, removed: r.removed, output: name });
    await repo.put<WorkbenchItem>('workbenchItems', rec.id, { ...rec.data, lastRunAt: at });
    setOutput({ file, rows: r.rows.length, cols: def.columns.length });
    navigate('/tools/bench/result');
  };
}

/** W03 / WD1: paste or open text, see what's kept, export. */
export function ConvertRun({ rec }: { rec: ItemRec }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wide = useIsDesktop();
  const def = rec.data.convert!;
  const [src, setSrc] = useState<'paste' | 'file'>('paste');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const r = useMemo(() => convertText(def, text), [def, text]);
  const doExport = useExport(rec);
  const has = text.trim().length > 0;
  const primary = def.format;
  const exportBtn = (f: 'xlsx' | 'csv', main: boolean) => (
    <Button key={f} size="lg" variant={main ? 'primary' : 'soft'} icon={f === 'xlsx' ? FileSpreadsheet : FileDown} disabled={r.rows.length < 2}
      className={main && !wide ? 'flex-1' : ''} onClick={() => void doExport(f, text, src === 'file' ? fileName : null)}>
      {f === 'xlsx' ? (main ? t('bench.exportExcel') : t('bench.excel')) : main ? t('bench.exportCsv') : t('bench.csv')}
    </Button>
  );
  const footer = (
    <>
      {exportBtn(primary, true)}
      {exportBtn(primary === 'xlsx' ? 'csv' : 'xlsx', false)}
      {wide && (
        <>
          <Button size="lg" variant="soft" icon={PenLine} onClick={() => navigate(`/tools/bench/${rec.id}/edit`)}>{t('common.edit')}</Button>
          <Button size="lg" variant="soft" icon={History} onClick={() => navigate(`/tools/bench/${rec.id}/history`)}>{t('bench.history')}</Button>
        </>
      )}
    </>
  );
  const readFile = async (f: File | undefined) => {
    if (!f) return;
    setFileName(f.name);
    setText(await f.text());
  };
  const clear = () => { setText(''); setFileName(null); };

  const source = (
    <>
      <Segmented label={t('bench.source')} value={src} onChange={(v) => { setSrc(v); clear(); }}
        options={[{ value: 'paste', label: t('bench.paste') }, { value: 'file', label: t('bench.file') }]} />
      <div className="h-3.5" />
      <input ref={fileRef} type="file" accept=".txt,text/plain" hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
      {!has ? (
        src === 'paste' ? (
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('bench.pasteHere')} aria-label={t('bench.paste')} spellCheck={false}
            wrap="off" className="block min-h-[260px] w-full resize-y rounded-[22px] border-0 bg-(--in) p-4 font-mono text-[16px] leading-6 text-ink outline-none" />
        ) : (
          <Button variant="soft" full icon={FileUp} onClick={() => fileRef.current?.click()}>{t('bench.chooseFile')}</Button>
        )
      ) : (
        <>
          {fileName && <div className="mb-2 truncate text-[15px] font-bold text-mut">{fileName}</div>}
          <MarkedText def={def} text={text} />
          <div className="mt-3.5 mb-1 flex flex-wrap items-center gap-2">
            <Pill>{t('bench.keptN', { n: fmtNumber(r.kept) })}</Pill>
            <Pill>{t('bench.skippedN', { n: fmtNumber(r.skipped) })}</Pill>
            <Pill>{t('bench.removedN', { count: r.removed, n: fmtNumber(r.removed) })}</Pill>
            <span className="flex-1" />
            <IconButton icon={X} label={t('bench.clear')} onClick={clear} />
          </div>
        </>
      )}
    </>
  );
  const table = has && (
    <>
      <h2 className={`${wide ? 'mt-0' : 'mt-7'} mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]`}>{t('bench.table')}</h2>
      <TablePreview def={def} rows={r.rows} />
    </>
  );
  return (
    <SubPage title={rec.data.name} back="/tools?view=bench" footer={footer}
      actions={!wide && (
        <>
          <IconButton icon={History} label={t('bench.history')} to={`/tools/bench/${rec.id}/history`} />
          <IconButton icon={PenLine} label={t('common.edit')} to={`/tools/bench/${rec.id}/edit`} />
        </>
      )}>
      {wide ? <div className="grid grid-cols-2 items-start gap-10"><div>{source}</div><div>{table}</div></div> : <>{source}{table}</>}
    </SubPage>
  );
}

/* ------------------------------------------------------------------ editor */

function ColumnSheet({ col, onSave, onClose }: { col: Column; onSave: (c: Column) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [c, setC] = useState(col);
  return (
    <Sheet onClose={onClose} label={col.name}>
      <SheetHeader title={col.name} onClose={onClose} />
      <FieldCard label={t('bench.name')}>
        <input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} className={fieldInput} />
      </FieldCard>
      <Label>{t('bench.type')}</Label>
      <Segmented label={t('bench.type')} value={c.type} onChange={(type: ColType) => setC({ ...c, type, align: type === 'number' ? 'right' : c.align })}
        options={(['text', 'number', 'date'] as const).map((v) => ({ value: v, label: t(`bench.t_${v}`) }))} />
      <Label>{t('bench.align')}</Label>
      <Segmented label={t('bench.align')} value={c.align} onChange={(align) => setC({ ...c, align })}
        options={[{ value: 'left', label: t('bench.left') }, { value: 'right', label: t('bench.right') }]} />
      <Button size="lg" full icon={Check} disabled={!c.name.trim()} onClick={() => onSave({ ...c, name: c.name.trim() })}>{t('common.done')}</Button>
    </Sheet>
  );
}

function AllowedSheet({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(value);
  return (
    <Sheet onClose={onClose} label={t('bench.allowed')}>
      <SheetHeader title={t('bench.allowed')} onClose={onClose} />
      <FieldCard label={t('bench.allowedExtra')}>
        <input value={v} onChange={(e) => setV([...new Set([...e.target.value.replace(/[\p{L}\p{N}\s]/gu, '')])].join(''))} className={`${fieldInput} font-mono tracking-[0.2em]`} spellCheck={false} />
      </FieldCard>
      <Button variant="soft" full onClick={() => setV(DEFAULT_ALLOWED)}>{t('bench.reset')}</Button>
      <Button size="lg" full icon={Check} onClick={() => onSave(v)}>{t('common.done')}</Button>
    </Sheet>
  );
}

/** Header line with draggable column dividers. */
function DividerRuler({ header, columns, dividers, onChange }: { header: string; columns: Column[]; dividers: number[]; onChange: (d: number[]) => void }) {
  const probe = useRef<HTMLSpanElement>(null);
  const [cw, setCw] = useState(7.2);
  const drag = useRef<{ i: number; x: number; d0: number } | null>(null);
  useEffect(() => {
    if (probe.current) setCw(probe.current.getBoundingClientRect().width / 10 || 7.2);
  }, []);
  const len = Math.max(header.length, ...columns.map((c) => c.end)) + 2;
  const down = (e: RPointerEvent, i: number) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { i, x: e.clientX, d0: dividers[i] };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const lo = (d.i === 0 ? 0 : dividers[d.i - 1]) + 1;
    const hi = (d.i === dividers.length - 1 ? len : dividers[d.i + 1]) - 1;
    const v = Math.max(lo, Math.min(hi, d.d0 + Math.round((e.clientX - d.x) / cw)));
    if (v !== dividers[d.i]) onChange(dividers.map((x, k) => (k === d.i ? v : x)));
  };
  return (
    <div className="no-scrollbar overflow-x-auto rounded-[22px] bg-(--in) px-4 py-3">
      <div className="relative" style={{ width: `${len * cw}px` }}>
        <span ref={probe} className={`${mono} invisible absolute`}>0000000000</span>
        <div className={`${mono} font-extrabold`}>{header}</div>
        {dividers.map((d, i) => (
          <span key={i} role="slider" aria-valuenow={d} aria-label={`${i + 1}`} tabIndex={0}
            onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={() => { drag.current = null; }}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const v = d + (e.key === 'ArrowLeft' ? -1 : 1); onChange(dividers.map((x, k) => (k === i ? v : x))); } }}
            className="absolute -top-3 -bottom-3 flex w-11 -translate-x-1/2 cursor-ew-resize touch-none justify-center"
            style={{ left: `${d * cw}px` }}>
            <span className="h-full w-[3px] rounded-full bg-acc" />
          </span>
        ))}
      </div>
    </div>
  );
}

function emptyDef(): ConvertDef {
  return { header: '', columns: [], dividers: null, removeUnknown: true, fillDown: false, allowed: DEFAULT_ALLOWED, format: 'xlsx', fileName: '' };
}

/** W04: name, header line → columns, characters, output. */
export function ConvertEditor({ rec }: { rec: ItemRec | null }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const navigate = useNavigate();
  const [name, setName] = useState(rec?.data.name ?? '');
  const [def, setDef] = useState<ConvertDef>(rec?.data.convert ?? emptyDef());
  const [col, setCol] = useState<number | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [del, setDel] = useState(false);
  const setHeader = (header: string) => {
    const columns = parseHeader(header, def.columns);
    setDef({ ...def, header, columns, dividers: null });
  };
  const dividers = dividersOf(def);
  const save = async () => {
    const id = rec?.id ?? newId();
    const data: WorkbenchItem = { kind: 'convert', name: name.trim(), convert: { ...def, fileName: def.fileName.trim() }, lastRunAt: rec?.data.lastRunAt ?? null };
    await repo.put<WorkbenchItem>('workbenchItems', id, data);
    navigate(`/tools/bench/${id}`, { replace: true });
  };
  const remove = async () => {
    if (rec) await deleteItem(repo, rec.id);
    navigate('/tools?view=bench', { replace: true });
  };
  return (
    <SubPage title={t(rec ? 'bench.editRecipe' : 'bench.convertRecipe')} back={rec ? `/tools/bench/${rec.id}` : '/tools/bench/new'}
      actions={rec && <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setDel(true)} />}
      footer={<Button size="lg" full icon={Check} disabled={!name.trim() || def.columns.length < 2} onClick={() => void save()}>{t('common.save')}</Button>}>
      <div className="max-w-[640px]">
        <FieldCard label={t('bench.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={fieldInput} />
        </FieldCard>
        <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.headerLine')}</h2>
        {def.columns.length > 1 ? (
          <>
            <DividerRuler header={def.header} columns={byPosition(def.columns)} dividers={dividers} onChange={(d) => setDef({ ...def, dividers: d })} />
            <button type="button" onClick={() => setHeader('')} className="mt-1 h-11 border-0 bg-transparent px-1 text-[15px] font-bold text-acc">{t('bench.pasteNewHeader')}</button>
          </>
        ) : (
          <textarea value={def.header} onChange={(e) => setHeader(e.target.value.split(/\r?\n/).find((l) => l.trim()) ?? '')} rows={2} spellCheck={false}
            placeholder={t('bench.pasteHeader')} aria-label={t('bench.headerLine')}
            wrap="off" className="block w-full resize-none rounded-[22px] border-0 bg-(--in) p-4 font-mono text-[16px] leading-6 text-ink outline-none" />
        )}
        {def.columns.length > 0 && (
          <>
            <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.columns')}</h2>
            <Group className="[&>div>div:last-child>div]:border-b-0">
              <ReorderList items={def.columns} keyOf={(c) => `${c.start}`} onChange={(columns) => setDef({ ...def, columns })}>
                {(c, grip) => (
                  <div key={c.start} className="flex min-h-16 items-center gap-1 border-0 border-b border-solid border-ln">
                    {grip}
                    <button type="button" onClick={() => setCol(def.columns.indexOf(c))} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left text-ink">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-semibold">{c.name}</span>
                        <span className="block truncate text-[13px] text-mut">{`${t(`bench.t_${c.type}`)} · ${t(c.align === 'left' ? 'bench.left' : 'bench.right')}`}</span>
                      </span>
                      <ChevronRight size={20} className="shrink-0 text-mut" />
                    </button>
                  </div>
                )}
              </ReorderList>
            </Group>
          </>
        )}
        <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.rows')}</h2>
        <Group>
          <Row icon={ArrowDownToLine} title={t('bench.fillDown')} sub={def.columns.length ? byPosition(def.columns)[0].name : undefined}
            right={<Switch on={!!def.fillDown} label={t('bench.fillDown')} onChange={(v) => setDef({ ...def, fillDown: v })} />} />
        </Group>
        <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.characters')}</h2>
        <Group>
          <Row icon={Eraser} title={t('bench.removeUnknown')} right={<Switch on={def.removeUnknown} label={t('bench.removeUnknown')} onChange={(v) => setDef({ ...def, removeUnknown: v })} />} />
          <Row icon={Type} title={t('bench.allowed')} sub={t('bench.allowedSub', { chars: [...def.allowed].join(' ') })} chevron disabled={!def.removeUnknown} onClick={() => setAllowed(true)} />
        </Group>
        <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.output')}</h2>
        <Segmented label={t('bench.output')} value={def.format} onChange={(format) => setDef({ ...def, format })}
          options={[{ value: 'xlsx', label: t('bench.excel') }, { value: 'csv', label: t('bench.csv') }]} />
        <FieldCard label={t('bench.fileName')} className="mt-3">
          <input value={def.fileName} onChange={(e) => setDef({ ...def, fileName: e.target.value })} placeholder={name ? slug(name) : ''} className={fieldInput} />
        </FieldCard>
      </div>
      {col !== null && def.columns[col] && (
        <ColumnSheet col={def.columns[col]} onClose={() => setCol(null)}
          onSave={(c) => { const old = def.columns[col]; setDef({ ...def, columns: def.columns.map((x, i) => (i === col ? c : x)), dividers: old.align === c.align ? def.dividers : null }); setCol(null); }} />
      )}
      {allowed && <AllowedSheet value={def.allowed} onClose={() => setAllowed(false)} onSave={(v) => { setDef({ ...def, allowed: v }); setAllowed(false); }} />}
      {del && <ConfirmDialog title={t('bench.deleteRecipe', { name: rec?.data.name })} confirm={t('common.delete')} onConfirm={() => void remove()} onClose={() => setDel(false)} />}
    </SubPage>
  );
}
