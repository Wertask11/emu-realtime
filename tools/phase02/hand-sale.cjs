'use strict';
/* 公式パス第二弾を、運営が自分のウォレット（OpenSea）から送って渡す（2026-12-27 創業者「A で行く」）。
   サーバーは資産を動かさない・鍵を持たない。支払い済みの注文を運営の一覧に出し、
   Polygon を読んで「その番号のパスが、買った人の受け取りアドレスにある」ときだけ、届いたことにする。
   第二弾は 1 番号につき 1 体だけなので、番号とアドレスがそろえば取り違えはない。 */
const ABI = ['function balanceOf(address,uint256) view returns (uint256)', 'function balanceOfBatch(address[],uint256[]) view returns (uint256[])'];
const waitingFault = () => Object.assign(Error('AWAITING_HAND'), { status: 409 });

function handSale({ ethers, provider, contract, holder, ids, price = '2000', chainId = 137, held = ids, extra = {} }) {
  const pass = new ethers.Contract(contract, ABI, provider);
  // 売れるのは、いま運営のウォレットにある番号だけ。OpenSea などで先に売れたものは自動で外れる
  async function stock() {
    const n = await pass.balanceOfBatch(ids.map(() => holder), ids), out = {};
    ids.forEach((id, i) => { out[id] = n[i].isZero() ? 0 : 1; }); return out;
  }
  async function deliver(id, to) {
    if (!ids.includes(id) || !ethers.utils.isAddress(to)) throw Object.assign(Error('BAD_DELIVERY'), { status: 400 });
    if ((await pass.balanceOf(to, id)).isZero()) throw waitingFault();   // まだ送られていない
    return { ok: true, block: await provider.getBlockNumber(), txHash: null };
  }
  // そのウォレットがいま持っている第二弾の番号（売り終えた番号も含む）
  async function holding(wallet) { const n = await pass.balanceOfBatch(held.map(() => wallet), held); return held.filter((_, i) => !n[i].isZero()); }
  return { hand: true, stock, deliver, holding, info: () => ({ chainId, pass: contract, price: String(price), hand: true }),
    rpc: async () => { throw Object.assign(Error('JPYC_PAUSED'), { status: 409 }); }, faucet: async () => { throw Object.assign(Error('JPYC_PAUSED'), { status: 409 }); },
    confirmBuy: async () => { throw Object.assign(Error('JPYC_PAUSED'), { status: 409 }); }, buyItem: () => 0, ...extra };
}

/* 運営が送る注文の一覧と、届いたかの見回り。カード（mitemiru_orders）とすてぶるペイ（phase02_stable_orders）をまとめて扱う */
function handOrders({ db, sale, innerWallet, canReceive = async () => true, onArrived = async () => {}, nameOf, origin, now = Date.now }) {
  // 確認環境は入口のアドレスごとにテスト用の網が別なので、その入口で受け取りを始めた注文だけ。本番は支払い済みの全部
  const ours = o => !sale.testNetwork || o.passOrigin === origin;
  const cards = db.collection('mitemiru_orders'), stables = db.collection('phase02_stable_orders');
  const number = o => Number(/^pass2-no-(\d+)$/.exec(String(o.productId || ''))?.[1] || 0);
  // 受け取りアドレスは、最初に決まったものから変えない（送ったあとに変わると確かめられない）
  async function cardTo(id, o) {
    if (o.passTo) return o.passTo;
    const to = await innerWallet(o.passportId); if (!to) return null;
    return db.runTransaction(async tx => { const cur = (await tx.get(cards.doc(id))).data(); if (cur.passTo) return cur.passTo; tx.set(cards.doc(id), { passTo: to, passOrigin: origin }, { merge: true }); return to; });
  }
  // 1 件のカード注文を確かめる。届いていれば記録する
  async function checkCard(id, o) {
    if (o.passDelivery) return { arrived: true, item: number(o) };
    const to = await cardTo(id, o); if (!to) return { arrived: false, item: number(o), to: null };
    try { const r = await sale.deliver(number(o), to); await onArrived(o.passportId, to, number(o), id); await cards.doc(id).set({ passDelivery: { to, byHand: true, block: r.block, txHash: r.txHash, atMs: now(), origin, ...(sale.testNetwork ? { testNetwork: true } : {}) } }, { merge: true }); return { arrived: true, item: number(o), to }; }
    catch (e) { if (e.message !== 'AWAITING_HAND') throw e; return { arrived: false, item: number(o), to }; }
  }
  const openCards = async () => (await cards.where('method', '==', 'jpy_card').where('status', '==', 'paid').get()).docs.map(d => [d.id, d.data()]).filter(([, o]) => number(o) && !o.passDelivery && ours(o));
  async function list() {
    const rows = [];
    for (const [id, o] of await openCards()) { const r = await checkCard(id, o).catch(() => ({ arrived: false, to: o.passTo || null, unread: true })); if (!r.arrived) rows.push({ id, how: 'card', item: number(o), to: r.to || null, spid: o.passportId, paidAtMs: o.paidAtMs || o.createdAtMs || 0, unread: !!r.unread, delay: o.passDelay || null }); }
    for (const d of (await stables.where('status', '==', 'paid').get()).docs) { const o = d.data(); if (o.origin === origin) rows.push({ id: o.id, how: 'stable', item: o.item, to: o.wallet, spid: o.spid, paidAtMs: o.paidAtMs || o.closedAtMs || o.createdAtMs, unread: false, delay: o.passDelay || null }); }
    // 送る直前にもう一度: 本人が鍵を持つと確かめられない送り先は、画面に出さない（送るボタンも出ない）
    for (const r of rows) if (r.to && !await canReceive(r.spid, r.to).catch(() => false)) { r.to = null; r.blocked = true; }
    for (const r of rows) r.name = await nameOf(r.spid).catch(() => '');
    return rows.sort((a, b) => a.paidAtMs - b.paidAtMs);
  }
  // 本人の「お届け待ち」。カードの注文だけ（すてぶるペイは stable-status が見る）
  async function mine(spid) { return (await openCards()).filter(([, o]) => o.passportId === spid).map(([id, o]) => ({ id, item: number(o), how: 'card', delay: o.passDelay || null }))[0] || null; }
  async function sweep() { let n = 0; for (const [id, o] of await openCards()) if ((await checkCard(id, o).catch(() => null))?.arrived) n++; return n; }
  // 当日中に送れないとき、理由を買った人の「お届けの状況」に出す。書けるのは、支払い済みでまだ届いていない注文だけ。空にすると消える
  async function delay(id, text) {
    const t = String(text || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 300), o = (await list()).find(x => x.id === id);
    if (!o) throw Object.assign(Error('order_not_found'), { status: 404 });
    await (o.how === 'card' ? cards : stables).doc(id).set({ passDelay: t ? { text: t, atMs: now() } : null }, { merge: true });
  }
  return { list, mine, sweep, checkCard, delay };
}
module.exports = { handSale, handOrders };
