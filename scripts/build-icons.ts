// Renders the Rose app icon (one bloom over two hills, design/mobile/Icon) to public/.
// Run: node --experimental-strip-types scripts/build-icons.ts
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import tokens from '../design/tokens.json' with { type: 'json' };
import { plant } from '../src/theme/flowers.ts';

const c = tokens.themes.Rose.colors;
const p = plant('rose', 60, 100, 46, 22, 0, false);

function svg(rounded: boolean) {
  const clip = rounded ? '<clipPath id="r"><rect width="120" height="120" rx="27"/></clipPath>' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${clip}</defs><g${rounded ? ' clip-path="url(#r)"' : ''}>
<rect width="120" height="120" fill="${c.bg}"/><rect width="120" height="70" fill="${c.sky}"/>
<path d="M0 92 Q30 80 60 88 T120 84 V120 H0Z" fill="${c.grass1}"/>
<path d="${p.stem}" fill="none" stroke="${c.leaf}" stroke-width="4" stroke-linecap="round"/>
<path d="${p.leaf}" fill="${c.leaf}"/><path d="${p.back}" fill="${c.p2}"/><path d="${p.front}" fill="${c.p1}"/><path d="${p.center}" fill="${c.center}"/>
<path d="M0 104 Q36 96 64 103 T120 100 V120 H0Z" fill="${c.grass2}"/></g></svg>`;
}

writeFileSync('public/icon.svg', svg(true));
const square = Buffer.from(svg(false)); // iOS and maskable icons are masked by the OS
for (const [name, size] of [['apple-touch-icon.png', 180], ['pwa-192.png', 192], ['pwa-512.png', 512]] as const) {
  await sharp(square, { density: 600 }).resize(size, size).png().toFile(`public/${name}`);
}
console.log('icons written');
