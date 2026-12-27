# 共和国カラーの艦（2026-12-27）

ユーザーの言葉：「共和国カラーリングのテクターとインペリアルI(インペレーター級として)」「共和国のドレッドノートも赤線を入れて」「ヴィクトリーもアーキテンスも共和国側にも追加」「プロヴォケイターは共和国艦として扱う」「セキューターも共和国カラーで追加」。プロヴォケイターは [届いた 9 隻](nine-ships-2026-12-27.md) の作業で共和国艦にする。

| キー | 名前 | 元の設計 |
| --- | --- | --- |
| `imperator` | Imperator-class Star Destroyer | `imperial`（インペリアル I 級） |
| `tector_republic` | Tector-class Star Destroyer (Republic) | `tector` |
| `secutor_republic` | Secutor-class Star Destroyer (Republic) | `secutor` |
| `victory_republic` | Victory-class Star Destroyer (Republic) | `victory` |
| `arquitens_republic` | Arquitens-class Light Cruiser (Republic) | `arquitens_546` |
| `dreadnaught_vwing` | 今のまま | 今ある共和国のドレッドノートに赤い帯だけ足した |

帝国版は変えていない。アーキテンス級の設計は 546 型（399 m、帝国の指揮巡洋艦）しか無いので、その船体を使った。

## 作り：設計を複製しない

- `data/examples/manifest.json` の `variants` に、元の設計（`of`）、名前、陣営、塗装、帯だけを書く。設計ファイルと性能の記録（1 隻 6〜12 MB）は元の艦と同じものを読む。
- `scripts/example-files.cjs --assemble` が `data/fleet.js` に書き、ゲームは読み込み時に元の艦の性能表を写す（`expandVariants`）。`blueprints[key].variant` は、Worker が設計を開いた後に `Core.applyVariant` で重ねる。質量や性能に関わるものは重ねない。
- `of` の無い項目は、同じキーの作例に塗装と帯だけを重ねる（`dreadnaught_vwing`）。
- 元の艦の設計や性能が変われば、共和国版も一緒に変わる。
- 表のシャトルと揚陸艇（帝国のもの）は写さず、艦隊戦では共和国の機体が格納庫に入る。設計の中の想定搭載は元の艦と同じなので、公試では帝国の機体のまま。

## 艦体の帯（`ship.livery`）

前からある外板スキン「共和国の赤帯」は一体の船体だけを塗るので、構造物で船体を覆った艦（テクター級、ヴィクトリー級など）では見えなかった。帯は艦の輪郭から計算し、何で組んだ艦にも付く。

- `{color, marks: [{k, from, to, at, w}]}`、8 本まで。`k` は外縁 `edge`、中央 `center`、舷側 `side`、輪 `hoop`。`from` と `to` は艦尾 0 から艦首 1。
- 「塗装・エンブレム」の画面の「艦体の帯」で、どの設計にも付けられる。色、位置、太さを変えられ、「共和国の赤帯」で外縁と中央の帯が付く。
- 塗装・エンブレムと同じメッシュに入り、その下に描く。全長の 5 % より小さい部品、丸い砲塔やタンク、窓と灯火は塗らない。
- 色 `#843038` は、ヴェネター級の艦首の赤と同じ。

## 艦隊戦

- お任せ編成の共和国に 6 種を加えた（`VOY_FLEET_DOCTRINE`、`VOY_ROLE_TF`）。主力はヴェネター級のまま。
- 灰色のドレッドノートは帝国だけにした（共和国は赤い帯のある自分の艦を使う）。チュートリアルの共和国の 2 隻も赤い帯の艦にした。
- お任せ編成の枠の人員が前のままなので、インペレーター級、テクター級、セキューター級がお任せで出るのは「決戦」だけ。手で選べばどの規模でも出せる。

## 確かめたこと

`tests/republic-colors-2026-12-27.cjs`。画面の見た目と iPhone は未確認。
