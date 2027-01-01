/* 35 SchoolParkパスポート（本）。既存 Emu のパスポート（openSpPassport の 3 ページ・見た目・めくり）に、4 ウォレットと 5 Pay のページを足したもの（2026-12-19 創業者指示）。
   見本では下の SAMPLE、第二工程の作業用ブランチでは real.js が SP.book.src を本物に差し替える。送金・交換の機能は持たない */
(function (SP) {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var short = function (a) { return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }, REAL = !!window.SP_REAL && !window.SP_LIVE, E = 'emu/ehon/common/';
  var B = SP.book = { from: '', page: 1, d: null, note: null, busy: '', ask: '', buy: '', words: '', seq: 0 }, turning = false;
  var G = SP.records, PAGES = [['私は誰なのか', 'IDENTITY'], ['私は何をしてきたのか', 'JOURNEY'], ['私はどんな価値を渡してきたのか', 'VALUE PROFILE'], ['私の持ちもの', 'BELONGINGS'], ['私の支払い', 'PAY']];
  var row = function (k, v) { return '<div class="spp-row"><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }, tag = function (k, t) { return '<span class="spp-state ' + k + '">' + t + '</span>'; };
  var act = function (a, t, main) { return '<button type="button" class="' + (main ? 'spp-cta' : 'spp-copy') + '" data-bk="' + a + '"' + (B.busy ? ' disabled' : '') + '>' + t + '</button>'; };
  var STATUS = { pending_payment: 'お支払い待ち', paid: 'お支払い済み', fulfilled: 'お渡し済み', cancelled: '取り消し', refunded: '返金済み', expired: '期限切れ' }, HOW = { emuer_ledger: 'EMUER', emuer_chain: 'EMUER', jpyc: 'JPYC', jpy_card: 'カード', jpy_cash: '会場で現金' };

  /* ---- 見本の中身 ---- */
  var X = { amount: 30, given: false, orders: [], backup: false }, GOODS = [['sticker', '🧊', '冷蔵庫くん デジタルステッカー', 5], ['wall', '🖼', '冷蔵庫くんの壁紙・アイコンセット（全9点）', 15], ['cards', '🃏', '知恵カード 限定版「はじめの探究」6枚セット', 25], ['note', '📓', '探究ノート「はじめの探究」（A4・PDF・全8ページ）', 30]].map(function (g) { return { id: g[0], emoji: g[1], name: g[2], price: g[3] }; });
  B.src = {
    load: async function () {
      var p = SP.pp, u = SP.data.user, me = {}; try { me = JSON.parse(localStorage.getItem('sp_walk_me')) || {}; } catch (e) { } return { id: u.id, name: me.name ? esc(me.name) : u.name, plain: me.name || u.name, avatar: me.avatar || '', rec: p.existing ? G.sample : false, joined: u.joined || '今日', ways: p.ways.length ? p.ways.map(function (w) { return SP.ppNames[w]; }) : ['パスキー'], pass: p.done || p.existing ? 'verified' : 'unknown',
        inner: { address: SP.ppInner, here: true, backup: X.backup }, others: p.existing || p.ways.indexOf('ext') >= 0 ? [SP.data.addr.ext] : [], balances: { EMUER: p.existing ? '1,240' : '0', JPYC: SP.yen(p.jpyc), pass: p.done || p.existing ? '1' : '0' }, trial: { given: X.given, amount: X.given ? String(X.amount) : null }, goods: GOODS, orders: X.orders, where: '見本の画面です。お金や公式パスは動きません。' }; },
    trial: async function () { X.given = true; }, backup: async function () { return '見本 では 控え の 言葉 は 表示 しません'; }, backed: async function () { X.backup = true; },
    pay: async function (g) { if (X.amount < g.price) throw Error('EMUER が足りません。'); X.amount -= g.price; X.orders.unshift({ name: g.name, status: 'paid', method: 'emuer_ledger', amount: g.price }); }
  };

  /* ---- ページ ---- */
  function leafs(h1, a, h2, b) { return '<div class="spp-spread"><div class="spp-leaf spp-leaf-a"><p class="spp-leaf-head">' + h1 + '</p>' + a + '</div><div class="spp-seam"></div><div class="spp-leaf spp-leaf-b"><p class="spp-leaf-head">' + h2 + '</p>' + b + '</div></div>'; }
  var sub = function (t) { return '<div class="spp-page-title">' + t + '</div>'; }, note = function (t) { return '<p class="spp-note">' + t + '</p>'; };
  /* 名前と写真は、パスポートの写真・名前を押して変える（既存の Emu と同じ）。窓は City の上のボタンと同じもの */
  var hud = function () { try { var h = window.SPCityHud || parent.SPCityHud; return h && h.can && h.can() ? h : null; } catch (e) { return null; } };
  function p1(d) {
    var can = hud();
    return leafs('Holder', '<div class="spp-num">' + (can ? '<button type="button" class="spp-photo" data-bk="me:photo" aria-label="パスポートの写真を変更" title="写真を変更">' + G.photo(d) + '</button>' : '<div class="spp-photo">' + G.photo(d) + '</div>') + '<div class="spp-num-main"><div class="spp-num-label">SCHOOLPARK ID</div><div class="spp-num-val">' + esc(d.id) + '</div>' + act('copy:' + esc(d.id), '番号をコピー') + '</div><div class="spp-stamp" aria-hidden="true">School<br>Park<br>入門</div></div>' +
      (can ? row('名前', '<button type="button" class="spp-name-edit" data-bk="me:name" aria-label="パスポートの名前を変更" title="名前を変更">' + (d.name || '名前を設定') + '</button>') : d.name ? row('名前', d.name) : '') + (G.joined(d) ? row('入った日', G.joined(d)) : '') + row('入り方', d.ways.map(function (w) { return /ウォレット/.test(w) ? 'MetaMask など' : esc(w); }).filter(function (w, i, l) { return l.indexOf(w) === i; }).join('・') || '記録なし') + G.holder(d) + row('公式パス', d.pass === 'verified' ? tag('ok', '保有') : tag('off', '未確認')),
      'Verification', sub('本人であること') + row('本人確認', tag('soon', '準備中')) +
      note('この番号は、あなた自身につく番号です。ログイン方法を変えても、増やしても、番号は変わりません。') +
      '<div class="bk-doors"><button type="button" data-bk="go:4"><img src="' + 'assets/ehon/pop-money-wallet.webp" alt=""><b>持ちもの</b><small>公式パスなどを見る</small></button><button type="button" data-bk="go:5"><img src="assets/ehon/pop-money-coin.webp" alt=""><b>Pay</b><small>支払う・履歴を見る</small></button></div>');
  }
  /* 今の Emu の「探究・活動の記録」（証明の一覧・受取コード・共有・削除）を、この本の上に重ねて開く。City の中では City の窓、入口では real.js の窓 */
  function canEffort() { var h = hud(); return h && h.effort ? h.effort() : !!B.effort; }
  function p2(d) {
    return leafs('Starfield', (canEffort() ? '<button type="button" class="spp-star-claim bk-effort" data-bk="effort">探究・活動の記録を開く</button>' : '') + note('SchoolPark で歩いてきた記録は、星空に残っています。ひとつの行動が、ひとつの星になります。') + G.starDoor() + '<ul class="spp-legend">' + [['#fffaf0', '知識星', '誰かの役に立った'], ['#3b58a3', '体験星', 'いま持っている体験チケット'], ['#f2c35a', '議論星', '議論の結論を残した日数'], ['#c4532a', '学び星', '受け取った学び'], ['#7a5aa6', '改善星', '誰かの知識を良くした']].map(function (s) { return '<li><i class="spp-dot" data-c="' + s[0] + '"></i><b>' + s[1] + '</b>' + s[2] + '</li>'; }).join('') + '</ul>',
      'Record', sub('SchoolPark の記録') + G.list(d));
  }
  function p3() {
    return leafs('Value', note('星空が「何をしてきたか」なら、ここは「その行動が、誰にどう届いたか」です。投稿の数ではなく、誰かの役に立ち、改善され、学びになった分だけが残ります。') + G.valueDoor(),
      'How it travels', sub('価値が渡っていく道すじ') + '<ol class="spp-chain"><li><b>知識を届けた</b>投稿・募集への回答</li><li><b>誰かの役に立った</b>役に立った人／役に立った回数</li><li><b>改善された</b>改善に参加／採用された改善</li><li><b>学びにつながった</b>受け取った学び／学びへ昇華</li></ol>');
  }
  /* 長い番号は、ふだんは見せない。お問い合わせや、公式パスを送ってもらうときだけ使う */
  function number(a) { return '<details class="bk-number"><summary>受け取り番号</summary><p>公式パスを送ってもらうときに使う番号です。</p><code>' + esc(a) + '</code>' + act('copy:' + esc(a), '番号をコピー') + '</details>'; }
  function p4(d) {
    var i = d.inner, a, has = i && i.address, amt = function (k, u) { var v = d.balances && d.balances[k]; return v == null ? '<span class="bk-unk">' + (d.balances === undefined ? '確認しています…' : '取得できません') + '</span>' : '<b class="bk-amt">' + esc(v) + '</b> ' + u; };
    if (B.words) a = sub('控えの言葉') + '<ol class="bk-words">' + B.words.split(' ').map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ol>' + note('紙に書いて、人に見せずにしまってください。この言葉があれば、別の端末でも同じお財布に戻せます。なくすと、SchoolPark でも戻せません。') + act('backed', '書きとめました', true);
    else if (B.ask) a = sub(B.ask === 'restore' ? '控えから戻す' : B.ask === 'make' ? '合言葉を決める' : '合言葉を入れる') + (B.ask === 'restore' ? '<label class="bk-in">控えの言葉（12語）<textarea id="bkWords" rows="3" autocomplete="off" spellcheck="false"></textarea></label>' : '') + (B.needPw ? '<label class="bk-in">合言葉（8文字以上）<input type="password" id="bkPw" autocomplete="' + (B.ask === 'backup' ? 'current-password' : 'new-password') + '"></label>' + note('この端末のパスキーではお財布を守れないため、合言葉を使います。忘れると、控えの言葉でしか戻せません。') : '') + '<div class="bk-acts">' + act('do:' + B.ask, '進む', true) + act('cancel', 'やめる') + '</div>';
    else if (d.noInner) a = sub('お財布') + note(d.noInner);
    else if (d.inCity) a = sub('お財布') + (has ? row('お財布', tag('ok', '用意できています')) + number(i.address) : note('まだつくっていません。')) + note('お財布の控えなどは、街の外のパスポートで行います。') + '<div class="bk-acts"><a class="spp-cta" target="_top" href="/entry/?bare=1#/35/p4">お財布を開く</a></div>';
    else if (has) a = '<div class="spp-num bk-wallet"><img src="assets/ehon/pop-money-wallet.webp" alt=""><div class="spp-num-main"><div class="spp-num-label">SCHOOLPARK</div><div class="spp-page-title">あなたのお財布</div></div></div>' +
      row('この端末', i.here ? tag('ok', '使えます') : tag('soon', 'まだ使えません')) + (i.here ? row('控え', i.backup ? tag('ok', '書きとめ済み') : act('backup', '控えをとる')) : row('控え', act('restore', '控えから戻す'))) + note('公式パスなどを入れておく場所です。動かせるのは、あなただけです。') + number(i.address) + (B.from === '06/select' ? '<div class="bk-acts">' + act('close', 'お支払いに戻る', true) + '</div>' : '');
    else a = sub('お財布') + note(i && i.here ? 'お財布の準備が途中で止まっています。もう一度押すと、続きから進みます。' : 'パスポートの中に、公式パスなどを入れておく、あなただけのお財布をつくります。この端末の指紋・顔・画面ロックで守ります。') + '<div class="bk-acts">' + act('make', i && i.here ? '続きを進める' : 'お財布をつくる', true) + (i && i.here ? '' : act('restore', '控えから戻す')) + '</div>';
    return leafs('Wallet', a, 'Belongings', sub('持っているもの') + row('公式パス', amt('pass', '枚')) + (d.passes || []).map(function (x) { return row('<small>・' + esc(x.name) + '</small>', '<small>' + esc(x.amount) + ' 枚</small>'); }).join('') + row('EMUER', amt('EMUER', 'EMUER')) + (d.balances && d.balances.JPYC && d.balances.JPYC !== '0' ? row('JPYC', amt('JPYC', 'JPYC')) : '') + (d.testNet ? note('JPYC と公式パスは、確認用の「テスト用の網」にある数です（本物の Polygon ではありません）。') : '') + (d.others.length ? row('つないだアプリ', d.others.length + '件') : '') + '<div class="bk-acts">' + act('refresh', '更新') + (d.member || window.SP_LIVE ? '' : act(has ? 'to:34/send' : 'to:34', 'JPYCを入金する')) + '</div>' + note((d.others.length && has ? 'パスポートのお財布と、つないだアプリの合計です。' : '') + '取得できなかったものを、0 とは表示しません。' + (REAL && has ? '<br><b>確認用のお財布です。本物の EMUER・JPYC・NFT は、まだ送らないでください。</b>' : '')));
  }
  function p5(d) {
    var t = d.trial, pg = d.payGood, can = function (m) { return !!(pg && pg.methods.indexOf(m) >= 0); }, a, g = B.buy && !B.how && d.goods.find(function (x) { return x.id === B.buy; });
    if (B.how && pg) {
      var jp = B.how === 'jpyc', price = jp ? pg.prices.JPYC + ' JPYC' : pg.prices.JPY + ' 円';
      a = sub('お支払いの確認') + row('商品', esc(pg.name)) + row('支払う額', '<b class="bk-amt">' + price + '</b>') + row('支払い方法', jp ? 'JPYC（パスポートに入れて支払う）' : 'カード（Stripe のテスト決済）') + note(jp ? '確認用の JPYC で支払います。足りないときは、1 回だけ自動で受け取ります。本人の確認のあと、この金額だけを送ります。' : '次に出るボタンで、Stripe の支払い画面を別のタブに開きます。テスト用のカード番号だけを使ってください。実際の請求はありません。') +
        (jp && B.needPw ? '<label class="bk-in">お財布の合言葉<input type="password" id="bkPw" autocomplete="current-password"></label>' : '') + '<div class="bk-acts">' + act(jp ? 'payjpyc' : 'paycard', jp ? price + ' を支払う' : 'カードで支払う', true) + act('cancel', 'やめる') + '</div>';
      g = null;
    } else
    if (g) a = sub('お支払いの確認') + row('商品', esc(g.name)) + row('支払う額', '<b class="bk-amt">' + g.price + '</b> EMUER') + row('支払い元', d.inner && d.inner.address ? 'パスポートのお財布' : '支払い元のお財布') + row('支払い後', Math.max(0, t.amount - g.price) + ' EMUER') + note('確認用の EMUER で支払います。本物のお金・EMUER は動きません。') + '<div class="bk-acts">' + act('pay', g.price + ' EMUER を支払う', true) + act('cancel', 'やめる') + '</div>';
    else if (!t) a = sub('支払い') + note('City のお店で「Pay で払う」を選ぶと、ここで支払えるようになります。いまは履歴の表示だけです。');
    else if (t.amount == null && !t.given) a = sub('Pay を使ってみる') + note(d.inner && d.inner.address || d.others.length ? '確認用の EMUER を 30 受け取って、みてみるの商品で支払いを試せます。' : '先に、パスポートのお財布をつくってください。') + (d.inner && d.inner.address || d.others.length ? act('trial', '確認用の 30 EMUER を受け取る', true) : act('go:4', '持ちもののページへ', true));
    else if (!t.given) a = sub('Pay を使ってみる') + note('確認用の EMUER を 30 受け取って、みてみるの商品で支払いを試せます。') + act('trial', '確認用の 30 EMUER を受け取る', true);
    else a = '<div class="bk-pay"><span>使える EMUER（確認用）</span><b>' + esc(t.amount == null ? '取得できません' : t.amount) + '</b></div>' + d.goods.slice(0, 5).map(function (x) { var no = t.amount == null || +t.amount < x.price; return '<div class="bk-good"><span aria-hidden="true">' + esc(x.emoji || '🎁') + '</span><b>' + esc(x.name) + '</b><button type="button" class="spp-copy" data-bk="buy:' + esc(x.id) + '"' + (no || B.busy ? ' disabled' : '') + '>' + x.price + ' EMUER</button></div>'; }).join('');
    if (pg && !B.how && !g) a += '<div class="bk-gap"></div>' + sub('JPYC・カードを試す') + '<div class="bk-good"><span aria-hidden="true">' + esc(pg.emoji || '🧪') + '</span><b>' + esc(pg.name) + '</b></div><div class="bk-acts">' + (can('jpyc') && d.inner && d.inner.address ? act('how:jpyc', pg.prices.JPYC + ' JPYC で払う') : '') + (can('jpy_card') ? act('how:card', pg.prices.JPY + ' 円をカードで払う') : '') + '</div>';
    return leafs('Pay', a, 'History', sub('支払いの記録') + (d.orders == null ? note('いまは履歴を取得できません。記録がないという意味ではありません。') : d.orders.length ? d.orders.slice(0, 8).map(function (o) { return '<div class="spp-row"><dt>' + esc(o.name) + '</dt><dd>' + (o.amount ? esc(o.amount) + ' ' : '') + esc(HOW[o.method] || o.method) + '<br>' + tag(o.status === 'paid' || o.status === 'fulfilled' ? 'ok' : 'off', STATUS[o.status] || esc(o.status)) + '</dd></div>' + (o.mine && o.status === 'pending_payment' ? '<div class="bk-acts">' + (/^https:\/\/checkout\.stripe\.com\//.test(o.stripeUrl || '') ? '<a class="spp-cta" target="_blank" rel="noopener" href="' + esc(o.stripeUrl) + '">Stripe で支払う ↗</a>' : '') + act('paycheck:' + esc(o.id), '支払いを確かめる') + act('paycancel:' + esc(o.id), '取り消す') + '</div>' : ''); }).join('') : note('まだありません。')) +
      (window.SP_LIVE ? note('公式パスのお支払い方法は、買う画面で選べます。') : '<div class="bk-gap"></div>' + sub('使える方法') + row('EMUER', d.trial ? tag('ok', '確認用で使えます') : tag('soon', '準備中')) + row('JPYC', can('jpyc') ? tag('ok', '確認用で使えます') : tag('soon', '準備中')) + row('カード', can('jpy_card') ? tag('ok', 'テスト決済で使えます') : tag('soon', '準備中'))));
  }

  /* めくる間は、本の写し（.sp-flip の中）も画面にある。さわるのは、いつも本物のほうだけ */
  var live = function () { return document.getElementById('spPassport'); }, $ = function (q) { var l = live(); return l && l.querySelector(q); }, all = function (q) { var l = live(); return l ? Array.from(l.querySelectorAll(q)) : []; };
  function paint() {
    var body = document.getElementById('sppBody'); if (!body) return; var d = B.d, top = $('.spp-page:not([hidden])'), y = top ? top.scrollTop : 0;
    $('.spp-card').classList.toggle('spp-lite', !d && !!B.note);   // 読み込み中も本の大きさのまま（開いた後に大きさが変わって、ずれて見えていた）
   
    if (!d) { body.innerHTML = '<p class="spp-note">' + (B.note ? esc(B.note.t) : '読み込んでいます…') + '</p>' + (B.note ? '<button type="button" class="spp-cta" data-bk="again">もう一度</button> <button type="button" class="spp-cta" data-bk="close">戻る</button>' : ''); return; }
    var P = [p1, p2, p3, p4, p5];
    body.innerHTML = '<div class="spp-tabs" role="tablist" aria-label="パスポートのページ">' + PAGES.map(function (p, i) { return '<button type="button" class="spp-tab" role="tab" id="sppTab' + (i + 1) + '" aria-controls="sppPage' + (i + 1) + '" data-bk="go:' + (i + 1) + '"><b>' + (i + 1) + '</b><span>' + p[0] + '</span></button>'; }).join('') + '</div>' +
      '<div class="bk-msg" role="status">' + (B.busy ? '<p class="bk-busy">' + esc(B.busy) + '</p>' : B.note ? '<p class="' + (B.note.ok ? 'bk-ok' : 'bk-ng') + '">' + esc(B.note.t) + (B.note.login ? '<br><a class="spp-cta" target="_top" href="/entry/?bare=1&again=1#/08/default">もう一度ログイン</a>' : '') + '</p>' : '') + '</div>' +
      '<div class="spp-pages">' + PAGES.map(function (p, i) { return '<div class="spp-page" id="sppPage' + (i + 1) + '" role="tabpanel" aria-labelledby="sppTab' + (i + 1) + '" hidden><p class="spp-page-label">PAGE ' + (i + 1) + ' · ' + p[1] + '</p><div class="spp-page-title">' + p[0] + '</div>' + P[i](d) + (d.where ? '<p class="bk-where">' + d.where + '</p>' : '') + '</div>'; }).join('') + '</div>' +
      '<div class="spp-nav"><button type="button" class="spp-nav-btn" id="sppPrev" data-bk="prev"></button><div class="spp-dots"' + (B.card ? '' : ' aria-hidden="true"') + '>' + PAGES.map(function (p, i) { return B.card ? '<button type="button" data-bk="go:' + (i + 1) + '" aria-label="' + p[0] + '">' + (i + 1) + '</button>' : '<i></i>'; }).join('') + '</div><button type="button" class="spp-nav-btn primary" id="sppNext" data-bk="next"></button></div>';
    G.paint(body); all('.spp-dot').forEach(function (i) { i.style.background = i.dataset.c; });
    show(B.page); $('.spp-page:not([hidden])').scrollTop = y;
  }
  /* スマホの横画面: 1 ページをまるごと見せる（2026-12-31 創業者「スクロールでしたみるより全体に表示して」）。入りきらない分だけ、中身を少し縮める */
  var wide = matchMedia('(pointer: coarse) and (max-height: 520px) and (orientation: landscape)');
  function fit() {
    var p = $('.spp-page:not([hidden])'); if (!p) return; var s = p.querySelector('.spp-spread'); if (!s) return; s.style.zoom = ''; if (!(wide.matches || B.card) || !p.clientHeight) return;
    for (var z = 1; z > .7 && p.scrollHeight > p.clientHeight; z -= .02) s.style.zoom = z.toFixed(2);
    if (p.scrollHeight > p.clientHeight) s.style.zoom = .86;   // 記録がとても多いときは、小さくしすぎず、続きはスクロールで
  }
  addEventListener('resize', function () { setTimeout(fit, 60); }); document.addEventListener('load', function (e) { if (e.target.closest && e.target.closest('#spPassport')) fit(); }, true); if (document.fonts) document.fonts.ready.then(fit);
  /* ---- めくり: 1 枚の紙が、綴じ目を軸に返る（2027-01-01 創業者「ページめくる動きが変」で作り直し）。
     前の見開きと次の見開きの写しを撮り、紙の表に前のページ、裏に次のページを貼って、まるごと 180 度返す。めくらない側のページは、紙がかぶさるまで前のまま。
     old / next: 写し（shot()）か、メイン画面のもくじ（toc()） ---- */
  var still = matchMedia('(prefers-reduced-motion: reduce)'), TURN = 760;
  function shot() {   /* いまの本の写しを作る役。返すのは「写しを 1 枚くれる関数」 */
    var l = live(), c = l.cloneNode(true), y = $('.spp-page:not([hidden])'), v = c.querySelector('.spp-veil'), copy = function (from, to) { var t = to.querySelectorAll('canvas'); from.querySelectorAll('canvas').forEach(function (e, i) { try { t[i].getContext('2d').drawImage(e, 0, 0); } catch (x) { /* 絵が無くても、めくれる */ } }); };
    y = y ? y.scrollTop : 0; copy(l, c); if (v) v.remove(); c.querySelectorAll('.spp-page[hidden]').forEach(function (e) { e.remove(); });
    return function () { var n = c.cloneNode(true); copy(c, n); n.keep = function () { var g = n.querySelector('.spp-page'); if (g) g.scrollTop = y; }; return n; };
  }
  function toc() { var w = document.createElement('div'); w.id = 'city-hub'; w.className = 'sp-toc'; w.innerHTML = '<div class="hub-book"></div>'; if (B.card.cloneNode) { var c = B.card.cloneNode(true); c.className = 'hub-card'; w.firstChild.appendChild(c); } return w; }
  function flip(old, next, f) {
    var area = B.card ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : $('.spp-pages').getBoundingClientRect(), one = !B.card && getComputedStyle($('.spp-page:not([hidden]) .spp-spread') || document.body).gridTemplateColumns.split(' ').length < 2;
    var W = area.width, H = area.height, half = one ? W : W / 2, st = document.createElement('div'); st.className = 'sp-flip' + (one ? ' is-one' : ''); st.setAttribute('aria-hidden', 'true'); st.inert = true; st.style.cssText = 'left:' + area.left + 'px;top:' + area.top + 'px;width:' + W + 'px;height:' + H + 'px';
    var side = function (node, right, cls) {   /* 見開きの写しの、左半分か右半分だけを見せる箱 */
      var b = document.createElement('div'), i = document.createElement('div'); b.className = 'sp-half ' + cls + (right ? ' is-r' : ''); b.style.cssText = 'width:' + half + 'px;left:' + (right && !one ? half : 0) + 'px'; i.className = 'sp-shot'; i.style.cssText = 'width:' + innerWidth + 'px;height:' + innerHeight + 'px;left:' + -(area.left + (right && !one ? half : 0)) + 'px;top:' + -area.top + 'px'; i.appendChild(node); b.appendChild(i); return b;
    };
    var sheet = document.createElement('div'); sheet.className = 'sp-sheet'; var keep = [];
    var put = function (box, node, right, cls) { var n = node(), e = side(n, right, cls); box.appendChild(e); if (n.keep) keep.push(n.keep); return e; };
    if (B.card) { put(st, next, false, 'is-under'); put(st, next, true, 'is-under'); }
    if (!one) put(st, old, !f, 'is-rest');
    st.appendChild(sheet); sheet.style.cssText = 'width:' + half + 'px;left:' + (one || !f ? 0 : half) + 'px;transform-origin:' + (one || f ? 'left' : 'right') + ' center';
    var front, rear;
    if (one) { front = put(sheet, f ? old : next, false, 'is-front'); rear = null; } else { front = put(sheet, old, f, 'is-front'); rear = put(sheet, next, !f, 'is-rear'); front.style.left = rear.style.left = 0; }
    document.body.appendChild(st); keep.forEach(function (k) { k(); });
    var deg = one ? 100 : 180, move = one ? (f ? [0, -deg] : [-deg, 0]) : (f ? [0, -deg] : [0, deg]), opt = { duration: TURN, easing: 'cubic-bezier(.42,.04,.3,1)', fill: 'both' };
    var a = sheet.animate([{ transform: 'rotateY(' + move[0] + 'deg) scaleY(1)' }, { transform: 'rotateY(' + (move[0] + move[1]) / 2 + 'deg) scaleY(' + (one ? 1 : .94) + ')' }, { transform: 'rotateY(' + move[1] + 'deg) scaleY(1)' }], opt);
    return new Promise(function (ok) { var end = function () { ok(function () { st.remove(); }); }; a.onfinish = end; a.oncancel = end; setTimeout(end, TURN + 400); });
  }
  /* card: メイン画面の本の中（2026-12-31）。見出しの帯は出さず、下に「もくじ」とページの番号を置く。中身は begin() か ready() で呼ばれたときに初めて読む。B.card は、メイン画面のもくじそのもの */
  function fresh() { return B.d && Date.now() - B.at < 12e4; }
  B.ready = function () { if (fresh() || B.loading) return; B.begun = true; B.loading = true; Promise.resolve(reload()).then(function () { B.loading = false; }, function () { B.loading = false; }); };
  B.begin = async function (n, then) {
    if (turning) return; turning = true; B.begun = true; B.page = n; B.note = null;
    if (!fresh()) { B.d = null; paint(); B.ready(); for (var i = 0; !B.d && i < 24; i++) await new Promise(function (r) { setTimeout(r, 50); }); }   // 白いページをめくらないように、1.2 秒まで中身を待つ
    if (B.d) show(n); var c = live(), on = function () { if (B.onturn) B.onturn(); };
    if (!c || still.matches) on(); else { var seen = flip(toc, shot(), true); on(); (await seen)(); }
    turning = false; if (then && B.d) G[then](B.d); else if (then) B.then = then;
  };
  async function away() { if (turning) return; if (still.matches || !live()) return B.out(); turning = true; var clear = await flip(shot(), toc, false); B.out(); setTimeout(function () { clear(); turning = false; }, 120); }
  function show(n) {
    B.page = n; all('.spp-page').forEach(function (e, i) { e.hidden = i !== n - 1; }); all('.spp-tab').forEach(function (e, i) { e.setAttribute('aria-selected', i === n - 1); }); all('.spp-dots>*').forEach(function (e, i) { e.classList.toggle('on', i === n - 1); });
    var a = $('#sppPrev'), b = $('#sppNext'); a.hidden = n === 1; b.hidden = n === PAGES.length; a.textContent = n > 1 ? '← ' + PAGES[n - 2][0] : ''; b.textContent = n < PAGES.length ? PAGES[n][0] + ' →' : ''; if (B.card) { a.hidden = false; a.textContent = '← もくじ'; a.dataset.bk = 'close'; }
    history.replaceState(null, '', location.pathname + location.search + '#/35/p' + n); document.body.setAttribute('data-screen', '35/p' + n); fit();
  }
  async function turn(n) {
    if (B.card && n < 1 && !turning) return away();
    if (turning || n === B.page || n < 1 || n > PAGES.length) return; B.note = null; $('.bk-msg').textContent = ''; var f = n > B.page;
    if (still.matches) { show(n); return; }
    turning = true; var old = shot(); show(n); all('.spp-page')[n - 1].scrollTop = 0; fit(); (await flip(old, shot(), f))(); turning = false;
  }

  /* スワイプでもめくれる（2026-12-28 創業者）。縦に動かしたとき・横に動く所・入力中は、めくらない */
  var sw = null;
  document.addEventListener('touchstart', function (e) { var t = e.target; sw = e.touches.length === 1 && t.closest && t.closest('#spPassport .spp-pages') && !t.closest('input,textarea,select') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() } : null; for (var n = t; sw && n && n.id !== 'spPassport'; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX) && !n.classList.contains('spp-page')) sw = null; }, { passive: true });
  document.addEventListener('touchend', function (e) { var s = sw; sw = null; if (!s || B.busy) return; var dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - s.at > 900) return; turn(B.page + (dx < 0 ? 1 : -1)); }, { passive: true });
  document.addEventListener('touchcancel', function () { sw = null; }, { passive: true });

  /* City のパネルの中で開いているとき（?panel）は、閉じるのは City 側 */
  function leave() { if (B.card) away(); else if (B.out) B.out(); else SP.goto(B.from || '01'); }
  B.paint = paint;
  /* あとから届くもの（記録・残高）は、本人の情報より先に届くこともある。先に届いた分は early に置き、本人の情報がそろったら合わせる（2026-12-29: 先に届いた記録を捨てていて、「読み込んでいます…」のままだった）。
     読み直し・ほかの画面へ移ったあとに届いたもの（前の人の分など）は、seq が違うので入れない */
  async function reload() { var id = ++B.seq, early = {}, here = null, slow = setTimeout(function () { if (id === B.seq && !B.d) { B.note = { t: '時間がかかっています。このまま待つか、もう一度お試しください。', slow: 1 }; paint(); } }, 20000); try { var d = await B.src.load(function (later) { if (id !== B.seq) return; if (!here) { Object.assign(early, later); return; } Object.assign(here, later); paint(); G.late(here); }); if (id === B.seq) { clearTimeout(slow); if (B.note && B.note.slow) B.note = null; B.d = here = Object.assign(d, early); B.at = Date.now(); G.late(here); var h = hud(); if (h) h.id(d.id); paint(); if (B.then) { var t = B.then; B.then = ''; G[t](d); } } } catch (e) { clearTimeout(slow); if (id === B.seq) { B.d = null; B.note = { t: B.say ? B.say(e) : '読み込めませんでした。' }; paint(); } } }
  function run(msg, fn, done) {
    if (B.busy) return; B.busy = msg; B.note = null; paint();
    Promise.resolve().then(fn).then(function () { B.note = done ? { ok: 1, t: done } : null; }, function (e) { B.note = { t: B.say ? B.say(e) : e.message, login: e.message === 'recent_login_required' }; }).then(function () { B.busy = ''; return document.getElementById('sppBody') ? reload() : null; });
  }
  async function wallet(kind) {   // kind: make / restore / backup。合言葉の端末では、先に入力してもらう
    var pw = document.getElementById('bkPw'), w = document.getElementById('bkWords'); pw = pw ? pw.value : ''; w = w ? w.value : '';
    if (B.ask && B.needPw && pw.length < 8) { B.note = { t: '合言葉は8文字以上で入れてください。' }; $('.bk-msg').innerHTML = '<p class="bk-ng">' + B.note.t + '</p>'; return; }
    run('本人の確認をしています…', async function () {
      try { var r = await B.src[kind](pw, w); if (kind === 'backup') B.words = r; B.ask = ''; B.needPw = false; }
      catch (e) { if (e.message !== 'NEED_PASSPHRASE') throw e; B.ask = kind; B.needPw = true; }
    }, '');
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-bk]'); if (!g) return; e.preventDefault(); var i = g.dataset.bk.indexOf(':'), a = i < 0 ? g.dataset.bk : g.dataset.bk.slice(0, i), v = i < 0 ? '' : g.dataset.bk.slice(i + 1);
    if (a === 'open') { B.page = +v; SP.goto('35/p' + v); }
    else if (a === 'close') leave();
    else if (a === 'me') { var H = hud(); if (H) H.editMe(v, function () { window.focus(); reload(); }); }
    else if (a === 'effort') { var E2 = hud(); if (E2 && E2.effort) E2.openEmu('effort', g); else if (B.effort) B.effort(g); }
    else if (a === 'again') { if (B.d && B.d.recWhy === 'other') { B.d = null; G.close(); } if (B.d) { B.d.rec = undefined; G.late(B.d); } B.note = null; paint(); reload(); }   // 記録や本人の情報を読めなかったとき
    else if (a === 'to') SP.goto(v);
    else if (a === 'copy') navigator.clipboard.writeText(v).then(function () { g.textContent = 'コピーしました'; }, function () { g.textContent = 'コピーできませんでした'; });
    else if (B.busy) return;
    else if (a === 'go') turn(+v); else if (a === 'prev') turn(B.page - 1); else if (a === 'next') turn(B.page + 1);
    else if (a === 'refresh') run('残高を確かめています…', function () { }, '');
    else if (a === 'cancel') { B.ask = B.buy = B.how = B.words = ''; B.needPw = false; B.note = null; paint(); }
    else if (a === 'restore') { B.ask = 'restore'; B.needPw = !!B.src.needPw; paint(); }
    else if (a === 'make' || a === 'backup') wallet(a); else if (a === 'do') wallet(v);
    else if (a === 'backed') { B.words = ''; run('保存しています…', function () { return B.src.backed(); }, ''); }
    else if (a === 'trial') run('受け取っています…', function () { return B.src.trial(); }, '確認用の EMUER を受け取りました。');
    else if (a === 'how') { B.how = v; B.buy = ''; B.needPw = false; B.key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()); paint(); }
    else if (a === 'payjpyc') { var pw5 = document.getElementById('bkPw'); pw5 = pw5 ? pw5.value : ''; run('本人の確認と支払いをしています…', async function () { try { await B.src.payJpyc(B.d.payGood, B.key, pw5); B.how = ''; B.needPw = false; } catch (e) { if (e.message !== 'NEED_PASSPHRASE') throw e; B.needPw = true; throw e; } }, 'JPYC の支払いが完了しました。'); }
    else if (a === 'paycard') run('注文をつくっています…', async function () { await B.src.payCard(B.d.payGood, B.key); B.how = ''; }, '注文をつくりました。支払いの記録の「Stripe で支払う」から進んでください。');
    else if (a === 'paycheck') run('支払いを確かめています…', function () { return B.src.payCheck(v); }, '支払いが完了しました。');
    else if (a === 'paycancel') run('取り消しています…', function () { return B.src.payCancel(v); }, '注文を取り消しました。');
    else if (a === 'buy') { B.how = ''; B.buy = v; B.key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()); paint(); }
    else if (a === 'pay') { var x = B.d.goods.find(function (y) { return y.id === B.buy; }); run('支払っています…', async function () { await B.src.pay(x, B.key); B.buy = ''; }, '支払いが完了しました。'); }
  });
  document.addEventListener('keydown', function (e) { if (!document.getElementById('spPassport')) return; if (e.key === 'Escape') leave(); else if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; else if (e.key === 'ArrowRight') turn(B.page + 1); else if (e.key === 'ArrowLeft') turn(B.page - 1); });

  SP.def('35', 'SchoolParkパスポート（お財布・Pay つき）', 'Passport', PAGES.map(function (p, i) { return { k: 'p' + (i + 1), l: (i + 1) + '　' + p[0] }; }), function () {
    return '<div data-screen-root class="bk-desk"><div id="spPassport" class="spp-ehon" role="dialog" aria-modal="true" aria-labelledby="sppTitle"><div class="spp-veil"></div><div class="spp-card"><div class="spp-head"><div class="spp-crest" aria-hidden="true">SP</div><div class="spp-head-text"><div class="spp-kicker">SCHOOLPARK PASSPORT</div><div class="spp-title" id="sppTitle">SchoolPark パスポート</div></div><button type="button" class="spp-close" data-bk="close" aria-label="閉じる">×</button><img class="spp-peek" src="' + E + 'reizo-wave.webp" alt=""></div><div id="sppBody"></div></div></div></div>';
  });
  SP.order.splice(SP.order.indexOf('35'), 1); SP.order.splice(SP.order.indexOf('34'), 0, '35');
  B.doors = '<div class="bk-doors"><button type="button" data-bk="open:4"><img src="assets/ehon/pop-money-wallet.webp" alt=""><b>持ちもの</b><small>公式パスなどを見る</small></button><button type="button" data-bk="open:5"><img src="assets/ehon/pop-money-coin.webp" alt=""><b>Pay</b><small>支払う・履歴を見る</small></button></div>';
  B.after = function (c, app) {
    var on = c.id === '35'; document.body.classList.toggle('sp-passport-open', on);
    if (on) { B.page = +c.st.slice(1); B.d = null; B.note = null; B.busy = B.ask = B.buy = B.how = B.words = ''; B.needPw = turning = false; paint(); if (!B.card || B.begun) reload(); return; }
    B.seq++; B.words = ''; B.d = null; G.close();
    if (['32/issued', '09/found', '34/choose', '34/ready', '11/unknown', '33/choose', '06/received', '06/select'].indexOf(c.id + '/' + c.st) >= 0) B.from = c.id + '/' + c.st;
    var q = app.querySelector('main .stack-lg');
    if (c.id === '32' && c.st === 'issued') { var r = app.querySelector('.pp-card'); r.insertAdjacentHTML('afterend', B.doors); r.insertAdjacentHTML('beforeend', '<button type="button" class="pp-open" data-bk="open:1">パスポートをひらく</button>'); }
    else if ((c.id === '09' && c.st === 'found' || c.id === '11' && c.st === 'unknown') && (q = app.querySelector('.card.white') || q)) q.insertAdjacentHTML('afterend', B.doors);
  };
})(window.SP);
