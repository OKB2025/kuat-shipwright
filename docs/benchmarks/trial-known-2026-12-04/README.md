# 設計画面からの公試で、性能データを送り返さない（2026-12-04）

ユーザー：「設計画面がすでに戦闘用の性能データを持っている状態でも、今回の公試ではWorkerが性能データと表示用統計をもう一度ページへ返してるので修正」

## 原因
`trialStart`（js/app.js）は、艦隊戦の旗艦など `opts.design` で渡された設計だけを「ページが持っている」と判定し、Worker へ `profileKnown`/`statsKnown` を伝えていた。設計画面の艦（`opts.design` なし）は、編集画面がすでに同じ設計の性能データ（`eng.profile`）と表示用統計（`S`）を持っていても、何も伝えていなかった。そのため Worker の `fleet` 要求の返事に、両方がもう一度入っていた。

## 直したこと
- 新しい `trialEditorKnown()`：編集画面の性能データと表示用統計が、いま画面にある設計の版（`eng.statsGen === eng.gen`、`eng.profileGen === eng.gen`）のものなら、それを使う。編集の途中（版が進んでいる）や、配置が仮で性能データが無いときは使わず、従来どおり Worker から受け取る。
- 両方とも Worker の同じ関数で作られている（`stats` 要求：`C.fleetProfile(S, ship.name, ship)` と `statsOut(S, ship)`、`fleet` 要求：`C.fleetProfile(rec.stats, d.name, d)` と `statsOut(stats, …)`）。公試は性能データの複製（`{...known.p}`）を使うので、編集画面の値は書き換わらない。
- Worker 側（js/engine.js）は変えていない。Worker は 3D モデルを作るために設計を組み直すので、公試の準備にかかる時間はほぼ同じ（CR-90 約 4.5 秒、インペリアル I 級 約 15 秒）。

## 確認
ブラウザ（Playwright、`/tmp/ks-verify/20261204-trialknown/probe.cjs`、結果 `before.json`（直す前、dbd2d021）・`after.json`）。作例を開いて性能が出そろってから公試を始め、`YardEngineClient.request` の要求と返事を記録した。

| 艦 | 直す前の返事 | 直したあとの返事 |
| --- | --- | --- |
| CR-90 | 性能データ 3.9 MB、表示用統計 2.8 MB、3D モデル | 3D モデルだけ |
| インペリアル I 級 | 性能データ 42.5 MB、表示用統計 8.1 MB、3D モデル | 3D モデルだけ |

- 公試の最大速力・加速度・砲塔の充電は、直す前と同じ値（CR-90 1849.45 m/s・95.60 m/s²、インペリアル I 級 677.92 m/s・41.14 m/s²）。ページのエラー 0 件。
- 記録では、インペリアル I 級の要求が 2 回に見えるが、計測の仕掛けを 2 隻目で重ねて付けたためで、同じ 1 回の要求を 2 度数えている（直す前も同じ）。標的の `cr90` の要求は公試の標的艦のもので、この変更とは関係がない。
- テスト：`tests/fleet-profile-refresh.cjs` に 1 件追加（版が一致する／編集の途中／仮の配置の 3 通り）。14/15、失敗の 1 件（11 番「lite patrol and escort assets …」）は直す前から失敗している（基準 `/tmp/ks-verify/20261204-domefield-regen2/full/summary.tsv` で 13/14）。fleet-record-release 7/8（基準と同じ 1 件の失敗）、editor-draft-preparation 6/6、coruscant-trial-start 2/2。

## 回帰レビュー（regression-reviewer）：UNVERIFIED（FAIL は無い） → 直したもの
- 注意：艦名を変えても編集の版は進まない（名前の入力は `touch()` を呼ばない）。性能データは艦名を持つ（`C.fleetProfile(S, name, ship)`）ので、名前を変えたあとの公試に古い艦名が入る経路があった → 性能データの艦名が今の艦名と同じときだけ使う（違えば従来どおり Worker から受け取る）。
- 未確認：ドラッグの途中で公試を始めた場合 → ドラッグ中（`dragSnap`）は使わない条件を足した。
- テストに 2 通り（艦名を変えたあと、ドラッグ中）を足した。fleet-profile-refresh 14/15（11 番は直す前から失敗）、ログ `/tmp/ks-verify/20261204-trialknown/fleet-profile-refresh.log`。
- ブラウザで再確認（`probe2.cjs` → `after2.json`）：条件を足したあとも、CR-90 の公試の返事は 3D モデルだけ（性能データの艦名 `CR-90` = 艦名）。艦名を変える操作はブラウザでは確かめられなかった（艦名の欄はボタンで、計測の手順が名前を変えられなかった）。艦名を変えた場合はテストだけで確認。
- レビュー担当は、非同期の世代管理が絡むため Opus / high の追加確認を求めた。主担当（Opus）がコードを読み直して、上の 2 点に加え、読み込み・Undo/Redo（`S = null`、`eng.profile = null`）、仮の配置（性能データ null）で使わないことを確かめた。公試は性能データの浅い複製を使い、入れ子（modules など）は共有のまま。公試がそれらを書き換える代入は見つかっていない（すべての読み書きを網羅したわけではない）。
