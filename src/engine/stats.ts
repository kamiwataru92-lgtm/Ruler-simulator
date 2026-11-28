import type { GameState, Period } from './types';

// 在位年数（即位の年から経過した年数）。結果画面・シェア・統計との比較はすべてこれを使う。
// reignYear は「在位N年目」（即位の年が1年目）なので、在位年数は reignYear - 1 と同じになる。
export function reignLength(s: GameState): number {
  return (s.ending?.year ?? s.year) - s.accession.year;
}

// 節目の年に、その時代の統計を淡々と返す。重なった節目はまとめて返す。該当しなければ null。
export function milestoneStat(s: GameState, p: Period): string | null {
  const elapsed = reignLength(s);
  const lines: string[] = [];
  if (elapsed === 5) lines.push(`この時代、在位5年を迎えられた君主は${p.stats.survive5}%。`);
  if (elapsed === 10) lines.push(`この時代、在位10年を迎えられた君主は${p.stats.survive10}%。`);
  if (elapsed === Math.floor(p.avgReign) + 1) {
    lines.push(`この時代の君主の平均在位は${p.avgReign}年。あなたはそれを超えた。`);
  }
  return lines.length > 0 ? lines.join('') : null;
}
