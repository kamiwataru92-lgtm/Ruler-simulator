import type { GameState } from '../engine/types';
import { PARAM_LABELS, PARAM_ORDER } from './labels';

export default function ParamBar({ state: s }: { state: GameState }) {
  return (
    <header className="param-bar">
      <div className="param-head">
        <span className="ruler">{s.regnalName}</span>
        <span className="when">
          {s.eraName && `${s.eraName}　`}西暦{s.year}年・在位{s.reignYear}年目・{s.age}歳
        </span>
        {s.flags.includes('regent') && <span className="badge">摂政あり</span>}
      </div>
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
    </header>
  );
}
