import { describe, it, expect } from 'vitest';
import { loadGameData, validateGameData, type GameData } from '../../src/engine/data';

const clone = (): GameData => structuredClone(loadGameData());

describe('game data', () => {
  it('real data is valid', () => {
    expect(validateGameData(loadGameData())).toEqual([]);
  });

  it('detects period overlap', () => {
    const d = clone();
    const tang = d.dynasties.find((x) => x.id === 'tang')!;
    tang.periods[1].from = tang.periods[0].to - 5;
    const errs = validateGameData(d);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.includes('tang'))).toBe(true);
  });

  it('detects params out of range', () => {
    const d = clone();
    d.dynasties[0].periods[0].startParams.treasury = 120;
    expect(validateGameData(d).length).toBeGreaterThan(0);
  });

  it('detects unknown dynasty in event', () => {
    const d = clone();
    d.events[0].dynasties = ['nope'];
    expect(validateGameData(d).some((e) => e.includes('nope'))).toBe(true);
  });

  it('detects choice-less event', () => {
    const d = clone();
    d.events[0].choices = [];
    expect(validateGameData(d).length).toBeGreaterThan(0);
  });

  it('detects missing names file', () => {
    const d = clone();
    d.dynasties[0].namesFile = 'missing';
    expect(validateGameData(d).some((e) => e.includes('missing'))).toBe(true);
  });

  it('detects bad probability, weight, duplicate ids and reversed range', () => {
    const d = clone();
    const multi = d.dynasties.find((x) => x.periods.length >= 2)!;
    multi.periods[0].annual.war = 1.5;
    multi.periods[0].rulerCount = 0;
    multi.periods[1].from = multi.periods[1].to + 1;
    d.events[0].weight = 0;
    d.events[1].id = d.events[0].id;
    d.events[2].choices[1].id = d.events[2].choices[0].id;
    expect(validateGameData(d).length).toBeGreaterThanOrEqual(5);
  });
});

describe('period and dynasty hardening', () => {
  it('detects route weights that do not sum to 1', () => {
    const d = clone();
    d.dynasties[0].periods[0].routes = { hereditary: 0.5, installed: 0.3 };
    expect(validateGameData(d).some((e) => e.includes('routes'))).toBe(true);
  });

  it('accepts route weights within rounding', () => {
    const d = clone();
    d.dynasties[0].periods[0].routes = { hereditary: 0.335, installed: 0.335, usurped: 0.335 };
    expect(validateGameData(d).some((e) => e.includes('routes'))).toBe(false);
  });

  it('detects accessionAge with mean outside min..max', () => {
    const d = clone();
    d.dynasties[0].periods[0].accessionAge = { min: 20, max: 40, mean: 50 };
    expect(validateGameData(d).some((e) => e.includes('accessionAge'))).toBe(true);
  });

  it('detects duplicate period ids in a dynasty', () => {
    const d = clone();
    const dy = d.dynasties.find((x) => x.periods.length >= 2)!;
    dy.periods[1].id = dy.periods[0].id;
    expect(validateGameData(d).some((e) => e.includes('duplicate period id'))).toBe(true);
  });

  it('detects stats outside 0-100', () => {
    const d = clone();
    d.dynasties[0].periods[0].stats.survive5 = 120;
    expect(validateGameData(d).some((e) => e.includes('stats.survive5'))).toBe(true);
  });

  it('detects east-asian dynasty without surname', () => {
    const d = clone();
    const dy = d.dynasties.find((x) => x.convention.startsWith('china'))!;
    delete dy.surname;
    const ko = d.dynasties.find((x) => x.convention === 'korea')!;
    ko.surname = '';
    const errs = validateGameData(d);
    expect(errs.some((e) => e.includes(`dynasty ${dy.id}: surname`))).toBe(true);
    expect(errs.some((e) => e.includes(`dynasty ${ko.id}: surname`))).toBe(true);
  });

  it('allows japan and west dynasties without surname', () => {
    const d = clone();
    for (const dy of d.dynasties) if (dy.convention === 'japan' || dy.convention === 'west') delete dy.surname;
    expect(validateGameData(d).some((e) => e.includes('surname'))).toBe(false);
  });
});

describe('ordinal numbering fields', () => {
  it('rejects non-integer or negative ordinalOffset and non-positive ordinalStart', () => {
    const d = clone();
    d.dynasties[0].ordinalOffset = -1;
    d.dynasties[1].ordinalOffset = 2.5;
    d.dynasties[2].periods[0].ordinalStart = 0;
    d.dynasties[3].periods[0].ordinalStart = 1.5;
    const errs = validateGameData(d);
    expect(errs.filter((e) => e.includes('ordinalOffset'))).toHaveLength(2);
    expect(errs.filter((e) => e.includes('ordinalStart'))).toHaveLength(2);
  });
  it('accepts valid values', () => {
    const d = clone();
    d.dynasties[0].ordinalOffset = 0;
    d.dynasties[1].periods[0].ordinalStart = 1;
    expect(validateGameData(d).some((e) => e.includes('ordinal'))).toBe(false);
  });
});

describe('names pool keys', () => {
  it('detects duplicate eraChars', () => {
    const d = loadGameData();
    d.names.china = { ...d.names.china, eraChars: ['元', '和', '元'] };
    expect(validateGameData(d).some((e) => e.includes('eraChars') && e.includes('元'))).toBe(true);
  });

  it('rejects unknown byogo key', () => {
    const d = loadGameData();
    d.names.china = { ...d.names.china, byogo: { bogus: ['x'] } };
    expect(validateGameData(d).some((e) => e.includes('unknown key "bogus"'))).toBe(true);
  });
});

describe('event field validation', () => {
  it('detects unknown riskKey', () => {
    const d = clone();
    (d.events[0] as { riskKey?: string }).riskKey = 'meteor';
    expect(validateGameData(d).some((e) => e.includes('riskKey') && e.includes('meteor'))).toBe(true);
  });

  it('accepts known riskKey', () => {
    const d = clone();
    d.events[0].riskKey = 'plague';
    expect(validateGameData(d).some((e) => e.includes('riskKey'))).toBe(false);
  });

  it('detects periodTags no period uses', () => {
    const d = clone();
    d.events[0].periodTags = ['chaos', 'cahos'];
    const errs = validateGameData(d);
    expect(errs.some((e) => e.includes('periodTag') && e.includes('cahos'))).toBe(true);
    expect(errs.some((e) => e.includes('"chaos"'))).toBe(false);
  });
});
