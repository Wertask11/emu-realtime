/* はじめからの流れ（2026-12-19 創業者指示）: 紹介 → SchoolParkパスポート発行（内蔵Wallet・Pay つき、既存 Emu を活用）→ 公式パス購入 → 次回からのログイン方法 → City。
   見本の画面だけ。ID・Wallet・鍵・ログイン方法は実際には作らない・保存しない。design/・phase2/ の元データは変更しない */
(function (SP) {
  'use strict';
  var page = SP.page, btn = SP.btn, chip = SP.chip, status = SP.status, rows = SP.rows, S = SP.screens, A = SP.A;
  var P = SP.pp = { issued: false, carried: false, name: '', ways: [], ext: '', done: false, existing: false, quick: false, jpyc: 0, hexa: '', link: '' }, REAL = !!window.SP_REAL, INNER = REAL ? '確認用のため表示しません' : '0x5a31…7be2';
  var esc = function (t) { return t.replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var flow = function (n) { return SP.steps(['パスポート', 'お支払い', '公式パス', 'ログイン方法'], n); };
  var put = function (id, before) { SP.order.splice(SP.order.indexOf(id), 1); SP.order.splice(SP.order.indexOf(before), 0, id); };
  var wrap = function (id, fn) { var old = S[id].render; S[id].render = function (st) { var t = document.createElement('template'); t.innerHTML = old(st); fn(t.content, st); return t.innerHTML; }; };
  SP.ppInner = window.SP_LIVE ? '確認しています' : INNER;
  /* 入金先。見本では送金先に見えない文字だけを QR にする */
  var adr = function () { return REAL ? (SP.real && SP.real.me && SP.real.me.innerWallet) || '' : ''; }, shortAdr = function () { var a = adr(); return REAL ? (a ? a.slice(0, 6) + '…' + a.slice(-4) : 'まだつくっていません') : INNER; };
  var qr = function (t) { var q = window.qrcode(0, 'M'); q.addData(t); q.make(); var n = q.getModuleCount(), d = ''; for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z'; return '<svg class="pp-qr" viewBox="-4 -4 ' + (n + 8) + ' ' + (n + 8) + '" role="img" aria-label="入金先アドレスの QR コード"><path fill="#fff" d="M-4-4h' + (n + 8) + 'v' + (n + 8) + 'h-' + (n + 8) + 'z"/><path fill="#111" d="' + d + '"/></svg>'; };

  /* この端末で前回使ったログイン方法（種類だけ。名前・ID・アドレス・トークンは残さない） */
  var KEY = 'sp_walk_last_way', NAMES = { line: 'LINE', google: 'Google', pass: 'SchoolParkパスポート', ext: '外部ウォレット', key: 'パスキー' };
  SP.ppLast = function () { try { var k = localStorage.getItem(KEY); return NAMES[k] ? k : ''; } catch (e) { return ''; } };
  var keep = function (k) { try { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch (e) { } };

  /* 32 パスポート発行 */
  SP.def('32', 'SchoolParkパスポート発行', '入場前', [{ k: 'form', l: '発行する' }, { k: 'carry', l: 'Emu を使ったことがある方' }, { k: 'making', l: '発行中' }, { k: 'issued', l: '発行できた' }, { k: 'failed', l: '発行できなかった' }], function (st) {
    var h = '';
    if (st === 'form') h = '<div class="stack-sm center"><h1 class="h1">パスポートを発行します</h1><p class="lead">名前を入れて、ボタンを押してください。写真は、絵を押すと選べます。あとからでも変えられます。</p></div>' +
      '<div class="pp-book"><div class="pp-book-t">SCHOOLPARK PASSPORT</div><div class="pp-book-b"><label class="pp-pic"><input type="file" id="ppFile" accept="image/*" aria-label="写真を選ぶ"><img id="ppPic" class="' + (P.avatar ? 'is-own' : '') + '" src="' + (P.avatar || A + 'reizo-wave.webp') + '" alt=""></label><dl><dt>名前</dt><dd id="ppShow">' + (esc(P.name) || '　') + '</dd><dt>SchoolPark ID</dt><dd class="pp-wait">発行すると番号が入ります</dd></dl></div><ul><li>身分証</li><li>ウォレット</li><li>Pay</li></ul></div>' +
      '<label class="field pp-name"><span>名前（ニックネームで大丈夫です）</span><input type="text" id="ppName" maxlength="20" autocomplete="off" placeholder="例：はなこ" value="' + esc(P.name) + '" aria-describedby="ppErr"><span class="hint" id="ppErr" role="status"></span></label>' +
      '<div class="pp-photo"><button type="button" class="btn ghost" id="ppClear"' + (P.avatar ? '' : ' hidden') + '>冷蔵庫くんに戻す</button><span class="hint" id="ppPicErr" role="status"></span></div>' +
      '<button type="button" id="ppGo" class="btn primary block pp-big" data-go="32/making">パスポートを発行する</button>' +
      '<p class="tiny center">発行すると、' + SP.link('利用規約', '30/legal') + 'と' + SP.link('プライバシーポリシー', '30/legal') + 'に同意したことになります。</p>' +
      '<hr class="divider"><p class="center small">Emu forS を使ったことがある方　' + SP.link('これまでの記録を引き継ぐ', '32/carry') + '</p>';
    if (st === 'carry') h = '<h1 class="h1">Emu の記録を引き継ぐ</h1><p class="lead">Emu forS で使っていた方法を選んでください。同じIDのまま、パスポートになります。</p><div class="stack-sm">' +
      '<button type="button" class="auth-btn line" data-carry data-go="32/making"><span class="logo">L</span>LINEで引き継ぐ</button><button type="button" class="auth-btn google" data-carry data-go="32/making"><span class="logo">G</span>Googleで引き継ぐ</button><button type="button" class="auth-btn" data-carry data-go="32/making"><span class="logo" style="background:#f6851b;color:#fff">W</span>ウォレットで引き継ぐ</button></div><div class="center">' + SP.link('方法を忘れた', '10') + '</div>';
    if (st === 'making') h = '<div class="center stack" style="padding:32px 0"><div class="spinner" role="progressbar" aria-label="発行中"></div>' + (REAL ? status('wait', '本人の確認をしています', 'この端末の指紋・顔・画面ロックの確認が2回出ます。1回目で登録し、2回目で発行して、ウォレットもつくります。') : status('wait', 'パスポートを用意しています', 'ウォレットも一緒に作っています。そのままお待ちください。')) + '</div>';
    if (st === 'issued') h = '<div class="center stack-sm"><h1 class="h1">' + (P.carried ? 'Emu の記録を引き継ぎました' : 'パスポートができました') + '</h1><p class="lead">次は、公式パスを選んで買います。カード（Stripe）か、すてぶるペイ（銀行振込・JPYC の残高）で払えます。</p></div>' +
      '<div class="pp-card"><img class="' + (P.avatar ? 'is-own' : '') + '" src="' + (P.avatar || A + 'reizo-happy.webp') + '" alt=""><div><p class="tiny">SCHOOLPARK PASSPORT</p><p class="pp-stamp">発行済み</p><p class="h2">' + SP.data.user.name + '</p><p class="mono">' + SP.data.user.id + '</p></div></div>' +
      rows([['ウォレット', REAL ? '<span id="rlInner">' + chip('wait', '確認しています') + '</span>' : '<span class="addr">' + INNER + '</span> ' + chip('ok', '用意できました')], ['Pay', window.SP_LIVE ? chip('unk', '準備中') : chip('ok', REAL ? '確認用で使えます' : '使えます')], ['Emu の記録', P.carried ? chip('ok', '引き継ぎ済み') : 'これから始まります'], ['公式パス', chip('unk', 'まだありません')]]) +
      btn('公式パスを選ぶ（カード・すてぶるペイ）', '04/p2', 'primary block') + '<div class="stack-sm center">' + SP.link('JPYC を先に用意する', '34') + '<br>' + SP.link('第一弾・第三弾を HEXA で買う', '03') + '<br>' + SP.link('すでに公式パスを持っている', '33') + '</div>' + SP.keyNote();
    if (st === 'failed') h = status('err', 'パスポートを発行できませんでした', '通信が途切れた可能性があります。もう一度試しても、パスポートが二重に作られることはありません。') + btn('もう一度試す', '32/making', 'primary');
    return page('<div class="stack-lg">' + flow(0) + h + '</div>', { w: 'narrow', back: st === 'carry' ? '32' : '02', backLabel: st === 'carry' ? '戻る' : '紹介' });
  });
  put('32', '03');

  /* 34 内蔵 Wallet に JPYC を用意 */
  SP.def('34', 'JPYCを用意する', '公式パス', [{ k: 'choose', l: '用意の方法を選ぶ' }, { k: 'send', l: 'ほかのウォレットから送る' }, { k: 'buy', l: 'JPYC EX で発行する' }, { k: 'waiting', l: '届くのを待っている' }, { k: 'ready', l: '用意できた' }, { k: 'wrong', l: '届かないとき' }], function (st) {
    var h = '', bal = '<div class="pp-bal"><span>パスポートのウォレット</span><b>' + SP.yen(P.jpyc) + '<small> JPYC</small></b><span class="addr">' + shortAdr() + '</span></div>';
    if (st === 'choose') h = '<div class="stack-sm"><h1 class="h1">JPYCを用意する</h1><p class="lead">第二弾「冷蔵庫くん」は 2,000 JPYC です。JPYC は、1 JPYC が1円の日本円ステーブルコインです。</p></div>' + bal + '<div class="stack-sm">' +
      '<button type="button" class="pp-way" data-go="34/send"><span class="logo" style="background:#23306b">↓</span><span class="tx"><b>ほかのウォレットから送る</b><small>すでに JPYC を持っている方</small></span><span class="st">選ぶ</span></button>' +
      '<button type="button" class="pp-way" data-go="34/buy"><span class="logo" style="background:#a8441f">¥</span><span class="tx"><b>JPYC EX で発行して送る</b><small>まだ JPYC を持っていない方。本人確認が必要です</small></span><span class="st">選ぶ</span></button></div><p class="small center">JPYC を用意しなくても、公式パスはカードで支払えます。</p><div class="center">' + SP.link('先に公式パスを見る', '03') + '</div>';
    if (st === 'buy') h = '<h1 class="h1">JPYC EX で発行する</h1><p class="lead">JPYC EX は、JPYC の発行会社の公式サービスです。</p>' + SP.timeline([['', 'JPYC EX で口座をつくる', 'マイナンバーカードでの本人確認があります'], ['', 'MetaMask などのウォレットを登録する', 'ネットワークは Polygon を選びます'], ['', 'JPYC EX の案内に沿って JPYC を受け取る'], ['', 'そのウォレットから、パスポートのウォレットへ送る']]) + status('info', 'パスポートのウォレットは、まだ直接の受け取り先にできません', 'JPYC EX の受け取り先は、ウォレットを接続して登録する決まりです。') + btn('送り先を見る', '34/send', 'primary block');
    if (st === 'send') { var a = adr(); h = '<h1 class="h1">ほかのウォレットから送る</h1>' + status('warn', '必ず（Polygon）ネットワークのJPYCを送ってください', 'ほかのネットワークや、JPYC 以外の通貨を送ると、受け取れないことがあります。') +
      (REAL && !a ? status('unk', '送り先のウォレットがまだありません', 'パスポートの「ウォレット」のページで、先につくってください。') + '<button type="button" class="btn primary block" data-bk="open:4">ウォレットのページへ</button>'
      : '<div class="pp-dep">' + qr(a || 'SchoolPark 見本（送金先ではありません）') + '<div><p class="tiny">送り先（パスポートのウォレット）</p><p class="mono pp-adr">' + (a || INNER + '（見本）') + '</p>' + (a ? '<button type="button" class="btn sm" data-bk="copy:' + a + '">アドレスをコピー</button>' : '<button type="button" class="btn sm" disabled>アドレスをコピー（見本）</button>') + '</div></div>') +
      rows([['ネットワーク', '<b>Polygon</b>'], ['送る額', '2,000 JPYC 以上'], ['ガス代', '送る側のウォレットで少額の POL が必要です']]) + (REAL ? status('info', 'いまは確認用です', '本物の JPYC は、まだ送らないでください。') : '') + btn('送りました（見本）', '34/waiting', 'primary block'); }
    if (st === 'waiting') h = '<div class="center stack" style="padding:32px 0"><div class="spinner" role="progressbar" aria-label="確認中"></div>' + status('wait', 'JPYC が届くのを待っています', '届くと自動で次へ進みます。') + '</div>';
    if (st === 'ready') h = '<div class="center stack-sm"><h1 class="h1">JPYC を用意できました</h1></div>' + bal + btn(SP.p2order.item ? 'お支払いへ戻る' : '公式パスを選ぶ', SP.p2order.item ? '06/select' : '04/p2', 'primary block');
    if (st === 'wrong') h = status('unk', 'まだ確認できていません', '残高が0だとは判断していません。送った側の画面で、ネットワークが Polygon か、処理が終わっているかをご確認ください。') + '<div class="row end">' + btn('問い合わせる', '30/contact', 'ghost') + btn('もう一度確認する', '34/waiting', 'primary') + '</div>';
    return page('<div class="stack-lg">' + flow(1) + h + '</div>', { w: 'narrow', back: st === 'choose' ? '32/issued' : '34' });
  });
  put('34', '03');

  /* 33 公式パスの紐付けと、次回からのログイン方法 */
  var WAYS = [['line', 'LINE', 'L', '#06c755', 'ふだんの LINE で入れます'], ['google', 'Google', 'G', '#4285f4', 'Google アカウントで入れます'], ['pass', 'SchoolParkパスポート', 'S', '#a8441f', '内蔵ウォレットで本人確認して入ります'], ['ext', '外部ウォレット', 'W', '#f6851b', 'MetaMask・HashPort Wallet など'], ['key', 'パスキー', '◎', '#23306b', 'この端末の指紋・顔・画面ロックで入れます']];
  SP.def('33', '公式パスの紐付け・ログイン方法', '認証・ID', [{ k: 'choose', l: '紐付けとログイン方法' }, { k: 'link', l: 'HEXA のパスを紐付ける' }, { k: 'linking', l: '紐付けを確認中' }, { k: 'review', l: 'HEXA 保管：運営が確認中' }, { k: 'later', l: 'あとで紐付ける' }, { k: 'wallet', l: '外部ウォレットを選ぶ' }, { k: 'adding', l: '登録中' }, { k: 'used', l: '別のIDで登録済み' }], function (st) {
    var h = '', x = SP.p2order, own = P.existing && P.link !== 'pending' || x.sent || P.link === 'linked', nm = x.sent ? '第二弾 No.' + x.item : P.existing && !P.hexa ? 'これまでの公式パス' : P.hexa || '第一弾・第三弾';
    var pass = P.existing && own && !P.hexa ? '' : '<section class="stack-sm"><h2 class="h3">公式パス</h2>' + (own ? '<div class="pp-way is-on"><span class="logo" style="background:#a8441f">✓</span><span class="tx"><b>' + nm + '</b><small>SchoolParkパスポートに紐付いています</small></span><span class="st">紐付け済み</span></div>'
      : '<button type="button" class="pp-way" data-go="33/link"><span class="logo" style="background:#a8441f">H</span><span class="tx"><b>' + nm + 'を紐付ける</b><small>HEXA で買ったパスを、SchoolParkパスポートにつなぎます</small></span><span class="st">紐付ける</span></button>') + '</section>';
    if (st === 'link') h = '<h1 class="h1">HEXA のパスを紐付ける</h1><p class="lead">公式パスは、いまどこにありますか？</p><div class="stack-sm">' +
      '<button type="button" class="pp-way" data-go="33/linking"><span class="logo" style="background:#f6851b">W</span><span class="tx"><b>自分の外部ウォレット</b><small>署名で所有を確かめます。手数料はかかりません</small></span><span class="st">つなぐ</span></button>' +
      '<button type="button" class="pp-way" data-go="33/review"><span class="logo" style="background:#23306b">H</span><span class="tx"><b>HEXA の中</b><small>購入の記録をもとに、運営が確認します</small></span><span class="st">申し込む</span></button></div>' + SP.keyNote();
    if (st === 'linking') h = '<div class="center stack" style="padding:32px 0"><div class="spinner" role="progressbar" aria-label="確認中"></div>' + status('wait', '公式パスを確認しています', 'ウォレットの画面が開いたら、内容を確かめて署名してください。') + '</div>';
    if (st === 'review') h = status('wait', '紐付けの確認を受け付けました（見本）', '運営が確認できるまで City には入れません。ログイン方法は、いま登録できます。') + btn('ログイン方法を登録する', '33', 'primary block');
    if (st === 'later') h = status('ok', 'ログイン方法を登録しました', '公式パスを買ったら、「つづきから」で入って紐付けてください。続きから始められます。') + '<div class="stack-sm">' + btn('公式パスを見る', '03', 'primary block') + btn('タイトルへ戻る', '01', 'block') + '</div>';
    if (st === 'choose') h = '<div class="stack-sm"><h1 class="h1">' + (pass ? '公式パスとログイン方法' : '次回からのログイン方法') + '</h1><p class="lead">' + (P.existing ? '今回の方法は、次回もそのまま使えます。パスキーも登録すると、指紋や顔だけで入れます。' : '「つづきから」で入るときの方法を決めます。1つ以上選んでください。') + '</p></div>' + pass + (pass ? '<h2 class="h3">次回からのログイン方法</h2>' : '') + '<div class="stack-sm">' + WAYS.map(function (w) {
      var on = P.ways.indexOf(w[0]) >= 0; return '<button type="button" class="pp-way' + (on ? ' is-on' : '') + '" data-way="' + w[0] + '"' + (on ? ' aria-pressed="true"' : ' aria-pressed="false" data-go="' + (w[0] === 'ext' ? '33/wallet' : '33/adding') + '"') + '><span class="logo" style="background:' + w[3] + '">' + w[2] + '</span><span class="tx"><b>' + w[1] + (w[0] === 'ext' && P.ext ? '（' + P.ext + '）' : '') + '</b><small>' + w[4] + '</small></span><span class="st">' + (on ? '✓ 登録済み' : '登録する') + '</span></button>'; }).join('') + '</div>' +
      (P.ways.length === 1 ? status('info', 'もう1つ登録しておくと安心です', '機種変更やアカウントの停止で入れなくなったときに、もう一方の方法で入れます。') : '') +
      '<button type="button" class="btn primary block" data-go="11/checking"' + (P.ways.length && own ? '' : ' disabled') + '>SchoolParkCity へ進む</button>' + (P.ways.length && !own ? '<div class="center">' + SP.link('公式パスはあとで紐付ける', '33/later') + '</div>' : '');
    if (st === 'wallet') h = '<h1 class="h1">外部ウォレットを選ぶ</h1><p class="small">署名で本人の所有を確かめます。手数料はかかりません。送金や承認（approve）ではありません。</p><div class="stack-sm">' + [['MetaMask', 'M', '#f6851b'], ['HashPort Wallet', 'H', '#1b4fd8'], ['そのほかのウォレット', 'W', '#3b99fc']].map(function (w) { return '<button type="button" class="pp-way" data-way="ext" data-ext="' + w[0] + '" data-go="33/adding"><span class="logo" style="background:' + w[2] + '">' + w[1] + '</span><span class="tx"><b>' + w[0] + '</b></span><span class="st">つなぐ</span></button>'; }).join('') + '</div>' + SP.keyNote();
    if (st === 'adding') h = '<div class="center stack" style="padding:32px 0"><div class="spinner" role="progressbar" aria-label="登録中"></div>' + status('wait', 'ログイン方法を登録しています', '別の画面が開いた場合は、そちらで続けてください。') + '</div>';
    if (st === 'used') h = status('warn', 'この方法は、別の SchoolPark ID で使われています', 'この LINE・Google・ウォレットは、すでに別の SchoolPark ID（今の Emu の会員の ID など）につながっています。1つの方法を2つの ID で使うことはできないため、自動ではつなぎません。そちらの ID で入るときは「つづきから」で、このパスポートには別の方法を選んでください。') + '<div class="stack-sm">' + btn('別の方法を選ぶ', '33', 'primary block') + btn('以前のIDについて問い合わせる', '30/contact', 'block') + '</div>';
    return page('<div class="stack-lg">' + (P.existing ? '' : flow(3)) + h + '</div>', { w: 'narrow', back: st === 'choose' ? (P.existing ? '08' : '03') : '33', backLabel: st === 'choose' && !P.existing ? 'パス一覧' : '戻る' });
  });
  put('33', '08');

  /* 02 紹介: 次はパスポート発行 */
  wrap('02', function (d) {
    d.querySelectorAll('[data-go="03"]').forEach(function (b) { b.setAttribute('data-go', '32'); b.textContent = 'パスポートをつくる'; });
    if (!P.existing) d.querySelector('[data-screen-root]').insertAdjacentHTML('beforeend', '<div class="pp-next"><span>次は、SchoolParkパスポートの発行です</span>' + btn(P.issued ? '続きへ進む' : 'パスポートをつくる →', P.issued ? '32/issued' : '32', 'primary') + '</div>');
  });
  /* 03・04: パスポートを作った人には今の位置を示す */
  ['03', '04'].forEach(function (id) { wrap(id, function (d) { if (P.issued && !P.done) { var m = d.querySelector('main > .stack-lg'); m.insertAdjacentHTML('afterbegin', flow(2)); } }); });
  /* 08 2 回目以降: 前回と同じ方法で 1 回押すだけ */
  S['08'].states.splice(1, 0, { k: 'quick', l: '2回目以降（前回と同じ方法）' });
  var login = S['08'].render;
  S['08'].render = function (st) {
    if (st !== 'quick') return login(st);
    var w = WAYS.find(function (x) { return x[0] === (SP.ppLast() || 'key'); });
    return '<div class="auth-scene" data-screen-root>' + SP.stars() + '<div class="auth-card stack"><div class="face"><img src="' + A + 'reizo-happy.webp" alt=""></div><div class="center stack-sm"><h1 class="h2">おかえりなさい</h1><p class="small">前回と同じ方法で、すぐに入れます。</p></div>' +
      '<button type="button" class="btn primary block" data-quick data-go="08/loading">' + w[1] + 'で入る</button><div class="center">' + SP.link('ほかの方法で入る', '08') + '</div><hr class="divider"><p class="tiny center">ほかの人と使う端末では、' + SP.link('この端末の記録を消す', '08/default') + '</p></div>' + SP.ribbon(true) + '</div>';
  };
  /* 08 ログイン: 33 で選べる方法と同じものをそろえる */
  wrap('08', function (d, st) {
    if (st === 'quick') return;
    var m = d.querySelector('.auth-btn.mail'); if (m) m.insertAdjacentHTML('beforebegin', '<button type="button" class="auth-btn" data-go="08/loading"><span class="logo" style="background:#a8441f;color:#fff">S</span>SchoolParkパスポートで続ける</button><button type="button" class="auth-btn" data-go="08/loading"><span class="logo" style="background:#23306b;color:#fff">◎</span>パスキーで続ける</button>');
    if (m) m.remove();   // 2026-12-19 ログイン画面のメール案内は外した（第二工程の記録）
    if (st === 'more') { var w = d.querySelectorAll('.auth-btn')[1]; w.insertAdjacentHTML('beforebegin', '<button type="button" class="auth-btn" data-go="21/sign"><span class="logo" style="background:#1b4fd8;color:#fff">H</span>HashPort Wallet でログイン</button>'); w.lastChild.data = 'そのほかのウォレットでログイン'; }
    if (st === 'loading') { var t = d.querySelector('.h3'); if (t) t.textContent = '本人の確認をしています…'; }
    // メールで登録していた方（2026-12-26 創業者: メール以外でパスポートを作り直して使う）
    if (st === 'default' || st === 'more') { var ab = d.querySelectorAll('.auth-btn'); if (ab.length) ab[ab.length - 1].insertAdjacentHTML('afterend', '<details class="mail-old"><summary>メールで登録していた方へ</summary><p class="small">メールでは入れなくなりました。メール以外の方法（パスキー・LINE・Google・ウォレット）で、新しいパスポートを作ってください。前の ID の記録は、新しいパスポートには自動で移りません。必要な方は、お問い合わせください。</p>' + SP.btn('新しいパスポートを作る', '32', 'block') + '</details>'); }
    d.querySelectorAll('.center .linkbtn[data-go="03"]').forEach(function (b) { b.setAttribute('data-go', '02'); });
  });
  /* 09 受け取り先: 内蔵 Wallet も選べる */
  wrap('09', function (d, st) { if (st !== 'link') return; var c = d.querySelector('.radio-card.is-off'); c.classList.remove('is-off'); c.querySelector('input').disabled = false; c.querySelector('b').textContent = 'SchoolParkパスポートの内蔵ウォレット'; c.querySelector('p').textContent = 'パスポートと一緒に用意したウォレットです。'; });

  document.addEventListener('input', function (e) { if (e.target.id !== 'ppName') return; P.name = e.target.value.trim(); document.getElementById('ppShow').textContent = P.name || '　'; document.getElementById('ppErr').textContent = ''; });
  /* 写真: 正方形に切り出して 256px の JPEG にする（City のプロフィール・今の Emu と同じ） */
  function shrink(file) { return new Promise(function (ok, ng) { var u = new FileReader(); u.onerror = ng; u.onload = function () { var im = new Image(); im.onerror = ng; im.onload = function () { var s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 256, 256); ok(c.toDataURL('image/jpeg', .82)); }; im.src = u.result; }; u.readAsDataURL(file); }); }
  function picture(v) { P.avatar = v; var i = document.getElementById('ppPic'); if (!i) return; i.src = v || A + 'reizo-wave.webp'; i.classList.toggle('is-own', !!v); document.getElementById('ppClear').hidden = !v; document.getElementById('ppPicErr').textContent = ''; }
  document.addEventListener('change', function (e) { if (e.target.id !== 'ppFile') return; var f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) shrink(f).then(picture, function () { document.getElementById('ppPicErr').textContent = 'この画像は読み込めませんでした。別の画像でお試しください。'; }); });
  document.addEventListener('click', function (e) { if (e.target.id === 'ppClear') picture(''); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'ppName' && !e.isComposing) document.getElementById('ppGo').click(); });
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('#ppGo,[data-carry],[data-way],.auth-btn,[data-quick],[data-go="08/default"],[data-go="11/checking"]'); if (!g) return;
    if (g.dataset.go === '08/default') { keep(''); return; }
    if (g.dataset.go === '11/checking' && P.ways.length) { keep(P.ways.indexOf('key') >= 0 ? 'key' : P.ways[P.ways.length - 1]); return; }
    if (g.hasAttribute('data-quick')) { P.quick = P.done = true; return; }
    if (g.classList.contains('auth-btn') && !g.hasAttribute('data-carry')) { var t = g.textContent; P.quick = false; P.ways = [/LINE/.test(t) ? 'line' : /Google/.test(t) ? 'google' : /パスキー/.test(t) ? 'key' : /パスポート/.test(t) ? 'pass' : 'ext']; if (P.ways[0] === 'ext') P.ext = (t.match(/MetaMask|HashPort Wallet/) || [''])[0]; return; }
    if (g.id === 'ppGo') { if (!P.name) { e.preventDefault(); e.stopImmediatePropagation(); document.getElementById('ppErr').textContent = '名前を入れてください'; document.getElementById('ppName').focus(); return; } P.carried = false; if (P.name) SP.data.user.name = esc(P.name); }
    else if (g.hasAttribute('data-carry')) P.carried = true;
    else { P.adding = g.dataset.way; if (g.dataset.ext) P.ext = g.dataset.ext; }
  }, true);
  SP.ppReset = function () { P.issued = P.carried = P.done = P.existing = P.quick = false; P.name = P.avatar = P.ext = P.hexa = P.link = ''; P.jpyc = 0; P.ways = []; SP.data.user.name = '見本 はなこ'; var o = SP.p2order; o.item = 0; o.paid = o.sent = false; };
  SP.ppAfter = function (c, app) {
    if (c.id === '34' && c.st === 'ready' && P.jpyc < 2000) { P.jpyc = 5000; app.querySelector('.pp-bal b').firstChild.data = '5,000'; }
    if (c.id === '05' && (c.st === 'p1' || c.st === 'p3')) { P.hexa = c.st === 'p1' ? '第一弾' : '第三弾'; if (P.link !== 'linked') P.link = 'pending'; }
    if (c.id === '33' && (c.st === 'review' || c.st === 'later')) { P.link = 'pending'; SP.ppPend = { hexa: P.hexa }; }   // ページを開いている間だけ覚える
    if (c.id === '11' && P.hexa === '第一弾' && !SP.p2order.sent) { var w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT), n; while ((n = w.nextNode())) n.data = n.data.replace('第三弾', '第一弾'); }
    if (c.id === '32' && c.st === 'issued') P.issued = true;
    if (c.id === '11') { P.done = true; SP.ppPend = null; }
  };
  SP.ppKeep = keep; SP.ppNames = NAMES;
  SP.ppAdded = function () { if (P.adding && P.ways.indexOf(P.adding) < 0) P.ways.push(P.adding); P.adding = ''; };
})(window.SP);
