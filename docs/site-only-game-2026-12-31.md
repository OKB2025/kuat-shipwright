# ゲームが読む物だけを公開する（2026-12-31）

**今は何も切り替わっていない。** 切り替えるかどうかは楓さんが決める。

## 今の公開

- GitHub Pages が main の中身を丸ごと出している（枝からの公開。`.nojekyll` があるので手を加えない）。
- main 97562a7c8 で 915 MB。うち 545 MB は、ゲームが読まない説明、絵、試験、道具。
- GitHub Pages の上限は 1 GB（https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits ）。リポジトリの中の説明が増えるだけでも近づく。

## 新しい形

- `scripts/build-site.cjs`：ゲームが読む物を集める。index.html、js、data、assets/licenses の 644 個、370 MB。リポジトリからは何も消さない。
  - js と data に足した物は、何もしなくても一緒に出る。出さない物だけを `LEFT` に書く。
  - 最初の画面と設計の一覧が名前を挙げるファイルが欠けていたら、そこで止まる。古いサイトがそのまま残る。
- `.github/workflows/site.yml`：main が変わると集めて出す。説明や試験だけの変更では動かない。
  - **Settings → Pages の Source が「Deploy from a branch」の間は、集めて確かめるだけで何も出さない。** このファイルが main に入っても、公開は今のまま。

## 切り替える手順（楓さんの操作は1の1か所だけ）

1. https://github.com/OKB2025/kuat-shipwright/settings/pages の **Source** を **GitHub Actions** にする。サイトの場所（URL）は同じなので、端末に保存した設計や記録もそのまま使える。
2. Actions の「サイト」を main で1回動かす（`gh api -X POST repos/OKB2025/kuat-shipwright/actions/workflows/site.yml/dispatches -f ref=main`）。次にゲームが変わった時は自動で動く。

戻す時は、Source を「Deploy from a branch」、main、/ (root) にする。

切り替えた後は、公開が済んだかを `pages build and deployment` ではなく「サイト」の「出す」で見る。

## 外す物（main 97562a7c8）

| MB | 数 | 物 |
| ---: | ---: | --- |
| 231.7 | 271 | docs/images（説明とPRの絵） |
| 142.0 | 1716 | docs/benchmarks |
| 74.7 | 464 | assets/source（作る時の元） |
| 33.4 | 1 | data/user-examples.js（道具と試験が使う） |
| 25.1 | 105 | docs/handoff-2026-11-20 |
| 14.0 | 82 | data/examples/*/combat.json（中身は data/fleet.js に入っている） |
| 12.4 | 1150 | tests |
| 5.9 | 528 | docs の残り |
| 3.0 | 245 | scripts |
| 2.0 | 97 | data/examples/*/craft.json、ground.json（同じ） |
| 0.1 | 13 | data/examples/*.json、server、.claude、.github、CLAUDE.md など |

今の一覧は `node scripts/build-site.cjs --list`。

## 壊れる物

- **サイトの中の docs の絵や説明を直に開くURL**は開けなくなる。リポジトリの文書、PR 全部の本文とコメントを調べ、そこを指すリンクは 0 件だった。PR の絵は GitHub 側の場所を指しているので、今までどおり映る。リポジトリは公開なので、説明も GitHub で読める。
- クレジットのライセンス文は一緒に出す。ほかのクレジットは外のサイトへのリンクで、変わらない。
- 最初の画面の動画、ホログラム、曲、惑星の絵は data の中なので、全部出る。
- オンライン対戦のサーバーが許す場所（`server/online-rooms/wrangler.toml`）はサイトの場所と同じままなので、変わらない。

## 確かめた事

- 集めた 644 個だけを置いたサイトを WebKit で、iPhone の横向きの大きさで開いた。設定、キャンペーン、地上戦の演習、艦の一覧、練習、任務の編成と星図、艦隊戦の一覧、準備、宇宙の戦闘、惑星攻略、編成、新しい設計、設計図、設計の5つの棚と透視、公試。
- 足りないファイルは favicon.ico だけ。これは今の公開にも無い。エラーと、映らない絵は 0 件。
- 集めた物は、リポジトリの物と1バイトも違わない。
- `tests/site-only-game-2026-12-31.cjs`：ゲームが名前を挙げる物が全部入る、外した物の名前がゲームのコードに無い、欠けたら止まる。

## 確かめていない事

- GitHub が実際に出す所（切り替えないと試せない）。
- 曲と動画が鳴る・動く所。この WebKit では読み込みが始まらないので、ファイルがある事だけを確かめた。
- リポジトリの外（SNS など）に貼った、サイトの docs を指すリンク。
