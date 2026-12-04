# 古い判定・誤った判定の作り直し：検証の記録（2026-12-04）

- 要求：「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」（2026-12-04）。
- 一覧と状態：[docs/judgment-audit-2026-12-04.md](../../judgment-audit-2026-12-04.md)。
- 基準：369bb15e（再生成、性能表の版 45）。
- 候補：
  - d4ddb008：S-18・S-16・E-13・M-12・E-4・X-7、trench の仮の艦、英語の訳、文書。
  - 94c5a352：C-3・C-5。

## テスト（`tests-summary.txt`）

- 369bb15e の全テストと比べた。
- 関連テスト 42 本は d4ddb008 の作業ツリーで実行した。最後の 7 本は、C-3・C-5 を入れたあとの作業ツリーで実行した。
- 数が変わったのは trench-armament-combat だけ：2 通過 / 7 失敗 → 6 / 3。
  - G-5 で、戦闘中の管制枠を残っている設備から数え直すようになった。仮の艦には艦橋が無いので、その砲列が撃てなくなっていた。
  - 仮の艦から管制枠の記録を外して、前の結果に戻した。理由はテストの中に書いた。
- 前から落ちているテスト：落ちている項目の名前も前と同じ。
  - electrical-transmission-loss：1 件
  - fit-placement-attachment：1 件
  - exterior-equipment-parenting：1 件
  - fleet-air-restraint：3 件
  - trench-armament-combat：3 件。前の 7 件の一部。
- 新しいテストはどれも通った。

  | テスト | 結果（通過 / 失敗） | 前の Core での結果 |
  | --- | --- | --- |
  | map-craft-missile-fuse | 4 / 0 | — |
  | shield-shell-encloses-hull | 3 / 0 | 1 / 2（前の殻） |
  | local-field-pointless | 4 / 0 | — |
  | trial-ally-line | 2 / 0 | — |
  | refill-heat-warning | 3 / 0 | — |
  | trial-pd-craft-once | 2 / 0 | 1 / 1（操縦艦の項目が落ちる） |

- C-3・C-5 の周りのテストは、どれも前と同じ数で通った。
  - fighter-pilot-guns 9 / 0
  - fighter-pilot-damage 3 / 0
  - trial-craft-systems 8 / 0
  - point-defense-toggle-aircraft 4 / 0
  - fleet-missiles-arrive 10 / 0
  - gun-hit-in-space 10 / 0
  - dual-purpose-weapons 16 / 0

## 戦略マップの戦闘（`battle-probe.cjs`、`battle-probe-results.txt`、`battle-probe-down-noair.txt`）

- 目的：S-16（殻を広げる）と S-18（点の無い砲火を局点シールドが受ける）で、戦闘の結果が変わるかを見る。
- 場面：ISD と MC80 の艦隊を 60 km 離して向かい合わせ、全艦に攻撃を命じた。
- 比べたもの：
  - 3 つの場面：ふつう、主シールドの落ちた ISD、航空機なしで 12 km。
  - 2 つの種：seed 7 と 13。
  - 基準と候補。
- 結果：どの場面でも、沈んだ艦と沈んだ時刻が基準と候補で同じだった。
- 主シールドの落ちた ISD は、12 km で最初の 0.25 秒に沈む。基準でも候補でも同じ。
  - 今回の変更の結果ではない。
  - 船体の脆さの問題として、監査表の Q-15 に残した。

## 作例の数値（`figures-digest.cjs`）

- `tests/helpers/example-figures.json` の記録は更新していない。
  - 記録は 2026-11-18 の時点のもので、HEAD とも数十〜百件ずれている。
- 代わりに、基準（369bb15e）と候補の Core で同じ作例を計算し、直接比べた。
  - 前例：[point-defense-3km-2026-11-30](../point-defense-3km-2026-11-30/README.md)。
- 結果は下の「数値の差」に書く。

## C-5 が効く範囲

- 操縦艦の両用砲は、前から Core 側の抽象の対空から外していた（`defenseAA` = aa − dualPurpose.aa）。
- いまの装備の一覧の点防御（`pd`・`monCalPD`）は、どちらも両用（`weaponRoles`）。純粋な点防御の装備は一覧に無い。
- data/fleet.js で対空を持つ作例 24 隻は、どれも aa = dualPurpose.aa。
- 以上から、作例と一覧の装備で組んだ艦では、二重の数えは起きていなかった。C-5 の修正は、純粋な点防御が入ったときのための予防で、作例の戦闘は変わらない。
- tests/trial-pd-craft-once.cjs は、純粋な点防御だけを持つ仮の艦で、二重の数えが無くなったことを確かめる。

## 画面（Playwright、候補の作業ツリーを配信）

- E-4（足場を失った装備）：
  - 浮いた装備は赤のエラー「浮いている装備 1 基」になった。code は ungrounded。
  - 点検の一覧から選ぶと、その装備が選ばれた。
  - 黄色の警告は出ない。
- E-13（再充填の熱）：
  - アクラメイター級に新しい警告（4.0 倍）が出た。
  - CR-90 には警告が出ない（前の式では 1.5 倍で出ていた）。
- 英語表示：
  - 「浮いている装備」と「再充填の熱」の警告が英語で出た。
  - 点検の一覧に、日本語のまま残った行は無かった。
  - 浮いている装備の行の選択リンクは「Select 1 →」と出て、押すとその装備（`{list:'fits',id:3}`）が選ばれた。

## 実行していないもの

- 候補での全テストの再実行。関連テスト 42 本と、C-3・C-5 の周りの 7 本だけ走らせた。
- 画面での確認：
  - C-3・C-5：公試の艦隊戦で、敵の航空隊に自艦を襲わせる手順を組んでいない。
  - X-7：tests/trial-ally-line.cjs は、app.js の関数をそのまま動かして確かめている。
- デス・スターの作例の数値：1 隻の計算が 20 分を超えても終わらなかったので、比べていない。
