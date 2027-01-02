# FukuokaCity 福岡市全域の地図データ

[国土交通省 PLATEAU](https://www.mlit.go.jp/plateau/) の[データカタログ](https://api.plateauview.mlit.go.jp/datacatalog/plateau-datasets)から福岡市2024年度版を取得し、ゲーム向けに加工。配信URLはリポジトリの tools/fukuoka/sources.json に収録。

- 東区・博多区・中央区は建築物モデル LOD2 配信、南区・西区・城南区・早良区は LOD1 配信。3D Tiles の末端タイルから計355,491件の建物メッシュを展開した。件数は建物のバッチ数で、登記上の棟数とは異なる。
- 交通（道路）モデル LOD1 の MVT をズーム14で取得。外周を簡略化して収録。タイル境界の重複や道路の欠損があり得る。道路の内周と立体交差の高さは省略している。
- 東経130.39935度、北緯33.58765度を原点とし、東・上・南を正方向とする。地盤は平面。建物ごとの最低点を高さゼロとし、頂点は10cm単位に丸めた。地形、海岸線、島の位置、建物入口、移動ルートは現地案内・測量用途には使えない。
- 国土交通省 [国土数値情報 行政区域](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-v2_4.html) の2020年版を [JapanCityGeoJson](https://github.com/niiyz/JapanCityGeoJson) 経由で取得し、区境を簡略化して加工した。区境の内周と微小なポリゴンは省略。
- 800m区画を atlas に収録。tenjin.json と tenjin.webp は以前の天神限定版のデータと代替表示。全市版3Dは tenjin.json を読み込まない。
- 外装・店舗・植栽・街灯・車・通行人はゲーム用の表現。掲載店、企業や自治体との提携を示すものではない。

## 追加の景観素材

Poly Haven の [CC0 素材](https://polyhaven.com/license) を WebP に変換して収録。地物の測量・撮影資料ではなく、ゲーム内の演出用。

- [Asphalt 02](https://polyhaven.com/a/asphalt_02) 道路の色と法線
- [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02) 歩道の色と法線
- [Kloofendal 48d Partly Cloudy Puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) 昼の空と窓への映り込み
