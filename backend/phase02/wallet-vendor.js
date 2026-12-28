'use strict';

// 2026-12-19 創業者決定: 内蔵ウォレットは Crossmint、公式パス購入のガス代は運営が負担、入金のガス代は送る本人。
// 契約と本番接続はまだしていない。
// サーバー鍵だけで利用者の資産に署名できる構成は拒む。
function walletVerificationPlan() {
  return {
    vendor: 'crossmint',
    vendorAdopted: true,
    purchaseGas: 'operator',
    depositGas: 'sender',
    productionConnected: false,
    serverCanSignAlone: false,
    delegatedServerSigner: false,
    userJwtRequired: true
  };
}

module.exports = { walletVerificationPlan };
