import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { advanceYear, newGame } from '../../src/engine/game';
import { reignLength } from '../../src/engine/stats';

// イベントなしで各期間に即位させ、在位年数と暗殺率が史実の統計と大きくずれないことを確かめる。
// 期間をまたがないよう、その期間だけを持つ王朝として抽選する。
const REIGNS = 300;
const real = loadGameData();

// 年齢だけで決まる死亡率では再現できない外れ値。ブルボン朝は5人中2人が在位72年・59年で、
// 平均在位41年と「暗殺20%（5人中1人）」を同時に満たすには死亡率を他の時代の半分以下にする必要がある
const EXEMPT = new Set(['france/bourbon']);

function simulate(data: GameData): { meanYears: number; assassinatedPct: number } {
  let years = 0;
  let assassinated = 0;
  for (let seed = 1; seed <= REIGNS; seed++) {
    let s = newGame(data, seed * 7919);
    for (let i = 0; i < 300 && !s.ending; i++) s = advanceYear(s, data);
    years += reignLength(s); // 即位の年から経過した年数（結果画面・シェアと同じ値）
    if (s.ending?.kind === 'assassinated') assassinated++;
  }
  return { meanYears: years / REIGNS, assassinatedPct: (assassinated / REIGNS) * 100 };
}

describe('calibration against historical stats (no events)', () => {
  it('exemptions refer to real periods', () => {
    const keys = real.dynasties.flatMap((d) => d.periods.map((p) => `${d.id}/${p.id}`));
    for (const k of EXEMPT) expect(keys).toContain(k);
  });
  for (const d of real.dynasties) {
    for (const p of d.periods) {
      const key = `${d.id}/${p.id}`;
      it(key, () => {
        const data: GameData = { ...real, events: [], dynasties: [{ ...d, periods: [p] }] };
        const r = simulate(data);
        if (EXEMPT.has(key)) return;
        expect(Math.abs(r.meanYears - p.avgReign), `${key} mean ${r.meanYears}`).toBeLessThanOrEqual(0.4 * p.avgReign);
        expect(Math.abs(r.assassinatedPct - p.stats.assassinatedPct), `${key} assn ${r.assassinatedPct}`).toBeLessThanOrEqual(10);
      });
    }
  }
});
