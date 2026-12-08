import type { ShareSnapshot } from '../../domain/share';

export interface ImageLabels {
  date: string;
  total: string;
  settle: string;
  shares: string;
  paid: string;
  paidBy: (name: string) => string;
  pays: (from: string, to: string) => string;
  tax: string;
  service: string;
  discount: string;
  nobody: string;
}

const W = 1080;
const PAD = 64;
const FONT = "'Atkinson Hyperlegible Next', system-ui, sans-serif";

/** A PNG summary of a split for sharing as a photo, drawn in the current theme. */
export async function renderSplitImage(s: ShareSnapshot, l: ImageLabels, money: (n: number) => string, num: (n: number) => string): Promise<Blob> {
  await document.fonts?.ready;
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const c = { bg: v('--bg', '#FBF0EE'), card: v('--card', '#FFFFFF'), ink: v('--ink', '#2B1A1F'), mut: v('--mut', '#7A6468'), acc: v('--acc', '#C8335A'), ok: v('--ok', '#2F8F5B'), ln: v('--ln', '#EADCDC') };

  // Rows: [kind, ...] laid out top to bottom; height measured first.
  type Row = { h: number; draw: (g: CanvasRenderingContext2D, y: number) => void };
  const rows: Row[] = [];
  const text = (g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, weight: number, colour: string, align: CanvasTextAlign = 'left', max?: number) => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = colour;
    g.textAlign = align;
    let out = t;
    if (max) while (out.length > 1 && g.measureText(out).width > max) out = out.slice(0, -2) + '…';
    g.fillText(out, x, y);
  };
  const card = (inner: Row[]) => {
    const h = inner.reduce((a, r) => a + r.h, 0) + 24;
    rows.push({ h: h + 20, draw: (g, y) => {
      g.fillStyle = c.card;
      g.beginPath();
      g.roundRect(PAD, y, W - PAD * 2, h, 36);
      g.fill();
      let yy = y + 12;
      inner.forEach((r, i) => {
        r.draw(g, yy);
        yy += r.h;
        if (i < inner.length - 1) { g.fillStyle = c.ln; g.fillRect(PAD + 32, yy - 1, W - PAD * 2 - 64, 2); }
      });
    } });
  };
  const line = (left: string, right: string, opts: { sub?: string; rightColour?: string; leftColour?: string } = {}): Row => ({
    h: opts.sub ? 104 : 84,
    draw: (g, y) => {
      const mid = y + (opts.sub ? 46 : 54);
      text(g, left, PAD + 32, mid, 34, 700, opts.leftColour ?? c.ink, 'left', 560);
      if (opts.sub) text(g, opts.sub, PAD + 32, mid + 40, 26, 500, c.mut, 'left', 620);
      text(g, right, W - PAD - 32, mid, 34, 800, opts.rightColour ?? c.ink, 'right');
    }
  });
  const heading = (t: string, sub?: string) => rows.push({ h: 96, draw: (g, y) => {
    text(g, t, PAD, y + 70, 40, 800, c.ink, 'left', 620);
    if (sub) text(g, sub, W - PAD, y + 70, 28, 700, c.mut, 'right', 380);
  } });

  rows.push({ h: 250, draw: (g, y) => {
    text(g, l.date, PAD, y + 80, 30, 700, c.mut);
    text(g, s.title, PAD, y + 140, 52, 800, c.ink, 'left', W - PAD * 2);
    text(g, money(s.total), PAD, y + 226, 84, 800, c.ink);
  } });
  if (s.transfers.length) {
    heading(l.settle);
    card(s.transfers.map((x) => line(l.pays(x.from, x.to), money(x.amount), x.paid ? { sub: l.paid, rightColour: c.ok } : {})));
  }
  heading(l.shares);
  card(s.people.map((p) => line(p.name, money(p.amount))));
  for (const shop of s.shops) {
    heading(shop.name || l.total, l.paidBy(shop.paidBy));
    const extra: Row[] = [];
    if (shop.tax) extra.push(line(l.tax, num(Math.round(shop.tax)), { leftColour: c.mut }));
    if (shop.service) extra.push(line(l.service, num(Math.round(shop.service)), { leftColour: c.mut }));
    if (shop.discount) extra.push(line(l.discount, num(-shop.discount), { leftColour: c.mut }));
    card([...shop.items.map((i) => line(i.qty > 1 ? `${i.name} × ${i.qty}` : i.name, num(i.price), { sub: i.people.join(', ') || l.nobody })), ...extra]);
  }

  const H = rows.reduce((a, r) => a + r.h, 0) + PAD;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = c.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = c.acc;
  g.fillRect(0, 0, W, 14);
  let y = 0;
  for (const r of rows) {
    r.draw(g, y);
    y += r.h;
  }
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/png'));
}
