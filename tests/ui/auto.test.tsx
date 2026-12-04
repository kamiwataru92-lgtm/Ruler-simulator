// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { SPEED_MS } from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame } from '../../src/engine/game';
import type { GameState } from '../../src/engine/types';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

function settled(s: GameState): GameState {
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}

// 治世画面から始める（自動進行の確認用）。治世画面に入ると 1× で再生が始まる
function startReign(seed: number): GameState {
  const s = settled(newGame(data, seed));
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
  return s;
}

function tick() {
  act(() => {
    vi.advanceTimersByTime(SPEED_MS[1]);
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('auto advance (playing at 1x)', () => {
  it('advances one year per interval until something needs the player', () => {
    const s = startReign(42);
    let years = 0;
    for (let i = 0; i < 200; i++) {
      const g = loadGame()!;
      if (g.ending || g.pending.length > 0 || g.eraPrompt) break;
      const before = g.year;
      tick();
      const after = loadGame()!.year;
      expect(after - before).toBeLessThanOrEqual(1);
      years += after - before;
    }
    expect(years).toBeGreaterThan(0);
    expect(loadGame()!.year).toBe(s.year + years);
  });

  it('stops while an event waits for a choice, then resumes after choosing', () => {
    startReign(42);
    let card: HTMLElement | null = null;
    for (let i = 0; i < 300 && !card; i++) {
      tick();
      const g = loadGame()!;
      if (g.ending) return; // このシードで出来事の前に崩御したら確かめられない
      if (g.eraPrompt) fireEvent.click(within(screen.getByRole('dialog', { name: '元号を定める' })).getByRole('button'));
      card = screen.queryByRole('dialog', { name: '出来事' });
    }
    expect(card).not.toBeNull();
    const waitingYear = loadGame()!.year;
    tick();
    tick();
    tick();
    expect(loadGame()!.year).toBe(waitingYear);
    fireEvent.click(within(card!).getAllByRole('button')[0]);
    const g = loadGame()!;
    if (g.ending || g.pending.length > 0) return;
    tick();
    expect(loadGame()!.year).toBe(waitingYear + 1);
  });

  it('the pause button halts the clock', () => {
    const s = startReign(42);
    fireEvent.click(screen.getByRole('button', { name: '一時停止' }));
    tick();
    tick();
    expect(loadGame()!.year).toBe(s.year);
    expect(screen.getByRole('button', { name: '再生' })).toBeTruthy();
  });
});

describe('reign layout', () => {
  it('keeps the controls in the sticky top, outside the log', () => {
    startReign(42);
    const log = document.querySelector('.log');
    const top = document.querySelector('.reign-top');
    expect(log).not.toBeNull();
    expect(top).not.toBeNull();
    expect(log!.contains(screen.getByRole('button', { name: '次へ»' }))).toBe(false);
    expect(top!.contains(screen.getByRole('button', { name: '次へ»' }))).toBe(true);
  });
});

describe('10-year skip', () => {
  it('skips ten years in one tap, choosing events automatically', () => {
    for (const seed of [42, 7, 11, 3, 19]) {
      cleanup();
      localStorage.clear();
      const s = startReign(seed);
      fireEvent.click(screen.getByRole('button', { name: 'その他の操作' }));
      fireEvent.click(screen.getByRole('button', { name: '10年おまかせ' }));
      const g = loadGame()!;
      if (g.ending) continue;
      expect(g.year).toBe(s.year + 10);
      expect(screen.queryByRole('dialog', { name: '出来事' })).toBeNull();
      expect((screen.getByRole('button', { name: '次へ»' }) as HTMLButtonElement).disabled).toBe(false);
      return;
    }
    throw new Error('every seed ended during the skip');
  });
});
