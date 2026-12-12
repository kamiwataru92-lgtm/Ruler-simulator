import type { DeedKey, GameState, Lifestyle, ParamKey } from './types';

export const DEFAULT_STRESS = 20;

export const LIFESTYLES: { id: Lifestyle; label: string; description: string }[] = [
  { id: 'balanced', label: '中庸', description: 'ストレス −3。ほかは何も変わらない' },
  { id: 'diligent', label: '勤勉', description: '臣下の支持 +3・民心 +2・文治 +2。ストレス +8' },
  { id: 'heirs', label: '後継者作り', description: '後継者 +5。国庫 −2・臣下の支持 −1。ストレス −2' },
  { id: 'military', label: '軍務', description: '軍事力 +4・武功 +2。国庫 −3・健康 −1。ストレス +3' },
  { id: 'leisure', label: '遊興', description: 'ストレス −10・健康 +2。民心 −3・失政 +3' },
];

interface YearlyEffect {
  params?: Partial<Record<ParamKey, number>>;
  deeds?: Partial<Record<DeedKey, number>>;
  misrule?: number;
  stress: number;
}

const EFFECTS: Record<Lifestyle, YearlyEffect> = {
  balanced: { stress: -3 },
  diligent: { params: { court: 3, popularity: 2 }, deeds: { civil: 2 }, stress: 8 },
  heirs: { params: { heir: 5, treasury: -2, court: -1 }, stress: -2 },
  military: { params: { military: 4, treasury: -3, health: -1 }, deeds: { martial: 2 }, stress: 3 },
  leisure: { params: { health: 2, popularity: -3 }, misrule: 3, stress: -10 },
};

const clamp100 = (x: number): number => Math.min(100, Math.max(0, x));

export function stressOf(s: GameState): number {
  return s.stress ?? DEFAULT_STRESS;
}

export function lifestyleOf(s: GameState): Lifestyle {
  return s.lifestyle ?? 'balanced';
}

// 1年分の暮らし方・ストレス・属領の効果。advanceYear で年が進んだ直後（運命判定の前）に呼ぶ
export function applyYearlyLifestyle(s: GameState): GameState {
  const n = structuredClone(s);
  const stress = stressOf(s);
  // 年の初めのストレスが 50 を超えた分の 1/10（端数切り捨て）だけ健康が下がる
  const strain = Math.floor(Math.max(0, stress - 50) / 10);
  n.params.health = clamp100(n.params.health - strain);

  const fx = EFFECTS[lifestyleOf(s)];
  for (const [k, v] of Object.entries(fx.params ?? {}) as [ParamKey, number][]) {
    n.params[k] = clamp100(n.params[k] + v);
  }
  for (const [k, v] of Object.entries(fx.deeds ?? {}) as [DeedKey, number][]) {
    n.hidden.deeds[k] = Math.max(0, n.hidden.deeds[k] + v);
  }
  if (fx.misrule) n.hidden.misrule = Math.max(0, n.hidden.misrule + fx.misrule);
  n.stress = clamp100(stress + fx.stress);

  // 植民地・属国からの上がり（反乱リスクは fate.ts の riskMult で掛ける）
  const holdings = s.holdings ?? 0;
  if (holdings > 0) n.params.treasury = clamp100(n.params.treasury + Math.min(4, holdings));
  return n;
}

export function setLifestyle(s: GameState, l: Lifestyle): GameState {
  if (lifestyleOf(s) === l) return s;
  const label = LIFESTYLES.find((x) => x.id === l)!.label;
  const entry = { reignYear: s.reignYear, year: s.year, kind: 'event' as const, text: `暮らし方を「${label}」にした。` };
  // 同じ年に何度も切り替えたときは、最後の1行だけを残す
  const last = s.log.at(-1);
  const sameYearSwitch = last !== undefined && last.year === s.year && last.text.startsWith('暮らし方を「');
  return { ...s, lifestyle: l, log: sameYearSwitch ? [...s.log.slice(0, -1), entry] : [...s.log, entry] };
}
