import { useEffect, useState } from 'react';
import { loadGameData } from './engine/data';
import { advanceYear, currentPeriod, fastForward, newGame, skipYears } from './engine/game';
import { confirmEra } from './engine/era';
import { applyChoice } from './engine/events';
import { applyLandAction, landSummary } from './engine/land';
import { setLifestyle } from './engine/lifestyle';
import { applyPolicy, availablePolicies } from './engine/policies';
import { endingHeadline } from './engine/info';
import { posthumousTitle } from './engine/posthumous';
import { restoreRng } from './engine/rng';
import type { GameState, PosthumousTitle } from './engine/types';
import { applyWorldAction, openWorld, setWorldRule } from './engine/world';
import { worldSummary } from './engine/world-year';
import { clearGame, loadGame, saveGame } from './save';
import AccessionScreen from './ui/AccessionScreen';
import { accessionPeriod, dynastyOf, rulerTotalOf, themeOf } from './ui/labels';
import DeathCard from './ui/DeathCard';
import { landView } from './ui/MapSheet';
import ReignScreen from './ui/ReignScreen';
import type { Speed } from './ui/SpeedControls';
import ResultScreen from './ui/ResultScreen';
import Roulette, { candidateOf, rouletteCandidates } from './ui/Roulette';
import TitleScreen from './ui/TitleScreen';
import { worldView } from './ui/world-view';

const DATA = loadGameData();
const RULER_TOTAL = rulerTotalOf(DATA);
const CANDIDATES = rouletteCandidates(DATA);

type Screen = 'title' | 'roulette' | 'accession' | 'reign' | 'death' | 'result';

function titleFor(s: GameState): PosthumousTitle {
  const d = dynastyOf(s, DATA);
  return posthumousTitle(s, d, DATA.names[d.namesFile], restoreRng(s.rngState));
}

// 速度ごとの1年の長さ（ミリ秒）
export const SPEED_MS: Record<Speed, number> = { 1: 3000, 2: 1500, 4: 750, 8: 375, 16: 187.5 };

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
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  // 施策のシート。開いている間は時計を止め、閉じたら開く前に再生中だったときだけ再開する
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false); // 大きい地図。施策のシートと同じく時計を止める
  const [resumeAfterSheet, setResumeAfterSheet] = useState(false);

  // 画面が変わるたびにページの先頭へ戻す（jsdom には scrollingElement が無いので何もしない）
  useEffect(() => {
    document.scrollingElement?.scrollTo?.(0, 0);
  }, [screen]);

  const update = (s: GameState) => {
    saveGame(s);
    setGame(s);
    if (s.ending) {
      setPoliciesOpen(false);
      setMapOpen(false);
      setTitle(titleFor(s));
      setScreen('death');
    }
  };

  // 治世の時計：出来事・改元・崩御で止まり（年を進めないだけ。速度はそのまま）、解決したらまた進む
  const canAdvance =
    playing &&
    !policiesOpen &&
    !mapOpen &&
    screen === 'reign' &&
    game !== null &&
    !game.ending &&
    game.pending.length === 0 &&
    !game.eraPrompt;
  useEffect(() => {
    if (!canAdvance || !game) return;
    const t = setTimeout(() => update(advanceYear(game, DATA)), SPEED_MS[speed]);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- game が変わるたびに次の1年を予約し直す
  }, [canAdvance, game, speed]);

  // 治世画面に入るときは 1× で再生を始める
  const enterReign = () => {
    setPoliciesOpen(false);
    setMapOpen(false);
    setPlaying(true);
    setSpeed(1);
    setScreen('reign');
  };

  const start = () => {
    clearGame();
    setTitle(null);
    update(newGame(DATA, Date.now() >>> 0));
    setScreen('roulette');
  };

  const resume = () => {
    if (!game) return;
    if (game.ending) {
      setTitle(titleFor(game));
      setScreen('death');
    } else {
      enterReign();
    }
  };

  const dynasty = game ? dynastyOf(game, DATA) : undefined;
  const theme = themeOf(dynasty?.region);
  let body;
  if (screen === 'title' || !game || !dynasty) {
    body = <TitleScreen canContinue={game !== null} onStart={start} onContinue={resume} />;
  } else if (screen === 'roulette') {
    body = (
      <Roulette
        candidates={CANDIDATES}
        final={candidateOf(dynasty, accessionPeriod(game, dynasty))}
        onDone={() => setScreen('accession')}
      />
    );
  } else if (screen === 'death' && game.ending) {
    body = <DeathCard headline={endingHeadline(game, dynasty)} onContinue={() => setScreen('result')} />;
  } else if (screen === 'accession') {
    body = (
      <AccessionScreen
        state={game}
        dynasty={dynasty}
        period={accessionPeriod(game, dynasty)}
        rulerTotal={RULER_TOTAL}
        onBegin={enterReign}
        onConfirmEra={(name) => {
          update(confirmEra(game, name));
          enterReign();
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
        land={landView(game, DATA)}
        landSummary={landSummary(game, DATA)}
        world={worldView(game, DATA)}
        worldSummary={worldSummary(game, DATA)}
        onRestart={start}
      />
    );
  } else {
    const ev = DATA.events.find((e) => e.id === game.pending[0]);
    // 命令を反映して保存し、治世の記録に残った文を返す
    const act = (n: GameState): string => {
      update(n);
      return n.log[n.log.length - 1].text;
    };
    body = (
      <ReignScreen
        state={game}
        dynasty={dynasty}
        period={currentPeriod(game, DATA)}
        event={ev}
        playing={playing}
        speed={speed}
        onTogglePlay={() => setPlaying((p) => !p)}
        onSpeed={(v) => {
          setSpeed(v);
          setPlaying(true);
        }}
        onNext={() => update(fastForward(game, DATA, 50))}
        onSkip10={() => update(skipYears(game, DATA, 10))}
        onChoose={(id) => ev && update(applyChoice(game, ev, id))}
        onConfirmEra={(name) => update(confirmEra(game, name))}
        policyOptions={policiesOpen ? availablePolicies(game, DATA) : null}
        onOpenPolicies={() => {
          setResumeAfterSheet(playing);
          setPlaying(false);
          setPoliciesOpen(true);
        }}
        onClosePolicies={() => {
          setPoliciesOpen(false);
          if (resumeAfterSheet) setPlaying(true);
        }}
        onApplyPolicy={(id) => act(applyPolicy(game, DATA, id))}
        onLifestyle={(l) => update(setLifestyle(game, l))}
        land={landView(game, DATA)}
        mapOpen={mapOpen}
        onOpenMap={() => {
          setResumeAfterSheet(playing);
          setPlaying(false);
          setMapOpen(true);
        }}
        onCloseMap={() => {
          setMapOpen(false);
          if (resumeAfterSheet) setPlaying(true);
        }}
        onLandAction={(id, action) => act(applyLandAction(game, DATA, id, action))}
        world={mapOpen ? worldView(game, DATA) : undefined}
        onOpenWorld={() => act(openWorld(game, DATA))}
        onWorldAction={(id, action) => act(applyWorldAction(game, DATA, id, action))}
        onWorldRule={(rule) => update(setWorldRule(game, DATA, rule))}
      />
    );
  }
  return <div className={`app theme-${theme}`}>{body}</div>;
}
