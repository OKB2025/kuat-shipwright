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
| `js/core.js` | `USER_EXAMPLE_KEYS` を `[]` に。`SHIP_EXAMPLES`・`EXAMPLE_COMPLEMENTS`・`EXAMPLE_RAW_BUILDERS`・`DESIGNS` を読み込みの最後で空にする。`buildDesign(key)` はユーザーの設計だけを返し、それ以外は「設計見本が見つかりません」。生成される `CRAFT_PRICE_CATALOG`（航空機の設計図の値段）は 0 件 |
| `index.html`・`js/app.js` | 「ヴェネター配置見本を開く」ボタンを削除。下書きのない起動と「新しい船体」は、作例ではなく白紙の船体（`openBlankDesign`）を開く。作例の一覧は `SHIP_EXAMPLES` からだけ作る（内蔵のヴェネター・インペリアル I 級・エグゼクター級も消えた）。作例が 0 隻のときは「配置見本はまだありません。」と出す |

削除した 53 隻：acclamator arquitens bc carrier cr90 craft_arc170 craft_awing craft_btlb craft_bwing craft_hyena craft_tie_avenger craft_tie_d craft_tie_in craft_tie_ln craft_tie_sa craft_tri craft_uwing craft_v19 craft_vulture craft_vwing craft_xwing craft_ywing craft_z95 deathstar destroyer dreadnaught executor frigate gozanti gr75 hammerhead heavy heraklon imperial imperial2 lh3210 lucrehulk mandator2 mc30c mc75 mc80home mc80liberty munificent nebulonb onager providence providenceDn recusant recusantDn reptransport sample subjugator venator

## 残したもの

- `SHIP_EXAMPLES`・`DREADNOUGHT_EXAMPLES`・`referenceDesign` などの組み立て関数のコード。作例はもう作らないが、その中に設計画面の部品の定義（模型付きの砲塔・センサーなどの `FITS`・`REFERENCE_ASSETS`）が書かれているため、切り分けるまで残す。切り分けたあとで削除する。
- `assets/source/user-examples-2026-12-02/`（2026-12-02 に受け取った設計）。記録として残す。もう作例ではない。`tests/user-examples-2026-12-02.cjs` が読む。
- `assets/source/` の STL などの原本。

### 追記：ヴェネター級の艦橋部品も廃止（同日）

ユーザー「ヴェネターの艦橋パーツも使ってないので破棄して」。分散式艦橋航空・分散式艦橋航行を部品一覧から外した。保存済みの設計では同じ位置・大きさの直方体になる。詳しくは [command-equipment-v24.md](command-equipment-v24.md) の追記。

## 作例が来るまで使えない機能

画面はエラーにならず、案内を出して止まる。

- 公試の標的（既定の CR-90）と、随伴機の既定（作例の航空機）。
- 任務（初めから）：必要な作例がないと始まらない。
- パトロールの敵・随伴の候補（`YardFleetData` にある艦から選ぶ）：候補が 0。
- 艦隊戦の観閲（review）：インペリアル I 級を足さず、現在の設計だけ。
- 航空機の値段：設計図の値段表が 0 件なので、推定値になる。

## 作例の受け取り手順

1. ユーザーが設計画面で保存した設計ファイル（`"format":"starship-yard"`、`parts` の配列を持つ JSON）を受け取る。
2. gzip にして `assets/source/examples/<key>.json.gz` に置く。内容は一切変えない。
3. `assets/source/examples/manifest.json` の `designs` に登録する：
   `"<key>": {"file": "assets/source/examples/<key>.json.gz", "gzip_sha256": "…", "source_sha256": "…", "source_bytes": …}`
   （`source_*` は展開した JSON の SHA-256 とバイト数）
4. `js/core.js` の `USER_EXAMPLE_KEYS` に `<key>` を足す。
5. 作例の名前・陣営・艦種・役割・航空機かどうかを登録する（今は `SHIP_EXAMPLES` が空なので、受け取るときに登録先を決める）。
6. `node scripts/build-user-examples.cjs` で `data/user-examples.js` を書き、`--check` で確かめる。
7. `node scripts/refresh-examples.cjs --keys <key,...>` で `data/examples/<key>/` と `data/fleet.js` を作り、`node scripts/update-craft-costs.cjs`・`node scripts/update-asset-manifest.cjs` を続けて、それぞれ `--check` を通す。
8. 公試の標的・任務・パトロールなど、作例のキーを名前で持っている所を、新しいキーに合わせる。

## テストへの影響

作例のキー（`cr90`・`imperial` など）や `YardFleetData` を使うテストは、作例が来るまで失敗する。失敗は作例が 0 隻であることによるもので、テストは飛ばさず、そのまま記録する（記録は PR #139 の説明と `/tmp/ks-verify/20261205-empty-examples/` の全テストの結果）。
