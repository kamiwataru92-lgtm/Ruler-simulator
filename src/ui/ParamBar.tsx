import type { GameState } from '../engine/types';
import { PARAM_LABELS, PARAM_ORDER } from './labels';

// 数値カード：6項目を3列×2行、細いバー付き
export default function ParamBar({ state: s }: { state: GameState }) {
  return (
    <section className="stats-card" aria-label="国の数値">
      <ul className="params">
        {PARAM_ORDER.map((k) => {
          const v = s.params[k];
          return (
            <li key={k} className={v < 25 ? 'low' : undefined}>
              <span className="label">{PARAM_LABELS[k]}</span>
              <span className="value">{v}</span>
              <span className="bar" aria-hidden="true">
                <span style={{ width: `${v}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
