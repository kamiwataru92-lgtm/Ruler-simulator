export type Region = 'china' | 'korea' | 'japan' | 'west';
export type ParamKey = 'treasury' | 'military' | 'popularity' | 'court' | 'health' | 'heir';
export type Params = Record<ParamKey, number>; // 0-100
export type DeedKey = 'martial' | 'civil' | 'reform' | 'diplomacy' | 'building';
export interface Hidden {
  deeds: Record<DeedKey, number>;
  tyranny: number;
  misrule: number;
}
export type RiskKey = 'assassination' | 'deposition' | 'war' | 'rebellion' | 'plague' | 'famine';
export type AccessionRoute = 'founder' | 'hereditary' | 'brother' | 'installed' | 'usurped';
export type EndingKind =
  | 'natural'
  | 'illness'
  | 'battle'
  | 'assassinated'
  | 'deposed'
  | 'fall'
  | 'abdicated';
export type NamingConvention =
  | 'china_shigo'
  | 'china_byogo'
  | 'china_byogo_or_era'
  | 'korea'
  | 'japan'
  | 'west'
  | 'rome'; // ローマ皇帝：あだ名ではなく、死後に神格化か記録抹殺刑

// 都。from..to はその都に朝廷があった年（両端を含む）。name は当時の呼び方、modern は現在の地名
export interface Capital {
  from: number;
  to: number;
  name: string;
  modern: string;
}
// 通貨。国庫（0〜100 の点数）を表示用の金額に換算する。例：唐 { name: '銭', unit: '貫', perPoint: 100000 }
export interface Currency {
  name: string;
  unit: string;
  perPoint: number; // 国庫1点あたりの金額
}
export type Lifestyle = 'balanced' | 'diligent' | 'heirs' | 'military' | 'leisure';
export interface Period {
  id: string;
  label: string;
  from: number;
  to: number;
  rulerCount: number; // 抽選の重み
  avgReign: number; // 年。統計表示に使う
  annual: Record<RiskKey, number>; // 年あたりの基礎確率 0-1
  startParams: Params;
  accessionAge: { min: number; max: number; mean: number };
  routes: Partial<Record<AccessionRoute, number>>; // 比率
  stats: { survive5: number; survive10: number; assassinatedPct: number; deposedPct: number }; // 0-100
  tags: string[]; // 例: 'chaos', 'late'
  sources: string[];
  capitals: Capital[]; // 期間の年の範囲を隙間なく覆う
  ordinalStart?: number; // この期間の最初の君主が第何代か（指定時は前の期間からの通し番号より優先）
  currency?: Currency; // この期間だけ王朝の通貨と違うとき
}
export interface Dynasty {
  id: string;
  name: string;
  region: Region;
  surname?: string;
  convention: NamingConvention;
  shigoBaseLength?: number; // 長い諡号の基本の字数
  ordinalOffset?: number; // 通し番号に足す数（期間に ordinalStart が無いときに使う）
  namesFile: string; // data/names/ のファイル名
  currency: Currency;
  periods: Period[];
}
export interface Effect {
  params?: Partial<Params>;
  deeds?: Partial<Record<DeedKey, number>>;
  tyranny?: number;
  misrule?: number;
  risk?: { key: RiskKey; mult: number; years: number }[];
  setFlags?: string[];
  clearFlags?: string[];
  ending?: EndingKind;
}
export interface Choice {
  id: string;
  label: string;
  result: string;
  effect: Effect;
}
export type EventCategory =
  | 'war'
  | 'court'
  | 'domestic'
  | 'diplomacy'
  | 'succession'
  | 'disaster'
  | 'culture'
  | 'personal';
export interface GameEvent {
  id: string;
  category: EventCategory;
  weight: number;
  text: string;
  regions?: Region[];
  dynasties?: string[];
  periodTags?: string[];
  when?: {
    params?: Partial<Record<ParamKey, [number, number]>>;
    minReignYear?: number;
    maxAge?: number;
    minAge?: number;
    flags?: string[];
    notFlags?: string[];
  };
  riskKey?: RiskKey; // 指定時は重みに基礎確率を掛ける
  repeatable?: boolean;
  choices: Choice[];
}
export type PolicyCategory = 'war' | 'holdings' | 'build' | 'domestic' | 'diplomacy' | 'court';
// 施策の結果。holdings は植民地・属国の増減（0 未満にはならない）
export interface PolicyOutcome {
  text: string;
  effect: Effect & { holdings?: number };
}
// 施策（プレイヤーが国庫を使って自分から起こす行動）。条件は出来事と同じ考え方
export interface Policy {
  id: string;
  category: PolicyCategory;
  label: string;
  description: string; // 効果のめやす
  cost: number; // 国庫の点数
  cooldown: number; // 使ったあと使えない年数
  regions?: Region[];
  dynasties?: string[];
  periodTags?: string[];
  minYear?: number;
  maxYear?: number;
  when?: GameEvent['when'];
  chance?: 'military' | number; // 指定時は成否を判定する。'military' は軍事力で決まる
  success: PolicyOutcome;
  failure?: PolicyOutcome;
  land?: 'own' | 'vassal'; // 成功して属領が増えたとき、地図で隣の州がどうなるか
}
export interface Accession {
  dynastyId: string;
  periodId: string;
  year: number;
  age: number;
  route: AccessionRoute;
  ordinal: number; // 第何代か
}
export interface ActiveRisk {
  key: RiskKey;
  mult: number;
  untilReignYear: number;
}
export interface LogEntry {
  reignYear: number;
  year: number;
  text: string;
  kind: 'event' | 'quiet' | 'stat' | 'ending' | 'accession';
}
export interface Ending {
  kind: EndingKind;
  year: number;
  age: number;
  text: string;
}
export interface GameState {
  version: 1;
  seed: number;
  rngState: number;
  accession: Accession;
  regnalName: string;
  eraName?: string;
  // プレイヤーに元号を決めてもらう待ち（即位時・改元時）。suggestion は入力欄の初期値
  eraPrompt?: { reason: 'accession' | 'kaigen'; suggestion: string };
  year: number;
  reignYear: number;
  age: number;
  params: Params;
  hidden: Hidden;
  flags: string[];
  risks: ActiveRisk[];
  usedEvents: string[];
  pending: string[]; // 未回答のイベントID（先頭が表示中）
  log: LogEntry[];
  ending?: Ending;
  // 以下は古いセーブにはない。なければ既定値（ストレス 20・中庸・属領 0・待ち時間なし）
  stress?: number; // 0-100
  lifestyle?: Lifestyle;
  holdings?: number; // 植民地・属国の数
  policyCooldowns?: Record<string, number>;
  // 領土。なければ即位年の領土（data/territories）とみなす
  land?: Land;
  campaign?: Campaign;
  landChanged?: string[]; // この年に変わった州（地図で点滅させる）
}
// 州の状態。書かれていない州は国の外
export type LandStatus = 'own' | 'vassal' | 'revolt';
export type Land = Record<string, { status: LandStatus; since?: number }>; // since: 反乱が始まった在位年
// 進行中の遠征。wins が州の守りの強さに達したら直轄領になる
export interface Campaign {
  target: string;
  wins: number;
  losses: number;
}
export interface Province {
  id: string;
  ch: string; // rows の中でこの州を表す文字
  name: string;
  defense: number; // 1-3
  x: number; // 中心（マス）。都の印を置く
  y: number;
  label: { text: string; x: number; y: number }; // 地図に出す短い名前と、その位置
  adj: string[];
}
export interface MapData {
  id: string;
  name: string;
  width: number;
  height: number;
  scale: number; // 国の格を数えるときの倍率
  rows: string[]; // '~' 海、'.' 名前のない土地、それ以外は州の ch
  provinces: Province[];
}
export interface Territory {
  dynastyId: string;
  map: string;
  capitals: Record<string, string>; // 都の名前（当時）→ 州
  starts: { from: number; own: string[]; vassal: string[] }[]; // from の年からの、史実に近い領土
}
export interface PosthumousTitle {
  callName: string; // 例「唐の世宗」「シャルル9世 残虐王」
  fullShigo?: string; // 長い諡号の全文
  shigoLength?: number;
  byogo?: string;
  shigo?: string;
  epithet?: string;
  // ローマ皇帝の死後：神格化／何もなし／記録抹殺刑（ダムナティオ・メモリアエ）
  romanFate?: 'deified' | 'none' | 'damnatio';
  demoted: boolean;
  verdict: 'great' | 'ordinary' | 'tragic' | 'tyrant' | 'demoted';
}
export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pickWeighted<T>(items: T[], weight: (t: T) => number): T;
  state(): number;
}
