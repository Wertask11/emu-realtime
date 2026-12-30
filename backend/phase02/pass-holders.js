'use strict';
/* 公式パスを「いま持っている人」の一覧（paid_users）を正しく保つ（2026-12-27 創業者「のせていいよ」「持ってる人だけ　持ってたの過去形は通用しない」）。
   - 第二弾（Polygon で読める）: 届いたと確かめられたら載せる。手放したら外す。印は source:'pass2'。
     今の Emu の判定は一覧にあるかだけを見る（Firestore ルールと答えをそろえる）。手放した人は 5 分ごとの見回りが外す。
     City の入場（holds）だけは 60 秒ごとに Polygon で確かめ直し、読めない間は「持っている」としない（記録は残す）。
   - HEXA の分と前からの記録（印なし）: HEXA が預かっていてチェーンでは誰のものか読めない。運営が一覧から外す（release）。
   - 投稿などの Firestore ルールは、ログインの名義（ches_accounts の walletAddress・chesAddress）だけを見る。
     だから届け先のウォレットと一緒に、同じ人の名義も載せる。paid_users は誰でも読めるので、どの名義が誰のウォレットかは書かない。
     つながりはサーバーだけの phase02_pass_holders に置く。
   鍵も署名も使わない。資産は動かさない。 */
const FRESH_MS = 60000, ADDR = /^0x[0-9a-f]{40}$/, low = v => String(v || '').trim().toLowerCase();
const readers = new WeakMap();   // db → いま持っているかを読む関数（wallet → [持っている番号]。読めなければ投げる）

const watchers = new WeakMap();   // db → 一覧が変わったときに呼ぶもの

const isPass2 = snap => Boolean(snap && snap.exists && typeof snap.data === 'function' && (snap.data() || {}).source === 'pass2');

function passHolders(db, { identity, now = Date.now } = {}) {
  const book = db.collection('phase02_pass_holders'), list = db.collection('paid_users'), past = db.collection('phase02_pass_released');

  // 同じ人の名義。届け先のウォレットと、ログイン方法ごとの Emu の名義
  async function namesOf(spid, wallet) {
    const out = new Set([wallet]), person = identity && spid ? await identity.readIdentity(spid) : null;
    for (const l of person?.links || []) {
      if (l?.kind !== 'fb' || !l.subject) continue;
      const a = (await db.collection('ches_accounts').doc(l.subject).get()).data() || {};
      // まだ Emu を開いていない人は記録が無い。名義はログイン番号から決まるので先に載せる
      for (const v of [a.walletAddress, a.chesAddress, require('../verified-platform').deriveAddress(l.subject)]) if (ADDR.test(low(v))) out.add(low(v));
    }
    return [...out];
  }
  const tell = spid => (watchers.get(db) || []).forEach(f => { try { f(spid); } catch { } });
  async function put(wallet, spid, items, orders = []) {
    const names = await namesOf(spid, wallet), t = now();
    await db.runTransaction(async tx => {
      const cur = (await tx.get(book.doc(wallet))).data() || {}, rows = await Promise.all(names.map(n => tx.get(list.doc(n))));
      const gone = (cur.keys || []).filter(k => !names.includes(k)), goneRows = await Promise.all(gone.map(k => tx.get(list.doc(k))));
      const mine = names.filter((n, i) => !rows[i].exists || isPass2(rows[i]));   // 前からの記録には触らない
      mine.forEach(n => { if (!rows[names.indexOf(n)].exists) tx.set(list.doc(n), { source: 'pass2', addedAtMs: t }); });
      goneRows.forEach((r, i) => { if (isPass2(r)) tx.delete(list.doc(gone[i])); });   // 連携が外れた名義
      tx.set(book.doc(wallet), { wallet, spid: spid || '', items, orders: [...new Set([...(cur.active ? cur.orders || [] : []), ...orders])], keys: mine, active: true, checkedAtMs: t, addedAtMs: cur.active ? cur.addedAtMs || t : t });
    });
  }
  async function drop(wallet) {
    // 同じ人の別のウォレットに第二弾が残っているときは、その名義は外さない
    const others = (await book.where('active', '==', true).get()).docs.map(d => d.data()).filter(o => o.wallet !== wallet).flatMap(o => o.keys || []);
    await db.runTransaction(async tx => {
      const cur = (await tx.get(book.doc(wallet))).data(); if (!cur?.active) return;
      const rows = await Promise.all((cur.keys || []).map(n => tx.get(list.doc(n))));
      rows.forEach((r, i) => { if (isPass2(r) && !others.includes(cur.keys[i])) tx.delete(list.doc(cur.keys[i])); });
      tx.set(book.doc(wallet), { ...cur, active: false, keys: [], items: [], releasedAtMs: now(), checkedAtMs: now() });
    });
  }
  // 届いたと確かめた直後に呼ぶ。失敗したら投げる（お届けの記録より先に載せ、次の見回りでやり直せる）
  async function arrived(spid, to, item, order) {
    const wallet = low(to); if (!ADDR.test(wallet)) throw Error('BAD_HOLDER');
    const cur = (await book.doc(wallet).get()).data();
    await put(wallet, spid, [...new Set([...(cur?.active ? cur.items : []), Number(item)])], order ? [String(order)] : []);
    tell(spid);
  }
  // 1 つのウォレットを確かめ直す。true / false（手放した）/ null（読めない）
  async function recheck(rec) {
    const read = readers.get(db); if (!read) return null;
    let items; try { items = await read(rec.wallet); } catch { return null; }
    if (items.length) { await put(rec.wallet, rec.spid, items); return true; }
    await drop(rec.wallet); tell(rec.spid); return false;
  }
  // 印のある記録が、いまも有効か
  async function holds(key, trouble) {   // trouble: 読めなかったことを知らせる（「持っていない」と分けるため）
    for (const d of (await book.where('keys', 'array-contains', low(key)).get()).docs) {
      const r = d.data(); if (!r.active) continue;
      // 読む口の無い試験用の Emu（3444）だけは、見回りの結果をそのまま使う
      if (now() - r.checkedAtMs < FRESH_MS || (!readers.has(db) && process.env.FIRESTORE_EMULATOR_HOST)) return true;
      const still = await recheck(r); if (still) return true; if (still === null && trouble) trouble();
    }
    return false;
  }
  async function sweep() {
    let out = 0;
    for (const d of (await book.where('active', '==', true).get()).docs) if (await recheck(d.data()).catch(() => null) === false) out++;
    return out;
  }

  /* 運営の画面: 印の無い持ち主（HEXA の分と前からの記録）。大文字まじりの同じアドレスは 1 件にまとめる */
  async function all() {
    const rows = new Map();
    for (const d of (await list.get()).docs) { const k = low(d.id), r = rows.get(k) || { address: k, pass2: false }; if (isPass2(d)) r.pass2 = true; rows.set(k, r); }
    const second = (await book.where('active', '==', true).get()).docs.map(d => d.data());
    const old = (await past.get()).docs.map(d => d.data()).filter(r => r.active);
    const ledger = [...rows.values()].filter(r => !r.pass2).map(r => r.address).sort(), figures = {}, names = {};
    for (const d of (await db.collection('phase02_pass_figures').get()).docs) figures[low(d.id)] = (d.data() || {}).skins || [];   // City で使える第一弾・第三弾の姿（運営が登録）
    // だれのウォレットかがわかるように、Emu の表示名を添える（運営の画面だけ）
    await Promise.all(ledger.flatMap(a => ['walletAddress', 'chesAddress'].map(async f => { const d = (await db.collection('ches_accounts').where(f, '==', a).limit(1).get()).docs[0], n = d && String((d.data() || {}).displayName || '').slice(0, 30); if (n) names[a] = names[a] || n; })));
    return { ledger, names, figures: Object.fromEntries(ledger.filter(a => figures[a]?.length).map(a => [a, figures[a]])), second: second.map(r => ({ address: r.wallet, items: r.items })), released: old.map(r => ({ address: r.address, atMs: r.atMs })) };
  }
  // 手放した人を外す。元の記録は phase02_pass_released に残し、取り違えたら戻せる
  async function release(address, by) {
    const a = low(address); if (!ADDR.test(a)) throw Object.assign(Error('invalid_request'), { status: 400 });
    const docs = (await list.get()).docs.filter(d => low(d.id) === a && !isPass2(d));
    if (!docs.length) throw Object.assign(Error('holder_not_found'), { status: 404 });
    await db.runTransaction(async tx => {
      const cur = await Promise.all(docs.map(d => tx.get(list.doc(d.id))));
      tx.set(past.doc(a), { address: a, active: true, by: String(by || ''), atMs: now(), records: cur.filter(c => c.exists).map(c => ({ id: c.id, data: c.data() })) });
      cur.forEach(c => { if (c.exists) tx.delete(list.doc(c.id)); });
      tx.delete(db.collection('phase02_pass_figures').doc(a));   // 手放した人は、その姿も使えない
    });
  }
  async function restore(address) {
    const a = low(address);
    await db.runTransaction(async tx => {
      const r = ADDR.test(a) ? (await tx.get(past.doc(a))).data() : null; if (!r?.active) throw Object.assign(Error('holder_not_found'), { status: 404 });
      for (const x of r.records) tx.set(list.doc(x.id), x.data);
      tx.set(past.doc(a), { ...r, active: false, restoredAtMs: now() });
    });
  }
  return { arrived, holds, sweep, all, release, restore };
}
passHolders.useReader = (db, read) => readers.set(db, read);
passHolders.onChange = (db, f) => watchers.set(db, [...(watchers.get(db) || []), f]);
passHolders.isPass2 = isPass2;
module.exports = { passHolders };
