/* 公式パス 第二弾【冷蔵庫くん】SchoolPark 独自の購入画面（2026-12-19 創業者指示: OpenSea へ誘導しない）。
   見本の画面だけ。在庫の確保・請求・署名・NFT の送付は行わない。03・04・05・06・07・11 の第二弾の部分を上書きする（design/・phase2/ の元データは変更しない） */
(function (SP) {
  'use strict';
  var D = window.SP_P2, page = SP.page, btn = SP.btn, chip = SP.chip, status = SP.status, rows = SP.rows, steps = SP.steps, S = SP.screens;
  var p2 = SP.data.passes.find(function (p) { return p.k === 'p2'; }), left = D.items.filter(function (x) { return !x.sold; }).length;
  var O = SP.p2order = { item: 0, how: 'card', paid: false, sent: false };   // 2026-12-24 創業者: カード（Stripe）を最初から用意する
  var METHODS = { card: ['クレジットカード', 'Stripe の画面で入力します。カード情報は SchoolPark に保存しません。JPYC の用意はいりません。'], stable: ['すてぶるペイ（銀行振込・JPYC）', '日本円の銀行振込か、JPYC の残高で支払います。はじめての方は、JPYC EX の本人確認が必要です。JPYC の発行は1回3,000円からで、余った分はあなたの残高に残り、ほかのことに使えます。'], jpyc: ['JPYC（パスポートに入れて支払う）', ''] };
  var STEPS = ['選ぶ', 'お支払い', '受け取り'];
  var item = function () { return D.items[(O.item || 1) - 1]; };
  var pic = function (x) { return '<img class="nft-img" src="pass2/' + x.id + '.jpg" alt="' + x.name + '">'; };
  var mini = function () { var x = item(); return '<div class="p2-mini"><img src="pass2/' + x.id + '.jpg" alt=""><div><p class="tiny">公式パス 第二弾　No.' + x.id + '</p><p class="h3">' + x.name + '</p><p class="price" style="font-size:1.3rem">2,000<small>円</small></p></div></div>'; };
  var short = function () { return O.how === 'jpyc' && SP.pp.jpyc < 2000; };
  var label = function () { return short() ? 'JPYCを用意する' : '支払いへ進む'; }, dest = function () { return short() ? '34' : '06/pay'; };
  var wrap = function (id, fn) { var old = S[id].render; S[id].render = function (st) { return fn(st, old); }; };

  p2.name = '冷蔵庫くん（全20体）'; p2.seller = 'SchoolPark'; p2.sellerK = 'S'; p2.img = 'pass2/1.jpg'; p2.stock = left;

  /* 03 一覧: 第二弾のカードだけ直す */
  wrap('03', function (st, old) {
    var t = document.createElement('template'); t.innerHTML = old(st);
    var c = t.content.querySelector('[data-go="04/p2"]').closest('.pass-card');
    c.querySelector('.seller').innerHTML = '<i>S</i>SchoolPark が直接販売';
    if (st !== 'error' && st !== 'checking') c.querySelector('.stock').innerHTML = '<span>残り <b class="num">' + left + '</b> 体</span>';
    var pr = c.querySelector('.price'); if (pr && pr.nextElementSibling) pr.nextElementSibling.remove();
    c.querySelector('[data-go]').textContent = '冷蔵庫くんを選ぶ';
    var lead = t.content.querySelector('.lead'); if (lead) lead.textContent = '公式パスはすでに発行されたNFTです。第二弾は SchoolPark から直接購入できます。第一弾と第三弾は HEXA で購入し、あとで SchoolParkパスポートに紐付けます。';
    var co = t.content.querySelector('.callout.tbd div'); if (co) co.innerHTML = '<b>販売状況は変わります</b>：第一弾は ' + SP.PASS_SOURCES.checkedAt + '、第三弾は 2026-12-24 に、販売元のページで確認した内容です。残りの枚数は変わることがあります。購入の直前に、もう一度お確かめください。';
    return t.innerHTML;
  });

  /* 04 第二弾: 20 体から選ぶ */
  S['04'].states.find(function (s) { return s.k === 'p2'; }).l = '第二弾（SchoolPark で購入・20体から選ぶ）';
  wrap('04', function (st, old) {
    if (st !== 'p2') return old(st);
    var tabs = '<div class="tabs" role="tablist">' + SP.data.passes.map(function (x) { return '<button class="tab" role="tab" aria-selected="' + (x.k === 'p2') + '" data-go="04/' + x.k + '">' + x.series + '</button>'; }).join('') + '</div>';
    return page('<div class="stack-lg">' + tabs + '<div class="stack-sm"><p class="kicker">公式パス 第二弾</p><h1 class="h1">冷蔵庫くんを選ぶ</h1><p class="lead">全20体、それぞれ1体だけです。気に入った冷蔵庫くんが、あなたの公式パスになります。</p></div>' +
      '<div class="p2-sum"><p class="price">2,000<small>円</small></p><span>残り <b class="num">' + left + '</b> 体</span>' + chip('ok', 'SchoolPark が直接販売') + '</div>' +
      '<div class="p2-grid">' + D.items.map(function (x) {
        return '<article class="card pass-card' + (x.sold ? ' is-sold' : '') + '"><div class="art">' + pic(x) + '<span class="series">' + chip('plain', 'No.' + x.id) + '</span>' + (x.sold ? '<span class="sold-band">SOLD OUT</span>' : '') + '</div><div class="body"><h2 class="h3">' + x.name + '</h2><p class="small">' + x.desc + '</p><div style="margin-top:auto">' +
          (x.sold ? '<button class="btn block" disabled>お迎え済み</button>' : btn('この子にする', '06/select', 'primary block', 'data-p2="' + x.id + '" aria-label="' + x.name + ' を選ぶ"')) + '</div></div></article>'; }).join('') + '</div>' +
      '<div class="grid2"><section class="card stack-sm"><h2 class="h3">このパスでできること</h2><ul class="rule-list"><li class="yes">保有が確認できる間、SchoolParkCity に入場できます</li><li class="yes">Passport・Wallet・Pay と会員機能を使えます</li></ul><p class="small">公式パスの譲渡・売買・転売はできません。値上がりを約束するものではありません。</p></section>' +
      '<section class="card stack-sm"><h2 class="h3">購入の流れ</h2>' + SP.timeline([['', '冷蔵庫くんを選ぶ'], ['', '支払う', 'カードか、すてぶるペイ（銀行振込・JPYC の残高）'], ['', 'パスポートのウォレットに届く', '受け取り先の入力はいりません'], ['', 'ログイン方法を決めて City へ']]) + '</section></div>' +
      '<p class="tiny">公式パスは Polygon 上の既発行NFT（ERC1155）です。残数は ' + D.checkedAt + ' に運営ウォレットの保有を確認した値です。</p></div>', { back: '03', backLabel: 'パス一覧' });
  });

  /* 05 外部サイトへの移動: 第二弾は使わない */
  S['05'].states = S['05'].states.filter(function (s) { return s.k !== 'p2'; });

  /* 06 SchoolPark で購入 */
  S['06'].title = 'SchoolPark で購入（第二弾・冷蔵庫くん）';
  S['06'].states = [['select', '支払い方法と内容の確認'], ['pay', '支払い'], ['checking', '支払いを確認中'], ['waiting', '振込の確認待ち'], ['paid', '支払い完了'], ['deliver', 'パスをお届け中'], ['received', '受け取り完了'], ['failed', '支払いできなかった'], ['taken', '先に購入された'], ['expired', '確保の期限切れ'], ['recover', '支払い済み・お届けの遅れ']].map(function (a) { return { k: a[0], l: a[1] }; });
  S['06'].render = function (st) {
    if (!O.item) O.item = 1;
    var x = item(), m = METHODS[O.how], h = '', now = { select: 1, pay: 1, checking: 1, waiting: 1, failed: 1, paid: 2, deliver: 2, received: 2, recover: 2 }[st], back = { pay: '06/select' }[st] || '04/p2';
    var hero = '<div class="p2-hero"><img src="pass2/' + x.id + '.jpg" alt="' + x.name + '"></div>';
    if (st === 'select') h = '<h1 class="h1">お支払い</h1>' + mini() + '<div class="stack-sm" role="radiogroup" aria-label="支払い方法">' + Object.keys(METHODS).map(function (k) { return '<label class="radio-card"><input type="radio" name="p2how" value="' + k + '"' + (k === O.how ? ' checked' : '') + '><div><b class="h3">' + METHODS[k][0] + '</b><p class="small">' + (k === 'jpyc' ? '残高 ' + SP.yen(SP.pp.jpyc) + ' JPYC' + (SP.pp.jpyc < 2000 ? '。2,000 JPYC を用意すると支払えます。' : '。すぐに City へ入れます。') : METHODS[k][1]) + '</p></div></label>'; }).join('') + '</div>' +
      '<div class="quote"><dl>' + [['販売者', '合同会社型DAO SchoolPark'], ['受け取り先', 'SchoolParkパスポートのウォレット <span class="addr">' + SP.ppInner + '</span>'], ['取り置き', '30分間（銀行振込は、入金を確かめるまで）'], ['お届け', 'お支払いを確認した当日中に、運営が送ります。遅れるときは、理由を「お届けの状況」でお知らせします']].map(function (a) { return '<div class="qrow"><dt>' + a[0] + '</dt><dd>' + a[1] + '</dd></div>'; }).join('') + '</dl><div class="qtotal">お支払い合計<b>2,000円</b></div></div>' +
      '<p class="small">公式パスの譲渡・売買・転売はできません。未成年の方は、保護者の同意を得てからお進みください。</p><label class="check"><input type="checkbox" data-enables="p2pay">商品・金額と、返品・返金の条件を確認しました</label><p class="tiny">返品・返金の条件：' + SP.link('特定商取引法に基づく表記', '30/legal') + '</p><button type="button" id="p2pay" class="btn primary block" data-go="' + dest() + '" disabled>' + label() + '</button>';
    if (st === 'pay') h = '<h1 class="h1">' + ({ jpyc: 'JPYCで支払う', stable: 'すてぶるペイで支払う' }[O.how] || 'カードで支払う') + '</h1>' + mini() + (O.how === 'jpyc'
      ? rows([['支払う額', '2,000 JPYC'], ['ネットワーク', 'Polygon'], ['支払い元', 'パスポートのウォレット <span class="addr">' + SP.ppInner + '</span>'], ['支払い先', 'SchoolPark 運営ウォレット'], ['ガス代', '0円（SchoolPark が負担）'], ['支払い後の残高', '<span class="p2after">' + SP.yen(Math.max(0, SP.pp.jpyc - 2000)) + ' JPYC</span>']]) + status('info', '金額と支払い先を確かめてください', '本人の確認は1回です。支払いと受け取りが、まとめて進みます。')
      : O.how === 'stable' ? rows([['支払う額', '2,000円'], ['支払い方', '日本円の銀行振込、または JPYC の残高'], ['対象', '日本国内にお住まいの方'], ['はじめての方', 'JPYC EX の本人確認（マイナンバーカード）'], ['振込の額', '3,000円から。使わなかった分は、あなたの JPYC の残高に残ります'], ['振込手数料', 'お使いの銀行の手数料は、ご負担ください']]) + status('info', 'ここで すてぶるペイの画面が開きます', window.SP_LIVE ? 'お支払いは、すてぶるペイの画面で行います。' : 'この見本では開きません。')
      : status('info', 'ここで Stripe の画面が開きます', 'カード番号は Stripe の画面だけで入力します。' + (window.SP_LIVE ? '' : 'この見本では開きません。'))) + '<div class="row end">' + btn('やめる', '06/failed', 'ghost') + btn(O.how === 'jpyc' ? '2,000 JPYC を支払う' + (window.SP_LIVE ? '' : '（見本）') : '2,000円を支払う' + (window.SP_LIVE ? '' : '（見本）'), '06/checking', 'primary') + '</div>';
    if (st === 'checking') h = '<div class="center stack"><div class="spinner" role="progressbar" aria-label="確認中"></div>' + status('wait', '支払いを確認しています', 'この画面を閉じても、二重に請求されることはありません。') + '</div>';
    if (st === 'waiting') h = '<h1 class="h1">お支払いの確認を待っています</h1>' + mini() + status('wait', '振り込みが届くと、自動でお届けします', 'この画面を閉じても大丈夫です。' + x.name + 'は、あなたのために取り置いています。') + '<p class="small">やめるときは、すてぶるペイのマイページでお支払いを取り消してください。取り消しが確認できると、ほかの方法で買えるようになります。</p><div class="row end">' + btn('もう一度確かめる', '06/received', 'ghost', 'data-stable="check"') + btn('支払いの画面を開く', '06/received', 'primary', 'data-stable="open"') + '</div>';
    if (st === 'paid') h = hero + '<h1 class="h1 center">お支払いが完了しました</h1><p class="lead center">' + x.name + 'を、あなたのパスポートのウォレットへお届けします。</p>' + rows([['注文番号', '<span class="mono">ORD-SAMPLE-0001</span>'], ['商品', '第二弾 No.' + x.id + ' ' + x.name], ['お支払い', '2,000円・' + m[0]]]) + btn('受け取る', '06/deliver', 'primary block');
    if (st === 'deliver') h = '<div class="center stack">' + hero + '<div class="spinner" role="progressbar" aria-label="お届け中"></div>' + status('wait', x.name + 'をお届けしています', 'SchoolPark のウォレットから、あなたのウォレットへ送っています。') + '</div>';
    if (st === 'received') h = hero + '<h1 class="h1 center">' + x.name + 'が届きました</h1><p class="lead center">これがあなたの公式パスです。</p>' + rows([['公式パス', '第二弾 No.' + x.id], ['届け先', '<span class="addr">' + SP.ppInner + '</span>']]) + btn(SP.pp.done ? '公式パスを確認して City へ' : '次へ：ログイン方法を決める', '11/checking', 'primary block');
    if (st === 'failed') h = status('err', '支払いは完了していません', '請求は発生していません。取り置きの時間内なら、同じ冷蔵庫くんで続けられます。') + mini() + '<div class="row end">' + btn('別の子を選ぶ', '04/p2', 'ghost') + btn('もう一度支払う', '06/select', 'primary') + '</div>';
    if (st === 'taken') h = status('warn', 'ほかの方が先に購入しました', '請求は発生していません。ほかの冷蔵庫くんからお選びください。') + btn('別の子を選ぶ', '04/p2', 'primary');
    if (st === 'expired') h = status('warn', '取り置きの時間が過ぎました', '請求は発生していません。もう一度選ぶと、空いていれば取り置きし直します。') + btn('もう一度選ぶ', '04/p2', 'primary');
    if (st === 'recover') h = status('warn', 'お支払いは確認済みです。お届けをやり直しています', 'もう一度支払う必要はありません。同じ注文のままお待ちください。') + rows([['注文番号', '<span class="mono">ORD-SAMPLE-0001</span>']]) + '<div class="row end">' + btn('問い合わせる', '30/contact', 'ghost') + btn('状況を再確認する', '06/received', 'primary') + '</div>';
    return page('<div class="stack-lg">' + (now ? steps(STEPS, now) : '') + h + '</div>', { w: 'mid', back: back });
  };

  /* 2026-12-25 創業者の決定: EMUER 移行の受付は 1/1 から。規約は今の Emu の公開版を使う（文章はここに写さない） */
  if (S['25']) wrap('25', function (st, old) { return old(st).replace('<span class="tiny">開始日は未確定</span>', '<span class="tiny">2027年1月1日〜1月30日</span>').replace('30日間です（開始日はお知らせします）', '2027年1月1日から1月30日までの30日間です').replace('お知らせ（案・未公表）', window.SP_LIVE ? 'お知らせ' : 'お知らせ（案・未公表）').replace('自分の記録を確認して申請する', window.SP_REAL ? '移行を申し込む（お問い合わせから）' : '自分の記録を確認して申請する'); });
  if (S['30']) wrap('30', function (st, old) {
    if (st !== 'legal' || !window.SPLegal) return old(st); var now = SP.legalDoc || 'terms';
    return SP.page('<div class="stack-lg"><div class="stack-sm"><p class="kicker">Legal</p><h1 class="h1">規約・法務</h1></div><div class="lg-tabs" role="group" aria-label="文書">' + SPLegal.DOCS.map(function (d) { return '<button type="button" data-legal="' + d[0] + '" aria-pressed="' + (d[0] === now) + '">' + d[1] + '</button>'; }).join('') + '</div><div class="lg-body" id="lgBody" tabindex="0"></div></div>', { w: 'mid', back: SP.legalBack || '02' });
  });
  if (window.SPLegal) {
    var legalFill = function () { var b = document.getElementById('lgBody'); if (b && !b.firstChild) SPLegal.show(b, SP.legalDoc || 'terms'); };
    new MutationObserver(legalFill).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
    document.addEventListener('click', function (e) {
      var to = e.target.closest && e.target.closest('[data-go="30/legal"]'); if (to) { SP.legalDoc = /プライバシー/.test(to.textContent) ? 'privacy' : /特定商取引/.test(to.textContent) ? 'tokushoho' : 'terms'; SP.legalBack = (location.hash.match(/^#\/([0-9]{2}(?:\/[a-z0-9]+)?)/) || [])[1] || '02'; }
      var t = e.target.closest && e.target.closest('[data-legal]'), b = document.getElementById('lgBody'); if (!t || !b) return; SP.legalDoc = t.dataset.legal;
      document.querySelectorAll('.lg-tabs button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.legal === SP.legalDoc)); }); SPLegal.show(b, SP.legalDoc); b.scrollIntoView({ block: 'nearest' });
    }, true);
  }

  /* 選択の記録（ページを開いている間だけ） */
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-p2]'); if (g) { O.item = +g.dataset.p2; O.paid = O.sent = false; } }, true);
  document.addEventListener('change', function (e) { if (e.target.name !== 'p2how') return; O.how = e.target.value; var b = document.getElementById('p2pay'); b.setAttribute('data-go', dest()); b.textContent = label(); });
  /* 画面が変わった後（walk.js から呼ぶ） */
  SP.p2after = function (c, app) {
    if (c.id === '06' && (c.st === 'paid' || c.st === 'deliver')) O.paid = true;
    if (c.id === '06' && c.st === 'received' && !O.sent) { O.sent = true; if (O.how === 'jpyc') SP.pp.jpyc = Math.max(0, SP.pp.jpyc - 2000); }
    if (!O.paid || ['03', '04', '05', '06', '07'].indexOf(c.id) >= 0 || +c.id < 8) return;
    var w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT), n; while ((n = w.nextNode())) { if (c.id === '11') n.data = n.data.replace(SP.data.addr.ext, SP.ppInner); if (n.data.indexOf('第三弾') >= 0 && n.data.indexOf('第一弾・第三弾') < 0) n.data = n.data.replace(/第三弾/g, '第二弾'); }
  };
})(window.SP);
