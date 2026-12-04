import { fillTemplate } from '../engine/text';
import type { Dynasty, GameState } from '../engine/types';

// 新しい順。左列にその記録のときの年齢（同じ年が続くときは最初の行にだけ出す）
export default function LogView({ state: s, dynasty }: { state: GameState; dynasty: Dynasty }) {
  const ageAt = (reignYear: number) => s.age - (s.reignYear - reignYear);
  const entries = s.log.map((e, i) => ({ e, i })).reverse();
  return (
    <ol className="log">
      {entries.map(({ e, i }, n) => {
        const firstOfYear = n === 0 || entries[n - 1].e.reignYear !== e.reignYear;
        return (
          <li key={i} className={`log-${e.kind}${firstOfYear ? ' log-new-year' : ''}`}>
            <span className={`log-age${firstOfYear ? '' : ' repeat'}`}>{ageAt(e.reignYear)}歳</span>
            <span className="log-text">{fillTemplate(e.text, s, dynasty)}</span>
          </li>
        );
      })}
    </ol>
  );
}
