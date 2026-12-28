'use strict';
/* 公式パス第二弾は、届くまで 1 人 1 件（2026-12-28 第1回監査 A1-002）。
   本物の注文の受け口（カード = mitemiru.js、すてぶるペイ = stable-pay.cjs）を、同じ 1 つの保存先につないで確かめる。支払い会社だけ代役 */
const test = require('node:test'), assert = require('node:assert/strict'), express = require('express');
const { makeFirestore } = require('../fake-firestore'), { createMitemiruRouter } = require('../mitemiru');
const { stableShop } = require('../../tools/phase02/stable-pay.cjs');
const { pass2Guard } = require('./pass2-guard');
const SP = 'SP-AAAA-AAAA-AAAA-AAAA', ME = '0x' + 'a'.repeat(40);

async function shop() {
  const db = makeFirestore({}), sessions = {}, pay = {}, state = { retrieveDown: false, expireDown: false };
  for (const i of [1, 2, 3]) await db.collection('mitemiru_products').doc('pass2-no-' + i).set({ name: '第二弾 No.' + i, status: 'live', stock: 1, sold: 0, reserved: 0, prices: { JPY: 2000 }, fulfillment: '送付', cancelPolicy: 'なし', digitalAssetId: '', storeType: 'schoolpark_virtual' });
  const stripe = { checkout: { sessions: {
    create: async p => { const id = 'cs_' + Object.keys(sessions).length; return sessions[id] = { id, url: 'https://checkout.stripe.com/' + id, payment_status: 'unpaid', status: 'open', metadata: p.metadata, amount_total: 2000, currency: 'jpy' }; },
    retrieve: async id => { if (state.retrieveDown) throw Error('down'); return sessions[id]; },
    expire: async id => { if (state.expireDown) throw Error('down'); sessions[id].status = 'expired'; } } } };
  const need = (req, _res, next) => { req.identity = { uid: 'u', walletAddress: ME, account: {} }; next(); };
  const m = createMitemiruRouter({ db, stripe, chain: null, env: { PUBLIC_SITE_ORIGIN: 'https://e.example' }, bindOrderToPassport: true, now: () => Date.now(), emuerEnabled: () => true,
    identity: { findByUid: async () => SP, readIdentity: async () => ({ status: 'active' }) }, requireFirebaseUser: need, requireOwner: need, isOwner: () => false, entitlement: { getEntitlement: async () => ({ plan: 'guest' }) } });
  const app = express(); app.use(express.json()); app.use('/m', m.router); const srv = app.listen(0), base = 'http://127.0.0.1:' + srv.address().port + '/m';
  const call = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return { status: r.status, ...(await r.json()) }; };
  const stable = stableShop({ db, returnUrl: 'https://e.example/entry/', sale: { stock: async () => ({ 1: 1, 2: 1, 3: 1 }), deliver: async () => { throw Error('AWAITING_HAND'); } },
    client: { live: true, create: async o => pay[o.orderId] ||= { paymentIntentId: 'pi_' + o.orderId, orderId: o.orderId, amountJpy: o.amountJpy, status: 'created', checkoutUrl: 'https://app.stbl-pay.com/pay/' + o.orderId }, get: async id => pay[id.slice(3)] } });
  const card = item => call('/orders', { method: 'jpy_card', productId: 'pass2-no-' + item, requestId: require('node:crypto').randomUUID() });
  const st = item => stable.start({ spid: SP, uid: 'u', wallet: ME, item });
  const open = async () => { const c = (await db.collection('mitemiru_orders').get()).docs.map(d => d.data()).filter(o => ['pending_payment', 'paid'].includes(o.status) && !o.passDelivery), s = (await db.collection('phase02_stable_orders').get()).docs.map(d => d.data()).filter(o => ['creating', 'pending', 'review', 'paid'].includes(o.status)); return c.length + s.length; };
  return { db, sessions, pay, state, call, card, st, stable, open, close: () => srv.close() };
}

test('カードで払ってお届け待ちの人は、別の番号をカードでもすてぶるペイでも注文できない。届いたら次を買える', async () => {
  const t = await shop(); try {
    const a = await t.card(1); assert.equal(a.status, 200, JSON.stringify(a)); assert.equal((await t.card(2)).error, 'STABLE_PENDING_OTHER'); await assert.rejects(t.st(2), /STABLE_PENDING_OTHER/);
    await t.db.collection('mitemiru_orders').doc(a.order.id).set({ status: 'paid' }, { merge: true });
    assert.equal((await t.card(2)).status, 409); await assert.rejects(t.st(2), /STABLE_PENDING_OTHER/); assert.equal(await t.open(), 1);
    await t.db.collection('mitemiru_orders').doc(a.order.id).set({ passDelivery: { txHash: '0x1' } }, { merge: true }); assert.equal((await t.st(2)).status, 'pending');
  } finally { t.close(); }
});
test('すてぶるペイで支払い待ち・払い済み・確認中の人も、どちらでも注文できない', async () => {
  const t = await shop(); try {
    const o = await t.st(1); assert.equal((await t.card(2)).error, 'STABLE_PENDING_OTHER');
    for (const s of ['paid', 'review', 'creating']) { await t.db.collection('phase02_stable_orders').doc(o.id).set({ status: s }, { merge: true }); assert.equal((await t.card(2)).status, 409, s); await assert.rejects(t.st(2), /STABLE_PENDING_OTHER/, s); }
    await t.db.collection('phase02_stable_orders').doc(o.id).set({ status: 'fulfilled' }, { merge: true }); assert.equal((await t.card(2)).status, 200);
  } finally { t.close(); }
});
test('同時に押しても、通るのは 1 件だけ（カード×すてぶるペイ、カード×カード、すてぶるペイ×すてぶるペイ）', async () => {
  for (const pair of [t => [t.card(1), t.st(2)], t => [t.st(1), t.card(2)], t => [t.card(1), t.card(2)], t => [t.st(1), t.st(2)], t => [t.card(1), t.st(2), t.card(3)]]) for (let i = 0; i < 5; i++) {
    const t = await shop(); try { await Promise.allSettled(pair(t)); assert.equal(await t.open(), 1); } finally { t.close(); } }
});
test('札が残っていない昔の注文でも止まる。確認環境は入口ごとに数える', async () => {
  const t = await shop(); try {
    await t.db.collection('mitemiru_orders').doc('old').set({ productId: 'pass2-no-3', passportId: SP, status: 'paid', passOrigin: 'https://a' }); await assert.rejects(t.st(1), /STABLE_PENDING_OTHER/);
    const g = home => t.db.runTransaction(tx => pass2Guard(t.db).reserve(tx, SP, 'n', { home })); await assert.rejects(g('https://a'), /STABLE_PENDING_OTHER/); await g('https://b');
  } finally { t.close(); }
});
test('カードの画面から戻った人は、取り消してから買い直せる。画面が閉じたと確かめられないうちは取り消さない', async () => {
  const t = await shop(); try {
    const a = await t.card(1);
    t.state.retrieveDown = true; assert.notEqual((await t.call('/orders/' + a.order.id + '/cancel')).status, 200); assert.equal((await t.card(2)).status, 409); t.state.retrieveDown = false;
    t.state.expireDown = true; assert.notEqual((await t.call('/orders/' + a.order.id + '/cancel')).status, 200); t.state.expireDown = false;
    assert.equal((await t.call('/orders/' + a.order.id + '/cancel')).status, 200); assert.equal(t.sessions.cs_0.status, 'expired'); assert.equal((await t.st(2)).status, 'pending');
  } finally { t.close(); }
});
