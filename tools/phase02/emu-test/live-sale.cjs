'use strict';
/* 本番の販売（SCHOOLPARK_PASS2_SALE=hand）の試験で、外の 3 つだけを代役にする: Polygon の読み取り口・すてぶるペイ・Stripe。
   backend.cjs からだけ読む（試験用データベースであることは、あちらで確かめてある）。親から process.send で「送った」「払った」を伝える。 */
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8171') throw Error('loopback_emulators_required');
const path = require('node:path'), BACK = path.resolve(__dirname, '../../../backend');
const { TREASURY } = require('../../../backend/mitemiru'), { createLive } = require('../live.cjs');
const PASS = require('../../../backend/phase02/confirmed-pass-registry.json').assets.find(a => /^second-/.test(a.id)).contract.toLowerCase();
const at = {}; for (let i = 1; i <= 20; i++) at[i] = i === 4 ? '0x' + '44'.repeat(20) : TREASURY.toLowerCase();   // パスの持ち主
const pays = {}, cards = {}; let block = 100, down = false;
createLive.testProvider = ethers => {
  const I = new ethers.utils.Interface(['function balanceOf(address,uint256) view returns (uint256)', 'function balanceOfBatch(address[],uint256[]) view returns (uint256[])']);
  const p = new ethers.providers.StaticJsonRpcProvider('http://127.0.0.1:1', { name: 'matic', chainId: 137 }), hash = n => '0x' + n.toString(16).padStart(64, '0');
  p.send = async (m, a) => {
    if (down) throw Error('POLYGON_DOWN');
    if (m === 'eth_chainId') return '0x89'; if (m === 'eth_blockNumber') return '0x' + (++block).toString(16);
    if (m === 'eth_getBlockByNumber') { const n = a[0] === 'latest' ? ++block : Number(a[0]); return { number: '0x' + n.toString(16), hash: hash(n), parentHash: hash(n - 1), timestamp: '0x1', nonce: '0x0000000000000000', difficulty: '0x0', gasLimit: '0x0', gasUsed: '0x0', miner: '0x' + '0'.repeat(40), extraData: '0x', transactions: [] }; }
    if (m === 'eth_call' && a[0].to.toLowerCase() === PASS) { const own = (w, id) => at[Number(id)] === w.toLowerCase() ? 1 : 0, f = I.parseTransaction({ data: a[0].data });
      return I.encodeFunctionResult(f.name, [f.name === 'balanceOf' ? own(f.args[0], f.args[1]) : f.args[0].map((w, i) => own(w, f.args[1][i]))]); }
    if (m === 'eth_call') return '0x' + '0'.repeat(64);
    throw Error('TEST_NETWORK_CLOSED');
  };
  return p;
};
createLive.testStable = { live: true,
  create: async o => { const id = 'pi_' + o.orderId; pays[id] ||= { paymentIntentId: id, orderId: o.orderId, amountJpy: o.amountJpy, status: 'created' }; return { ...pays[id], checkoutUrl: 'https://app.stbl-pay.com/pay/' + id }; },
  get: async id => ({ ...pays[id] }) };
// Stripe: 部品ごと代役にする（本物の部品は読み込まない）
const file = require.resolve('stripe', { paths: [BACK] });
require.cache[file] = { id: file, filename: file, loaded: true, exports: () => ({ checkout: { sessions: {
  create: async o => { const id = 'cs_test_' + o.metadata.orderId; cards[id] = { id, url: 'https://checkout.stripe.com/c/pay/' + id, status: 'open', payment_status: 'unpaid', metadata: o.metadata, amount_total: o.line_items[0].price_data.unit_amount, currency: 'jpy', success_url: o.success_url, payment_intent: 'pi_' + id }; return cards[id]; },
  retrieve: async id => ({ ...cards[id] }), expire: async id => Object.assign(cards[id], { status: 'expired' }) } }, webhooks: { constructEvent() { throw Error('no'); } } }) };
createLive.testNow = () => createLive.clock || Date.now();
process.env.STRIPE_SECRET_KEY = 'sk_test_stand_in';
process.on('message', m => {
  if (m.send) at[m.send[0]] = m.send[1].toLowerCase();
  if (m.stable) for (const p of Object.values(pays)) if (p.status === 'created') p.status = m.stable;
  if (m.card) for (const c of Object.values(cards)) if (c.status === 'open') Object.assign(c, { status: 'complete', payment_status: 'paid' });
  if ('down' in m) down = m.down;
  if ('clock' in m) createLive.clock = m.clock;   // 売り始める時刻の前後を、注文の受け口で試す
  process.send({ n: m.n, pays: Object.values(pays), cards: Object.values(cards) });
});
