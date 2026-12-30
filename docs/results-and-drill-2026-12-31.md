# The page of a result, and the ground exercise on a map (2026-12-31)

The fifth and last set of the old screens made again (drawing approved by the user on 2026-12-30: ships' pictures and 「もう一度」; the landing place chosen on a picture).

## One page for every result

`rsPage` (js/app.js) draws the result of a fleet battle (`voyShowResult`), of the campaign's exercise (`campResult`) and of a ground battle (`gdResult`).

- Top: the word (勝利, 敗北 …), why it ended and how long it took, 「戦場を見る」 and one main button.
- Two columns: a picture for every ship; those sunk or taken are crossed out, those out of action or disabled say so. On the ground: soldiers and each kind of vehicle with what is left of what there was.
- Below: where else one can go. The fleet battle's record (艦隊の動き) stays under the columns.

The main button:

| Battle | Main button | Below |
|---|---|---|
| Fleet battle | もう一度: the same fleets, started from the preparation, which says what keeps them from sailing | 編成を直す, 最初の画面へ |
| Fleet battle of a mission | 戦果を確定して銀河図へ | |
| Fleet battle of a room | none: the other player is asked in the room | 編成を直す, 最初の画面へ |
| Campaign's exercise | 基地へ帰投する, 拠点へ or 記録して終える; もう一度 beside it | |
| Ground exercise | もう一度: the same field and forces, a new random number unless one was typed | 設定を直す, 最初の画面へ |
| Ground battle of a mission, the campaign or a fleet battle | 結果を確定して戻る or 艦隊へ戻る | |

From 「戦場を見る」 on the ground one comes back by 「結果へ戻る」. The exercise's steps and the line over the map are hidden under the result.

## The ground exercise's page

- Left: the whole world of the exercise, unrolled (`gdMapBytes` from `World.at`: the same countries, seas and heights the battle is fought on), with a pin for every place one can come down at (`World.sites`). A pin is pressed, or the map near it. `gdPins` moves pins that are close together apart. The place the battle will be at is lit also when it is left to chance.
- Under it: the planet, or the kind of ground without one, and 「降下地点はおまかせ」.
- Right: the exercise, the kind of battle, both sides by their ships' pictures, and how to play: 自分で指揮, 見るだけ (battle groups only), 自動で決着.
- 「細かい設定」 holds what was a wall of lists (groups, ways of fighting, guns behind, sky, random number); 「部隊と戦い方の説明」 the long texts.
- 「自動で決着」 is chosen here. The button beside 「作戦開始」 is gone; in a battle that is on, the menu can still settle it.

Rules, forces and win rates are unchanged.
