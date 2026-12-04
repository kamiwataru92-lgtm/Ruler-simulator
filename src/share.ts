import { reignLength } from './engine/stats';
import type { EndingKind, GameState, PosthumousTitle } from './engine/types';

const ENDING_JA: Record<EndingKind, string> = {
  natural: '天寿をまっとうした',
  illness: '病に倒れた',
  battle: '戦場に散った',
  assassinated: '暗殺された',
  deposed: '廃位された',
  fall: '国が滅びた',
  abdicated: '退位した',
};

export function shareText(s: GameState, t: PosthumousTitle, dynastyName: string, rulerTotal?: number): string {
  const lines = [`【王様シミュレーター】${dynastyName}の君主になった`, `死後の呼び名：${t.callName}`];
  const end = s.ending ? `（${ENDING_JA[s.ending.kind]}）` : '';
  if (t.romanFate === 'deified') lines.push('死後、神格化された');
  if (t.romanFate === 'damnatio') lines.push('死後、記録抹殺刑で名前が削られた');
  lines.push(`在位${reignLength(s)}年${end}`);
  if (rulerTotal !== undefined) lines.push(`歴代${rulerTotal}人の君主のうちの1人`);
  if (t.shigoLength !== undefined) lines.push(`諡号は${t.shigoLength}字に達した`);
  lines.push('#王様シミュレーター');
  return lines.join('\n');
}
