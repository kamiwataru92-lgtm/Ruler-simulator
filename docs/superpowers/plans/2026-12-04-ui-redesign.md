# 治世画面の作り直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 治世画面を『80億分の1』風の構成（年齢ヘッダー・速度ボタン・場面・住所・情報欄・数値カード・新しい順の記録）に作り直し、即位ルーレットと崩御表示を加える。

**Architecture:** 住所・情報欄・崩御の文言は `src/engine/` の純粋関数（テスト可能）。速度とルーレットは UI の状態とタイマー。都のデータは王朝 JSON の期間に持たせる。

**Tech Stack:** Vite, TypeScript strict, React 18, Vitest, @testing-library/react

**Spec:** `docs/superpowers/specs/2026-12-04-ui-redesign-design.md`

## Global Constraints
- UI は日本語。治世画面はページ全体がスクロールできる（参考画像と同じ縦の流れ）。ただし遊ぶのにスクロールは不要：ヘッダー（年齢・速度ボタン）は `position: sticky; top: 0` で常に見え、出来事の選択肢・元号入力は画面下に固定したシート（`position: fixed; bottom: 0`）に出て、どのスクロール位置でもスクロールせずに押せる。幅 360px で横スクロールなし
- 外部への通信・外部フォント・画像ファイルなし（絵は CSS/SVG）
- engine は `Math.random` を使わない（UI のタイマー・演出用の乱数は可。ただしルーレットの止まる先は newGame の結果）
- 既存のテスト（227件）を壊さない。弱めない
- 文体：出来事はブラックユーモア、統計は淡々と
- コミットの末尾に次の2行を付ける：
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01HAJS9CnQiKVh9paHxgrn2s`

---

### Task 1: 都のデータと、住所・情報欄・崩御の文言（engine）

**Files:** Modify `src/engine/types.ts`, `src/engine/data.ts`（validator）, all `src/data/dynasties/*.json`; Create `src/engine/place.ts`, `src/engine/info.ts`; Test `tests/engine/place.test.ts`, `tests/engine/info.test.ts`

**Interfaces (Produces):**
```ts
// types.ts
export interface Capital { from: number; to: number; name: string; modern: string }
// Period に追加: capitals: Capital[]   （期間の年の範囲を隙間なく覆う）
// place.ts
export function capitalAt(d: Dynasty, year: number): Capital | undefined; // 該当期間の capitals から year を含むもの。期間外（史実の滅亡後）は最後の期間の最後の都
export function addressLine(d: Dynasty, year: number): string; // 例「唐・長安（現在の西安）」。name === modern なら括弧なし（例「フランス王国・パリ」）
// info.ts
export interface InfoRow { label: string; value: string }
export function rulerInfo(s: GameState, d: Dynasty, p: Period): InfoRow[]; // 名前／元号（あれば）／第N代／即位（経緯・即位時の年齢）／摂政（regent 時のみ）／在位（N年目・時代の平均 p.avgReign 年）／後継者
export function heirText(heir: number): string; // 0-19「後継者なし」20-44「幼い後継者がいる」45-69「後継者がいる」70-100「有力な後継者がいる」
export function countryInfo(s: GameState, d: Dynasty, p: Period): InfoRow[]; // 王朝・時代（d.name・p.label）／都（addressLine の都部分）／この時代の君主（p.rulerCount 人・平均在位 p.avgReign 年）／暗殺・廃位（p.stats.assassinatedPct%・p.stats.deposedPct%）／国の状態（stateSummary）
export function stateSummary(params: Params): string; // 数値から1文。最も低い2項目と最も高い1項目に触れる。例「国庫は底をつき、臣下は離反しかけている。軍だけは精強だ。」 しきい値：<25 深刻、<45 不安、>=75 強い
export function endingHeadline(s: GameState): { title: string; sub: string };
// title: `${s.regnalName}は${VERB[kind]}` VERB: natural/崩御した illness/病に倒れた assassinated/暗殺された deposed/廃位された battle/戦死した fall/国とともに滅んだ abdicated/退位した
// sub: `在位${reignLength(s)}年・享年${s.ending.age}歳`
```
Data: 各期間に史実の都（当時名・現在名）。例：前漢 長安/西安、後漢 洛陽/洛陽、唐 長安/西安（武周期 690–705 は神都洛陽/洛陽）、北宋 開封/開封、南宋 臨安/杭州、明 応天府（南京）→1421 から北京/北京、朝鮮 漢城/ソウル（1392–1394 開京/開城）、日本 古代は飛鳥→難波→近江大津→飛鳥→藤原京（橿原）→平城京（奈良）→恭仁京など短期は省略可→長岡京（長岡京市）→平安京（京都）、延喜天暦・建武 平安京（京都）、ローマ ローマ/ローマ、フランス パリ/パリ、イングランド ロンドン/ロンドン、五胡十六国各国の史実の都（例 前秦 長安/西安、後趙 襄国→鄴/邢台→臨漳 等）。validator：capitals が期間を隙間・重複なく覆うこと。

Tests: capitalAt の境界（明 1420→応天府、1421→北京）、期間外の年、addressLine の括弧の有無、全期間の capitals が隙間なく覆う（validator のテスト）、heirText の境界、stateSummary が最も低い項目に触れる、endingHeadline の全 kind、rulerInfo に摂政行が regent 時だけ出る。

### Task 2: 治世画面の作り直し（UI）

**Files:** Modify `src/App.tsx`, `src/ui/ReignScreen.tsx`, `src/ui/ParamBar.tsx`, `src/ui/LogView.tsx`, `src/ui/EventCard.tsx`, `src/styles.css`; Create `src/ui/SpeedControls.tsx`, `src/ui/Scene.tsx`, `src/ui/InfoPanel.tsx`; Test `tests/ui/reign.test.tsx`（既存 `tests/ui/auto.test.tsx` を新しい操作に合わせて更新。弱めない）

**Consumes:** Task 1 の `addressLine`, `rulerInfo`, `countryInfo`；既存 `advanceYear`, `fastForward`, `skipYears`, `confirmEra`, `applyChoice`

**Layout（上から）:** ヘッダー（大きな「N歳」＋「西暦Y年・君主名・在位N年目」＋在位バー：width = min(1, 在位 / (2×avgReign))）→ 操作（⏸/▶、1×2×4×8×16×、次へ»、…メニュー：10年おまかせ）→ 場面（`Scene`：高さ約 96px、地域色の空・地面・宮殿シルエットの仮表示。後で君主のドット絵を置く `.scene-ruler` の場所を空けておく）→ 住所行（addressLine）→ 情報欄（`InfoPanel` ×2「君主」「国」、`<details open>`）→ 数値カード（6項目、3列×2行、細いバー）→ 記録（「治世の記録」見出し、新しい順、左列に年齢）。ページ全体が普通にスクロールする（記録だけの内部スクロールはやめる）。ヘッダー＋操作は sticky で上に固定。出来事・元号入力は画面下に固定したシート（`role="dialog"`、`aria-label` は従来どおり「出来事」「元号を定める」、最大高さ 70dvh、内部スクロール可）。シートが出ている間は記録の最下部がシートに隠れないよう、ページ下部に余白を足す。

**速度:** `export const SPEED_MS = { 1: 3000, 2: 1500, 4: 750, 8: 375, 16: 187.5 }`（App.tsx）。治世開始時は 1× で再生中。出来事・改元・崩御で進行は止まる（速度は保持）、解決したら再開。⏸で停止。旧 `AUTO_INTERVAL_MS` と「オート」「次の年へ」ボタンは削除。「次へ»」= `fastForward(s, data, 50)`。

**Tests（例）:** 1× で 3000ms ごとに1年進む／16× で速い／⏸で止まる／出来事のシートが出ている間は進まず、選ぶと再開／次へ» で次の出来事まで進む／…→10年おまかせ／記録が新しい順（最初の要素が最新）／住所行に「（現在の」が出る王朝がある／情報欄を開くと rulerInfo の行が見える／シートは fixed 配置のクラス（例 `.sheet`）で、記録の要素の外にある。

### Task 3: 即位ルーレットと崩御表示（UI）

**Files:** Modify `src/App.tsx`, `src/ui/AccessionScreen.tsx`; Create `src/ui/Roulette.tsx`, `src/ui/DeathCard.tsx`; Test `tests/ui/roulette.test.tsx`

**Roulette:** 「即位する」→ newGame で結果を決める → `Roulette`（王朝名と時代を大きく表示。最初 60ms 間隔で切り替え、指数的に減速、約3秒で結果に止まる。途中の候補は rulerCount の重みで選ぶ。「スキップ」で即停止）→ 止まったら 0.8 秒後に即位画面。テストは fake timers：最後に表示されるのが newGame の王朝名、スキップで即終了。

**DeathCard:** ending が付いたら、結果画面の前に全画面で `endingHeadline` の title（大）と sub を表示。タップか 4 秒で結果画面へ。テスト：ending 状態の保存から再開すると DeathCard → タップで結果画面。
