// Renders the app icon (design/icon/poppy-the-cat-app-icon.svg) to public/.
// Run: node --experimental-strip-types scripts/build-icons.ts
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const src = readFileSync('design/icon/poppy-the-cat-app-icon.svg', 'utf8');
writeFileSync('public/icon.svg', src);

// iOS and maskable icons are masked by the OS: full square, no rounded clip or outline.
const square = Buffer.from(
  src
    .replace(/<clipPath id="aic">[\s\S]*?<\/clipPath>/, '')
    .replace(' clip-path="url(#aic)"', '')
    .replace(/<rect x="\.75"[^>]*\/>/, '')
);
for (const [name, size] of [['apple-touch-icon.png', 180], ['pwa-192.png', 192], ['pwa-512.png', 512]] as const) {
  await sharp(square, { density: 600 }).resize(size, size).png().toFile(`public/${name}`);
}
console.log('icons written');
