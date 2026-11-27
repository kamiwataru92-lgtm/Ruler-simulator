import { describe, expect, it } from 'vitest';
import { milestoneStat } from '../../src/engine/stats';
import { makePeriod, makeState } from '../helpers';

const p = makePeriod({ avgReign: 10, stats: { survive5: 77, survive10: 44, assassinatedPct: 5, deposedPct: 5 } });

describe('milestoneStat', () => {
  it('reign 5 includes survive5, reign 4 is null', () => {
    expect(milestoneStat(makeState({ reignYear: 5 }), p)).toContain('77');
    expect(milestoneStat(makeState({ reignYear: 4 }), p)).toBeNull();
  });
  it('reign 10 includes survive10', () => {
    expect(milestoneStat(makeState({ reignYear: 10 }), p)).toContain('44');
  });
  it('year after avgReign mentions avgReign', () => {
    const q = makePeriod({ avgReign: 13.4 });
    expect(milestoneStat(makeState({ reignYear: 14 }), q)).toContain('13.4');
    expect(milestoneStat(makeState({ reignYear: 15 }), q)).toBeNull();
  });
});
