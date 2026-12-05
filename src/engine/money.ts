import type { Currency, Dynasty, GameState } from './types';

const UNITS: [number, string][] = [
  [1e12, '兆'],
  [1e8, '億'],
  [1e4, '万'],
];

// 有効数字3桁に丸める
function round3(x: number): number {
  if (x <= 0) return 0;
  const mag = 10 ** (Math.floor(Math.log10(x)) - 2);
  return Math.round(x / mag) * mag;
}

// 例：45点 × 10万 → 「銭 450万貫」。万・億・兆で表し、有効数字は最大3桁
export function formatMoney(points: number, c: Currency): string {
  const v = round3(Math.max(0, points) * c.perPoint);
  let num = String(Math.round(v));
  for (const [size, word] of UNITS) {
    if (v >= size) {
      num = `${Number((v / size).toPrecision(3))}${word}`;
      break;
    }
  }
  return `${c.name} ${num}${c.unit}`;
}

// その年の通貨（期間に指定があればそちら）。期間の選び方は currentPeriod と同じ
export function currencyAt(d: Dynasty, year: number): Currency {
  let cur = d.periods[0];
  for (const p of d.periods) if (p.from <= year && (!cur || p.from >= cur.from)) cur = p;
  return cur?.currency ?? d.currency;
}

export function treasuryText(s: GameState, d: Dynasty): string {
  return formatMoney(s.params.treasury, currencyAt(d, s.year));
}
