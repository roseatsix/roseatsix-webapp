// Port of design/mascot.js: the garden buddy's face paths and per-mood animation.
import type { CSSProperties } from 'react';
import { dot } from './flowers';

export type Species = 'bee' | 'ladybug' | 'sprout';
export type BuddyChoice = Species | 'none';
export type Mood = 'happy' | 'cheer' | 'love' | 'wink' | 'surprised' | 'worried' | 'focused' | 'sleep';

export const SPECIES: Species[] = ['bee', 'ladybug', 'sprout'];

const M: Record<Species, { fy: number; sp: number; er: number; my: number; bx: number; by: number; sclera: boolean }> = {
  bee: { fy: 67, sp: 11, er: 5, my: 75, bx: 19, by: 75, sclera: false },
  ladybug: { fy: 39, sp: 8.5, er: 3.4, my: 51, bx: 14, by: 46, sclera: true },
  sprout: { fy: 70, sp: 11, er: 5, my: 79, bx: 18, by: 78, sclera: false }
};

export interface MascotParts {
  scale: string;
  sleep: boolean;
  eyes: string;
  shine: string;
  sclera: string;
  lids: string;
  mouth: string;
  blush: string;
  brows: string;
  deco: string;
  decoFill: string;
  eyeColor: string;
  mouthFill: string;
  line: string;
  blushColor: string;
  motion: CSSProperties;
  decoStyle: CSSProperties;
  mouthStyle: CSSProperties;
  blinkStyle: CSSProperties;
}

const fillBox = (animation: string): CSSProperties =>
  animation === 'none' ? {} : { transformBox: 'fill-box', transformOrigin: 'center', animation };

export function mascot(species: Species, mood: Mood, blushColor: string): MascotParts {
  const s = M[species];
  const cx = 60, fy = s.fy, my = s.my;
  const ex1 = cx - s.sp, ex2 = cx + s.sp;
  const sleep = mood === 'sleep', cheer = mood === 'cheer', love = mood === 'love', wow = mood === 'surprised',
    worried = mood === 'worried', wink = mood === 'wink', focus = mood === 'focused';
  const er = s.er * (wow ? 1.15 : focus ? 0.9 : 1);
  const heart = (x: number, y: number, r: number) =>
    'M' + x + ' ' + (y + r * 0.9) + 'C' + (x - r * 1.6) + ' ' + (y - r * 0.2) + ' ' + (x - r * 0.9) + ' ' + (y - r * 1.4) + ' ' + x + ' ' + (y - r * 0.5) +
    'C' + (x + r * 0.9) + ' ' + (y - r * 1.4) + ' ' + (x + r * 1.6) + ' ' + (y - r * 0.2) + ' ' + x + ' ' + (y + r * 0.9) + 'Z';
  const closed = (x: number) => 'M' + (x - 4) + ' ' + fy + 'Q' + x + ' ' + (fy + 3.5) + ' ' + (x + 4) + ' ' + fy;
  const arch = (x: number) => 'M' + (x - 4) + ' ' + (fy + 1.5) + 'Q' + x + ' ' + (fy - 3.5) + ' ' + (x + 4) + ' ' + (fy + 1.5);
  const openL = !(sleep || love || wink), openR = !(sleep || love);
  const eyes = love ? heart(ex1, fy, er * 1.25) + heart(ex2, fy, er * 1.25) : (openL ? dot(ex1, fy, er) : '') + (openR ? dot(ex2, fy, er) : '');
  const shine =
    (openL ? dot(ex1 + er * 0.35, fy - er * 0.4, er * 0.34) : '') +
    (openR && !love ? dot(ex2 + er * 0.35, fy - er * 0.4, er * 0.34) : '') +
    (love ? dot(ex1 - er * 0.4, fy - er * 0.45, er * 0.28) + dot(ex2 - er * 0.4, fy - er * 0.45, er * 0.28) : '');
  const sclera = s.sclera && !love ? (openL ? dot(ex1, fy, er * 1.7) : '') + (openR ? dot(ex2, fy, er * 1.7) : '') : '';
  const lids = sleep ? closed(ex1) + closed(ex2) : wink ? arch(ex1) : '';
  const by0 = fy - er - 4;
  const brows = wow
    ? 'M' + (ex1 - 4) + ' ' + (by0 - 1) + 'Q' + ex1 + ' ' + (by0 - 4) + ' ' + (ex1 + 4) + ' ' + (by0 - 1) + 'M' + (ex2 - 4) + ' ' + (by0 - 1) + 'Q' + ex2 + ' ' + (by0 - 4) + ' ' + (ex2 + 4) + ' ' + (by0 - 1)
    : worried
      ? 'M' + (ex1 - 4) + ' ' + (by0 + 1) + 'L' + (ex1 + 4) + ' ' + (by0 - 2) + 'M' + (ex2 + 4) + ' ' + (by0 + 1) + 'L' + (ex2 - 4) + ' ' + (by0 - 2)
      : focus
        ? 'M' + (ex1 - 4) + ' ' + (by0 - 2) + 'L' + (ex1 + 4) + ' ' + (by0 + 1) + 'M' + (ex2 + 4) + ' ' + (by0 - 2) + 'L' + (ex2 - 4) + ' ' + (by0 + 1)
        : '';
  const mouth =
    cheer || wink ? 'M' + (cx - 7) + ' ' + (my - 1) + 'Q' + cx + ' ' + (my + 12) + ' ' + (cx + 7) + ' ' + (my - 1) + 'Z'
    : wow ? 'M' + (cx - 3.2) + ' ' + (my + 2) + 'a3.2 4 0 1 0 6.4 0a3.2 4 0 1 0 -6.4 0Z'
    : worried ? 'M' + (cx - 5) + ' ' + (my + 3) + 'Q' + (cx - 2.5) + ' ' + (my + 0.5) + ' ' + cx + ' ' + (my + 2) + 'Q' + (cx + 2.5) + ' ' + (my + 3.5) + ' ' + (cx + 5) + ' ' + (my + 1)
    : focus ? 'M' + (cx - 4) + ' ' + (my + 2) + 'H' + (cx + 4)
    : sleep ? 'M' + (cx - 3) + ' ' + (my + 1) + 'Q' + cx + ' ' + (my + 3) + ' ' + (cx + 3) + ' ' + (my + 1)
    : love ? 'M' + (cx - 7) + ' ' + my + 'Q' + cx + ' ' + (my + 8) + ' ' + (cx + 7) + ' ' + my
    : 'M' + (cx - 6) + ' ' + my + 'Q' + cx + ' ' + (my + 6) + ' ' + (cx + 6) + ' ' + my;
  const filled = cheer || wink || wow;
  const blush = 'M' + (cx - s.bx - 5) + ' ' + s.by + 'a5 3 0 1 0 10 0a5 3 0 1 0 -10 0ZM' + (cx + s.bx - 5) + ' ' + s.by + 'a5 3 0 1 0 10 0a5 3 0 1 0 -10 0Z';
  const deco = worried
    ? 'M' + (ex2 + 13) + ' ' + (fy - 9) + 'C' + (ex2 + 9) + ' ' + (fy - 3) + ' ' + (ex2 + 10) + ' ' + (fy + 1) + ' ' + (ex2 + 13) + ' ' + (fy + 1) + 'C' + (ex2 + 16) + ' ' + (fy + 1) + ' ' + (ex2 + 17) + ' ' + (fy - 3) + ' ' + (ex2 + 13) + ' ' + (fy - 9) + 'Z'
    : love ? heart(cx + s.bx + 8, fy - er - 8, 3) : '';
  return {
    scale: species === 'ladybug' ? 'translate(60 106) scale(0.74) translate(-60 -106)' : species === 'sprout' ? 'translate(60 107) scale(0.8) translate(-60 -107)' : 'translate(0 0)',
    sleep,
    eyes, shine, sclera, lids, mouth, blush, brows, deco,
    decoFill: worried ? '#8FD0F2' : '#E63946',
    eyeColor: love ? '#E63946' : '#2E2430',
    mouthFill: filled ? (species === 'ladybug' ? '#FF7A93' : '#7A2E3A') : 'none',
    line: species === 'ladybug' ? '#FF9AAE' : '#2E2430',
    blushColor: species === 'ladybug' ? '#FF7A93' : blushColor,
    motion: love
      ? { transformOrigin: '60px 104px', animation: 'swoon 2.2s ease-in-out infinite' }
      : cheer ? { transformOrigin: '60px 100px', animation: 'cheer 0.9s ease-in-out infinite' }
      : sleep ? { animation: 'hover 5s ease-in-out infinite' }
      : { animation: 'hover 3s ease-in-out infinite' },
    decoStyle: fillBox(love ? 'hFloat 2s ease-out infinite' : worried ? 'drip 1.8s ease-in infinite' : 'none'),
    mouthStyle: fillBox(
      cheer || wink ? 'mTalk 0.45s ease-in-out infinite'
      : wow ? 'mO 1.2s ease-in-out infinite'
      : worried ? 'mWobble 1.1s ease-in-out infinite'
      : love ? 'mSmile 1.4s ease-in-out infinite'
      : sleep ? 'mO 5s ease-in-out infinite'
      : focus ? 'none'
      : 'mSmile 3.2s ease-in-out infinite'
    ),
    blinkStyle: sleep || love || wink ? {} : { transformOrigin: `60px ${fy}px`, animation: 'blink 4.5s ease-in-out infinite' }
  };
}
