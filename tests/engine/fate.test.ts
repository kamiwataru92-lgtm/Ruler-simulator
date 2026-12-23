import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine/rng';
import { fateProbabilities, rollFate, riskMult } from '../../src/engine/fate';
import { makePeriod, makeState } from '../helpers';

const all = (v: number) => ({ treasury: v, military: v, popularity: v, court: v, health: v, heir: v });

describe('fate', () => {
  it('never zero', () => {
    const f = fateProbabilities(makeState({ params: all(100) }), makePeriod());
    expect(f.assassination).toBeGreaterThan(0);
    expect(f.death).toBeGreaterThan(0);
    const z = fateProbabilities(
      makeState({ params: all(100) }),
      makePeriod({ annual: { assassination: 0, deposition: 0, war: 0, rebellion: 0, plague: 0, famine: 0 } }),
    );
    expect(z.assassination).toBeGreaterThan(0);
    expect(z.deposition).toBeGreaterThan(0);
  });
  it('court 50 below the period start raises assassination 4x', () => {
    const p = makePeriod({ startParams: { ...all(50), court: 80 } });
    const lo = fateProbabilities(makeState({ params: { ...all(50), court: 30 } }), p).assassination;
    const start = fateProbabilities(makeState({ params: { ...all(50), court: 80 } }), p).assassination;
    expect(lo / start).toBeCloseTo(4, 5);
  });
  it('at the period start state the annual rates apply unchanged', () => {
    const sp = { treasury: 40, military: 40, popularity: 40, court: 25, health: 70, heir: 40 };
    const p = makePeriod({ startParams: sp });
    const f = fateProbabilities(makeState({ age: 30, params: { ...sp } }), p);
    expect(f.assassination).toBeCloseTo(p.annual.assassination, 10);
    expect(f.deposition).toBeCloseTo(p.annual.deposition, 10);
    const better = fateProbabilities(makeState({ age: 30, params: { ...sp, court: 50, health: 95 } }), p);
    expect(better.assassination).toBeCloseTo(p.annual.assassination / 2, 10);
    expect(better.death).toBeCloseTo(f.death / 2, 10);
  });
  it('長生きの君主が続いた時代は、mortality の分だけ死ににくい', () => {
    const base = fateProbabilities(makeState(), makePeriod()).death;
    expect(fateProbabilities(makeState(), makePeriod({ mortality: 0.5 })).death).toBeCloseTo(base / 2, 10);
  });
  it('death never falls with age and rises for the old', () => {
    const p = makePeriod();
    const d = (age: number) => fateProbabilities(makeState({ age }), p).death;
    for (let a = 0; a < 90; a++) expect(d(a + 1)).toBeGreaterThanOrEqual(d(a));
    expect(d(10)).toBeLessThan(d(25));
    expect(d(45)).toBeLessThan(d(65));
    expect(d(65)).toBeLessThan(d(80));
  });
  it('child ruler deposed more', () => {
    const p = makePeriod();
    const c = fateProbabilities(makeState({ age: 10 }), p).deposition;
    const a = fateProbabilities(makeState({ age: 20 }), p).deposition;
    expect(c / a).toBeCloseTo(1.5, 5);
  });
  it('no fall when stable', () => {
    const f = fateProbabilities(makeState({ params: all(20) }), makePeriod());
    expect(f.fall).toBe(0);
  });
  it('fall when unstable, scaled and multiplied by rebellion risk', () => {
    const s = makeState({ params: { ...all(50), popularity: 0 } });
    const base = fateProbabilities(s, makePeriod()).fall;
    expect(base).toBeCloseTo(0.02 * 1 * 2, 5);
    const r = fateProbabilities(
      { ...s, risks: [{ key: 'rebellion', mult: 3, untilReignYear: 5 }] },
      makePeriod(),
    ).fall;
    expect(r).toBeCloseTo(base * 3, 5);
  });
  it('active risk multiplies', () => {
    const p = makePeriod();
    const base = fateProbabilities(makeState(), p).assassination;
    const s = makeState({ risks: [{ key: 'assassination', mult: 3, untilReignYear: 5 }] });
    expect(fateProbabilities(s, p).assassination).toBeCloseTo(base * 3, 5);
  });
  it('riskMult ignores expired and other keys', () => {
    const s = makeState({
      reignYear: 3,
      risks: [
        { key: 'war', mult: 2, untilReignYear: 5 },
        { key: 'war', mult: 5, untilReignYear: 2 },
        { key: 'war', mult: 1.5, untilReignYear: 3 },
        { key: 'famine', mult: 9, untilReignYear: 9 },
      ],
    });
    expect(riskMult(s, 'war')).toBeCloseTo(3, 5);
    expect(riskMult(s, 'plague')).toBe(1);
  });
  it('riskMult caps stacked reductions at 0.3 but not increases', () => {
    const down = makeState({
      risks: [
        { key: 'war', mult: 0.4, untilReignYear: 5 },
        { key: 'war', mult: 0.5, untilReignYear: 5 },
        { key: 'war', mult: 0.6, untilReignYear: 5 },
      ],
    });
    expect(riskMult(down, 'war')).toBeCloseTo(0.3, 5);
    const up = makeState({
      risks: [
        { key: 'war', mult: 3, untilReignYear: 5 },
        { key: 'war', mult: 4, untilReignYear: 5 },
      ],
    });
    expect(riskMult(up, 'war')).toBeCloseTo(12, 5);
    // 属領の倍率は下限のあとに掛かる
    const reb = makeState({
      holdings: 2,
      risks: [
        { key: 'rebellion', mult: 0.2, untilReignYear: 5 },
        { key: 'rebellion', mult: 0.5, untilReignYear: 5 },
      ],
    });
    expect(riskMult(reb, 'rebellion')).toBeCloseTo(0.3 * 1.3, 5);
  });
  it('clamps to 0.9', () => {
    const s = makeState({
      params: { ...all(0), popularity: 0 },
      risks: [{ key: 'assassination', mult: 100, untilReignYear: 5 }],
    });
    const f = fateProbabilities(s, makePeriod({ annual: { assassination: 0.5, deposition: 0.5, war: 0, rebellion: 0.9, plague: 0, famine: 0 } }));
    expect(f.assassination).toBe(0.9);
    expect(f.fall).toBe(0.9);
  });
  it('rollFate deterministic', () => {
    const s = makeState({ params: { ...all(10) } });
    const p = makePeriod({ annual: { assassination: 0.3, deposition: 0.3, war: 0, rebellion: 0.3, plague: 0, famine: 0 } });
    const run = (seed: number) => Array.from({ length: 30 }, () => 0).map(((r) => () => rollFate(s, p, r))(createRng(seed)));
    expect(run(7)).toEqual(run(7));
  });
  it('a death under 50 is never natural', () => {
    const p = makePeriod({ annual: { assassination: 0, deposition: 0, war: 0, rebellion: 0, plague: 0, famine: 0 } });
    // 暗殺・廃位の下限0.001より大きく、死亡率より小さい値で、死だけを当てる
    const hit = { next: () => 0.005, int: () => 0, pickWeighted: <T,>(i: T[]) => i[0], state: () => 0 };
    for (let age = 0; age < 50; age++) {
      expect(rollFate(makeState({ age, params: all(100) }), p, hit), `age ${age}`).toBe('illness');
    }
    expect(rollFate(makeState({ age: 50, params: all(100) }), p, hit)).toBe('natural');
    expect(rollFate(makeState({ age: 70, params: { ...all(100), health: 20 } }), p, hit)).toBe('illness');
  });
  it('rollFate order and death kind', () => {
    const p = makePeriod();
    const zero = { next: () => 0, int: () => 0, pickWeighted: <T,>(i: T[]) => i[0], state: () => 0 };
    expect(rollFate(makeState({ params: { ...all(50), popularity: 0 } }), p, zero)).toBe('fall');
    expect(rollFate(makeState(), p, zero)).toBe('assassinated');
    const one = { ...zero, next: () => 0.9999 };
    expect(rollFate(makeState(), p, one)).toBeNull();
    const calm = makePeriod({ annual: { assassination: 0.001, deposition: 0.001, war: 0, rebellion: 0, plague: 0, famine: 0 } });
    // only death hits: next below death prob but above others
    const s = makeState({ params: { ...all(50), health: 10 } });
    const f = fateProbabilities(s, calm);
    const mid = { ...zero, next: () => (Math.max(f.assassination, f.deposition) + f.death) / 2 };
    expect(rollFate(s, calm, mid)).toBe('illness');
    const s2 = makeState({ age: 60 });
    const f2 = fateProbabilities(s2, calm);
    const mid2 = { ...zero, next: () => (Math.max(f2.assassination, f2.deposition) + f2.death) / 2 };
    expect(rollFate(s2, calm, mid2)).toBe('natural');
  });
});
