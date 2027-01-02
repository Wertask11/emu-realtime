# FukuokaCity 天神

[国土交通省 PLATEAU のデータカタログ](https://api.plateauview.mlit.go.jp/datacatalog/plateau-datasets) から取得した福岡市の2024年度3D都市モデルを加工して作成。

- [中央区 建築物 LOD2](https://assets.cms.plateau.reearth.io/assets/bf/d8ff81-ad03-486b-a021-6865e50c3b23/40130_fukuoka-shi_city_2024_citygml_2_op_bldg_3dtiles_40133_chuo-ku_lod2/tileset.json) の data5, 7, 9, 11, 35, 39 から Draco 形式の三角形を展開。中心は東経130.39935度、北緯33.58765度。東・上・南を正方向とする局所座標に変換し、建物中心が東西南北各420m以内の1,087件を抽出。各建物の最低点を標高ゼロとし、頂点を10cm単位の整数で収録。
- 福岡市 道路 LOD1 の MVT をズーム16、X 56505〜56507、Y 26268〜26270で取得。外周をメートル単位で収録。配信元は `https://assets.cms.plateau.reearth.io/assets/91/5013bc-268b-4415-b4e9-10565975ae49/40130_fukuoka-shi_city_2024_citygml_2_op_tran_mvt_lod1/{z}/{x}/{y}.mvt`。
- tenjin.json は建物三角形配列と道路外周配列。tenjin.webp は同じシーンの代替表示。外装・公園内の道・樹木・仕事の配置は演出。現地の案内や測量用途には使えません。
