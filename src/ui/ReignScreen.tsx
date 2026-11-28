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
  onChoose: (choiceId: string) => void;
  onNextYear: () => void;
  onFastForward: () => void;
  onConfirmEra: (name: string) => void;
}

export default function ReignScreen({ state, dynasty, event, onChoose, onNextYear, onFastForward, onConfirmEra }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [state.log.length, event?.id, state.eraPrompt?.suggestion]);

  return (
    <div className="screen reign-screen">
      <ParamBar state={state} />
      <main>
        <LogView state={state} dynasty={dynasty} />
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
          <div className="actions">
            <button type="button" className="primary" onClick={onNextYear}>
              次の年へ
            </button>
            <button type="button" onClick={onFastForward}>
              10年早送り
            </button>
          </div>
        )}
        <div ref={endRef} />
      </main>
    </div>
  );
}
