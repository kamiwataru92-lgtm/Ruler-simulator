import type { GameState } from './engine/types';

const KEY = 'king-sim:save:v1';
const REQUIRED = ['accession', 'params', 'hidden', 'pending', 'log', 'rngState'] as const;

export function saveGame(s: GameState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 保存できなくてもゲームは続行できる
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
    const o = v as Record<string, unknown>;
    if (o.version !== 1) return null;
    if (REQUIRED.some((k) => o[k] === undefined || o[k] === null)) return null;
    return v as GameState;
  } catch {
    return null;
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 無視
  }
}
