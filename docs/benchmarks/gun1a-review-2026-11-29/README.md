# 砲の作り直し 1a：撃ち合いのシミュレーションとレビュー（2026-11-29）

- 基準：main eec1df42（PR #131 のマージ）。
- 候補：`claude/inspiring-faraday-kn13yq` の 0ccd227d（本体の変更は 043afb4c..e10ac044）。作業ブランチ `claude/beautiful-meitner-gum10a` は、ここから続けた。
- 結論：**1a は、このままではマージしない。** 物理レビューは FAIL、回帰レビューは UNVERIFIED。
  - 下の 1（小型の速い砲）と 2（ヴェネター級の開始直後の熱限界）は、ユーザーの判断が要る。

## 1. 艦どうしの撃ち合い（`scripts/gunduel.cjs`）

方法：2 隻とも静止した状態から攻撃させた。距離は 9 km、3 seeds、最長 900 秒。結果は `summary.txt`、生の値は `duel/`。

- 表の値は、seed ごとの「勝者@沈んだ時刻（秒）」。`none` は 900 秒で決着しなかったもの。
- 後の 3 列は、900 秒または決着までに与えた TT（3 seeds）。

| 組み合わせ | 基準 | 1a |
| --- | --- | --- |
| arquitens 対 cr90 | arquitens@20 / 19.5 / 20.25 | arquitens@19.5 / 19 / 19.25（ほぼ同じ） |
| providence 対 venator | venator@214 / 214 / 215.5 | **providence@1.25** / none / **providence@1.25** |
| imperial 対 venator | imperial@381 / 380.5 / 381 | imperial@**1.25** / 548.5 / **1.25** |
| mc75 対 imperial | imperial@806 / 806 / 806 | none（どちらも沈まない） |
| mc80liberty 対 imperial | imperial@734 ×3 | none（どちらも沈まない） |
| recusant 対 acclamator | recusant@1〜1.25 | recusant@14 前後 |
| munificent 対 nebulonb | munificent@0.25 | munificent@2〜2.75 |
| imperial 対 imperial | none（与えた TT 404,900） | none（与えた TT 281,800） |

- 大型艦どうしの火力は下がった（ISD の与えた TT は 2〜4 割減。MC75・MC80 は ISD を相手に沈まなくなった）。これは「今遅くなるのは許容」の範囲とみられる。
- **ヴェネター級が 1.25 秒で沈むもの**は、撃ち負けではない。次の 2 に書く。

## 2. ヴェネター級が開始 1 秒で熱限界になる（もとからある不具合が、1a で表に出た）

`scripts/selfheat.cjs`：インペリアル級は撃たない。相手の艦に攻撃の命令を出し、60 秒以内に「熱限界」が出るかを見た。結果は `selfheat.txt`。

| | 基準・撃つ | 基準・撃たない | 1a・撃つ | 1a・撃たない |
| --- | --- | --- | --- | --- |
| venator | 出ない | **1 秒** | **1 秒** | **1 秒** |
| ほか 14 隻 | 出ない | 出ない | 出ない | 出ない |

- 1 秒の時点で、ヴェネター級は全艦の電源を遮断する。シールドが 0 になり、次の 1 発で区画が崩れて撃沈になる。
- 熱の内訳（`scripts/heat2.cjs`）：増えたのは**エンジンの熱**だった（0.75 秒の engineE：基準 4.86e23 → 1a 7.21e23 J）。
  - 砲の熱は 1a のほうが小さい（定格での砲の発熱の合計：基準 6.4e22 → 1a 4.2e22 W）。
  - 熱の計算は 1 秒ごとにまとめて行う。最初の 1 秒の運転の熱は、基準 7.6e23 J、1a 1.09e24 J。蓄熱の容量は 3.84e23 J。
- 見立て：攻撃の機動を始めた直後のヴェネター級は、エンジンの熱だけで 1 秒以内に蓄熱の容量を超える。
  - 基準では、砲の充電が電力を取るので、エンジンに回る電力が減って隠れていた。
  - 1a では、砲が 1 斉射分を溜めた状態で始まり、最初は電力を取らない。そのため、余った電力がエンジンに回った。
- 自動熱制御（蓄熱 55〜68% で絞る）は、最初の 1 秒の中では働けない。
- 決めてもらう点：
  - これは 1a とは別の不具合として直すか（エンジンの立ち上がり、または熱の計算の 1 秒のまとめ方）。
  - それを 1a より先に直すか。

## 3. 物理レビュー（physics-reviewer）：FAIL

1. **[FAIL] 撃つ間隔が戦闘の 1 ステップ（0.25 s）より短い砲**
   - 該当：quad200 0.054 s、munTwin 0.029 s、single6MT 0.018 s、sphyrnaTwin500MT 0.0068 s。
   - 蓄電の容量が 1 斉射分なので、1 ステップに 1 斉射までしか撃てない。性能表（`gunRateBest` など）は tt÷cycle で数えるので、両者がずれる。
     - レビューの見積もり：最大で約 18 分の 1。
     - 主担当の実測（`fastgun.txt`）：ハンマーヘッドが ISD を 4 km で 120 秒撃ち、性能表の 63%（基準は 43%）。CR90 は、この配置ではどちらの版でも撃たなかった。最大 18 倍の大きさは、まだ確かめていない。
   - 公試では、1 フレームに 1 斉射までになり、撃つ速さがフレームレートで変わる。
   - 直し方の案（決めてもらう点）：
     - (a) 蓄電の容量を「ステップ ÷ cycle」斉射分以上にする。
     - (b) 性能表の側でも、cycle を max(cycle, 戦闘のステップ) にそろえる。
   - `tests/fleet-commit-twice.cjs` で体当たりの相手を GR-75 から CR90 に替えた変更は、このずれの結果の可能性がある。原因が分かるまで保留。
2. **[注意] r の較正の「溜まり具合 0.5」**：旧 w0 では、0.5 は不安定な側の釣り合いの点だった。新しい w0（圧縮込み）では、5.62e23 W と一致しない。ISD 175TT の P* は約 6.43e23 W（旧の 1.14 倍）。説明を直すか、較正の意味を決め直す（★）。
3. [UNVERIFIED] ISD 175TT の間隔：手計算では cycle 7.77 s で、handoff の 8.4 s と約 8% ずれる。
4. [UNVERIFIED] `turretModelVolume`：部品ごとの符号付き体積の絶対値の和なので、開いた部品も足される（ion は全体の 1.9 倍）。
   - キャッシュの鍵に寸法が入っていない。今の FITS では、同じ模型を別寸法で使うものは 0 件（主担当が確認）。
5. [注意] 仕様では電力を 1 発のエネルギーに比例して配るが、実装は P* に比例して配っている。充電は入力の全部で、熱 2w0 を別に数えるので、最大 5% のエネルギーが余分に生まれる。
6. [注意] 区画が無い・塞がれた砲では、設計画面は全速で数えるが、戦闘では砲室が持つ分に制限される（潜在的な食い違い）。
7. [注意] 対空の値（`antiAirRating`）は 1/cycle に比例し、上限が無い。速い小型砲の aa が大きく増える。
8. [注意] 期待値の変更のうち、`heat-running` の検査の緩め、`example-prepared-figures` の艦の差し替え（CR90 の戦闘中の熱が有限になった）、式を独立に確かめる単体テストが無いこと。

## 4. 回帰レビュー（regression-reviewer）：UNVERIFIED（Opus/high の追加レビューを求めた）

主担当が確かめたこと：

- `needsCapacitor` が真で `gunRule` の無い砲：0 件。
- 同じ模型を別の寸法で使う砲：0 件（模型 40 種類）。
- 溝の砲列（`aggregateCount`）の `storedTT`：基準でも満杯で 1 門分 × 斉射数だった（least × N は容積の側だけ）。1a で N 分の 1 になったわけではない。
- 旧形式の保存設計（`chargeSalvos` 3、`chargeScale` 2）の保存・再読込：`tests/turret-compartment-volume.cjs` の既存のテストで確かめている（通る）。

テストの実行（`checks.log` と、下の再実行）：

| コマンド | 1a | 基準 |
| --- | --- | --- |
| `node scripts/update-asset-manifest.cjs --check` | 通る | |
| `node scripts/update-craft-costs.cjs --check` | 通る | |
| `tests/turret-compartment-volume.cjs` | 16 通過 / 1 失敗 | 16 / 1（同じテスト：oversized exterior gunhouse） |
| `tests/weapon-snapshot-migration.cjs` | 4 / 3 | 4 / 3（同じ 3 本） |
| `tests/weapon-shot-calibration.cjs` | 9 / 0 | |
| `tests/example-profile-version.cjs`（既定の gr75・cr90） | 2 / 0 | |

まだのこと：

- ブラウザでの確認（砲室のパネル、性能表、戦闘画面）。
- 全作例での `example-profile-version`（`KS_PROFILE_VERSION_KEYS`）。
- 回帰の Opus/high の追加レビュー。
