// Port of design/flowers.js: returns SVG path strings for blooms, plants and gardens.
import type { Flower } from './themes';

export interface BloomPaths {
  back: string;
  front: string;
  center: string;
}
export interface PlantPaths extends BloomPaths {
  stem: string;
  leaf: string;
  stroke: string;
}
export type PlantSpec = [xFraction: number, height: number, size: number, lean: number];

const r1 = (n: number) => Math.round(n * 10) / 10;

type PetalShape = 'round' | 'pointed' | 'notch';

export const petal = (cx: number, cy: number, a: number, L: number, W: number, shape: PetalShape) => {
  const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
  const P = (l: number, w: number) => r1(cx + dx * l + px * w) + ' ' + r1(cy + dy * l + py * w);
  if (shape === 'notch')
    return 'M' + P(0, 0) + 'C' + P(L * 0.35, W) + ' ' + P(L * 0.95, W * 0.85) + ' ' + P(L, W * 0.32) + 'L' + P(L * 0.84, 0) + 'L' + P(L, -W * 0.32) + 'C' + P(L * 0.95, -W * 0.85) + ' ' + P(L * 0.35, -W) + ' ' + P(0, 0) + 'Z';
  const k = shape === 'pointed' ? 0.5 : 0.75, m = shape === 'pointed' ? 0.8 : 1.02;
  return 'M' + P(0, 0) + 'C' + P(L * 0.35, W) + ' ' + P(L * m, W * k) + ' ' + P(L, 0) + 'C' + P(L * m, -W * k) + ' ' + P(L * 0.35, -W) + ' ' + P(0, 0) + 'Z';
};

const ring = (cx: number, cy: number, n: number, L: number, W: number, shape: PetalShape, off: number) => {
  let d = '';
  for (let i = 0; i < n; i++) d += petal(cx, cy, off + (i * 2 * Math.PI) / n, L, W, shape);
  return d;
};

export const dot = (x: number, y: number, r: number) =>
  'M' + r1(x - r) + ' ' + r1(y) + 'a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(2 * r) + ' 0a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(-2 * r) + ' 0Z';

export function bloom(type: Flower, cx: number, cy: number, s: number): BloomPaths {
  const o: BloomPaths = { back: '', front: '', center: '' };
  if (type === 'rose') { o.back = ring(cx, cy, 5, s, s * 0.78, 'round', -1.57); o.front = ring(cx, cy, 5, s * 0.62, s * 0.52, 'round', -0.94); o.center = dot(cx, cy, s * 0.3); }
  else if (type === 'sakura') { o.back = ring(cx, cy, 5, s, s * 0.62, 'notch', -1.57); o.center = dot(cx, cy, s * 0.16); }
  else if (type === 'lavender') { for (let i = 0; i < 8; i++) { const yy = cy + s * 0.9 - i * s * 0.34, r = s * 0.24 * (1 - i * 0.06); o.back += dot(cx - r * 0.45, yy, r); o.front += dot(cx + r * 0.45, yy - s * 0.12, r * 0.9); } }
  else if (type === 'sunflower') { o.back = ring(cx, cy, 16, s, s * 0.26, 'pointed', 0.2); o.front = ring(cx, cy, 16, s * 0.85, s * 0.24, 'pointed', 0); o.center = dot(cx, cy, s * 0.45); }
  else if (type === 'melati') { o.back = ring(cx, cy, 6, s, s * 0.42, 'pointed', -1.57); o.front = ring(cx, cy, 6, s * 0.6, s * 0.3, 'pointed', -1.05); o.center = dot(cx, cy, s * 0.13); }
  else if (type === 'lotus') { o.back = ring(cx, cy, 8, s, s * 0.4, 'pointed', -1.57); o.front = ring(cx, cy, 8, s * 0.66, s * 0.32, 'pointed', -1.18); o.center = dot(cx, cy, s * 0.2); }
  else if (type === 'none') { o.back = dot(cx, cy, s * 1.05); o.front = 'M' + r1(cx - 5) + ' ' + r1(cy + 0.5) + 'l1.6-1.6 2.4 2.4 4.8-4.8 1.6 1.6-6.4 6.4z'; }
  else { o.back = ring(cx, cy, 5, s, s * 0.95, 'round', -1.57); o.front = ring(cx, cy, 5, s * 0.5, s * 0.3, 'pointed', -1.57); o.center = dot(cx, cy, s * 0.12); }
  return o;
}

/** White-petal flowers (melati, moon) get an outline so they read on light/dark ground. */
export function petalStroke(type: Flower, dark: boolean, small = false) {
  if (type !== 'melati' && type !== 'moon') return 'none';
  if (small) return '#C9D3BF';
  return dark ? 'rgba(160,175,210,0.6)' : '#D6E0CC';
}

export function plant(type: Flower, x: number, ground: number, h: number, s: number, lean: number, dark: boolean): PlantPaths {
  const fx = x + lean, fy = ground - h, b = bloom(type, fx, fy, s);
  const mx = x + lean * 0.3, my = ground - h * 0.5;
  return {
    ...b,
    stem: 'M' + x + ' ' + ground + 'Q' + r1(x + lean * 0.1) + ' ' + r1(ground - h * 0.6) + ' ' + r1(fx) + ' ' + r1(fy + (type === 'lavender' ? s * 0.9 : 0)),
    leaf: petal(mx, my, lean > 0 ? -2.6 : -0.55, s * 0.9 + 6, s * 0.32 + 2, 'pointed'),
    stroke: petalStroke(type, dark)
  };
}

export function garden(type: Flower, w: number, ground: number, list: PlantSpec[], dark: boolean): PlantPaths[] {
  return type === 'none' ? [] : list.map((p) => plant(type, r1(p[0] * w), ground, p[1], p[2], p[3], dark));
}

/** Plant layout of the phone Today garden (design/mobile/Main). */
export const PHONE_GARDEN: PlantSpec[] = [[0.06, 58, 13, -4], [0.16, 86, 17, 6], [0.27, 50, 12, -3], [0.39, 92, 19, -6], [0.51, 64, 14, 5], [0.63, 98, 20, 4], [0.75, 72, 16, -5], [0.86, 90, 18, 3], [0.96, 48, 11, -2]];
/** Three-plant preview used on theme cards (Appearance). */
export const CARD_GARDEN: PlantSpec[] = [[0.2, 44, 11, -3], [0.5, 58, 14, 4], [0.8, 40, 10, -2]];
/** Desktop Today garden (design/desktop/Main), 1440 wide, ground at 200. */
export const DESKTOP_GARDEN: PlantSpec[] = [0.02, 0.06, 0.1, 0.15, 0.2, 0.26, 0.31, 0.37, 0.43, 0.48, 0.54, 0.6, 0.65, 0.71, 0.76, 0.82, 0.87, 0.92, 0.96, 0.99].map(
  (x, i) => [x, 50 + ((i * 37) % 60), 12 + ((i * 7) % 9), ((i % 3) - 1) * 5]
);
