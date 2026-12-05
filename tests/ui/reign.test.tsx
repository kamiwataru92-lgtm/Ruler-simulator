// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { SPEED_MS } from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { advanceYear, currentPeriod, newGame } from '../../src/engine/game';
import { rulerInfo } from '../../src/engine/info';
import type { GameState } from '../../src/engine/types';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

function settled(s: GameState): GameState {
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}

function startReign(s: GameState): GameState {
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
  return s;
}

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
});

describe('speed controls', () => {
  it('has the exact speed table', () => {
    expect(SPEED_MS).toEqual({ 1: 3000, 2: 1500, 4: 750, 8: 375, 16: 187.5 });
  });

  it('starts playing at 1x: one year every 3000ms', () => {
    const s = startReign(settled(newGame(data, 42)));
    const group = screen.getByRole('group', { name: '速度' });
    expect(within(group).getByRole('button', { name: '1×' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(group).getByRole('button', { name: '16×' }).getAttribute('aria-pressed')).toBe('false');
    wait(2999);
    expect(loadGame()!.year).toBe(s.year);
    wait(1);
    expect(loadGame()!.year).toBe(s.year + 1);
  });

  it('16x advances a year every 187.5ms', () => {
    const s = startReign(settled(newGame(data, 42)));
    fireEvent.click(screen.getByRole('button', { name: '16×' }));
    expect(screen.getByRole('button', { name: '16×' }).getAttribute('aria-pressed')).toBe('true');
    wait(188);
    expect(loadGame()!.year).toBe(s.year + 1);
  });

  it('pause stops the clock and play resumes it', () => {
    const s = startReign(settled(newGame(data, 42)));
    fireEvent.click(screen.getByRole('button', { name: '一時停止' }));
    wait(SPEED_MS[1] * 3);
    expect(loadGame()!.year).toBe(s.year);
    fireEvent.click(screen.getByRole('button', { name: '再生' }));
    wait(SPEED_MS[1]);
    expect(loadGame()!.year).toBe(s.year + 1);
  });

  it('the event sheet halts the clock (speed kept); choosing resumes at the same speed', () => {
    // 出来事が待っている状態から始める
    let s = settled(newGame(data, 42));
    for (let i = 0; i < 200 && s.pending.length === 0 && !s.ending; i++) s = settled(advanceYear(s, data));
    expect(s.pending.length).toBeGreaterThan(0);
    startReign(s);
    fireEvent.click(screen.getByRole('button', { name: '4×' }));
    const sheet = screen.getByRole('dialog', { name: '出来事' });
    wait(SPEED_MS[1] * 5);
    expect(loadGame()!.year).toBe(s.year);
    expect(screen.getByRole('button', { name: '4×' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(sheet).getAllByRole('button')[0]);
    const g = loadGame()!;
    if (g.ending || g.pending.length > 0) return;
    wait(SPEED_MS[4]);
    expect(loadGame()!.year).toBe(s.year + 1);
  });

  it('次へ» runs to the next event, era prompt or end', () => {
    const s = startReign(settled(newGame(data, 42)));
    fireEvent.click(screen.getByRole('button', { name: '次へ»' }));
    const g = loadGame()!;
    expect(g.year).toBeGreaterThan(s.year);
    const stopped = g.ending !== undefined || g.pending.length > 0 || g.eraPrompt !== undefined;
    expect(stopped || g.year === s.year + 50).toBe(true);
    if (g.pending.length > 0) {
      expect(screen.getByRole('dialog', { name: '出来事' })).toBeTruthy();
      // 出来事の待ち中は次へ»で進めない
      expect((screen.getByRole('button', { name: '次へ»' }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('the … menu holds 10年おまかせ', () => {
    for (const seed of [42, 7, 11, 3, 19]) {
      cleanup();
      localStorage.clear();
      const s = startReign(settled(newGame(data, seed)));
      expect(screen.queryByRole('button', { name: '10年おまかせ' })).toBeNull();
      const more = screen.getByRole('button', { name: 'その他の操作' });
      expect(more.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(more);
      fireEvent.click(screen.getByRole('button', { name: '10年おまかせ' }));
      expect(screen.queryByRole('button', { name: '10年おまかせ' })).toBeNull();
      const g = loadGame()!;
      if (g.ending) continue;
      expect(g.year).toBe(s.year + 10);
      expect(screen.queryByRole('dialog')).toBeNull();
      return;
    }
    throw new Error('every seed ended during the skip');
  });
});

describe('reign layout', () => {
  it('shows the age big, plus year, name and reign year', () => {
    const s = startReign(settled(newGame(data, 42)));
    expect(document.querySelector('.age-big')!.textContent).toBe(`${s.age}歳`);
    const line = document.querySelector('.reign-when')!.textContent!;
    expect(line).toContain(`西暦${s.year}年`);
    expect(line).toContain(s.regnalName);
    expect(line).toContain(`在位${s.reignYear}年目`);
  });

  it('shows the address line with the modern name of the capital', () => {
    startReign(settled(newGame(data, 3, { dynastyId: 'tang' })));
    expect(document.querySelector('.address')!.textContent).toMatch(/^唐・.+（現在の.+）$/);
  });

  it('shows ruler info rows in details panels that start closed', () => {
    const s = startReign(settled(newGame(data, 42)));
    const d = data.dynasties.find((x) => x.id === s.accession.dynastyId)!;
    const panel = screen.getByText('君主').closest('details')!;
    // 最初の画面に数値と最新の記録が入るよう、情報欄は閉じた状態で始まる
    expect(panel.open).toBe(false);
    expect(screen.getByText('国').closest('details')!.open).toBe(false);
    for (const row of rulerInfo(s, d, currentPeriod(s, data))) {
      expect(within(panel).getByText(row.label)).toBeTruthy();
      expect(within(panel).getByText(row.value)).toBeTruthy();
    }
  });

  it('shows six stats and the stress in a card', () => {
    startReign(settled(newGame(data, 42)));
    const card = document.querySelector('.stats-card')!;
    expect(card.querySelectorAll('li')).toHaveLength(7);
    expect(within(card as HTMLElement).getByText('国庫')).toBeTruthy();
    expect(within(card as HTMLElement).getByText('ストレス')).toBeTruthy();
  });

  it('lists the log newest first with the age at that entry', () => {
    let s = settled(newGame(data, 42));
    s = { ...s, log: [...s.log, { reignYear: 3, year: s.year + 2, kind: 'quiet', text: '最新の記録' }] };
    s = { ...s, year: s.year + 2, reignYear: 3, age: s.age + 2 };
    startReign(s);
    expect(screen.getByRole('heading', { name: '治世の記録' })).toBeTruthy();
    const items = document.querySelectorAll('.log > li');
    expect(items[0].querySelector('.log-text')!.textContent).toBe('最新の記録');
    expect(items[0].querySelector('.log-age')!.textContent).toBe(`${s.age}歳`);
    const last = items[items.length - 1];
    expect(last.querySelector('.log-age')!.textContent).toBe(`${s.age - 2}歳`);
  });

  it('puts the sheet outside the log, with no inner log scroller', () => {
    let s = settled(newGame(data, 42));
    for (let i = 0; i < 200 && s.pending.length === 0 && !s.ending; i++) s = settled(advanceYear(s, data));
    startReign(s);
    const sheet = screen.getByRole('dialog', { name: '出来事' });
    expect(sheet.classList.contains('sheet')).toBe(true);
    expect(document.querySelector('.log')!.contains(sheet)).toBe(false);
    expect(document.querySelector('.log-scroll')).toBeNull();
    expect(document.querySelector('.app-reign')).toBeNull();
    // 操作は sticky の上部にある
    const top = document.querySelector('.reign-top')!;
    expect(top.contains(screen.getByRole('group', { name: '速度' }))).toBe(true);
  });

  it('shows the era prompt as a sheet', () => {
    startReign(newGame(data, 3, { dynastyId: 'tang' }));
    const sheet = screen.getByRole('dialog', { name: '元号を定める' });
    expect(sheet.classList.contains('sheet')).toBe(true);
    expect(within(sheet).getByRole('textbox')).toBeTruthy();
    // 即位時の元号待ち（案が eraName に入っている）でも改元の文にしない
    expect(sheet.textContent).not.toContain('改元');
  });

  it('the reign log scrolls inside its own box', () => {
    startReign(settled(newGame(loadGameData(), 42)));
    const box = screen.getByRole('region', { name: '治世の記録（スクロールできます）' });
    expect(box.classList.contains('log-box')).toBe(true);
    expect(box.querySelector('.log')).not.toBeNull();
    expect(box.tabIndex).toBe(0);
  });
});
