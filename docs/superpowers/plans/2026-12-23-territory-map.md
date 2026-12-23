# 領土の地図 Implementation Plan

> **For agentic workers:** superpowers:executing-plans で上から順に進める。

**Goal:** 5枚の地図で領土を見せ、遠征と反乱で動かす。
**Architecture:** `scripts/build-maps.mjs` が海岸線と州の中心点から `src/data/maps/*.json` を作る。各時代の領土は `src/data/territories/<王朝id>.json`。動きは `src/engine/land.ts` の純粋関数、描画は `src/ui/LandMap.tsx`、操作は `src/ui/MapSheet.tsx`。
**Spec:** `docs/superpowers/specs/2026-12-23-territory-map-design.md`

## Global Constraints
- GameState に足す項目はすべて省略可。古いセーブが動く。依存パッケージは足さない
- 既存テストと確率の較正テストを弱めない
- 領土データのない王朝でも落ちない（地図を出さない）

## Review Focus
- 州が1つしかない国（成漢など）で反乱が即亡国にならない
- 遠征中に君主が死ぬ・国庫が尽きる・遠征先が施策で先に属国になる
- 史実の都の州を持っていないとき、都の印が消えない
- 即位年が領土データの最初の年と同じ／最後の年より後
- 出来事のシートが開いている間は地図から命令できない

### Task 1: 地図と領土のデータ、検査（`tests/data/maps.test.ts`）
- [x] 全期間の全年で、領土の州が地図にあり、直轄が1つ以上、都の州が決まる
### Task 2: `land.ts`（`tests/engine/land.test.ts`）
- [x] 初期領土・格・遠征・反乱・広がり・亡国・講和・併合・施策との連動・古いセーブ
- [x] 較正テストが通り、治世のシミュレーションで亡国の割合を確かめる
### Task 3: 画面（`tests/ui/map.test.tsx`）
- [x] 小さい地図・大きい地図・命令・時間の停止と再開・結果画面
- [x] 360×640 の Chrome で5枚とも確認し、公開前にユーザーに見せる
