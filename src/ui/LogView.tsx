import { fillTemplate } from '../engine/text';
import type { Dynasty, GameState } from '../engine/types';

export default function LogView({ state: s, dynasty }: { state: GameState; dynasty: Dynasty }) {
  return (
    <ol className="log">
      {s.log.map((e, i) => {
        const newYear = i === 0 || s.log[i - 1].reignYear !== e.reignYear;
        return (
          <li key={i} className={`log-${e.kind}`}>
            {newYear && (
              <span className="log-year">
                在位{e.reignYear}年目（{e.year}年）
              </span>
            )}
            <span className="log-text">{fillTemplate(e.text, s, dynasty)}</span>
          </li>
        );
      })}
    </ol>
  );
}
