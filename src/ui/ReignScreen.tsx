import { useEffect, useRef } from 'react';
import type { Dynasty, GameEvent, GameState } from '../engine/types';
import EraInput from './EraInput';
import EventCard from './EventCard';
import LogView from './LogView';
import ParamBar from './ParamBar';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  event: GameEvent | undefined;
  auto: boolean;
  onChoose: (choiceId: string) => void;
  onNextYear: () => void;
  onFastForward: () => void;
  onToggleAuto: () => void;
  onConfirmEra: (name: string) => void;
}

// 画面全体はスクロールさせない。上の数値と下の操作欄は固定で、ログだけがスクロールする
export default function ReignScreen({
  state,
  dynasty,
  event,
  auto,
  onChoose,
  onNextYear,
  onFastForward,
  onToggleAuto,
  onConfirmEra,
}: Props) {
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.log.length]);

  return (
    <div className="screen reign-screen">
      <ParamBar state={state} />
      <div className="log-scroll" ref={logRef}>
        <LogView state={state} dynasty={dynasty} />
      </div>
      <div className="dock">
        {state.eraPrompt ? (
          <section className="event-card era-card" aria-label="元号を定める">
            <p className="event-text">
              {state.eraName
                ? `改元の詔を出すことになった。「${state.eraName}」はもう縁起が悪いらしい。新しい元号を定めよ。`
                : '元号を定めよ。学者たちが案を一つ持ってきたが、決めるのは陛下である。'}
            </p>
            <EraInput
              key={state.eraPrompt.suggestion}
              suggestion={state.eraPrompt.suggestion}
              current={state.eraPrompt.reason === 'kaigen' ? state.eraName : undefined}
              submitLabel="この元号に改める"
              onConfirm={onConfirmEra}
            />
          </section>
        ) : event ? (
          <EventCard state={state} dynasty={dynasty} event={event} onChoose={onChoose} />
        ) : (
          <div className="actions year-actions">
            <button type="button" className="primary" onClick={onNextYear} disabled={auto}>
              次の年へ
            </button>
            <button type="button" onClick={onToggleAuto} aria-pressed={auto}>
              {auto ? 'オート停止' : 'オート'}
            </button>
            <button type="button" onClick={onFastForward} disabled={auto}>
              10年おまかせ
            </button>
          </div>
        )}
        {auto && (event || state.eraPrompt) && <p className="auto-note">オート中：選ぶと続きが進みます</p>}
      </div>
    </div>
  );
}
