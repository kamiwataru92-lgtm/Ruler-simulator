// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { newGame } from '../../src/engine/game';
import type { GameState } from '../../src/engine/types';
import { saveGame } from '../../src/save';
import AccessionScreen from '../../src/ui/AccessionScreen';
import { DEATH_CARD_MS } from '../../src/ui/DeathCard';

const data = loadGameData();
const dynasty = data.dynasties.find((d) => d.id === 'netherlands')!;

function stadtholder(o: Partial<GameState> = {}): GameState {
  const s = newGame(data, 4, { dynastyId: 'netherlands' });
  return { ...s, flags: [], pending: [], ...o };
}
function begin(s: GameState) {
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
}
const text = () => document.body.textContent!;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('オランダ共和国の画面では、君主ではなく総督と書く', () => {
  it('就任の画面', () => {
    const s = stadtholder();
    const period = dynasty.periods.find((p) => p.id === s.accession.periodId)!;
    render(<AccessionScreen state={s} dynasty={dynasty} period={period} rulerTotal={400} onBegin={() => {}} onConfirmEra={() => {}} />);
    expect(text()).toContain(`あなたはオランダ共和国の第${s.accession.ordinal}代総督に就いた。`);
    expect(screen.getByText('就任時の年齢')).toBeTruthy();
    expect(text().replace('人の君主のうちの1人', '')).not.toMatch(/即位|君主/);
  });

  it('治世の画面と施策', () => {
    const s = stadtholder();
    begin({ ...s, year: s.year + 4, reignYear: 5, age: 40 });
    expect(text()).toContain('在任5年目');
    expect(screen.getByText('総督', { selector: 'summary' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '施策' }));
    expect(screen.getByRole('button', { name: /^職を譲って隠居する（辞任）/ })).toBeTruthy();
    expect(text()).not.toMatch(/即位|君主|退位|陛下/);
  });

  it('結果の画面とシェアの文', () => {
    const s = stadtholder();
    begin({ ...s, year: s.year + 9, reignYear: 10, ending: { kind: 'deposed', year: s.year + 9, age: 50, text: '職を追われた。' } });
    expect(text()).toContain(`${s.regnalName}は職を追われた`);
    act(() => void vi.advanceTimersByTime(DEATH_CARD_MS));
    expect(text()).toContain(`オランダ共和国の第${s.accession.ordinal}代総督`);
    expect(screen.getByText('罷免')).toBeTruthy();
    const share = (document.querySelector('textarea.share') as HTMLTextAreaElement).value;
    expect(share).toContain('オランダ共和国の総督になった');
    expect(share).toContain('在任9年（職を追われた）');
  });
});
