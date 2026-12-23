import type { Dynasty, GameState } from './types';

// 王のいない国（オランダ共和国の総督など）では、王の言葉をその国の言葉に置き換える。
// 長い言葉から先に、一度だけ置き換える（「王子」を先に「王」で置き換えてしまわないように）
export function reword(d: Dynasty, text: string): string {
  if (!d.words) return text;
  const keys = Object.keys(d.words).sort((a, b) => b.length - a.length);
  return text.replace(new RegExp(keys.join('|'), 'g'), (w) => d.words![w]);
}

export function fillTemplate(text: string, s: GameState, d: Dynasty): string {
  return reword(d, text)
    .replaceAll('{dynasty}', d.name)
    .replaceAll('{name}', s.regnalName)
    .replaceAll('{era}', s.eraName ?? '')
    .replaceAll('{year}', String(s.year))
    .replaceAll('{reign}', String(s.reignYear))
    .replaceAll('{age}', String(s.age));
}
