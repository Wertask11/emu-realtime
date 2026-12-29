'use strict';
/* 公式パス第二弾は、届くまで 1 人 1 件（2026-12-28 第1回監査 A1-002「手渡し待ちの人がすてぶるペイで別番号を注文できる」）。
   カードとすてぶるペイは注文の置き場所が別なので、本人ごとの 1 枚の札（phase02_stable_locks）を両方が同じ取引の中で読み書きする。
   札だけに頼らない: 札が無かったころの注文と、札が指していない注文も、注文そのものを読んで確かめる。 */
const { createHash } = require('node:crypto');
const STABLE_OPEN = ['creating', 'pending', 'review', 'paid'];
const fault = () => Object.assign(Error('STABLE_PENDING_OTHER'), { status: 409 });
const isPass2 = o => /^pass2-no-\d+$/.test(String(o?.productId || ''));
const cardOpen = o => isPass2(o) && (o.status === 'pending_payment' || o.status === 'paid' && !o.passDelivery);

function pass2Guard(db) {
  const locks = db.collection('phase02_stable_locks'), cards = db.collection('mitemiru_orders'), stables = db.collection('phase02_stable_orders');
  /* 取引の中で呼ぶ（読むだけ）。終わっていない注文があれば止める。無ければ、札を書く関数を返す（書くのは、ほかの読み取りが済んでから）。
     home: 確認環境は入口のアドレスごとにテスト用の網が別なので、その入口の注文だけを数える。本番は渡さない＝全部 */
  async function reserve(tx, spid, id, { home = null } = {}) {
    if (!spid) throw fault();
    const lock = locks.doc(createHash('sha256').update(spid).digest('hex'));
    await tx.get(lock);   // 同時に 2 つ来たとき、片方だけを通すための読み取り
    const [c, s] = await Promise.all([tx.get(cards.where('passportId', '==', spid)), tx.get(stables.where('spid', '==', spid))]);
    if (c.docs.some(d => d.id !== id && cardOpen(d.data()) && (!home || !d.data().passOrigin || d.data().passOrigin === home))) throw fault();
    if (s.docs.some(d => d.id !== id && STABLE_OPEN.includes(d.data().status) && (!home || d.data().origin === home))) throw fault();
    return () => tx.set(lock, { orderId: id });
  }
  return { reserve };
}
module.exports = { pass2Guard, isPass2 };
