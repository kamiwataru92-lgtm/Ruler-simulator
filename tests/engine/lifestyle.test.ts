import { describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../../src/engine/data';
import { fateProbabilities, riskMult } from '../../src/engine/fate';
import { BASE_INCOME, advanceYear, newGame } from '../../src/engine/game';
import {
  LIFESTYLES,
  applyYearlyLifestyle,
  lifestyleOf,
  setLifestyle,
  stressOf,
} from '../../src/engine/lifestyle';
import type { Lifestyle } from '../../src/engine/types';
import { makePeriod, makeState } from '../helpers';

const base = () => makeState({ stress: 20, lifestyle: 'balanced' });

function diff(l: Lifestyle) {
  const s = makeState({ stress: 40, lifestyle: l });
  const n = applyYearlyLifestyle(s);
  const p = Object.fromEntries(
    Object.entries(n.params).map(([k, v]) => [k, v - s.params[k as keyof typeof s.params]]).filter(([, v]) => v !== 0),
  );
  const deeds = Object.fromEntries(
    Object.entries(n.hidden.deeds).filter(([, v]) => v !== 0),
  );
  return { p, deeds, misrule: n.hidden.misrule, stress: stressOf(n) - 40 };
}

describe('defaults for old saves', () => {
  it('stress 20 and balanced when missing', () => {
    const s = makeState();
    expect(s.stress).toBeUndefined();
    expect(stressOf(s)).toBe(20);
    expect(lifestyleOf(s)).toBe('balanced');
  });
  it('applyYearlyLifestyle works on a state without the new fields', () => {
    const n = applyYearlyLifestyle(makeState());
    expect(n.stress).toBe(17);
    expect(n.params).toEqual(makeState().params);
  });
});

describe('LIFESTYLES', () => {
  it('lists the five in order with labels and descriptions', () => {
    expect(LIFESTYLES.map((l) => l.id)).toEqual(['balanced', 'diligent', 'heirs', 'military', 'leisure']);
    expect(LIFESTYLES.map((l) => l.label)).toEqual(['中庸', '勤勉', '後継者作り', '軍務', '遊興']);
    for (const l of LIFESTYLES) expect(l.description.length).toBeGreaterThan(0);
  });
});

describe('applyYearlyLifestyle (one year, stress 40)', () => {
  it('balanced: stress -3 only', () => {
    expect(diff('balanced')).toEqual({ p: {}, deeds: {}, misrule: 0, stress: -3 });
  });
  it('diligent: court +3, popularity +2, civil +2, stress +8', () => {
    expect(diff('diligent')).toEqual({ p: { court: 3, popularity: 2 }, deeds: { civil: 2 }, misrule: 0, stress: 8 });
  });
  it('heirs: heir +5, treasury -2, court -1, stress -2', () => {
    expect(diff('heirs')).toEqual({ p: { heir: 5, treasury: -2, court: -1 }, deeds: {}, misrule: 0, stress: -2 });
  });
  it('military: military +4, martial +2, treasury -3, stress +3, health -1', () => {
    expect(diff('military')).toEqual({
      p: { military: 4, treasury: -3, health: -1 },
      deeds: { martial: 2 },
      misrule: 0,
      stress: 3,
    });
  });
  it('leisure: stress -10, health +2, popularity -3, misrule +3', () => {
    expect(diff('leisure')).toEqual({ p: { health: 2, popularity: -3 }, deeds: {}, misrule: 3, stress: -10 });
  });
});

describe('stress and health', () => {
  it('stress 80 lowers health by 3', () => {
    const n = applyYearlyLifestyle(makeState({ stress: 80 }));
    expect(n.params.health).toBe(47);
  });
  it('stress 50 or below does not hurt health', () => {
    expect(applyYearlyLifestyle(makeState({ stress: 50 })).params.health).toBe(50);
    expect(applyYearlyLifestyle(makeState({ stress: 100 })).params.health).toBe(45);
  });
  it('values are clamped to 0-100', () => {
    const lo = applyYearlyLifestyle(makeState({ stress: 2, lifestyle: 'leisure' }));
    expect(lo.stress).toBe(0);
    const hi = applyYearlyLifestyle(makeState({ stress: 98, lifestyle: 'diligent' }));
    expect(hi.stress).toBe(100);
    const poor = applyYearlyLifestyle(
      makeState({ lifestyle: 'military', params: { ...makeState().params, treasury: 1, military: 99, health: 0 } }),
    );
    expect(poor.params.treasury).toBe(0);
    expect(poor.params.military).toBe(100);
    expect(poor.params.health).toBe(0);
  });
  it('is pure', () => {
    const s = makeState({ stress: 80, lifestyle: 'diligent' });
    const copy = structuredClone(s);
    applyYearlyLifestyle(s);
    expect(s).toEqual(copy);
  });
});

describe('holdings', () => {
  it('add +1 treasury per holding per year, at most +4', () => {
    expect(applyYearlyLifestyle(makeState({ holdings: 2 })).params.treasury).toBe(52);
    expect(applyYearlyLifestyle(makeState({ holdings: 9 })).params.treasury).toBe(54);
    expect(applyYearlyLifestyle(makeState({ holdings: 0 })).params.treasury).toBe(50);
  });
  it('raise rebellion risk x(1 + 0.15 x holdings), capped at x2 (in riskMult, so fall and events both see it)', () => {
    expect(riskMult(makeState(), 'rebellion')).toBe(1);
    expect(riskMult(makeState({ holdings: 2 }), 'rebellion')).toBeCloseTo(1.3, 10);
    expect(riskMult(makeState({ holdings: 10 }), 'rebellion')).toBe(2);
    expect(riskMult(makeState({ holdings: 2 }), 'assassination')).toBe(1);
    const low = { treasury: 50, military: 10, popularity: 10, court: 50, health: 50, heir: 50 };
    const p = makePeriod();
    const f0 = fateProbabilities(makeState({ params: low }), p).fall;
    const f2 = fateProbabilities(makeState({ params: low, holdings: 2 }), p).fall;
    expect(f2 / f0).toBeCloseTo(1.3, 10);
  });
});

describe('setLifestyle', () => {
  it('sets lifestyle and logs it', () => {
    const n = setLifestyle(base(), 'diligent');
    expect(n.lifestyle).toBe('diligent');
    expect(n.log.at(-1)?.text).toBe('暮らし方を「勤勉」にした。');
  });
  it('switching several times in the same year leaves only the last log line', () => {
    let s = base();
    const before = s.log.length;
    s = setLifestyle(s, 'diligent');
    s = setLifestyle(s, 'leisure');
    s = setLifestyle(s, 'military');
    expect(s.log.length).toBe(before + 1);
    expect(s.log.at(-1)?.text).toBe('暮らし方を「軍務」にした。');
  });
  it('a switch in a later year gets its own log line', () => {
    let s = setLifestyle(base(), 'diligent');
    s = { ...s, year: s.year + 1, reignYear: s.reignYear + 1 };
    s = setLifestyle(s, 'leisure');
    expect(s.log.filter((e) => e.text.startsWith('暮らし方を')).length).toBe(2);
  });
  it('choosing the current lifestyle changes nothing', () => {
    const s = base();
    expect(setLifestyle(s, 'balanced')).toBe(s);
  });
});

describe('advanceYear integration', () => {
  const data: GameData = { ...loadGameData(), events: [] };
  it('the treasury gains a small base income every year', () => {
    let s = newGame(data, 42, { dynastyId: 'tang' }); // 海外の収入がない国で確かめる
    s = { ...s, eraPrompt: undefined, params: { ...s.params, treasury: 30 } };
    const n = advanceYear(s, data);
    if (!n.ending) expect(n.params.treasury).toBe(30 + BASE_INCOME);
    const full = advanceYear({ ...s, params: { ...s.params, treasury: 100 } }, data);
    if (!full.ending) expect(full.params.treasury).toBe(100);
  });
  it('applies the lifestyle each year (before fate)', () => {
    let s = newGame(data, 42);
    s = { ...s, eraPrompt: undefined, lifestyle: 'diligent', stress: 20 };
    const n = advanceYear(s, data);
    expect(n.stress).toBe(28);
    expect(n.params.court).toBe(Math.min(100, s.params.court + 3));
  });
  it('balanced from a fresh game only lowers stress (plus the base income)', () => {
    const s = { ...newGame(data, 7, { dynastyId: 'tang' }), eraPrompt: undefined };
    const n = advanceYear(s, data);
    expect(n.stress).toBe(17);
    expect(n.params).toEqual({ ...s.params, treasury: Math.min(100, s.params.treasury + BASE_INCOME) });
  });
});
