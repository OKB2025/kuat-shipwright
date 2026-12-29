# クレジットの整理と、地上車両の出典の追加（2026-12-26）

## ユーザーの指示

- 「クレジットに入れる形にして。」：Fractalsponge（Ansel Hsiao）の画像から作る地上車両の出典を載せる。作者の許可はユーザーが得ている（ユーザーの言葉「本人の許可は得てる」）。
- 「すでに使ってないもののクレジットは削除して」
- 「残したものは使ってない」（下の「決められなかったもの」を挙げて、もう使っていないものがあるか尋ねた答え）。2 回目の PR で全部外した。

場所はタイトル画面の「使用素材とライセンス」（`index.html` の `#licenseSources`、英語は `js/lang-en.js`）。計算・データ・模型は変えていない。

## 判断の基準

消すのは、その作品から作ったものがゲームに何も残っていないと、コードとデータで確かめられたものだけ。CC BY の表示を誤って消すほうが、余分に残すより悪いので、決められないものは残した。次を調べた。

- `data/reference.js`・`data/imperial2.js` の模型と、その `source`
- `data/textures.js` のテクスチャ（今の UV と、2026-10-21・2026-12-04 の版の UV から、どの区画が誰の模型のものかを求めた）
- `data/bgm_*.js`
- 同封の設計 35 件（`assets/source/examples/`）の部品・`credits`・`reference`。`docs/handoff-2026-11-20/refs/` の出典つきの設計、`assets/source/ship-example-blueprints/` の旧作例と、部品の形・大きさを数えて比べた
- `js/core.js`・`js/gfx.js`・`js/app.js` に残る寸法

## 消したもの

| 作品 | 作者 | ライセンス | 残っていない根拠 |
| --- | --- | --- | --- |
| [Star Wars: CR-90](https://sketchfab.com/3d-models/star-wars-cr-90-60e26a508ca84126b30f01461f60086e) | Daniel | CC BY 4.0 | 同封の設計に無い（`data/examples/manifest.json`）。旧作例の CR-90 も、消える前にユーザー提供の STL へ替わっていた（[old-example-builders-notes](old-example-builders-notes-2026-12-26.md) の cr90「this source replaces the previous model and its attribution」） |
| [Star Wars: Nebulon B Frigate](https://sketchfab.com/3d-models/star-wars-nebulon-b-frigate-1986f7b0dee647b3b2374eb80dbd1faf) | Daniel | CC BY 4.0 | 同封の設計に無い。組み立てコードは 2026-12-25 に削除。`js/core.js` に残るのは名前、乗員数、呼ばれない関数の中の艦内機関の大きさ（ゲームの式で決めた値で、模型には無い）だけ |
| [Star Wars: GR-75 Medium Transport](https://sketchfab.com/3d-models/star-wars-gr-75-medium-transport-071b158d02c044ee9b431aeb28b85b6a) | Daniel | CC BY 4.0 | 同上。残るのは名前と乗員数だけ |
| [Star Wars: Gozanti-Class Cruiser](https://sketchfab.com/3d-models/star-wars-gozanti-class-cruiser-6a587e545b1c48bea95480b49458ac63) | Daniel | CC BY 4.0 | 同上。残るのは名前、乗員数、呼ばれない関数の中の艦内機関の大きさ（ゲームの式で決めた値で、模型には無い）だけ |
| [Star Wars: Heraklon-class Transport](https://sketchfab.com/3d-models/star-wars-heraklon-class-transport-c1d686a791194ab680524094813cde17) | Daniel | CC BY 4.0 | 同上。残るのは名前だけ |
| [Star Wars: Republic Transport](https://sketchfab.com/3d-models/star-wars-republic-transport-f12eab9e4a7b47e4b3a2fe9c61d8b8e1) | Daniel | CC BY 4.0 | 同上。残るのは名前だけ |
| [クラシック名曲サウンドライブラリー](http://classical-sound.seesaa.net/)の録音と曲名 8 曲 | — | — | 2026-11-05 にユーザー提供の曲（Gemini で制作）へ差し替え済み（`js/app.js` の `SND_TRACKS` の前の注記、`docs/audio.md`）。今の `data/bgm_*.js` 11 個は、どれも 1 行目に「Gemini で制作（プレイヤー提供）」とある |

作品は残し、もう当てはまらない説明だけを消したもの：

| 作品 | 消した説明 | 根拠 |
| --- | --- | --- |
| Venator-Class（A308 Digital） | 船体断面・指揮塔、艦橋 | 旧作例と艦橋部品は廃止。`ven_bridge_*`・`ven_tower_*` は `REMOVED_MODEL_IDS` |
| Imperial-Class（Heataker） | 船体断面・段状甲板、艦橋・標的追跡ドーム・通信アンテナ・八連装砲塔 | `isdh_bridge`・`isdh_sensor_*`・`isdh_mast`・`isdh_turret` は `REMOVED_MODEL_IDS`。残る模型は `isdh_engine_main`・`isdh_engine_aux` |
| Imperial I-class（LarsH.） | 船体・段状甲板・指揮塔、通信マスト、旧設計とチュートリアル | `isd_mast` ほかは `REMOVED_MODEL_IDS` |
| Star Wars Imperial II（Daniel）の「追加素材」 | 八連装砲・砲座の抽出 | `isd2_octuple`・`isd2_casemate` は 2026-12-17 に削除（`data/imperial2.js`）。作品と作者は「機材搭載面の外観参考」に残る |
| Executor（Admiral_Forever）の「追加素材」 | 船体・機関・艦橋などの説明 | `exe_*` は削除済み。作品は 2 回目の PR で外した |

消した作品の題名・作者・リンク・ライセンスは、この文書の表に残す。`assets/source/ship-example-blueprints/` に旧作例の設計が記録として残っているため（ゲームは読まない）。

## 残したもの（使っているもの）

| 作品 | 使っている所 |
| --- | --- |
| Fractalsponge の設計ノート | 性能モデルの考え方（`js/core.js` の冒頭、`WEAPON_NOTES`） |
| Venator-Class（A308 Digital） | 機関の模型 `ven_outer/inner/upper/aux_*` 8 個とテクスチャ。同封のヴェネター級とタービン露出型エンジン |
| Imperial-Class（Heataker） | 機関の模型 `isdh_engine_main`・`_aux` とテクスチャ。同封のインペリアル I・II 級、テクター級、プロカーセイター級 |
| Imperial I-class（LarsH.） | 砲塔の塗装 `TURRET_PAINT_UV`（`js/gfx.js`）が読むテクスチャの位置は、LarsH. の模型だけが使っていた区画にある。`data/reference.js` の 1 行目には、旧 `isd_bridge`・`isd_sensor_*` の形状データも残る（読み込み時に 13 行目の新しい形で上書きされる） |
| CW- Providence "Invisible Hand"（lolqeeeeeeeeee） | 同封の `providence`・`invisible_hand` の設計ファイルの `credits` に明記 |
| 小型機 11 作品 | 同封の機体の外形部品が、同じ作品を `credits` に書いた 2026-11-27 の設計と、形も大きさも全部一致した：X-Wing 112/112、Z-95 59/59、TIE/ln 31/31、TIE/in 41/41、TIE/sa 100/100、BTL-B 98/98（BTL-A4 は 115/115）、Vulture 51/51、Hyena 58/58、V-wing 38/38、ARC-170 94/94、V-19 54/54 |
| Imperator Redux（Fractalsponge）・Imperial II（Daniel） | 装甲板と機材面の外観 |
| ユーザー提供の STL | オナガー級（`SUPERWEAPONS.sbeam`）、サブジュゲイター級（`SUPERWEAPONS.hion`）、マンデイター II 級（`HEAVY_LAUNCHER.cell`）、RZ-1 Aウイング（同封の機体。外形部品 66/66 が一致） |

## 決められず、ユーザーの言葉で外したもの（2 回目の PR）

1 回目は決められずに残した。ユーザーが「残したものは使ってない」と答えたので、全部外した。外す前に、今も使っている証拠（読み込まれる素材、そこから作ったデータの出所の記録）が無いかを調べ直した。

| 作品 | ライセンス | 調べた結果 |
| --- | --- | --- |
| [Star Wars - Executor Super Star Destroyer](https://sketchfab.com/3d-models/star-wars-executor-super-star-destroyer-df018bc2cecc4a5182fde06ddc9b1496)（Admiral_Forever） | CC BY 4.0 | 模型も作例も無い。`EXECUTOR_BLUEPRINT.interiorFrame`（`js/core.js`）に測った高さの数字が残るが、呼ばれない `executorDesign` だけが使う |
| [MC80 Home One](https://sketchfab.com/3d-models/star-wars-mc80-home-one-type-star-cruiser-9b5e5e5192f64a7faad93a3bfd2efaf2)・[MC80 Liberty](https://sketchfab.com/3d-models/star-wars-mc80-liberty-7cfe7d5cd8f44db9a0e6095b0f007472)（Daniel） | CC BY 4.0 | 作例は無い。呼ばれない `MONCAL_ENGINE_LAYOUTS` に、ノズルの大きさから決めた重みが残る |
| [MC75 Star Cruiser (Profundity)](https://www.thingiverse.com/thing:2806900)（Snickett、原作 Warb Null） | CC BY-NC | 同上 |
| MC30c（ユーザー提供の STL） | 表記なし | 同上 |
| [Dreadnaught-Class Heavy Cruiser](https://sketchfab.com/3d-models/star-wars-dreadnaught-class-heavy-cruiser-14e6ad1266104dec96541b17000925f2)（flannelandfilm） | CC BY 4.0 | 同封の設計はユーザーの R68 の設計。出典の欄は無い |
| [Munificent Class Star Frigate](https://sketchfab.com/3d-models/munificent-class-star-frigate-966265e37e61433b919ba640a12a33f5)（SomeGuyUsingBlender） | CC BY 4.0 | 同上。模型から切り出した砲 `munBow`・`munTwin` の形は、2026-12-17 にユーザーの R24 図面（`data/reference.js` の `source`、41・42 番）へ替わっている |
| [The Clone Wars Recusant (S3E2 style)](https://sketchfab.com/3d-models/star-wars-the-clone-wars-recusant-s3e2-style-c0abad60cab44d9197589a69e78fb6c5)（lolqeeeeeeeeee） | CC BY-NC 4.0 | 同上。砲 `recProw`・`recKeel` の形も R24 図面（43・44 番）へ替わっている。模型のファイル `assets/source/recusant-s3e2/`（ゲームは読まない）は、ユーザーの「マージして模型も消す」で **2026-12-26 に削除**した。今のレキューザント級は、公式の画像をもとにユーザーが作り直したもので、この模型とは関係がない。読んでいたのは `scripts/build-recusant-guns.py` だけで、もう流し直せない（作っていた砲は今は使われていない） |
| [Lucrehulk](https://sketchfab.com/3d-models/lucrehulk-8bb11e0ad31e4b23b1783e10242c5115)（Professor E12^2） | CC BY 4.0 | 同封の設計はユーザーの R68 の設計。出典の欄は無い |
| [The Clone Wars Providence](https://sketchfab.com/3d-models/star-wars-the-clone-wars-providence-8d27764a7d254fd7948557daf6d7ccdc)（lolqeeeeeeeeee） | CC BY-NC 4.0 | 今の設計が挙げるのは別の作品（CW- Providence、残した） |
| ユーザー提供のカットアウェイ図 | — | 使った記録は無い |

変えていないもの：`SEPARATIST_EXAMPLES`（`js/core.js`）は Munificent・Recusant・Providence・Lucrehulk の寸法と作者を持ち、設計画面の「作例」の欄に出る。砲 4 種の `evidence` の文も「提供モデル」のまま。どちらもクレジットの一覧ではなく、今回はコードを変えていない。CC BY-NC の作品が一覧から無くなったので、非営利に限る旨の文も外した。

## 足りないかもしれない表示（足していない）

- 録音の BGM（ユーザー提供、Gemini で制作）：音の設定の画面には書いてあるが、この一覧には無い。
- コルサントの地表（`data/coruscant.js`）：ユーザー提供、作者とライセンスの表記なし（[coruscant-texture.md](coruscant-texture.md)）。
- スーパーレーザーの寸法（`SUPERWEAPONS.slaser`）：ユーザー提供のデス・スターの STL。作者の表記なし（[deathstar-source-notes.md](deathstar-source-notes.md)）。
- 小型機の砲口の寸法：旧設計の `credits` に、FlyCasual（GitHub の Sandrem/FlyCasual）の模型を測ったとある（A-wing、TIE/D など）。
- R24 の砲塔（`KUAT_73_R24.json`）：ユーザー提供。元にした模型や写真の記録が無い。

## 追加したもの

`data-credit="ground-vehicles-fractalsponge"` の段。車両の設計はまだリポジトリに無いので、「車両モード用に配布する地上車両の設計」と書いた。サイトの画像と 3D モデルは含まない。

## 確認

- `node scripts/update-asset-manifest.cjs --check`：合格。
- 関係する試験 21 ファイル（i18n・英語表示・マニフェスト・読み込み量・BGM・設計の読み込み）：121 件中 107 件成功、14 件失敗。失敗は変更前（723bda3）と同じ 14 件。
- 画面の「使用素材とライセンス」と同じ手順（`js/i18n.js` と `js/lang-en.js`）を jsdom で動かした：日本語・英語とも 9 段、リンク 77 本。英語に日本語の文字は残らない。途中で言語を切り替えても同じ。
- 実際のブラウザの画面は未確認。この環境ではブラウザを入手できなかった。
- 期待値の変更：`scripts/browser-compact-design-ui.cjs` の段の数を 8 → 9（出典の段が 1 つ増えたため）。このスクリプトはブラウザが要るので動かしていない。

## 2026-12-30：プロヴィデンス級の作品を外し、Fractalsponge の設計の段を 1 つにまとめた

ユーザーの言葉：「ライセンスのこの辺は今は使ってない」「プロヴィデンス級が元の作品を参考にしていたのは過去のもう削除した方では？航空機も含めて」「最初に参考に作られたものは全て削除されてる。その後こっちがJSONで渡したものが今の作例」。

### 比べ方

今の作例（`data/examples/<key>/design.json.gz`）と、元の作品を測って組み立てていた最初の版（リモデルを受け取る前。小型機は `0cfc0027`、プロヴィデンス級は `bad3bcae` の 1 つ前）を比べた。外から見える部品（構造物と集光翼）のうち、種類、大きさ、断面と輪郭が同じ物を数えた。

| 作例 | 最初の版の外形部品 | 今も同じ物 | 残っている物 |
| --- | --- | --- | --- |
| X-Wing | 50 | 42 | 胴体、キャノピー、インテークなど（40 個は場所だけ動いた） |
| Z-95 | 21 | 18 | 胴体、主翼、カナード、インテーク、ナセル |
| TIE/ln | 8 | 0 | 集光翼 2 枚の輪郭の比と長さ 7.24 m だけ同じ |
| TIE/in | 9 | 0 | 集光翼 2 枚の輪郭の点が、10 点のうち 3 点同じ |
| TIE/sa | 13 | 7 | 操縦席と兵装のポッド、機関部の外殻など |
| BTL-B | 9 | 5 | 胴体、主翼、砲の基部 |
| Vulture | 12 | 12 | 全部 |
| Hyena | 13 | 13 | 全部 |
| V-wing | 14 | 13 | キャノピー以外の全部 |
| ARC-170 | 25 | 20 | 胴体、主翼、S フォイルなど |
| V-19 | 16 | 12 | 胴体、主翼、S フォイル、ナセル |
| プロヴィデンス級、インヴィジブル・ハンド | 74 | 0 | 無し |

- 小型機は、ユーザーのリモデルが最初の版の設計を開いて直した物なので、最初の版の部品が残った。TIE/ln の翼の輪郭は、最初の版の説明に「測ったモデルに沿う」とある（[old-example-builders-notes](old-example-builders-notes-2026-12-26.md)）。TIE/in は 2026-11-27 の設計の `credits` にも「Adapted collector planform and hardware」とある。11 作品とも残した。
- BTL-A4 は BTL-B の作品、TIE Avenger は TIE/in の作品を、それぞれの設計の `credits` が挙げている。

### 外した物

[CW- Providence "Invisible Hand" (not available)](https://sketchfab.com/3d-models/cw-providence-invisible-hand-not-available-c34a353f234e477f823e10ee831dae3a)（[lolqeeeeeeeeee](https://sketchfab.com/lolqeeeeeeeeee)、CC BY 4.0）。

- 最初の版の部品は 1 つも残っていない。ただし最初の版が測ったのは別の作品（The Clone Wars Providence、CC BY-NC 4.0。すでに外した）で、この作品の名前は、2026-12-24 に受け取った今の 2 隻のファイルと一緒に入った。
- その 2 隻のファイルの `credits` は、この作品を `reference` に挙げ、変更点を「Original new structure from hull proportions」（通常型）と書いている。部品を使ったとは書いていない。この作品のモデルは手元に無いので、今の 2 隻との形の比べはしていない（UNVERIFIED）。
- `docs/examples-reset-2026-12-05.md` の「同じモデルと作者は、`index.html` の使用素材の一覧に以前から載っている」は正しくない。`1d2e001e`（2026-12-24 12:27）の一覧には無い。
- 外した根拠はユーザーの言葉：「最初に参考に作られたものは全て削除されてる。その後こっちがJSONで渡したものが今の作例」「写真から作ってるので違うはず」（2026-12-30）。小型機の 11 作品は、数えた結果を見たうえで「小型機は残す」。
- `assets/source/examples/` の 2 隻の原本の `credits` は、受け取ったままにした。

### まとめた物

地上車両と艦、艦、民間船の 3 段を、`data-credit="ships-fractalsponge"` の 1 段にした。艦の名前と、Fractalsponge、Container Transport、Bulk Freighter へのリンクは全部残した。新しい艦を足す時は、「艦：」の文に名前を足す。1 行のままにする（試験が 1 行の中を探す）。

足していない候補：コルサントの地表の絵、スーパーレーザーの寸法（上の「足りないかもしれない表示」）。録音の BGM はユーザーが AI で作った曲、小型機の砲口は形をこちらで作った物なので、足さないと決まった。

期待値の変更：`tests/compellor-impellor-2026-12-28.cjs`、`tests/dominator-2026-12-28.cjs`、`tests/vindicator-enforcer-2026-12-27.cjs` は「…の作例も、作者の許可を得て」という 1 文を探していた。文が一覧になったので、1 つにまとめた段の中に艦の名前があるかを見る形にした（ネビュラ級とプロクラメイター級の試験と同じ形）。`scripts/browser-compact-design-ui.cjs` の段の数は 8 → 10（前の値は、段が 12 に増えた後も直っていなかった）。
