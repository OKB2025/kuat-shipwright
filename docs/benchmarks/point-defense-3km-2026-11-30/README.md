# 点防御を 3 km・砲から測る・自動迎撃だけにした変更：数値差の記録（2026-11-30）

- 要求：
  - 「点防御の迎撃範囲を5kmまで広げて」
  - 「射程は点防御の置かれてるその点からで。艦の中心ではなく」
  - 「近接の自動迎撃の範囲を3kmにして。点防御は自動迎撃のみで」
- 仕様：[docs/gun-power-heat-spec-2026-11-28.md](../../gun-power-heat-spec-2026-11-28.md)。

## 設計の数値の差（`stats-diff.txt`・`stats-diff-subjugator.txt`、スクリプト `stats-diff-full.cjs`）

- 直す前（1097e01c）の Core と、bdd5b941 の Core で比べた。設計は、どちらも同じ作例のファイル。
- 比べたもの：computeStats の結果と fleetProfile。
- 対象は、点防御のレーザーを持つ 10 艦（dreadnaught、lucrehulk、mc30c、mc75、mc80home、mc80liberty、providence、providenceDn、recusant、subjugator）。
- 違うのは、次の値だけ。
  - `gunBandRules.close[*].rangeM`：5000 → 3000。設計の値、性能表の値、面の砲架の `rule` の 3 か所。
  - `fadeM`：0.6 倍（3000/5000）。式は `rangeM/ln(kt/goneKt)`。例：dreadnaught は 1022.22 → 613.33。
  - `profileVersion`：40 → 41。
- subjugator は、最初の比較では 400 件で打ち切っていた。上限を外して比べ直し、同じ結果だった（`stats-diff-subjugator.txt`）。

## 性能表（`fleet-range-summary.txt`、スクリプト `diff-fleet.cjs`）

- data/fleet.js を、1097e01c と fd997b47（再生成）で比べた。
- 上の 10 艦は、close の `rangeM` が 5000 → 3000、`fadeM` と `profileVersion` が変わった。
- ほかの 19 艦は、`profileVersion` だけが変わった。

## example-figures-regression

- 全体の実行は 90 分の時間切れになった。
- 10 艦だけの実行（`KS_FIGURES_KEYS`）は 11 件が失敗した。
- 失敗の理由は、記録された数値が今回より前からずれていること（`gunBandRules: new`・mass・cost・MGLT など）。今回の差は、上の直接比較で切り分けた。

## 動作のテスト（`tests/point-defense-mount-fleet.cjs`）

3 件とも 1097e01c の Core では失敗し、今の Core では通る。

- (a) 誤射の判定：撃つかどうかは、艦の中心ではなく、砲と目標を結ぶ線で決まる。
- (b) 追尾ノズル：面の砲架でも、追尾ノズルの円錐 11° が使われる。
- (c) ミサイルの迎撃：
  - 別々の群が 2 つあると、それぞれが 1 群だけのときの半分を受ける。
  - 結果は、捕捉枠の数によらない。
