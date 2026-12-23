import type { ReactNode } from 'react';
import type { Dynasty } from '../engine/types';
import RulerSprite from './RulerSprite';

// 場面：地域色の空と地面、宮殿のシルエット（角ばった矩形だけで描く）。
// その手前（.scene-ruler）に君主のドット絵を立たせる。
type Kind = 'east' | 'rome' | 'castle';

function kindOf(d: Dynasty): Kind {
  if (d.region !== 'west') return 'east';
  return d.id === 'rome' ? 'rome' : 'castle';
}

// [x, y, w, h]
type R = [number, number, number, number];

const SHAPES: Record<Kind, R[]> = {
  // 東：基壇の上に二重の反り屋根の楼閣
  east: [
    [44, 38, 72, 4], // 基壇
    [50, 34, 60, 4],
    [56, 26, 48, 8], // 一階の壁
    [44, 23, 72, 3], // 一層目の屋根
    [48, 21, 64, 2],
    [42, 24, 4, 2], // 軒の反り
    [114, 24, 4, 2],
    [62, 15, 36, 6], // 二階
    [54, 12, 52, 3], // 二層目の屋根
    [58, 10, 44, 2],
    [52, 13, 4, 2],
    [104, 13, 4, 2],
    [76, 7, 8, 3], // 棟飾り
  ],
  // ローマ：列柱の神殿の上にドーム
  rome: [
    [46, 38, 68, 4], // 基壇
    [50, 35, 60, 3],
    [52, 24, 4, 11], // 列柱
    [62, 24, 4, 11],
    [72, 24, 4, 11],
    [84, 24, 4, 11],
    [94, 24, 4, 11],
    [104, 24, 4, 11],
    [50, 21, 60, 3], // 梁
    [58, 18, 44, 3], // ドーム（階段状）
    [62, 15, 36, 3],
    [66, 12, 28, 3],
    [71, 10, 18, 2],
    [78, 7, 4, 3], // 頂塔
  ],
  // 西欧：塔のある城
  castle: [
    [44, 38, 72, 4],
    [52, 24, 56, 14], // 城壁
    [52, 22, 4, 2], // 狭間
    [60, 22, 4, 2],
    [96, 22, 4, 2],
    [104, 22, 4, 2],
    [44, 14, 12, 24], // 左の塔
    [104, 14, 12, 24], // 右の塔
    [44, 11, 3, 3],
    [49, 11, 2, 3],
    [53, 11, 3, 3],
    [104, 11, 3, 3],
    [109, 11, 2, 3],
    [113, 11, 3, 3],
    [70, 10, 20, 28], // 主塔
    [70, 7, 4, 3],
    [78, 7, 4, 3],
    [86, 7, 4, 3],
  ],
};

interface Props {
  dynasty: Dynasty;
  year: number;
  age: number;
  map?: ReactNode; // 右側に出す小さな地図。あるときは君主を左に寄せる
}

export default function Scene({ dynasty, year, age, map }: Props) {
  const kind = kindOf(dynasty);
  return (
    <div className={`scene scene-${kind}${map ? ' has-map' : ''}`}>
      <svg aria-hidden="true" className="scene-back" viewBox="0 0 160 48" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges">
        <rect className="scene-sky" x="0" y="0" width="160" height="48" />
        <rect className="scene-sky-low" x="0" y="26" width="160" height="16" />
        <rect className="scene-ground" x="0" y="42" width="160" height="6" />
        <g className="scene-palace">
          {SHAPES[kind].map(([x, y, w, h], i) => (
            <rect key={i} x={x} y={y} width={w} height={h} />
          ))}
        </g>
      </svg>
      <div className="scene-ruler">
        <RulerSprite dynasty={dynasty} year={year} age={age} />
      </div>
      {map}
    </div>
  );
}
