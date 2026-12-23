// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { newGame } from '../../src/engine/game';
import { landOf } from '../../src/engine/land';
import type { GameState, WorldState } from '../../src/engine/types';
import { startWorld } from '../../src/engine/world';
import { loadGame, saveGame } from '../../src/save';

const data = loadGameData();

// その王朝・その年に即位したばかりの君主
function reign(dynastyId: string, year: number, o: Partial<GameState> = {}): GameState {
  let s = newGame(data, 3, { dynastyId });
  if (s.eraPrompt) s = confirmEra(s, s.eraPrompt.suggestion);
  const d = data.dynasties.find((x) => x.id === dynastyId)!;
  const periodId = [...d.periods].reverse().find((p) => p.from <= year)!.id;
  return {
    ...s, accession: { ...s.accession, year, periodId }, year, age: 30, pending: [], flags: [],
    params: { ...s.params, treasury: 60, military: 60, popularity: 60, court: 60, health: 80 }, ...o,
  };
}
const withWorld = (s: GameState, edit: (w: WorldState) => void): GameState => {
  const world = startWorld(s, data)!;
  edit(world);
  return { ...s, world };
};
function begin(s: GameState) {
  saveGame(s);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '続きから' }));
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const openMap = () => fireEvent.click(screen.getByRole('button', { name: /^地図を開く/ }));
const sheet = () => within(screen.getByRole('dialog', { name: '領土の地図' }));
const worldTab = () => sheet().getByRole('tab', { name: /^世界/ });
const press = (name: RegExp | string) => fireEvent.click(sheet().getByRole('button', { name }));
const panel = (name: string) => within(sheet().getByRole('region', { name }));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('世界地図', () => {
  it('「世界」に切り替え、地域を選んで船団を出すと、保存される。閉じるとまた時間が進む', () => {
    begin(reign('france', 1700));
    openMap();
    expect(sheet().getByRole('tab', { name: '西ヨーロッパ' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(worldTab());
    expect(worldTab().getAttribute('aria-selected')).toBe('true');
    press('マダガスカル（現地の人びとの土地）');
    const p = panel('マダガスカル');
    expect(p.getByRole('heading', { name: /マダガスカル/ })).toBeTruthy();
    expect(p.getByText(/米と牛/)).toBeTruthy();
    fireEvent.click(p.getByRole('button', { name: /^商館を置く/ }));
    expect(p.getByRole('status').textContent).toContain('商館を置く船団を出した');
    expect(loadGame()!.world!.fleet).toMatchObject({ target: 'madagascar', goal: 'post' });
    expect(loadGame()!.params.treasury).toBe(52);
    expect(p.getByRole('button', { name: /^船団を呼び戻す/ })).toBeTruthy();
    wait(9000);
    expect(loadGame()!.year).toBe(1700);
    press('閉じる');
    wait(3000);
    expect(loadGame()!.year).toBe(1701);
  });

  it('1550年のイングランドは、船団を整えるまで地図が出ない。整えると開き、国庫が減る', () => {
    begin(reign('england', 1550));
    openMap();
    fireEvent.click(worldTab());
    expect(sheet().queryByRole('region', { name: /^世界地図/ })).toBeNull();
    expect(sheet().getByText(/1600年/)).toBeTruthy();
    press(/^外洋へ船団を出す/);
    expect(sheet().getByRole('region', { name: /^世界地図/ })).toBeTruthy();
    expect(sheet().getByRole('status').textContent).toContain('外洋へ出る船団を整えた');
    expect(loadGame()!.params.treasury).toBe(52);
    expect(loadGame()!.world!.routes).toEqual(['newfoundland']);
  });

  it('お金が足りなければ、外洋へは出られない', () => {
    begin(reign('england', 1550, { params: { ...reign('england', 1550).params, treasury: 7 } }));
    openMap();
    fireEvent.click(worldTab());
    const b = sheet().getByRole('button', { name: /^外洋へ船団を出す/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.textContent).toContain('お金が足りません');
  });

  it('海へ出ない国と、まだ早い年には「世界」の切り替えがない', () => {
    begin(reign('tang', 700));
    openMap();
    expect(sheet().queryByRole('tab')).toBeNull();
    cleanup();
    localStorage.clear();
    begin(reign('england', 1300));
    openMap();
    expect(sheet().queryByRole('tab')).toBeNull();
  });

  it('植民地の数・守れる数・収入・不満が見え、治め方を選ぶと保存される', () => {
    begin(reign('spain', 1600));
    openMap();
    fireEvent.click(worldTab());
    const stats = within(sheet().getByRole('list', { name: '海外のようす' }));
    const value = (label: string) => stats.getByText(label).closest('li')!.textContent!.replace(label, '');
    expect(value('植民地・商館')).toBe('11・2');
    expect(value('守る／守れる')).toBe('12／11');
    expect(value('年の収入')).toMatch(/^[+−]\d+$/);
    expect(value('不満')).toBe('20');
    // 守れる数を超えたときだけ、何が起きるかを書く
    expect(sheet().getByText(/守れる数を超えている/)).toBeTruthy();
    const rules = within(sheet().getByRole('radiogroup', { name: '植民地の治め方' }));
    expect((rules.getByRole('radio', { name: 'ふつう' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(rules.getByRole('radio', { name: 'しぼり取る' }));
    expect(loadGame()!.world!.rule).toBe('squeeze');
    expect(sheet().getByText(/不満と悪名が毎年たまる/)).toBeTruthy();
  });

  it('植民地がなければ、治め方は出ない', () => {
    begin(reign('england', 1600));
    openMap();
    fireEvent.click(worldTab());
    expect(sheet().queryByRole('radiogroup')).toBeNull();
    expect(sheet().queryByText(/守れる数を超えている/)).toBeNull();
  });

  it('できない命令は押せず、理由が出る。キーボードでも地域を選べる', () => {
    begin(reign('portugal', 1430));
    openMap();
    fireEvent.click(worldTab());
    fireEvent.keyDown(sheet().getAllByRole('button', { name: '海図のない海（航路なし）' }).at(-1)!, { key: 'Enter' });
    const b = sheet().getByRole('button', { name: /^船団を出して探検する/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.textContent).toContain('となりの海まで航路がありません');
  });

  it('植民地に反乱や攻撃があれば、その地域を選んで世界から開く。本国の反乱があれば本国が先', () => {
    const s = withWorld(reign('spain', 1600), (w) => {
      w.held.chile = { level: 'colony', trouble: { kind: 'revolt', since: 1, strength: 2 } };
    });
    begin(s);
    expect(screen.getByRole('button', { name: /^地図を開く（.*海外の反乱・攻撃1）/ })).toBeTruthy();
    openMap();
    expect(worldTab().getAttribute('aria-selected')).toBe('true');
    expect(panel('チリ').getByRole('button', { name: /^兵を送って鎮める/ })).toBeTruthy();
    cleanup();
    localStorage.clear();
    begin({ ...s, land: { ...landOf(s, data), aragon: { status: 'revolt', since: 1 } } });
    openMap();
    expect(worldTab().getAttribute('aria-selected')).toBe('false');
    expect(worldTab().textContent).toContain('反乱・攻撃1');
  });

  it('手放した地域は、選んだまま持ち主のない地域に変わる', () => {
    begin(reign('netherlands', 1650));
    openMap();
    fireEvent.click(worldTab());
    press('マラッカ（自国の植民地）');
    fireEvent.click(panel('マラッカ').getByRole('button', { name: /^独立を認める/ }));
    expect(panel('マラッカ').getByRole('status').textContent).toContain('独立を認めた');
    expect(sheet().getByRole('button', { name: 'マラッカ（独立した国）' }).getAttribute('aria-pressed')).toBe('true');
    expect(loadGame()!.world!.held.malacca).toBeUndefined();
  });

  it('切り替えた地図は、閉じて開き直しても同じ', () => {
    begin(reign('france', 1700));
    openMap();
    fireEvent.click(worldTab());
    press('閉じる');
    openMap();
    expect(worldTab().getAttribute('aria-selected')).toBe('true');
  });
});

describe('小さい地図と国の情報', () => {
  it('国の格に海外が入り、海外の数が出る', () => {
    begin(reign('portugal', 1550));
    const mini = screen.getByRole('button', { name: /^地図を開く/ });
    expect(mini.getAttribute('aria-label')).toMatch(/^地図を開く（大国・海外\d+）$/);
    expect(mini.textContent).toMatch(/海外\d+/);
    const row = screen.getByText('海外').closest('div')!;
    expect(row.textContent).toMatch(/植民地\d+・商館\d+（年[+−]\d+）/);
  });

  it('海外を持たなければ、数は出ない', () => {
    begin(reign('tang', 700));
    expect(screen.getByRole('button', { name: /^地図を開く/ }).textContent).not.toContain('海外');
    expect(screen.queryByText('海外')).toBeNull();
  });
});

describe('結果画面', () => {
  const end = (s: GameState): GameState => ({ ...s, ending: { kind: 'natural', year: s.year + 10, age: 40, text: '終' } });
  const result = () => {
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    return within(screen.getByRole('region', { name: '海の向こう' }));
  };

  it('継いだ数と残した数、得た土地・失った土地、犠牲についての一文が出る', () => {
    begin(
      end(
        withWorld(reign('france', 1700), (w) => {
          w.held.madagascar = { level: 'colony' };
          delete w.held.canada;
          w.victims = 12;
        }),
      ),
    );
    const r = result();
    expect(r.getByText(/^植民地5・商館5を継ぎ、植民地5・商館5を残した。$/)).toBeTruthy();
    expect(r.getByText('得た土地：マダガスカル')).toBeTruthy();
    expect(r.getByText('失った土地：カナダ')).toBeTruthy();
    expect(r.getByText(/命/)).toBeTruthy();
  });

  it('何も持たずに終わったときは、一文だけ。犠牲がなければ、そのことは書かない', () => {
    begin(end(reign('england', 1600)));
    const r = result();
    expect(r.getByText('海の向こうには何も持たないまま、治世を終えた。')).toBeTruthy();
    expect(r.queryByText(/命/)).toBeNull();
    expect(r.queryByText(/得た土地/)).toBeNull();
  });

  it('海へ出なかった君主には、節そのものがない', () => {
    begin(end(reign('tang', 700)));
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(screen.queryByRole('region', { name: '海の向こう' })).toBeNull();
    cleanup();
    localStorage.clear();
    begin(end(reign('england', 1550)));
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(screen.queryByRole('region', { name: '海の向こう' })).toBeNull();
  });
});
