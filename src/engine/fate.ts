import type { EndingKind, GameState, ParamKey, Period, Rng, RiskKey } from './types';

type FateProbs = Record<'death' | 'assassination' | 'deposition' | 'fall', number>;

// その時代の史実の開始状態（startParams）で1倍。そこから50下がると4倍、50上がると0.25倍
const rel = (p: Period, key: ParamKey, x: number): number => 2 ** ((p.startParams[key] - x) / 25);

// 在位中の君主の年あたり死亡率（病死・戦死・事故などをまとめた概算。全時代共通）
const DEATH_BY_AGE: [number, number][] = [
  [15, 0.035],
  [30, 0.045],
  [40, 0.045],
  [50, 0.045],
  [60, 0.06],
  [70, 0.1],
  [Infinity, 0.18],
];

function baseDeath(age: number): number {
  return DEATH_BY_AGE.find(([limit]) => age < limit)![1];
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

// 植民地・属国は反乱を招く：×(1 + 0.15×数)、上限 ×2
export function holdingsRebellionMult(s: GameState): number {
  return Math.min(2, 1 + 0.15 * (s.holdings ?? 0));
}

// 危険を下げる効果を重ねても、掛け合わせた倍率は 0.3 より下がらない（上げる方は上限なし）
export const MIN_RISK_MULT = 0.3;

export function riskMult(s: GameState, key: RiskKey): number {
  let mult = 1;
  for (const r of s.risks) {
    if (r.key === key && r.untilReignYear >= s.reignYear) mult *= r.mult;
  }
  mult = Math.max(MIN_RISK_MULT, mult);
  return key === 'rebellion' ? mult * holdingsRebellionMult(s) : mult;
}

export function fateProbabilities(s: GameState, p: Period): FateProbs {
  const { health, court, popularity, military } = s.params;
  const child = s.age < 15 ? 1.5 : 1;
  const low = Math.min(popularity, military);
  const fallRaw =
    low < 20 ? p.annual.rebellion * ((20 - low) / 20) * 2 * riskMult(s, 'rebellion') : 0;
  return {
    death: clamp(baseDeath(s.age) * (p.mortality ?? 1) * rel(p, 'health', health), 0.001, 0.9),
    assassination: clamp(
      p.annual.assassination * rel(p, 'court', court) * riskMult(s, 'assassination'),
      0.001,
      0.9,
    ),
    deposition: clamp(
      p.annual.deposition * rel(p, 'court', court) * riskMult(s, 'deposition') * child,
      0.001,
      0.9,
    ),
    fall: clamp(fallRaw, 0, 0.9),
  };
}

export function rollFate(s: GameState, p: Period, rng: Rng): EndingKind | null {
  const f = fateProbabilities(s, p);
  if (rng.next() < f.fall) return 'fall';
  if (rng.next() < f.assassination) return 'assassinated';
  if (rng.next() < f.deposition) return 'deposed';
  // 50歳未満の死や健康を損ねての死は「天寿」とは呼ばない
  if (rng.next() < f.death) return s.params.health < 30 || s.age < 50 ? 'illness' : 'natural';
  return null;
}
