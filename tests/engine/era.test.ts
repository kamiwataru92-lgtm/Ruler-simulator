import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import { confirmEra, validateEraName } from '../../src/engine/era';
import { advanceYear, fastForward, newGame } from '../../src/engine/game';
import type { GameData } from '../../src/engine/data';
import type { GameState } from '../../src/engine/types';

const data = loadGameData();
const emptyData: GameData = { ...data, events: [] };

describe('validateEraName', () => {
  it('accepts 1 to 4 kanji', () => {
    expect(validateEraName('貞観')).toBeNull();
    expect(validateEraName('乾')).toBeNull();
    expect(validateEraName('天平感宝')).toBeNull();
  });
  it('trims surrounding spaces before checking', () => {
    expect(validateEraName(' 貞観　')).toBeNull();
  });
  it('rejects empty, too long, and non-kanji input', () => {
    expect(validateEraName('')).toMatch(/入力/);
    expect(validateEraName('天平感宝勝')).toMatch(/4字/);
    expect(validateEraName('てんぽう')).toMatch(/漢字/);
    expect(validateEraName('天保2')).toMatch(/漢字/);
    expect(validateEraName('ABC')).toMatch(/漢字/);
  });
  it('rejects the current era name', () => {
    expect(validateEraName('貞観', '貞観')).toMatch(/今の元号/);
  });
});

describe('era prompt in the game', () => {
  it('a china game starts with an accession prompt holding the suggested era', () => {
    const s = newGame(data, 1, { dynastyId: 'tang' });
    expect(s.eraPrompt).toEqual({ reason: 'accession', suggestion: s.eraName });
  });
  it('dynasties without era names get no prompt', () => {
    expect(newGame(data, 1, { dynastyId: 'joseon' }).eraPrompt).toBeUndefined();
    expect(newGame(data, 1, { dynastyId: 'rome' }).eraPrompt).toBeUndefined();
  });
  it('confirmEra sets the typed name, clears the prompt, and is pure', () => {
    const s = newGame(data, 1, { dynastyId: 'tang' });
    const n = confirmEra(s, ' 大楽 ');
    expect(n.eraName).toBe('大楽');
    expect(n.eraPrompt).toBeUndefined();
    expect(s.eraPrompt).toBeDefined();
  });
  it('confirmEra throws on an invalid name', () => {
    const s = newGame(data, 1, { dynastyId: 'tang' });
    expect(() => confirmEra(s, 'abc')).toThrow();
  });
  it('kaigen asks for a new era instead of renaming it, and logs the change once confirmed', () => {
    let checked = false;
    for (let seed = 1; seed < 50 && !checked; seed++) {
      const s0 = confirmEra(newGame(data, seed, { dynastyId: 'tang' }), '大楽');
      const n = advanceYear({ ...s0, flags: [...s0.flags, 'kaigen'] }, emptyData);
      if (n.ending) continue;
      checked = true;
      expect(n.flags).not.toContain('kaigen');
      expect(n.eraName).toBe('大楽');
      expect(n.eraPrompt?.reason).toBe('kaigen');
      expect(n.eraPrompt?.suggestion).not.toBe('大楽');
      const c = confirmEra(n, '永楽');
      expect(c.eraName).toBe('永楽');
      expect(c.log.at(-1)?.text).toContain('永楽');
    }
    expect(checked).toBe(true);
  });
  it('fastForward stops when a new era prompt appears', () => {
    let checked = false;
    for (let seed = 1; seed < 50 && !checked; seed++) {
      const s0 = confirmEra(newGame(data, seed, { dynastyId: 'tang' }), '大楽');
      const s1: GameState = { ...s0, flags: [...s0.flags, 'kaigen'] };
      const n = fastForward(s1, emptyData, 10);
      if (n.ending) continue;
      checked = true;
      expect(n.year).toBe(s0.year + 1);
      expect(n.eraPrompt?.reason).toBe('kaigen');
    }
    expect(checked).toBe(true);
  });
});
