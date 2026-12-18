import sittingSvg from '../../design/cat/cat-sitting.svg?raw';
import sleepingSvg from '../../design/cat/cat-sleeping.svg?raw';

export type CatPose = 'sitting' | 'sleeping';

/** The inner drawing of a design/cat SVG (sitting 832 x 1040, sleeping 1280 x 720 units); title and ids dropped so copies don't clash. */
const inner = (svg: string) =>
  svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/<g id="tail">/, '<g class="cat-tail">')
    .replace(/\sid="[^"]*"/g, '');

export const CAT_ART: Record<CatPose, string> = { sitting: inner(sittingSvg), sleeping: inner(sleepingSvg) };

/**
 * Where the cat sits in the garden (art units): scale, and the x of its left edge and y of its
 * base. It sits in front of the flowers with its feet in the front hill's grass. Themes with a
 * tree on the right (Sakura, Wisteria) put it on the left.
 */
const BOX: Record<CatPose, { left: number; bottom: number; scale: number }> = {
  sitting: { left: 36, bottom: 1000, scale: 0.23 },
  sleeping: { left: 268, bottom: 716, scale: 0.24 }
};
const TREE_THEMES = ['sakura', 'wisteria'];

export function catTransform(pose: CatPose, theme: string, wide: boolean): string {
  const b = BOX[pose];
  const leftSide = TREE_THEMES.includes(theme);
  const x = wide ? (leftSide ? -40 : 1230) : leftSide ? 250 : 840;
  const y = pose === 'sitting' ? 668 : 650;
  return `translate(${x - b.left * b.scale} ${y - b.bottom * b.scale}) scale(${b.scale})`;
}
