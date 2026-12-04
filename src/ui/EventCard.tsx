import { fillTemplate } from '../engine/text';
import type { Dynasty, GameEvent, GameState } from '../engine/types';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  event: GameEvent;
  onChoose: (choiceId: string) => void;
}

// 中身だけ。外枠（下に固定したシート、role="dialog"）は ReignScreen が付ける
export default function EventCard({ state, dynasty, event, onChoose }: Props) {
  return (
    <div className="event-card">
      <p className="event-text">{fillTemplate(event.text, state, dynasty)}</p>
      <div className="choices">
        {event.choices.map((c) => (
          <button type="button" key={c.id} onClick={() => onChoose(c.id)}>
            {fillTemplate(c.label, state, dynasty)}
          </button>
        ))}
      </div>
    </div>
  );
}
