import { describe, expect, it } from 'vitest';
import { loadGameData, validateGameData, type GameData } from '../../src/engine/data';
import { currencyAt, formatMoney, treasuryText } from '../../src/engine/money';
import type { Currency } from '../../src/engine/types';
import { makeDynasty, makePeriod, makeState } from '../helpers';

const sen: Currency = { name: '銭', unit: '貫', perPoint: 100000 };
const clone = (): GameData => structuredClone(loadGameData());

describe('formatMoney', () => {
  it('rounds to 万 with name and unit', () => {
    expect(formatMoney(45, sen)).toBe('銭 450万貫');
  });
  it('uses 億 with up to 3 significant digits', () => {
    expect(formatMoney(1.2, { name: '銭', unit: '貫', perPoint: 100_000_000 })).toBe('銭 1.2億貫');
    expect(formatMoney(12, { name: '銭', unit: '貫', perPoint: 10_000_000 })).toBe('銭 1.2億貫');
    expect(formatMoney(37, { name: '銭', unit: '貫', perPoint: 3_333_333 })).toBe('銭 1.23億貫');
  });
  it('rounds to 3 significant digits within 万', () => {
    expect(formatMoney(1, { name: '米', unit: '石', perPoint: 12_345 })).toBe('米 1.23万石');
    expect(formatMoney(7, { name: '米', unit: '石', perPoint: 1_234_567 })).toBe('米 864万石');
  });
  it('carries over into the next unit when rounding reaches 1万', () => {
    expect(formatMoney(1, { name: '米', unit: '石', perPoint: 99_996_000 })).toBe('米 1億石');
  });
  it('shows small amounts without a unit word', () => {
    expect(formatMoney(3, { name: '銀貨', unit: 'ポンド', perPoint: 1000 })).toBe('銀貨 3000ポンド');
  });
  it('uses 兆 for huge amounts', () => {
    expect(formatMoney(50, { name: '銭', unit: '貫', perPoint: 100_000_000_000 })).toBe('銭 5兆貫');
  });
  it('0 shows 0', () => {
    expect(formatMoney(0, sen)).toBe('銭 0貫');
    expect(formatMoney(-5, sen)).toBe('銭 0貫');
  });
});

describe('treasuryText / currencyAt', () => {
  it('uses the dynasty currency', () => {
    const d = makeDynasty({ currency: sen, periods: [makePeriod()] });
    expect(treasuryText(makeState({ params: { ...makeState().params, treasury: 45 } }), d)).toBe('銭 450万貫');
  });
  it('a period currency overrides the dynasty one for the current year', () => {
    const rice: Currency = { name: '稲', unit: '束', perPoint: 1000 };
    const d = makeDynasty({
      currency: rice,
      periods: [makePeriod({ id: 'a', from: 600, to: 699 }), makePeriod({ id: 'b', from: 700, to: 900, currency: sen })],
    });
    expect(currencyAt(d, 650)).toEqual(rice);
    expect(currencyAt(d, 700)).toEqual(sen);
    expect(treasuryText(makeState({ year: 701 }), d)).toBe('銭 500万貫');
  });
});

describe('real dynasty currencies', () => {
  const data = loadGameData();
  for (const d of data.dynasties) {
    it(`${d.id} has a currency showing a plausible mid treasury`, () => {
      expect(d.currency).toBeDefined();
      expect(d.currency.name.length).toBeGreaterThan(0);
      expect(d.currency.perPoint).toBeGreaterThan(0);
      for (const p of d.periods) {
        const text = formatMoney(50, currencyAt(d, p.from));
        expect(text).toMatch(/^\S+ \d+(\.\d+)?(万|億|兆)?\S*$/);
      }
    });
  }
  it('validator requires currency with perPoint > 0', () => {
    const d1 = clone();
    delete (d1.dynasties[0] as Partial<(typeof d1.dynasties)[0]>).currency;
    expect(validateGameData(d1).some((e) => e.includes('currency'))).toBe(true);
    const d2 = clone();
    d2.dynasties[0].currency.perPoint = 0;
    expect(validateGameData(d2).some((e) => e.includes('perPoint'))).toBe(true);
    const d3 = clone();
    d3.dynasties[0].periods[0].currency = { name: '銭', unit: '貫', perPoint: -1 };
    expect(validateGameData(d3).some((e) => e.includes('perPoint'))).toBe(true);
  });
});
