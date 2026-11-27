// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGameData } from '../src/engine/data';
import { advanceYear, fastForward, newGame } from '../src/engine/game';
import { applyChoice } from '../src/engine/events';
import { clearGame, loadGame, saveGame } from '../src/save';
import { makeState } from './helpers';

const KEY = 'king-sim:save:v1';
const data = loadGameData();

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('save/load', () => {
  it('round trip', () => {
    const s = makeState({ flags: ['a'], usedEvents: ['x'] });
    saveGame(s);
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(loadGame()).toEqual(s);
  });

  it('returns null when nothing stored', () => {
    expect(loadGame()).toBeNull();
  });

  it('clearGame removes the save', () => {
    saveGame(makeState());
    clearGame();
    expect(loadGame()).toBeNull();
  });

  it('corrupt returns null', () => {
    localStorage.setItem(KEY, '{not json');
    expect(loadGame()).toBeNull();
  });

  it('non-object returns null', () => {
    for (const v of ['null', '42', '"x"', '[]']) {
      localStorage.setItem(KEY, v);
      expect(loadGame()).toBeNull();
    }
  });

  it('wrong version returns null', () => {
    localStorage.setItem(KEY, JSON.stringify({ ...makeState(), version: 2 }));
    expect(loadGame()).toBeNull();
  });

  it('missing required fields returns null', () => {
    for (const k of ['accession', 'params', 'hidden', 'pending', 'log', 'rngState']) {
      const o: Record<string, unknown> = { ...makeState() };
      delete o[k];
      localStorage.setItem(KEY, JSON.stringify(o));
      expect(loadGame()).toBeNull();
    }
  });

  it('swallows storage errors', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveGame(makeState())).not.toThrow();
    vi.restoreAllMocks();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(loadGame()).toBeNull();
    vi.restoreAllMocks();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => clearGame()).not.toThrow();
  });

  it('reload mid-event keeps pending', () => {
    let s = newGame(data, 1);
    let found: ReturnType<typeof newGame> | null = null;
    for (let seed = 1; seed <= 200 && !found; seed++) {
      const t = fastForward(newGame(data, seed), data, 60);
      if (t.pending.length > 0) {
        const ev = data.events.find((e) => e.id === t.pending[0])!;
        if (!ev.repeatable && !t.ending) found = t;
      }
    }
    expect(found).not.toBeNull();
    s = found!;
    const id = s.pending[0];
    saveGame(s);
    const loaded = loadGame()!;
    expect(loaded.pending).toContain(id);
    const ev = data.events.find((e) => e.id === id)!;
    let after = applyChoice(loaded, ev, ev.choices[0].id);
    expect(after.pending).not.toContain(id);
    expect(after.usedEvents.filter((x) => x === id)).toHaveLength(1);
    for (let i = 0; i < 40 && !after.ending; i++) {
      after = advanceYear(after, data);
      expect(after.pending).not.toContain(id);
      if (after.pending.length > 0) {
        const e = data.events.find((x) => x.id === after.pending[0])!;
        after = applyChoice(after, e, e.choices[0].id);
      }
    }
    expect(after.usedEvents.filter((x) => x === id)).toHaveLength(1);
  });
});
