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

- `SHIP_EXAMPLES`・`DREADNOUGHT_EXAMPLES`・`referenceDesign` などの組み立て関数のコード。作例はもう作らないが、その中に設計画面の部品の定義（模型付きの砲塔・センサーなどの `FITS`・`REFERENCE_ASSETS`）が書かれているため、切り分けるまで残す。切り分けたあとで削除する。（2026-12-25 追記：組み立てコードを削除した。部品・兵装・模型の表は変わらない。空の表と、テストやスクリプトが使う関数は残した。[unused-heat-links-and-old-builders-2026-12-26.md](unused-heat-links-and-old-builders-2026-12-26.md)）
- `assets/source/user-examples-2026-12-02/`（2026-12-02 に受け取った設計）。記録として残す。もう作例ではない。`tests/user-examples-2026-12-02.cjs` が読む。（2026-12-08 追記：ユーザー指示「旧作例は残さないで」で、この一式とその試験を削除した。[user-dreadnought-tests-2026-12-08.md](user-dreadnought-tests-2026-12-08.md)）
- `assets/source/` の STL などの原本。

### 追記：ヴェネター級の艦橋部品も廃止（同日）

ユーザー「ヴェネターの艦橋パーツも使ってないので破棄して」。分散式艦橋航空・分散式艦橋航行を部品一覧から外した。保存済みの設計では同じ位置・大きさの直方体になる。詳しくは [command-equipment-v24.md](command-equipment-v24.md) の追記。

## 作例が来るまで使えない機能

（2026-12-05 の記録。2026-12-24 の時点で、艦艇 14 隻と航空機 18 機を同封している。公試の標的 CR-90 と反乱同盟の艦は、まだ無い。）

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

## 艦艇 14 隻への差し替え（2026-12-24、#209）

ユーザーが渡した `KUAT_Fleet_R69.zip` と `Procursator_R72.json`。指示の原文：「作例はこれを使って、統合艦橋も廃止。」「プロカセイターはこっちに」「違いは艦橋周り」。それまで同封していた艦艇 8 隻（同じ日より前に受け取った `KUAT_Fleet_R37.zip` の設計）は、同じキーの新しい設計に差し替えた。航空機 18 機は変わらない。統合艦橋の廃止は [retire-integrated-bridge-2026-12-24.md](retire-integrated-bridge-2026-12-24.md)。

| キー | 受け取ったファイル | 元の名前 | 一覧の名前 | |
| --- | --- | --- | --- | --- |
| `imperial` | Imperial_I_R68.json | インペリアルI級スター・デストロイヤー R68 | Imperial I-class Star Destroyer | 差し替え |
| `imperial2` | Imperial_II_R68.json | インペリアルII級スター・デストロイヤー R68 | Imperial II-class Star Destroyer | 差し替え |
| `tector` | Tector_R68.json | テクター級スター・デストロイヤー R68 | Tector-class Star Destroyer | 新しい艦 |
| `dreadnaught` | Dreadnaught_TIE-LN_R68.json | ドレッドノート級重巡洋艦・TIE/ln搭載型 R68 | Dreadnought-class Heavy Cruiser (TIE/ln) | 差し替え |
| `dreadnaught_vwing` | Dreadnaught_V-wing_R68.json | ドレッドノート級重巡洋艦・Vウイング搭載型 R68 | Dreadnought-class Heavy Cruiser (V-wing) | 差し替え |
| `venator` | Venator_R68.json | ヴェネター級スター・デストロイヤー R68 | Venator-class Star Destroyer | 差し替え |
| `victory` | Victory_R69.json | ヴィクトリー級スター・デストロイヤー R69 | Victory-class Star Destroyer | 新しい艦 |
| `procursator` | Procursator_R72.json（別に受け取ったもの） | プロカセイター級スター・デストロイヤー R72 | Procursator-class Star Destroyer | 新しい艦 |
| `allegiance` | Allegiance_R69.json | アレジャンス級スター・デストロイヤー R69 | Allegiance-class Star Destroyer | 新しい艦 |
| `lucrehulk` | Lucrehulk_R68.json | ルクレハルク級ドロイド司令船 R68 | Lucrehulk-class Droid Control Ship | 差し替え |
| `munificent` | Munificent_R68.json | ミュニファセント級スター・フリゲート R68 | Munificent-class Star Frigate | 差し替え |
| `recusant` | Recusant_R68.json | レキューザント級軽駆逐艦 R68 | Recusant-class Light Destroyer | 差し替え |
| `providence` | Providence_Carrier_R68.json | プロヴィデンス級キャリアー／デストロイヤー（通常型） R68 | Providence-class Carrier/Destroyer | 新しい艦 |
| `invisible_hand` | Invisible_Hand_Dreadnought_R68.json | プロヴィデンス級ドレッドノート《インヴィジブル・ハンド》 R68 | Providence-class Dreadnought (Invisible Hand) | 新しい艦 |

### 受け取ったファイルから変えたところ

形と部品は受け取ったまま。変えたのは次の項目だけで、どれも以前に同封の艦についてユーザーが決めたこと。

- **名前**：英語名（ユーザー 2026-12-20「英語名を標準にして」）。想定搭載の TIE/ln の名前も英語にした。
- **装甲**：船体・主要な雛壇・艦橋だけに持たせ、それ以外の構造物からは外した（ユーザー 2026-12-24 #208）。等級の決まっている艦は、外殻・仕切り・集中防御・反応炉の壁に等分した。Procursator・Providence・Invisible Hand の装甲の厚さと密度は、ファイルに入っていた値のまま。Allegiance もファイルの値のままだったが、2026-12-25 に主要な段 62 個だけを船体上面の装甲と同じレベルにした（ユーザー「船体上面の装甲と同レベル」）。複合装甲の効率は 14 隻とも 247（Dreadnaught 2 種は半分の 123.5）。装甲を付ける面が減っても Imperial I が 2,300 G・60 MGLT になるように決め直した値。詳しい値は [compressed-armor-2026-12-21.md](compressed-armor-2026-12-21.md)。
- **外殻そのものを装甲に**（#211）：Munificent・Recusant の外殻の板と、Providence・Invisible Hand の発進口の斜めの装甲。
- **燃料**：全力運転 1 時間ぶん（Dreadnaught 2 種は 3.2 時間）になるよう、貯蔵庫の圧縮率だけを変えた。
- **分離主義系の船体の構造物**：艦全体の区画割に従うようにした（受け取ったファイルでは「空き区画」。ユーザー「区画分けは基本的に船体で」）。
- **Munificent**：艦首の白い隔壁（部品 8232）を外した（以前のユーザーの指示）。
- **Dreadnaught 2 種**：機関 6 基を旧式機関にした（以前のユーザーの指示）。
- **Dreadnaught 2 種の格納区画**（2026-12-25、ユーザー「直す」）：格納区画が昇降口のある甲板に届いておらず、甲板で待機している 4 機が出ると次の機体が上がってこなかった。甲板を囲む構造物 111 を「全体の区画割に従う」にし、艦尾から 329〜342.8 m の細い貯蔵区画を空き区画にした。格納区画と甲板が 445.5 m² で接し、X-wing 12 機が 139 秒で全部出る。貯蔵庫は 6.9% 減り、補給なしで過ごせる日数は 150.8 → 140.4 日。甲板を仕切る装甲の板が広がった分（13.3 万 t）より貯蔵の中身の減り（36.7 万 t）が大きく、質量は 0.1% 減った。艦載機の燃料の置き場は 10 m³ 足りない（直す前は 1 m³）。
- **Lucrehulk**：貯蔵区画 2 つの圧縮を 25 倍にした（以前のユーザーの指示）。
- **甲板の熱変換区画**：編集画面と同じ自動の規則で取り直した（9 隻）。Venator・Victory・Recusant・Munificent・Lucrehulk は、受け取ったファイルに熱変換装置が部品として入っているので、それをそのまま使い、甲板には取っていない。
- **想定搭載の機体の性能の写し**：同封の機体の今の性能表に差し替えた（`build-user-examples.cjs --carried`）。

受け取ったまま残した、遊び方に効く点（直すかはユーザーが決める）：

- **Imperial I・II の艦橋は、船の外に出た部品ではなく、構造物の中の指揮区画だけになった。** 「艦橋を狙う」指示は船の外に出ている艦橋だけを弱点として扱うので（以前からの規則）、ほかの艦と同じく、狙っても船体全体への射撃になる。

Providence と Invisible Hand のファイルに入っている原作モデルの作者表示（lolqeeeeeeeeee、CC BY 4.0）は、設計としては保存されない。同じモデルと作者は、`index.html` の使用素材の一覧に以前から載っている。

## 地上車両 2 両（2026-12-26）

ユーザー「AT-ATと合わせて作例として実装させてみて。ATATはだいぶ重装甲にしておいて」。

| キー | 受け取ったファイル | 名前（英語） |
| --- | --- | --- |
| `at_at` | ユーザーが 2026-12-24 に貼り付けた AT-AT の設計（関節・旋回台を足して渡し済みのもの） | AT-AT All Terrain Armored Transport |
| `at_st` | AT-ST.json | AT-ST All Terrain Scout Transport |

変えたのは、名前と、AT-AT の装甲の値、AT-AT の物資庫の位置だけ（1.1 m 前へ。同じ日のユーザー「物資庫を1.1m前へずらして」）。「車両」として一覧に出し、航空隊には入れない。くわしくは [walker-examples-2026-12-26.md](walker-examples-2026-12-26.md)。

## 降下用の輸送艇 1 機（2026-12-26）

**2026-12-29 作例から外した**（ユーザー「存在しないものなので消した方がいい」）。以下は当時の記録。今の艇は [real-landing-craft-2026-12-29.md](real-landing-craft-2026-12-29.md)。

ユーザー「軽く降下用の輸送艇を生成してみて、艦隊戦から地上戦まで繋げれるようにして」。

`walker_landing_craft`（Walker Landing Craft、全陣営、小型機）は、**ユーザーの指示でこちらが設計した**。「作例は再生成しない。…こっちからJSONで渡す」（2026-12-05）の例外は、この 1 機だけ。形の原本（STL・図面）は無い。設計画面で普通に編集できる部品 63 個でできている。

- 全長 46.9 m、幅 28.1 m、高さ 32.6 m、45,000 t。運用甲板は 29.5 × 22 × 23.4 m で、AT-AT（高さ 22.72 m）が立ったまま入る。
- 船首の扉（幅 20.9 m、高さ 23.4 m のフラップ）がスロープになる。開ききると先が地面に着き、傾きは 15°。AT-AT は扉の上端に 0.5 m 以上の余裕を残して歩いて出られる。
- 1 回の降下で、AT-AT 1 両と兵員 330 名、または AT-ST 14 両。
- 同封の艦のうち、インペリアル級（10〜11 機）・ヴェネター級（28 機）・プロカーセイター級（16 機）・プロヴィデンス級（14 機）・ルクレハルク級・ヴィクトリー級（1 機）・テクター級（1 機）が積んで発進させられる。
- ハイパードライブは無い。設計画面の検査は、エラー 0・警告 0。
- 兵員だけなら 12,655 名と出る。運用甲板の座席は体積 1.2 m³ に 1 名という以前からの決まり（2026-12-16）のためで、天井の高いこの甲板では多すぎる数になる。

## ゴザンティ級（2026-12-26）

ユーザー「ゴザンティを作って実際にAT-ATやTIEを吊るせるように」。`gozanti` は、ユーザーの指示でこちらが設計した。詳しくは [docking-clamps-2026-12-26.md](docking-clamps-2026-12-26.md)。

## シャトルとガンシップ（2026-12-27）

ユーザー「シャトルやガンシップなども製作して」「フラクタルの船があれば追加して」。`theta_barge`・`zeta_carryall`・`chi_dropship`・`laav_i`・`sentinel_lander`・`lambda_shuttle`・`jv7_shuttle`・`gamma_transport` の 8 隻は、ユーザーの指示でこちらが設計した。詳しくは [shuttles-gunships-2026-12-27.md](shuttles-gunships-2026-12-27.md)。

## Fractalsponge に無いシャトルと上陸艇（2026-12-27）

ユーザー「シャトルはフラクタルにないものも調べて作って」。`laat_i_gunship`・`laat_c_carrier`・`c9979_lander`・`nu_shuttle`・`rho_shuttle`・`hmp_gunship`・`kappa_shuttle`・`droch_boarder`・`sheathipede_shuttle` の 9 隻は、ユーザーの指示でこちらが設計した。詳しくは [more-shuttles-2026-12-27.md](more-shuttles-2026-12-27.md)。

## ブレードウィング（2026-12-27）

ユーザー「ブレードウィングの合成レーザーも実装して」「ブレードウィングはBウィングの試作機」。`blade_wing` は、ユーザーの指示でこちらが設計した。詳しくは [composite-laser-2026-12-27.md](composite-laser-2026-12-27.md)。

## 帝国の地上兵器（2026-12-27）

Fractalsponge の完成画像から作った 20 種。`at_at` は、このとき新しい設計に入れ替えた。ユーザーの指示でこちらが設計した。詳しくは [ground-vehicles-2026-12-27.md](ground-vehicles-2026-12-27.md)。

## レイダー II 級（2026-12-27）

ユーザー「またCR-90なども実装」「アートステーションなどで写真を使える作品からベースに作って」。`raider_ii` は、Fractalsponge の完成画像から、ユーザーの指示でこちらが設計した。詳しくは [raider-corvette-2026-12-27.md](raider-corvette-2026-12-27.md)。

## ヴィジル級（2026-12-27）

`vigil` も、同じ指示で、Fractalsponge の完成画像からこちらが設計した。詳しくは [vigil-corvette-2026-12-27.md](vigil-corvette-2026-12-27.md)。

## マローダー級（2026-12-27）

`marauder` も、同じ指示で、Fractalsponge の完成画像からこちらが設計した。詳しくは [marauder-corvette-2026-12-27.md](marauder-corvette-2026-12-27.md)。

## ネビュロンB 帝国版（2026-12-27）

`nebulon_b_imperial` は、同じ指示で、Fractalsponge の完成画像からこちらが設計した。詳しくは [nebulon-b-2026-12-27.md](nebulon-b-2026-12-27.md)。

`nebulon_b` は、ユーザーが帝国版の設計を元に作って渡した新共和国版を、軽くしたもの。詳しくは [nebulon-b-rebel-2026-12-27.md](nebulon-b-rebel-2026-12-27.md)。

## 渡された艦艇 9 隻（2026-12-27）

ユーザー「作例に加える」。`arquitens_546`・`gladiator`・`kontos`・`nebula`・`proclamator`・`provocator`・`republic_sd`・`secutor`・`ton_falk`。詳しくは [nine-ships-2026-12-27.md](nine-ships-2026-12-27.md)。

## シャリオットの兵員輸送型（2026-12-28）

ユーザー「砲塔無しのシャリオットのAPCタイプを作って」。`chariot_lavr_apc` は、`chariot_lavr_turret` から砲塔を外して、ユーザーの指示でこちらが設計した。詳しくは [chariot-apc-2026-12-28.md](chariot-apc-2026-12-28.md)。

## ルクレハルク級の輸送船タイプ（2026-12-28）

ユーザー「今のをルクレハルク・バトルシップとして輸送船タイプで」。`lucrehulk_transport` は、`lucrehulk` から砲を減らし、区画を構造物で決め直して、ユーザーの指示でこちらが設計した。詳しくは [lucrehulk-transport-2026-12-28.md](lucrehulk-transport-2026-12-28.md)。

## テストへの影響

作例のキー（`cr90`・`imperial` など）や `YardFleetData` を使うテストは、作例が来るまで失敗する。失敗は作例が 0 隻であることによるもので、テストは飛ばさず、そのまま記録する（記録は PR #139 の説明と `/tmp/ks-verify/20261205-empty-examples/` の全テストの結果）。

作例を空にした木（bad3bcae）で、ブラウザ以外の 649 本のうち 303 本が失敗した。失敗した 303 本を、作例を空にする前（3c75f765）でもう一度流して分けた（`/tmp/ks-verify/20261205-empty-examples/classification.json`、分け方は同じ所の `classify.cjs`）：

| 分類 | 本数 | 内容 |
| --- | --- | --- |
| 前から失敗 | 178 | 3c75f765 でも失敗していた |
| 作例が無い（エラー文で判定） | 104 | 「設計見本が見つかりません」、`YardFleetData`・`SHIP_EXAMPLES`・`data/examples` の読み込みなど |
| その他（手で確認） | 21 | 21 本とも作例が無いことによる：`data/examples/<key>` のファイルが無い、`YardFleetData` の行を `undefined` として JSON で読む、空にした `SHIP_EXAMPLES` の組み立て、空にした小型機の値段表、作例の無い `example-files` |

作例が無いことで新しく失敗したのは 125 本（104 + 21）で、ほかの原因の新しい失敗は無かった。

## 分離主義と共和国の地上車両 13 両（2026-12-27）

ユーザー「分離主義側の戦闘車両や共和国側も検索して作って」「PRを作る」。`aat`、`ig_227`、`mtt`、`dsd1`、`og_9`、`lm_432`、`at_te`、`tx_130`、`at_rt`、`barc_speeder`、`at_ap`、`av_7`、`spha_t` は、ユーザーの指示でこちらが設計した。詳しくは [cis-republic-vehicles-2026-12-27.md](cis-republic-vehicles-2026-12-27.md)。

## 大型レールガンを載せた SPHA の車台（2026-12-27）

ユーザー「SPHAと同じエネルギーを使うレールガンも作ればいい」。`spha_rail` は `spha_t` を写して砲と車内を替えた設計で、ユーザーの指示でこちらが作った。詳しくは [heavy-railgun-2026-12-27.md](heavy-railgun-2026-12-27.md)。

## 民間船 11 隻（2026-12-27）

ユーザー「民間船も調べて複数種類作りゲーム内に組み込み…」「例えばミュニファスントの武装や装甲を無くしてコンテナを大量に吊るした高速輸送船などもあっていいかも」。`container_transport`、`bulk_freighter`、`munificent_container`、`trade_light_freighter`、`yt_950`、`interior_shuttle`、`aril_freighter`、`freighter_spacecraft`、`cargo_spaceship`、`k7_nubian`、`space_yacht` は、**ユーザーの指示でこちらが設計した**。形の元と数字は [docs/civil-ships-2026-12-27.md](civil-ships-2026-12-27.md)。

## 渡された小型艦 17 隻（2026-12-27）

ユーザーが `KUAT_small_ships.zip` で渡した 19 隻のうち、先に作っていたレイダー級とネビュロンB を除く 17 隻。詳しくは [small-ships-2026-12-27.md](small-ships-2026-12-27.md)。

