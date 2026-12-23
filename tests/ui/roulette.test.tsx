// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { endingHeadline } from '../../src/engine/info';
import { newGame } from '../../src/engine/game';
import type { GameState } from '../../src/engine/types';
import DeathCard, { DEATH_CARD_MS } from '../../src/ui/DeathCard';
import Roulette, { ROULETTE_HOLD_MS, ROULETTE_MS, ROULETTE_START_MS, rouletteCandidates } from '../../src/ui/Roulette';
import { accessionPeriod, rulerTotalOf } from '../../src/ui/labels';
import { saveGame } from '../../src/save';

const data = loadGameData();

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('rouletteCandidates', () => {
  it('is weighted by rulerCount across all periods and labels equal names once', () => {
    const c = rouletteCandidates(data);
    expect(c.reduce((a, x) => a + x.weight, 0)).toBe(rulerTotalOf(data));
    expect(c.every((x) => x.name.length > 0 && x.weight > 0)).toBe(true);
    for (const x of c) expect(x.period).not.toBe(x.name);
  });
});

describe('Roulette', () => {
  const final = { name: '唐', period: '盛唐', weight: 1 };

  it('spins from 60ms, keeps changing, and stops on the final name', () => {
    const onDone = vi.fn();
    const { container } = render(<Roulette candidates={rouletteCandidates(data)} final={final} onDone={onDone} />);
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      wait(ROULETTE_START_MS);
      seen.add(container.textContent ?? '');
    }
    expect(seen.size).toBeGreaterThan(1);
    wait(ROULETTE_MS);
    expect(container.textContent).toContain('唐');
    expect(container.textContent).toContain('盛唐');
    expect(onDone).not.toHaveBeenCalled();
    wait(ROULETTE_HOLD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('唐');
  });

  it('skip stops at once on the final name', () => {
    const onDone = vi.fn();
    const { container } = render(<Roulette candidates={rouletteCandidates(data)} final={final} onDone={onDone} />);
    wait(100);
    fireEvent.click(screen.getByRole('button', { name: 'スキップ' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('唐');
    wait(ROULETTE_MS + ROULETTE_HOLD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('with reduced motion shows the final name only, then finishes', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const onDone = vi.fn();
    const { container } = render(<Roulette candidates={rouletteCandidates(data)} final={final} onDone={onDone} />);
    expect(container.textContent).toContain('唐');
    wait(ROULETTE_HOLD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('App accession roulette', () => {
  it('即位する spins, stops on the newGame dynasty, then shows the accession screen', () => {
    vi.spyOn(Date, 'now').mockReturnValue(4);
    const s = newGame(data, 4);
    const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '即位する' }));
    expect(screen.queryByText(/歴代\d+人の君主のうちの1人/)).toBeNull();
    wait(ROULETTE_MS);
    expect(document.body.textContent).toContain(d.name);
    expect(document.body.textContent).toContain(accessionPeriod(s, d).label);
    expect(screen.queryByText(/歴代\d+人の君主のうちの1人/)).toBeNull();
    wait(ROULETTE_HOLD_MS);
    expect(screen.getByText(/歴代\d+人の君主のうちの1人/)).toBeTruthy();
  });

  it('スキップ goes straight to the accession screen', () => {
    vi.spyOn(Date, 'now').mockReturnValue(4);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '即位する' }));
    fireEvent.click(screen.getByRole('button', { name: 'スキップ' }));
    expect(screen.getByText(/歴代\d+人の君主のうちの1人/)).toBeTruthy();
  });
});

function endedGame(): GameState {
  const base = newGame(data, 42);
  const s = base.eraPrompt ? confirmEra(base, base.eraPrompt.suggestion) : base;
  return { ...s, ending: { kind: 'natural', year: s.year + 5, age: s.age + 5, text: '崩御した。' } };
}

describe('DeathCard', () => {
  it('shows the headline and continues on tap', () => {
    const onContinue = vi.fn();
    render(<DeathCard headline={{ title: '大楽帝は崩御した', sub: '在位5年・享年30歳' }} onContinue={onContinue} />);
    expect(screen.getByText('大楽帝は崩御した')).toBeTruthy();
    expect(screen.getByText('在位5年・享年30歳')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('continues by itself after 4 seconds', () => {
    const onContinue = vi.fn();
    render(<DeathCard headline={{ title: 'a', sub: 'b' }} onContinue={onContinue} />);
    wait(DEATH_CARD_MS - 1);
    expect(onContinue).not.toHaveBeenCalled();
    wait(1);
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('resuming an ended save shows the death card, then the result on tap', () => {
    const s = endedGame();
    saveGame(s);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    const h = endingHeadline(s, data.dynasties.find((d) => d.id === s.accession.dynastyId)!);
    expect(screen.getByText(h.title)).toBeTruthy();
    expect(screen.getByText(h.sub)).toBeTruthy();
    expect(screen.queryByText(/として歴史に記録された/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(screen.getByText(/として歴史に記録された/)).toBeTruthy();
  });

  it('the death card gives way to the result after 4 seconds', () => {
    saveGame(endedGame());
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    wait(DEATH_CARD_MS);
    expect(screen.getByText(/として歴史に記録された/)).toBeTruthy();
  });
});
