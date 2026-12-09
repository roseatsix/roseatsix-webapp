// Renders the Android launcher icons, splash, notification icon and shortcut icons into android/app/src/main/res.
// Run: node --experimental-strip-types scripts/build-android-res.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 } as const;
const BG = '#FBF0EE';
const ACC = '#C9566B';
const SOFT = '#F6DCE0';
/** Launcher shortcuts: id (also in res/xml/shortcuts.xml) and the Lucide icon of the quick-capture menu. */
const SHORTCUTS: [string, string][] = [['journal', 'pen-line'], ['task', 'circle-check'], ['expense', 'banknote'], ['scan', 'scan-barcode'], ['receipt', 'receipt']];

const src = readFileSync('design/icon/poppy-the-cat-app-icon.svg', 'utf8');
const inner = src.replace(/^[\s\S]*?<g clip-path="url\(#aic\)">/, '').replace(/<\/g><rect x="\.75"[\s\S]*$/, '');
const defs = src.match(/<defs>[\s\S]*?<\/defs>/)![0].replace(/<clipPath[\s\S]*?<\/clipPath>/, '');
const svg = (body: string, extraDefs = '') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100">${defs.replace('</defs>', `${extraDefs}</defs>`)}${body}</svg>`);

// Legacy icons: the rounded square as drawn, and a circle.
const rounded = Buffer.from(src);
const round = svg(`<clipPath id="rc"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#rc)">${inner}</g>`);

// Adaptive icon: the art at 72 of 108 dp (the safe zone), sky and hills carried out to the edges.
const wideArt = inner
  .replace('<rect width="100" height="100" fill="url(#ais)"/>', '<rect x="-30" y="-30" width="160" height="160" fill="url(#ais)"/>')
  .replace('M0 64 C22 52 42 64 60 57 S88 54 100 60 V100 H0Z', 'M-30 64 L0 64 C22 52 42 64 60 57 S88 54 100 60 L130 60 V130 H-30Z')
  .replace('M0 88 C26 82 50 90 76 85 S94 86 100 85 V100 H0Z', 'M-30 88 L0 88 C26 82 50 90 76 85 S94 86 100 85 L130 85 V130 H-30Z');
const adaptive = Buffer.from(
  svg(`<g transform="translate(16.667 16.667) scale(.66667)">${wideArt}</g>`)
    .toString()
    .replace('<linearGradient id="ais" x1="0" y1="0" x2="0" y2="1">', '<linearGradient id="ais" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">')
);

/** A Lucide icon as SVG markup (24 x 24, stroke 2), from lucide-react's icon data. */
async function lucide(name: string, color: string, stroke = 2): Promise<string> {
  const mod = (await import(`../node_modules/lucide-react/dist/esm/icons/${name}.mjs`)) as { __iconData: { node: [string, Record<string, string>][] } };
  const els = mod.__iconData.node.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<g fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${els}</g>`;
}

const png = (buf: Buffer, size: number, out: string) => sharp(buf, { density: 600 }).resize(Math.round(size), Math.round(size)).png().toFile(out);

for (const [d, k] of Object.entries(DENSITIES)) {
  mkdirSync(`${RES}/mipmap-${d}`, { recursive: true });
  mkdirSync(`${RES}/drawable-${d}`, { recursive: true });
  await png(rounded, 48 * k, `${RES}/mipmap-${d}/ic_launcher.png`);
  await png(round, 48 * k, `${RES}/mipmap-${d}/ic_launcher_round.png`);
  await png(adaptive, 108 * k, `${RES}/mipmap-${d}/ic_launcher_foreground.png`);

  // Status bar icon: white on transparent (Android tints it).
  const stat = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${await lucide('cat', '#FFFFFF')}</svg>`);
  await png(stat, 24 * k, `${RES}/drawable-${d}/ic_stat_poppy.png`);

  // Launcher shortcuts (long-press the icon): the quick-capture icons on a soft circle.
  for (const [id, icon] of SHORTCUTS) {
    const s = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${SOFT}"/><g transform="translate(12 12)">${await lucide(icon, ACC)}</g></svg>`);
    await png(s, 48 * k, `${RES}/drawable-${d}/ic_sc_${id}.png`);
  }
}

// Splash: the page colour with the icon in the middle.
for (const orient of ['port', 'land'] as const) {
  for (const [d, k] of Object.entries(DENSITIES)) {
    const [w, h] = orient === 'port' ? [320 * k, 480 * k] : [480 * k, 320 * k];
    const icon = await sharp(rounded, { density: 600 }).resize(Math.round(96 * k)).png().toBuffer();
    mkdirSync(`${RES}/drawable-${orient}-${d}`, { recursive: true });
    await sharp({ create: { width: Math.round(w), height: Math.round(h), channels: 4, background: BG } })
      .composite([{ input: icon, gravity: 'center' }])
      .png()
      .toFile(`${RES}/drawable-${orient}-${d}/splash.png`);
  }
}
const icon = await sharp(rounded, { density: 600 }).resize(288).png().toBuffer();
await sharp({ create: { width: 960, height: 960, channels: 4, background: BG } }).composite([{ input: icon, gravity: 'center' }]).png().toFile(`${RES}/drawable/splash.png`);

writeFileSync(`${RES}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
console.log('android resources written');

