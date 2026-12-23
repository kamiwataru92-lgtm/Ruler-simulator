import type { Dynasty, Region } from '../engine/types';
import partsData from './ruler-parts.json';

// 君主のドット絵。部品（服・頭・髪・ひげ・冠・杖）を下から順に重ねて作る。
// 部品は左半分だけ描き、右半分は鏡写しにする（杖だけは片側に置く）。
// 服装を増やすときは ruler-parts.json の costumes に足す
interface Costume {
  hair: string; // hair の色の名前
  beard: string; // beards の名前
  palette: Record<string, string>;
  hat: string[];
  hatY: number; // 頭の上端から見た冠の位置
  robe: string[]; // 18行
  locks?: string[]; // 冠の下から肩にかかる髪
}
interface Parts {
  skin: Record<string, string>;
  hair: Record<string, string>;
  head: string[];
  staff: string[];
  beards: Record<string, string[]>;
  costumes: Record<string, Costume>;
}
const PARTS = partsData as unknown as Parts;

export const AGE_STAGES = ['child', 'youth', 'adult', 'middle', 'elder'] as const;
export type AgeStage = (typeof AGE_STAGES)[number];
export const COSTUMES = Object.keys(PARTS.costumes);

export const SPRITE_W = 32;
export const SPRITE_H = 38;
const HALF = 14; // 部品の半分の幅
const PART_X = 2; // 左右の余白。縁取りと、老年で頭がずれる分
const HEAD_H = 10;
const OUTLINE = '#1a1210';

// 年齢ごとの体つき。服の行と列を間引いて背丈と幅を変える
interface Build {
  dropRows: number[];
  dropCols: number[];
  headDx: number;
  headDy: number; // 頭を肩に沈める量
  hatDy: number;
}
const ADULT: Build = { dropRows: [], dropCols: [], headDx: 0, headDy: 0, hatDy: 0 };
const BUILDS: Record<AgeStage, Build> = {
  // 冠が大きすぎて、目のすぐ上までずり落ちる
  child: { dropRows: [2, 4, 6, 7, 11, 12, 13, 14], dropCols: [7, 8], headDx: 0, headDy: 0, hatDy: 2 },
  youth: { dropRows: [5, 12, 14], dropCols: [7], headDx: 0, headDy: 0, hatDy: 0 },
  adult: ADULT,
  middle: ADULT,
  // 背が丸まり、頭が前に落ちる
  elder: { dropRows: [6, 13], dropCols: [], headDx: 1, headDy: 1, hatDy: 0 },
};

export function ageStage(age: number): AgeStage {
  if (age < 10) return 'child';
  if (age < 18) return 'youth';
  if (age < 40) return 'adult';
  if (age < 60) return 'middle';
  return 'elder';
}

const BY_DYNASTY: Record<string, string> = {
  tang: 'china-tang',
  song: 'china-song',
  ming: 'china-ming',
  rome: 'rome',
  netherlands: 'dutch',
};
const BY_REGION: Record<Exclude<Region, 'west'>, string> = {
  china: 'china-early',
  korea: 'korea',
  japan: 'japan',
};
const WEST_MODERN_FROM = 1500;

export function costumeOf(d: Pick<Dynasty, 'id' | 'region'>, year: number): string {
  if (BY_DYNASTY[d.id]) return BY_DYNASTY[d.id];
  if (d.region === 'west') return year >= WEST_MODERN_FROM ? 'west-modern' : 'west-medieval';
  return BY_REGION[d.region];
}

type Pixels = (string | null)[][];

// 部品の左半分と、その鏡写しを置く
function stamp(out: Pixels, half: string[], x: number, y: number, palette: Record<string, string>): void {
  half.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const color = palette[ch];
      const line = out[y + r];
      if (!color || !line) return;
      for (const px of [x + c, x + 2 * HALF - 1 - c]) {
        if (px >= 0 && px < SPRITE_W) line[px] = color;
      }
    });
  });
}

// 透明なマスのうち、絵に上下左右で接するところを暗い色で縁取る
function outline(src: Pixels): Pixels {
  const filled = (x: number, y: number) => Boolean(src[y]?.[x]);
  return src.map((row, y) =>
    row.map((p, x) =>
      p ?? (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1) ? OUTLINE : null),
    ),
  );
}

export function rulerPixels(costume: string, stage: AgeStage): Pixels {
  const c = PARTS.costumes[costume];
  const b = BUILDS[stage];
  const hairColor = PARTS.hair[stage === 'elder' ? 'white' : c.hair];
  const palette = { ...PARTS.skin, ...c.palette, H: hairColor };
  const headPalette = { ...PARTS.skin, H: hairColor };
  const out: Pixels = Array.from({ length: SPRITE_H }, () => Array<string | null>(SPRITE_W).fill(null));

  const robe = c.robe
    .filter((_, i) => !b.dropRows.includes(i))
    .map((row) => '.'.repeat(b.dropCols.length) + [...row].filter((_, i) => !b.dropCols.includes(i)).join(''));
  const robeY = SPRITE_H - robe.length;
  const headX = PART_X + b.headDx;
  const headY = robeY - HEAD_H + b.headDy;

  stamp(out, robe, PART_X, robeY, palette);
  stamp(out, PARTS.head, headX, headY, headPalette);
  if (c.locks) stamp(out, c.locks, headX, headY + 3, headPalette);
  if (stage === 'middle' || stage === 'elder') stamp(out, PARTS.beards[c.beard], headX, headY + 6, headPalette);
  stamp(out, c.hat, headX, headY + c.hatY + b.hatDy, palette);
  if (stage === 'elder') {
    PARTS.staff.forEach((row, r) => {
      [...row].forEach((ch, x) => {
        if (ch !== '.') out[SPRITE_H - PARTS.staff.length + r][x + PART_X] = ch === 'Y' ? '#c98f4a' : '#8a5a2a';
      });
    });
  }
  return outline(out);
}
