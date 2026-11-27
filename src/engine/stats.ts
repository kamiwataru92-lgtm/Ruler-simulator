import type { GameState, Period } from './types';

// 節目の年に、その時代の統計を淡々と1文で返す。該当しなければ null。
export function milestoneStat(s: GameState, p: Period): string | null {
  if (s.reignYear === 5) return `この時代、在位5年を迎えられた君主は${p.stats.survive5}%。`;
  if (s.reignYear === 10) return `この時代、在位10年を迎えられた君主は${p.stats.survive10}%。`;
  if (s.reignYear === Math.floor(p.avgReign) + 1) {
    return `この時代の君主の平均在位は${p.avgReign}年。あなたはそれを超えた。`;
  }
  return null;
}
