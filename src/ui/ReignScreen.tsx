import { useLayoutEffect, useRef, useState } from 'react';
import { countryInfo, rulerInfo } from '../engine/info';
import { addressLine } from '../engine/place';
import { reignLength } from '../engine/stats';
import type { Dynasty, GameEvent, GameState, Period } from '../engine/types';
import EraInput from './EraInput';
import EventCard from './EventCard';
import InfoPanel from './InfoPanel';
import LogView from './LogView';
import ParamBar from './ParamBar';
import Scene from './Scene';
import SpeedControls, { type Speed } from './SpeedControls';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  period: Period; // 今の年の時代
  event: GameEvent | undefined;
  playing: boolean;
  speed: Speed;
  onTogglePlay: () => void;
  onSpeed: (speed: Speed) => void;
  onNext: () => void;
  onSkip10: () => void;
  onChoose: (choiceId: string) => void;
  onConfirmEra: (name: string) => void;
}

// ページ全体が普通にスクロールする。ヘッダーと操作は sticky で上に、
// 出来事・元号の入力は下に固定したシートに出すので、遊ぶのにスクロールは要らない
export default function ReignScreen({
  state: s,
  dynasty,
  period,
  event,
  playing,
  speed,
  onTogglePlay,
  onSpeed,
  onNext,
  onSkip10,
  onChoose,
  onConfirmEra,
}: Props) {
  const sheetKind = s.eraPrompt ? 'era' : event ? `event:${event.id}` : null;
  const sheetOpen = sheetKind !== null;
  const reignBar = Math.min(1, reignLength(s) / (2 * period.avgReign));

  // シートが出ている間は、ページの最下部がシートに隠れないだけの余白を足す
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetHeight, setSheetHeight] = useState(0);
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSheetHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheetKind]);

  return (
    <div className="screen reign-screen">
      <div className="reign-top">
        <header className="reign-header">
          <p className="age-big">{s.age}歳</p>
          <p className="reign-when">
            {s.eraName && `${s.eraName}　`}西暦{s.year}年・{s.regnalName}・在位{s.reignYear}年目
            {s.flags.includes('regent') && <span className="badge">摂政あり</span>}
          </p>
          <div className="reign-bar" aria-hidden="true">
            <span style={{ width: `${reignBar * 100}%` }} />
          </div>
        </header>
        <SpeedControls
          playing={playing}
          speed={speed}
          busy={sheetOpen}
          onTogglePlay={onTogglePlay}
          onSpeed={onSpeed}
          onNext={onNext}
          onSkip10={onSkip10}
        />
      </div>
      <Scene dynasty={dynasty} />
      <p className="address">{addressLine(dynasty, s.year)}</p>
      <div className="info-panels">
        <InfoPanel title="君主" rows={rulerInfo(s, dynasty, period)} />
        <InfoPanel title="国" rows={countryInfo(s, dynasty, period)} />
      </div>
      <ParamBar state={s} />
      <section className="log-section">
        <h2 className="log-heading">治世の記録</h2>
        <div className="log-box" role="region" aria-label="治世の記録（スクロールできます）" tabIndex={0}>
          <LogView state={s} dynasty={dynasty} />
        </div>
      </section>
      {sheetOpen && (
        <>
          <div className="sheet-spacer" style={{ height: sheetHeight }} />
          {s.eraPrompt ? (
            <div className="sheet era-card" role="dialog" aria-label="元号を定める" ref={sheetRef}>
              <p className="event-text">
                {s.eraPrompt.reason === 'kaigen' && s.eraName
                  ? `改元の詔を出すことになった。「${s.eraName}」はもう縁起が悪いらしい。新しい元号を定めよ。`
                  : '元号を定めよ。学者たちが案を一つ持ってきたが、決めるのは陛下である。'}
              </p>
              <EraInput
                key={s.eraPrompt.suggestion}
                suggestion={s.eraPrompt.suggestion}
                current={s.eraPrompt.reason === 'kaigen' ? s.eraName : undefined}
                submitLabel="この元号に改める"
                onConfirm={onConfirmEra}
              />
            </div>
          ) : (
            event && (
              <div className="sheet" role="dialog" aria-label="出来事" ref={sheetRef}>
                <EventCard state={s} dynasty={dynasty} event={event} onChoose={onChoose} />
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
