'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { createHmac } = require('node:crypto');
const { stableShop, stableClient, verifySignature } = require('./stable-pay.cjs');
function memory() {
  const t = new Map(), ref = p => ({ p, get: async () => ({ exists: t.has(p), data: () => t.has(p) ? structuredClone(t.get(p)) : undefined }),
    set: async (v, o) => { t.set(p, o?.merge ? { ...t.get(p), ...v } : v); }, create: async v => { assert.ok(!t.has(p)); t.set(p, v); } });
  const q = (c, f) => ({ limit: () => q(c, f), where: (k, op, v) => q(c, x => f(x) && (op === 'in' ? v.includes(x[k]) : x[k] === v)),
    get: async () => ({ docs: [...t].filter(([p, v]) => p.startsWith(c + '/') && f(v)).map(([, v]) => ({ data: () => structuredClone(v) })) }) });
  let chain = Promise.resolve();
  return { t, collection: c => ({ doc: id => ref(c + '/' + id), ...q(c, () => true) }),
    runTransaction: fn => { const r = chain.then(async () => { const w = []; const out = await fn({ get: r => r.get(), set: (r, v, o) => w.push(() => r.set(v, o)), create: (r, v) => w.push(() => r.create(v)) }); for (const x of w) await x(); return out; }); chain = r.catch(() => {}); return r; } };
}
function setup() {
  const db = memory(); let clock = 1e12; const pay = {}, delivered = [], s = { down: false, reject: null, noDeliver: false };
  for (const i of [1, 2]) db.t.set('mitemiru_products/pass2-no-' + i, { status: 'live', stock: 1, sold: 0, reserved: 0 });
  const client = {
    create: async o => { if (s.down) throw Object.assign(Error('x'), { status: 503 }); if (s.reject) throw Object.assign(Error('x'), { status: 409, code: s.reject });
      const id = 'pi_' + o.orderId; pay[id] ||= { paymentIntentId: id, orderId: o.orderId, amountJpy: o.amountJpy, status: 'created' }; return { ...pay[id], checkoutUrl: 'https://app.sandbox.stbl-pay.com/pay/' + id }; },
    get: async id => { if (s.down) throw Error('down'); return pay[id]; } };
  const sale = { stock: async () => ({ 1: 1, 2: 1 }), deliver: async (id, to, key) => { if (s.noDeliver) throw Error('no'); if (delivered.some(d => d.key === key)) return { already: true }; delivered.push({ id, to, key }); return { ok: true, txHash: '0x1' }; } };
  const shop = stableShop({ db, sale, client, returnUrl: 'https://localhost:3443/entry/?billing=stable', now: () => clock });
  const A = { spid: 'A', uid: 'a', wallet: '0xa', item: 1 };
  return { db, pay, delivered, s, shop, A, B: { spid: 'B', uid: 'b', wallet: '0xb', item: 1 }, tick: ms => { clock += ms; }, prod: i => db.t.get('mitemiru_products/pass2-no-' + i) };
}
test('settled only by server lookup; delivered once; stock moves once', async () => {
  const x = setup(), o = await x.shop.start(x.A); assert.equal(o.status, 'pending'); assert.equal(x.prod(1).reserved, 1); assert.ok((await x.shop.held()).has(1));
  assert.equal((await x.shop.start(x.A)).id, o.id);                       // もう一度押しても同じ注文
  await assert.rejects(x.shop.start({ ...x.A, item: 2 }), /STABLE_PENDING_OTHER/);
  await assert.rejects(x.shop.start(x.B), /SOLD_OUT/);
  await assert.rejects(x.shop.mine('B', o.id), /order_not_found/);
  for (const st of ['signed', 'issue_pending', 'deposit_confirmed', 'new_state']) { x.pay['pi_' + o.id].status = st; assert.equal((await x.shop.mine('A', o.id)).status, 'pending'); }
  x.s.down = true; assert.equal((await x.shop.mine('A', o.id)).status, 'pending'); x.s.down = false;
  x.pay['pi_' + o.id].status = 'settled'; await Promise.all([x.shop.mine('A', o.id), x.shop.sweep(), x.shop.mine('A', o.id)]);
  assert.equal((await x.shop.mine('A', o.id)).status, 'fulfilled'); assert.equal(x.delivered.length, 1); assert.deepEqual([x.prod(1).sold, x.prod(1).reserved], [1, 0]);
});
test('expired, canceled and failed release the pass; a new order can be made', async () => {
  for (const st of ['expired', 'canceled', 'failed']) { const x = setup(), o = await x.shop.start(x.A); x.pay['pi_' + o.id].status = st; await x.shop.sweep();
    assert.deepEqual([x.prod(1).sold, x.prod(1).reserved, x.delivered.length], [0, 0, 0]); assert.notEqual((await x.shop.start(x.A)).id, o.id); }
});
test('unknown outcome or a mismatched amount is held for review, never delivered', async () => {
  for (const bad of [{ status: 'nonce_conflict' }, { status: 'settled', amountJpy: '200' }, { status: 'settled', orderId: 'other' }]) { const x = setup(), o = await x.shop.start(x.A); Object.assign(x.pay['pi_' + o.id], bad); await x.shop.sweep();
    assert.equal((await x.shop.mine('A')).status, 'review'); assert.equal(x.delivered.length, 0); assert.equal(x.prod(1).reserved, 1); await assert.rejects(x.shop.start({ ...x.A, item: 2 }), /STABLE_PENDING_OTHER/); }
});
test('network failure keeps the same order; a clear refusal releases it; delivery is retried', async () => {
  const x = setup(); x.s.down = true; await assert.rejects(x.shop.start(x.A), /STABLE_UNREACHABLE/); const id = [...x.db.t.keys()].find(k => k.startsWith('phase02_stable_orders/')).split('/')[1];
  x.s.down = false; const o = await x.shop.start(x.A); assert.equal(o.id, id); assert.equal(x.prod(1).reserved, 1);
  x.s.noDeliver = true; x.pay['pi_' + id].status = 'settled'; assert.equal((await x.shop.mine('A')).status, 'paid'); x.s.noDeliver = false; await x.shop.sweep(); assert.equal(x.delivered.length, 1);
  const y = setup(); y.s.reject = 'merchant/domain_required'; await assert.rejects(y.shop.start(y.A), /STABLE_NOT_READY/); assert.equal(y.prod(1).reserved, 0);
  const z = setup(); z.s.down = true; await assert.rejects(z.shop.start(z.A)); z.tick(900001); await z.shop.sweep(); assert.equal(z.prod(1).reserved, 0);
});
test('double click makes one order; no key means not ready', async () => {
  const x = setup(), r = await Promise.allSettled([x.shop.start(x.A), x.shop.start(x.A)]); assert.ok(r.some(v => v.status === 'fulfilled')); assert.equal(Object.keys(x.pay).length, 1); assert.equal(x.prod(1).reserved, 1);
  await assert.rejects(stableShop({ db: memory(), sale: {}, client: null, returnUrl: 'https://localhost:3443/' }).start(x.A), /STABLE_NOT_READY/);
});
test('API request shape and webhook signature', async () => {
  let seen; const c = stableClient({ apiKey: 'stblpay_x', fetchImpl: async (u, o) => { seen = { u, o }; return { ok: true, json: async () => ({}) }; } });
  await c.create({ amountJpy: '2000', orderId: 'o', returnUrl: 'https://e/' }); assert.equal(seen.u, 'https://api.sandbox.stbl-pay.com/payment_intents'); assert.equal(seen.o.headers['x-stbl-api-key'], 'stblpay_x');
  const raw = Buffer.from('{"id":"e"}'), t = 1700000000, k = 'whsec_test', sig = s => createHmac('sha256', s).update(t + '.').update(raw).digest('hex');
  assert.ok(verifySignature(raw, `t=${t},v1=${sig('old')},v1=${sig(k)}`, k, t * 1000)); assert.ok(!verifySignature(Buffer.from('{}'), `t=${t},v1=${sig(k)}`, k, t * 1000));
  assert.ok(!verifySignature(raw, `t=${t},v1=${sig(k)}`, k, (t + 301) * 1000)); assert.ok(!verifySignature(raw, `t=${t},v1=zz`, k, t * 1000));
});
test('live: only the live address, only a live checkout page, no test mark on the order', async () => {
  const { liveClient, liveCheckout } = require('./stable-pay.cjs');
  assert.equal(liveClient({}), null); assert.equal(liveClient({ SCHOOLPARK_STBLPAY_KEY: 'x' }), null); assert.equal(liveClient({ PREVIEW_STBLPAY_KEY_FILE: '/x', PREVIEW_STBLPAY_PORT: '1234' }), null);
  assert.equal(liveClient({ SCHOOLPARK_STBLPAY_KEY: 'stblpay_abc' }).live, true); assert.equal(stableClient({ apiKey: 'stblpay_x' }).live, false);
  for (const u of ['https://app.stbl-pay.com/pay/1', 'https://stbl-pay.com/x']) assert.ok(liveCheckout(new URL(u)), u);
  for (const u of ['http://app.stbl-pay.com/', 'https://app.sandbox.stbl-pay.com/', 'https://sandbox.stbl-pay.com/', 'https://stbl-pay.com.evil.example/', 'https://evilstbl-pay.com/', 'https://a@app.stbl-pay.com/', 'https://app.stbl-pay.com:8443/']) assert.ok(!liveCheckout(new URL(u)), u);
  assert.ok(!liveCheckout(undefined));
  const x = setup(), mk = url => stableShop({ db: x.db, sale: { stock: async () => ({ 1: 1, 2: 1 }), deliver: async () => { throw Error('AWAITING_HAND'); } }, returnUrl: 'https://e.example/entry/', client: { live: true, get: async () => null, create: async o => ({ paymentIntentId: 'pi_' + o.orderId, checkoutUrl: url }) } });
  await assert.rejects(mk('https://app.sandbox.stbl-pay.com/pay/1').start(x.A), /STABLE_UNREACHABLE/);
  const o = await mk('https://app.stbl-pay.com/pay/1').start(x.A); assert.equal(o.status, 'pending'); assert.ok(!('testNetwork' in x.db.t.get('phase02_stable_orders/' + o.id)));
});
test('live notice: signature first, a trial notice changes nothing, the body is never believed', async () => {
  const { webhook } = require('./stable-pay.cjs'), k = 'whsec_t', seen = [], notified = async id => { seen.push(id); };
  const go = (o, key = k, secret = k, n = notified) => { const raw = Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)), t = Math.floor(Date.now() / 1000); return webhook({ raw, secret, notified: n, header: `t=${t},v1=${createHmac('sha256', key).update(t + '.').update(raw).digest('hex')}` }); };
  const e = { id: 'e', type: 'payment.settled', data: { payment_intent_id: 'pi_1' } };
  assert.equal(await go(e, 'whsec_other'), 401); assert.equal(await go(e, k, ''), 401); assert.equal(await webhook({ raw: Buffer.from('{}'), secret: k, notified }), 401); assert.equal(await go('{'), 400);
  assert.equal(await go({ ...e, test: true }), 200); assert.equal(await go({ ...e, type: 'something.new' }), 200); assert.deepEqual(seen, []);
  assert.equal(await go(e), 200); assert.equal(await go(e), 200); assert.deepEqual(seen, ['pi_1', 'pi_1']); assert.equal(await go(e, k, k, async () => { throw Error('db'); }), 503);
  // 「払われた」と言われても、照会で払われていなければ進まない
  const x = setup(), o = await x.shop.start(x.A), pi = 'pi_' + o.id; assert.equal(await x.shop.notified(pi), true); assert.equal((await x.shop.mine('A')).status, 'pending'); assert.equal(x.delivered.length, 0);
  x.pay[pi].status = 'settled'; await Promise.all([x.shop.notified(pi), x.shop.notified(pi)]); assert.equal((await x.shop.mine('A')).status, 'fulfilled'); assert.equal(x.delivered.length, 1); assert.deepEqual([x.prod(1).sold, x.prod(1).reserved], [1, 0]);
  assert.equal(await x.shop.notified('pi_unknown'), false); assert.equal(await x.shop.notified({ a: 1 }), false);
});
