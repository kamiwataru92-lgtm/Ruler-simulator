import { reword } from '../engine/text';
import type { Dynasty, GameState, Period } from '../engine/types';
import EraInput from './EraInput';
import Scene from './Scene';
import { ROUTE_TEXT } from './labels';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  period: Period;
  rulerTotal: number;
  onBegin: () => void;
  onConfirmEra: (name: string) => void; // 元号を確定して治世を始める
}

export default function AccessionScreen({ state: s, dynasty, period, rulerTotal, onBegin, onConfirmEra }: Props) {
  return (
    <main className="screen accession-screen">
      <p className="kicker">
        西暦{s.accession.year}年　{period.label}
      </p>
      <h1 className="regnal-name">{s.regnalName}</h1>
      <Scene dynasty={dynasty} year={s.accession.year} age={s.accession.age} />
      <p className="accession-line">
        {reword(dynasty, `あなたは${dynasty.name}の第${s.accession.ordinal}代君主として即位した。`)}
        <span className="nowrap">歴代{rulerTotal}人の君主のうちの1人。</span>
      </p>
      <dl className="facts">
        <div>
          <dt>{reword(dynasty, '即位時の年齢')}</dt>
          <dd>{s.accession.age}歳</dd>
        </div>
        {s.eraName && !s.eraPrompt && (
          <div>
            <dt>年号</dt>
            <dd>{s.eraName}</dd>
          </div>
        )}
      </dl>
      <p className="route">{reword(dynasty, ROUTE_TEXT[s.accession.route])}</p>
      {s.flags.includes('regent') && <p className="route">幼少のため、しばらくは摂政が政務を執る。</p>}
      {s.eraPrompt ? (
        <section className="era-card" aria-label="元号を定める">
          <p>即位にあたり、元号を定めよ。学者たちが案を一つ持ってきたが、決めるのは陛下である。</p>
          <EraInput suggestion={s.eraPrompt.suggestion} submitLabel="この元号で治世を始める" onConfirm={onConfirmEra} />
        </section>
      ) : (
        <div className="actions">
          <button type="button" className="primary" onClick={onBegin}>
            治世を始める
          </button>
        </div>
      )}
    </main>
  );
}
