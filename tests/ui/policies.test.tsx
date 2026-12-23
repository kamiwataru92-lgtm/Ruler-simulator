// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { SPEED_MS } from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame } from '../../src/engine/game';
import { formatMoney, treasuryText, currencyAt } from '../../src/engine/money';
import { availablePolicies } from '../../src/engine/policies';
import type { GameState } from '../../src/engine/types';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

function base(seed = 42): GameState {
  const s = newGame(data, seed);
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}

function startReign(s: GameState): GameState {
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

const dynastyOf = (s: GameState) => data.dynasties.find((d) => d.id === s.accession.dynastyId)!;
const policyButton = () => screen.getByRole('button', { name: '施策' });
const sheet = () => screen.getByRole('dialog', { name: '施策' });
const openSheet = () => {
  fireEvent.click(policyButton());
  return sheet();
};
const closeSheet = () => fireEvent.click(within(sheet()).getByRole('button', { name: '閉じる' }));

// 確率なし・国庫を増やさない、使える施策を一つ
function plainPolicy(s: GameState) {
  const opt = availablePolicies(s, data).find(
    (o) => o.usable && o.policy.chance === undefined && !o.policy.success.effect.params?.treasury && o.policy.cost > 0,
  );
  if (!opt) throw new Error('no plain policy available');
  return opt.policy;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the 施策 sheet', () => {
  it('stops the clock while open and resumes on close if it was playing', () => {
    const s = startReign(base());
    const dialog = openSheet();
    expect(within(dialog).getByText('選んでいるあいだ、時間は止まっています。')).toBeTruthy();
    tick();
    tick();
    tick();
    expect(loadGame()!.year).toBe(s.year);
    closeSheet();
    expect(screen.queryByRole('dialog', { name: '施策' })).toBeNull();
    tick();
    expect(loadGame()!.year).toBe(s.year + 1);
  });

  it('stays paused after closing if it was paused before', () => {
    const s = startReign(base());
    fireEvent.click(screen.getByRole('button', { name: '一時停止' }));
    openSheet();
    closeSheet();
    tick();
    tick();
    expect(loadGame()!.year).toBe(s.year);
  });

  it('shows the treasury as money and groups policies under headings', () => {
    const s = startReign(base());
    const dialog = openSheet();
    expect(within(dialog).getByText(treasuryText(s, dynastyOf(s)))).toBeTruthy();
    expect(within(dialog).getByRole('tablist')).toBeTruthy();
    expect(within(dialog).getByRole('tab', { name: '施策' }).getAttribute('aria-selected')).toBe('true');
    expect(within(dialog).getByRole('heading', { name: '内政' })).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: '戦争' })).toBeTruthy();
  });

  it('with an empty treasury, raising a levy is free and still usable', () => {
    const s = base();
    startReign({ ...s, params: { ...s.params, treasury: 0 } });
    const dialog = openSheet();
    const levy = within(dialog).getByRole('button', { name: /臨時の税を課す/ });
    expect((levy as HTMLButtonElement).disabled).toBe(false);
    expect(levy.textContent).toContain('費用なし');
    fireEvent.click(levy);
    expect(loadGame()!.params.treasury).toBe(20);
  });

  it('shows the win chance for war policies', () => {
    const s = base();
    startReign({ ...s, params: { ...s.params, military: 50 } });
    const dialog = openSheet();
    expect(within(dialog).getAllByText('勝率 50%').length).toBeGreaterThan(0);
  });

  it('disables policies the treasury cannot pay for, with the reason', () => {
    const s = base();
    startReign({ ...s, params: { ...s.params, treasury: 0 } });
    const dialog = openSheet();
    const p = availablePolicies({ ...s, params: { ...s.params, treasury: 0 } }, data).find((o) => o.policy.cost > 0)!;
    const btn = within(dialog).getByRole('button', { name: new RegExp(p.policy.label) }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(within(btn).getByText('お金が足りません')).toBeTruthy();
  });

  it('applies a policy: spends money, logs it, shows the result, then returns to the list', () => {
    const s0 = base();
    const s = startReign({ ...s0, params: { ...s0.params, treasury: 60 } });
    const d = dynastyOf(s);
    const p = plainPolicy(s);
    const dialog = openSheet();
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(p.label) }));
    const g = loadGame()!;
    expect(g.params.treasury).toBe(60 - p.cost);
    const last = g.log[g.log.length - 1];
    expect(last.text.startsWith(`${p.label}：`)).toBe(true);
    const after = formatMoney(60 - p.cost, currencyAt(d, s.year));
    expect(within(sheet()).getByText(after)).toBeTruthy();
    const result = within(sheet()).getByRole('region', { name: '施策の結果' });
    expect(result.textContent).toContain(last.text);
    fireEvent.click(within(result).getByRole('button', { name: '続ける' }));
    expect(within(sheet()).queryByRole('region', { name: '施策の結果' })).toBeNull();
    const again = within(sheet()).getByRole('button', { name: new RegExp(p.label) }) as HTMLButtonElement;
    expect(again.disabled).toBe(true); // 使ったばかりなので使えない
    expect(within(again).getByText(/年は使えません/)).toBeTruthy();
    // 数値カードも更新される
    const stats = screen.getByRole('region', { name: '国の数値' });
    expect(within(stats).getByText(after)).toBeTruthy();
  });

  it('switches lifestyle and saves it', () => {
    startReign(base());
    const dialog = openSheet();
    fireEvent.click(within(dialog).getByRole('tab', { name: '暮らし方' }));
    const group = within(sheet()).getByRole('radiogroup', { name: '暮らし方' });
    expect(within(group).getByRole('radio', { name: /中庸/ }).getAttribute('aria-checked')).toBe('true');
    expect(within(sheet()).getByText(/ストレス 20/)).toBeTruthy();
    fireEvent.click(within(group).getByRole('radio', { name: /勤勉/ }));
    expect(loadGame()!.lifestyle).toBe('diligent');
    expect(within(group).getByRole('radio', { name: /勤勉/ }).getAttribute('aria-checked')).toBe('true');
    expect(within(group).getByRole('radio', { name: /中庸/ }).getAttribute('aria-checked')).toBe('false');
  });

  it('locks play/pause and speed while open, and unlocks them on close', () => {
    startReign(base());
    openSheet();
    // 開いている間は止まっている（再生ボタンは押せない）
    const play = screen.getByRole('button', { name: '再生' }) as HTMLButtonElement;
    expect(play.disabled).toBe(true);
    for (const v of ['1×', '2×', '4×', '8×', '16×']) {
      expect((screen.getByRole('button', { name: v }) as HTMLButtonElement).disabled, v).toBe(true);
    }
    expect((screen.getByRole('button', { name: '次へ»' }) as HTMLButtonElement).disabled).toBe(true);
    closeSheet();
    expect((screen.getByRole('button', { name: '一時停止' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: '4×' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('a policy that ends the reign closes the sheet and shows the death card, then the result', () => {
    const s0 = base();
    startReign({ ...s0, reignYear: 3 });
    const dialog = openSheet();
    fireEvent.click(within(dialog).getByRole('button', { name: /（退位）/ }));
    const g = loadGame()!;
    expect(g.ending?.kind).toBe('abdicated');
    expect(screen.queryByRole('dialog', { name: '施策' })).toBeNull();
    expect(document.querySelector('.death-card')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(document.querySelector('.death-card')).toBeNull();
    expect(screen.getByRole('region', { name: '統計との比較' })).toBeTruthy();
  });

  it('is disabled while an event sheet is open', () => {
    const s = base();
    startReign({ ...s, pending: [data.events[0].id] });
    expect(screen.getByRole('dialog', { name: '出来事' })).toBeTruthy();
    expect((policyButton() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('stats card', () => {
  it('shows the treasury as money and the stress (old saves count as 20)', () => {
    const s = base();
    const old = { ...s } as Partial<GameState>;
    delete old.stress;
    delete old.lifestyle;
    delete old.holdings;
    delete old.policyCooldowns;
    startReign(old as GameState);
    const stats = screen.getByRole('region', { name: '国の数値' });
    expect(within(stats).getByText(treasuryText(s, dynastyOf(s)))).toBeTruthy();
    expect(within(stats).getByText('ストレス')).toBeTruthy();
    expect(within(stats).getByText('ストレス').closest('li')!.textContent).toContain('20');
  });

  it('shows the key numbers inside the sheet and updates them right after a policy', () => {
    const s = base();
    startReign({ ...s, params: { treasury: 0, military: 61, popularity: 50, court: 62, health: 63, heir: 64 } });
    const dialog = openSheet();
    const stats = within(dialog).getByRole('list', { name: 'いまの国の状態' });
    for (const label of ['民心', '軍事力', '臣下の支持', '健康', 'ストレス']) {
      expect(within(stats).getByText(label)).toBeTruthy();
    }
    expect(within(stats).getByText('50')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /臨時の税を課す/ }));
    // 臨時の税：民心 −12
    expect(within(stats).getByText('38')).toBeTruthy();
  });

  it('returns to the same place in the list after 続ける', () => {
    const s = base();
    startReign({ ...s, params: { ...s.params, treasury: 0 } });
    const dialog = openSheet();
    const frame = dialog.closest('.sheet') as HTMLElement;
    frame.scrollTop = 420;
    fireEvent.click(within(dialog).getByRole('button', { name: /臨時の税を課す/ }));
    frame.scrollTop = 0; // 結果の表示で位置が変わったとする
    fireEvent.click(within(dialog).getByRole('button', { name: '続ける' }));
    expect(frame.scrollTop).toBe(420);
  });
});
