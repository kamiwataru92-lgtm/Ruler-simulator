import { fillTemplate } from '../engine/text';
import type { Dynasty, GameEvent, GameState } from '../engine/types';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  event: GameEvent;
  onChoose: (choiceId: string) => void;
}

export default function EventCard({ state, dynasty, event, onChoose }: Props) {
  return (
    <section className="event-card" aria-label="出来事">
      <p className="event-text">{fillTemplate(event.text, state, dynasty)}</p>
      <div className="choices">
        {event.choices.map((c) => (
          <button type="button" key={c.id} onClick={() => onChoose(c.id)}>
            {fillTemplate(c.label, state, dynasty)}
          </button>
        ))}
      </div>
    </section>
  );
}
