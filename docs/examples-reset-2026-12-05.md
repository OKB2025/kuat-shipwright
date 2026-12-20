# 作例の破棄と、JSON での受け取り（2026-12-05）

## 経緯

- ユーザー（2026-12-05）：「作例自体を一度破棄する。全て作り直す」
- 続けて：「作例は再生成しない。全て空にする。こっちからJSONで渡す」

これを受けて、作例を **0 隻** にした。組み立て直し（再生成）はしない。新しい作例は、ユーザーが設計画面で作った設計を JSON で受け取り、そのまま読み込む。

## 消したもの

| 場所 | 内容 |
| --- | --- |
| `data/examples/<key>/` | 53 隻分（design.json.gz・prepared.json.gz・combat.json）をすべて削除。`manifest.json` は `"ships":{}` |
| `data/fleet.js` | 性能表 `YardFleetData` の `designs` と `blueprints` を空に |
| `data/user-examples.js` | `USER_EXAMPLES` を空に |
| `js/core.js` | `USER_EXAMPLE_KEYS` を `[]` に。`SHIP_EXAMPLES`・`EXAMPLE_COMPLEMENTS`・`EXAMPLE_RAW_BUILDERS`・`DESIGNS`・`DREADNOUGHT_EXAMPLES` を読み込みの最後で空にし、そのあとユーザーの作例（`USER_EXAMPLE_META`）だけを登録する。`buildDesign(key)` はユーザーの設計だけを返し、それ以外は「設計見本が見つかりません」。生成される `CRAFT_PRICE_CATALOG`（航空機の設計図の値段）は 0 件 |
| `index.html`・`js/app.js` | 「ヴェネター配置見本を開く」ボタンを削除。下書きのない起動と「新しい船体」は、作例ではなく白紙の船体（`openBlankDesign`）を開く。作例の一覧は `SHIP_EXAMPLES` からだけ作る（内蔵のヴェネター・インペリアル I 級・エグゼクター級も消えた）。作例が 0 隻のときは「配置見本はまだありません。」と出す |

削除した 53 隻：acclamator arquitens bc carrier cr90 craft_arc170 craft_awing craft_btlb craft_bwing craft_hyena craft_tie_avenger craft_tie_d craft_tie_in craft_tie_ln craft_tie_sa craft_tri craft_uwing craft_v19 craft_vulture craft_vwing craft_xwing craft_ywing craft_z95 deathstar destroyer dreadnaught executor frigate gozanti gr75 hammerhead heavy heraklon imperial imperial2 lh3210 lucrehulk mandator2 mc30c mc75 mc80home mc80liberty munificent nebulonb onager providence providenceDn recusant recusantDn reptransport sample subjugator venator

## 残したもの

- `SHIP_EXAMPLES`・`DREADNOUGHT_EXAMPLES`・`referenceDesign` などの組み立て関数のコード。作例はもう作らないが、その中に設計画面の部品の定義（模型付きの砲塔・センサーなどの `FITS`・`REFERENCE_ASSETS`）が書かれているため、切り分けるまで残す。切り分けたあとで削除する。
- `assets/source/user-examples-2026-12-02/`（2026-12-02 に受け取った設計）。記録として残す。もう作例ではない。`tests/user-examples-2026-12-02.cjs` が読む。（2026-12-08 追記：ユーザー指示「旧作例は残さないで」で、この一式とその試験を削除した。[user-dreadnought-tests-2026-12-08.md](user-dreadnought-tests-2026-12-08.md)）
- `assets/source/` の STL などの原本。

### 追記：ヴェネター級の艦橋部品も廃止（同日）

ユーザー「ヴェネターの艦橋パーツも使ってないので破棄して」。分散式艦橋航空・分散式艦橋航行を部品一覧から外した。保存済みの設計では同じ位置・大きさの直方体になる。詳しくは [command-equipment-v24.md](command-equipment-v24.md) の追記。

## 作例が来るまで使えない機能

どれもエラーにはならない（ブラウザで確認：`/tmp/ks-verify/20261205-empty-examples/`）。

- 公試の標的（既定の CR-90）と、随伴機の既定（作例の航空機）：案内を出して止まる。
- 任務（初めから）：開始時の艦隊が空の編成画面になり、「作例がまだ無いため、開始時の艦隊は空です。保存した設計から艦を加えてください」と出る。保存した設計を加えれば始められる。
- 艦隊戦チュートリアル：押せるが、「作例の艦を準備できません」と出て戻る。
- パトロールの敵・随伴の候補（`YardFleetData` にある艦から選ぶ）：候補が 0。
- 艦隊戦の観閲（review）：インペリアル I 級を足さず、現在の設計だけ。
- 航空機の値段と性能：設計図の値段表が 0 件なので、組み込みの 22 機種はすべて推定値（`estimated-table-runtime-v2`）になる。22 機種とも推定の性能を作れることを確認した（`/tmp/ks-verify/20261205-empty-examples/craft-estimates.json`）。値段は変わる：X ウィング 150,000 → 97,094、TIE/ln 60,000 → 56,359 クレジットなど（2026-12-03 に合わせた値段は、作例の設計図から計算していたため）。
- 旧版で作例から作った保存データ（下書き・任務）は開ける。詳しくは下の「旧版の保存データ」。

## 旧版の保存データ

作例を空にする前の版（3c75f765）で作った保存データを、空にした版（bad3bcae）で開いた。ブラウザで確認：`/tmp/ks-verify/20261205-upgrade/run1/`（`result.json` は `DONE`、ページのエラー 0 件）。

- 手順：旧版で CR-90 の作例を下書きに開き、任務を始めて保存する。同じブラウザのデータのまま、新しい版を開く。
- 下書き：作例の CR-90 から作った下書き（部品 71 個）はそのまま開き、性能も計算される。下書きが持つ作例の名前（`cr90`）は残るが、作例の一覧にはもう無いので、作例として開き直すことはできない。
- 任務：タイトルの「続きから」が使え、「銀河帝国艦隊 · 銀河内戦 · 第1日 00:00 · 30 隻」で再開した。編成画面にも 30 隻が並ぶ。艦は保存データに入っているため、作例が無くても消えない。
- 作例の名前で艦を探す所（性能表 `YardFleetData` の行）は見つからず、コンソールに警告が出るだけで、エラーやトーストは出なかった。
- 部品の整理（[parts-consolidation-2026-12-05.md](parts-consolidation-2026-12-05.md)）のあとは、旧版の部品（補助反応炉・反応物供給設備など）を持つ保存データを開くと、読み込みで置き換え、何を置き換えたかをトーストで知らせる。

## 作例の受け取り手順

1. ユーザーが設計画面で保存した設計ファイル（`"format":"starship-yard"`、`parts` の配列を持つ JSON）を受け取る。
2. `node scripts/build-user-examples.cjs --add <key> <ファイル.json>`：中身を変えずに gzip にして `assets/source/examples/<key>.json.gz` に置き、`assets/source/examples/manifest.json` にハッシュ（`gzip_sha256`・`source_sha256`・`source_bytes`）を登録する。キーは英小文字・数字・`_`（ファイル名を小文字にしたもの）。
3. `node scripts/build-user-examples.cjs` で `data/user-examples.js` を書く。
4. `node scripts/refresh-examples.cjs --keys <key,...>` で `data/examples/<key>/` と `data/fleet.js` を作る。
   - 一覧に出す内容（名前・陣営・全長・艦種・航空機かどうか）は、設計ファイルそのものから取り、`data/fleet.js` の `blueprints[key].listing` と `data/examples/manifest.json` に入る。タイトル画面の作例一覧はこれを読む。
   - 艦（航空機でない設計）は性能表 `designs` にも行ができる。最初の行の名前と陣営は設計ファイルから取る（陣営が無い・「全陣営」の艦は銀河帝国）。
   - 航空機は設計ファイルだけで、性能表の行は作らない。陣営の無い航空機は一覧で「全陣営」に並ぶ。
5. 最後に `node scripts/update-asset-manifest.cjs`。
6. 次の `--check` をすべて通す：`build-user-examples`・`example-files`・`update-asset-manifest`。
7. 公試の標的・任務・パトロールなど、作例のキーを名前で持っている所を、新しいキーに合わせる。

**2026-12-20 の変更**（ユーザー「何故ただの設計なのにコアに取り込む必要がある？」「同封する設計というだけの話でそれ以上のものではないはずだけど、開発時点の数値決めとして基準に使うことはあれど」）：作例は同封する設計で、それ以上のものではない。

- `js/core.js` の `USER_EXAMPLE_KEYS`・`USER_EXAMPLE_META`・`isUserExample`・`userExampleRow`・`userExampleDesign` と、作例を `SHIP_EXAMPLES`・`DESIGNS` に登録する処理を削除した。Core は作例の一覧も中身も持たない。`Core.exampleSourceKeys()` は、ツールと試験が読み込んだ `USER_EXAMPLES` のキーを返すだけ。
- 以前の手順 3（Core にキーと表示内容を書く）と、航空機の `craft_<機種>` という名前の決まりは無くなった。
- 航空機の値段表（`CRAFT_PRICE_CATALOG`、`scripts/update-craft-costs.cjs`）と、戦略マップの機種表は、まだ作例の名前から作る仕組みのまま。中身は空で、今回は触っていない（別の作業）。→ 2026-12-20 #163 で値段表を廃止した（[craft-systems.md](craft-systems.md)）。
- 同じ日に、ユーザーが渡した航空機 18 機（`KUAT_18_Aircraft_R5.zip`）をこの手順で受け取った。
- 同じ日、ユーザー「設計ファイルの陣営も設定して進めて」：18 機の設計ファイルには陣営の項目が無かったため、設計画面が保存する位置（`"shipClass"` の直後）に `"faction"` だけを足したファイルを受け取り直した（他の内容は 1 バイトも変えていない。受け取ったファイル自体は手元にそのまま残す）。割り当ては次のとおり。
  - 銀河帝国：TIE/ln、TIE/in、TIE/sa、TIE/D、TIE Avenger Prototype
  - 反乱同盟：T-65B Xウイング、BTL-A4 Y-wing（反乱同盟仕様）、RZ-1 Aウィング、A/SF-01 Bウイング、UT-60D Uウイング
  - 銀河共和国：ARC-170、BTL-B Y-wing、クローン Z-95、V-19 トレント、アルファ3 ニンバス級 Vウイング
  - 独立星系連合：ヴァルチャー級、ドロイド・トライファイター、ハイエナ級
  - 設計の陣営は 1 つだけなので、複数の勢力が使った機体（Vウイング・Yウイングなど）は、設計名と主な運用者で決めた。
- 同じ日、ユーザー「英語名を標準にして、続けて」：作例の名前（設計ファイルの最上位の `"name"`）が日本語と英語で混ざっていたため、全部を英語名にそろえた。名前以外は 1 バイトも変えていない。名前が日本語だった 13 件は次のとおり（元の名前 → 新しい名前）。
  - A/SF-01 Bウイング（エンドア仕様） → A/SF-01 B-wing (Endor)
  - RZ-1 Aウィング → RZ-1 A-wing
  - クローン Z-95 ヘッドハンター → Clone Z-95 Headhunter
  - ドロイド・トライファイター（独立星系連合） → Droid Tri-Fighter (CIS)
  - ハイエナ級ドロイド爆撃機 → Hyena-class Droid Bomber
  - TIE/in インターセプター → TIE/in Interceptor
  - TIE/ln 制宙戦闘機 → TIE/ln Space Superiority Fighter
  - UT-60D Uウイング・スターファイター／支援艇 → UT-60D U-wing Starfighter/Support Craft
  - V-19 トレント迎撃戦闘機 → V-19 Torrent Starfighter
  - アルファ3 ニンバス級 Vウイング → Alpha-3 Nimbus-class V-wing
  - ヴァルチャー級ドロイド・スターファイター → Vulture-class Droid Starfighter
  - T-65B Xウイング → T-65B X-wing
  - ドレッドノート級 → Dreadnought-class
  - 部品の名前（構造物のまとまりなど）は日本語のまま。

**試験（2026-12-05）**：2026-12-02 の設計の 1 つ（ゴザンティ級）を、受け取ったファイルの代わりにして、別のチェックアウト（`/tmp/ks-verify/20261205-intake-dryrun/tree`）で 1〜7 を通した。

- 結果：性能表の行（陣営 empire、艦種コルベット、質量・値段あり）、`data/examples/gozanti/` の 3 ファイル、4 つの `--check` すべて通過。
- 保存された設計と、ユーザーのファイルの比較：部品 56・装備 2 の種類・位置・大きさ・名前・向きが完全に一致した。違いは、読み込み時に付く `partRoleVersion` だけ。
- 航空機の受け取りは、まだ試していない。

## 最初の作例（2026-12-11）

ドレッドノート級（キー `dreadnaught`、帝国と共和国）。手順 1〜7 で受け取った。経緯と、同時に変えた計算（内部装置の要員、ハイパードライブのクラス）は [dreadnought-example-2026-12-11.md](dreadnought-example-2026-12-11.md)。

## テストへの影響

作例のキー（`cr90`・`imperial` など）や `YardFleetData` を使うテストは、作例が来るまで失敗する。失敗は作例が 0 隻であることによるもので、テストは飛ばさず、そのまま記録する（記録は PR #139 の説明と `/tmp/ks-verify/20261205-empty-examples/` の全テストの結果）。

作例を空にした木（bad3bcae）で、ブラウザ以外の 649 本のうち 303 本が失敗した。失敗した 303 本を、作例を空にする前（3c75f765）でもう一度流して分けた（`/tmp/ks-verify/20261205-empty-examples/classification.json`、分け方は同じ所の `classify.cjs`）：

| 分類 | 本数 | 内容 |
| --- | --- | --- |
| 前から失敗 | 178 | 3c75f765 でも失敗していた |
| 作例が無い（エラー文で判定） | 104 | 「設計見本が見つかりません」、`YardFleetData`・`SHIP_EXAMPLES`・`data/examples` の読み込みなど |
| その他（手で確認） | 21 | 21 本とも作例が無いことによる：`data/examples/<key>` のファイルが無い、`YardFleetData` の行を `undefined` として JSON で読む、空にした `SHIP_EXAMPLES` の組み立て、空にした小型機の値段表、作例の無い `example-files` |

作例が無いことで新しく失敗したのは 125 本（104 + 21）で、ほかの原因の新しい失敗は無かった。
