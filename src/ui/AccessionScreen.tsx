import type { Dynasty, GameState, Period } from '../engine/types';
import { ROUTE_TEXT } from './labels';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  period: Period;
  rulerTotal: number;
  onBegin: () => void;
}

export default function AccessionScreen({ state: s, dynasty, period, rulerTotal, onBegin }: Props) {
  return (
    <main className="screen accession-screen">
      <p className="kicker">
        西暦{s.accession.year}年　{period.label}
      </p>
      <h1 className="regnal-name">{s.regnalName}</h1>
      <p className="accession-line">
        あなたは{dynasty.name}の第{s.accession.ordinal}代君主として即位した。
        <span className="nowrap">歴代{rulerTotal}人の君主のうちの1人。</span>
      </p>
      <dl className="facts">
        <div>
          <dt>即位時の年齢</dt>
          <dd>{s.accession.age}歳</dd>
        </div>
        {s.eraName && (
          <div>
            <dt>年号</dt>
            <dd>{s.eraName}</dd>
          </div>
        )}
      </dl>
      <p className="route">{ROUTE_TEXT[s.accession.route]}</p>
      {s.flags.includes('regent') && <p className="route">幼少のため、しばらくは摂政が政務を執る。</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={onBegin}>
          治世を始める
        </button>
      </div>
    </main>
  );
}
