import { useState } from 'react';
import { treasuryText } from '../engine/money';
import { reword } from '../engine/text';
import type { Dynasty, GameState, PowerId, WorldRule } from '../engine/types';
import { FLEET_YEAR, OPEN_COST, RULES, type WorldAction } from '../engine/world';
import WorldMap from './WorldMap';
import type { RegionView, WorldView } from './world-view';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  view: WorldView;
  onOpen: () => string; // 結果の文を返す
  onAction: (regionId: string, action: WorldAction) => string;
  onRule: (rule: WorldRule) => void;
}

export const signed = (v: number): string => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0');
const stars = (v: number): string => '★'.repeat(v) + '☆'.repeat(3 - v);

const OWN_LEGEND: [string, string][] = [
  ['colony', '植民地'],
  ['self', '自治領'],
  ['post', '商館'],
  ['trouble', '反乱・攻撃'],
  ['free', '持ち主なし'],
  ['unknown', '航路なし'],
];
const TROUBLE = {
  revolt: '放っておけば、鎮まることもあるが、失うこともある。',
  siege: '放っておけば、しのぐこともあるが、奪われることもある。',
};

// 選んだ地域の説明
function facts(v: RegionView, powerName: (p: PowerId) => string): string[][] {
  const r = v.region;
  if (v.label === '？') return [['だれの海図にも載っていない。帰ってきた船乗りがいないので、噂だけが詳しい。']];
  const others = v.flags.map(powerName).join('・');
  return [
    [`産物：${r.goods}`, `豊かさ${stars(r.wealth)}`, `遠さ${stars(r.far)}`],
    ...(r.people && v.tone !== 'rival' ? [[`${v.status === '独立した国' ? 'もとの住民' : '現地'}：${r.people}`, `手ごわさ${stars(r.native)}`]] : []),
    ...(others ? [[`${v.held ? 'ほかの国' : '拠点を持つ国'}：${others}`]] : []),
    [r.note],
  ];
}

export default function WorldPanel({ state: s, dynasty, view, onOpen, onAction, onRule }: Props) {
  const { regions, totals: t, fleet } = view;
  // 手を打つべき地域、船団の行き先、自分の拠点、次に行ける海の順に、選んだ状態で開く
  const first = (): string | undefined =>
    view.troubled[0] ?? fleet?.target ?? (regions.find((v) => v.held) ?? regions.find((v) => v.reachable))?.region.id;
  const [selected, setSelected] = useState<string | undefined>(first);
  const [result, setResult] = useState<string | null>(null);
  const purse = `${treasuryText(s, dynasty)}（国庫${s.params.treasury}）・軍事力${s.params.military}`;

  if (view.status === 'closed') {
    const poor = s.params.treasury < OPEN_COST;
    return (
      <div className="world-closed">
        <p className="map-count">{purse}</p>
        <p>
          海の向こうへ向かう船は、まだ一隻もない。{view.opensIn}年になれば商人たちが勝手に船を出すが、それまで待つ義理もない。
        </p>
        <button type="button" className="primary" disabled={poor} onClick={() => setResult(onOpen())}>
          <span>外洋へ船団を出す</span>
          <small>{poor ? 'お金が足りません' : `国庫 −${OPEN_COST}。世界地図が開き、探検・商館・植民地を命じられる`}</small>
        </button>
      </div>
    );
  }

  const now = selected ?? first();
  const v = regions.find((x) => x.region.id === now);
  const trouble = v?.held?.trouble;
  return (
    <>
      <ul className="policy-stats world-stats" aria-label="海外のようす">
        {(
          [
            ['植民地・商館', `${t.colonies}・${t.posts}`],
            ['守る／守れる', `${t.load}／${t.guard}`],
            ['年の収入', signed(t.income)],
            ['不満', view.unrest],
          ] as const
        ).map(([label, value]) => (
          <li key={label} className={label === '守る／守れる' && t.over > 0 ? 'over' : undefined}>
            <span className="policy-stat-label">{label}</span>
            <span className="policy-stat-value">{value}</span>
          </li>
        ))}
      </ul>
      {t.over > 0 && (
        <p className="world-over">守れる数を超えている。反乱が増え、狙われやすい。</p>
      )}
      <p className="map-count">{purse}</p>
      <WorldMap
        view={view}
        selected={now}
        onSelect={(id) => {
          setSelected(id);
          setResult(null);
        }}
      />
      {v && (
        <section className="map-panel" aria-label={v.name}>
          <h3>
            {v.name}
            <span>{v.status}</span>
          </h3>
          {result && (
            <p className="map-result" role="status">
              {reword(dynasty, result)}
            </p>
          )}
          {v.fleet && fleet && (
            <p>
              {fleet.goal === 'colony' || fleet.goal === 'attack'
                ? `船団：${fleet.wins}勝${fleet.losses}敗（${fleet.need}勝で決着、${FLEET_YEAR.maxLosses}敗で壊滅）`
                : '船団が向かっている。結果は、年が明けると届く。'}
            </p>
          )}
          {trouble && !result && <p>{TROUBLE[trouble.kind]}</p>}
          {!result &&
            facts(v, view.powerName).map((line) => (
              <p key={line[0]} className="muted">
                {line.length === 1 ? line[0] : line.map((part) => <span key={part} className="fact">{part}</span>)}
              </p>
            ))}
          {view.options(v.region.id).map((o) => (
            <button
              type="button"
              key={o.action}
              disabled={o.reason !== undefined}
              onClick={() => {
                setSelected(v.region.id);
                setResult(onAction(v.region.id, o.action));
              }}
            >
              <span>{o.label}</span>
              <small>{o.reason ?? reword(dynasty, o.detail)}</small>
            </button>
          ))}
        </section>
      )}
      {t.colonies > 0 && (
        <fieldset className="world-rule" role="radiogroup" aria-label="植民地の治め方">
          <legend>植民地の治め方</legend>
          <div>
            {RULES.map((r) => (
              <label key={r.id}>
                <input type="radio" name="world-rule" checked={view.rule === r.id} onChange={() => onRule(r.id)} />
                <span>{r.label}</span>
              </label>
            ))}
          </div>
          <p>{RULES.find((r) => r.id === view.rule)!.description}</p>
        </fieldset>
      )}
      <ul className="map-legend world-legend" aria-hidden="true">
        {OWN_LEGEND.map(([tone, label]) => (
          <li key={tone}>
            <i className={`tone-${tone}`} />
            {label}
          </li>
        ))}
        {[...new Set(regions.flatMap((x) => [...(x.holder ? [x.holder] : []), ...x.flags]))].map((p) => (
          <li key={p}>
            <i className={`power-${p}`} />
            {view.powerName(p)}
          </li>
        ))}
      </ul>
    </>
  );
}
