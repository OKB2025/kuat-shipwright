# 原本照合規則（STL・図面を基にした作例艦）

STL・図面・写真測定を基にした作例艦の形状、部品構成、接続・支持処理を変更するときの規則です。主担当はこの規則に沿って作業・証拠作成を行い、`reference-fidelity-reviewer` はこの規則で判定します。詳細な実行手順は [docs/claude-verification.md](docs/claude-verification.md) を参照。

## 1. 原本に基づいて原因を直す

- 「部品が浮いているので修正して」「接続エラーを消して」という指示は、原本にない支柱・棒・柱・板・台座を追加する許可ではない。
- まず原因を調べる：位置、回転、単位・縮尺、座標変換（軸の入れ替え・反転・原点）、親子関係（`host` / 親の削除・移動）、部品分割、再現漏れ（原本にあるのに測定から落ちた部位）、測定の最小体積による省略、表示処理（描画だけのずれ）、接触判定の許容差。
- 原因に対応する修正を選ぶ。例：位置ずれなら座標を直す、層の間のすき間なら原本の断面を測り直して層の範囲を正す、再現漏れなら原本にある部位を通常パーツで再現する。
- 棒・柱・板・台座を追加する、または形状を膨らませる（寸法拡大・空隙の埋め立て）場合は、**原本上の対応箇所**（座標・断面・画像で示す）か**明示的な許可**（ユーザー指示や仕様文書の該当箇所）が必要。
- 既に仕様上認められている支持材（例：仕様文書に根拠がある砲座・支持構造）は、その根拠を確認して扱う。根拠を確認せずに一括削除しない。根拠が見つからないものは「根拠不明」として記録し、個別に判断する。

## 2. 通常パーツで再現する

- **新しく作る大型艦には窓の部品を置かず、自動の窓を使う**（設計の `lights` を `off` にしない。ユーザー決定 2026-12-28「窓のパーツなど細いパーツはなくていい。窓はどうせ生成されるでしょ？」）。部品で作るのは、艦橋や操縦席の前の窓のように、無いと艦の顔が変わる物だけ（[docs/ship-windows-2026-12-28.md](docs/ship-windows-2026-12-28.md)）。
- 公式作例は、ユーザーが編集画面で扱える通常の編集可能パーツで組む。通常の編集可能パーツとは次の 2 つ。
  1. `Core.PARTS` に属し、`form` が `reference` や `mesh` でなく、`skinAsset` に依存しないもの。
  2. **カタログの装備部品**：`Core.EQUIPMENT` の項目で、編集画面の一覧から置けるもの。`equipmentId` と `skinAsset` を持ち、見た目と当たり判定に `form:"reference"` のモデル（`data/reference.js` の `REFERENCE_ASSETS`）を使う。ユーザー決定 2026-12-04「作例の規則自体を修正して」（インペリアル級の射撃管制装置 #670 を装備部品 `isdFireDirector` にしたことを受けて）。例：ISD-72x 複合センサドーム（`isdSensor`）、トラクタービーム管制装置（`isdTractorI`・`isdTractorII`）、射撃管制装置（`isdFireDirector`）、ISD・ヴェネターの機関（`isdMain`・`isdAux`・`isdhMain`・`isdhAux`・`venInner` など）。大型統合艦橋（`isdBridge`）は 2026-12-24 に廃止した（ユーザー「統合艦橋も廃止。」、[廃止の記録](docs/retire-integrated-bridge-2026-12-24.md)）。艦橋は構造物で組み、中を指揮区画にする。
- 装備部品の条件：
  - モデルは、原本（STL、またはユーザー提供のリモデル設計の部品）のうち**その装置に当たる部位だけ**から作る（作る道具：`scripts/build-isd-remodel-equipment.cjs`。射撃管制装置は、ユーザーのインペリアル級設計の #670 だけから作った）。艦全体や、その装置以外の部位をモデルに含めない。
  - 原本上の対応箇所（部位の座標・寸法）を記録し、作例ではその位置と大きさに置く。原本にない装置を装備部品として足さない。
  - 性能（体積・質量・面積・値段など）は、その装備の規則（`equipmentSpec` など）で決まる値を使う。モデルの形は、見た目・選択・干渉・被弾の当たり判定に使う。
  - ユーザーが一覧から置けない、作例専用のモデル部品は作らない。
- 例外（ユーザー決定 2026-11-24「そのまま入れて」）：ユーザーが編集画面で作ったリモデル設計をそのまま作例にするとき（当時の `craftRemodelDesign`。2026-12-25 に旧作例と一緒に削除、原本は `docs/handoff-2026-11-20/refs/`）、その設計にある `form:"mesh"` の部品（頂点編集・焼き込みで作られ、`imported` を持たず、STL の三角形を取り込んだものではない）はそのまま使ってよい。主担当が新しく作る作例の部品には使わない。
- 例外（ユーザー決定 2026-11-24「ヴェネターはこの作例を使って」、例外への追加の確認に「進めて」）：ユーザー提供のヴェネター級 1,137 m 設計（当時の `venatorRemodelDesign`、`VENATOR_REMODEL`。2026-12-25 に旧作例と一緒に削除、原本は `docs/handoff-2026-11-20/refs/`）の `form:"mesh"` の部品（127 個、`imported` なし）も同じ扱いでそのまま使う。機関 10 個の `skinAsset`（ven_*）はカタログの機関「タービン露出型エンジン」（`exposedTurbine`）の見た目で、通常の装備（上の 2 のカタログの装備部品）なのでこの例外の対象ではない。
- 原本 STL 全体をそのまま表示・読み込みして外観だけ一致させる方式に置き換えない。船体・構造物は、原本から寸法を測るだけで、三角形をゲームに入れない（`docs/cis-stl-rebuild.md`、`docs/executor-stl-rebuild.md` の方針）。原本の三角形を使ってよいのは、上の 2 のカタログの装備部品のモデルだけ。

## 3. 比較基準を作業開始時に固定する

作業開始時に次を確認して記録する（作業メモまたは PR 本文）：

| 項目 | 記録する内容 |
| --- | --- |
| 原本の所在 | リポジトリ内のパス、またはリポジトリ外（ユーザー提供）であること |
| ハッシュ | SHA-256（gzip の場合は展開後の値も）。マニフェストの `source_sha256` との一致 |
| 単位・縮尺 | 原本 1 単位あたりの m、縮尺の基準（例：全長） |
| 座標軸・向き | 原本軸からゲーム座標（艦尾 x=0 で艦首へ +x、最低点からの高さ y、右舷 +z）への写像と反転 |
| 比較規則 | 断面位置、許容差、比較する指標 |
| 許可済み差異 | 省略してよい細部、仕様で認めた支持材など。根拠つき |

- 原本や許容差を確認できない場合、都合のよい値を作らない。その項目は UNVERIFIED とし、必要な資料を挙げる。
- 現在の作例や生成物（`data/examples/*/design.json.gz`、`assets/source/ship-example-blueprints/`、`tests/helpers/*.json`）を、自動的に原本の代わりにしない。それらは「現在の実装」であり、比較の対象である。
- 候補側（変更後）で変わった原本、期待値、許容差、例外、検査コードはレビュー対象。仕様変更に伴う更新には、根拠と影響を記録する。

## 4. 最終形状まで確認する

- 生成直後の途中状態だけでなく、後処理（自動接続、支持材追加、`refitShipSystems`、`ensurePrimaryHull` など。`buildDesign` の `finish` にあった `bridgeLooseStructures` は 2026-12-25 に削除）を通った後の形状を確認する。
- Worker が読む準備済み設計（`data/examples/<key>/design.json.gz`）と、`buildDesign` による組み直し結果が一致しているか確認する。
- 保存・再読込（`Core.serialize` / `deserialize`、ブラウザの保存）後も形状が保たれるか確認する。

### 既知の後処理：`bridgeLooseStructures`

- 2026-12-25 追記：この関数は、旧作例の組み立てコードと一緒に削除した（作例はユーザーの設計をそのまま読むため、どこからも呼ばれていなかった）。以下は当時の記録。同じ働きの後処理を新しく作らない規則は変わらない。
- 現行コード：`js/core.js` の `function bridgeLooseStructures(ship)`。`buildDesign` の `finish` の最後（`ensurePrimaryHull(out)` の直後）から、すべての作例に対して呼ばれる。
- 動作：形どうしで接地していない構造物ごとに、真下（吊り下げなら真上）の接地済み構造物または船体まで、`form:'box'`、ラベル「…の接続支柱」の `struct` を `placePart` で追加する。
- 根拠文書：`docs/structure-contact-v24.md`。原本上の対応箇所は示されていない。
- 2026-11-10 時点（`dbe9ff9`）の生成物での支柱数：executor 26、munificent 4、lucrehulk 3、lh3210 3、nebulonb 2、recusant 2、recusantDn 2、mc80home 1。文書の表とは nebulonb・recusant が一致しない。
- これらの支柱は、原本にない追加物である可能性が高い。後続作業で、浮いた原因（層の間のすき間の測定、座標、省略された部位）を調べ、原因に対応して直す。
- 2026-11-10：ミュニフィセントの 4 本は、`buildMeasuredSolids` の測定行の間引き（`fairRows`）で構造物の端の断面が失われたことが原因と確認した（#306・#307・#309 は原本の連結成分・断面で、#308 は端の範囲の回復で確認）。端の行をまとめる修正で 0 本になった。ただし referenceShape・physicalValidity は全体シルエット・全部品の原本比較・保存後の確認が残っており UNVERIFIED（`docs/dev-status-2026-11.md` §2.1）。

## 5. 全体と局所を確認する

- 全体シルエット（側面・平面・正面）に加え、変更部位の拡大画像、必要な断面・空隙の比較、部品の追加・削除・変形の差分（ID、`k`、`form`、`c`、`s`、ラベル）を確認する。
- 平均一致度や全体の重なり率だけで合格にしない。局所で原本にない形が増えていないかを見る。
- 正しく分割された通常パーツ同士の内部境界（継ぎ目）を、余計な外形と取り違えない。外形の比較は外側の表面で行う。

## 6. 物理値への影響を確認する

- 追加・削除・変形による質量、体積、強度、加速度、熱容量、価格などの変化を `Core.computeStats` の前後比較で確認する（`tests/example-figures-regression.cjs`、`scripts/capture-example-figures.cjs`）。
- 接続エラーや `groundingStats` の警告が消えたことだけで修正完了としない。
- 物理値が変わったら `physics-reviewer` にも確認を依頼する。

## 7. 判定（4 項目）

各項目を PASS / FAIL / UNVERIFIED で判定する。

| 項目 | 内容 |
| --- | --- |
| partConstraints | 通常の編集可能パーツ（§2 の 1・2）だけで再現しているか。部品制約（種類、`form`、寸法上限、親子関係）を満たすか |
| referenceShape | 原本形状と許可済み差異に適合するか。原本にない追加・膨張・埋め立てがないか |
| physicalValidity | 修正後の接地・接続の扱いと、物理値の変化が妥当か |
| evidenceValidity | 正しい原本（ハッシュ一致）、正しい対象版（コミット）、正しい規則、実際の実行結果で検証されているか |

- 原本や計測結果が足りない場合は該当項目を UNVERIFIED とし、必要な資料・測定を具体的に示す。
- 設定導入の完了と、個別作例の形状検証の完了は別のもの。原本不足は個別作例の判定を UNVERIFIED にするが、他の作業を止める理由にはならない。

## 8. 原本の所在（2026-11-10 時点）

リポジトリ内にある原本（SHA-256）：

| ファイル | SHA-256 | 対応する作例・用途 |
| --- | --- | --- |
| `assets/source/arquitens.stl` | `e0c6b655…f108`（`arquitens-manifest.json` と一致） | アークイテンス級 |
| `assets/source/arquitens_turret.stl` | `60dc892a…06aa` | アークイテンス級の砲塔 |
| `assets/source/sphyrna-hull.stl` | `51721654…6a25`（`sphyrna-hull-manifest.json` と一致） | ハンマーヘッド級（スフィルナ改装） |
| `assets/source/cr90/cr90-corvette-standard.stl.gz` | 展開後 `a9f7b02f…a5ad`（`cr90/hull-manifest.json` と一致） | CR90 |
| `assets/source/corvette-weapons/*.STL` | 各ファイル（`cr90/hull-manifest.json` 参照） | CR90・ハンマーヘッドの武装 |

注：`corvette-weapons/6-HammerheadClassCorvette-2.STL` は `sphyrna-hull.stl` と同一ハッシュ。

2026-11-10 にユーザーから受け取った原本：

| ファイル | SHA-256（展開後） | 対応する作例 |
| --- | --- | --- |
| `assets/source/cis-stl/Recusant.stl.gz` | `63c28bfa515c465a63fda41cfbc522276304ae5faf8b89cfe90608dc9e726d8f`（`cis-stl/manifest.json`） | レキューザント級・弩級 |
| `assets/source/cis-stl/CIS_Munificent_D.stl.gz` | `2e56f66a02697db0b4a6b044c6dfb7055b46fb16c627fe7806d18b980367a1f3` | ミュニフィセント級 |
| `assets/source/cis-stl/Lucre_Combined_HD.stl.gz` | `75c286e6d727a5c5d2de924622d481c7b8f2993285eed206d93c42885f89b1df` | ルクレハルク級・LH-3210 |
| エグゼクター（7 分割、リポジトリ外） | `docs/dev-status-2026-11.md` §4 | エグゼクター級。3D 印刷用の分割部品で、各部品が別の座標（mm）。組み立ての位置合わせが必要 |

以前の測定に使ったファイルのハッシュは記録がないため、同一ファイルかは未確認（外接箱は作例と 1% 以内で一致）。照合ツールは `scripts/stl-check/`。

リポジトリにない原本（文書・スクリプトに名前だけある）：`Executor_Complete.stl`、`Recusant.stl`、`CIS_Munificent_D.stl`、`Invisible_Hand.stl`、`Lucre_Combined_HD.stl`、`Acclamator.stl`、`MC30CFrigate.STL`、`MandatorIIClassDreadnaught.STL`、`onager_fixed.stl`、`Malevolence.stl` など。CIS 3 隻の原本は上の表のとおり受け取った。エグゼクターは分割原本の組み立てが済むまで UNVERIFIED。測定値は `js/core.js` に埋め込まれたデータブロックと `scripts/stl-measure/` の手順だけが残っている。nebulonb と mc80home は、STL を基にしたという記録自体を `docs/` で確認できていない（参照資料の種類から未確認）。
