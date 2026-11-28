# 王様シミュレーター

『80億分の1』に着想を得た、ブラウザで遊ぶ王様シミュレーターです。実在の王朝（唐・ローマ・英国・朝鮮・日本など）のどこかの君主として、架空の人物が即位します。どの王朝のどの時代になるかは、**君主の人数比**で抽選されます（君主が多く出た時代ほど当たりやすい）。在位中は降りかかる出来事に選択を重ね、没後には死後の名（諡号・廟号など）が贈られます。登場人物はすべて架空です。静的サイトのみで、サーバーや外部通信はありません。

## 遊び方

1. 「即位する」で抽選。王朝・時代・即位経路・年齢が決まります。年号のある王朝（中国の王朝と645年以降の日本）では、元号を自分で入力して決めます（漢字1〜4字。案が初期値として入っています）。改元の出来事が起きたときも、新しい元号を入力します。
2. 年ごとに0〜2件の出来事が起こります。選択肢を選んで国を動かします。何も起きない年は自動で進みます。
3. 国庫・軍事力・民心・臣下の支持・健康・後継者（各0〜100）を保ちつつ、暗殺・廃位・病・戦乱をかいくぐります。
4. 崩御・廃位などで結末を迎えると、統計と死後の名が表示されます。1プレイは15〜30分ほどです。

## 開発

```
npm install
npm run dev      # 開発サーバー
npm test         # Vitest（データの整合性テストを含む）
npm run build    # dist/ に本番ビルド
```

## データの出典の方針

王朝データは、公開されている君主一覧（Wikipedia、各王朝の正史など）をもとにした**おおまかな推定**です。厳密な史料研究ではありません。各期間（`periods`）には必ず `sources` を書き、人数の数え方（重祚・僭称者の扱いなど）で判断した点も残します。

## 王朝を追加する

エンジンの改修は不要で、データファイルを足すだけです。

1. `src/data/dynasties/<id>.json` を作る。主な項目:
   - `id` / `name` / `region`（`china` `korea` `japan` `west`）/ `surname`
   - `convention`: 死後名の方式（`china_shigo` `china_byogo` `china_byogo_or_era` `korea` `japan` `west`）、`shigoBaseLength`（長い諡号の字数）
   - `namesFile`: 名前プール `src/data/names/<namesFile>.json` のファイル名（拡張子なし）。新しい地域・言語圏なら名前プールも追加する
   - `periods[]`: `id` `label` `from` `to` `rulerCount`（抽選の重み）`avgReign` `annual`（暗殺・廃位・戦争・反乱・疫病・飢饉の年間確率。ゼロにしない）`startParams` `accessionAge` `routes` `stats` `tags` `sources`
   - 代数: 期間に `ordinalStart`（その期間の最初の君主が第何代か）を書くと優先される。省略時は前の期間からの通し番号に、王朝の `ordinalOffset` を足す
2. `src/data/**/*.json` は自動で読み込まれるため、登録作業は不要。
3. `npm test` が通ることを確認する。

## イベントを追加する

`src/data/events/*.json` に配列でイベントを足します（地域別・汎用別のファイルがあります）。

- `id`（重複不可）。ファイルごとに接頭辞が決まっている: `generic-<category>.json` は `gen-<category>-`（`category` もファイル名と同じにする）、`china.json` は `cn-`、`korea.json` は `kr-`、`japan.json` は `jp-`、`west.json` は `west-`、`chaos.json` は `chaos-`。新しいファイルを足すときは `tests/data/events.test.ts` の対応表にも追加する
- `category` / `weight` / `text`（`{name}` `{era}` などの差し込み可）
- 出現条件: `regions` `dynasties` `periodTags`（例: `chaos` `late`。どこかの期間の `tags` にある値だけ使える）、`when`（パラメータ範囲・在位年・年齢・フラグ）。`text` に `{era}` を含む出来事は、年号のある君主（中国の王朝と645年以降の日本）にだけ出る
- `riskKey`（`assassination` `deposition` `war` `rebellion` `plague` `famine` のいずれか）: 指定すると、`weight` にその期間の基礎確率が掛かる（暗殺や飢饉のように時代で起こりやすさが変わる出来事向け）
- `choices[]`: `id` `label` `result` `effect`（パラメータ増減、`deeds`、`risk`、フラグ、`ending`）
- 大事件を固定の年に起こさない。「その時期に起こりやすくする」だけにする。

文章の方針:

- ブラックユーモア寄りで、皮肉を込めて一歩引いた視点で書く。統計の表示だけは淡々と。
- 登場人物は架空のみ。実在の人物を笑いのネタにしない。
- 結末につながる選択肢には予兆を示す（ラベルに「（…）」を付ける）。
- 常に最良になる選択肢（支配的選択肢）を作らない。

テストで自動検査されるのは、文章が日本語であること（英字を含まない）、本文・結果文が重複しないこと、結末につながる選択肢のラベルに「（…）」があること、支配的選択肢がないこと、です。文体（ブラックユーモアかどうか）や登場人物が架空かどうかはテストでは判定できないので、書き手が確認してください。

## GitHub Pages で公開する

1. このリポジトリ（`Ruler-simulator`）で公開する設定になっている。リポジトリ名を変える場合は `vite.config.ts` の `base` を `/<リポジトリ名>/` に変更する（大文字小文字も一致させる）。
2. Settings → Pages → Source を **GitHub Actions** にする。
3. `main` に push すると、`.github/workflows/deploy.yml` がテスト・ビルド・公開を行う。公開先は `https://kamiwataru92-lgtm.github.io/Ruler-simulator/`。
