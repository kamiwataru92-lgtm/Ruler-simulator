// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { AUTO_INTERVAL_MS } from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame } from '../../src/engine/game';
import type { GameState } from '../../src/engine/types';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

function settled(s: GameState): GameState {
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}

// 治世画面から始める（オートの確認用）
function startReign(seed: number): GameState {
  const s = settled(newGame(data, seed));
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
  return s;
}

function tick() {
  act(() => {
    vi.advanceTimersByTime(AUTO_INTERVAL_MS);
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

describe('auto mode', () => {
  it('advances one year per interval until something needs the player', () => {
    const s = startReign(42);
    fireEvent.click(screen.getByRole('button', { name: 'オート' }));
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
    fireEvent.click(screen.getByRole('button', { name: 'オート' }));
    let card: HTMLElement | null = null;
    for (let i = 0; i < 300 && !card; i++) {
      tick();
      const g = loadGame()!;
      if (g.ending) return; // このシードで出来事の前に崩御したら確かめられない
      if (g.eraPrompt) fireEvent.click(within(screen.getByRole('region', { name: '元号を定める' })).getByRole('button'));
      card = screen.queryByRole('region', { name: '出来事' });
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

  it('the stop button halts auto mode', () => {
    const s = startReign(42);
    fireEvent.click(screen.getByRole('button', { name: 'オート' }));
    fireEvent.click(screen.getByRole('button', { name: 'オート停止' }));
    tick();
    tick();
    expect(loadGame()!.year).toBe(s.year);
    expect(screen.getByRole('button', { name: 'オート' })).toBeTruthy();
  });
});

describe('reign layout', () => {
  it('keeps choices and buttons outside the scrolling log', () => {
    startReign(42);
    const log = document.querySelector('.log-scroll');
    const dock = document.querySelector('.dock');
    expect(log).not.toBeNull();
    expect(dock).not.toBeNull();
    expect(log!.contains(screen.getByRole('button', { name: '次の年へ' }))).toBe(false);
    expect(dock!.contains(screen.getByRole('button', { name: '次の年へ' }))).toBe(true);
    expect(log!.querySelector('.log')).not.toBeNull();
  });
});

describe('10-year skip', () => {
  it('skips ten years in one tap, choosing events automatically', () => {
    for (const seed of [42, 7, 11, 3, 19]) {
      cleanup();
      localStorage.clear();
      const s = startReign(seed);
      fireEvent.click(screen.getByRole('button', { name: '10年おまかせ' }));
      const g = loadGame()!;
      if (g.ending) continue;
      expect(g.year).toBe(s.year + 10);
      expect(screen.queryByRole('region', { name: '出来事' })).toBeNull();
      expect(screen.getByRole('button', { name: '次の年へ' })).toBeTruthy();
      return;
    }
    throw new Error('every seed ended during the skip');
  });
});
