# 渡された艦艇 9 隻（2026-12-27）

ユーザーが渡した `KUAT_Fleet_9_R78.zip`。指示の原文：「作例に加える」。それまでの作例に同じ艦も古い版も無かったので、差し替えは無く、9 隻とも新しい艦。

| キー | 受け取ったファイル | 元の名前 | 一覧の名前 | 陣営 | 全長 | 質量 | 建造費 | 乗員 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `arquitens_546` | Arquitens_546_R76.json | アーキテンス級 546型 指揮巡洋艦 R76 | Arquitens-class Command Cruiser (Type 546) | `empire` | 399 m | 1,302 万t | 0.04 億 | 1,734 |
| `gladiator` | Gladiator_R75.json | グラディエーター級スター・デストロイヤー R75 | Gladiator-class Star Destroyer | `empire` | 615 m | 11,277 万t | 0.21 億 | 21,575 |
| `kontos` | Kontos_R75.json | コントス級スター・フリゲート R75 | Kontos-class Star Frigate | `empire` | 546 m | 6,244 万t | 2.68 億 | 9,297 |
| `nebula` | Nebula_R77.json | ネビュラ級スター・デストロイヤー R77 | Nebula-class Star Destroyer | `rebel` | 1275 m | 55,144 万t | 1.07 億 | 33,646 |
| `proclamator` | Proclamator_R78.json | プロクラメイター級スター・フリゲート R78 | Proclamator-class Star Frigate | `empire` | 890 m | 28,654 万t | 18.55 億 | 96,756 |
| `provocator` | Provocator_R75.json | プロヴォケイター級スター・デストロイヤー R75 | Provocator-class Star Destroyer | `republic` | 884 m | 14,675 万t | 0.29 億 | 18,164 |
| `republic_sd` | Republic_R76.json | リパブリック級スター・デストロイヤー R76 | Republic-class Star Destroyer | `rebel` | 1436 m | 93,640 万t | 2.94 億 | 64,809 |
| `secutor` | Secutor_2200_R75.json | セキューター級スター・デストロイヤー（2200 m） R75 | Secutor-class Star Destroyer | `empire` | 2200 m | 554,169 万t | 18.61 億 | 120,513 |
| `ton_falk` | Ton_Falk_R75.json | トン・ファルク級護衛空母 R75 | Ton-Falk-class Escort Carrier | `empire` | 553 m | 14,220 万t | 1.40 億 | 4,763 |

## 受け取ったファイルから変えたところ

形、部品、武装、装甲、区画、塗装、想定搭載の数は受け取ったまま（`tests/nine-ships-2026-12-27.cjs` が保存した設計と照合する）。変えたのは次の 3 つだけ。

- **名前**：英語名（ユーザー 2026-12-20「英語名を標準にして」）。
- **想定搭載の機体の性能の写し**：同封の機体の今の性能表（`build-user-examples.cjs --carried`）。
- **プロヴォケイター級の陣営**：受け取ったファイルでは銀河帝国。ユーザー（同日）「プロヴォケイターは共和国艦として扱う」で銀河共和国にした。塗装と想定搭載（TIE/ln など）は受け取ったまま。

2026-12-24 の 14 隻に入れた装甲や燃料の決まり（複合装甲、全力運転 1 時間ぶんの燃料など）は、この 9 隻には当てていない。

## キー

- `arquitens_546`：表には共和国と帝国が共用する `arquitens` というキーが残っている。546型は帝国の指揮巡洋艦なので、共和国の艦隊に入らないよう別のキーにした。
- `republic_sd`：陣営のキー `republic` と紛れないようにした。

ネビュラ級とリパブリック級は、ファイルの陣営が `rebel`、想定搭載の部隊が「新共和国陸戦隊」。ユーザー（同日）「反乱同盟では無く新共和国で」。陣営の表示名は種別とドクトリンの作業で変える。

## 艦隊戦

- 9 隻とも艦隊編成の候補と、パトロールの敵（`PATROL_FOES`）に出る。パトロールの敵は自分の側の強さの 25〜90% の組から選ぶ以前からの決まりなので、セキューター級は大型艦に随伴艦を付けた時だけ現れる。お任せ編成（`VOY_FLEET_DOCTRINE`、`VOY_ROLE_TF`）の帝国、共和国、同盟の並びに加えた。同盟の艦は、作例ではこの 2 隻が初めて。
- 前からの不具合（直していない）：お任せ編成の枠の人員と物資は、装甲で重くなる前の艦に合わせた数のまま。規模「小規模」「標準」では帝国の主力艦が 1 隻も収まらず、ゴザンティ級 1 隻だけの艦隊になる。
