import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine/rng';
import { loadGameData } from '../../src/engine/data';
import { drawAccession } from '../../src/engine/draw';
import type { Dynasty, Period } from '../../src/engine/types';

function period(id: string, from: number, to: number, rulerCount: number): Period {
  return {
    id,
    label: id,
    from,
    to,
    rulerCount,
    avgReign: 10,
    annual: { assassination: 0, deposition: 0, war: 0, rebellion: 0, plague: 0, famine: 0 },
    startParams: { treasury: 50, military: 50, popularity: 50, court: 50, health: 50, heir: 50 },
    accessionAge: { min: 10, max: 40, mean: 20 },
    routes: { founder: 1, hereditary: 3, brother: 1 },
    stats: { survive5: 80, survive10: 60, assassinatedPct: 5, deposedPct: 5 },
    tags: [],
    sources: [],
    capitals: [{ from, to, name: 'x', modern: 'x' }],
  };
}

function dynasty(id: string, periods: Period[]): Dynasty {
  return {
    id,
    name: id,
    region: 'china',
    convention: 'china_shigo',
    namesFile: 'x.json',
    currency: { name: '銭', unit: '貫', perPoint: 1 },
    periods,
  };
}

describe('drawAccession', () => {
  it('weights follow rulerCount', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10), period('p2', 200, 299, 30)]);
    const rng = createRng(1);
    let p2 = 0;
    const n = 10000;
    for (let i = 0; i < n; i++) if (drawAccession([d], rng).periodId === 'p2') p2++;
    expect(Math.abs(p2 / n - 0.75)).toBeLessThan(0.02);
  });

  it('year within period', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10), period('p2', 200, 299, 30)]);
    const rng = createRng(2);
    for (let i = 0; i < 2000; i++) {
      const a = drawAccession([d], rng);
      const p = d.periods.find((x) => x.id === a.periodId)!;
      expect(a.year).toBeGreaterThanOrEqual(p.from);
      expect(a.year).toBeLessThanOrEqual(p.to);
    }
  });

  it('age within range', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10)]);
    const rng = createRng(3);
    for (let i = 0; i < 2000; i++) {
      const a = drawAccession([d], rng);
      expect(a.age).toBeGreaterThanOrEqual(10);
      expect(a.age).toBeLessThanOrEqual(40);
    }
  });

  it('dynastyId option restricts draw', () => {
    const { dynasties } = loadGameData();
    const rng = createRng(4);
    for (let i = 0; i < 500; i++) {
      expect(drawAccession(dynasties, rng, { dynastyId: 'rome' }).dynastyId).toBe('rome');
    }
  });

  it('ordinalOffset shifts ordinals and suppresses founder', () => {
    const base = dynasty('a', [period('p1', 100, 199, 10)]);
    const d: Dynasty = { ...base, ordinalOffset: 28 };
    const rng = createRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const a = drawAccession([d], rng);
      expect(a.ordinal).toBeGreaterThanOrEqual(29);
      expect(a.ordinal).toBeLessThanOrEqual(38);
      expect(a.route).not.toBe('founder');
      seen.add(a.ordinal);
    }
    expect(seen.has(29)).toBe(true);
  });

  it('first ruler without offset is the founder', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10)]);
    const rng = createRng(6);
    for (let i = 0; i < 500; i++) {
      const a = drawAccession([d], rng);
      expect(a.route === 'founder').toBe(a.ordinal === 1);
    }
  });

  it('period ordinalStart overrides the running count', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10), { ...period('p2', 300, 309, 3), ordinalStart: 60 }]);
    const rng = createRng(7);
    for (let i = 0; i < 2000; i++) {
      const a = drawAccession([d], rng);
      if (a.periodId === 'p2') {
        expect(a.ordinal).toBeGreaterThanOrEqual(60);
        expect(a.ordinal).toBeLessThanOrEqual(62);
        expect(a.route).not.toBe('founder');
      } else {
        expect(a.ordinal).toBeLessThanOrEqual(10);
      }
    }
  });

  it('japan ordinals follow the real 代数 in each period', () => {
    const { dynasties } = loadGameData();
    const range: Record<string, [number, number]> = { ancient: [29, 54], 'engi-tenryaku': [60, 62], kenmu: [96, 96] };
    const rng = createRng(8);
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const a = drawAccession(dynasties, rng, { dynastyId: 'japan' });
      const [lo, hi] = range[a.periodId];
      expect(a.ordinal, a.periodId).toBeGreaterThanOrEqual(lo);
      expect(a.ordinal, a.periodId).toBeLessThanOrEqual(hi);
      expect(a.route).not.toBe('founder');
      seen.add(a.periodId);
    }
    expect(seen).toEqual(new Set(Object.keys(range)));
  });

  it('throws on unknown dynastyId', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10)]);
    expect(() => drawAccession([d], createRng(1), { dynastyId: 'zzz' })).toThrow(Error);
  });

  it('founder only for ordinal 1', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10), period('p2', 200, 299, 30)]);
    const rng = createRng(5);
    let ones = 0;
    for (let i = 0; i < 10000; i++) {
      const a = drawAccession([d], rng);
      if (a.route === 'founder') expect(a.ordinal).toBe(1);
      if (a.ordinal === 1) {
        ones++;
        expect(a.route).toBe('founder');
      }
    }
    expect(ones).toBeGreaterThan(0);
  });

  it('ordinal counts earlier periods plus position in period', () => {
    const d = dynasty('a', [period('p1', 100, 199, 10), period('p2', 200, 299, 30)]);
    const rng = createRng(6);
    for (let i = 0; i < 2000; i++) {
      const a = drawAccession([d], rng);
      if (a.periodId === 'p1') {
        expect(a.ordinal).toBeGreaterThanOrEqual(1);
        expect(a.ordinal).toBeLessThanOrEqual(10);
      } else {
        expect(a.ordinal).toBeGreaterThanOrEqual(11);
        expect(a.ordinal).toBeLessThanOrEqual(40);
      }
    }
  });

  it('falls back to hereditary when only founder has weight', () => {
    const p = period('p1', 100, 199, 10);
    p.routes = { founder: 1 };
    const d = dynasty('a', [p]);
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) {
      const a = drawAccession([d], rng);
      expect(a.route).toBe(a.ordinal === 1 ? 'founder' : 'hereditary');
    }
  });
});
