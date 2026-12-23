// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame } from '../../src/engine/game';
import { landOf } from '../../src/engine/land';
import type { GameState } from '../../src/engine/types';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

function tang(o: Partial<GameState> = {}): GameState {
  let s = newGame(data, 3, { dynastyId: 'tang' });
  if (s.eraPrompt) s = confirmEra(s, s.eraPrompt.suggestion);
  const year = 700;
  return { ...s, accession: { ...s.accession, year, periodId: 'early' }, year, age: 30, params: { ...s.params, treasury: 60, military: 60 }, ...o };
}
function begin(s: GameState) {
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const openMap = () => fireEvent.click(screen.getByRole('button', { name: /^地図を開く/ }));
const sheet = () => within(screen.getByRole('dialog', { name: '領土の地図' }));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('領土の地図', () => {
  it('小さい地図は国の格を示し、押すと大きく開いて時間が止まる。閉じるとまた進む', () => {
    begin(tang());
    expect(screen.getByRole('button', { name: '地図を開く（覇権国）' })).toBeTruthy();
    openMap();
    expect(sheet().getByRole('heading', { name: /唐.*覇権国/ })).toBeTruthy();
    wait(12000);
    expect(loadGame()!.year).toBe(700);
    fireEvent.click(sheet().getByRole('button', { name: '閉じる' }));
    expect(screen.queryByRole('dialog', { name: '領土の地図' })).toBeNull();
    wait(3000);
    expect(loadGame()!.year).toBe(701);
  });

  it('止めていたときは、閉じても止まったまま。Esc でも閉じる', () => {
    begin(tang());
    fireEvent.click(screen.getByRole('button', { name: '一時停止' }));
    openMap();
    fireEvent.keyDown(screen.getByRole('dialog', { name: '領土の地図' }), { key: 'Escape' });
    wait(9000);
    expect(loadGame()!.year).toBe(700);
  });

  it('州を選んで遠征を命じると、遠征中になり、保存される', () => {
    begin(tang());
    openMap();
    fireEvent.click(sheet().getByRole('button', { name: '満洲（国の外）' }));
    fireEvent.click(sheet().getByRole('button', { name: /^遠征する/ }));
    expect(sheet().getByRole('status').textContent).toContain('満洲への遠征を命じた');
    expect(sheet().getByRole('button', { name: '満洲（遠征中）' })).toBeTruthy();
    expect(loadGame()!.campaign?.target).toBe('manchuria');
  });

  it('できない命令は押せず、理由が出る。キーボードでも州を選べる', () => {
    begin(tang({ params: { ...tang().params, treasury: 0 } }));
    openMap();
    fireEvent.keyDown(sheet().getByRole('button', { name: '満洲（国の外）' }), { key: 'Enter' });
    const b = sheet().getByRole('button', { name: /^遠征する/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.textContent).toContain('お金が足りません');
  });

  it('都の州の説明は、西洋では朝廷ではなく宮廷になる', () => {
    begin(tang());
    openMap();
    expect(sheet().getByText(/^朝廷のある州/)).toBeTruthy();
    cleanup();
    localStorage.clear();
    begin(newGame(data, 3, { dynastyId: 'france' }));
    openMap();
    expect(sheet().getByText(/^宮廷のある州/)).toBeTruthy();
  });

  it('反乱があれば、その州を選んだ状態で開く', () => {
    const s = tang();
    begin({ ...s, land: { ...landOf(s, data), hebei: { status: 'revolt', since: 1 } } });
    openMap();
    expect(sheet().getByRole('heading', { name: /河北/ })).toBeTruthy();
    expect(sheet().getByRole('button', { name: /^兵で鎮める/ })).toBeTruthy();
  });

  it('出来事に答えるまでは開けない', () => {
    begin(tang({ pending: ['gen-war-001'] }));
    expect((screen.getByRole('button', { name: /^地図を開く/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('結果画面に、格の変化と得た州・失った州が出る', () => {
    const s = tang();
    const land = { ...landOf(s, data), manchuria: { status: 'own' as const } };
    begin({ ...s, land, ending: { kind: 'natural', year: 700, age: 30, text: '終' } });
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    const r = within(screen.getByRole('region', { name: '領土' }));
    expect(r.getByText('覇権国を継ぎ、覇権国のまま治世を終えた。')).toBeTruthy();
    expect(r.getByText('得た州：満洲')).toBeTruthy();
    expect(r.getByText('失った州：なし')).toBeTruthy();
  });
});
