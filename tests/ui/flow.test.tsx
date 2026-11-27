// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { newGame } from '../../src/engine/game';
import { loadGame, saveGame } from '../../src/save';

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI flow', () => {
  it('full run reaches result', () => {
    vi.spyOn(Date, 'now').mockReturnValue(20261128);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '即位する' }));
    expect(screen.getByText(/歴代\d+人の君主のうちの1人/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '治世を始める' }));

    let reached = false;
    for (let i = 0; i < 2000; i++) {
      if (screen.queryByText(/として歴史に記録された/)) {
        reached = true;
        break;
      }
      const card = screen.queryByRole('region', { name: '出来事' });
      if (card) {
        fireEvent.click(within(card).getAllByRole('button')[0]);
      } else {
        fireEvent.click(screen.getByRole('button', { name: '次の年へ' }));
      }
      expect(loadGame()).not.toBeNull();
    }
    expect(reached).toBe(true);
    expect(screen.getByRole('button', { name: 'もう一度即位する' })).toBeTruthy();
    expect(screen.getByText(/あなたの在位：\d+年/)).toBeTruthy();
  });

  it('resume shows continue', () => {
    const data = loadGameData();
    saveGame(newGame(data, 42));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    expect(screen.getByRole('button', { name: '次の年へ' })).toBeTruthy();
    expect(screen.getByText('国庫')).toBeTruthy();
  });

  it('resume drops pending events missing from the data', () => {
    const data = loadGameData();
    const s = newGame(data, 42);
    saveGame({ ...s, pending: ['no-such-event'] });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    fireEvent.click(screen.getByRole('button', { name: '次の年へ' }));
    expect(loadGame()?.year).toBe(s.year + 1);
  });

  it('no continue button without a save', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: '続きから' })).toBeNull();
  });
});
