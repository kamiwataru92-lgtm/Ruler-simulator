// 文字のマス目で書かれた地図（~ 海、. 陸、ほかの字は区画）を、SVG のパスにする

interface Grid {
  width: number;
  height: number;
  rows: string[];
}

export interface Shapes<T> {
  sea: string;
  plain: string;
  areas: { item: T; fill: string; edge: string }[];
}

export function shapesOf<T extends { ch: string }>(map: Grid, items: T[]): Shapes<T> {
  const at = (x: number, y: number): string => map.rows[y]?.[x] ?? '~';
  // 横に続くマスを1つの長方形にまとめたパス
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
  const isArea = (c: string): boolean => c !== '~' && c !== '.';
  return {
    sea: path((x, y) => at(x, y) === '~'),
    plain: path((x, y) => at(x, y) === '.'),
    areas: items.map((item) => ({
      item,
      fill: path((x, y) => at(x, y) === item.ch),
      // となりの区画との境。右と下だけを見れば、境の線は1マスの太さになる
      edge: path((x, y) => at(x, y) === item.ch && [at(x + 1, y), at(x, y + 1)].some((c) => isArea(c) && c !== item.ch)),
    })),
  };
}
