/* 運営が OpenSea から送る公式パス（第二弾）の一覧。送る操作は OpenSea でする。ここでは資産を動かさない。
   届いたかどうかはサーバーが Polygon を読んで決める。「送った」と押す必要はない。 */
(function () {
  'use strict';
  var say = document.getElementById('say'), list = document.getElementById('list'), again = document.getElementById('again');
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function row(dl, k, v, mono) { var d = el('p', 'small'); d.appendChild(el('b', '', k + '　')); d.appendChild(el('span', mono ? 'mono' : '', v)); if (mono) d.style.overflowWrap = 'anywhere'; dl.appendChild(d); }
  function day(t) { return new Date(t).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric' }); }
  function card(o, v) {
    var c = el('section', 'card white stack'); c.dataset.order = o.id;
    c.appendChild(el('h2', 'h3', '第二弾 No.' + o.item + ' を送ってください'));
    row(c, 'お客さん', (o.name ? o.name + '（' + o.spid + '）' : o.spid));
    row(c, '支払い', (o.how === 'card' ? 'カード' : 'すてぶるペイ') + '・' + (o.paidAtMs ? new Date(o.paidAtMs).toLocaleString('ja-JP') : '時刻は不明'));
    var due = o.paidAtMs ? day(o.paidAtMs) : ''; if (due) row(c, '送る期限', due + ' 中' + (due !== day(Date.now()) ? '（過ぎています。理由をお知らせしてください）' : '（今日）'));
    if (o.blocked) { row(c, '送り先', '本人が鍵を持つウォレットだと確かめられないため、送れません。このお客さんには、まだ送らないでください。'); return c; }
    if (!o.to) { row(c, '送り先', 'まだありません。お客さんがパスポートのウォレットを作ると出ます。'); return c; }
    row(c, '送り先', o.to, true); if (o.unread) row(c, '確認', 'いま Polygon を読めません。送る前に、もう一度確かめてください。');
    var r = el('div', 'row'), cp = el('button', 'btn', '送り先をコピー'); cp.type = 'button';
    cp.onclick = function () { navigator.clipboard.writeText(o.to).then(function () { cp.textContent = 'コピーしました'; }, function () { cp.textContent = '上の文字を長押しでコピー'; }); }; r.appendChild(cp);
    if (v.test) { var s = el('button', 'btn primary', '送ったことにする（試験用）'); s.type = 'button'; s.dataset.send = o.id; s.onclick = function () { s.disabled = true; load({ send: o.id }); }; r.appendChild(s); }
    else {
      var m = el('button', 'btn primary', 'MetaMask で送る'), t = el('p', 'small'), done = sentAt(o.id) > Date.now() - 600000; m.type = 'button'; m.dataset.metamask = o.id; t.setAttribute('role', 'status');
      if (done) { m.disabled = true; t.textContent = '送りました。届くと、この一覧から自動で消えます（ふつう 1〜2 分）。'; soon(); }
      m.onclick = function () { m.disabled = true; metamask(o, v, function (x) { t.textContent = x; }).then(function () { t.textContent = '送りました。届くと、この一覧から自動で消えます（ふつう 1〜2 分）。'; soon(); }, function (e) { m.disabled = false; t.textContent = e && e.code === 4001 ? '送るのをやめました。パスは動いていません。' : e && e.code === -32002 ? 'MetaMask の画面がすでに開いています。そちらを確認してください。' : e && typeof e.code === 'undefined' && e.message ? e.message : 'MetaMask で送れませんでした。MetaMask の履歴を確かめてから、もう一度押してください。'; }); };
      r.appendChild(m); c.appendChild(t); var a = el('a', 'btn', 'OpenSea から送る'); a.href = 'https://opensea.io/item/polygon/' + v.contract + '/' + o.item; a.target = '_blank'; a.rel = 'noopener noreferrer'; r.appendChild(a); }
    c.appendChild(r);
    var f = el('details'), ta = el('textarea'), sb = el('button', 'btn', 'お客さんに知らせる'); f.appendChild(el('summary', 'small', o.delay ? '遅れる理由をお知らせ済み' : '当日中に送れないとき'));
    f.appendChild(el('p', 'small', '遅れる理由と、いつ送れるかを書いてください。お客さんの「お届けの状況」の画面に出ます。空にして押すと消えます。'));
    ta.maxLength = 300; ta.rows = 3; ta.style.width = '100%'; ta.setAttribute('aria-label', '遅れる理由'); ta.value = o.delay ? o.delay.text : ''; f.appendChild(ta);
    sb.type = 'button'; sb.dataset.delay = o.id; sb.onclick = function () { sb.disabled = true; load({ delay: { id: o.id, text: ta.value } }); }; f.appendChild(sb); c.appendChild(f); return c;
  }
  /* MetaMask で送る: 送り先・番号を入れた「送る」の確認を MetaMask に出すだけ。鍵は MetaMask の中にあり、承認するのは運営本人。
     送る前に、つないだウォレットがその番号を持っているかを Polygon で確かめる */
  var pad = function (v) { return BigInt(v).toString(16).padStart(64, '0'); };
  async function metamask(o, v, out) {
    var w = window.ethereum; if (w && w.providers) w = w.providers.filter(function (x) { return x.isMetaMask; })[0] || w; if (!w || !w.request) throw Error('このブラウザに MetaMask が見つかりません。MetaMask の入ったブラウザで開くか、OpenSea から送ってください。');
    if (!/^0x[0-9a-fA-F]{40}$/.test(o.to) || !/^0x[0-9a-fA-F]{40}$/.test(v.contract) || !(o.item > 0)) throw Error('送り先を確かめられません。もう一度開き直してください。');
    out('MetaMask を確認してください…'); var all = await w.request({ method: 'eth_requestAccounts' });
    if (await w.request({ method: 'eth_chainId' }) !== '0x89') await w.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] });
    if (await w.request({ method: 'eth_chainId' }) !== '0x89') throw Error('MetaMask のネットワークを Polygon に切り替えてください。');
    // つないであるアカウントの中から、その番号を持っているものを使う。無ければ、MetaMask のアカウントを選ぶ画面を出す（2026-12-30）
    async function holder(list) { for (var a of list) { if (BigInt(await w.request({ method: 'eth_call', params: [{ to: v.contract, data: '0x00fdd58e' + pad(a) + pad(o.item) }, 'latest'] })) > 0n) return a; } return null; }
    var from = await holder(all);
    if (!from) {
      out('MetaMask で、公式パスを持っている運営のアカウントを選んでください…');
      await w.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
      all = await w.request({ method: 'eth_accounts' }); from = await holder(all);
    }
    if (!from) throw Error('つないだウォレット（' + all.map(function (a) { return a.slice(0, 6) + '…' + a.slice(-4); }).join('、') + '）に No.' + o.item + ' がありません。もう一度押して、パスを持っているアカウントを選んでください。');
    out('MetaMask で「確認」を押すと送ります。'); 
    var data = '0xf242432a' + pad(from) + pad(o.to) + pad(o.item) + pad(1) + pad(160) + pad(0);
    await w.request({ method: 'eth_sendTransaction', params: [{ from: from, to: v.contract, value: '0x0', data: data }] });
    try { sessionStorage.setItem('spSent:' + o.id, String(Date.now())); } catch (e) { }
  }
  function sentAt(id) { try { return Number(sessionStorage.getItem('spSent:' + id) || 0); } catch (e) { return 0; } }
  var tick = 0; function soon() { clearTimeout(tick); tick = setTimeout(function () { load(); }, 15000); }
  function load(body) {
    again.disabled = true; say.textContent = '確かめています…';
    return fetch('/api/phase02/pass-orders', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }).then(function (r) { return r.json().then(function (v) { if (!r.ok) throw Error(v.error); return v; }); }).then(function (v) {
      list.textContent = ''; v.orders.forEach(function (o) { list.appendChild(card(o, v)); });
      say.textContent = (v.orders.length ? '送るパスが ' + v.orders.length + ' 件あります。「MetaMask で送る」を押して MetaMask で確認すると、届いたことを自動で確かめて、この一覧から消えます。' : '送るパスはありません。') + (v.test ? '（試験用の環境です。本物の公式パスは動きません）' : '');
    }, function (e) {
      list.textContent = ''; say.textContent = '';
      if (e.message === 'login_required' || /^owner_/.test(e.message)) { say.appendChild(document.createTextNode(e.message === 'owner_wallet_login' ? 'お客さんの名前と送り先が出るページなので、運営のウォレット（MetaMask）でログインしたときだけ開けます。下から、MetaMask でログインし直してください。' : e.message === 'owner_only' ? 'このページは、運営のウォレットをつないだアカウントだけが見られます。' : '先に「つづきから」で、運営のアカウントでログインしてください。')); var a = el('a', 'btn', 'ログインする'); a.href = '/entry/?again=1#/08/more'; list.appendChild(a); }
      else say.textContent = e.message === 'not_by_hand' ? 'いまは、パスを自動で渡す設定です。' : 'いまは確かめられません。注文が無いという意味ではありません。少し待ってから、もう一度お試しください。';
    }).then(function () { again.disabled = false; });
  }
  again.onclick = function () { load(); }; load();

  /* 公式パスをいま持っている人。HEXA の分だけ、手放した人を運営が外す。取り違えたら戻せる */
  var box = document.getElementById('holders'), hs = document.getElementById('hsay'), hl = document.getElementById('hlist');
  function line(address, note, label, act) {
    var r = el('div', 'row'), t = el('span', 'mono small', address); t.style.overflowWrap = 'anywhere'; r.dataset.holder = address; r.appendChild(t); if (note) r.appendChild(el('span', 'small', note));
    if (act) { var b = el('button', 'btn', label), sure = false; b.type = 'button'; b.onclick = function () { if (!sure) { sure = true; b.textContent = 'もう一度押すと、' + label; return; } b.disabled = true; act(); }; r.appendChild(b); } return r;
  }
  /* City のアバター: この人が持っている第一弾・第三弾の姿を登録する */
  var FIG = []; for (var fi = 1; fi <= 12; fi++) FIG.push(['p1-' + fi, '第一弾 ' + fi]); FIG.push(['p3', '第三弾'], ['p3x', '第三弾 premium']);
  function figures(a, name, now) {
    var d = el('details'), on = now.slice(), g = el('div', 'row'), s = el('button', 'btn primary', '登録する'); d.dataset.figures = a;
    d.appendChild(el('summary', 'small', 'City の姿: ' + (now.length ? now.map(function (k) { return FIG.filter(function (f) { return f[0] === k; })[0][1]; }).join('・') : '未登録')));
    FIG.forEach(function (f) {
      var b = el('button', 'btn'), i = el('i'); b.type = 'button'; b.dataset.skin = f[0]; b.setAttribute('aria-pressed', String(on.indexOf(f[0]) >= 0)); i.style.cssText = 'display:block;width:56px;height:70px;margin:auto;background:url(/hud/peers/' + f[0] + '.png) 0 0/auto 70px no-repeat';
      var t = el('small', '', f[1]); b.appendChild(i); b.appendChild(t); function look() { var y = on.indexOf(f[0]) >= 0; b.setAttribute('aria-pressed', String(y)); b.style.outline = y ? '3px solid #A8441F' : ''; t.textContent = (y ? '✓ ' : '') + f[1]; } look();
      b.onclick = function () { var n = on.indexOf(f[0]); if (n >= 0) on.splice(n, 1); else on.push(f[0]); look(); }; g.appendChild(b);
    });
    d.appendChild(g); s.type = 'button'; s.dataset.save = a; s.onclick = function () { s.disabled = true; holders({ figures: { address: a, skins: on } }); }; d.appendChild(s); return d;
  }
  function holders(body) {
    hs.textContent = '読んでいます…';
    return fetch('/api/phase02/pass-holders', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }).then(function (r) { return r.json().then(function (v) { if (!r.ok) throw Error(v.error); return v; }); }).then(function (v) {
      hl.textContent = ''; hs.textContent = '';
      hl.appendChild(el('h3', 'h3', '第二弾（自動）　' + v.second.length + ' 件')); v.second.forEach(function (x) { hl.appendChild(line(x.address, x.items.map(function (n) { return 'No.' + n; }).join('・'))); });
      hl.appendChild(el('h3', 'h3', 'HEXA など、運営が登録した人　' + v.ledger.length + ' 件')); v.ledger.forEach(function (a) { hl.appendChild(line(a, (v.names || {})[a] || '', '手放したので外す', function () { holders({ release: a }); })); hl.appendChild(figures(a, (v.names || {})[a], (v.figures || {})[a] || [])); });
      if (v.released.length) { hl.appendChild(el('h3', 'h3', '外した人　' + v.released.length + ' 件')); v.released.forEach(function (x) { hl.appendChild(line(x.address, new Date(x.atMs).toLocaleDateString('ja-JP'), '元に戻す', function () { holders({ restore: x.address }); })); }); }
    }, function () { hl.querySelectorAll('button:disabled').forEach(function (b) { b.disabled = false; }); hs.textContent = body ? '保存できませんでした。通信を確かめて、もう一度押してください。' : 'いまは読めません。少し待ってから、開き直してください。'; });
  }
  box.addEventListener('toggle', function () { if (box.open) holders(); });
})();
