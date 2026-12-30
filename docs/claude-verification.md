# Claude Code 用 検証手順

CLAUDE.md から参照する、変更内容ごとの検証方法です。ここに書いたのは 2026-11-10 時点（基準 `main` = `dbe9ff9`）でリポジトリに実在する方法です。全試験の自動実行だけは、あとから加えました（[ci-all-tests.md](ci-all-tests.md)）。

## 共通事項

- ビルド工程・`package.json` はない。全試験は GitHub Actions が push ごとに走らせる（[ci-all-tests.md](ci-all-tests.md)）。テストは Node 組み込みの `node:test` を `node --test <file>` で直接実行する。外部 npm 依存はない（ブラウザスクリプトの `playwright` を除く）。
- 単体テスト（`tests/*.cjs`、456 件）は `vm` で `data/reference.js`、`data/imperial2.js`、`data/fleet.js`、`js/core.js` を読み込んで Core を直接呼ぶ。ブラウザ不要。
- `KS_TEST_ROOT=<別のチェックアウト>` で、別の版（例：`git worktree add /tmp/ks-base <基準コミット>`）を同じテストで検査できる。変更前後の比較に使う。
- 確認した環境：Node v22.23.4、Python 3.13.18（numpy あり、trimesh なし）、Playwright とヘッドレス Chromium（`/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`）。
- **出力先**：実行ごとに `OUT=/tmp/ks-verify/$(date +%Y%m%dT%H%M%S)-<内容>` を作り、ログ・JSON・画像をそこへ出す。多くの `scripts/*.cjs` は第2引数を省くと `docs/benchmarks/` の基準資料に書き込むので、**必ず出力先を引数で渡す**。`scripts/capture-example-figures.cjs` は `tests/helpers/example-figures.json`（期待値）を書き換えるので、意図した数値変更のときだけ使う。
- 変更前から失敗しているテストがある（下の「今回の実行結果」）。結果は必ず基準側と並べて、今回の変更による失敗かを区別する。

## ブラウザ検証の準備

```sh
python3 -m http.server 8765 --bind 127.0.0.1 &        # リポジトリ直下で
export CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome  # 既定の /usr/bin/chromium はこの環境にない
node scripts/browser-<name>.cjs http://127.0.0.1:8765/ "$OUT/<name>.json"
```

- `scripts/browser-*.cjs`（約 60 本）は `window.__yard` と `YardEngineClient.mode`（`'worker'` を要求するものが多い）を使い、実 Worker・WebGL で操作する。失敗時は出力 JSON の隣に `*.failed.jpg` を残すものがある。
- 2 本（`browser-native-mirror-hull.cjs`、`browser-responsive-placement.cjs`）は `CHROMIUM_PATH` を読まない。Playwright 既定のブラウザで動くか、実行して確認すること。
- 主な環境変数：`CHROMIUM_PATH` / `KS_CHROMIUM_PATH`、`CHROMIUM_SINGLE_PROCESS`、`REQUIRE_WORKER`、`KS_ENGINE_READY_TIMEOUT_MS`、`*_EXPECT_CORE`（期待する core.js ハッシュ）。

## 変更内容ごとのコマンド

### 数式・物理値（physics-reviewer の証拠）

| 目的 | コマンド | 入力・注意 |
| --- | --- | --- |
| 作例の計算値の回帰 | `KS_FIGURES_KEYS=<key,...> node --test tests/example-figures-regression.cjs` | 期待値は `tests/helpers/example-figures.json`。全艦は非常に長い（2 艦で約 3.5 分）。差分は `項目: 旧 → 新` で出る |
| 推進・機関 | `node --test tests/propulsion-*.cjs`、`tests/engine-core-*.cjs`、`tests/mass-calibrated-propulsion.cjs` | |
| 給電・熱・燃料 | `tests/heat-converters.cjs`（2026-11-12、外殻放熱 0・翼の放出面・変換装置の電力。規則は [heat-converters.md](heat-converters.md)）、`tests/thermal-*.cjs`、`tests/global-ship-heat.cjs`、`tests/fuel-energy-accounting.cjs`、`tests/electrical-*.cjs`、`tests/propulsion-power-heat.cjs` | |
| 性能表と Worker 価格 | `node scripts/example-files.cjs --check`（航空機の価格表と `update-craft-costs.cjs` は 2026-12-20 #163 で廃止） | |
| 前後比較の補助 | `scripts/compare-propulsion.cjs`、`scripts/compare-placement-physics.cjs IMMUTABLE_MAIN_ROOT OUTPUT_JSON`、`scripts/validate-reference-acceleration.cjs` | 基準側は不変のチェックアウトを用意 |

### 2026-11-10 に追加したテスト

| テスト | 内容 |
| --- | --- |
| `tests/placement-hull-seam-contact.cjs` | 新規設計艦の船体甲板への水平配置が、継ぎ目の位置でも接地する。浮かせた構造物は未接続のまま |
| `tests/placement-vertex-edit-surface.cjs` | 親を頂点編集できる形に変換・編集しても子が接続したまま。子自身の編集は親の面に戻る |
| `tests/placement-failure-record.cjs` | 内装の配置失敗の理由・配置先・関係部品の記録と、今の失敗に一致するときだけ文言を使うこと |
| `tests/placement-curved-hull-surface.cjs`（2026-11-11） | 曲面船体の面配置・重なり接触。重なり接触の限界値（最小の厚み `eps`、最小体積 `eps×面接触の最小面積`、埋没の上限なし・完全埋没は接続しない）は [design-placement-v1.2.md](design-placement-v1.2.md)「重なりによる接触」 |
| `tests/placement-cut-keeps-connection.cjs`（2026-11-11） | 船体を削っても、まだ触れている構造物・装備は接続のまま（面IDは手がかり）。足元を削り切った構造物は動かさず `severed` の警告。規則は [design-placement-v1.2.md](design-placement-v1.2.md)「削りと接続」。約 30 秒 |
| `tests/solid-cut-scope.cjs`（2026-11-11） | 削るメニューの一本化：艦レベルの立体カットが船体の材料（質量・容積・価格）を減らす、新しいカットはすべての構造物を切る、船体所有の削りの範囲切り替え、固定機器との重なりの警告。規則は [design-placement-v1.2.md](design-placement-v1.2.md)「削りと接続」段階 2 |
| `tests/structural-connectivity.cjs`（2026-11-11） | 接続は接触の網：親との接触を失っても接地した隣に触れていれば接地、両方切り離されれば原因の削りを示す、触れていない部品は赤枠、組のキャッシュ |
| `tests/structure-sunk-interior-interference.cjs`（2026-11-12） | 船体に減り込ませた構造物が内装機器（船内にある配置情報のない旧 `repulsor`・`gen`、直接配置・切り取り配置）に重なっても干渉にしない。船外の旧形式部品・外装機器との重なりは干渉のまま。保存済みの拒否は読み込みで一度だけ再検査（回復／同じ理由で再拒否）、Undo/Redo では解き直さない。回復した構造物を削り（艦レベル・船体専用）が通っても規則どおりで、再読込と一致。約 6 分 |
| `tests/structure-refusal-recheck-worker.cjs`（2026-11-12） | Worker（`applyState`）で、読み込み直後の回復をエディタが捨てて拒否のままの状態を送り返しても再検査して回復し、質量が冷えた読み込みと一致する。回復しない構造物は同じ拒否状態では解き直さない（公開状態が変わるたびに最大一度）。約 6 分 |
| `tests/placement-reseat-keeps-pose.cjs`（2026-11-12） | 配置済みの構造物の解き直し（再読込・船体の拡大縮小・離れた場所の削り・親の移動と回転）で、減り込ませた `legacy-fit`・`cut`・面配置の子がワールドの姿勢のまま動かず、`roll` −8°/+8° も保つ。親が離れたら子はその場で赤枠。b40b72d では `legacy-fit` が再読込で 1 m 浮き上がり、`roll` が 0 に戻り、子が親に運ばれる |
| `tests/trench-trial-aim.cjs` | 試験航行のトレンチ砲群が壁の法線を基準に ±85°×±20° で照準する。他の固定機器・操縦士の砲は固定のまま |

### UI・配置・親子関係・Undo/Redo・保存

| 目的 | コマンド |
| --- | --- |
| 保存・識別・再読込 | `node --test tests/local-save-store.cjs tests/design-save-identity.cjs tests/load-cache.cjs tests/saved-link-limit.cjs tests/surface-unplaced-save-core.cjs` |
| 親子関係・配置 | `tests/exterior-equipment-parenting.cjs`、`tests/design-tap-parent-ui.cjs`、`tests/design-interior-host-ui.cjs`、`tests/placement-*.cjs`、`tests/structure-placement-modes.cjs` |
| プレビュー | `tests/editor-preview-incremental.cjs`、`tests/design-native-structure-preview-ui.cjs`、`tests/structure-height-preview-*.cjs` |
| ブラウザ（配置・Undo/Redo・保存） | `scripts/browser-design-placement.cjs`、`browser-design-edit-session.cjs`、`browser-exterior-parenting.cjs`、`browser-root-placement.cjs`、`browser-interior-placement.cjs` |

`tests/*-ui.cjs` は `js/app.js` のソースを読み、DOM を模して検査する。実画面の見た目・タップ位置はブラウザスクリプトか目視が必要。

### Worker・非同期・キャッシュ

| 目的 | コマンド |
| --- | --- |
| 世代管理・古い結果の破棄 | `node --test tests/placement-worker-generations.cjs tests/placement-worker-priority.cjs tests/placement-worker-integration.cjs tests/editor-worker-snapshots.cjs` |
| 準備済み設計・キャッシュ | `tests/prepared-ship-cache.cjs`、`tests/structural-survey-cache.cjs`、`tests/surface-client-cache-core.cjs`、`tests/startup-preload.cjs` |
| 実 Worker | `scripts/browser-prepared-ship-cache.cjs`、`browser-full-placement-latency.cjs`、`browser-mass-drag-throttle.cjs` |
| 構造物移動の応答（2026-11-12） | `node --test tests/interior-incremental.cjs tests/engine-structure-first.cjs`（区画・機関台座の局所再計算が全再計算と一致、構造物の先行表示、古い世代の中断）。時間測定は `node scripts/benchmark-edit-latency.cjs OUT.json [--designs imperial,user] [--moves N] [--profile DIR]`（Node・vm 上の実 engine.js）と `node scripts/browser-edit-latency.cjs URL OUT.json`（ヘッドレス Chromium・実 Worker）。どちらも出力先は必須。`user` は `tests/helpers/edit-latency-fixtures.cjs` の設計。`interior-incremental.cjs` の「親の移動に子が追従する」場合は暫定（ユーザー決定 2026-11-12：構造物の親子関係は後続 PR で廃止）。廃止時に削除・書き換える |

### 作例形状・STL（reference-fidelity-reviewer の証拠）

| 目的 | コマンド・方法 | 入力 |
| --- | --- | --- |
| 原本ハッシュ | `sha256sum assets/source/<file>`（gz は `zcat … \| sha256sum`）とマニフェストの `source_sha256` を比較 | リポジトリ内の原本のみ（reference-fidelity-rules.md §8） |
| 原本との寸法照合（実装済みの例） | `node --test tests/arquitens-model.cjs`（STL の屋根高さを直接測る）、`tests/corvette-stl-provenance.cjs`、`tests/light-ship-engine-layout.cjs` | arquitens.stl、cr90、sphyrna |
| 接地・接触判定 | `tests/structure-contact.cjs`、`tests/structure-contact-cut.cjs`、`tests/native-structure-contact-cut.cjs`、`tests/external-engine-enclosure.cjs` | 判定ロジックだけ。原本一致は見ない |
| 生成物の整合 | `node scripts/update-asset-manifest.cjs --check`、`scripts/audit-ship-examples.cjs`、`scripts/replay-ship-examples.cjs` | |
| 生成物の再生成 | `node scripts/refresh-examples.cjs --keys <a,b>` | `data/examples/`・`data/fleet.js`・マニフェストを書き換える。意図した変更のときだけ |
| 遠くの砲の粗いモデル（2026-12-30） | `node scripts/build-turret-coarse.cjs --check`（1 秒ほど） | 砲のモデル（`data/reference.js`）を変えたら `--write` で作り直す（[memory-2026-12-30.md](memory-2026-12-30.md)） |
| STL 測定 | `scripts/stl-measure/*.py`（README 参照）、`scripts/import-*.py`、`scripts/analyze-arquitens-reference.py` | スクリプト内に原本パスが直書き。多くの原本はリポジトリにない |
| 支持材の数 | 生成物の `parts` からラベル「接続支柱」を数える（下の例） | |
| 画像 | `scripts/browser-ship-examples.cjs`、`scripts/browser-arquitens.cjs` | 比較画像の視点は固定されていない |

| 原本との局所照合（2026-11-10 追加） | `scripts/stl-check/`（README 参照）：支柱の柱状範囲の原本占有率、原本の連結成分のすき間、原本断面と作例断面の重ね合わせ画像 | `assets/source/cis-stl/*.stl.gz`（展開して渡す）。Python（numpy）と Playwright |

支持材の数え方（主担当が Bash で実行）：

```sh
node -e "const fs=require('fs'),z=require('zlib');for(const k of fs.readdirSync('data/examples')){const f='data/examples/'+k+'/design.json.gz';if(!fs.existsSync(f))continue;const j=JSON.parse(z.gunzipSync(fs.readFileSync(f)));const n=j.parts.filter(q=>/接続支柱/.test(q.label||'')).length;if(n)console.log(k,n,'/',j.parts.length)}"
```

## 自動化の状況

| 区分 | 内容 |
| --- | --- |
| 自動化済み | Core の計算・保存・Worker 世代管理の単体テスト、作例の計算値ダイジェスト、生成物マニフェストの整合、arquitens/cr90/sphyrna の一部寸法照合、ブラウザ操作スクリプト（手動起動） |
| 目視が必要 | 作例の全体シルエットと局所形状、支持材が原本にあるかの判断、継ぎ目と余計な外形の区別、タッチ操作の感触 |
| 未実装 | 汎用の STL 対 作例の形状比較（断面・空隙・ハウスドルフ距離など）、比較画像の固定視点撮影、`bridgeLooseStructures`（2026-12-25 に削除）の追加物を一覧・差分化する検査 |

## 今回（設定導入時）の実行結果

出力先：`/tmp/claude-0/…/scratchpad/verify-20261110T140235/`（セッション内の一時領域。リポジトリには含めない）。基準 `dbe9ff9`。

| コマンド | 結果 |
| --- | --- |
| `node --test tests/external-engine-enclosure.cjs tests/arquitens-model.cjs` | 15 件中 12 成功・**3 失敗**（arquitens-model：部品数 期待 94／実際 270、推進ポッド内機関が船体外、全長 325.6 ≠ 325）。変更前（main）からの失敗で、テストと生成物のどちらが仕様に合っているかは未判断 |
| `KS_FIGURES_KEYS=munificent,nebulonb node --test tests/example-figures-regression.cjs` | 6 件中 4 成功・**2 失敗**（munificent の MGLT 0 → 24.59 など、期待値ダイジェストが最新の core.js と不一致）。意図した変更か不具合かは未判断 |
| `node --test tests/structure-contact.cjs tests/corvette-stl-provenance.cjs tests/local-save-store.cjs tests/placement-worker-generations.cjs tests/design-save-identity.cjs tests/prepared-ship-cache.cjs` | 45 件すべて成功 |
| `node scripts/update-asset-manifest.cjs --check` | 成功 |
| `scripts/browser-root-placement.cjs`（CHROMIUM_PATH 指定） | ページ起動は成功、**スクリプトが失敗**：`[data-design-category="equipment"]` が現行 UI にない（分類が Structures / Propulsion / Weapons / Command and communications / User Parts に変わっている）。スクリプトの陳腐化 |
| 全テスト・全ブラウザスクリプト・作例の再生成 | 未実行（時間とスコープのため） |
