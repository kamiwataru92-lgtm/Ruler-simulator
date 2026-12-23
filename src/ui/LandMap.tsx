import { useMemo } from 'react';
import type { Land, LandStatus, MapData, Province } from '../engine/types';

interface Props {
  map: MapData;
  land: Land;
  capital?: string;
  campaign?: string; // 遠征先の州
  changed?: string[]; // 点滅させる州
  year?: number; // 年が変わるたびに点滅し直す
  // 以下は大きい地図だけ
  labels?: boolean;
  selected?: string;
  onSelect?: (id: string) => void;
}

export type MapState = LandStatus | 'free' | 'campaign';

export function mapState(land: Land, id: string, campaign?: string): MapState {
  return land[id]?.status ?? (id === campaign ? 'campaign' : 'free');
}

export const STATE_LABEL: Record<MapState, string> = {
  own: '直轄領',
  vassal: '属国',
  revolt: '反乱',
  campaign: '遠征中',
  free: '国の外',
};

interface Shapes {
  sea: string;
  plain: string;
  provinces: { p: Province; fill: string; edge: string }[];
}

// 横に続くマスを1つの長方形にまとめたパス
function shapesOf(map: MapData): Shapes {
  const path = (hit: (x: number, y: number) => boolean): string => {
    let d = '';
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (!hit(x, y)) continue;
        const from = x;
        while (x + 1 < map.width && hit(x + 1, y)) x++;
        d += `M${from} ${y}h${x + 1 - from}v1h${from - x - 1}z`;
      }
    }
    return d;
  };
  const at = (x: number, y: number): string => map.rows[y]?.[x] ?? '~';
  const isProvince = (c: string): boolean => c !== '~' && c !== '.';
  return {
    sea: path((x, y) => at(x, y) === '~'),
    plain: path((x, y) => at(x, y) === '.'),
    provinces: map.provinces.map((p) => ({
      p,
      fill: path((x, y) => at(x, y) === p.ch),
      edge: path((x, y) => at(x, y) === p.ch && [at(x + 1, y), at(x, y + 1)].some((c) => isProvince(c) && c !== p.ch)),
    })),
  };
}

export default function LandMap({ map, land, capital, campaign, changed = [], year, labels, selected, onSelect }: Props) {
  const shapes = useMemo(() => shapesOf(map), [map]);
  const cap = map.provinces.find((p) => p.id === capital);
  return (
    <svg
      className="land-map"
      viewBox={`0 0 ${map.width} ${map.height}`}
      shapeRendering="crispEdges"
      {...(onSelect ? { role: 'group', 'aria-label': `${map.name}の地図` } : { 'aria-hidden': true })}
    >
      <path className="map-sea" d={shapes.sea} />
      <path className="map-plain" d={shapes.plain} />
      {shapes.provinces.map(({ p, fill, edge }) => {
        const state = mapState(land, p.id, campaign);
        const cls = `province province-${state}${p.id === selected ? ' selected' : ''}`;
        const body = (
          <>
            <path className="province-fill" d={fill} />
            <path className="province-edge" d={edge} />
            {changed.includes(p.id) && <path key={year} className="province-flash" d={fill} />}
          </>
        );
        if (!onSelect) return <g key={p.id} className={cls}>{body}</g>;
        return (
          <g
            key={p.id}
            className={cls}
            role="button"
            tabIndex={0}
            aria-label={`${p.name}（${STATE_LABEL[state]}）`}
            aria-pressed={p.id === selected}
            onClick={() => onSelect(p.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(p.id);
              }
            }}
          >
            {body}
          </g>
        );
      })}
      {cap && <rect className="map-capital" x={cap.x - 1} y={cap.y - (labels ? 6 : 1)} width="3" height="3" />}
      {labels &&
        map.provinces.map((p) => {
          // 端で切れないよう、文字の幅の半分だけ内側に寄せる
          const { text, x, y } = p.label;
          const small = text.length > 3;
          const half = (text.length * (small ? 3.3 : 4)) / 2 + 1;
          const tx = Math.min(map.width - half, Math.max(half, x));
          const ty = Math.min(map.height - 2, y + 1.5);
          // 小さな島や、名前が海の上にはみ出す州もあるので、名前を押しても選べるようにする
          return (
            <g key={p.id} aria-hidden="true" className="map-name" onClick={() => onSelect?.(p.id)}>
              <rect x={tx - half + 1} y={ty - 4.5} width={half * 2 - 2} height="6" />
              <text className={small ? 'map-label small' : 'map-label'} x={tx} y={ty}>
                {text}
              </text>
            </g>
          );
        })}
    </svg>
  );
}
