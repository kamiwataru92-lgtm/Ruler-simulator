import { useEffect, useState } from 'react';
import { loadGameData } from './engine/data';
import { advanceYear, fastForward, newGame } from './engine/game';
import { confirmEra } from './engine/era';
import { applyChoice } from './engine/events';
import { posthumousTitle } from './engine/posthumous';
import { restoreRng } from './engine/rng';
import type { GameState, PosthumousTitle } from './engine/types';
import { clearGame, loadGame, saveGame } from './save';
import AccessionScreen from './ui/AccessionScreen';
import { accessionPeriod, dynastyOf, rulerTotalOf, themeOf } from './ui/labels';
import ReignScreen from './ui/ReignScreen';
import ResultScreen from './ui/ResultScreen';
import TitleScreen from './ui/TitleScreen';

const DATA = loadGameData();
const RULER_TOTAL = rulerTotalOf(DATA);

type Screen = 'title' | 'accession' | 'reign' | 'result';

function titleFor(s: GameState): PosthumousTitle {
  const d = dynastyOf(s, DATA);
  return posthumousTitle(s, d, DATA.names[d.namesFile], restoreRng(s.rngState));
}

// オートで1年進む間隔（ミリ秒）
export const AUTO_INTERVAL_MS = 1000;

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [game, setGame] = useState<GameState | null>(() => {
    const s = loadGame();
    // データから消えた王朝のセーブは続行できないので捨てる
    if (!s || !DATA.dynasties.some((d) => d.id === s.accession.dynastyId)) return null;
    // データから消えた出来事が pending に残ると年が進まなくなるので外す
    const pending = s.pending.filter((id) => DATA.events.some((e) => e.id === id));
    return pending.length === s.pending.length ? s : { ...s, pending };
  });
  const [title, setTitle] = useState<PosthumousTitle | null>(null);
  const [auto, setAuto] = useState(false);

  const update = (s: GameState) => {
    saveGame(s);
    setGame(s);
    if (s.ending) {
      setTitle(titleFor(s));
      setScreen('result');
    }
  };

  // オート：出来事・改元・崩御で止まり（年を進めないだけ）、解決したらまた進む
  const canAutoAdvance =
    auto && screen === 'reign' && game !== null && !game.ending && game.pending.length === 0 && !game.eraPrompt;
  useEffect(() => {
    if (!canAutoAdvance || !game) return;
    const t = setTimeout(() => update(advanceYear(game, DATA)), AUTO_INTERVAL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- game が変わるたびに次の1年を予約し直す
  }, [canAutoAdvance, game]);
  useEffect(() => {
    if (screen !== 'reign') setAuto(false);
  }, [screen]);

  const start = () => {
    clearGame();
    setTitle(null);
    update(newGame(DATA, Date.now() >>> 0));
    setScreen('accession');
  };

  const resume = () => {
    if (!game) return;
    if (game.ending) {
      setTitle(titleFor(game));
      setScreen('result');
    } else {
      setScreen('reign');
    }
  };

  const dynasty = game ? dynastyOf(game, DATA) : undefined;
  const theme = themeOf(dynasty?.region);
  let body;
  if (screen === 'title' || !game || !dynasty) {
    body = <TitleScreen canContinue={game !== null} onStart={start} onContinue={resume} />;
  } else if (screen === 'accession') {
    body = (
      <AccessionScreen
        state={game}
        dynasty={dynasty}
        period={accessionPeriod(game, dynasty)}
        rulerTotal={RULER_TOTAL}
        onBegin={() => setScreen('reign')}
        onConfirmEra={(name) => {
          update(confirmEra(game, name));
          setScreen('reign');
        }}
      />
    );
  } else if (screen === 'result' && title) {
    body = (
      <ResultScreen
        state={game}
        dynasty={dynasty}
        period={accessionPeriod(game, dynasty)}
        title={title}
        rulerTotal={RULER_TOTAL}
        onRestart={start}
      />
    );
  } else {
    const ev = DATA.events.find((e) => e.id === game.pending[0]);
    body = (
      <ReignScreen
        state={game}
        dynasty={dynasty}
        event={ev}
        auto={auto}
        onToggleAuto={() => setAuto((a) => !a)}
        onChoose={(id) => ev && update(applyChoice(game, ev, id))}
        onNextYear={() => update(advanceYear(game, DATA))}
        onFastForward={() => update(fastForward(game, DATA, 10))}
        onConfirmEra={(name) => update(confirmEra(game, name))}
      />
    );
  }
  return <div className={`app theme-${theme}${screen === 'reign' && game && dynasty ? ' app-reign' : ''}`}>{body}</div>;
}
