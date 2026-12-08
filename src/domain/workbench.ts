/**
 * Workbench (SPEC "Workbench"): convert recipes (fixed-width text → table) and fill-in templates
 * (text with {field}, {= calc}, {if}…{else}…{end}, {words(…)}). Pure functions, no I/O.
 */

export type ColType = 'text' | 'number' | 'date';
export type Align = 'left' | 'right';

export interface Column {
  name: string;
  /** Position of the label in the header line (character index) and its end. */
  start: number;
  end: number;
  type: ColType;
  align: Align;
}

export interface ConvertDef {
  header: string;
  columns: Column[];
  /** Divider positions between columns (columns.length - 1 values); null = derived from the header. */
  dividers: number[] | null;
  removeUnknown: boolean;
  /** An empty first cell (by position) takes the value of the kept row above. */
  fillDown?: boolean;
  /** Characters allowed besides letters, digits and spaces. */
  allowed: string;
  format: 'xlsx' | 'csv';
  fileName: string;
}

export type FieldType = 'text' | 'number' | 'date' | 'choice';
export type FieldFormat = 'plain' | 'thousands' | 'rupiah' | 'long' | 'short' | 'iso';

export interface Field {
  name: string;
  type: FieldType;
  /** Choices (type choice). */
  options: string[];
  default: string;
  required: boolean;
  format: FieldFormat;
  remember: boolean;
}

export interface TemplateDef {
  text: string;
  fields: Field[];
}

export interface WorkbenchItem {
  kind: 'convert' | 'template';
  name: string;
  convert?: ConvertDef;
  template?: TemplateDef;
  /** Latest run (for the list). */
  lastRunAt: number | null;
}

export interface WorkbenchRun {
  itemId: string;
  runAt: number;
  /** Template: the values entered, by field name. */
  values?: Record<string, string>;
  /** Convert: where the text came from (a file name, or null for pasted text) and the counts. */
  source?: string | null;
  kept?: number;
  skipped?: number;
  removed?: number;
  output?: string;
}

export const DEFAULT_ALLOWED = '.,-()%';

/* ------------------------------------------------------------------ convert */

const TAB = 8;
/** Tabs to spaces (8-column stops) so positions line up with what the text shows. */
export function expandTabs(line: string): string {
  if (!line.includes('\t')) return line;
  let out = '';
  for (const ch of line) {
    if (ch === '\t') out += ' '.repeat(TAB - (out.length % TAB));
    else out += ch;
  }
  return out;
}

/** Segments of a line separated by two or more spaces: [start, end, text]. */
export function segments(line: string): { start: number; end: number; text: string }[] {
  const out: { start: number; end: number; text: string }[] = [];
  const re = /\S+(?: \S+)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  return out;
}

const NUMERIC_LABEL = /^[\d\s.,()%-]+$/;

/** Columns from a pasted header line: each label starts a column; numbers (e.g. years) align right. */
export function parseHeader(header: string, prev: Column[] = []): Column[] {
  const line = expandTabs(header.replace(/\s+$/, ''));
  return segments(line).map((s) => {
    const old = prev.find((c) => c.name === s.text);
    const numeric = NUMERIC_LABEL.test(s.text);
    return {
      name: s.text, start: s.start, end: s.end,
      type: old?.type ?? (numeric ? 'number' : 'text'),
      align: old?.align ?? (numeric ? 'right' : 'left')
    };
  });
}

/** Columns in the order they sit in the line (the list order is the output order). */
export function byPosition(cols: Column[]): Column[] {
  return [...cols].sort((a, b) => a.start - b.start);
}

/** Default dividers: between two right-aligned columns just after the left label, otherwise at the next label. */
export function defaultDividers(columns: Column[]): number[] {
  const cols = byPosition(columns);
  const out: number[] = [];
  for (let i = 0; i < cols.length - 1; i++) {
    const a = cols[i], b = cols[i + 1];
    out.push(a.align === 'right' && b.align === 'right' ? a.end + 1 : b.start);
  }
  return out;
}

export function dividersOf(def: Pick<ConvertDef, 'columns' | 'dividers'>): number[] {
  const d = def.dividers;
  return d && d.length === def.columns.length - 1 ? d : defaultDividers(def.columns);
}

const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F�￾￿]/;

/** Whether a character stays (letters, digits, spaces and the allowed set). */
export function charAllowed(ch: string, allowed: string): boolean {
  if (ch === ' ') return true;
  if (CONTROL.test(ch)) return false;
  if (/[\p{L}\p{N}\p{M}]/u.test(ch)) return true;
  return allowed.includes(ch);
}

/**
 * Number from text in Indonesian or English style: "1.250.300", "1.250,5", "1,250.50", "(980)" → -980.
 * Returns null when it isn't a number.
 */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, '');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  s = s.replace(/^rp\.?/i, '').replace(/%$/, '').replace(/[.,]-$/, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  let norm: string;
  if (dot >= 0 && comma >= 0) {
    const dec = dot > comma ? '.' : ',';
    const th = dec === '.' ? ',' : '.';
    norm = s.split(th).join('').replace(dec, '.');
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    const grouped = parts.length > 1 && parts.slice(1).every((p) => p.length === 3) && parts[0].length >= 1 && parts[0].length <= 3;
    norm = grouped ? parts.join('') : parts.length === 2 ? `${parts[0]}.${parts[1]}` : '';
    if (!norm) return null;
  } else norm = s;
  const n = Number(norm);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** "-" (or a dash) stands for an empty amount in many reports; it counts as a value. */
const PLACEHOLDER = /^[-–—]$/;

/** A piece that runs across a divider with a single space near it is two values (e.g. "Persediaan 6"). */
type Piece = { start: number; end: number; text: string; lo: number; hi: number };
function splitAtDividers(segs: { start: number; end: number; text: string }[], div: number[]): Piece[] {
  const out: Piece[] = [];
  for (const s of segs) {
    // lo/hi: the columns this piece may go to (a piece cut off at a divider stays on its side).
    let cur: Piece = { ...s, lo: 0, hi: div.length };
    for (const [di, d] of div.entries()) {
      if (d <= cur.start || d >= cur.end) continue;
      let cut = -1;
      for (let k = 0; k <= 3 && cut < 0; k++)
        for (const pos of [d - 1 - k, d - 1 + k]) if (pos > cur.start && pos < cur.end && cur.text[pos - cur.start] === ' ') { cut = pos; break; }
      if (cut < 0) continue;
      out.push({ start: cur.start, end: cut, text: cur.text.slice(0, cut - cur.start), lo: cur.lo, hi: di });
      cur = { start: cut + 1, end: cur.end, text: cur.text.slice(cut + 1 - cur.start), lo: di + 1, hi: cur.hi };
    }
    out.push(cur);
  }
  return out;
}

const DATEISH = /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$|^\d{1,2} \p{L}{3,} \d{2,4}$/u;

export type LineKind = 'header' | 'kept' | 'skipped' | 'blank';

export interface LineResult {
  text: string;
  kind: LineKind;
  /** Positions (in `text`) of removed characters. */
  removed: number[];
}

export interface ConvertResult {
  lines: LineResult[];
  /** Header row first, then one row per kept line. */
  rows: string[][];
  kept: number;
  skipped: number;
  removed: number;
}

/** Runs a convert recipe on text. */
export function convertText(def: ConvertDef, text: string): ConvertResult {
  const cols = byPosition(def.columns);
  const outIx = def.columns.map((c) => cols.indexOf(c));
  const div = dividersOf(def);
  const zone = (i: number) => [i === 0 ? 0 : div[i - 1], i === cols.length - 1 ? Infinity : div[i]] as const;
  const headerNorm = def.header.trim().replace(/\s+/g, ' ');
  const rows: string[][] = [def.columns.map((c) => c.name)];
  const lines: LineResult[] = [];
  let kept = 0, skipped = 0, removed = 0;
  let above = '';
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = expandTabs(raw);
    if (!line.trim()) { lines.push({ text: line, kind: 'blank', removed: [] }); continue; }
    if (cols.length && line.trim().replace(/\s+/g, ' ') === headerNorm) {
      lines.push({ text: line, kind: 'header', removed: [] });
      kept++;
      continue;
    }
    // Unknown characters become spaces so the columns stay where they are.
    const gone: number[] = [];
    let clean = '';
    [...line].forEach((ch, i) => {
      if (def.removeUnknown ? !charAllowed(ch, def.allowed) : CONTROL.test(ch)) { gone.push(i); clean += ' '; }
      else clean += ch;
    });
    const row = cols.map(() => '');
    let ok = cols.length > 0;
    let filled = 0;
    for (const s of splitAtDividers(segments(clean), div)) {
      // The column the value overlaps most (values often start a little before or after their label).
      let i = -1, best = -Infinity;
      cols.forEach((_, k) => {
        if (k < s.lo || k > s.hi) return;
        const [a, b] = zone(k);
        const o = Math.min(s.end, b) - Math.max(s.start, a);
        if (o > best) { best = o; i = k; }
      });
      if (i < 0) { ok = false; break; }
      const c = cols[i];
      const dash = PLACEHOLDER.test(s.text);
      if (c.type === 'number' && !dash && parseNumber(s.text) === null) { ok = false; break; }
      if (c.type === 'date' && !dash && !DATEISH.test(s.text)) { ok = false; break; }
      if (row[i]) {
        // Two pieces of text in one column (double space inside a description) join; numbers and dates can't.
        if (c.type !== 'text') { ok = false; break; }
        row[i] += ` ${s.text}`;
        continue;
      }
      row[i] = s.text;
      filled++;
    }
    // Every column must have a value, so totals and notes with fewer cells are dropped.
    if (ok && def.fillDown && !row[0] && above && filled === cols.length - 1) { row[0] = above; filled++; }
    if (ok && cols.length >= 2 && filled === cols.length) {
      above = row[0];
      rows.push(outIx.map((k) => row[k]));
      kept++;
      removed += gone.length;
      lines.push({ text: line, kind: 'kept', removed: gone });
    } else {
      skipped++;
      lines.push({ text: line, kind: 'skipped', removed: [] });
    }
  }
  return { lines, rows, kept, skipped, removed };
}

/** Cell value for export: numbers as numbers, everything else as text. */
export function cellValue(col: Column | undefined, v: string, header: boolean): string | number {
  if (header || !col || col.type !== 'number' || !v) return v;
  return parseNumber(v) ?? v;
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV text (with a BOM so spreadsheet apps read it as UTF-8). */
export function toCsv(cols: Column[], rows: string[][]): string {
  return '﻿' + rows.map((r, ri) => r.map((v, ci) => csvCell(cellValue(cols[ci], v, ri === 0))).join(',')).join('\r\n') + '\r\n';
}

/** A safe file name with the extension. */
export function outputName(name: string, ext: string): string {
  const base = name.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(xlsx|csv|txt)$/i, '') || 'export';
  return `${base}.${ext}`;
}

/* ------------------------------------------------------------------ template */

export type Node =
  | { t: 'text'; v: string }
  | { t: 'field'; name: string }
  | { t: 'calc'; expr: string }
  | { t: 'words'; expr: string }
  | { t: 'if'; cond: string; then: Node[]; else: Node[] };

/** Tag contents in braces, e.g. "= qty * price", "if a = 1", "else", "end", "words(x)", "name". */
const TAG = /\{([^{}\n]*)\}/g;

export function parseTemplate(text: string): Node[] {
  const root: Node[] = [];
  const stack: { node: Extract<Node, { t: 'if' }>; inElse: boolean }[] = [];
  const out = () => {
    const top = stack[stack.length - 1];
    return top ? (top.inElse ? top.node.else : top.node.then) : root;
  };
  const pushText = (v: string) => {
    if (!v) return;
    const list = out();
    const last = list[list.length - 1];
    if (last?.t === 'text') last.v += v;
    else list.push({ t: 'text', v });
  };
  let i = 0;
  let m: RegExpExecArray | null;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(text))) {
    pushText(text.slice(i, m.index));
    i = m.index + m[0].length;
    const body = m[1].trim();
    let w: RegExpMatchArray | null;
    if (body.startsWith('=')) out().push({ t: 'calc', expr: body.slice(1).trim() });
    else if ((w = body.match(/^words\s*\((.*)\)$/i))) out().push({ t: 'words', expr: w[1].trim() });
    else if ((w = body.match(/^if\s+(.+)$/i))) {
      const node: Extract<Node, { t: 'if' }> = { t: 'if', cond: w[1].trim(), then: [], else: [] };
      out().push(node);
      stack.push({ node, inElse: false });
    } else if (/^else$/i.test(body) && stack.length) stack[stack.length - 1].inElse = true;
    else if (/^end$/i.test(body) && stack.length) stack.pop();
    else if (body && /^[\p{L}\p{N}_ ]+$/u.test(body)) out().push({ t: 'field', name: body });
    else pushText(m[0]);
  }
  pushText(text.slice(i));
  return root;
}

const IDENT = /[\p{L}_][\p{L}\p{N}_]*/gu;
const KEYWORDS = new Set(['and', 'or', 'not']);

function identsIn(expr: string): string[] {
  const noStrings = expr.replace(/"[^"]*"|'[^']*'/g, ' ');
  return [...noStrings.matchAll(IDENT)].map((m) => m[0]).filter((n) => !KEYWORDS.has(n.toLowerCase()));
}

/** Field names in order of first use, with the type their use suggests. */
export function templateFields(text: string): { name: string; type: FieldType }[] {
  const seen = new Map<string, FieldType>();
  const add = (name: string, type: FieldType) => {
    if (!seen.has(name)) seen.set(name, type);
    else if (type === 'number' && seen.get(name) === 'text') seen.set(name, 'number');
  };
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (n.t === 'field') add(n.name, /date|tanggal|tgl/i.test(n.name) ? 'date' : 'text');
      else if (n.t === 'calc' || n.t === 'words') identsIn(n.expr).forEach((x) => add(x, 'number'));
      else if (n.t === 'if') {
        const choice = /=\s*["']/.test(n.cond);
        identsIn(n.cond).forEach((x) => add(x, choice ? 'choice' : 'text'));
        walk(n.then);
        walk(n.else);
      }
    }
  };
  walk(parseTemplate(text));
  return [...seen].map(([name, type]) => ({ name, type }));
}

/** Choice values a template compares a field to ({if status = "Paid"} → Paid). */
export function choicesIn(text: string, field: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`\\{if\\s+${field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*!?=\\s*["']([^"']*)["']`, 'gi');
  for (const m of text.matchAll(re)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

export function newField(name: string, type: FieldType, choices: string[] = []): Field {
  return { name, type, options: type === 'choice' ? choices : [], default: '', required: false, format: type === 'date' ? 'long' : 'plain', remember: false };
}

/** Fields for a template text: keeps settings of known names, adds new ones, drops unused. */
export function syncFields(text: string, fields: Field[]): Field[] {
  return templateFields(text).map(({ name, type }) => {
    const old = fields.find((f) => f.name === name);
    if (old) return old.type === 'choice' && !old.options.length ? { ...old, options: choicesIn(text, name) } : old;
    return newField(name, type, choicesIn(text, name));
  });
}

/* --- expressions: numbers, fields, + - * / ( ), comparisons, and/or/not, "strings" --- */

type Tok = { k: 'num'; v: number } | { k: 'str'; v: string } | { k: 'id'; v: string } | { k: 'op'; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      const j = src.indexOf(c, i + 1);
      if (j < 0) throw new Error('string');
      out.push({ k: 'str', v: src.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    const num = /^\d+(?:[.,]\d+)?/.exec(src.slice(i));
    if (num) { out.push({ k: 'num', v: Number(num[0].replace(',', '.')) }); i += num[0].length; continue; }
    const id = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i));
    if (id) { out.push({ k: 'id', v: id[0] }); i += id[0].length; continue; }
    const op = /^(<=|>=|!=|==|[-+*/()<>=])/.exec(src.slice(i));
    if (op) { out.push({ k: 'op', v: op[0] }); i += op[0].length; continue; }
    throw new Error('char');
  }
  return out;
}

type Val = number | string;

/** Evaluates an expression; field values come from `get` (numbers for number fields). */
export function evaluate(src: string, get: (name: string) => Val): Val {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.k === 'op' && peek()!.v === v;
  const isKw = (v: string) => peek()?.k === 'id' && String(peek()!.v).toLowerCase() === v;
  const num = (x: Val) => (typeof x === 'number' ? x : parseNumber(x) ?? 0);
  const truthy = (x: Val) => (typeof x === 'number' ? x !== 0 : x.trim() !== '');
  const or = (): Val => {
    let a = and();
    while (isKw('or')) { p++; const b = and(); a = truthy(a) || truthy(b) ? 1 : 0; }
    return a;
  };
  const and = (): Val => {
    let a = not();
    while (isKw('and')) { p++; const b = not(); a = truthy(a) && truthy(b) ? 1 : 0; }
    return a;
  };
  const not = (): Val => {
    if (isKw('not')) { p++; return truthy(not()) ? 0 : 1; }
    return cmp();
  };
  const cmp = (): Val => {
    const a = add();
    const t = peek();
    if (t?.k === 'op' && ['=', '==', '!=', '<', '>', '<=', '>='].includes(t.v)) {
      p++;
      const b = add();
      const bothNum = (typeof a === 'number' || parseNumber(a) !== null) && (typeof b === 'number' || parseNumber(b) !== null);
      const x = bothNum ? num(a) : String(a).trim().toLowerCase();
      const y = bothNum ? num(b) : String(b).trim().toLowerCase();
      switch (t.v) {
        case '=': case '==': return x === y ? 1 : 0;
        case '!=': return x !== y ? 1 : 0;
        case '<': return x < y ? 1 : 0;
        case '>': return x > y ? 1 : 0;
        case '<=': return x <= y ? 1 : 0;
        default: return x >= y ? 1 : 0;
      }
    }
    return a;
  };
  const add = (): Val => {
    let a = mul();
    while (isOp('+') || isOp('-')) { const o = toks[p++].v; const b = mul(); a = o === '+' ? num(a) + num(b) : num(a) - num(b); }
    return a;
  };
  const mul = (): Val => {
    let a = unary();
    while (isOp('*') || isOp('/')) { const o = toks[p++].v; const b = unary(); a = o === '*' ? num(a) * num(b) : num(b) === 0 ? 0 : num(a) / num(b); }
    return a;
  };
  const unary = (): Val => {
    if (isOp('-')) { p++; return -num(unary()); }
    if (isOp('+')) { p++; return num(unary()); }
    return atom();
  };
  const atom = (): Val => {
    const t = toks[p++];
    if (!t) throw new Error('end');
    if (t.k === 'num' || t.k === 'str') return t.v;
    if (t.k === 'id') return get(t.v);
    if (t.v === '(') { const v = or(); if (!isOp(')')) throw new Error(')'); p++; return v; }
    throw new Error('op');
  };
  const v = or();
  if (p < toks.length) throw new Error('rest');
  return v;
}

/* --- Indonesian amount in words ("terbilang") --- */

const ONES = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function below1000(n: number): string {
  const out: string[] = [];
  const h = Math.floor(n / 100), r = n % 100;
  if (h === 1) out.push('seratus');
  else if (h > 1) out.push(`${ONES[h]} ratus`);
  if (r < 12) { if (r) out.push(ONES[r]); }
  else if (r < 20) out.push(`${ONES[r - 10]} belas`);
  else { out.push(`${ONES[Math.floor(r / 10)]} puluh`); if (r % 10) out.push(ONES[r % 10]); }
  return out.join(' ');
}

const SCALES = ['', 'ribu', 'juta', 'miliar', 'triliun', 'kuadriliun'];

/** Whole number in Indonesian words: 1800000 → "satu juta delapan ratus ribu". */
export function terbilang(value: number): string {
  let n = Math.round(Math.abs(value));
  if (n === 0) return 'nol';
  const groups: number[] = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  const out: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    if (i === 1 && g === 1) out.push('seribu');
    else out.push([below1000(g), SCALES[i]].filter(Boolean).join(' '));
  }
  return (value < 0 ? 'minus ' : '') + out.join(' ');
}

/** Amount in words with the currency: "satu juta delapan ratus ribu rupiah". */
export function rupiahWords(value: number): string {
  return `${terbilang(value)} rupiah`;
}

/* --- rendering --- */

const fmtGroup = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const fmtRp = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0, minimumFractionDigits: 0 });

/** "Rp 150.000" (a plain space after Rp). */
export function formatRupiah(n: number): string {
  return fmtRp.format(Math.round(n)).replace(/ /g, ' ');
}

/** Formats a date value (YYYY-MM-DD) for the output text. */
export function formatDateValue(v: string, format: FieldFormat): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  if (format === 'iso') return v;
  if (format === 'short') return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** A field value as it appears in the result. */
export function formatValue(f: Field | undefined, v: string): string {
  if (!f || v === '') return v;
  if (f.type === 'date') return formatDateValue(v, f.format);
  if (f.type === 'number') {
    const n = parseNumber(v);
    if (n === null) return v;
    if (f.format === 'rupiah') return formatRupiah(n);
    if (f.format === 'thousands') return fmtGroup.format(n);
    return String(n);
  }
  return v;
}

export interface Part {
  text: string;
  /** Calculated (shown bold in the preview). */
  calc?: boolean;
  /** An expression that could not be read. */
  error?: boolean;
}

/** Renders a template with the values entered; parts mark calculated text. */
export function renderTemplate(def: TemplateDef, values: Record<string, string>): { text: string; parts: Part[] } {
  const byName = new Map(def.fields.map((f) => [f.name, f]));
  const raw = (name: string) => values[name] ?? byName.get(name)?.default ?? '';
  const get = (name: string): Val => {
    const f = byName.get(name);
    const v = raw(name);
    if (f?.type === 'number') return parseNumber(v) ?? 0;
    return v;
  };
  const usesRupiah = (expr: string) => identsIn(expr).some((x) => byName.get(x)?.format === 'rupiah');
  const parts: Part[] = [];
  const push = (p: Part) => {
    if (!p.text) return;
    const last = parts[parts.length - 1];
    if (last && !last.calc && !p.calc && !last.error && !p.error) last.text += p.text;
    else parts.push(p);
  };
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (n.t === 'text') push({ text: n.v });
      else if (n.t === 'field') push({ text: formatValue(byName.get(n.name), raw(n.name)) });
      else if (n.t === 'calc' || n.t === 'words') {
        try {
          const v = evaluate(n.expr, get);
          const x = typeof v === 'number' ? v : parseNumber(v) ?? 0;
          const text = n.t === 'words' ? rupiahWords(x) : usesRupiah(n.expr) ? formatRupiah(x) : fmtGroup.format(x);
          push({ text, calc: n.t === 'calc' });
        } catch {
          push({ text: `{${n.t === 'calc' ? '= ' : 'words('}${n.expr}${n.t === 'words' ? ')' : ''}}`, error: true });
        }
      } else {
        let ok = false;
        try {
          const v = evaluate(n.cond, get);
          ok = typeof v === 'number' ? v !== 0 : v.trim() !== '';
        } catch {
          ok = false;
        }
        walk(ok ? n.then : n.else);
      }
    }
  };
  walk(parseTemplate(def.text));
  return { text: parts.map((p) => p.text).join(''), parts };
}

/** Required fields that are still empty. */
export function missingRequired(def: TemplateDef, values: Record<string, string>): string[] {
  return def.fields.filter((f) => f.required && !(values[f.name] ?? f.default ?? '').trim()).map((f) => f.name);
}
