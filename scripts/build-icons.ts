// Builds the app icon (design/icon/poppy-the-cat-app-icon.svg) and renders it to public/.
// The art is design/cat/poppy-the-cat-icon-art.svg (foliage and poppies) with its cat swapped for
// design/cat/cat-sitting.svg, on the icon's sky and hills.
// Run: node --experimental-strip-types scripts/build-icons.ts
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const inner = (svg: string) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*<title>[\s\S]*?<\/title>/, '');
const ids = (svg: string) => svg.replace(/\sid="[^"]*"/g, '');

const art = inner(readFileSync('design/cat/poppy-the-cat-icon-art.svg', 'utf8'));
const cat = inner(readFileSync('design/cat/cat-sitting.svg', 'utf8'));

// The sitting cat (832 x 1040) where the icon art's cat was (960 x 960): centred on x 480
// (its eyes are centred on x 384), ear tips at the same height, base behind the poppies.
const CAT_SCALE = 0.8;
const catAt = `<g transform="translate(${480 - 384 * CAT_SCALE} ${870 - 1026 * CAT_SCALE}) scale(${CAT_SCALE})">${cat}</g>`;
const body = ids(art.replace(/<g id="cat">[\s\S]*?<\/g>\s*(?=<g id="foliage")/, `${catAt}\n  `));

// The 960 art in the 100 x 100 icon: sky, back hill, art, front hill; rounded square with a hairline.
const ART = 'translate(5 6) scale(.094)';
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100" role="img" aria-label="Poppy the Cat">' +
  '<defs><linearGradient id="ais" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D6E9F5"/><stop offset="1" stop-color="#FCF7F0"/></linearGradient>' +
  '<clipPath id="aic"><rect width="100" height="100" rx="24"/></clipPath></defs>' +
  '<g clip-path="url(#aic)"><rect width="100" height="100" fill="url(#ais)"/>' +
  '<path d="M0 64 C22 52 42 64 60 57 S88 54 100 60 V100 H0Z" fill="#C9E6B8"/>' +
  '<path d="M0 86 C26 80 50 88 76 83 S94 84 100 83 V100 H0Z" fill="#9BD07F"/>' +
  `<g transform="${ART}">${body}</g></g>` +
  '<rect x=".75" y=".75" width="98.5" height="98.5" rx="23.5" fill="none" stroke="rgba(58,26,20,.12)" stroke-width="1.5"/></svg>\n';
writeFileSync('design/icon/poppy-the-cat-app-icon.svg', icon);
writeFileSync('public/icon.svg', icon);

// iOS and maskable icons are masked by the OS: full square, no rounded clip or outline.
const square = Buffer.from(
  icon
    .replace(/<clipPath id="aic">[\s\S]*?<\/clipPath>/, '')
    .replace(' clip-path="url(#aic)"', '')
    .replace(/<rect x="\.75"[^>]*\/>/, '')
);
for (const [name, size] of [['apple-touch-icon.png', 180], ['pwa-192.png', 192], ['pwa-512.png', 512]] as const) {
  await sharp(square, { density: 600 }).resize(size, size).png().toFile(`public/${name}`);
}
console.log('icons written');
