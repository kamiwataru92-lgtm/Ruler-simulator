import { stressOf } from '../engine/lifestyle';
import { treasuryText } from '../engine/money';
import type { Dynasty, GameState } from '../engine/types';
import { PARAM_LABELS, PARAM_ORDER } from './labels';

// ストレスはこれを超えると危ない色にする（50 を超えると毎年健康が下がる）
const STRESS_HIGH = 50;

// 数値カード：6項目＋ストレスを3列で、細いバー付き。国庫はその国の通貨の金額も出す
export default function ParamBar({ state: s, dynasty }: { state: GameState; dynasty: Dynasty }) {
  const stress = stressOf(s);
  return (
    <section className="stats-card" aria-label="国の数値">
      <ul className="params">
        {PARAM_ORDER.map((k) => {
          const v = s.params[k];
          return (
            <li key={k} className={v < 25 ? 'low' : undefined}>
              <span className="label">{PARAM_LABELS[k]}</span>
              <span className="value">{v}</span>
              {k === 'treasury' && <span className="money">{treasuryText(s, dynasty)}</span>}
              <span className="bar" aria-hidden="true">
                <span style={{ width: `${v}%` }} />
              </span>
            </li>
          );
        })}
        <li className={stress > STRESS_HIGH ? 'low' : undefined}>
          <span className="label">ストレス</span>
          <span className="value">{stress}</span>
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${stress}%` }} />
          </span>
        </li>
      </ul>
    </section>
  );
}
