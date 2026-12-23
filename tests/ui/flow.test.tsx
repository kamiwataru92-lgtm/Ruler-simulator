// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App';
import { loadGameData } from '../../src/engine/data';
import { confirmEra } from '../../src/engine/era';
import { applyChoice } from '../../src/engine/events';
import { fastForward, newGame } from '../../src/engine/game';
import { posthumousTitle } from '../../src/engine/posthumous';
import { restoreRng } from '../../src/engine/rng';
import { reignLength } from '../../src/engine/stats';
import type { GameState, PosthumousTitle } from '../../src/engine/types';
import ResultScreen from '../../src/ui/ResultScreen';
import { loadGame, saveGame } from '../../src/save';

beforeEach(() => {
  localStorage.clear();
});

// 元号の入力待ちがあれば案のまま確定しておく（治世画面から始めたいテスト用）
function settled(s: GameState): GameState {
  return s.eraPrompt ? confirmEra(s, s.eraPrompt.suggestion) : s;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI flow', () => {
  it('full run reaches result', () => {
    vi.spyOn(Date, 'now').mockReturnValue(20261128);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '即位する' }));
    fireEvent.click(screen.getByRole('button', { name: 'スキップ' }));
    expect(screen.getByText(/歴代\d+人の君主のうちの1人/)).toBeTruthy();
    fireEvent.click(
      screen.queryByRole('button', { name: 'この元号で治世を始める' }) ??
        screen.getByRole('button', { name: '治世を始める' }),
    );

    let reached = false;
    let sawDeathCard = false;
    for (let i = 0; i < 2000; i++) {
      if (screen.queryByText(/として歴史に記録された/)) {
        reached = true;
        break;
      }
      const cont = screen.queryByRole('button', { name: '続ける' });
      if (cont) {
        sawDeathCard = true;
        fireEvent.click(cont);
        continue;
      }
      const eraCard = screen.queryByRole('dialog', { name: '元号を定める' });
      const card = screen.queryByRole('dialog', { name: '出来事' });
      if (eraCard) {
        fireEvent.click(within(eraCard).getByRole('button'));
      } else if (card) {
        fireEvent.click(within(card).getAllByRole('button')[0]);
      } else {
        fireEvent.click(screen.getByRole('button', { name: '次へ»' }));
      }
      expect(loadGame()).not.toBeNull();
    }
    expect(reached).toBe(true);
    expect(sawDeathCard).toBe(true);
    expect(screen.getByRole('button', { name: 'もう一度即位する' })).toBeTruthy();
    expect(screen.getByText(/あなたの在位：\d+年/)).toBeTruthy();
  });

  it('resume shows continue', () => {
    const data = loadGameData();
    saveGame(settled(newGame(data, 42)));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    expect(screen.getByRole('button', { name: '次へ»' })).toBeTruthy();
    expect(screen.getByText('国庫')).toBeTruthy();
  });

  it('resume drops pending events missing from the data', () => {
    const data = loadGameData();
    const s = settled(newGame(data, 42));
    saveGame({ ...s, pending: ['no-such-event'] });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    expect(screen.queryByRole('dialog', { name: '出来事' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '次へ»' }));
    expect(loadGame()!.year).toBeGreaterThan(s.year);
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
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(expected);
    expect(screen.getByText(`あなたの在位：${reignLength(s)}年`)).toBeTruthy();
  });

  it('the result timeline scrolls inside its own box, so the sections below stay reachable', () => {
    const data = loadGameData();
    let s: GameState = newGame(data, 777);
    for (let i = 0; i < 1000 && !s.ending; i++) {
      s = fastForward(s, data, 200);
      while (s.pending.length > 0 && !s.ending) {
        const ev = data.events.find((e) => e.id === s.pending[0])!;
        s = applyChoice(s, ev, ev.choices[0].id);
      }
    }
    saveGame(s);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    fireEvent.click(screen.getByRole('button', { name: '続ける' }));
    const box = screen.getByRole('region', { name: '主な出来事（スクロールできます）' });
    expect(box.classList.contains('log-box')).toBe(true);
    expect(box.querySelector('.timeline')).not.toBeNull();
    expect(box.tabIndex).toBe(0);
    // 枠のあとに統計・シェア・もう一度の操作が続く
    const after = screen.getByRole('button', { name: 'もう一度即位する' });
    expect(box.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it('scrolls to the top whenever the screen changes', () => {
    const scrollTo = vi.fn();
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: { scrollTo } });
    try {
      saveGame(settled(newGame(loadGameData(), 42)));
      render(<App />);
      scrollTo.mockClear();
      fireEvent.click(screen.getByRole('button', { name: '続きから' }));
      expect(scrollTo).toHaveBeenCalledWith(0, 0);
    } finally {
      Reflect.deleteProperty(document, 'scrollingElement');
    }
  });

  describe('roman posthumous fate on the result screen', () => {
    const data = loadGameData();
    const rome = data.dynasties.find((x) => x.id === 'rome')!;
    const s0 = newGame(data, 42, { dynastyId: 'rome' });
    const s: GameState = { ...s0, ending: { kind: 'natural', year: s0.year, age: s0.age, text: '静かに息を引き取った。' } };
    const show = (title: PosthumousTitle) =>
      render(
        <ResultScreen state={s} dynasty={rome} period={rome.periods[0]} title={title} rulerTotal={1} onRestart={() => {}} />,
      );

    it('deified: joined the gods', () => {
      show({ callName: '神君ガイウス', demoted: false, verdict: 'great', romanFate: 'deified' });
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('神君ガイウス');
      expect(screen.getByText('として神々の列に加えられた。')).toBeTruthy();
      expect(screen.queryByText('として歴史に記録された。')).toBeNull();
    });

    it('none: recorded in history as usual', () => {
      show({ callName: 'ガイウス', demoted: false, verdict: 'ordinary', romanFate: 'none' });
      expect(screen.getByText('として歴史に記録された。')).toBeTruthy();
    });

    it('damnatio: the name is struck through and erased from inscriptions', () => {
      show({ callName: 'ガイウス', demoted: true, verdict: 'demoted', romanFate: 'damnatio' });
      const h1 = screen.getByRole('heading', { level: 1 });
      expect(h1.textContent).toBe('ガイウス');
      expect(h1.querySelector('s')).not.toBeNull();
      expect(screen.getByText('元老院は記録抹殺刑を決議した。碑文からあなたの名前が削られた。')).toBeTruthy();
      expect(screen.queryByText('として歴史に記録された。')).toBeNull();
    });
  });

  it('no continue button without a save', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: '続きから' })).toBeNull();
  });

  it('the player types the era name at accession', () => {
    const data = loadGameData();
    saveGame(newGame(data, 3, { dynastyId: 'tang' }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    // 即位画面ではなく治世画面から再開するが、元号待ちなので入力欄が出る
    const card = screen.getByRole('dialog', { name: '元号を定める' });
    const input = within(card).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.click(within(card).getByRole('button'));
    expect(screen.getByRole('alert').textContent).toMatch(/漢字/);
    expect(loadGame()?.eraPrompt).toBeDefined();
    fireEvent.change(input, { target: { value: '大楽' } });
    fireEvent.click(within(card).getByRole('button'));
    expect(loadGame()?.eraName).toBe('大楽');
    expect(loadGame()?.eraPrompt).toBeUndefined();
    expect(document.body.textContent).toContain('大楽　西暦');
    expect(screen.queryByRole('dialog', { name: '元号を定める' })).toBeNull();
    expect((screen.getByRole('button', { name: '次へ»' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('accession screen asks for the era and starts the reign with it', () => {
    const data = loadGameData();
    // 年号のある王朝を引くシード（王朝を足すと変わるので、探して決める）
    let seed = 1;
    while (!newGame(data, seed).eraPrompt) seed++;
    vi.spyOn(Date, 'now').mockReturnValue(seed);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '即位する' }));
    fireEvent.click(screen.getByRole('button', { name: 'スキップ' }));
    const card = screen.getByRole('region', { name: '元号を定める' });
    fireEvent.change(within(card).getByRole('textbox'), { target: { value: '天平感宝' } });
    fireEvent.click(within(card).getByRole('button', { name: 'この元号で治世を始める' }));
    expect(loadGame()?.eraName).toBe('天平感宝');
    expect(screen.getByRole('button', { name: '次へ»' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '元号を定める' })).toBeNull();
  });

  it('kaigen during the reign asks for a new name that differs from the current one', () => {
    const data = loadGameData();
    const base = newGame(data, 3, { dynastyId: 'tang' });
    const s: GameState = {
      ...base,
      eraName: '大楽',
      eraPrompt: { reason: 'kaigen', suggestion: '永楽' },
    };
    saveGame(s);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '続きから' }));
    const card = screen.getByRole('dialog', { name: '元号を定める' });
    expect(card.textContent).toContain('大楽');
    const input = within(card).getByRole('textbox') as HTMLInputElement;
    expect(input.value).toBe('永楽');
    fireEvent.change(input, { target: { value: '大楽' } });
    fireEvent.click(within(card).getByRole('button', { name: 'この元号に改める' }));
    expect(screen.getByRole('alert').textContent).toMatch(/今の元号/);
    fireEvent.change(input, { target: { value: '永楽' } });
    fireEvent.click(within(card).getByRole('button', { name: 'この元号に改める' }));
    expect(loadGame()?.eraName).toBe('永楽');
    expect(screen.getByText(/新たな元号を「永楽」と定めた/)).toBeTruthy();
  });
});
