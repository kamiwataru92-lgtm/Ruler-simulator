import { useRef, useState } from 'react';
import type { LandSummary } from '../engine/land';
import { reignLength } from '../engine/stats';
import { fillTemplate, reword } from '../engine/text';
import type { Dynasty, GameState, Period, PosthumousTitle } from '../engine/types';
import type { WorldSummary } from '../engine/world-year';
import { shareText } from '../share';
import LandMap from './LandMap';
import type { LandView } from './MapSheet';
import { dominantDeedLabel, ENDING_LABELS } from './labels';
import WorldMap from './WorldMap';
import type { WorldView } from './world-view';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  period: Period;
  title: PosthumousTitle;
  rulerTotal: number;
  land?: LandView;
  landSummary?: LandSummary;
  world?: WorldView;
  worldSummary?: WorldSummary;
  onRestart: () => void;
}

// 海の向こうの犠牲の大きさ（0〜3）ごとの一文。ここだけは茶化さない
const VICTIMS = [
  '',
  'この治世のあいだに、海の向こうで命と土地を失った人びとがいる。その名前は、ほとんど書き残されていない。',
  'この治世のあいだに、海の向こうの多くの村が、戦と病と重い仕事で失われた。命の数を数えた記録は、どこにもない。',
  'この治世のあいだに、海の向こうでは、いくつもの民が人口の大半を失った。命の数は、のちの世の学者が推し量ることしかできない。',
];

const basesText = (x: WorldSummary['start']): string => `植民地${x.colonies}・商館${x.posts}`;

function Overseas({ view, summary }: { view: WorldView; summary: WorldSummary }) {
  const { start, end, gained, lost, victims } = summary;
  const nothing = start.colonies + start.posts + end.colonies + end.posts === 0 && lost.length === 0;
  return (
    <section className="block" aria-label="海の向こう">
      <h2>海の向こう</h2>
      {nothing ? (
        <p>海の向こうには何も持たないまま、治世を終えた。</p>
      ) : (
        <>
          <p>
            {basesText(start)}を継ぎ、{basesText(end)}を残した。
          </p>
          <div className="result-map">
            <WorldMap view={view} />
          </div>
          <ul className="stats">
            <li>得た土地：{gained.join('・') || 'なし'}</li>
            <li>失った土地：{lost.join('・') || 'なし'}</li>
          </ul>
        </>
      )}
      {victims > 0 && <p>{VICTIMS[victims]}</p>}
    </section>
  );
}

export default function ResultScreen({ state: s, dynasty, period, title, rulerTotal, land, landSummary, world, worldSummary, onRestart }: Props) {
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const shareRef = useRef<HTMLTextAreaElement>(null);
  const share = reword(dynasty, shareText(s, title, dynasty.name, rulerTotal));
  const ending = s.ending;
  const tendency = dominantDeedLabel(s);
  const events = s.log.filter((e) => e.kind === 'event');
  // 選択で治世が終わったときは、その結果文が結末の文と同じなので年表からは外す
  const last = events.at(-1);
  const timeline = ending && last && last.text === ending.text ? events.slice(0, -1) : events;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share);
      setCopyMsg('コピーしました');
    } catch {
      shareRef.current?.select();
      setCopyMsg('自動でコピーできませんでした。選択されたテキストをコピーしてください');
    }
  };

  return (
    <main className="screen result-screen">
      <p className="kicker">
        {dynasty.name}の第{s.accession.ordinal}代{reword(dynasty, '君主')}　{s.regnalName}は
      </p>
      {title.romanFate === 'damnatio' ? (
        <>
          <h1 className="call-name damnatio">
            <s>{title.callName}</s>
          </h1>
          <p className="recorded">元老院は記録抹殺刑を決議した。碑文からあなたの名前が削られた。</p>
        </>
      ) : (
        <>
          <h1 className="call-name">{title.callName}</h1>
          <p className="recorded">
            {title.romanFate === 'deified' ? 'として神々の列に加えられた。' : 'として歴史に記録された。'}
          </p>
        </>
      )}
      {title.fullShigo && <p className="full-shigo">{title.fullShigo}</p>}
      {title.shigoLength !== undefined && <p className="shigo-length">諡号は{title.shigoLength}字に達した。</p>}

      <dl className="facts">
        <div>
          <dt>{reword(dynasty, '在位')}</dt>
          <dd>
            {reignLength(s)}年（{s.accession.year}〜{ending?.year ?? s.year}年）
          </dd>
        </div>
        <div>
          <dt>享年</dt>
          <dd>{ending?.age ?? s.age}歳</dd>
        </div>
        {ending && (
          <div>
            <dt>終わり方</dt>
            <dd>{reword(dynasty, ENDING_LABELS[ending.kind])}</dd>
          </div>
        )}
        <div>
          <dt>治世の傾向</dt>
          <dd>{tendency ?? '特になし'}</dd>
        </div>
      </dl>
      {ending && <p className="ending-text">{fillTemplate(ending.text, s, dynasty)}</p>}

      {land && landSummary && (
        <section className="block" aria-label="領土">
          <h2>領土</h2>
          <p>
            {ending?.kind === 'fall'
              ? `${landSummary.startRank}を継ぎ、国を滅ぼした。`
              : landSummary.startRank === landSummary.endRank
              ? `${landSummary.startRank}を継ぎ、${landSummary.endRank}のまま治世を終えた。`
              : `${landSummary.startRank}を継ぎ、${landSummary.endRank}にして治世を終えた。`}
          </p>
          <div className="result-map">
            <LandMap map={land.map} land={land.land} capital={land.capital} />
          </div>
          <ul className="stats">
            <li>得た州：{landSummary.gained.join('・') || 'なし'}</li>
            <li>失った州：{landSummary.lost.join('・') || 'なし'}</li>
          </ul>
        </section>
      )}

      {world && worldSummary && <Overseas view={world} summary={worldSummary} />}

      <section className="block" aria-label="統計との比較">
        <h2>統計との比較</h2>
        <ul className="stats">
          <li>{reword(dynasty, `あなたの在位：${reignLength(s)}年`)}</li>
          <li>{reword(dynasty, `${period.label}の平均在位：${period.avgReign}年`)}</li>
          <li>{reword(dynasty, `同時代に暗殺された君主：${period.stats.assassinatedPct}%`)}</li>
        </ul>
      </section>

      <section className="block" aria-label="年表">
        <h2>主な出来事</h2>
        {timeline.length === 0 ? (
          <p className="muted">記録に残る出来事はなかった。</p>
        ) : (
          // 年表が長くても下の統計・操作に届くよう、年表は枠の中だけでスクロールする
          <div className="log-box" role="region" aria-label="主な出来事（スクロールできます）" tabIndex={0}>
            <ol className="timeline">
              {timeline.map((e, i) => (
                <li key={i}>
                  <span className="log-year">{e.year}年</span>
                  <span>{fillTemplate(e.text, s, dynasty)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="block" aria-label="シェア">
        <h2>記録を残す</h2>
        <textarea ref={shareRef} className="share" readOnly value={share} rows={6} />
        <div className="actions">
          <button type="button" onClick={() => void copy()}>
            テキストをコピー
          </button>
          {copyMsg && (
            <p className="copy-msg" role="status">
              {copyMsg}
            </p>
          )}
          <button type="button" className="primary" onClick={onRestart}>
            もう一度即位する
          </button>
        </div>
      </section>
    </main>
  );
}
