import QRCode from 'qrcode';
import { labelUrl } from '../../domain/inventory';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Prints a QR label (50 × 30 mm) through the browser's print dialog. The code is the label URL, so a
 * phone camera opens the item or place in the app.
 */
export async function printLabel(label: { id: string; title: string; sub: string }, _t?: (k: string) => string) {
  const svg = await QRCode.toString(labelUrl(location.origin, label.id), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(label.title)}</title><style>
@page { size: 50mm 30mm; margin: 0; }
html, body { margin: 0; }
body { font-family: 'Atkinson Hyperlegible Next', system-ui, sans-serif; }
.l { width: 50mm; height: 30mm; box-sizing: border-box; padding: 2.5mm; display: flex; gap: 2.5mm; align-items: center; }
.q { width: 25mm; height: 25mm; flex: none; } .q svg { width: 100%; height: 100%; }
.t { font-size: 10pt; font-weight: 800; line-height: 1.15; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
.s { font-size: 7pt; color: #555; margin-top: 1mm; }
</style></head><body><div class="l"><div class="q">${svg}</div><div><div class="t">${esc(label.title)}</div>${label.sub ? `<div class="s">${esc(label.sub)}</div>` : ''}</div></div></body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  await new Promise((r) => setTimeout(r, 250));
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}
