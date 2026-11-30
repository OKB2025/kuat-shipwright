# シールドの作り直し：測定とレビューの記録（2026-11-30）

- 仕様：[docs/shield-redesign-spec-2026-11-29.md](../../shield-redesign-spec-2026-11-29.md)。
- ブランチ：`claude/beautiful-meitner-gum10a`（PR #132）。
- 基準：シールドの作り直しの前は d5268830。作例の最後の再生成は b765a870（性能表の版 38、作例の版 22）。

## 今の作例のシールド（作り直しの前、`survey.txt`・`heat.txt`）

- `survey.txt`：出力・今の容量・10 秒分の容量・発生器の容積。
  - 大型艦の多くは、すでに 10 秒分。
  - 小型・中型艦は、発生器の大きさの曲線で縮められていた（CR90 0.010、ガンシップ級 0.001）。
  - 反乱同盟の艦は 2〜3 倍多かった。
- `heat.txt`：蓄熱の容量・冷却・発生器の容積（容量 1e24 J あたり）。
  - 基準の大きさ 1,710 m³ は、ISD・ヴェネター級・マンデイター II 級などの発生器。

## 再充填（`refill-time.txt`、スクリプト `scripts/dbg.cjs`）

止まって再充填したときの秒数と、蓄熱の最大（★0.035）。

| 艦 | 秒数 | 蓄熱の最大 | 結果 |
| --- | --- | --- | --- |
| インペリアル級 | 10.25 | 4.7% | 満ちる |
| ヴェネター級 | 10.25 | 1.2% | 満ちる |
| CR90 | 10.5 | 1.1% | 満ちる |
| プロヴィデンス級 | 10.25 | 2.4% | 満ちる |
| アクラメイター級 | 1 | 259% | 熱で失われる（発生器が基準の 1/7.5） |
| マンデイター II 級 | 2 | 141% | 熱で失われる（下） |

- マンデイター II 級は、再充填しなくても、エンジンを全開にしただけで蓄熱が毎秒 6.8e24 J 増える（`scripts/dbg4.cjs`）。作例の冷却の不足で、ユーザーが作る排熱を直した作例で解消する見込み。
- 最初の 0.07 では、ISD が蓄熱の 92% まで行った。そのため 0.035 にした（仕様）。

## ISD の局点シールドの区画

- 区画の表面の点が、艦橋の外に出るか（`scripts/fit.cjs`、`fit.txt`）：
  - 中心 405・高さ 34 では、2,064 点のうち 94 点が外。上の蓋の前寄りが、艦橋の上面から出ていた。
  - 中心 403.5・高さ 33 では 5 点。これにした。
- 再生成のあと（`scripts/surface.cjs`、`surface-after-imperial.txt`）：1 区画あたり、上の蓋 1/72、下の蓋 2/72、側面 1/384 点が外（蓋の縁が艦橋の境界に乗る所）。
- computeStats の info：inside 1（748）・0.996（749）、exposed 0.024、overlap なし。imperial2 も同じ（`partdiff.txt`）。
- 設計ファイルの差分（`scripts/partdiff.cjs`、`partdiff.txt`）：
  - d5268830 と比べて、imperial・imperial2 とも足したのは区画 2 つだけ。ほかの部品の変化は 0。
  - 上の段で変わったのは `nextId` と `armoredMaterial`。装甲の面積は +210.65 m²（+0.0074%）で、区画の露出 0.024 の分。
- `checks.log`：`update-asset-manifest --check` と `update-craft-costs --check` が通る。b765a870 と今の作業ツリーで、imperial・imperial2 の作例は同じ。

## ブラウザ（`browser-result.json`、スクリプト `scripts/browser-shield.cjs`）

- CR90 の設計画面：容量 1.277e23 J = 出力 1.277e22 W × 10。表示は「蓄積 1.3×10²³ J」。
- 公試：
  - 「シールド再充填」を押すと、シールドが 0 になる（トースト「シールド再充填開始（シールド停止）」）。
  - 10.2 秒で満ちて戻る（「シールド再充填完了」）。
  - ボタンの文字は「シールド再充填中」になる。最初の確認では文字が変わらなかったので直した。
- ページのエラーは 0。Worker で動いた。
- 艦隊戦・戦略マップの命令カードは、ブラウザでは確かめていない。代わりに `tests/shield-voy-ui.cjs` で、カードの出力を確かめた。

## 全テスト（8966ffb4、`full-tests-1a-vs-8966ffb4.txt`）

- `scripts/fulltests.sh` で、`example-figures-regression` を除く全部を流し、1a（3c9000fc）とテストごとに比べた。
- 1a：593 本、通過 3,504、失敗 535。8966ffb4：600 本、通過 3,533、失敗 535。
- 1a より結果の悪いテストは無い。新しいテスト 7 本は全部通る。
  - craft-fixed-gun-arc、gun-stage1b、gun-stage1b-trial、gun-stage2-orders、gun-stage2-voy-ui、shield-redesign、shield-voy-ui。
- その前の全テスト（b765a870）で 1a より悪かった 9 本は、期待値・試験の段取りを理由つきで直した（f7ed7f80・d3f26022、各テストのコメント）。

## レビュー

- 物理：
  - 1 回目（226c28b7）は FAIL 5 件。後ろからのイオン、設計画面の容量、再充填の damage 係数、体当たり・接近の判断、gun-stage1b。
  - 直したあとの再レビューは UNVERIFIED。FAIL は無い。理由は全テストの流し直しと、体当たりの判断。
  - 再レビューの注意（冷却の見積もりの反応炉の行、近接爆風、超兵器のパルスの向き）は 8966ffb4 で直した。
- 回帰：
  - 1 回目は FAIL。複製、初弾での自動の再充填、gun-stage1b。
  - 再レビューは UNVERIFIED。FAIL は無い。理由はブラウザと、期待値を弱めた 2 件。2 件とも 8966ffb4 で直した。
- 原本照合：
  - 1 回目は UNVERIFIED（露出の場所）。
  - 再レビューでは、partConstraints・referenceShape が PASS。physicalValidity・evidenceValidity は UNVERIFIED。
  - 足りなかった検査のログと作例の一致は、`checks.log` にそろえた。
- 体当たり：戦闘中の回復が散逸だけになり、体当たりを選ぶのは非武装の艦だけになった。ユーザーの決定（2026-11-30）は「体当たりの作り直しまで保留」。

## 命中率の今の値（`gunnery-current.json`、資料の訂正のため）

- 作り方：`tests/gunnery-accuracy.cjs` の最初の `test(` より前（治具の `source()`・`target()` と読み込み）をそのまま使い、`C.gunHitChance` を出した。
  - `at40`・`at20`：40 km と 20 km、正常な射撃管制。
  - `noFC40`：40 km、射撃管制なし（fireState 0）。
  - `ref_*`：同じ条件で、`GUN_ACCURACY.spreadScale` を 1 にしたもの。
- `uncontrolledControlFactor` は `GUN_ACCURACY.uncontrolled`（射撃管制が無いときの照準の係数）。
- 生成のスクリプトは作業用の場所（/tmp/ks-verify/20261130-docfix/acc.cjs）に置いた。テストのファイルの絶対パスが入るので、リポジトリには入れていない。
