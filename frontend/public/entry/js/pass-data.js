/* 公式パスの販売元情報（確認日時つき）
   - verified：運営・ChatGPT が公開ページで確認した値（確認日時を必ず表示）
   - founder ：創業者申告（販売元で未確認）
   - 実装時はサーバー側で販売情報を取得・保存し（公式API・キャッシュ。方式は Codex が選定）、checkedAt つきで表示。購入直前に再確認（16 §5）
   - img が null・取得できない場合は代替枠を表示。実画像を確認できたら img に URL（または保存した複製のパス）を入れるだけで差し替わる
   - 画像は HEXA 公開ページの og:image の URL を直接参照（ZIP・プロトタイプに画像ファイルは同梱していない） */
window.SP = window.SP || {};
SP.PASS_SOURCES = {
  checkedAt: '2026-12-13',
  decisionAt: '2026-12-13', // 創業者正式決裁（第二弾価格 2,000円・運営保有19枚の確認）
  checkedBy: 'ChatGPT（公開ページの確認）／Claude Design（公開ページの再取得）',
  passes: [
    {
      k: 'p1', series: '第一弾', seller: 'HEXA', sellerK: 'H',
      name: 'School park『Emu』NFTｓ', issuer: 'LLC.DAO School Park',
      price: 2000, priceNote: '税込（うち消費税182円）', priceSrc: 'verified',
      stock: 5, stockSrc: 'verified', stockText: '販売中 5件',
      chain: 'Polygon', standard: 'ERC721準拠', mint: 'Lazy Minting（Token ID は購入時に決定・表示は #X(TBD)）',
      contract: '0xC333F84fd2FD86760e7dC5a288b7a9D4128F2Dab', contractName: 'HEXA NFT MATIC',
      resale: '販売ページに「転売禁止」の記載あり', note2: '販売ページに「保有者限定袋とじメッセージあり」の記載',
      payment: null, sellerPage: 'https://nft.hexanft.com/users/N2IgWc7ul2vOsQ',
      items: [
        { url: 'https://nft.hexanft.com/nft/issue/pR071a2r', img: 'https://asset.hexanft.com/assets/_thumbnail/da972336-2f61-405e-9ef4-5a2ec7c905c0.jpg' },
        { url: 'https://nft.hexanft.com/nft/issue/bYXWz1kR', img: 'https://asset.hexanft.com/assets/_thumbnail/ec2704cc-2047-4b1f-9de5-fd278eb2f859.jpg' },
        { url: 'https://nft.hexanft.com/nft/issue/2rEE90Gr', img: 'https://asset.hexanft.com/assets/_thumbnail/44935dcd-d8ec-43da-b3f0-b8e050b685b5.jpg' },
        { url: 'https://nft.hexanft.com/nft/issue/jRMLM1mr', img: 'https://asset.hexanft.com/assets/_thumbnail/4abab365-cb2a-42c3-b58e-9fa57cb9c8c6.jpg' },
        { url: 'https://nft.hexanft.com/nft/issue/vR451oXY', img: 'https://asset.hexanft.com/assets/_thumbnail/0f65dfef-1bd1-404c-a0d8-00ffb941da19.jpg' }
      ]
    },
    {
      k: 'p2', series: '第二弾', seller: 'OpenSea', sellerK: 'O',
      name: 'School Park Emu offisialNFT', issuer: null,
      img: null, // 公式画像を確認できたら URL を入れる（null の間は代替枠）
      price: 2000, priceSrc: 'decision', stock: 19, stockSrc: 'founder-checked', saleMethod: null,
      opsWallet: '0x1c156b6a8caa6772430eda2cbb0d20cf41b9cfe4', opsWalletNote: '運営保有候補。署名権限は別途確認',
      stockText: '固定価格の出品 0件', total: 20, holders: 2, fee: 'クリエイター手数料 4%',
      chain: 'Polygon', standard: 'ERC1155', contract: '0x20a32466e6d9c43d73c569b8a934e6622d89c2db',
      sellerPage: 'https://opensea.io/collection/school-parkemuoffisialnft',
      itemUrl: (id) => `https://opensea.io/item/polygon/0x20a32466e6d9c43d73c569b8a934e6622d89c2db/${id}`,
      items: ['SchoolPark『Emu』冷蔵庫くん', '宇宙飛行士な冷蔵庫くん', 'キング冷蔵庫くん', 'スーパー冷蔵庫マンくん', 'リッチ冷蔵庫くん', 'キャプテン・レイゾウコくん', '寒がりな冷蔵庫くん', 'デビル冷蔵庫くん', '妖精王・フェアリー冷蔵庫くん', 'ゲーマー冷蔵庫くん', '極楽冷蔵庫くん', '忍者冷蔵庫くん', 'ヴァンパイア冷蔵庫くん', 'ガイコツ冷蔵庫くん', 'あまがえる冷蔵庫くん', 'シェフ冷蔵庫くん', 'カウボーイ冷蔵庫くん', '４番バッター冷蔵庫くん', 'ラビット冷蔵庫くん', 'ゴールデン・レイゾウコくん'].map((n, i) => ({ id: i + 1, name: n }))
    },
    {
      k: 'p3', series: '第三弾', seller: 'HEXA', sellerK: 'H', name: 'SchoolPark第三弾公式入場券『Duo Soles』', nameSrc: 'hexa', img: 'https://asset.hexanft.com/assets/3ee4d1e6-231c-43b1-8fbb-4cf5b8c12c87.png',
      price: 3000, priceSrc: 'hexa', stock: 15, stockSrc: 'founder',
      sellerPage: 'https://nft.hexanft.com/nft/issue/8r7P1mMR', items: []   // 2026-12-24 創業者が販売ページを指定・HEXA の表示で名前・画像・価格を確認
    },
    {
      k: 'p3x', series: '第三弾 限定', seller: 'HEXA', sellerK: 'H', name: 'SchoolPark第三弾公式入場券『Duo Soles~premium~』', nameSrc: 'hexa', img: 'https://asset.hexanft.com/assets/9860f88d-1214-48cf-8018-efa2572cf8d6.png',
      price: 10000, priceSrc: 'hexa', stock: 5, stockSrc: 'founder',
      sellerPage: 'https://nft.hexanft.com/nft/issue/JAlOM10Y', items: []
    }
  ]
};
