# 王様シミュレーター v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 架空の君主としてランダムな国・時代に即位し、1年ずつ治世を送り、死後に廟号・諡号・あだ名で評価される、スマホ向けのブラウザゲームv1を作る。

**Architecture:** ゲームのロジック（抽選・年の進行・運命判定・出来事・死後名）は `src/engine/` にUIから独立した純粋関数として置き、シード付き乱数で再現できるようにする。王朝・名前・出来事はすべて `src/data/` のJSONに置き、読み込み時にバリデーションする。UIは `src/ui/` のReactコンポーネントで、状態はlocalStorageに保存する。

**Tech Stack:** Vite, TypeScript (strict), React 18, Vitest, GitHub Pages (GitHub Actions)

**Spec:** `docs/superpowers/specs/2026-11-28-king-simulator-design.md`

## Global Constraints

- 静的サイトのみ。サーバー・API・外部通信なし。
- UIの言語は日本語。スマホ縦向き（幅360px）で崩れないこと。
- 登場人物はすべて架空。実在の人物を笑いのネタにしない。
- 文章：出来事・結末・死後名はブラックユーモア寄り（皮肉を込めて一歩引いた視点）。統計の表示だけは淡々と書く。
- 抽選の重みは**君主の人数比**（期間の `rulerCount`）に厳密に従う。
- 史実から分岐する。大事件は固定の年に起こさず、その時期に起こりやすくするだけ。
- どんな状態でも、死亡・暗殺・災害の確率はゼロにしない。
- 1年の出来事は0〜2件。同じイベントは1プレイで繰り返さない（`repeatable: true` を除く）。何も起きない年は自動で進める。1プレイの目安は15〜30分。
- 日本は、古代・親政期・建武の新政だけを対象にする（院政期と近代は対象外）。
- 王朝や出来事の追加は、データファイルを足すだけでできること（engineの改修は不要）。
- パラメータはすべて0〜100の範囲に収める。
- engineの関数はシード付き乱数 `Rng` だけを使う（`Math.random` は使わない）。

## Review Focus

1. **出来事の選択中にリロード** → 同じ出来事・同じ選択肢から再開でき、二重に適用されない（Task 9でテスト）。
2. **幼帝（即位年齢15歳未満）** → 成人するまでは摂政がいる状態で、臣下の支持が低いと廃位されやすい（Task 5・6でテスト）。
3. **長い治世でイベントの候補が尽きる** → 落ちずに「何もない年」として進み続ける（Task 7でテスト）。
4. **在位中に王朝が滅ぶ** → `fall` で終了し、死後名が「末帝」「哀宗」の系統になる。王朝の初代以外に「太祖」は付かない（Task 8でテスト）。
5. **効果でパラメータが範囲外になる** → 0〜100に丸められる（Task 6でテスト）。

---

## File Structure

```
king-simulator/
  index.html, vite.config.ts, tsconfig.json, package.json
  .github/workflows/deploy.yml
  src/
    main.tsx, App.tsx, styles.css
    engine/
      types.ts        型の定義（全タスク共通）
      rng.ts          シード付き乱数
      data.ts         データ読み込み＋バリデーション
      draw.ts         即位の抽選
      names.ts        即位時の名前・年号
      fate.ts         毎年の運命判定（死亡・暗殺・廃位・亡国）
      events.ts       出来事の選択・適用
      game.ts         ゲームの開始と年の進行
      stats.ts        節目の統計表示
      posthumous.ts   死後名の判定
      text.ts         テンプレートの差し込み
    save.ts           localStorageへの保存
    share.ts          シェア用テキスト
    ui/ TitleScreen.tsx, AccessionScreen.tsx, ReignScreen.tsx,
        ParamBar.tsx, EventCard.tsx, LogView.tsx, ResultScreen.tsx
    data/
      dynasties/*.json   王朝ごとに1ファイル
      names/*.json       地域ごとの名前パーツ
      events/*.json      カテゴリ・地域ごとのイベント
  tests/  (src と同じ構成で *.test.ts)
```

---

### Task 1: プロジェクトの土台・型・シード付き乱数

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/engine/types.ts`, `src/engine/rng.ts`
- Test: `tests/engine/rng.test.ts`

**Interfaces:**
- Produces: 以下の `types.ts` の型すべて。`rng.ts` から `createRng(seed: number): Rng`、`restoreRng(state: number): Rng`

`types.ts`（ここにある名前と形がそのまま契約になる）：
```ts
export type Region = 'china' | 'korea' | 'japan' | 'west';
export type ParamKey = 'treasury' | 'military' | 'popularity' | 'court' | 'health' | 'heir';
export type Params = Record<ParamKey, number>;            // 0-100
export type DeedKey = 'martial' | 'civil' | 'reform' | 'diplomacy' | 'building';
export interface Hidden { deeds: Record<DeedKey, number>; tyranny: number; misrule: number }
export type RiskKey = 'assassination' | 'deposition' | 'war' | 'rebellion' | 'plague' | 'famine';
export type AccessionRoute = 'founder' | 'hereditary' | 'brother' | 'installed' | 'usurped';
export type EndingKind = 'natural' | 'illness' | 'battle' | 'assassinated' | 'deposed' | 'fall' | 'abdicated';
export type NamingConvention = 'china_shigo' | 'china_byogo' | 'china_byogo_or_era' | 'korea' | 'japan' | 'west';

export interface Period {
  id: string; label: string; from: number; to: number;
  rulerCount: number;                       // 抽選の重み
  avgReign: number;                         // 年。統計表示に使う
  annual: Record<RiskKey, number>;          // 年あたりの基礎確率 0-1
  startParams: Params;
  accessionAge: { min: number; max: number; mean: number };
  routes: Partial<Record<AccessionRoute, number>>;  // 比率
  stats: { survive5: number; survive10: number; assassinatedPct: number; deposedPct: number };  // 0-100
  tags: string[];                           // 例: 'chaos', 'late'
  sources: string[];
}
export interface Dynasty {
  id: string; name: string; region: Region; surname?: string;
  convention: NamingConvention; shigoBaseLength?: number;   // 長い諡号の基本の字数
  namesFile: string;                        // data/names/ のファイル名
  periods: Period[];
}
export interface Effect {
  params?: Partial<Params>; deeds?: Partial<Record<DeedKey, number>>;
  tyranny?: number; misrule?: number;
  risk?: { key: RiskKey; mult: number; years: number }[];
  setFlags?: string[]; clearFlags?: string[];
  ending?: EndingKind;
}
export interface Choice { id: string; label: string; result: string; effect: Effect }
export type EventCategory = 'war' | 'court' | 'domestic' | 'diplomacy' | 'succession' | 'disaster' | 'culture' | 'personal';
export interface GameEvent {
  id: string; category: EventCategory; weight: number; text: string;
  regions?: Region[]; dynasties?: string[]; periodTags?: string[];
  when?: { params?: Partial<Record<ParamKey, [number, number]>>; minReignYear?: number;
           maxAge?: number; minAge?: number; flags?: string[]; notFlags?: string[] };
  riskKey?: RiskKey;                        // 指定時は重みに基礎確率を掛ける
  repeatable?: boolean;
  choices: Choice[];
}
export interface Accession {
  dynastyId: string; periodId: string; year: number; age: number;
  route: AccessionRoute; ordinal: number;   // 第何代か
}
export interface ActiveRisk { key: RiskKey; mult: number; untilReignYear: number }
export interface LogEntry { reignYear: number; year: number; text: string; kind: 'event' | 'quiet' | 'stat' | 'ending' | 'accession' }
export interface Ending { kind: EndingKind; year: number; age: number; text: string }
export interface GameState {
  version: 1; seed: number; rngState: number;
  accession: Accession; regnalName: string; eraName?: string;
  year: number; reignYear: number; age: number;
  params: Params; hidden: Hidden; flags: string[]; risks: ActiveRisk[];
  usedEvents: string[]; pending: string[];  // 未回答のイベントID（先頭が表示中）
  log: LogEntry[]; ending?: Ending;
}
export interface PosthumousTitle {
  callName: string;          // 例「唐の世宗」「シャルル9世 残虐王」
  fullShigo?: string;        // 長い諡号の全文
  shigoLength?: number;
  byogo?: string; shigo?: string; epithet?: string;
  demoted: boolean;
  verdict: 'great' | 'ordinary' | 'tragic' | 'tyrant' | 'demoted';
}
export interface Rng { next(): number; int(min: number, max: number): number;
  pickWeighted<T>(items: T[], weight: (t: T) => number): T; state(): number }
```

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` 相当の土台を作り、`vitest` を追加する。`vite.config.ts` に `base: '/king-simulator/'` と vitest の設定を入れ、`npm test` で `vitest run` が動くようにする。
- [ ] **Step 2: 失敗するテストを書く** `tests/engine/rng.test.ts`
  - `same seed gives same sequence`：`createRng(42)` を2つ作り、10回の `next()` が一致する
  - `next is in [0,1)`：1000回すべて `>= 0 && < 1`
  - `int is inclusive`：`int(1,3)` を1000回呼んで、1と3が両方出る
  - `pickWeighted respects zero weight`：重み `[0, 1]` の要素は常に2番目が返る
  - `restore continues sequence`：5回呼んだあとの `state()` から `restoreRng` で作り直すと、続きの5回が元と一致する
- [ ] **Step 3:** `npm test` を実行して失敗を確認する
- [ ] **Step 4:** `rng.ts` を実装する（mulberry32を使い、32bitの状態を `state()` で返す）
- [ ] **Step 5:** `npm test` を実行してPASSを確認する。`npm run build` も成功すること
- [ ] **Step 6:** `git init` して Commit `feat: scaffold project, types, seeded rng`

---

### Task 2: データ読み込みとバリデーション（サンプル2王朝）

**Files:**
- Create: `src/engine/data.ts`, `src/data/dynasties/tang.json`, `src/data/dynasties/rome.json`, `src/data/names/china.json`, `src/data/names/west.json`, `src/data/events/sample.json`
- Test: `tests/engine/data.test.ts`

**Interfaces:**
- Consumes: `types.ts`
- Produces: `loadGameData(): GameData`、`validateGameData(d: GameData): string[]`（エラーメッセージの配列。空なら正常）、
  `interface GameData { dynasties: Dynasty[]; names: Record<string, NamePool>; events: GameEvent[] }`、
  `interface NamePool { given: string[]; given2?: string[]; eraChars?: string[]; westNames?: string[]; byogo?: Record<string, string[]>; shigo?: Record<string, string[]>; beautyChars?: string[]; epithets?: Record<string, string[]> }`
  （`byogo`・`shigo`・`epithets` のキーは `PosthumousTitle['verdict']` または `DeedKey`）
- データは `import.meta.glob('../data/**/*.json', { eager: true })` で読み込む

- [ ] **Step 1: 失敗するテストを書く**
  - `real data is valid`：`validateGameData(loadGameData())` が `[]`
  - `detects period overlap`：同じ王朝で年が重なる期間があると、エラーに王朝IDが含まれる
  - `detects params out of range`：`startParams.treasury = 120` でエラーになる
  - `detects unknown dynasty in event`：`dynasties: ['nope']` のイベントでエラーになる
  - `detects choice-less event`：`choices: []` でエラーになる
  - `detects missing names file`：`namesFile` が存在しないとエラーになる
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** `data.ts` を実装する。サンプルデータとして、唐（前期・後期の2期間）、ローマ（元首政期・軍人皇帝時代の2期間。軍人皇帝時代は `tags: ['chaos']`）、それぞれのイベントを3件ずつ用意する。数値は概算でよいが `sources` を必ず書く
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: data loading and validation`

---

### Task 3: 即位の抽選

**Files:**
- Create: `src/engine/draw.ts`
- Test: `tests/engine/draw.test.ts`

**Interfaces:**
- Consumes: `Rng`, `Dynasty`, `GameData`
- Produces: `drawAccession(dynasties: Dynasty[], rng: Rng, opts?: { dynastyId?: string }): Accession`

アルゴリズム：全王朝の全期間を `rulerCount` の重みで1つ選ぶ → 即位年は期間内で一様に選ぶ → 即位年齢は `accessionAge` の範囲で、`mean` を中心にした三角分布 → 経緯は `routes` の比率で選ぶ → `ordinal` = その期間より前の期間の `rulerCount` の合計 + 期間内の位置（年から線形に計算）+ 1。`ordinal === 1` のときだけ `route = 'founder'`（それ以外では founder を選ばない）。

- [ ] **Step 1: 失敗するテストを書く**
  - `weights follow rulerCount`：`rulerCount` が10と30の2期間で1万回抽選すると、後者の割合が0.75±0.02
  - `year within period`：抽選された `year` が `from..to` の範囲内
  - `age within range`：`age` が `min..max` の範囲内
  - `dynastyId option restricts draw`：`{ dynastyId: 'rome' }` を指定すると常にローマ
  - `founder only for ordinal 1`：1万回の抽選で、`route === 'founder'` なら必ず `ordinal === 1`
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** `drawAccession` を実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: accession draw weighted by ruler count`

---

### Task 4: 即位時の名前と年号

**Files:**
- Create: `src/engine/names.ts`
- Test: `tests/engine/names.test.ts`

**Interfaces:**
- Consumes: `Dynasty`, `NamePool`, `Rng`, `Accession`
- Produces: `generateRegnalName(d: Dynasty, pool: NamePool, acc: Accession, rng: Rng): string`、`generateEraName(pool: NamePool, rng: Rng, avoid?: string[]): string | undefined`（中国・朝鮮・日本のみ返す。西洋は `undefined`）

ルール：中国・朝鮮は `surname` + `given`（1字または2字）。日本は `given` + 「仁」型の諱。西洋は `westNames` から選んだ名前 + 代数。代数は `ordinal` から決めず、同じ王朝の同名君主が何人目かを `1 + rng.int(0, 3)` で出す（「〇世」）。年号は `eraChars` から重複しない2字。

- [ ] **Step 1: 失敗するテストを書く**
  - `china name starts with surname`：唐なら先頭が「李」、長さは2〜3字
  - `west name has regnal number`：ローマなら `/^.+ ?\d+世$/` に一致する
  - `era name is 2 chars and avoids list`：2字で、`avoid` に入れた年号と重ならない
  - `west has no era name`：ローマでは `undefined`
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: regnal and era names`

---

### Task 5: 毎年の運命判定

**Files:**
- Create: `src/engine/fate.ts`
- Test: `tests/engine/fate.test.ts`

**Interfaces:**
- Consumes: `GameState`, `Period`, `Rng`
- Produces: `fateProbabilities(s: GameState, p: Period): Record<'death' | 'assassination' | 'deposition' | 'fall', number>`、`rollFate(s: GameState, p: Period, rng: Rng): EndingKind | null`、`riskMult(s: GameState, key: RiskKey): number`

式（テストでは決まらないのでここで固定する）：
- `m(x) = 2 ** ((50 - x) / 25)`（x=0で4倍、50で1倍、100で0.25倍）
- 自然死：`baseDeath(age) * m(health)`。`baseDeath` は年齢別の表（15歳未満0.02、15〜39歳0.015、40〜59歳0.03、60〜69歳0.06、70歳以上0.12）
- 暗殺：`annual.assassination * m(court) * riskMult(assassination)`
- 廃位：`annual.deposition * m(court) * riskMult(deposition)`。15歳未満なら×1.5（幼帝）
- 亡国：`min(popularity, military) < 20` のときだけ `annual.rebellion * (20 - min) / 20 * 2`、それ以外は0
- それぞれの確率は `[0.001, 0.9]` に収める（亡国は0を許す）
- 判定順：亡国 → 暗殺 → 廃位 → 死亡。死亡の内訳は、健康が30未満なら `illness`、それ以外は `natural`

- [ ] **Step 1: 失敗するテストを書く**
  - `never zero`：全パラメータ100でも `assassination` と `death` が `> 0`
  - `low court raises assassination 4x`：court 0 と court 50 の比が4
  - `child ruler deposed more`：age 10 の廃位確率が age 20 の1.5倍
  - `no fall when stable`：popularity・military が20以上なら `fall === 0`
  - `active risk multiplies`：`risks` に暗殺×3があると、確率が3倍になる
  - `rollFate deterministic`：同じシードなら同じ結果
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: annual fate rolls`

---

### Task 6: 出来事の選択と適用

**Files:**
- Create: `src/engine/events.ts`, `src/engine/text.ts`
- Test: `tests/engine/events.test.ts`, `tests/engine/text.test.ts`

**Interfaces:**
- Consumes: `GameState`, `GameEvent`, `Dynasty`, `Period`, `Rng`, `riskMult`
- Produces: `eligibleEvents(s, pool: GameEvent[], d: Dynasty, p: Period): GameEvent[]`、`selectEvents(s, pool, d, p, rng): GameEvent[]`（0〜2件）、`applyChoice(s: GameState, ev: GameEvent, choiceId: string): GameState`（新しい状態を返す。`usedEvents` に追加し `pending` から外し、ログに `result` を残す。`effect.ending` があれば `ending` をセット）、`fillTemplate(text: string, s: GameState, d: Dynasty): string`（差し込み：`{dynasty}` `{name}` `{era}` `{year}` `{reign}` `{age}`）

件数：`rng.next()` が0.35未満なら0件、0.85未満なら1件、それ以外は2件。重みは `weight × (riskKey ? annual[riskKey] × riskMult × 10 : 1)`。15歳未満の間は `flags` に `regent` を立てておく（立てるのは Task 7。ここでは `when.flags` で条件にできればよい）。

- [ ] **Step 1: 失敗するテストを書く**
  - `filters by region and dynasty`：`regions: ['west']` のイベントは唐では候補に入らない
  - `filters by param range and flags`：`when.params.court: [0,30]` は court 50 では候補外。`notFlags` も効く
  - `no repeat`：`usedEvents` に入っているイベントは候補外。`repeatable` なら候補に入る
  - `0 to 2 events`：1000シード回して件数が常に0〜2で、0件・1件・2件がすべて出る
  - `apply clamps params`：military 95 に +20 すると100、treasury 5 に -20 すると0
  - `apply records hidden and flags`：deeds・tyranny が加算され、`setFlags` が反映される
  - `apply is pure`：元の state オブジェクトは変わらない
  - `fillTemplate replaces tokens`：`'{dynasty}の{name}'` → `'唐の李某'`
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: event selection and choice application`

---

### Task 7: ゲームの開始・年の進行・統計表示

**Files:**
- Create: `src/engine/game.ts`, `src/engine/stats.ts`
- Test: `tests/engine/game.test.ts`, `tests/engine/stats.test.ts`

**Interfaces:**
- Consumes: Task 2〜6のすべて
- Produces: `newGame(data: GameData, seed: number, opts?: { dynastyId?: string }): GameState`、`advanceYear(s: GameState, data: GameData): GameState`（`pending` が空のときだけ進める。年・在位年・年齢を+1し、期限切れのリスクを消し、15歳以上になったら `regent` を外し、運命判定 → 生きていれば出来事を選んで `pending` に積む。0件なら `quiet` ログを1行）、`fastForward(s, data, maxYears: number): GameState`（`pending` が出るか終わるか `maxYears` に達するまで進める）、`milestoneStat(s: GameState, p: Period): string | null`（在位5年目・10年目・平均在位を超えた年に、`stats` から淡々とした1文を返す）、`currentPeriod(s, data): Period`（年で期間を決める。王朝の最後の期間を過ぎたら最後の期間を使い続ける＝史実から分岐）

- [ ] **Step 1: 失敗するテストを書く**
  - `newGame is deterministic`：同じシードなら同じ即位・同じ名前
  - `newGame uses startParams and sets regent for child`：age 8 なら `flags` に `regent` が入る
  - `advance blocked while pending`：`pending` があると状態が変わらない
  - `regent cleared at 15`
  - `kaigen flag renews era`：`flags` に `kaigen` があると、次の `advanceYear` で `eraName` が別の年号に変わり、フラグが消える（改元イベントはこのフラグを立てる）
  - `exhausted pool keeps going`：イベントが空のデータで100年進めても例外が出ず、終わるまで `quiet` ログが続く
  - `game always ends`：任意の20シードで `fastForward(s, data, 200)` を（pendingを自動で1番目の選択肢で解決しながら）繰り返すと、500年以内に `ending` が付く
  - `beyond historical end continues`：唐の最後の期間の `to` を過ぎても `currentPeriod` が最後の期間を返す
  - `milestone at reign 5`：在位5年目に `survive5` を含む文が返り、4年目は `null`
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: game loop and milestone stats`

---

### Task 8: 死後名の判定

**Files:**
- Create: `src/engine/posthumous.ts`
- Modify: `src/data/names/china.json`, `west.json`（`byogo`・`shigo`・`beautyChars`・`epithets` を追加）
- Test: `tests/engine/posthumous.test.ts`

**Interfaces:**
- Consumes: `GameState`（`ending` 付き）, `Dynasty`, `NamePool`, `Rng`
- Produces: `judgeVerdict(s: GameState): PosthumousTitle['verdict']`、`posthumousTitle(s: GameState, d: Dynasty, pool: NamePool, rng: Rng): PosthumousTitle`

判定（この順で最初に当てはまったもの）：
1. `demoted`：`ending.kind === 'deposed'` または `tyranny >= 80`
2. `tyrant`：`tyranny >= 50`
3. `tragic`：`ending.kind` が `fall` / `assassinated` / `battle`、または死亡時の年齢が20歳未満
4. `great`：`merit >= 60 && tyranny + misrule < 30`（`merit` = deeds の合計）
5. `ordinary`

付け方：
- 最も多い `DeedKey` を「傾向」とする。`great` の諡号の字は傾向で選ぶ（martial→武、civil→文、reform→宣・神 など。`pool.shigo[deedKey]` から）
- 廟号：`route === 'founder'` → 太祖・高祖。`fall` → 哀宗・末帝などの亡国系。`great` → `pool.byogo.great`（太宗は `ordinal === 2` のときだけ）。`ordinary` / `tragic` → それぞれのプール。`tyrant` → 廟号なし（悪い諡号のみ）。`demoted` → 廟号も諡号もなし
- `demoted` の呼び名：中国は「廃帝」「少帝」か「〇〇王」「〇〇公」「〇〇侯」（〇〇は地名プールから）。朝鮮は「〇〇君」。日本は「〇〇廃帝」。西洋は廃位王＋あだ名
- 死亡時の年齢が20歳未満で `tragic` なら諡号は「殤」
- 呼び名の付け方：`china_shigo`（漢〜南北朝）→「〇帝」。`china_byogo`（唐〜元）→「〇宗」「〇祖」。`china_byogo_or_era`（明）→ 廟号（年号を括弧で併記）。`korea` →「〇祖」「〇宗」。`japan` → 漢風諡号か追号の「〇〇天皇」。`west` → 名前＋代数＋あだ名
- 長い諡号（`china_byogo` と `china_byogo_or_era` で `tyrant` / `demoted` 以外）：字数 = `shigoBaseLength + floor(merit / 10)`。`beautyChars` から重複しないように選んで並べ、末尾は「皇帝」。`shigoLength` に字数（「皇帝」を含む）を入れる。`tyrant` は1字の悪諡

- [ ] **Step 1: 失敗するテストを書く**
  - `deposed is demoted with no byogo`：`demoted === true`、`byogo` も `shigo` も `undefined`
  - `tyrant gets bad single char`：tyranny 60 の唐では `shigo` が `['煬','厲','幽','霊']` のどれか
  - `founder only gets taizu`：`ordinal 1` で太祖/高祖。`ordinal 5` の `great` では太祖・高祖・太宗にならない
  - `fall gives fall-line byogo`：`ending.kind === 'fall'` で、廟号が亡国系のプールから選ばれる
  - `child death is 殤`：age 12 で死亡した `tragic` は諡号が「殤」
  - `long shigo grows with merit`：唐で merit 20 と 80 の `shigoLength` の差が6
  - `long shigo ends with 皇帝 and has no duplicate chars`
  - `han uses shigo call name`：`china_shigo` の王朝では `callName` が「〇〇の〇帝」の形
  - `west epithet reflects verdict`：`tyrant` なら `pool.epithets.tyrant` のどれか
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: posthumous titles`

---

### Task 9: 保存とシェア用テキスト

**Files:**
- Create: `src/save.ts`, `src/share.ts`
- Test: `tests/save.test.ts`, `tests/share.test.ts`

**Interfaces:**
- Consumes: `GameState`, `PosthumousTitle`
- Produces: `saveGame(s: GameState): void`、`loadGame(): GameState | null`（`version !== 1` や壊れたJSONなら `null`）、`clearGame(): void`、`shareText(s: GameState, t: PosthumousTitle, dynastyName: string): string`
- 保存のキー：`king-sim:save:v1`

- [ ] **Step 1: 失敗するテストを書く**（localStorageはjsdomのものを使う）
  - `round trip`：保存→読み込みで深い等価
  - `reload mid-event keeps pending`：`pending` に1件ある状態を保存・読み込みすると、同じIDが残っている。`applyChoice` を1回だけ適用できる（同じイベントがもう一度 `pending` に入らない）
  - `corrupt returns null`：壊れた文字列なら `null`
  - `share text contains call name, reign years, rarity`：`callName`、在位年数、「歴代〇人の君主のうちの1人」が含まれる
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: save/load and share text`

---

### Task 10: 画面（UI）

**Files:**
- Create: `src/ui/*.tsx`, `src/styles.css`
- Modify: `src/App.tsx`
- Test: `tests/ui/flow.test.tsx`（`@testing-library/react`）

**Interfaces:**
- Consumes: `newGame`, `advanceYear`, `fastForward`, `applyChoice`, `posthumousTitle`, `milestoneStat`, `saveGame` / `loadGame` / `clearGame`, `shareText`, `fillTemplate`

画面の流れ：タイトル（続きがあれば「続きから」を出す）→ 即位（「あなたは〇〇の第△代君主として即位した。歴代□□人の君主のうちの1人」、名前、年号、即位の経緯を一文で）→ 治世（上部にParamBarを固定、LogViewは1年ずつ縦に流れる、`pending` の先頭をEventCardで表示、「次の年へ」「早送り（10年）」ボタン）→ 結果（呼び名を大きく、長い諡号の全文を小さく、「諡号は〇字に達した」、在位年数、終わり方、主な出来事の年表、傾向、統計との比較、シェア用テキストのコピーボタン、「もう一度即位する」）。地域で配色を変える（china/korea/japan は朱と金、west は紺と金）。操作のたびに `saveGame` を呼ぶ。

- [ ] **Step 1: 失敗するテストを書く**
  - `full run reaches result`：シードを固定して「即位する」→ 出来事が出たら最初の選択肢を押し、なければ「次の年へ」を繰り返す → 結果画面の見出しが出る
  - `resume shows continue`：保存があると「続きから」ボタンが表示される
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** テストを実行してPASSを確認する。`npm run dev` で幅360pxにして、横スクロールが出ないことを目で確認する
- [ ] **Step 5:** Commit `feat: game UI`

---

### Task 11: 全王朝のデータ

**Files:**
- Create: `src/data/dynasties/` に `han.json`（前漢・後漢を期間で分ける）、`sixteen-kingdoms.json`（五胡十六国。乱世枠）、`song.json`、`ming.json`、`joseon.json`、`japan.json`（古代・延喜天暦・建武の3期間）、`france.json`、`england.json`。`tang.json`・`rome.json` は本番の値に直す
- Create: `src/data/names/korea.json`, `japan.json`（china・west に地名プールなどを追加）
- Test: `tests/data/coverage.test.ts`

値の決め方：`rulerCount` は各期間の実在の君主の人数（Wikipediaの君主一覧などで数える）。`annual` は「その期間に暗殺・廃位された君主の割合 ÷ 平均在位年数」から概算する。`startParams` はその期間の史実の国の状態を0〜100で表す（例：唐後期は treasury 30、military 35、court 25）。`shigoBaseLength` は漢系=1（呼び名は諡号）、唐=7、宋=12、明=16。`convention` は漢・五胡十六国=`china_shigo`、唐・宋=`china_byogo`、明=`china_byogo_or_era`。各期間の `sources` は必須。

- [ ] **Step 1: 失敗するテストを書く**
  - `ten dynasties across four regions`：王朝が10、地域が4種類そろっている
  - `japan periods limited`：日本の期間のラベルが古代・延喜天暦・建武の3つだけ
  - `every period has sources`
  - `every dynasty has names file with required keys`
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** データを作成する
- [ ] **Step 4:** テストと `validateGameData` を実行してPASSを確認する。1万回抽選し、王朝ごとの出現率を一覧で出力して確認する（出現率が `rulerCount` の比と一致すること）
- [ ] **Step 5:** Commit `feat: dynasty data for v1`

---

### Task 12: 出来事の本番データ

**Files:**
- Create: `src/data/events/` に `generic-*.json`（カテゴリごと）、`china.json`, `korea.json`, `japan.json`, `west.json`、乱世向けの `chaos.json`
- Test: `tests/data/events.test.ts`

量の目安：汎用60〜100件、地域固有は各地域20件前後。地域ごとの件数は、Task 11 の抽選での出現率に比例して増減させる（中国の乱世枠が多く出るなら、中国と乱世のイベントを厚くする）。文章はブラックユーモア寄り（Global Constraints 参照）。幼帝向けに `when.flags: ['regent']` のイベントを5件以上入れる（摂政・外戚・母后）。史実の大事件は `periodTags` と `riskKey` で起こりやすくするだけにし、固定の年に起こさない。

- [ ] **Step 1: 失敗するテストを書く**
  - `all events valid`：`validateGameData` が `[]`
  - `every category has at least 8 generic events`：8カテゴリそれぞれ8件以上
  - `every region has 15+ specific events`
  - `regent events exist`：`regent` 条件のイベントが5件以上
  - `each event has 2-4 choices`
  - `simulated runs vary`：100シードを（最初の選択肢を選び続けて）最後まで遊んだとき、異なる `callName` が30種類以上、平均プレイ時間に相当する「選択の回数」が15〜80回
- [ ] **Step 2:** テストを実行して失敗を確認する
- [ ] **Step 3:** データを作成する
- [ ] **Step 4:** テストを実行してPASSを確認する
- [ ] **Step 5:** Commit `feat: event content for v1`

---

### Task 13: GitHub Pagesへの公開

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md`

- [ ] **Step 1:** `deploy.yml` を作る：`main` への push で `npm ci && npm test && npm run build`、`actions/upload-pages-artifact`（`dist`）、`actions/deploy-pages`
- [ ] **Step 2:** `README.md`：ゲームの説明、遊び方、データの出典の方針、王朝・イベントの追加方法（どのJSONに何を書くか）
- [ ] **Step 3:** ローカルで `npm ci && npm test && npm run build` が成功し、`npx vite preview` で `/king-simulator/` が開けることを確認する
- [ ] **Step 4:** Commit `chore: GitHub Pages deploy`（リポジトリの作成とpushはユーザーの確認を取ってから行う）
