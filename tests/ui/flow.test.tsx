// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { applyChoice } from '../../src/engine/events';
import { fastForward, newGame } from '../../src/engine/game';
import { posthumousTitle } from '../../src/engine/posthumous';
import { restoreRng } from '../../src/engine/rng';
import { reignLength } from '../../src/engine/stats';
import type { GameState } from '../../src/engine/types';
import ResultScreen from '../../src/ui/ResultScreen';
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

  it('resuming an ended game shows the same call name as posthumousTitle', () => {
    const data = loadGameData();
    let s: GameState = newGame(data, 777);
    for (let i = 0; i < 1000 && !s.ending; i++) {
      s = fastForward(s, data, 200);
      while (s.pending.length > 0 && !s.ending) {
        const ev = data.events.find((e) => e.id === s.pending[0])!;
        s = applyChoice(s, ev, ev.choices[0].id);
      }
    }
    expect(s.ending).toBeDefined();
    const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;
    const expected = posthumousTitle(s, d, data.names[d.namesFile], restoreRng(s.rngState)).callName;
    saveGame(s);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(expected);
    expect(screen.getByText(`あなたの在位：${reignLength(s)}年`)).toBeTruthy();
  });

  it('result timeline does not repeat the ending text of a choice that ended the reign', () => {
    const data = loadGameData();
    const s0 = newGame(data, 42);
    const d = data.dynasties.find((x) => x.id === s0.accession.dynastyId)!;
    const endText = '玉座を降り、寺に入った。寺の者は誰も喜ばなかった。';
    const s: GameState = {
      ...s0,
      log: [
        ...s0.log,
        { reignYear: 1, year: s0.year, kind: 'event', text: '橋を架けた。' },
        { reignYear: 1, year: s0.year, kind: 'event', text: endText },
      ],
      ending: { kind: 'abdicated', year: s0.year, age: s0.age, text: endText },
    };
    render(
      <ResultScreen
        state={s}
        dynasty={d}
        period={d.periods[0]}
        title={{ callName: 'テスト', demoted: false, verdict: 'ordinary' }}
        rulerTotal={1}
        onRestart={() => {}}
      />,
    );
    expect(screen.getAllByText(endText)).toHaveLength(1);
    expect(screen.getByText('橋を架けた。')).toBeTruthy();
  });

  it('no continue button without a save', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: '続きから' })).toBeNull();
  });
});
