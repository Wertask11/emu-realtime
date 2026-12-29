'use strict';
/* 公式パス第二弾を、本番のお店に登録する（A: 運営が手で送る形）。
   ふだんは確認だけ: Polygon を読み、登録する中身を表示して終わる。データベースには触れない。
   書き込むのは --write と SCHOOLPARK_REGISTER_APPROVED=yes の両方があるときだけ（本番への書き込みは、創業者の承認のあとに 1 回）。
   すでにある商品は変えない。node tools/phase02/pass2-register.cjs [--write] */
const ethers = require('ethers'), { cleanProduct, TREASURY } = require('../../backend/mitemiru'), { items } = require('./pass2-items.json');
const pass2 = require('../../backend/phase02/confirmed-pass-registry.json').assets.filter(a => /^second-/.test(a.id));
const goods = x => ({ ...cleanProduct({ name: '公式パス 第二弾 No.' + x.id + ' ' + x.name, prices: { JPY: 2000 }, stock: 1, status: 'live',
  fulfillment: 'お支払いを確認した当日中に、運営が公式パスを SchoolPark パスポートのウォレットへ送ります。遅れる場合は、理由を添えてご連絡します。',
  cancelPolicy: 'お届けのあとの返品はできません。当社の都合でお渡しできない場合は、全額を返金します。' }, null, {}), entryOnly: true, sold: 0, reserved: 0 });
async function register({ db, provider, write = false, now = Date.now }) {
  const ids = items.filter(x => !x.sold).map(x => x.id), sale = require('./hand-sale.cjs').handSale({ ethers, provider, contract: pass2[0].contract, holder: TREASURY, ids });
  const stock = await sale.stock(), out = [];
  for (const x of items.filter(i => stock[i.id] === 1)) {
    const row = goods(x); let result = 'plan';
    if (write) result = await db.collection('mitemiru_products').doc('pass2-no-' + x.id).create({ ...row, createdAtMs: now() }).then(() => 'created', e => { if (e.code === 6) return 'kept'; throw e; });
    out.push({ id: 'pass2-no-' + x.id, name: row.name, yen: row.prices.JPY, result });
  }
  return { out, away: ids.filter(id => stock[id] !== 1) };
}
module.exports = { register };
if (require.main === module) (async () => {
  const write = process.argv.includes('--write'); if (write && process.env.SCHOOLPARK_REGISTER_APPROVED !== 'yes') throw Error('創業者の承認が要ります');
  const provider = new ethers.providers.StaticJsonRpcProvider({ url: process.env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com', timeout: 12000 }, { name: 'matic', chainId: 137 });
  let db = null; if (write) { const a = require('firebase-admin'); a.initializeApp({ credential: a.credential.applicationDefault() }); db = a.firestore(); }
  const r = await register({ db, provider, write }); console.table(r.out); console.log('運営のウォレットに無いので登録しない番号:', r.away.join(', ') || 'なし'); console.log(write ? '書き込みました' : '確認だけ。何も書き込んでいません');
})().catch(e => { console.error(e.message); process.exit(1); });
