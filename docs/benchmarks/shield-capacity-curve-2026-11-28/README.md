# シールドの容量の曲線（2026-11-28）

ユーザーの指示：「試験ブランチの報告書を確認してシールド設定を変えて」。範囲を尋ねて、「艦も含めて 1 本の曲線」。

## 変更（`js/core.js`）

- シールドの容量（`shieldBuffer` に掛ける倍率）を、発生器の容積の冪で決める（`shieldBufferScale`、`SHIELD_BUFFER_CURVE.refK` = 7.5、`SHIELD_BUFFER_EXP` ≈ 0.8232）。
- 冪の指数は 2 点で決めた。試験ブランチ `test/air-4v4-20261128` の報告で選んだ「機体の容量 7.5 倍」と、全量の容積（`fullGenV`、倍率 1）である。
- 艦と機体の両方に、同じ 1 本の曲線を使う。上限は 1。
- 掛かる先：戦闘中のシールドの容量と、損耗の基準（`fieldBase`）。再充電と予備は、従来の `fieldScale` のまま。
- 作例のファイル（性能表・戦闘の行）は変わらない。倍率は、戦闘を始めるときに艦の性能表から計算する。
- 容量の倍率（`tests/shield-capacity-curve.cjs`）：
  - 機体：X ウイング 2,149.8 kt、A ウイング 248.3、TIE ディフェンダー 2,437.9、TIE アベンジャー 1,351.2。
  - 艦（変更前を 1 として）：CR90 2.33、ネビュロン B 1.97、アークワイテンス 1.86、アクラメイター 1.62、ミュニフィセント 1.24。

## 撃ち合いのシミュレーション

### X ウイング 4 機 対 TIE/in 4 機（正面から、20 回）

試験ブランチの報告と同じ環境（`KS_PLANET=1 KS_TURN_MASS=1 KS_TURN_VECTOR=1 KS_DOGFIGHT_STORES=1 KS_MISSION=air KS_MISSILE_LOCK=1 KS_ROUND_PROFILE=1 KS_MISSILE_EVADE=1 KS_GUIDANCE=pn KS_PN_N=3 KS_MSL_FF=1`）。
コマンドは `node scripts/sim-dogfight.cjs craft_xwing craft_tie_in 20 4 4`。

| 版 | X の勝ち | TIE の勝ち | 300 秒で決着せず | 記録 |
| --- | --- | --- | --- | --- |
| 変更前（`main` 68ae0a06） | 0 | 19 | 1 | `x-in-base.log` |
| 曲線だけ（`KS_LOCK_REACT=0 KS_LOCK_BREAK=0`） | 16 | 0 | 4 | `x-in-curve-only.log` |
| 曲線 ＋ 照準を切る判断・照準への反応 | 12 | 0 | 8 | `x-in-new.log` |

- 曲線を入れると、勝ち負けが逆に偏る。試験ブランチの報告（7.5 倍、40 戦）は、X の勝ち 19、TIE の勝ち 5、引き分け 16 だった。この 20 回では、TIE が 1 回も勝っていない。
- この偏りの原因は、まだ調べていない（後続の作業）。

### 艦だけの艦隊戦（`KS_WING=0 node scripts/sim-fleet-air.cjs 3`）

- 変更前（`ships-base.log`）と変更後（`ships-new.log`）は、ほぼ同じ経過だった。
- 小型艦の沈むまでの時間：ネビュロン B は 128〜129 秒 → 128.5〜130.25 秒。CR90 は 40.25〜49.75 秒の範囲で、どちらの版も同じ程度に散らばる。
