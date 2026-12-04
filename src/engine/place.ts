import type { Capital, Dynasty } from './types';

// その年に朝廷があった都。期間の外（史実の滅亡後・期間の間）は、それより前の最後の都に留まる。
// 最初の期間より前なら undefined。
export function capitalAt(d: Dynasty, year: number): Capital | undefined {
  let last: Capital | undefined;
  for (const p of [...d.periods].sort((a, b) => a.from - b.from)) {
    for (const c of p.capitals) {
      if (c.from > year) return last;
      if (year <= c.to) return c;
      last = c;
    }
  }
  return last;
}

// 「長安（現在の西安）」。当時と現在で名前が同じなら括弧なし
export function capitalLabel(c: Capital): string {
  return c.name === c.modern ? c.name : `${c.name}（現在の${c.modern}）`;
}

// 「唐・長安（現在の西安）」
export function addressLine(d: Dynasty, year: number): string {
  const c = capitalAt(d, year);
  return c ? `${d.name}・${capitalLabel(c)}` : d.name;
}
