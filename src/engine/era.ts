import type { GameState } from './types';

const KANJI_1_TO_4 = /^\p{Script=Han}{1,4}$/u;

// プレイヤーが入力した元号を検査する。問題がなければ null、あれば理由（日本語）を返す
export function validateEraName(input: string, current?: string): string | null {
  const name = input.trim();
  if (name === '') return '元号を入力してください。';
  if ([...name].length > 4) return '元号は4字までです。';
  if (!KANJI_1_TO_4.test(name)) return '元号は漢字で入力してください。';
  if (current !== undefined && name === current) return '今の元号と同じです。';
  return null;
}

// 入力された元号で確定する。無効な入力なら例外を投げる（UI は先に validateEraName で確認する）
export function confirmEra(s: GameState, input: string): GameState {
  const prompt = s.eraPrompt;
  const current = prompt?.reason === 'kaigen' ? s.eraName : undefined;
  const error = validateEraName(input, current);
  if (error) throw new Error(error);
  const name = input.trim();
  const n = structuredClone(s);
  delete n.eraPrompt;
  n.eraName = name;
  const text =
    prompt?.reason === 'kaigen'
      ? `改元し、新たな元号を「${name}」と定めた。`
      : `元号を「${name}」と定めた。`;
  n.log.push({ reignYear: n.reignYear, year: n.year, kind: 'event', text });
  return n;
}
