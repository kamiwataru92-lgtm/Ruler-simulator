# 君主のドット絵 Implementation Plan

> **For agentic workers:** superpowers:executing-plans で上から順に進める。

**Goal:** 即位画面と治世画面に、地域・時代・年齢で姿が変わる君主のドット絵を出す。

**Architecture:** 部品の絵は `src/ui/ruler-parts.json`（左半分だけ描き、右は鏡写し）。`src/ui/ruler.ts` の純粋関数が部品を重ねて色の格子を作り、`src/ui/RulerSprite.tsx` が SVG で描く。

**Tech Stack:** React 19, TypeScript, Vitest

**Spec:** `docs/superpowers/specs/2026-12-23-ruler-sprite-design.md`

## Global Constraints
- セーブデータ（GameState）は変えない。依存パッケージは足さない
- 絵は `aria-hidden`。幅 360px で横スクロールなし
- 部品の追加だけで服装・女性の部品を増やせること

## Review Focus
- 1499年に即位し治世中に1500年を越える英・仏の君主：服装が近世に変わる（Task 1）
- 年齢の境目 9/10・17/18・39/40・59/60（Task 1）
- まだ知らない王朝 id：地域の既定の服装になり、落ちない（Task 1）
- 0歳や100歳：幼年・老年として描ける（Task 1）
- 360×640 で場面を高くしても数値カードが最初の画面に入る（Task 3 で実画面を確認）

### Task 1: 部品と重ね合わせ
**Files:** Create `src/ui/ruler-parts.json`, `src/ui/ruler.ts`, `src/ui/RulerSprite.tsx`; Test `tests/ui/ruler.test.tsx`

**Produces:**
```ts
export type AgeStage = 'child' | 'youth' | 'adult' | 'middle' | 'elder';
export function ageStage(age: number): AgeStage;
export function costumeOf(d: Pick<Dynasty, 'id' | 'region'>, year: number): string;
export function rulerPixels(costume: string, stage: AgeStage): (string | null)[][]; // 色。null は透明
// RulerSprite: props { dynasty: Dynasty; year: number; age: number }
```
- [x] 境目・服装・未知の王朝・全組み合わせが描けて互いに違うことのテストを書き、失敗を確かめる
- [x] 実装し、`npx vitest run tests/ui/ruler.test.tsx` が通る
- [x] コミット

### Task 2: 見本をユーザーに見せる
- [x] 全服装×5段階を1枚の画像にして見せ、確認をとる。直しがあれば Task 1 の部品を直す

### Task 3: 画面に組み込む（Task 2 の確認後）
**Files:** Modify `src/ui/Scene.tsx`（props に `year`, `age` を追加し、`.scene-ruler` に置く）, `ReignScreen.tsx`, `AccessionScreen.tsx`, `src/styles.css`; Test `tests/ui/reign.test.tsx`
- [x] 治世画面で年齢が進むと絵が変わること、即位画面に絵が出ることのテストを書き、失敗を確かめる
- [x] 実装し、`npm test` と `npm run build` が通る
- [x] 360×640 の Chrome で即位・治世画面を確認し、コミット
