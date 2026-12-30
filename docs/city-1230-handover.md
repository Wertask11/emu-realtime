# City 2026-12-30 の引き渡し

- ブランチ: `release/city-1230`（土台は main の `6a84cabc`）。main・本番には入れていない
- City: `p02-embed-20261230-1717`（元のソース: 手元の CentralHub `7dbec8f`）
- 通信仕様（P02_03）・入場の判定・記録の形は変えていない。サーバー（backend）の変更は 0 件

## 変えたファイル
| 場所 | 中身 |
|---|---|
| `tools/phase02/web/hud/city-hud.js` と `frontend/public/hud/city-hud.js`（同じ中身） | 依頼ボードを City の中で開く、案内からの移動 |
| `tools/phase02/web/hud/reizo-agent.js` と `frontend/public/hud/reizo-agent.js`（同じ） | 冷蔵庫くんの案内から、なくした物の名前を外した |
| `tools/phase02/web/js/city-shell.js` と `frontend/public/js/city-shell.js`（同じ） | 依頼ボードの窓 |
| `tools/phase02/web/entry/people.js`・`people.css` と `frontend/public/entry/` の同じ 2 つ | 依頼ボード（画面 37）、テンポの案内 |
| `frontend/phase02/embed-p03b/`（7 件）と `frontend/public/city-app/Build/`（4 件） | City 一式 |
| `tools/phase02/preview-embed.json` | City の番号と照合の値 |
| `tools/phase02/check-city-board.cjs`・この文書 | 試験と資料 |

## ほかの人の姿（City との約束）
- City が書く: `document.documentElement` の `data-hub-me` = `{"p":[x,y,z],"r":向き,"m":0か1}`。入場後だけ、変わったときだけ、1 秒に 4 回まで。トイレの中では書かない作り（最後の値は入口の手前のまま残る。実際に中を歩く試験は未実施）
- `hubPeerSkin(k, png)`: 幅 256×コマ数（1〜8）・高さ 320 の PNG。1 秒 8 コマでくり返す。受け取れない形は `false` を返す。`window.hubPeerFrames === true`
- `hubPeers(json)`: 最大 20 人、5 秒来なければ全員消す。`c` は初めて届いた値を基準にし、増えたときだけ動く
- `r`（ほかの人の向き）は受け取るが使わない。板がいつもカメラを向くため
- 覚えておく絵は 40 人分・合計 200 コマまで。超えると、いまいない人の古い絵から忘れる。久しぶりに戻った人には、絵をもう一度送る

## 建物で変わった当たり判定
City Portal 卓・ガラスのかまくら・トイレ前の大画面の当たりを外した。Sol 1F の本棚 6 台を 2.6m 外へ動かした。道案内の歩ける範囲は作り直した。自動ドアは見た目だけで、人を止めない（PLAY・WORK・LEARN・CONNECT の門と PLAY のドーム 2 つ。正面の入口は開いたまま）。
