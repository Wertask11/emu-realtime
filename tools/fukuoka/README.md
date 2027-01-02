# FukuokaCity 開発引き継ぎ

[PR #496](https://github.com/Wertask11/emu-realtime/pull/496) の作業ブランチは `feat/fukuoka-wil`。本番反映はオーナーのPR確認待ち。main へのマージ・公開・外部への連絡は行っていない。

## 目的と体験

SchoolPark の地球儀から福岡市を歩き、地元の仕事で判断する場面を体験する。将来は企業見学・地域貢献へつなげる。現状の課題は7区で計8件の架空の仕事体験。完走記録は仕事体験の記録。企業の認定、実際の就労、商品・金銭の付与を意味しない。

「市内移動」で7区・19地点を選べる。任意の地点は道路から530m以内を目安にしている。地図全体は「全市」で確認。ドラッグでスクロール、＋と−で拡縮。海や対象外の場所では選択をやり直す。着地点は通行可能な近くの道路へ寄せる。移動先は駅そのものや施設の入口とは限らない。

## 主要ファイル

- `frontend/public/fukuoka.html` と `fukuoka.js` が画面、仕事のシナリオ、保存処理。HTMLは `tools/phase02/web/fukuoka.html` にも同期する。
- `frontend/public/atlas.js` は区境、地図UI、gzipの展開、道路検索とキャッシュ。約800mの区画を最大22個保持する。`atlas/index.json` に区境と19地点、`roads.webp` に地図用道路画像、630個のbinに建物と道路を収録。
- `frontend/public/tenjin.js` はThree.jsの3D描画。関数 compile、streetAt、configure、stream、travel、drawFrame がそれぞれ地物の構築、街路の向きと幅の推定、装飾の配置、移動に応じた再読込、地図移動、描画を担う。初回は天神を表示。現在の読込中心から142m以上離れたら周辺を追加取得して再構築する。
- `frontend/public/tenjin-source.md` に出典。データ利用条件の確認は原典を参照。`tools/city-build/three-entry.mjs` は共有のThree.js用。変更時は同ディレクトリで npm ci、npm run build の順に実行して他の街にも回帰がないか確認。
- `frontend/public/hud/city-hub.js` と `tools/phase02/web/hud/city-hub.js` が地球儀の入口と実績一覧。
- `backend/phase02/city-api.js`、`tools/phase02/city-actions.cjs`、`fukuoka.cjs`、`city-deeds.cjs` が公式パス、達成判定、保存と実績の処理。GET/POST は `/api/phase02/city/fukuoka`。ユーザーIDはサーバーの認証情報から取得。記録を選んだときだけ Firestore の phase02_fukuoka に保存し、既存の completeQuest に安定したキーを渡す。証明が保留なら再試行可能。クライアントは正解が見えるため実物特典の引換には使えない。
- `tools/phase02/protected-preview.cjs` と `web-assets.cjs` に検証環境の公開ファイル許可リストがある。新規ファイルを追加する場合はそちらにも反映する。

## 試す方法

リポジトリ直下で次を実行し、localhost の 3000 番で /fukuoka.html を開く。WebGL2 と DecompressionStream に対応したブラウザが必要。静的サーバーに認証APIはなく、公式記録は保存できない。配布用の体験版は保存ボタンも無効化している。

```sh
python3 -m http.server 3000 --directory frontend/public
```

サーバーと地図の回帰テストは backend で npm ci を行った後にリポジトリ直下で実行する。

```sh
node --test tools/fukuoka/atlas.test.cjs tools/phase02/fukuoka.test.cjs tools/phase02/city-chat.test.cjs tools/phase02/city-proof.test.cjs backend/phase02/city-api.test.js backend/effort.test.js
```

## 地図を更新する場合

通常の起動には再生成不要。再生成は十分な空き容量がある新しい作業用ディレクトリで実施。Python 3.12、curl を使用。数GBの通信とディスク容量を見込む。取得先は sources.json を参照。世代変更時は区ごとのLODと配信仕様を確認する。各コマンドのエラーを確認してから次へ進む。

```sh
SCRIPTS="$PWD/tools/fukuoka"
WORK="$(mktemp -d)"
cd "$WORK"
python3 -m venv env
env/bin/python -m pip install -r "$SCRIPTS/requirements.txt"
env/bin/python "$SCRIPTS/get.py"
env/bin/python "$SCRIPTS/roads.py"
env/bin/python "$SCRIPTS/pack.py"
env/bin/python "$SCRIPTS/rp.py"
env/bin/python "$SCRIPTS/bundle.py"
```

出力は作業ディレクトリの atlas。既存との差分を検証し、リポジトリの frontend/public/atlas と入れ替える。今期は市域と交差する151道路タイルのうち142個を取得し、9個は配信元が404だった。海岸や山間部のデータがない場所を含む可能性がある。失敗したタイル番号とHTTPステータスを確認する。gzipのbinはHTTP側で自動解凍しないよう application/octet-stream として配信する。

## 全区の仕事と確認用の回答

仕事一覧から各地区の周辺道路へ移動する。正解すると各課題の服を試せる。公式パスで保存する場合は着替え後も記録ボタンが残る。

| 区 | 体験 | 1回目 | 2回目 |
| --- | --- | --- | --- |
| 中央 | パン屋 | 30個 | 10個 |
| 中央 | 警固公園 | 3人 | 2人 |
| 博多 | ホテル | 8人 | 6人 |
| 東 | 青果配送 | 5便 | 3便 |
| 南 | 送迎 | 3台 | 2台 |
| 西 | 鮮魚 | 6尾 | 4尾 |
| 城南 | 印刷 | 4枚 | 50枚 |
| 早良 | 商店街 | 8店 | 6店 |

## 検証と制約

- 描画用に建物を52m単位でまとめ、衝突判定の候補を32m単位で索引化。開発用Chromiumのソフトウェア描画、800×500の初期視点で三角形88,820→21,976、描画呼び出し279→165。フレーム時間は同条件で約544ms→400ms。ソフトウェア描画での快適な操作には追加の改善が必要。
- 全8課題の回答の組み合わせを画面ロジックとサーバー双方で照合。保存のテストには模擬DBを使用。

- 地図テストは全630区画を展開し、頂点参照・長さ・建物件数を検証。Chromiumのスマホ表示で19地点へ移動し、天神に戻って仕事を完了した。実機の性能、公式パスによる検証環境でのPoE発行、公開環境の配信は未確認。
- 開発環境の Chromium で 800×500、localhost、キャッシュなしの1回比較。window.town が利用可能になるまでの PerformanceResourceTiming.encodedBodySize の合計は旧版4,218,017バイトから1,015,243バイトに減少。ロード開始から同地点まで約12.9秒から4.6秒。遅延読込分やHTML本体は含めない。ソフトウェア描画で連続8回の requestAnimationFrame は約4.33秒。これは実機FPSの保証にならない。WebGLの実機計測を優先。
- 通常GPU用は横・縦約0.707倍のシーンを前フレームで補間。カメラ回転時・場面切替時は履歴利用を制限。ソフトウェア描画では補間や影を省き、処理を軽くしている。遠景の人物と車は簡易形状に替える。服の裾は独自の周期動作を事前計算。実際の布シミュレーションではない。
- [参考動画](https://x.com/korodesign/status/2137226915018850404/video/1) は品質の目安。作者のソース、人物モデル、GNM、RIGMO、MatSynth、Blenderでベイクしたデータは使用していない。現在の人物は独自の関節モデル。参考と同等の写実性や動作速度は保証していない。
- 全域を均一に作り込んだ状態ではない。天神は店と公園を個別配置。他エリアは道路に合う区間を探して街路演出を生成する。地面は平面。山や橋、水辺の表現、交差点の再現、遠景の切替、通行人・車の経路には改善余地がある。
- 次に確認するのは、端末別の負荷、標高・橋梁の扱い、地区ごとのランドマークと仕事の追加、公式パスでの保存・再送・再ログイン後の表示。提携企業の名前・特典・ユーザー情報の共有は別途合意後に追加する。
