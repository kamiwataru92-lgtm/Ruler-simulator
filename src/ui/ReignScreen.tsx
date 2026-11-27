import { useEffect, useRef } from 'react';
import type { Dynasty, GameEvent, GameState } from '../engine/types';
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
}

export default function ReignScreen({ state, dynasty, event, onChoose, onNextYear, onFastForward }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [state.log.length, event?.id]);

  return (
    <div className="screen reign-screen">
      <ParamBar state={state} />
      <main>
        <LogView state={state} dynasty={dynasty} />
        {event ? (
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
