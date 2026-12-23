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
  mortality?: number; // 病気や老いで死ぬ率に掛ける数。長生きの君主が続いた時代だけ 1 より小さくする（省略時は1）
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
  power?: PowerId; // 海の向こうへ出られる国。世界地図での国（data/world/history.json の powers）
  words?: Record<string, string>; // この国での言い換え。王のいない国で「陛下」を「閣下」にする、など（text.ts の reword）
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
  world?: { unrest?: number; victims?: number; routes?: string[] }; // 海の向こう：植民地の不満（0〜100）と現地の犠牲、開く航路
  land?: { lose: string[] }; // 国の外になる州
}
// 海の向こうの条件。空でも「世界地図が開いている」ことは求める
export interface WorldWhen {
  colonies?: [number, number];
  posts?: [number, number];
  unrest?: [number, number];
  holds?: string[]; // どれか1つを持っている（商館でもよい）
  colonyIn?: string[]; // どれか1つが、直接治める植民地になっている（商館と自治は数えない）
  unopened?: string[]; // どこにも、まだ自分の船が着いていない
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
  notDynasties?: string[]; // 話が合わないので出さない国
  periodTags?: string[];
  minYear?: number;
  maxYear?: number;
  when?: {
    params?: Partial<Record<ParamKey, [number, number]>>;
    minReignYear?: number;
    maxAge?: number;
    minAge?: number;
    flags?: string[];
    notFlags?: string[];
    world?: WorldWhen;
    land?: { own: string[] }; // 全部を直轄している（属国と反乱中は数えない）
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
  // 海の向こう。なければ、世界地図が開く年の史実の状態とみなす
  world?: WorldState;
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
// 世界地図の上の国
export type PowerId = 'spain' | 'portugal' | 'netherlands' | 'england' | 'france';
export type OverseasLevel = 'post' | 'colony'; // 商館・植民地
// 世界地図の地域。scripts/world-source.mjs から作る
export interface WorldRegion {
  id: string;
  ch: string; // rows の中でこの地域を表す文字
  name: string;
  label: { text: string; x: number; y: number };
  x: number;
  y: number;
  links: string[]; // 船で行き来できるとなり。'home' は本国
  native: number; // 現地の国の強さ 1-3
  wealth: number; // 豊かさ 1-3
  far: number; // 遠さ 1-3
  goods: string; // 産物
  people: string; // 現地の国や人びと。空なら無人島
  known: number; // ヨーロッパの船が初めて着いた年
  note: string;
  tradeOnly?: boolean; // 強大な国なので商館だけ
  shared?: boolean; // いくつもの国が並んで拠点を持てる
  settler?: boolean; // 入植者が多く、のちに独立を求める
  epidemic?: boolean; // ヨーロッパから来た病で、人が大きく減った
  closed?: { from: number; to: number; except: PowerId[] }; // 国を閉ざしていた年
}
export interface WorldMap {
  width: number;
  height: number;
  rows: string[];
  homes: Record<PowerId, { x: number; y: number }>;
  regions: WorldRegion[];
}
// 年表の1行。from..to はその国が持っていた年（両端を含む）。by は終わった理由で、国の名なら次に取った国
export interface HistoryEntry {
  power: PowerId;
  from: number;
  to?: number;
  level: 'route' | OverseasLevel; // route: 行き来だけ
  by?: PowerId | 'native' | 'independence' | 'left';
}
export interface WorldHistory {
  // open: 船団を出せるようになる年、auto: 世界地図が自動で開く年、strength: [その年から, 海での強さ 1-3]
  // later は、途中の年から変わる呼び名
  powers: Record<PowerId, { name: string; later?: { from: number; name: string }; open: number; auto: number; strength: [number, number][] }>;
  unions: { powers: PowerId[]; from: number; to: number }[]; // 同じ王をいただく年
  regions: Record<string, HistoryEntry[]>;
  sources: string[];
}
// 海の向こうの拠点。trouble は続いている反乱か、ほかの国からの攻撃
export interface Holding {
  level: OverseasLevel;
  self?: true; // 自治領
  trouble?: { kind: 'revolt' | 'siege'; since: number; strength: number; by?: PowerId };
}
export type FleetGoal = 'explore' | 'post' | 'colony' | 'attack';
export interface Fleet {
  target: string;
  goal: FleetGoal;
  wins: number;
  losses: number;
}
export type WorldRule = 'squeeze' | 'normal' | 'loose'; // しぼり取る・ふつう・ゆるめる
export interface WorldState {
  routes: string[]; // 自分で開いた航路と、史実で開いていた航路
  held: Record<string, Holding>;
  fleet?: Fleet;
  rule: WorldRule;
  unrest: number; // 植民地の不満 0-100
  victims: number; // 現地の犠牲の大きさ
  // 年表と違う持ち主になった地域。since より後に年表の動きがあれば、そちらに従う
  owners: Record<string, { since: number; power?: PowerId; free?: true }>;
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
