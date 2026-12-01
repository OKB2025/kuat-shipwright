# 焼き込みメッシュの船体の輪郭が箱のままだった件（2026-12-01）

- ユーザー：「何故船体構造物は普通の構造物と違い四角で選択されるのか」「最新確定でも箱」（インペリアル II 級の #178）。
- 原因：
  - 設計画面は、船体構造物の準備ができる（Worker の船体の形のキャッシュ `_hullShip._cache.geo` が届く）まで、輪郭を外接箱で描く。
  - 装備の配置は「形状を計算中…」で断り、機関・区画の輪郭も待つ（`editorOwnedHullReady`）。
  - リモデル設計の #178 は、形を焼き込んだメッシュから取る。そのため、そのキャッシュはいつまでも作られない。
  - 結果、準備ができた判定は一度も成り立たなかった。
  - `before-ready.json`：性能が確定（stats=gen）した 60 秒後も ready は false、geoCache も false。
- 直し方（js/app.js `editorHullReady`、js/gfx.js `lineSet().part`）：
  - 焼き込んだメッシュを持つ船体構造物は、形の文脈が今のものなら準備ができたとする。
  - 輪郭は、そのメッシュの三角形から描く（線を減らす処理 `featureEdges` を通る。#178 は 3,746 本）。
- ブラウザ（`probe.cjs`、headless の Chromium・実際の Worker）：
  - `after-ready.json`：ready は true。
  - `imperial2-178-selected.png`：選んだ #178 の輪郭が船体の形になった。
- 配置：Core の `placeFit` で、焼き込んだ船体の上面に点防御砲を置けた。ブラウザで配置の操作をする確認は、していない。
