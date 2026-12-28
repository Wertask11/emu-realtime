'use strict';
/* すてぶるペイ（STBLpay・合同会社暗号屋）で公式パス第二弾を買う（2026-12-25 創業者指示）。確認環境は Sandbox、本番の入口（live.cjs）は本番の接続先。どちらにつなぐかは鍵と一緒に決まり、混ざらない。
   仕様: https://stbl-pay.com/docs/ （決済を作る → 購入者を決済ページへ → 状態照会で settled を確かめる）
   - 支払い済みにするのは、サーバーの照会で settled・金額・注文番号がそろったときだけ。戻り先の URL は証拠にしない。
   - 銀行振込は時間がかかり、お店からは取り消せない。決済の結末が出るまで、その子は取り置いたままにする。
   - nonce_conflict と知らない値は「確認中」。自動で渡さず、作り直さない。
   - 届けるのはカードと同じ「届ける役」（sale-chain の deliver）。同じ注文では二度渡さない。 */
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { pass2Guard } = require('../../backend/phase02/pass2-guard');
const API = 'https://api.sandbox.stbl-pay.com', CHECKOUT = 'https://app.sandbox.stbl-pay.com', PRICE = '2000';
const LIVE_API = 'https://api.stbl-pay.com';
// 決済ページは応答の checkoutUrl をそのまま使う（公式の決まり）。すてぶるペイ以外の場所へは送らない
const liveCheckout = u => u?.protocol === 'https:' && !u.port && !u.username && /^(?:[a-z0-9-]+\.)*stbl-pay\.com$/.test(u.hostname) && !/(?:^|\.)sandbox\./.test(u.hostname);
const LOST = ['failed', 'expired', 'canceled'], OPEN = ['creating', 'pending', 'review', 'paid'];
const fault = (status, message) => Object.assign(Error(message), { status });

function stableClient({ apiKey, base = API, fetchImpl = fetch }) {
  async function call(path, body) {
    let r, v;
    try {
      r = await fetchImpl(base + path, { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'x-stbl-api-key': apiKey, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      v = await r.json();
    } catch { throw fault(503, 'STABLE_UNREACHABLE'); }   // 結果が分からない。失敗とはしない
    if (!r.ok) throw Object.assign(fault(r.status, 'STABLE_REJECTED'), { code: String(v?.code || '').slice(0, 80) });
    return v;
  }
  return { live: base === LIVE_API, create: o => call('/payment_intents', o), get: id => call('/payments/' + encodeURIComponent(id)) };
}

// 本番の Webhook 用（公式の署名検証と同じ決まり: HMAC-SHA256("<t>.<raw>")・ずれ 300 秒・v1 は複数届くことがある）
function verifySignature(raw, header, secret, now = Date.now()) {
  if (!Buffer.isBuffer(raw) || typeof header !== 'string' || !secret) return false;
  const parts = header.split(',').map(p => p.trim()), ts = parts.filter(p => p.startsWith('t='));
  if (ts.length !== 1 || !/^\d{1,12}$/.test(ts[0].slice(2)) || Math.abs(Math.floor(now / 1000) - Number(ts[0].slice(2))) > 300) return false;
  const want = createHmac('sha256', secret).update(ts[0].slice(2) + '.').update(raw).digest();
  return parts.filter(p => p.startsWith('v1=')).some(p => /^[0-9a-fA-F]{64}$/.test(p.slice(3)) && timingSafeEqual(want, Buffer.from(p.slice(3), 'hex')));
}

function stableShop({ db, sale, onArrived = async () => {}, client, returnUrl, now = Date.now }) {
  const orders = db.collection('phase02_stable_orders'), product = id => db.collection('mitemiru_products').doc('pass2-no-' + id);
  const view = o => ({ id: o.id, item: o.item, status: o.status, checkoutUrl: o.status === 'pending' ? o.checkoutUrl : null, createdAtMs: o.createdAtMs });
  const home = new URL(returnUrl).origin;   // テスト用の網は入口のアドレスごとに別なので、注文も分ける
  const all = async () => (await orders.where('status', 'in', OPEN).get()).docs.map(d => d.data()).filter(o => o.origin === home);

  // 取り置きをはずす・売れたにする。結末は一度だけ効く
  const close = (id, status, patch = {}) => db.runTransaction(async tx => {
    const o = (await tx.get(orders.doc(id))).data(); if (!o || !['creating', 'pending', 'review'].includes(o.status)) return o;
    const p = (await tx.get(product(o.item))).data() || {}, paid = status === 'paid';
    tx.set(product(o.item), { reserved: Math.max(0, Number(p.reserved || 0) - 1), ...(paid ? { sold: Number(p.sold || 0) + 1 } : {}) }, { merge: true });
    const next = { ...patch, status, closedAtMs: now() }; tx.set(orders.doc(id), next, { merge: true });
    return { ...o, ...next };
  });

  async function start({ spid, uid, wallet, item }) {
    if (!client) throw fault(503, 'STABLE_NOT_READY');
    if (!Number.isInteger(item) || item < 1 || item > 99) throw fault(400, 'bad_item');
    const mine = (await all()).filter(o => o.spid === spid);
    // 届いていない注文があるうちは新しく作らない（支払い済みでお届け待ちのときも。二重払いを防ぐ。2026-12-28 監査 A1-002）
    let o = mine.find(x => x.item === item);
    if (!o && mine.length) throw fault(409, 'STABLE_PENDING_OTHER');
    if (o && o.status !== 'creating') return view(await check(o.id, spid));
    if (!o) {
      if (!(await sale.stock())[item]) throw fault(409, 'SOLD_OUT');
      const id = randomBytes(20).toString('hex');
      o = { id, spid, uid, wallet, item, amount: PRICE, status: 'creating', createdAtMs: now(), ...(client.live ? {} : { testNetwork: true }), origin: home };
      await db.runTransaction(async tx => {
        const p = (await tx.get(product(item))).data();
        const hold = await pass2Guard(db).reserve(tx, spid, id, { home: client.live ? null : home });   // カードの注文も、同時に 2 回押したときも、ここで止まる
        if (!p || p.status !== 'live') throw fault(409, 'NOT_FOR_SALE');
        if (Number(p.stock) - Number(p.sold || 0) - Number(p.reserved || 0) <= 0) throw fault(409, 'SOLD_OUT');
        tx.set(product(item), { reserved: Number(p.reserved || 0) + 1 }, { merge: true });
        hold(); tx.create(orders.doc(id), o);
      });
    }
    let v;
    try { v = await client.create({ amountJpy: PRICE, orderId: o.id, returnUrl }); }
    catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) await close(o.id, 'failed', { reason: e.code || 'rejected' });   // はっきり断られた: 取り置きをはずす。通信の失敗は同じ番号でやり直す
      if (/amount_below|domain_required|api_key|suspended/.test(e.code || '')) throw fault(503, 'STABLE_NOT_READY');
      throw e.status === 503 || e.status === 429 ? fault(503, 'STABLE_UNREACHABLE') : fault(409, 'STABLE_REJECTED');
    }
    let url; try { url = new URL(v.checkoutUrl); } catch { /* 下で止める */ }
    if (typeof v.paymentIntentId !== 'string' || !(client.live ? liveCheckout(url) : url?.origin === CHECKOUT)) throw fault(503, 'STABLE_UNREACHABLE');
    await db.runTransaction(async tx => {
      const cur = (await tx.get(orders.doc(o.id))).data();
      if (cur.status === 'creating') tx.set(orders.doc(o.id), { status: 'pending', paymentIntentId: v.paymentIntentId, checkoutUrl: url.href }, { merge: true });
    });
    return view(await check(o.id, spid));
  }

  async function deliver(o) {
    try {
      const r = await sale.deliver(o.item, o.wallet, 'stable:' + o.id);
      await onArrived(o);   // 「いま持っている人」の一覧に載せてから、お届け済みにする
      const patch = { status: 'fulfilled', delivery: { to: o.wallet, atMs: now(), ...(r.txHash ? { txHash: r.txHash } : {}) } };
      await orders.doc(o.id).set(patch, { merge: true }); return { ...o, ...patch };
    } catch { return o; }   // 支払い済みのまま残し、次の見回りでやり直す
  }

  // 1 件を確かめて、結末が出ていれば進める。spid を渡したときは本人の注文だけ
  async function check(id, spid = null) {
    if (!/^[a-f0-9]{40}$/.test(String(id))) throw fault(400, 'bad_order');
    let o = (await orders.doc(id).get()).data(); if (!o || (spid && o.spid !== spid)) throw fault(404, 'order_not_found');
    if (['pending', 'review'].includes(o.status) && client) {
      let v = null; try { v = await client.get(o.paymentIntentId); } catch { /* 照会の失敗を支払いの失敗にしない */ }
      if (v) {
        const same = v.paymentIntentId === o.paymentIntentId && v.orderId === o.id && String(v.amountJpy) === o.amount;
        if (same && v.status === 'settled') o = await close(id, 'paid', { txHash: v.txHash || null, feeJpy: String(v.feeJpy ?? ''), paidAtMs: now() });
        else if (same && LOST.includes(v.status)) o = await close(id, v.status, { reason: String(v.failedReason || '').slice(0, 80) });
        else if (!same || v.status === 'nonce_conflict') { await orders.doc(id).set({ status: 'review' }, { merge: true }); o = { ...o, status: 'review' }; }
      }
    }
    // 決済を作れたか分からないまま 15 分: 購入者は決済ページを受け取っていないので、払われることはない
    else if (o.status === 'creating' && o.createdAtMs < now() - 900000) o = await close(id, 'failed', { reason: 'not_created' });
    return o.status === 'paid' ? deliver(o) : o;
  }

  async function mine(spid, id) {
    if (id) return view(await check(id, spid));
    const rows = (await orders.where('spid', '==', spid).get()).docs.map(d => d.data()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    const here = rows.filter(x => x.origin === home), o = here.find(x => OPEN.includes(x.status)) || here.find(x => x.status === 'fulfilled' && x.delivery?.atMs > now() - 86400000);   // 閉じている間に届いた分も、1 日は結果を見せる
    return o ? view(await check(o.id, spid)) : null;
  }
  // 取り置き中の子（ほかの方法で買われないようにする）
  const held = async () => new Set((await all()).map(o => o.item));
  // 画面に出す用（照会はしない）
  const open = async spid => { const o = (await all()).find(x => x.spid === spid); return o ? { item: o.item, status: o.status, delay: o.passDelay || null } : null; };
  let busy = false;
  async function sweep() {   // 画面を閉じた人の分。通知が無くても、ここで届く
    if (busy) return 0; busy = true;
    try { let n = 0; for (const o of await all()) { try { if ((await check(o.id)).status !== o.status) n++; } catch { /* 次の回 */ } } return n; } finally { busy = false; }
  }
  // お知らせ（Webhook）: 中身は信じず、その注文をサーバーから照会し直すきっかけにだけ使う。何度届いても同じ
  async function notified(paymentIntentId) {
    if (typeof paymentIntentId !== 'string' || !paymentIntentId || paymentIntentId.length > 200) return false;
    const d = (await orders.where('paymentIntentId', '==', paymentIntentId).limit(1).get()).docs[0]; if (!d || d.data().origin !== home) return false;
    await check(d.data().id); return true;
  }
  return { ready: !!client, start, mine, held, open, sweep, notified };
}

// 鍵のファイルがあるときだけ使える。自動検査は、この PC の中の代役（番号だけ指定）につなぐ
function clientFromEnv(env = process.env) {
  try {
    const key = require('node:fs').readFileSync(env.PREVIEW_STBLPAY_KEY_FILE || '', 'utf8').trim();
    const port = /^\d{4,5}$/.test(env.PREVIEW_STBLPAY_PORT || '') ? env.PREVIEW_STBLPAY_PORT : '';
    return /^stblpay_[A-Za-z0-9_-]+$/.test(key) ? stableClient({ apiKey: key, ...(port ? { base: 'http://127.0.0.1:' + port } : {}) }) : null;
  } catch { return null; }
}
// 本番: 環境変数の鍵だけ。sandbox の鍵や番号の指定は使わない
function liveClient(env = process.env) {
  const key = String(env.SCHOOLPARK_STBLPAY_KEY || '').trim();
  return /^stblpay_[A-Za-z0-9_-]+$/.test(key) ? stableClient({ apiKey: key, base: LIVE_API }) : null;
}
// お知らせの受け口。署名 → 試しの通知か → 自分の注文か、の順に確かめる。確かめ直しに失敗したら 503（すてぶるペイが送り直す）
async function webhook({ raw, header, secret, notified }) {
  if (!secret || !verifySignature(raw, header, secret)) return 401;
  let v; try { v = JSON.parse(raw.toString('utf8')); } catch { return 400; }
  if (!v || typeof v !== 'object' || v.test === true) return 200;
  if (!/^payment\.(?:settled|failed|canceled|expired)$/.test(String(v.type || ''))) return 200;
  try { await notified(v.data?.payment_intent_id); return 200; } catch { return 503; }
}
module.exports = { liveClient, webhook, liveCheckout, stableClient, stableShop, verifySignature, clientFromEnv, CHECKOUT };
