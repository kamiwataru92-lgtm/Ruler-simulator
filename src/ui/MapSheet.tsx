import { useEffect, useRef, useState } from 'react';
import type { GameData } from '../engine/data';
import { capitalProvince, landInfo, landOf, landOptions, rankOf, type LandAction, type LandOption } from '../engine/land';
import type { Dynasty, GameState, Land, MapData } from '../engine/types';
import LandMap, { STATE_LABEL, mapState, type MapState } from './LandMap';
import { treasuryText } from '../engine/money';

// 画面に渡す領土の情報。領土データのない王朝では undefined
export interface LandView {
  map: MapData;
  land: Land;
  capital?: string;
  options: (provinceId: string) => LandOption[];
}

export function landView(s: GameState, data: GameData): LandView | undefined {
  const info = landInfo(s, data);
  if (!info) return undefined;
  return { map: info.map, land: landOf(s, data), capital: capitalProvince(s, data), options: (id) => landOptions(s, data, id) };
}

interface Props {
  state: GameState;
  dynasty: Dynasty;
  view: LandView;
  onAction: (provinceId: string, action: LandAction) => string;
  onClose: () => void;
}

const LEGEND: MapState[] = ['own', 'vassal', 'free', 'campaign', 'revolt'];
const DEFENSE = ['', '弱い', 'ふつう', '強い'];

// 画面いっぱいの地図。開いている間は時計が止まる
export default function MapSheet({ state: s, dynasty, view, onAction, onClose }: Props) {
  const { map, land, capital } = view;
  const target = s.campaign?.target;
  // 手を打つべき州（反乱、遠征中）があれば、それを選んだ状態で開く
  const [selected, setSelected] = useState<string | undefined>(
    () => Object.keys(land).find((id) => land[id].status === 'revolt') ?? target ?? capital,
  );
  const [result, setResult] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  const count = (x: MapState): number => Object.values(land).filter((v) => v.status === x).length;
  const p = map.provinces.find((x) => x.id === selected);
  const state = p && mapState(land, p.id, target);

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
          {dynasty.name}　{rankOf(land, map)}
        </h2>
        <button type="button" ref={closeRef} onClick={onClose}>
          閉じる
        </button>
      </div>
      <p className="map-count">
        直轄{count('own')}州・属国{count('vassal')}・反乱{count('revolt')}　{treasuryText(s, dynasty)}・軍事力 {s.params.military}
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
              {result}
            </p>
          )}
          {state === 'own' && !result && (
            <p className="muted">{p.id === capital ? '朝廷のある州。ここが落ちれば国が終わる。' : '静かに治まっている。今のところは。'}</p>
          )}
          {view.options(p.id).map((o) => (
            <button type="button" key={o.action} disabled={o.reason !== undefined} onClick={() => setResult(onAction(p.id, o.action))}>
              <span>{o.label}</span>
              <small>{o.reason ?? o.detail}</small>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
