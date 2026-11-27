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
    d.dynasties[0].periods[0].annual.war = 1.5;
    d.dynasties[0].periods[0].rulerCount = 0;
    d.dynasties[0].periods[1].from = d.dynasties[0].periods[1].to + 1;
    d.events[0].weight = 0;
    d.events[1].id = d.events[0].id;
    d.events[2].choices[1].id = d.events[2].choices[0].id;
    expect(validateGameData(d).length).toBeGreaterThanOrEqual(5);
  });
});

describe('names pool keys', () => {
  it('rejects unknown byogo key', () => {
    const d = loadGameData();
    d.names.china = { ...d.names.china, byogo: { bogus: ['x'] } };
    expect(validateGameData(d).some((e) => e.includes('unknown key "bogus"'))).toBe(true);
  });
});
