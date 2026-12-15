# 外観の自動の円柱を消す（2026-12-15 #114）

ユーザー（2026-12-15）：「艦に自動生成される外観の円柱を無くして」。どの円柱かを尋ねたところ、答えは「外観」だった。

## 対象

設計に記録されない円柱は、機関の駆動路の外筒だけである。機関炉から機関（ノズル）までの駆動路は、船体や構造物の外に出る区間（`exteriorEntry`、構造物の間のすき間を渡る区間を含む）を、帯の付いた円筒として描いていた。この円筒は外装の層（`engine`）に描かれていたので、外観にそのまま見えた。

左右の円柱やドームなど、設計に記録された構造物はユーザーが置いた部品なので、対象にしない。

## 変えたこと

- `js/gfx.js` の `machineryMesh`：外に出る区間も、駆動路のほかの区間と同じ内装の層（`interior`）に描く。内装の層は透視でだけ描かれるので、外観からは消え、透視ではこれまでどおり見える。
- 駆動路に異常があるとき（赤い色分け）の外筒も、外観では見えず、透視で見る。影も落とさない。
- 駆動路の計算（経路・長さ・質量・価格・接続、`exteriorEntry` の記録）は変えていない。描く層を変えただけである。

## 試験

`tests/engine-core-render.cjs` 7：外に出る区間の描画先の層の期待値を `['interior','engine']` から `['interior']` に変えた。理由は試験に記録した。3・4 は変更前から失敗している（基準と同じ）。

## 確認

- 描画と駆動路の試験（engine-core-render、exposed-engine-render、engine-mount-support-gfx、placement-gfx、render-view-culling、描画予算 2 本、compat-renderer、screenshot-renderer、electrical-transmission-loss、engine-audit-geometry、engine-electrical-seams、internal-facility-walls-renderer）は変更前と同じ結果。
- ユーザーの設計では、外に出る区間（長さ 4.3 m）は機関の中に隠れていて、画面上の違いは見えない。外に出る区間が見える設計を画面で比べる確認はできていない（機関を動かすと駆動路そのものが切れるため）。外観の層から外れたことは試験 7 で、実際の描画コードを使って確かめている。
