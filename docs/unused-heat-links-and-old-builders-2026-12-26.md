# 使われていない熱経路リストと旧作例コードの削除、送電損失の集計の軽量化（2026-12-26）

**ユーザーの言葉**：「ゲームを削ることなく不要な部分や軽量化して計算やシステムなどをさらに洗練させる」（2026-12-25、チャットで作った指示書による）。

**守る条件**：ゲームの結果を 1 ビットも変えない。計算式、足す順序、性能値、画面表示は変えない。

## 1. 熱経路リスト `ln` の廃止

2026-11-20 の決定「熱量は合算して、変換量も合算して出す形に変更」以降、`heatSolve` は経路を計算に使っていない。それでも性能表は経路を保存し（アレジャンス級で 41,330 本）、戦闘では毎回作り直していた。

- `heatGroup`・`strictHeatProfile`・`heatProfile`・`heatTick`・`estimatedCraftRuntime` から `ln` を外し、使われていない `h.linkFlowW` と `heatSolveLinked` を削除した。
- 指示書に無かった `coolingDemandW`（冷却の必要量。1 ステップに何度も呼ばれる）も同じリストを作り直していたので、`heatSolve(D,cap)` にした。
- 旧データの `ln` と `links` は、読み込み時に捨てる。
- 熱源をまとめる鍵は設計側の `net.links` から作るので、熱源の並びは変わらない。設計画面の経路と警告（`heatNetwork` の `net.links`）はそのまま。
- `data/examples/*/combat.json` 14 個から `p.heat.ln` だけを除いた（ほかのバイトは同じ）。`data/fleet.js` は 11,907,383 → 3,826,489 バイト。作例は再計算していない。`prepared.json.gz` は書き換えていない（中に残る `ln` は読み込み時に捨てる）。
- `FLEET_PROFILE_VERSION`・`EXAMPLE_PROFILE_VERSION`・`HEAT_V` は上げていない。

**`craft.json` の `ln` は残した。** 同封小型機の登録名（`registerDesignCraft` の鍵）は、性能表の全体から作る。`craft.json` から `ln` を除くと 18 機の鍵がすべて変わる。次に `refresh-examples.cjs` で小型機を計算し直すと `ln` の無い `craft.json` になり、鍵が変わるので、そのときは `FLEET_PROFILE_VERSION` を上げ、今の 18 個の鍵を `FORMER_CRAFT_KEYS` に加えること。

ユーザーが作った小型機の鍵は、性能表を設計から作り直すので 1 度だけ変わる（計算の変更のたびに起きるのと同じ。編制・任務・筋書きは設計の記録から登録し直すので、機体と性能は変わらない）。

## 2. 冷却電力の送電損失の集計

`allocateShipPower` の `feedLosses` は、熱変換室ごとに `power.edgeLosses` を全部調べていた。先に冷却の口を登録し、`edgeLosses` を 1 回だけ順に読んで、`byConsumer` の値が 0 より大きいものをその口の配列へ入れる。並び順は `edgeLosses` の順のまま。

## 3. 旧作例の組み立てコードとデータの削除

作例は 2026-12-05 から、ユーザーの JSON をそのまま読み込むだけになった。`SHIP_EXAMPLES` などは Core の読み込みの最後で空にしていたが、そこまでの組み立てコードと元の設計は、毎回読み込んでいた。

**`data/imperial2.js`（7,965,368 → 265 バイト）**：説明の 1 行と `const YardImperial2Data={"assets":{}};` だけを残した。多数のテストとスクリプトが読むので、ファイルは消していない。消した 22 設計の原本は `docs/handoff-2026-11-20/refs/` にある（値が同じことを確認した）。

**端末に保存された計算結果の鍵**：`js/engine.js` の `derivedModel` は、このファイルのハッシュを鍵の `.i` に使っていた。鍵が変わると、ユーザーの設計が全端末で 1 回ずつ再計算になる。中身は計算に使われていなかったので、`.i` を前の値 `e3b4ce3e6575fdea` の固定の文字列にした（`IMPERIAL2_KEY`）。今後このファイルへ模型を戻すときは、この文字列を変えること。ファイルが空であることは `tests/example-saved-designs.cjs` が確かめる。表示用の加工（`statsOut` ほか 3 つ）は 1 文字も変えていない（本文のハッシュは前後とも `dhb8xi`）。

**`js/core.js`（6,290,646 → 4,369,837 バイト）**

- 組み立ての文 39 個（1.76 MB）を削除した。指示書の行番号（b8ba34c）の文を、今の版で一字一句同じ文として見つけて消した。
- そのあと、ゲーム・`tests/`・`scripts/` のどこからも名前が出ず、呼ばれもしない関数と定数を、構文解析で求めて削除した。`heatSolveLinked` を含む 84 個は指示書の試作と同じ数。廃止した `acclamator-weapon-mounts.cjs` だけが使っていた 3 個（`presetStationPoint`・`legacyVLSPanel`・`migrateLegacyConcussionVLS`）も消し、87 個。
- `buildDesign`・`exampleSourceKeys`、テストだけが使う関数、空の表と、それを空にする文は残した。
- 消した文の前にあった説明（模型の出典・作者・ライセンス、当時の決定）は [old-example-builders-notes-2026-12-26.md](old-example-builders-notes-2026-12-26.md) へそのまま移した。

残ったコードのうち、`EXAMPLE_RAW_BUILDERS` が名前を挙げているだけの `executorDesign` と、それだけが使う 19 個（約 2 万字）は、表そのものを残す指示なので消していない。

## 4. テストの変更

| テスト | 変更 |
|---|---|
| `global-ship-heat.cjs` | 経路リストの長さが 0 → リストが無い |
| `thermal-strict-only.cjs` | 経路の中身の検査 → 旧データの `ln` と `links` が捨てられる検査 |
| `heat-converters.cjs` | 注記だけ |
| `example-saved-designs.cjs` | 鍵の `.i` を固定値に。`data/imperial2.js` が空であることの検査を追加 |
| `craft-remodel-source.cjs` | 消したデータの検査なので廃止 |
| `acclamator-weapon-mounts.cjs` | 7 件中 6 件は旧作例の検査で、元から失敗していた。通っていた 1 件を `launcher-under-overhang.cjs` へそのまま移し、廃止 |
| `scripts/validate-reference-acceleration.cjs` | `links>0` の条件を外した |

消した文字列を探すが、元から失敗しているもの（直していない）：`mandator2-user-exterior.cjs`（`MAN2_EXTERIOR=`）、`imperial-selector-ui.cjs`（`SHIP_EXAMPLES.executor`）。
