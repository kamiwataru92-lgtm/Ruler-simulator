import type { GameState, LogEntry, Rng } from './types';

// 複製済みの GameState を書き換える小さな道具。領土と海の向こうで共通

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export const add = (n: GameState, key: keyof GameState['params'], v: number): void => {
  n.params[key] = clamp(n.params[key] + v, 0, 100);
};

export const write = (n: GameState, text: string, kind: LogEntry['kind'] = 'event'): void => {
  n.log.push({ reignYear: n.reignYear, year: n.year, text, kind });
};

export const pick = (rng: Rng, xs: string[]): string => xs[rng.int(0, xs.length - 1)];

// 見込みの表示。0.62 →「6割」
export const tenths = (x: number): string => `${Math.round(x * 10)}割`;
