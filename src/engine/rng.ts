import type { Rng } from './types';

// mulberry32: 32bitの状態だけで再現・復元できるシード付き乱数
export function restoreRng(state: number): Rng {
  let s = state >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pickWeighted(items, weight) {
      let total = 0;
      for (const it of items) total += Math.max(0, weight(it));
      if (items.length === 0 || total <= 0) throw new Error('pickWeighted: no positive weight');
      let r = next() * total;
      let last = items[0];
      for (const it of items) {
        const w = Math.max(0, weight(it));
        if (w <= 0) continue;
        last = it;
        if (r < w) return it;
        r -= w;
      }
      return last;
    },
    state: () => s,
  };
}

export function createRng(seed: number): Rng {
  return restoreRng(seed);
}
