import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/engine/data';
import type { GameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame, skipYears } from '../../src/engine/game';
import type { GameEvent, GameState } from '../../src/engine/types';

const data = loadGameData();

function start(seed: number, dynastyId?: string): GameState {
  const s = newGame(data, seed, dynastyId ? { dynastyId } : undefined);
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}

describe('skipYears (10年早送り)', () => {
  it('advances the full span, resolving every event on the way', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = start(seed);
      const n = skipYears(s, data, 10);
      if (n.ending) {
        expect(n.year - s.year).toBeLessThanOrEqual(10);
        continue;
      }
      checked++;
      expect(n.year).toBe(s.year + 10);
      expect(n.pending).toEqual([]);
      expect(n.eraPrompt).toBeUndefined();
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('logs each automatic choice', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = start(seed);
      const n = skipYears(s, data, 10);
      if (n.usedEvents.length > s.usedEvents.length) {
        expect(n.log.some((e) => e.text.includes('（おまかせ）'))).toBe(true);
        return;
      }
    }
    throw new Error('no event happened in 60 seeds');
  });

  it('never picks a choice that ends the reign when another choice exists', () => {
    const ev: GameEvent = {
      id: 'test-charge',
      category: 'war',
      weight: 1000,
      text: '敵が来た。',
      repeatable: true,
      choices: [
        { id: 'a', label: '自ら突撃する（戦死の危険）', result: 'SUICIDE_CHARGE', effect: { ending: 'battle' } },
        { id: 'b', label: '籠城する', result: 'HOLD_THE_WALLS', effect: { params: { military: -1 } } },
      ],
    };
    const only: GameData = { ...data, events: [ev] };
    for (let seed = 1; seed <= 30; seed++) {
      const n = skipYears(start(seed, 'tang'), only, 10);
      expect(n.log.some((e) => e.text.includes('SUICIDE_CHARGE'))).toBe(false);
      if (n.ending) expect(n.ending.text).not.toBe('SUICIDE_CHARGE');
    }
  });

  it('accepts the suggested era when 改元 happens during the skip', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s0 = start(seed, 'tang');
      const s: GameState = { ...s0, flags: [...s0.flags, 'kaigen'] };
      const n = skipYears(s, { ...data, events: [] }, 3);
      if (n.ending) continue;
      expect(n.eraPrompt).toBeUndefined();
      expect(n.eraName).not.toBe(s0.eraName);
      return;
    }
    throw new Error('every seed ended early');
  });

  it('stops when the reign ends and is deterministic', () => {
    const s = start(5);
    const a = skipYears(s, data, 200);
    const b = skipYears(s, data, 200);
    expect(a).toEqual(b);
    expect(a.ending).toBeDefined();
  });

  it('does nothing for an ended game', () => {
    const ended = skipYears(start(5), data, 200);
    expect(skipYears(ended, data, 10)).toBe(ended);
  });
});
