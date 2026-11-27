import type { GameData } from '../engine/data';
import type {
  AccessionRoute,
  DeedKey,
  Dynasty,
  EndingKind,
  GameState,
  ParamKey,
  Period,
  Region,
} from '../engine/types';

export const PARAM_LABELS: Record<ParamKey, string> = {
  treasury: '国庫',
  military: '軍事力',
  popularity: '民心',
  court: '臣下の支持',
  health: '健康',
  heir: '後継者',
};
export const PARAM_ORDER: ParamKey[] = ['treasury', 'military', 'popularity', 'court', 'health', 'heir'];

export const DEED_LABELS: Record<DeedKey, string> = {
  martial: '武断',
  civil: '文治',
  reform: '改革',
  diplomacy: '外交',
  building: '造営',
};

export const ENDING_LABELS: Record<EndingKind, string> = {
  natural: '天寿',
  illness: '病没',
  battle: '戦死',
  assassinated: '暗殺',
  deposed: '廃位',
  fall: '亡国',
  abdicated: '退位',
};

export const ROUTE_TEXT: Record<AccessionRoute, string> = {
  founder: '自ら兵を挙げ、新たな王朝を開いた。前の王朝の滅亡には、いくらか心当たりがある。',
  hereditary: '先代の崩御を受け、順当に位を継いだ。順当であること自体が、この時代では珍しい。',
  brother: '兄の跡を継いだ。兄の子らがどこへ行ったのか、誰も尋ねなかった。',
  installed: '有力者たちに担がれて即位した。担いだ者は、降ろし方もよく知っている。',
  usurped: '前の君主から位を奪った。正統性は、後で史官が書き足してくれる。',
};

export function themeOf(region: Region | undefined): 'east' | 'west' {
  return region === 'west' ? 'west' : 'east';
}

export function dynastyOf(s: GameState, data: GameData): Dynasty {
  const d = data.dynasties.find((x) => x.id === s.accession.dynastyId);
  if (!d) throw new Error(`unknown dynasty: ${s.accession.dynastyId}`);
  return d;
}

export function accessionPeriod(s: GameState, d: Dynasty): Period {
  return d.periods.find((p) => p.id === s.accession.periodId) ?? d.periods[0];
}

export function rulerTotalOf(data: GameData): number {
  return data.dynasties.reduce((sum, d) => sum + d.periods.reduce((a, p) => a + p.rulerCount, 0), 0);
}

// 最も積み上げた業績の傾向。何もしていなければ null。
export function dominantDeedLabel(s: GameState): string | null {
  let best: DeedKey | null = null;
  for (const k of Object.keys(DEED_LABELS) as DeedKey[]) {
    if (s.hidden.deeds[k] > 0 && (best === null || s.hidden.deeds[k] > s.hidden.deeds[best])) best = k;
  }
  return best === null ? null : DEED_LABELS[best];
}
