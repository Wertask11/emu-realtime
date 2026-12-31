/* 公式パス 第二弾の購入を、隔離環境で本当に進める（2026-12-24 第二工程 全残件。2026-12-23 創業者「方法１でやる」）。
   ここで動くのは、この PC の中のテスト用の網（chainId 31337）・テスト用 JPYC・テスト用パスだけ。本物の JPYC・カード請求・公式パスは動かない。
   - JPYC: パスポートのウォレット（鍵はこのブラウザの中だけ）で、値段ぶんの承認と購入に署名する。支払いと受け取りは 1 回の取引で同時に起きる。
   - カード: Stripe（テスト）の支払い確認のあと、SchoolPark の「届ける役」がパスポートのウォレットへ渡す。同じ注文では二度渡さない。
   サーバー: /staging/api/setup/sale-*（tools/phase02/sale-chain.cjs）。 */
(function (SP) {
  'use strict';
  var R = SP.real, LIVE = !!window.SP_LIVE; if (!R || !R.lib) return;   // 本番では、サーバーが販売を始めているとき（auth-config の sale）だけ動く。JPYC の直接払いは出さない
  var L = R.lib, O = SP.p2order, J = R.jpyc = { state: '' }, esc = L.esc;
  var api = function (p, d) { return L.api(L.NEW, p, d || {}); };
  var screen = function () { return document.body.getAttribute('data-screen'); };
  async function net() {
    var e = await L.I.ethers(), p = new e.providers.JsonRpcProvider({ url: 'about:blank' }, { chainId: J.info.chainId, name: 'schoolpark-test' });
    p.send = function (m, a) { return api('sale-rpc', { method: m, params: a || [] }).then(function (v) { return v.result; }); };
    return { e: e, p: p };
  }
  async function balance() { var x = await net(), c = new x.e.Contract(J.info.jpyc, ['function balanceOf(address) view returns (uint256)'], x.p); return +x.e.utils.formatUnits(await c.balanceOf(J.info.wallet), J.info.decimals); }
  async function prepare() {
    J.info = await api('sale-info'); if (J.info.hand) { J.state = 'paused'; return; } J.rec = await L.I.record(R.id);
    if (!J.info.wallet || !J.rec) { J.state = 'nowallet'; return; }
    J.bal = await balance(); J.state = !J.info.stock[O.item] ? 'taken' : J.bal >= +J.info.price ? 'ready' : 'short';
  }
  async function unlock(pw) {
    var rec = await L.I.record(R.id); if (!rec) throw Error('NO_INNER_WALLET');
    if (rec.kind === 'pw') { var f = document.getElementById('p2pw'); if (pw === undefined && (!f || !f.value)) throw Error('WRONG_PASSPHRASE'); if (pw === '') throw Error('NEED_PASSPHRASE'); return L.I.open(R.id, pw || f.value); }
    return L.I.open(R.id, await L.confirm(rec.cred));   // パスキーで本人確認（1 回）
  }
  async function pay() {
    var w = await unlock(), x = await net(); w = w.connect(x.p);
    if (w.address.toLowerCase() !== J.info.wallet) throw Error('OTHER_WALLET');
    var price = x.e.utils.parseUnits(J.info.price, J.info.decimals);
    var jp = new x.e.Contract(J.info.jpyc, ['function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)'], w);
    var sale = new x.e.Contract(J.info.sale, ['function buy(uint256,uint256)'], w);
    if ((await jp.allowance(w.address, J.info.sale)).lt(price)) await (await jp.approve(J.info.sale, price)).wait();   // 値段ぶんだけ（無制限の承認はしない）
    var tx = await sale.buy(O.item, price); await tx.wait();
    var r = await api('sale-confirm', { txHash: tx.hash }); J.got = { id: r.id, tx: tx.hash, how: 'jpyc' }; O.paid = O.sent = true; await L.who();
  }
  /* Pay（パスポート 5 ページ）の JPYC 払い: 注文 → 本人が署名して運営の受け取り先へ送る → サーバーが取引を確かめる */
  SP.book.src.payJpyc = async function (g, key, pw) {
    J.info = await api('sale-info'); if (!J.info.wallet) throw Error('NO_INNER_WALLET');
    var w = await unlock(pw || ''), shop = L.NEW.replace('setup/', 'phase02/shop/'), x = await net(); w = w.connect(x.p);
    if (await balance() < g.prices.JPYC) { await api('sale-faucet'); if (await balance() < g.prices.JPYC) throw Error('INSUFFICIENT_JPYC'); }
    var o = (await L.api(shop, 'orders', { method: 'jpyc', productId: g.id, requestId: key })).order;
    if (o.status !== 'paid') {
      if (!localStorage.getItem('spPayTx:' + o.id)) {
        var tx = await new x.e.Contract(J.info.jpyc, ['function transfer(address,uint256) returns (bool)'], w).transfer(o.jpyc.receiver, o.jpyc.amountWei);
        localStorage.setItem('spPayTx:' + o.id, tx.hash);   // 途中で閉じても「支払いを確かめる」で続きから
        await tx.wait();
      }
      await SP.book.src.payCheck(o.id);
    }
  };
  var H = { id: '' };   // お届け待ちのカードの注文
  // 運営が送る形の「お届け待ち」の文（カード・すてぶるペイ共通）
  function handView() {
    var h1 = document.querySelector('main .h1'), h = document.querySelector('.status b'), p = document.querySelector('.status p'); if (!h || !p) return;
    if (h1) h1.textContent = 'お届けを待っています'; h.textContent = 'お支払いを確認しました。運営が公式パスを送ります';
    p.textContent = 'お支払いを確認した当日中に、運営が 1 つずつ手で送ります。この画面を閉じても大丈夫です。もう一度支払う必要はありません。届くと、次に開いたときに City へ入れます。';
    document.querySelectorAll('main .small').forEach(function (n) { if (/マイページ/.test(n.textContent)) n.remove(); });
    var o = document.querySelector('[data-stable="open"]'); if (o) o.remove();
    var c = document.querySelector('[data-stable="check"]'); if (c && H.id) { c.removeAttribute('data-stable'); c.removeAttribute('data-go'); c.dataset.hand = '1'; } if (c) c.textContent = '届いたか確かめる';
    var id = R.run; api('sale-info').then(function (v) { if (id === R.run && screen() === '06/waiting') { delayNote(v); testSend(v); } }).catch(function () { });
  }
  /* 確認用の環境だけ（本番のサーバーは test を返さない・受け口も無い）: 運営の役も自分でできるように、送ったことにするボタンを出す */
  function testSend(v) {
    if (!v.test || document.getElementById('hdTest')) return; var x = document.createElement('div'), b = document.createElement('button'), p = document.createElement('p'); x.id = 'hdTest'; x.className = 'card cream stack-sm';
    p.className = 'small'; p.textContent = '（確認用）本番では、ここで運営が「送る公式パス」のページから送ります。いまは下のボタンが運営の代わりです。本物の公式パスは動きません。';
    b.type = 'button'; b.className = 'btn block'; b.textContent = '運営として送ったことにする（確認用）'; b.onclick = function () { b.disabled = true; b.textContent = '送っています…'; var id = R.run; api('card-test-send', {}).then(function () { return O.how === 'stable' ? stableLook() : cardDeliver(); }).then(function (to) { if (id === R.run && to !== '06/waiting') SP.walkReplace(to); else b.textContent = '送りました。まもなく届きます'; }, function (e) { b.disabled = false; b.textContent = '運営として送ったことにする（確認用）'; stableSay(L.say(e)); }); };
    x.appendChild(p); x.appendChild(b); document.querySelector('.status').insertAdjacentElement('afterend', x);
  }
  // 当日中に送れないとき、運営が書いた理由（/pass-orders から）
  function delayNote(v) {
    var n = ((v.cardOrder || v.stableOrder || {}).delay || {}).text, x = document.getElementById('hdDelay'); if (!n) { if (x) x.remove(); return; }
    if (!x) { x = document.createElement('div'); x.id = 'hdDelay'; x.className = 'quote'; x.style.padding = '14px 16px'; x.setAttribute('role', 'status'); document.querySelector('.status').insertAdjacentElement('afterend', x); }
    x.textContent = ''; var b = document.createElement('b'); b.textContent = '運営からのお知らせ（お届けの遅れ）'; var p = document.createElement('p'); p.textContent = n; p.style.overflowWrap = 'anywhere'; p.style.whiteSpace = 'pre-line'; x.appendChild(b); x.appendChild(p);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-hand]'); if (!b) return; e.preventDefault(); e.stopPropagation(); b.disabled = true; var id = R.run;
    cardDeliver().then(function (to) { if (id !== R.run) return; if (to !== '06/waiting') return SP.walkReplace(to); b.disabled = false; stableSay('まだ届いていません。もう少しお待ちください。'); }, function (x) { if (id !== R.run) return; b.disabled = false; stableSay(L.say(x)); });
  }, true);
  async function cardDeliver() {
    var id = H.id || (L.card.order && L.card.order.id) || sessionStorage.getItem('spDeliver'); if (!id) throw Error('CARD_NOT_PAID');
    sessionStorage.setItem('spDeliver', id);   // 途中で閉じても、同じ注文で受け取りをやり直せる
    var r = await api('card-deliver', { orderId: id }); O.item = r.id; O.how = 'card';
    if (r.waiting) { H.id = id; return '06/waiting'; }   // 運営が OpenSea から送る形: 届くまで「お届け待ち」
    sessionStorage.removeItem('spDeliver'); H.id = '';
    J.got = { id: r.id, how: 'card' }; O.sent = true; await L.who(); return '06/received';
  }
  function after(t) { var n = document.querySelector('.p2after'); if (n) n.textContent = t; }   // 読めていない残高を 0 と出さない
  function view() {
    var b = document.querySelector('[data-go="06/checking"]'); if (!b || screen() !== '06/pay') return;
    var p = document.querySelector('.status p'), h = document.querySelector('.status b'), pr = J.info ? (+J.info.price).toLocaleString() : '2,000';
    var t = { ready: ['2,000 JPYC を支払う（テスト用の網）', 'テスト用 JPYC です。パスキーで本人確認すると、支払いと受け取りが 1 回で進みます。残高 ' + (J.bal || 0).toLocaleString() + ' JPYC'],
      short: ['確認用の JPYC を受け取る', 'テスト用 JPYC が足りません（残高 ' + (J.bal || 0).toLocaleString() + ' / ' + pr + ' JPYC）。確認用の JPYC とガス代を、1 回だけ受け取れます。'],
      nowallet: ['支払いへ進めません', 'パスポートのウォレットがまだありません。パスポートの「ウォレット」で用意してから戻ってください。'],
      taken: ['この子は選べません', 'ほかの方が先に購入しました。別の子を選んでください。'],
      paused: ['JPYC での支払いは準備中です', 'JPYC をお持ちの方は、すてぶるペイで支払えます。'],
      login: ['支払いへ進めません', '先にパスポートを発行するか、ログインしてください。'] }[J.state] || ['支払いへ進めません', J.err || 'いま、販売の準備を確認できません。'];
    after(J.state === 'ready' ? (J.bal - J.info.price).toLocaleString() + ' JPYC' : J.state === 'short' ? '残高が足りません（いま ' + J.bal.toLocaleString() + ' JPYC）' : J.state === 'taken' ? '—' : '取得できません');
    if (h) h.textContent = J.state === 'ready' ? '金額と支払い先を確かめてください' : t[0]; if (p) p.textContent = t[1];
    b.textContent = t[0]; b.disabled = !(J.state === 'ready' || J.state === 'short'); b.dataset.rl = J.state === 'short' ? 'faucet' : 'jpyc'; if (!J.state) L.again(b);
    if (J.state === 'ready' && J.rec && J.rec.kind === 'pw' && !document.getElementById('p2pw')) b.closest('.row').insertAdjacentHTML('beforebegin', '<label class="field"><span>パスポートのウォレットの合言葉</span><input id="p2pw" type="password" autocomplete="current-password"></label>');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rl="faucet"],[data-rl="jpyc"]'); if (!b || screen() !== '06/pay') return;
    if (b.dataset.rl === 'faucet') { e.preventDefault(); e.stopPropagation(); b.disabled = true; b.textContent = '受け取っています…'; api('sale-faucet').then(prepare).catch(function (x) { J.state = ''; J.err = L.say(x); }).then(view); return; }
    J.go = true;
  }, true);

  /* すてぶるペイ（Sandbox）: 注文 → 決済ページ → サーバーが照会して settled を確かめ、カードと同じ役が届ける。振込待ちの間は 06/waiting */
  var T = R.stable = { go: false, order: null }, KEEP = 'spStable';
  function stableTo(o) {
    T.order = o; if (!o) throw Error('STABLE_ENDED'); O.item = o.item; O.how = 'stable';
    if (o.status === 'fulfilled') { localStorage.removeItem(KEEP); J.got = { id: o.item, how: 'stable' }; O.paid = O.sent = true; return L.who().then(function () { return '06/received'; }); }
    if (/failed|expired|canceled/.test(o.status)) { localStorage.removeItem(KEEP); throw Error('STABLE_ENDED'); }
    localStorage.setItem(KEEP, o.id); return '06/waiting';
  }
  // 支払いの画面のタブを閉じた人が、SchoolPark を開き直したときの戻り道。支払いの結果はサーバーに聞く（ここでは決めない）
  function stableBack() {
    var id = 'stBack', on = localStorage.getItem(KEEP) && L.query('billing') !== 'stable' && !/^06\//.test(screen() || ''), n = document.getElementById(id);
    if (!on) { if (n) n.remove(); return; } if (n) return;
    n = document.createElement('div'); n.id = id; n.setAttribute('role', 'status');
    n.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:center;width:max-content;max-width:calc(100% - 24px);padding:10px 16px;border:2px solid #2f2418;border-radius:14px;background:#fffdf7;color:#2f2418;font-size:.95rem';
    n.innerHTML = '<span>すてぶるペイのお支払いがあります。</span><a href="/entry/?billing=stable" style="display:inline-flex;align-items:center;min-height:44px;font-weight:700;color:#8a3416">結果を見る</a>';
    document.body.appendChild(n);
  }
  async function stableLook() { if (!J.info) J.info = await api('sale-info').catch(function () { return null; }); H.id = ''; return stableTo((await api('stable-status', { orderId: localStorage.getItem(KEEP) || undefined })).order); }
  function stableOpen(o) {
    var cu = null; try { cu = new URL(o.checkoutUrl); } catch (x) { return false; }
    if (LIVE ? cu.protocol !== 'https:' || !/^([a-z0-9-]+\.)*stbl-pay\.com$/.test(cu.hostname) || /sandbox/.test(cu.hostname) : cu.origin !== 'https://app.sandbox.stbl-pay.com') return false;
    localStorage.setItem(KEEP, o.id); L.leave(); location.assign(o.checkoutUrl); return true;
  }
  async function stablePay() { if (await R.cardTidy()) { T.next = '06/paid'; return; } var o = (await api('stable-start', { item: O.item })).order; T.order = o; if (stableOpen(o)) return new Promise(function () { }); T.next = await stableTo(o); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-stable]'); if (!b || R.who !== 'new') return; e.preventDefault(); e.stopPropagation(); b.disabled = true;
    var id = R.run, open = b.dataset.stable === 'open';
    stableLook().then(function (to) { if (id !== R.run) return; if (to !== '06/waiting') return SP.walkReplace(to); if (open && stableOpen(T.order)) return; b.disabled = false; stableSay(open ? 'いまは支払いの画面を開けません。少し待ってから、もう一度お試しください。' : 'まだ確認できていません。振り込みの反映まで、少しお待ちください。'); },
      function (x) { if (id !== R.run) return; if (x.message === 'STABLE_ENDED') { R.note = L.say(x); return SP.walkReplace('06/failed'); } b.disabled = false; stableSay(L.say(x)); });
  }, true);
  function stableSay(t) { var m = document.querySelector('main .stack-lg'), p = document.getElementById('stSay'); if (!p && m) { m.insertAdjacentHTML('beforeend', '<p class="small" id="stSay" role="status"></p>'); p = document.getElementById('stSay'); } if (p) p.textContent = t; }
  function stableView(v, err) {
    var b = document.querySelector('[data-go="06/checking"]'), h = document.querySelector('.status b'), p = document.querySelector('.status p'); if (!b || screen() !== '06/pay') return;
    var mine = v && v.stableOrder, k = err ? [L.say(err), ''] : !v.stable ? ['すてぶるペイは準備中です', '利用の準備が終わると、ここから支払えます。いまはカードをお使いください。'] :
      mine && mine.item !== O.item ? ['お支払い待ちの注文があります', '二重に払わないよう、先に No.' + mine.item + ' のお支払いを終えてください。'] : !v.stock[O.item] && !mine ? ['この子は選べません', 'ほかの方が取り置き中か、購入済みです。別の子を選んでください。'] : null;
    if (h) h.textContent = k ? k[0] : LIVE ? 'すてぶるペイの画面に移ります' : 'すてぶるペイの試験用の画面に移ります'; if (p) p.textContent = k ? k[1] : (LIVE ? 'お支払いのあと、運営が公式パスを送ります。お支払いを確認した当日中に送ります。' : '本物のお金は動きません。') + '戻るときは、ブラウザの左上の「←」を押してください。タブを閉じても、支払いが確かめられるとパスポートのウォレットに届きます。SchoolPark を開き直すと、結果を見られます。';
    b.disabled = !!k; b.textContent = k ? '支払いへ進めません' : '2,000円を支払う' + (LIVE ? '' : '（試験用）'); b.dataset.rl = 'stable'; if (err && err.status !== 401) L.again(b);
  }
  document.addEventListener('click', function (e) { if (screen() === '06/pay' && e.target.closest && e.target.closest('[data-rl="stable"]')) T.go = true; }, true);

  var after0 = R.after;
  R.after = function (c, app) {
    var r = after0(c, app), s = c.id + '/' + c.st;
    stableBack();
    if (s === '06/checking' && L.query('billing') === 'stable') { L.go(async function () { await L.back(); T.next = await stableLook(); }, function () { return T.next; }, function (x) { return x.message === 'STABLE_ENDED' ? '06/failed' : '06/pay'; }); return r; }
    /* 前からの会員: 選ぶ画面に来たら、同じ ID のまま購入の受け口へ進む（買えるのは販売が始まってから） */
    if (LIVE && R.who === 'member' && R.cfg && R.cfg.sale && (s === '04/p2' || s === '06/select' || s === '06/pay')) {
      var p0 = document.getElementById('p2pay'); if (p0) p0.outerHTML = '<p class="small center" id="p2wait" role="status">お支払いの準備をしています。少しお待ちください…</p>';
      var bid = R.run; L.buyer().then(function (ok) { if (ok && bid === R.run && screen() === s) SP.walkReplace(s === '06/pay' ? '06/select' : s); }, function (e) {
        var pay = document.getElementById('p2wait'); if (bid !== R.run || screen() !== s || !pay) return; pay.outerHTML = '<p class="small" role="alert">' + L.say(e) + '</p>' + SP.btn('もう一度確かめる', '06/select', 'primary block'); });
      return r;
    }
    if (R.who !== 'new' || LIVE && !(R.cfg && R.cfg.sale)) return r;
    if (LIVE && s === '06/select' && R.me && !R.me.innerWallet) {   // 届け先が無いまま支払いへ進ませない
      var np = document.getElementById('p2pay'); if (np) np.outerHTML = '<div class="card cream stack-sm" id="p2wal"><b>先に、受け取り先のウォレットをつくります</b><p class="small">公式パスは、あなたの SchoolParkパスポートの中のウォレットに届きます。この端末の指紋・顔・画面ロックでつくれます。つくったら、この画面に戻ってお支払いに進めます。</p><button type="button" class="btn primary block" data-bk="open:4">ウォレットをつくる</button></div>';
      document.querySelectorAll('.addr').forEach(function (a) { a.textContent = 'まだつくっていません'; });
    }
    if (s === '06/select') SP.pp.jpyc = Math.max(SP.pp.jpyc, 2000);
    if (s === '04/p2' || s === '06/select') api('sale-info').then(function (v) {   // 売れた子は、一覧の時点で選べないようにする（テスト用の網の在庫）
      J.info = v; if (document.body.getAttribute('data-screen') !== s) return;
      var num = document.querySelector('.p2-sum .num'); if (num) num.textContent = Object.keys(v.stock).filter(function (k) { return v.stock[k]; }).length;
      document.querySelectorAll('[data-p2]').forEach(function (b) { if (!v.stock[b.dataset.p2]) { var own = v.stableOrder && v.stableOrder.item === +b.dataset.p2; if (own) { b.textContent = 'お支払い待ち'; b.setAttribute('data-go', '06/waiting'); return; } b.disabled = true; b.textContent = (v.held || []).indexOf(+b.dataset.p2) >= 0 ? '取り置き中' : 'お迎え済み'; b.removeAttribute('data-go'); } });
      if (s === '04/p2' && R.waits) { var pd = v.stableOrder && v.stableOrder.status === 'paid'; if (v.hand && (v.cardOrder || pd)) { if (v.cardOrder) { H.id = v.cardOrder.id; O.item = v.cardOrder.item; O.how = 'card'; } else { O.item = v.stableOrder.item; O.how = 'stable'; } R.waits(O.item); } else R.waits(''); }   // 支払い済みの人には、購入画面の上でお届け待ちを知らせる
      if (s === '06/select') { var si = document.querySelector('input[name="p2how"][value="stable"]'); if (si && !v.stable) { si.disabled = true; si.closest('label').style.opacity = '.55'; si.parentNode.querySelector('.small').textContent = 'いまは使えません（すてぶるペイの準備中です）。'; if (si.checked) { var ci = document.querySelector('input[name="p2how"]:not([disabled])'); ci.checked = true; ci.dispatchEvent(new Event('change', { bubbles: true })); } } }
      if (s === '06/select' && v.hand) { var ji = document.querySelector('input[name="p2how"][value="jpyc"]'); if (ji) { ji.disabled = true; ji.closest('label').style.opacity = '.55'; ji.parentNode.querySelector('.small').textContent = '準備中です。JPYC をお持ちの方は、すてぶるペイで支払えます。'; if (ji.checked) { var c2 = document.querySelector('input[name="p2how"]:not([disabled])'); c2.checked = true; c2.dispatchEvent(new Event('change', { bubbles: true })); } } }
      if (s === '06/select' && v.cardOrder) { H.id = v.cardOrder.id; var cb = document.getElementById('p2pay'); if (cb) cb.outerHTML = '<p class="small">お支払い済みで、お届けを待っている公式パス（No.' + v.cardOrder.item + '）があります。</p>' + SP.btn('お届けの状況を見る', '06/waiting', 'primary block'); return; }
      if (s === '06/select' && v.stableOrder) { var wb = document.getElementById('p2pay'); if (wb) wb.outerHTML = '<p class="small">すてぶるペイのお支払い待ちの注文（No.' + v.stableOrder.item + '）があります。</p>' + SP.btn('お支払いの状況を見る', '06/waiting', 'primary block'); return; }
      if (s === '06/select' && !v.stock[O.item]) { var pb = document.getElementById('p2pay'); if (pb) pb.outerHTML = '<p class="small">この子は、ほかの方が先にお迎えしました。</p>' + SP.btn('別の子を選ぶ', '04/p2', 'primary block'); }
    }).catch(function () { });   // 残高は次の画面でテスト用の網から読む（見本の残高では止めない）
    if (s === '06/pay' && O.how === 'jpyc') { J.state = ''; J.err = ''; var id = R.run; prepare().catch(function (e) { J.state = e.status === 401 ? 'login' : ''; J.err = L.say(e); }).then(function () { if (id === R.run) view(); }); }
    if (s === '06/pay' && O.how === 'stable') { var sid = R.run; api('sale-info').then(function (v) { if (sid === R.run) stableView(v); }, function (x) { if (sid === R.run) stableView(null, x); }); }
    if (s === '06/checking' && T.go) { T.go = false; L.go(stablePay, function () { return T.next; }, function (x) { return x.message === 'SOLD_OUT' ? '06/taken' : '06/failed'; }); }
    if (s === '06/waiting' && T.order && /review|paid/.test(T.order.status)) { var wh = document.querySelector('.status b'), wp = document.querySelector('.status p'), rv = T.order.status === 'review'; wh.textContent = rv ? 'お支払いの結果を確かめています' : 'お支払いは確認済みです。お届けをやり直しています'; wp.textContent = rv ? '確認が終わるまで、もう一度支払わないでください。長く続くときは、お問い合わせください。' : 'もう一度支払う必要はありません。このままお待ちください。'; var wo = document.querySelector('[data-stable="open"]'); if (wo) wo.remove(); }
    if (s === '06/waiting' && (H.id || T.order && T.order.status === 'paid' && J.info && J.info.hand)) handView();
    if (s === '06/waiting' && H.id) { var hid = R.run; (function again() { setTimeout(function () { if (hid !== R.run || screen() !== s) return; cardDeliver().then(function (to) { if (hid !== R.run) return; if (to !== s) SP.walkReplace(to); else again(); }, function () { if (hid === R.run) again(); }); }, 10000); })(); return r; }
    // 支払い済みでお届け待ちの人が開き直したとき: 「公式パスが必要です」ではなく、待っていることを出す
    if (/^11\//.test(s) && !/holder$|checking/.test(s) || s === '11/nonholder') api('sale-info').then(function (v) {
      J.info = v; var paidS = v.stableOrder && v.stableOrder.status === 'paid'; if (!v.hand || !v.cardOrder && !paidS || document.body.getAttribute('data-screen') !== s) return;
      if (v.cardOrder) { H.id = v.cardOrder.id; O.item = v.cardOrder.item; O.how = 'card'; } else { O.item = v.stableOrder.item; O.how = 'stable'; }
      var h = document.querySelector('.status b'), p = document.querySelector('.status p'), b = document.querySelector('.stack-sm > .btn, .stack-sm .btn.primary');
      if (h) h.textContent = '公式パスのお届けを待っています'; if (p) p.textContent = 'お支払いは確認済みです。運営が第二弾 No.' + O.item + ' を送ると、City に入れます。もう一度買う必要はありません。' + ((v.cardOrder || v.stableOrder).delay ? '運営からのお知らせがあります。下のボタンから読めます。' : '');
      if (b) { b.setAttribute('data-go', '06/waiting'); b.textContent = 'お届けの状況を見る'; }
    }).catch(function () { });
    if (s === '06/waiting') { var wid = R.run; (function again() { setTimeout(function () { if (wid !== R.run || screen() !== s) return; stableLook().then(function (to) { if (wid !== R.run) return; if (to !== s) SP.walkReplace(to); else again(); }, function (x) { if (wid !== R.run) return; if (x.message === 'STABLE_ENDED') { R.note = L.say(x); SP.walkReplace('06/failed'); } else again(); }); }, 10000); })(); }
    if (s === '06/checking' && O.how === 'jpyc' && J.go) { J.go = false; L.go(pay, '06/received', function (e) { return /SOLD_OUT|SoldOut|NOT_SOLD/.test(e.message + (e.reason || '')) ? '06/taken' : '06/failed'; }); }
    if (s === '06/deliver' && O.how === 'card') L.go(async function () { T.next = await cardDeliver(); }, function () { return T.next; }, '06/recover');
    return r;
  };
  var dec0 = R.decorate;
  R.decorate = function (c, app) {
    dec0(c, app); if (R.who !== 'new' || c.id !== '06') return;
    var s = c.id + '/' + c.st, q = function (x) { return app.querySelector(x); }, main = q('main .stack-lg');
    if (!LIVE && main && !q('.rl-test')) main.insertAdjacentHTML('afterbegin', '<p class="small rl-test">確認用の環境です。テスト用の網・テスト用 JPYC・Stripe のテスト決済・すてぶるペイの試験用環境で進みます。本物のお金と公式パスは動きません。</p>');
    if (s === '06/select') app.querySelectorAll('.radio-card input[value="jpyc"] + div .small').forEach(function (n) { n.textContent = '先に、MetaMask などの外のウォレットから、SchoolParkパスポートの中のウォレットへ JPYC を送ります。入った JPYC で支払います。残高は次の画面で確かめます。'; });
    if (s === '06/pay' && O.how === 'jpyc') { var b = q('[data-go="06/checking"]'); b.disabled = true; b.textContent = '確認しています…'; if (q('.p2after')) q('.p2after').textContent = '確認しています…'; app.querySelectorAll('.rows .addr, .addr').forEach(function (a) { if (R.me && R.me.innerWallet) a.textContent = R.me.innerWallet.slice(0, 6) + '…' + R.me.innerWallet.slice(-4); }); }
    if (s === '06/pay' && O.how === 'stable') { var tb = q('[data-go="06/checking"]'); tb.disabled = true; tb.textContent = '確認しています…'; }
    var mine = R.me && R.me.innerWallet; if (mine) app.querySelectorAll('.addr').forEach(function (a) { a.textContent = mine.slice(0, 6) + '…' + mine.slice(-4); });   // 届け先は本人のウォレット
    app.querySelectorAll('.mono').forEach(function (m) { if (m.textContent !== 'ORD-SAMPLE-0001') return; var no = R.card && R.card.order && R.card.order.id || H.id || T.order && T.order.id; if (no) m.textContent = no.slice(0, 12); else m.textContent = '確認しています'; });
    if (s === '06/waiting' && !H.id && !(T.order && /review|paid/.test(T.order.status)) && (LIVE || J.info && J.info.hand)) { var hw = q('.status b'), pw = q('.status p'); if (hw) hw.textContent = '入金が確かめられると、お届けの準備に入ります'; if (pw) pw.textContent = 'この画面を閉じても大丈夫です。選んだ冷蔵庫くんは取り置いています。入金の確認のあと、1 つずつ手でお届けします。'; }
    if (s === '06/paid') { var nx = q('[data-go="06/deliver"]'); if (nx) nx.textContent = '受け取る'; }
    if (s === '06/recover') { var rb = q('[data-go="06/received"]'); if (rb) { rb.setAttribute('data-go', '06/deliver'); rb.textContent = '受け取りをやり直す'; } }
    if (s === '06/received' && J.got && R.me) {
      var ad = R.me.innerWallet || ''; app.querySelectorAll('.addr').forEach(function (a) { a.textContent = ad.slice(0, 6) + '…' + ad.slice(-4); });
      main.insertAdjacentHTML('beforeend', '<p class="small center rl-got">' + (R.me.pass === 'verified' ? LIVE ? '公式パスの保有を、Polygon で確かめました。' : '公式パスの保有を、テスト用の網で確かめました。' : '受け取りを確かめています。少し待ってから「公式パスを確認」を押してください。') + (J.got.tx ? '<br><span class="mono">' + esc(J.got.tx.slice(0, 18)) + '…</span>' : '') + '</p>');
    }
  };
})(window.SP);
