'use strict';
// Emulator only: 公式パス 第二弾 as one-of-one test goods, so the Stripe test checkout can be walked through.
// Paying here never moves an NFT and is never evidence of holding a pass.
const { cleanProduct } = require('../../backend/mitemiru');
const { items } = require('./pass2-items.json');
const productId = id => 'pass2-no-' + id;
// Pay の JPYC・カードを試すための品（公式ショップの品は EMUER だけの決まりなので、別に置く）
const PAY_TEST = 'pay-test-item';
async function seedPass2(db) {
  if (db.projectId !== 'demo-schoolpark-phase02' || process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8171')
    throw Error('loopback_emulators_required');
  await db.collection('mitemiru_products').doc(PAY_TEST).create({
    ...cleanProduct({ name: '確認用の品（Pay を試す）', emoji: '🧪', prices: { JPY: 100, JPYC: 100 }, status: 'live',
      fulfillment: '確認用の注文です。品物は届きません。', cancelPolicy: '確認用の注文です。実際の請求はありません。' }, null, {}),
    phase02TestCardGoods: true, sold: 0, reserved: 0, createdAtMs: Date.now()
  }).catch(error => { if (error.code !== 6) throw error; });
  await Promise.all(items.filter(x => !x.sold).map(x => db.collection('mitemiru_products').doc(productId(x.id)).create({
    ...cleanProduct({ name: '公式パス 第二弾 No.' + x.id + ' ' + x.name, prices: { JPY: 2000 }, stock: 1, status: 'live',
      fulfillment: '確認用の注文です。NFT は届きません。', cancelPolicy: '確認用の注文です。実際の請求はありません。' }, null, {}),
    phase02TestCardGoods: true, sold: 0, reserved: 0, createdAtMs: Date.now()
  }).catch(error => { if (error.code !== 6) throw error; })));
}
module.exports = { seedPass2, productId, PAY_TEST };
