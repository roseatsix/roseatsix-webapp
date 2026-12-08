import { describe, expect, it } from 'vitest';
import { addsUp, parseReceipt, trailingAmount, type OcrLine } from './receipt';

const L = (text: string, confidence = 92): OcrLine => ({ text, confidence });

describe('receipt parsing', () => {
  it('reads amounts in IDR and decimal styles', () => {
    expect(trailingAmount('Telur 1 kg 29.000')).toMatchObject({ value: 29000, rest: 'Telur 1 kg' });
    expect(trailingAmount('Tissue Rp19,500')?.value).toBe(19500);
    expect(trailingAmount('DISKON -5.000')?.value).toBe(-5000);
    expect(trailingAmount('Coffee 3.50', 2)?.value).toBe(3.5);
    expect(trailingAmount('Indomie Goreng')).toBeNull();
  });

  it('parses a minimarket receipt: merchant, date, items with qty, total; flags unsure lines', () => {
    const d = parseReceipt([
      L('ALFAMART CIDENG'), L('Jl. Cideng Barat No. 12'), L('08.12.2026 12:40 KASIR: ANI'),
      L('Indomie Goreng 5x 3.200 16.000'), L('Susu UHT 1L 2x 18.500 37.000'), L('Telur 1 kg 29.000'),
      L('Sabun cair 22.500', 55), L('Roti tawar 16.800'), L('Tissue 19.500'),
      L('TOTAL 140.800'), L('TUNAI 150.000'), L('KEMBALI 9.200')
    ]);
    expect(d.merchant).toBe('Alfamart Cideng');
    expect(new Date(d.date!)).toEqual(new Date(2026, 11, 8, 12, 40));
    expect(d.items.map((i) => [i.name, i.qty, i.price, i.flagged])).toEqual([
      ['Indomie Goreng', 5, 16000, false], ['Susu UHT 1L', 2, 37000, false], ['Telur 1 kg', 1, 29000, false],
      ['Sabun cair', 1, 22500, true], ['Roti tawar', 1, 16800, false], ['Tissue', 1, 19500, false]
    ]);
    expect(d.total).toBe(140800);
    expect(addsUp(d)).toBe(true);
  });

  it('restaurant bill: price on the line under the name, tax, service, discount; flags bad maths', () => {
    const d = parseReceipt([
      L('Sate Pak Slamet'), L('Tgl 5 Des 2026'),
      L('Sate ayam'), L('2 x 24.000 48.000'), L('Sate kambing 3 x 25.000 70.000'),
      L('Subtotal 118.000'), L('PB1 10% 11.800'), L('Service 5% 5.900'), L('Diskon -10.000'), L('Grand Total 125.700')
    ]);
    expect(new Date(d.date!).getMonth()).toBe(11);
    expect(d.items.map((i) => [i.name, i.qty, i.price, i.flagged])).toEqual([['Sate ayam', 2, 48000, false], ['Sate kambing', 3, 70000, true]]);
    expect([d.tax, d.service, d.discount, d.total]).toEqual([11800, 5900, 10000, 125700]);
    expect(addsUp(d)).toBe(true);
  });

  it('ignores postcodes, phone numbers, ids and counts; fixes misread digits', () => {
    const d = parseReceipt([
      L('INDOMARET PURI INDAH'), L('PT INDOMARCO PRISMATAMA'), L('Jl. Puri Indah Raya Blok A1'), L('Jakarta Barat 11610'),
      L('Telp 021-58301234'), L('NPWP 01.337.994.6-092.000'), L('No. 2312-0045 Kasir: Dewi'), L('08/12/26 19:05'),
      L('10012345 POCARI SWEAT 500 12.500'), L('ROTI SARI ROTI 16.0O0', 80), L('SUSU UHT 2 x 9.000 18.000'), L('Telur ayam 1kg'),
      L('29.000'), L('l$#%& 4.000', 40), L('TOTAL ITEM 5'), L('T0TAL 75.500'), L('TUNAI 100.000'), L('KEMBALI 24.500'),
      L('Call 08123456789'), L('Layanan Konsumen 1500-280'), L('PPN 7.480')
    ]);
    expect(d.merchant).toBe('Indomaret Puri Indah');
    expect(new Date(d.date!)).toEqual(new Date(2026, 11, 8, 19, 5));
    expect(d.items.map((i) => [i.name, i.qty, i.price, i.flagged])).toEqual([
      ['Pocari Sweat 500', 1, 12500, false], ['Roti Sari Roti', 1, 16000, true], ['Susu Uht', 2, 18000, false], ['Telur ayam 1kg', 1, 29000, false]
    ]);
    expect(d.total).toBe(75500);
    expect(addsUp(d)).toBe(true);
  });

  it('uses the sum when no total is printed', () => {
    const d = parseReceipt([L('Warung'), L('Kopi 5.000'), L('Roti 7.000')]);
    expect([d.total, d.totalFound]).toEqual([12000, false]);
  });
});
