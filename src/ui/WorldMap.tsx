import { useLayoutEffect, useMemo, useRef } from 'react';
import { shapesOf } from './map-shapes';
import type { RegionView, WorldView } from './world-view';

interface Props {
  view: WorldView;
  // 以下は大きい地図だけ。結果画面の小さい地図は、塗り分けだけを見せる
  selected?: string;
  onSelect?: (id: string) => void;
}

const LABEL = 3.1; // 地図の上の字の大きさ（マス）
const SHIP = { hull: 'M-3.2 0h6.4l-1.3 2h-3.8z', mast: 'M-.3 -4.6h.6v4.6h-.6z', sail: 'M.5 -4.2h2.6v3.4h-2.6zM-2.9 -3.6h2.4v2.8h-2.4z' };

type Point = { x: number; y: number };

// 太平洋を渡る道は、地図の左右の端でつなぐ
function legs(path: Point[], width: number): [Point, Point][] {
  return path.slice(1).flatMap((b, i): [Point, Point][] => {
    const a = path[i];
    if (Math.abs(a.x - b.x) <= width / 2) return [[a, b]];
    const [out, back] = a.x < b.x ? [0, width] : [width, 0];
    const run = [Math.abs(a.x - out), Math.abs(b.x - back)];
    const y = a.y + ((b.y - a.y) * run[0]) / (run[0] + run[1]);
    return [[a, { x: out, y }], [{ x: back, y }, b]];
  });
}

// 商館のしるし。自分の国のもの（大きめの赤）と、ほかの国のものを、(x, y) を真ん中にして横に並べる
function Posts({ v, x, y }: { v: RegionView; x: number; y: number }) {
  const own = v.held?.level === 'post' ? 2.6 : 0;
  const gap = 0.7;
  const width = v.flags.length * (2 + gap) + (own ? own + gap : 0) - gap;
  let at = x - width / 2;
  const next = (size: number): number => {
    const from = at;
    at += size + gap;
    return from;
  };
  return (
    <>
      {own > 0 && <rect className="world-post" x={next(own)} y={y - own / 2} width={own} height={own} />}
      {v.flags.map((p) => (
        <rect key={p} className={`world-flag power-${p}`} x={next(2)} y={y - 1} width="2" height="2" />
      ))}
    </>
  );
}

export default function WorldMap({ view, selected, onSelect }: Props) {
  const { map, home, regions } = view;
  const shapes = useMemo(() => shapesOf(map, map.regions), [map]);
  const byId = new Map(regions.map((v) => [v.region.id, v]));
  const target = regions.find((v) => v.fleet)?.region;

  // 開いたときに、選ばれている地域を真ん中に出す
  const scroller = useRef<HTMLDivElement>(null);
  const start = byId.get(selected ?? '')?.region.x ?? home.x;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = (start / map.width) * el.scrollWidth - el.clientWidth / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 選び直すたびに動くと、押しにくい
  }, []);

  const svg = (
    <svg
      className="world-map"
      viewBox={`0 0 ${map.width} ${map.height}`}
      shapeRendering="crispEdges"
      {...(onSelect ? { role: 'group', 'aria-label': '世界の地図' } : { 'aria-hidden': true })}
    >
      <path className="map-sea" d={shapes.sea} />
      <path className="map-plain" d={shapes.plain} />
      {shapes.areas.map(({ item: r, fill, edge }) => {
        const v = byId.get(r.id)!;
        const cls = `region tone-${v.tone}${v.holder ? ` power-${v.holder}` : ''}${r.id === selected ? ' selected' : ''}`;
        const body = (
          <>
            <path className="region-fill" d={fill} />
            <path className="region-edge" d={edge} />
          </>
        );
        if (!onSelect) return <g key={r.id} className={cls}>{body}</g>;
        return (
          <g
            key={r.id}
            className={cls}
            role="button"
            tabIndex={0}
            aria-label={`${v.name}（${v.status}${v.fleet ? '・船団' : ''}）`}
            aria-pressed={r.id === selected}
            onClick={() => onSelect(r.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(r.id);
              }
            }}
          >
            {body}
          </g>
        );
      })}
      {!onSelect && regions.map((v) => v.held && <Posts key={v.region.id} v={{ ...v, flags: [] }} x={v.region.x} y={v.region.y} />)}
      {onSelect && legs(view.path, map.width).map(([a, b], i) => <line key={i} className="world-path" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />)}
      <rect className="map-capital" x={home.x - 1.2} y={home.y - 1.2} width="2.4" height="2.4" />
      {onSelect &&
        regions.map((v) => {
          const { text, x, y } = { ...v.region.label, text: v.label };
          // 端で切れないよう、文字の幅の半分だけ内側に寄せる
          const half = (text.length * LABEL) / 2 + 0.8;
          const tx = Math.min(map.width - half, Math.max(half, x));
          return (
            <g key={v.region.id} aria-hidden="true" className="map-name" onClick={() => onSelect(v.region.id)}>
              <rect x={tx - Math.max(half, 5)} y={y - 3.6} width={Math.max(half, 5) * 2} height="7" />
              <text className={`world-label${v.held ? ' own' : ''}${v.tone === 'unknown' ? ' unknown' : ''}`} x={tx} y={y + 1.1}>
                {text}
              </text>
              <Posts v={v} x={tx} y={y + 3.1} />
            </g>
          );
        })}
      {onSelect && target && (
        <g className="world-ship" transform={`translate(${target.x} ${target.y - 3})`}>
          <path className="ship-hull" d={SHIP.hull + SHIP.mast} />
          <path className="ship-sail" d={SHIP.sail} />
        </g>
      )}
    </svg>
  );
  if (!onSelect) return svg;
  return (
    <div className="world-scroll" role="region" aria-label="世界地図（横にスクロールできます）" tabIndex={0} ref={scroller}>
      {svg}
    </div>
  );
}
