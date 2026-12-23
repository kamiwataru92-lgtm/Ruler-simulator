import { useEffect, useRef, useState } from 'react';
import type { GameData } from '../engine/data';
import { capitalProvince, landInfo, landOf, landOptions, rankOf, type LandAction, type LandOption } from '../engine/land';
import { treasuryText } from '../engine/money';
import { reword } from '../engine/text';
import type { Dynasty, GameState, Land, MapData, WorldRule } from '../engine/types';
import { overseasScore, worldOf, worldTotals, type WorldAction, type WorldTotals } from '../engine/world';
import LandMap, { STATE_LABEL, mapState, type MapState } from './LandMap';
import WorldPanel from './WorldPanel';
import type { WorldView } from './world-view';

// 画面に渡す領土の情報。領土データのない王朝では undefined
export interface LandView {
  map: MapData;
  land: Land;
  capital?: string;
  rank: string; // 国の格。海の向こうの広さも入る
  abroad: WorldTotals & { revolts: number; sieges: number };
  options: (provinceId: string) => LandOption[];
}

export function landView(s: GameState, data: GameData): LandView | undefined {
  const info = landInfo(s, data);
  if (!info) return undefined;
  const land = landOf(s, data);
  const troubles = Object.values(worldOf(s, data)?.held ?? {}).map((h) => h.trouble?.kind);
  const count = (kind: 'revolt' | 'siege'): number => troubles.filter((k) => k === kind).length;
  return {
    map: info.map, land, capital: capitalProvince(s, data), rank: rankOf(land, info.map, overseasScore(s, data)),
    abroad: { ...worldTotals(s, data), revolts: count('revolt'), sieges: count('siege') },
    options: (id) => landOptions(s, data, id),
  };
}

export type MapTab = 'land' | 'world';

interface Props {
  state: GameState;
  dynasty: Dynasty;
  view: LandView;
  world?: WorldView; // 海の向こうへ出られない君主では undefined
  tab: MapTab; // 前に見ていたほう
  onTab: (tab: MapTab) => void;
  onAction: (provinceId: string, action: LandAction) => string;
  onOpenWorld: () => string;
  onWorldAction: (regionId: string, action: WorldAction) => string;
  onWorldRule: (rule: WorldRule) => void;
  onClose: () => void;
}

const LEGEND: MapState[] = ['own', 'vassal', 'free', 'campaign', 'revolt'];
const DEFENSE = ['', '弱い', 'ふつう', '強い'];

const revoltIn = (land: Land): string | undefined => Object.keys(land).find((id) => land[id].status === 'revolt');

function LandPanel({ state: s, dynasty, view, onAction }: Pick<Props, 'state' | 'dynasty' | 'view' | 'onAction'>) {
  const { map, land, capital } = view;
  const target = s.campaign?.target;
  // 手を打つべき州（反乱、遠征中）があれば、それを選んだ状態で開く
  const [selected, setSelected] = useState<string | undefined>(() => revoltIn(land) ?? target ?? capital);
  const [result, setResult] = useState<string | null>(null);
  const count = (x: MapState): number => Object.values(land).filter((v) => v.status === x).length;
  const p = map.provinces.find((x) => x.id === selected);
  const state = p && mapState(land, p.id, target);

  return (
    <>
      <p className="map-count">
        直轄{count('own')}州・属国{count('vassal')}・反乱{count('revolt')}
        <br />
        {treasuryText(s, dynasty)}（国庫{s.params.treasury}）・軍事力{s.params.military}
      </p>
      <LandMap
        map={map}
        land={land}
        capital={capital}
        campaign={target}
        labels
        selected={selected}
        onSelect={(id) => {
          setSelected(id);
          setResult(null);
        }}
      />
      <ul className="map-legend" aria-hidden="true">
        {LEGEND.map((x) => (
          <li key={x}>
            <i className={`legend-${x}`} />
            {STATE_LABEL[x]}
          </li>
        ))}
      </ul>
      {p && state && (
        <section className="map-panel" aria-label={p.name}>
          <h3>
            {p.name}
            <span>
              {STATE_LABEL[state]}
              {p.id === capital && '・都'}
              {(state === 'free' || state === 'campaign') && `・守り ${DEFENSE[p.defense]}`}
              {state === 'campaign' && s.campaign && `・${s.campaign.wins}勝${s.campaign.losses}敗`}
            </span>
          </h3>
          {result && (
            <p className="map-result" role="status">
              {reword(dynasty, result)}
            </p>
          )}
          {state === 'own' && !result && (
            <p className="muted">
              {p.id === capital
                ? `${dynasty.region === 'west' ? '宮廷' : '朝廷'}のある州。ここが落ちれば国が終わる。`
                : '静かに治まっている。今のところは。'}
            </p>
          )}
          {view.options(p.id).map((o) => (
            <button type="button" key={o.action} disabled={o.reason !== undefined} onClick={() => setResult(onAction(p.id, o.action))}>
              <span>{o.label}</span>
              <small>{o.reason ?? reword(dynasty, o.detail)}</small>
            </button>
          ))}
        </section>
      )}
    </>
  );
}

// 画面いっぱいの地図。開いている間は時計が止まる
export default function MapSheet({
  state, dynasty, view, world, tab, onTab, onAction, onOpenWorld, onWorldAction, onWorldRule, onClose,
}: Props) {
  // 手を打つべき反乱や攻撃があるほうから開く。両方にあれば本国が先
  const [now, setNow] = useState<MapTab>(() => (!world || revoltIn(view.land) ? 'land' : world.troubled.length > 0 ? 'world' : tab));
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  const choose = (t: MapTab) => {
    setNow(t);
    onTab(t);
  };
  const tabs: [MapTab, string, number][] = [
    ['land', view.map.name, revoltIn(view.land) ? Object.values(view.land).filter((x) => x.status === 'revolt').length : 0],
    ['world', '世界', world?.troubled.length ?? 0],
  ];

  return (
    <div
      className="map-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="領土の地図"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="map-head">
        <h2>
          {dynasty.name}　{view.rank}
        </h2>
        <button type="button" ref={closeRef} onClick={onClose}>
          閉じる
        </button>
      </div>
      {world && (
        <div className="map-tabs" role="tablist" aria-label="地図の種類">
          {tabs.map(([id, label, troubles]) => (
            <button
              type="button"
              key={id}
              role="tab"
              id={`map-tab-${id}`}
              aria-selected={now === id}
              aria-controls="map-tab-panel"
              onClick={() => choose(id)}
            >
              {label}
              {troubles > 0 && <span className="tab-alert">{id === 'land' ? '反乱' : '反乱・攻撃'}{troubles}</span>}
            </button>
          ))}
        </div>
      )}
      <div {...(world && { role: 'tabpanel', id: 'map-tab-panel', 'aria-labelledby': `map-tab-${now}` })}>
        {now === 'world' && world ? (
          <WorldPanel state={state} dynasty={dynasty} view={world} onOpen={onOpenWorld} onAction={onWorldAction} onRule={onWorldRule} />
        ) : (
          <LandPanel state={state} dynasty={dynasty} view={view} onAction={onAction} />
        )}
      </div>
    </div>
  );
}
