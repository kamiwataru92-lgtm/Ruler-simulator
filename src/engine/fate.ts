import type { EndingKind, GameState, Period, Rng, RiskKey } from './types';

type FateProbs = Record<'death' | 'assassination' | 'deposition' | 'fall', number>;

// 0で4倍、50で1倍、100で0.25倍
const m = (x: number): number => 2 ** ((50 - x) / 25);

function baseDeath(age: number): number {
  if (age < 15) return 0.02;
  if (age < 40) return 0.015;
  if (age < 60) return 0.03;
  if (age < 70) return 0.06;
  return 0.12;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export function riskMult(s: GameState, key: RiskKey): number {
  let mult = 1;
  for (const r of s.risks) {
    if (r.key === key && r.untilReignYear >= s.reignYear) mult *= r.mult;
  }
  return mult;
}

export function fateProbabilities(s: GameState, p: Period): FateProbs {
  const { health, court, popularity, military } = s.params;
  const child = s.age < 15 ? 1.5 : 1;
  const low = Math.min(popularity, military);
  const fallRaw =
    low < 20 ? p.annual.rebellion * ((20 - low) / 20) * 2 * riskMult(s, 'rebellion') : 0;
  return {
    death: clamp(baseDeath(s.age) * m(health), 0.001, 0.9),
    assassination: clamp(
      p.annual.assassination * m(court) * riskMult(s, 'assassination'),
      0.001,
      0.9,
    ),
    deposition: clamp(
      p.annual.deposition * m(court) * riskMult(s, 'deposition') * child,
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
  if (rng.next() < f.death) return s.params.health < 30 ? 'illness' : 'natural';
  return null;
}
