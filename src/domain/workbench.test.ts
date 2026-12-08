import { describe, expect, it } from 'vitest';
import {
  charAllowed, convertText, DEFAULT_ALLOWED, evaluate, parseHeader, parseNumber, parseTemplate, renderTemplate, syncFields,
  templateFields, terbilang, toCsv, type ConvertDef, type TemplateDef
} from './workbench';
import { buildXlsx, crc32 } from '../files/xlsx';

const HEADER = 'Keterangan         Catatan       2025       2024';
const TEXT = [
  'LAPORAN POSISI KEUANGAN',
  'PT Contoh Makmur Tbk',
  '',
  HEADER,
  'Kas dan setara kas       4  1.250.300    980.120',
  'Piutang usaha            5    842.110    790.440',
  'Persediaan               6   512.900�    498.030',
  'Aset tetap               7  3.920.450  3.610.200',
  'Catatan: angka dalam ribuan rupiah',
  'Total aset                  6.525.760  5.878.790',
  'Halaman 3 dari 12'
].join('\n');

function recipe(): ConvertDef {
  const columns = parseHeader(HEADER);
  columns[1] = { ...columns[1], type: 'number', align: 'right' };
  return { header: HEADER, columns, dividers: null, removeUnknown: true, allowed: DEFAULT_ALLOWED, format: 'xlsx', fileName: 'laporan-keuangan' };
}

describe('convert recipe', () => {
  it('reads columns from the header line', () => {
    const c = parseHeader(HEADER);
    expect(c.map((x) => x.name)).toEqual(['Keterangan', 'Catatan', '2025', '2024']);
    expect(c.map((x) => x.start)).toEqual([0, 19, 33, 44]);
    expect(c.map((x) => x.align)).toEqual(['left', 'left', 'right', 'right']);
    expect(c[2].type).toBe('number');
  });

  it('keeps lines with every column, skips the rest and removes unknown characters', () => {
    const r = convertText(recipe(), TEXT);
    expect(r.kept).toBe(5);
    expect(r.skipped).toBe(5);
    expect(r.removed).toBe(1);
    expect(r.rows).toEqual([
      ['Keterangan', 'Catatan', '2025', '2024'],
      ['Kas dan setara kas', '4', '1.250.300', '980.120'],
      ['Piutang usaha', '5', '842.110', '790.440'],
      ['Persediaan', '6', '512.900', '498.030'],
      ['Aset tetap', '7', '3.920.450', '3.610.200']
    ]);
    expect(r.lines.map((l) => l.kind)).toEqual(['skipped', 'skipped', 'blank', 'header', 'kept', 'kept', 'kept', 'kept', 'skipped', 'skipped', 'skipped']);
    expect(r.lines[6].removed).toEqual([36]);
  });

  it('places values that start off their label, joins split text and takes dashes and ",-" amounts', () => {
    const text = [HEADER,
      'Kas  dan bank          4    1.250.300    980.120',
      'Piutang usaha        5    842.110,-          -',
      'Persediaan barang 16        512.900    498.030'].join(String.fromCharCode(10));
    const r = convertText(recipe(), text);
    expect(r.rows.slice(1)).toEqual([
      ['Kas dan bank', '4', '1.250.300', '980.120'],
      ['Piutang usaha', '5', '842.110,-', '-'],
      ['Persediaan barang', '16', '512.900', '498.030']
    ]);
  });

  it('fills an empty first cell from the row above when asked', () => {
    const text = [HEADER,
      'Kas dan setara kas       4  1.250.300    980.120',
      '                         5    842.110    790.440',
      'Subtotal                    2.092.410  1.770.560'].join(String.fromCharCode(10));
    const off = convertText(recipe(), text);
    expect(off.rows.slice(1).map((r) => r[0])).toEqual(['Kas dan setara kas']);
    const on = convertText({ ...recipe(), fillDown: true }, text);
    expect(on.rows.slice(1)).toEqual([
      ['Kas dan setara kas', '4', '1.250.300', '980.120'],
      ['Kas dan setara kas', '5', '842.110', '790.440']
    ]);
    expect(on.lines.map((l) => l.kind)).toEqual(['header', 'kept', 'kept', 'skipped']);
  });

  it('parses Indonesian and English numbers', () => {
    expect(parseNumber('1.250.300')).toBe(1250300);
    expect(parseNumber('1.250,50')).toBe(1250.5);
    expect(parseNumber('1,250.50')).toBe(1250.5);
    expect(parseNumber('(980)')).toBe(-980);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('Rp 150.000')).toBe(150000);
    expect(parseNumber('abc')).toBeNull();
  });

  it('allows letters, digits and the allowed set only', () => {
    expect(charAllowed('é', DEFAULT_ALLOWED)).toBe(true);
    expect(charAllowed('%', DEFAULT_ALLOWED)).toBe(true);
    expect(charAllowed('□', DEFAULT_ALLOWED)).toBe(false);
    expect(charAllowed('\u0007', '\u0007')).toBe(false);
  });

  it('writes CSV with numbers as numbers', () => {
    const def = recipe();
    const csv = toCsv(def.columns, convertText(def, TEXT).rows);
    expect(csv.split('\r\n')[1]).toBe('Kas dan setara kas,4,1250300,980120');
  });

  it('builds a zip-based xlsx', () => {
    const bytes = buildXlsx([['A', 'B'], ['x', 1]], ['left', 'right']);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});

const INVOICE = 'Kepada {customer}\nInvoice {number} · {date}\n{qty} × {price} = {= qty * price}\nTerbilang: {words(qty * price)}\n{if status = "Paid"}Lunas{else}Belum lunas{end}';

describe('fill-in template', () => {
  it('finds fields in order, once each', () => {
    expect(templateFields(INVOICE)).toEqual([
      { name: 'customer', type: 'text' },
      { name: 'number', type: 'text' },
      { name: 'date', type: 'date' },
      { name: 'qty', type: 'number' },
      { name: 'price', type: 'number' },
      { name: 'status', type: 'choice' }
    ]);
  });

  it('renders values, calculations, branches and words', () => {
    const fields = syncFields(INVOICE, []);
    fields.find((f) => f.name === 'price')!.format = 'rupiah';
    expect(fields.find((f) => f.name === 'status')!.options).toEqual(['Paid']);
    const def: TemplateDef = { text: INVOICE, fields };
    const r = renderTemplate(def, { customer: 'PT Maju Jaya', number: 'INV-0412', date: '2026-12-08', qty: '12', price: '150000', status: 'Unpaid' });
    expect(r.text).toBe('Kepada PT Maju Jaya\nInvoice INV-0412 · 8 Desember 2026\n12 × Rp 150.000 = Rp 1.800.000\nTerbilang: satu juta delapan ratus ribu rupiah\nBelum lunas');
    expect(r.parts.filter((p) => p.calc).map((p) => p.text)).toEqual(['Rp 1.800.000']);
    expect(renderTemplate(def, { status: 'Paid' }).text.endsWith('Lunas')).toBe(true);
  });

  it('keeps unknown tags as text and nests ifs', () => {
    expect(parseTemplate('a {#x} b')).toEqual([{ t: 'text', v: 'a {#x} b' }]);
    const def: TemplateDef = { text: '{if a > 1}{if b = "y"}both{else}a{end}{else}none{end}', fields: syncFields('{if a > 1}{if b = "y"}x{end}{end}', []) };
    expect(renderTemplate(def, { a: '2', b: 'y' }).text).toBe('both');
    expect(renderTemplate(def, { a: '2', b: 'n' }).text).toBe('a');
    expect(renderTemplate(def, { a: '0' }).text).toBe('none');
  });

  it('evaluates arithmetic', () => {
    expect(evaluate('(2 + 3) * 4 - 10 / 2', () => 0)).toBe(15);
    expect(evaluate('x * 1,5', (n) => (n === 'x' ? 4 : 0))).toBe(6);
  });

  it('writes amounts in Indonesian words', () => {
    expect(terbilang(0)).toBe('nol');
    expect(terbilang(11)).toBe('sebelas');
    expect(terbilang(115)).toBe('seratus lima belas');
    expect(terbilang(1000)).toBe('seribu');
    expect(terbilang(1_800_000)).toBe('satu juta delapan ratus ribu');
    expect(terbilang(2_021_250)).toBe('dua juta dua puluh satu ribu dua ratus lima puluh');
    expect(terbilang(1_000_000_000)).toBe('satu miliar');
  });
});
