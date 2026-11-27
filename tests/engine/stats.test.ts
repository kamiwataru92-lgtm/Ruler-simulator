import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { advanceYear, newGame } from '../../src/engine/game';
import { milestoneStat, reignLength } from '../../src/engine/stats';
import { shareText } from '../../src/share';
import { makePeriod, makeState } from '../helpers';

const p = makePeriod({ avgReign: 10, stats: { survive5: 77, survive10: 44, assassinatedPct: 5, deposedPct: 5 } });
// makeState の即位年は700年。経過年数 = year - 700
const at = (elapsed: number) => makeState({ year: 700 + elapsed, reignYear: elapsed + 1 });

describe('reignLength', () => {
  it('is the number of elapsed years since accession', () => {
    expect(reignLength(makeState({ year: 700, reignYear: 1 }))).toBe(0);
    expect(reignLength(makeState({ year: 712, reignYear: 13 }))).toBe(12);
  });

  it('matches the calibration metric (reignYear - 1) and the share text for finished games', () => {
    const real = loadGameData();
    const data: GameData = { ...real, events: [] };
    for (let seed = 1; seed <= 20; seed++) {
      let s = newGame(data, seed * 7919);
      for (let i = 0; i < 300 && !s.ending; i++) s = advanceYear(s, data);
      expect(s.ending).toBeDefined();
      expect(reignLength(s)).toBe(s.reignYear - 1);
      const t = shareText(s, { callName: 'x', demoted: false, verdict: 'ordinary' }, 'y');
      expect(t).toContain(`在位${s.reignYear - 1}年`);
    }
  });
});

describe('milestoneStat', () => {
  it('5 elapsed years includes survive5, 4 is null', () => {
    expect(milestoneStat(at(5), p)).toContain('77');
    expect(milestoneStat(at(4), p)).toBeNull();
  });
  it('uses elapsed years, not reignYear', () => {
    expect(milestoneStat(makeState({ year: 704, reignYear: 5 }), p)).toBeNull();
  });
  it('10 elapsed years includes survive10', () => {
    expect(milestoneStat(at(10), p)).toContain('44');
  });
  it('the 超えた line fires only once elapsed strictly exceeds avgReign', () => {
    const q = makePeriod({ avgReign: 13.4 });
    expect(milestoneStat(at(13), q)).toBeNull();
    expect(milestoneStat(at(14), q)).toContain('13.4');
    expect(milestoneStat(at(15), q)).toBeNull();
    // 整数の平均在位：在位10年ちょうどでは「超えた」と言わない
    expect(milestoneStat(at(10), p)).not.toContain('超えた');
    expect(milestoneStat(at(11), p)).toContain('超えた');
  });
  it('coinciding milestones are all reported', () => {
    const q = makePeriod({ avgReign: 4, stats: { survive5: 77, survive10: 44, assassinatedPct: 5, deposedPct: 5 } });
    const m = milestoneStat(at(5), q)!;
    expect(m).toContain('77');
    expect(m).toContain('超えた');
    const r = makePeriod({ avgReign: 9.5, stats: { survive5: 77, survive10: 44, assassinatedPct: 5, deposedPct: 5 } });
    const m10 = milestoneStat(at(10), r)!;
    expect(m10).toContain('44');
    expect(m10).toContain('9.5');
  });
});
