import { useMemo } from 'react';
import type { Dynasty } from '../engine/types';
import { SPRITE_H, SPRITE_W, ageStage, costumeOf, rulerPixels } from './ruler';

interface Props {
  dynasty: Dynasty;
  year: number;
  age: number;
}

// 君主のドット絵。横に続く同じ色のマスは1つの四角にまとめる
export default function RulerSprite({ dynasty, year, age }: Props) {
  const costume = costumeOf(dynasty, year);
  const stage = ageStage(age);
  const rects = useMemo(() => {
    const out: { x: number; y: number; w: number; fill: string }[] = [];
    rulerPixels(costume, stage).forEach((row, y) => {
      row.forEach((fill, x) => {
        if (!fill) return;
        const last = out[out.length - 1];
        if (last && last.y === y && last.x + last.w === x && last.fill === fill) last.w += 1;
        else out.push({ x, y, w: 1, fill });
      });
    });
    return out;
  }, [costume, stage]);
  return (
    <svg
      className="ruler-sprite"
      viewBox={`0 0 ${SPRITE_W} ${SPRITE_H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      data-costume={costume}
      data-stage={stage}
    >
      {rects.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}
