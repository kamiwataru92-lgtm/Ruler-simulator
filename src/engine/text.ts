import type { Dynasty, GameState } from './types';

export function fillTemplate(text: string, s: GameState, d: Dynasty): string {
  return text
    .replaceAll('{dynasty}', d.name)
    .replaceAll('{name}', s.regnalName)
    .replaceAll('{era}', s.eraName ?? '')
    .replaceAll('{year}', String(s.year))
    .replaceAll('{reign}', String(s.reignYear))
    .replaceAll('{age}', String(s.age));
}
