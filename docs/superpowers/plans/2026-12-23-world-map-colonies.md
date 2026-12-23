# 世界地図と植民地 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans で上から順に進める（実行はこのセッションで自分で行う。ユーザーが会話で承認済み）。

**Goal:** 5つの海洋国家が世界地図で探検・商館・植民地を広げ、広げすぎとしぼり取りの代償を受けるようにする。スペイン・ポルトガル・オランダを加える。
**Architecture:** 地域の地図と海岸線は `scripts/` が作る。だれがいつ何を持ったかは手書きの年表 `src/data/world/history.json` が1つで決める。年表を読む関数（`history.ts`）、状態と命令（`world.ts`）、1年の動き（`world-year.ts`）を分け、どれも純粋関数にする。画面は今の地図シートに「世界」の切り替えを足す。
**Tech Stack:** 今のまま（Vite・React 19・TypeScript・Vitest）
**Spec:** `docs/superpowers/specs/2026-12-23-world-map-colonies-design.md`

## Global Constraints
- 依存パッケージを足さない。GameState に足す項目はすべて省略可で、古いセーブが動く
- 海外の乱数は seed と年から別に作る。今ある出来事・運命・領土の抽選の並びを変えない
- 較正テスト・出来事のテストを弱めない（例外を増やすのは、史実の外れ値の理由を書けるときだけ）
- 君主は架空。実在の人物を笑いの種にしない。奴隷貿易と虐殺は笑いの種にしない
- 出来事と施策の文に英字を使わない。結末のある選択肢には「（…）」を付ける
- 年表と王朝データの `sources` に、確かめた年と推定を分けて書く
- 幅360pxで横にはみ出さない（世界地図の枠の中だけ横スクロール）

## Review Focus
- 船団が出ている間に、君主が死ぬ・国庫が尽きる・行き先を他国が先に取る → 止まらず、船団は戻る（Task 4）
- 古いセーブ：`world` のない1600年以降のフランス → 世界地図が開き、命令できる（Task 3・6）
- 即位年が年表の境目ちょうど（オランダ1641年など）→ 2か国が同じ植民地を持たず、即位した年に失陥が重ならない（Task 2・4）
- 世界地図が開く前の君主（ポルトガル1390年など）→ 海外の出来事と施策が出ない（Task 7）
- 選んでいる地域を失った・自治にした直後の画面 → 命令の一覧が今の状態に合う（Task 6）
- 総督の国 → 冠・王太子・騎士叙任式など、合わない文が出ない（Task 5）

---

### Task 1: 世界地図のデータ
**Files:** Create `scripts/world-source.mjs`, `src/data/world/map.json`（自動生成）, `src/data/world/history.json`; Modify `scripts/build-maps.mjs`, `src/engine/types.ts`, `src/engine/data.ts`; Test `tests/data/world.test.ts`

**Interfaces — Produces（types.ts）:**
- `PowerId = 'spain' | 'portugal' | 'netherlands' | 'england' | 'france'`
- `WorldRegion { id, ch, name, label, x, y, links: string[], native: 1|2|3, wealth: 1|2|3, far: 1|2|3, goods, people, known, tradeOnly?, shared?, settler?, closed? }`。`links` の `'home'` は本国。`people` が空なら無人
- `HistoryEntry { power, from, to?, level: 'route'|'post'|'colony', by?: PowerId|'native'|'independence'|'left' }`
- `WorldHistory { powers: Record<PowerId, { name, open, auto, strength: [年, 1|2|3][] }>, unions, regions: Record<string, HistoryEntry[]>, sources }`
- `GameData.world?: { map: WorldMap; history: WorldHistory }`、`Dynasty.power?: PowerId`

- [ ] テスト：すべての地域にマスがあり、`links` は双方向で、`home` からすべてに届く
- [ ] テスト：年表の地域と国が実在する。`from <= to`。`shared` でない地域では、同じ年に2か国が植民地を持たない
- [ ] テスト：確かめた年（エルミナ1482・1637、ゴア1510、マラッカ1511・1641、ホルムズ1515・1622、マカオ1557、ルアンダ1641–48、台湾1624–62、ケープ1652、セイロン1658・1796、ニューヨーク1664、モーリシャス1638・1710・1715・1810、長崎1639）
- [ ] 地域の一覧と地図を作り、360px幅の画像で見て、名前の重なりを直す
- [ ] `validateGameData` に世界の検査を足す。コミット

### Task 2: 年表を読む（`src/engine/history.ts`）
**Interfaces — Produces:**
- `rivalsAt(w, region, year, me, seized?): { power: PowerId; level: 'post'|'colony' }[]`（自国の行は数えない。自国に取られて終わった他国の行は、次の他国の行まで続くとみなす）
- `independentAt(w, region, year, me): boolean`
- `historicHoldings(w, me, year): Record<string, Holding>`、`historicRoutes(w, me, year): string[]`（持ったことのある地域と、`known + 60 <= year` の地域）
- `strengthOf(w, power, year): 0|1|2|3`、`inUnion(w, a, b, year): boolean`
- `lossesAt(w, me, year): { region: string; by: PowerId | 'native' | 'independence' }[]`

- [ ] テスト：ポルトガル1550年・スペイン1600年・オランダ1660年・フランス1700年・イングランド1700年の持ち物
- [ ] テスト：オランダのプレイヤーから見ると、1650年もマラッカはポルトガル領
- [ ] テスト：1641年に即位したオランダはマラッカを持ち、ポルトガルは持たない
- [ ] 実装してコミット

### Task 3: 世界の状態と命令（`src/engine/world.ts`）
**Interfaces — Produces:**
- `Holding { level: 'post'|'colony'; self?: true; trouble?: { kind: 'revolt'|'siege'; since: number; strength: 1|2|3; by?: PowerId } }`
- `Fleet { target, goal: 'explore'|'post'|'colony'|'attack', wins, losses }`、`WorldRule = 'squeeze'|'normal'|'loose'`
- `WorldState { routes, held, fleet?, rule, unrest, victims, seized }`、`GameState.world?: WorldState`
- `powerOf(s, data)`、`worldStatus(s, data): 'none'|'closed'|'open'`、`worldOf(s, data): WorldState | undefined`、`openWorld(s, data)`
- `worldOptions(s, data, region): WorldOption[]`（`{ action, label, detail, reason? }`、今の `LandOption` と同じ形）
- `applyWorldAction(s, data, region, action): GameState`、`setWorldRule(s, data, rule): GameState`
- `worldTotals(s, data): { colonies, posts, load, guard, over, income }`、`overseasScore(s, data): number`
- `WorldAction = 'explore'|'post'|'colony'|'attack'|'recall'|'suppress'|'concede'|'relief'|'cede'|'self'|'leave'`

- [ ] テスト：開く条件（イングランド1499年は none、1550年は closed、1600年は open。ポルトガル1399・1400・1415年）と `openWorld` の費用
- [ ] テスト：航路のない地域は、となりに航路があるときだけ探検できる。船団は一度に1つ。中国と日本は植民地にできない。無人の島は現地の犠牲が出ない
- [ ] テスト：他国の植民地には「奪う」だけが出る。同じ王の国（スペインとポルトガル1580–1639）は攻められない
- [ ] テスト：反乱には鎮圧・ゆるめる・自治、攻められているときは援軍・譲る
- [ ] テスト：`worldTotals` の数、守れる数を超えたときの収入の減り方
- [ ] テスト：`world` のない古いセーブで `worldOf` が史実の状態を返す
- [ ] 実装してコミット

### Task 4: 1年の動き（`src/engine/world-year.ts`）
**Interfaces — Produces:** `advanceWorld(n: GameState, data: GameData, p: Period): void`（`advanceLand` の後に呼ぶ）、`hasNewTrouble(prev, cur): boolean`、`autoGovern(s, data): GameState`、`worldSummary(s, data): WorldSummary | undefined`

- [ ] テスト：船団の成功と失敗（探検で航路、商館、植民地で財宝と犠牲、3回の負けで壊滅、国庫が尽きて引き返す、先に取られて引き返す）
- [ ] テスト：収入・不満・暴虐の動き（しぼり取る＞ふつう＞ゆるめる）
- [ ] テスト：守れる数を超えると民心が下がり、攻められやすくなる
- [ ] テスト：反乱を3年放っておくと失うことがある。自治領では起こらない
- [ ] テスト：史実で失った年に攻撃が始まり、防ぎきると持ち続ける。即位した年には起こらない
- [ ] テスト：出来事・運命・領土の抽選の並びが、海外のある国とない国で変わらない（乱数の状態が同じ）
- [ ] `advanceYear`・`fastForward`・`skipYears` につなぐ。国の格に海外を足す。コミット

### Task 5: 新しい国
**Files:** Create 王朝・名前・領土の JSON を4つずつ、地図 `iberia` `medi` `lowlands`; Modify `types.ts`（`Dynasty.title?`、`GameEvent.notDynasties?`・`minYear?`・`maxYear?`）, `AccessionScreen.tsx`, `info.ts`, `ruler.ts`, `ruler-parts.json`, `Scene.tsx`, 西洋の出来事と施策

- [ ] 地図のテストを8枚に、王朝の網羅テストに4つを足す
- [ ] 王朝データを足し、較正テスト（在位の平均と暗殺率）に通るよう年ごとの確率を合わせる
- [ ] テスト：総督の国では「総督」と書かれ、死後の名は「公」で終わる。除外した出来事が出ない
- [ ] オランダの服装（黒い服・白いひだ襟・つば広の帽子）と風車のある背景
- [ ] 国の施策：コルテス、異端審問所、全国議会、干拓、洪水線、造船所。`hold-colony` を外し、`hold-company` を5か国にする
- [ ] コミット

### Task 6: 世界地図の画面
**Files:** Create `src/ui/WorldMap.tsx`, `src/ui/WorldPanel.tsx`; Modify `MapSheet.tsx`, `ReignScreen.tsx`, `ResultScreen.tsx`, `App.tsx`, `styles.css`; Test `tests/ui/world.test.tsx`

**Interfaces — Consumes:** Task 3・4 の関数。**Produces:** `worldView(s, data): WorldView | undefined`

- [ ] テスト：フランス1700年で「世界」に切り替え、地域を選び、船団を出すと保存される。閉じるとまた時間が進む
- [ ] テスト：イングランド1550年は「外洋へ船団を出す」を押すまで地図が出ない。唐には「世界」の切り替えが出ない
- [ ] テスト：治め方を選べる。できない命令は理由つきで押せない。問題のある地域を選んだ状態で開く
- [ ] テスト：小さい地図に海外の数、結果画面に「海の向こう」
- [ ] 実装し、コミット

### Task 7: 出来事
**Files:** Create `src/data/events/world.json`（`sea-`）, `iberia.json`（`ib-`）, `lowlands.json`（`nl-`）; Modify `events.ts`（`when.world`、`effect.world`）, `data.ts`, `posthumous.ts`（`voyage`）; Test 今の出来事テストと `tests/engine/events.test.ts`

- `when.world?: { colonies?: [min,max]; posts?: [min,max]; unrest?: [min,max]; holds?: string[] }`（世界地図が開いていなければ出ない）
- `effect.world?: { unrest?: number; victims?: number }`

- [ ] テスト：世界地図のない君主には `when.world` の出来事が出ない
- [ ] 出来事を書く（海外14前後、イベリア14前後、低地8前後）。今の検査（重複・英字・支配的選択肢・結末の予告）を通す
- [ ] コミット

### Task 8: 調整と確認
- [ ] 遊び方の違う自動プレイ（何もしない／慎重に広げる／しぼり取る／広げすぎる）を各400回。平均在位、得失、暴君の割合を比べ、`world.ts` の定数を直す
- [ ] 360×640 の Chrome で、5か国の世界地図・全地域のタップ・結果画面・古いセーブを確かめる

### Task 9: 仕上げ
- [ ] 全体を見直し、README（遊び方・世界の年表の直し方）を直す
- [ ] 全テストとビルドを通し、下書きのプルリクエストを作る。画面をユーザーに送り、公開してよいか聞く
