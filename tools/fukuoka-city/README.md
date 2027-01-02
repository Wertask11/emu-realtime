# FukuokaCity（仮）: 7区を同じ描き方で見せる版

本番には入っていません。見てもらうためのプレビューの元です。

- `data/`: 福岡市の PLATEAU（国土交通省）から、建物・道路・土地の高さを 400m ごとの区画にまとめる（2,508 区画、47MB）
- `facade2.py` `pack2.py` `sign/`: 外壁・店先・看板の絵（色・奥行き・光・面の向き）27種類。店名は架空
- `rooms.py`: 窓の奥に見える部屋24種類　`leaf.py` `leafpack.py`: 木の葉　`cartex.py`: 車の細部　`phget.py`: 素材（Poly Haven、CC0）を取ってくる
- `people2.py` `pack_people.py`: 人の体（MakeHuman、CC0）に服と歩き方を付ける
- `mkpub.sh` `pv.py`: 確認用ページのひとそろいを作る
- `app/src/`: 画面。`worker.js` が区画を組み立て、`main.js` が描き、`boot.js` が操作と仕事の体験
- `page/`: ページの本体と見た目
- `app/b.sh` で作り、`app/pack.py` でデータをまとめる。データそのものは大きいので、ここには入れていない

仕事の答えの判定と記録は、`feat/fukuoka-wil` の `tools/phase02/fukuoka.cjs` と同じ決まり。
