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
