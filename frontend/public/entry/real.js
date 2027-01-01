/* 本物のログイン・パスポート発行につなぐ（第二工程の作業用ブランチだけで読み込む。Vercel の見本では使わない）。
   - 既存の人: /api/phase02/*（本番の既存 Emu を読み取るだけ。書き込みはしない）
   - はじめての人: /staging/api/setup/*（この PC の中の隔離環境に、本当にパスポートを発行する）
   - JPYC・公式パスの購入は見本のまま。お金・NFT は動かない。入場の判断はサーバーがする */
(function (SP) {
  'use strict';
  var P = SP.pp, W = window.SimpleWebAuthnBrowser, I = SP.inner, NEW = '/staging/api/setup/', OLD = '/api/phase02/';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var LIVE = !!window.SP_LIVE;   // 本番: アドレスは 1 つ（localhost と 127.0.0.1 の行き来は確認用だけ）
  var R = SP.real = { who: '', me: null, method: '', note: '', run: 0, busy: false };
  // この端末に残すのは「どちらの入口か」と「ウォレットの種類」だけ
  var KEY = 'sp_entry_kind', mem = function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  var remember = function (o) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(mem(), o))); } catch (e) { } };
  var MSG = { SALE_NOT_OPEN: '第二弾の販売は、まだ始まっていません。始まると、この画面から購入できます。', JPYC_PAUSED: 'JPYC での直接のお支払いは準備中です。すてぶるペイをお使いください。', STABLE_NOT_READY: 'すてぶるペイは、お店の設定がまだ終わっていないので使えません。カードをお使いください。', STABLE_UNREACHABLE: 'すてぶるペイにつながりません。もう一度押すと、同じ注文のまま続けられます。', STABLE_REJECTED: 'すてぶるペイで支払いを始められませんでした。ほかの方法をお試しください。', STABLE_PENDING_OTHER: 'お支払い待ち、またはお届け待ちの公式パスがあります。二重に払わないよう、届くまで次の注文はできません。', STABLE_ENDED: 'すてぶるペイの支払いは成立しませんでした。振り込み済みの日本円は、あなたの JPYC の残高に残ります。', DEMO_OFF: 'この確認用サイトでは、LINE・Google のログインは使えません。「SchoolParkパスポートで続ける」か、公式パスの画面の「パスポートを作る」をお使いください。', RATE_LIMITED: '短い時間に何度も押されたので、いったん止めました。1分ほど待ってから、もう一度お試しください。', LINE_OTHER_BROWSER: 'LINE から、はじめとは別のブラウザに戻りました。このまま「もう一度試す」から LINE を選ぶと、ここで続けられます。', LINE_CANCELLED: 'LINE の連携をやめました。ほかの方法を選ぶか、もう一度お試しください。', invalid_proof: '確認の有効期限が切れました。もう一度お試しください。', CHALLENGE_EXPIRED: '確認の有効期限が切れました。もう一度お試しください。', LINK_LIMIT_REACHED: 'これ以上、ログイン方法を追加できません。', login_method_removed: 'この方法は登録が外れています。別の方法でお試しください。', GOOGLE_OFF: 'Google の追加は準備中です。', LINE_LOGIN_FAILED: 'LINE の確認ができませんでした。もう一度お試しください。', WALLET_LOGIN_FAILED: 'アプリでの確認ができませんでした。もう一度お試しください。', LOGIN_FAILED: 'ログインの確認ができませんでした。もう一度お試しください。', METHOD_REQUIRED: 'ログイン方法を選んでください。', EXISTING_PASSPORT_REQUIRED: 'この方法につながった SchoolPark ID が見つかりません。以前と違う方法かもしれません。はじめての方は、公式パスの画面の「パスポートを作る」から発行してください。', IDENTITY_REVIEW_REQUIRED: 'ID の紐付けに確認が必要です。お問い合わせください。', READONLY_FIREBASE_REQUIRED: '既存の ID を読み取る設定が、いま使えません。', LINE_NOT_CONFIGURED: 'LINE の接続設定が、いま使えません。', METAMASK_NOT_FOUND: 'MetaMask が見つかりません。MetaMask を入れたブラウザで開いてください。', WRONG_CHAIN: 'ネットワークを Polygon に切り替えてください。', ACCOUNT_CHANGED: 'お財布のアカウントが途中で変わりました。もう一度お試しください。', PASSKEY_VERIFICATION_FAILED: 'このパスキーは既存の会員として登録されていません。ここで新しくパスポートを発行した方は「SchoolParkパスポートで続ける」を選んでください。', RECENT_LOGIN_REQUIRED: '安全のため、もう一度ログインしてから登録してください。', PASSKEY_REAUTH_REQUIRED: '登録済みのパスキーでログインしてから追加してください。', passkey_reauthentication_required: '登録済みのパスキーでログインしてから追加してください。', recent_login_required: '安全のため、もう一度ログインしてから登録してください。', unknown_key: 'このパスキーのパスポートが見つかりません。既存の会員の方は「パスキーで続ける」を選んでください。', BAD_WORDS: '控えの言葉が正しくありません。12語を、順番どおりに入れてください。', OTHER_WALLET: 'この控えは、別のお財布のものです。このパスポートのお財布の控えを入れてください。', WRONG_PASSPHRASE: '合言葉が違います。', WRONG_PASSKEY: 'このお財布は、別のパスキーで守られています。お財布をつくったときのパスキーを選んでください。', NO_INNER_WALLET: 'この端末にお財布の鍵がありません。控えから戻してください。', INSUFFICIENT_EMUER: 'EMUER が足りません。', NEED_PASSPHRASE: '合言葉を入れてください。', INSUFFICIENT_JPYC: '確認用の JPYC が足りません。', CARD_NOT_PAID: 'Stripe の支払いがまだ終わっていません。支払い画面で済ませてから、もう一度確かめてください。', CARD_UNAVAILABLE: 'カード払いが、いま使えません。', PAY_SOURCE: '支払い元がパスポートのお財布ではありません。', JPYC_NOT_SENT: 'JPYC がまだ送られていません。取り消して、もう一度お試しください。', INVALID_TX_HASH: 'JPYC の支払いがまだ送られていません。取り消して、もう一度お試しください。', TX_NOT_FOUND: 'JPYC の支払いが見つかりません。取り消して、もう一度お試しください。', login_required: 'ログインの期限が切れました。もう一度ログインしてください。', OTHER_PASSPORT: '別のパスポートのパスキーが選ばれました。いま開いているパスポートのものを選んでください。', inner_wallet_required: '受け取り先のお財布がまだありません。先に、パスポートの「私のお財布」で作ってください。', session_expired: 'ログインの期限が切れました。もう一度ログインしてください。', offline: 'サーバーにつながりません。通信を確かめて、もう一度お試しください。', NotAllowedError: '本人の確認が中断されました。もう一度お試しください。', InvalidStateError: 'この端末のパスキーは、すでに登録されています。', 'auth/popup-closed-by-user': 'Google の画面が閉じられました。もう一度お試しください。', 'auth/popup-blocked': 'Google の画面を開けませんでした。ポップアップを許可してください。', 'auth/unauthorized-domain': 'この確認用のアドレスでは、Google ログインが許可されていません。', WALLET_CANCELLED: 'お財布の選択をやめました。' };
  var say = function (e) { var k = e && (e.code || e.name); return MSG[e && e.message] || MSG[k] || MSG[e && e.name] || MSG[e && e.cause && e.cause.name] || (k === 4001 ? 'アプリで取り消されました。' : 'うまくいきませんでした。もう一度お試しください。（' + esc(k && k !== 'Error' ? k : e && e.message) + '）'); };
  /* 読むだけの通信は、一瞬切れても自動で 3 回までやり直す（2026-12-26。12/25 に JPYC の準備が 1 回だけ「つながりません」になった）。支払い・発行など、2 回送ってはいけないものはやり直さない */
  var READ = /^(me|sale-info|balances)$/;
  async function api(base, path, data) {
    var safe = data === undefined || READ.test(path) || path === 'sale-rpc' && data && !/^eth_send/.test(data.method);
    for (var n = 0; ; n++) try { return await once(base, path, data); } catch (e) { if (!safe || e.message !== 'offline' || n > 2) throw e; await new Promise(function (ok) { setTimeout(ok, 400 * Math.pow(2, n)); }); }
  }
  async function once(base, path, data) {
    var r, v; try { r = await fetch(base + path, data === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch (e) { throw Error('offline'); }
    v = await r.json().catch(function () { return {}; }); if (!r.ok) { var x = Error(v.error || (r.status >= 500 ? 'offline' : 'HTTP_' + r.status)); x.status = r.status; x.owner = v.owner; throw x; } return v;
  }
  async function who() { return took(R.who === 'new' ? await api(NEW, 'me') : await api(OLD, 'me')); }
  function took(v) { R.me = v; SP.data.user.id = R.id = v.schoolParkId || v.passportId; if (R.who === 'new') SP.data.user.name = esc(v.displayName || '（名前なし）'); return v; }
  function host(name, hash, q) { if (LIVE) name = location.hostname; var u = new URL('/entry/', location.href); u.hostname = name; u.search = q || ''; u.hash = hash; location.assign(u); return new Promise(function () { }); }   // パスキーは localhost、LINE の戻り先は 127.0.0.1 に決まっている
  var query = function (k) { return new URLSearchParams(location.search).get(k); }, clean = function () { history.replaceState(null, '', '?bare=1' + location.hash); };
  var start = function (purpose) { return api(NEW, 'proof-start', { purpose: purpose }); };
  async function startLink() { try { return await start('link'); } catch (e) { if (e.message !== 'recent_login_required') throw e; await confirm(); return start('link'); } }   // 発行から時間がたっていたら、もう一度本人確認
  /* LINE へ行く間の、購入の見本の進み具合（このタブの中だけ） */
  var leave = function () { sessionStorage.setItem('spKeep', JSON.stringify([SP.p2order, P.hexa, P.link, P.jpyc])); }, come = function () { try { var k = JSON.parse(sessionStorage.getItem('spKeep')); if (k) { Object.assign(SP.p2order, k[0]); P.hexa = k[1]; P.link = k[2]; P.jpyc = k[3]; } } catch (e) { } sessionStorage.removeItem('spKeep'); };
  var local = function (hash) { return location.hostname === '127.0.0.1' ? host('localhost', hash) : null; };

  /* ---- 発行（はじめての人） ---- */
  async function issue() {
    if (local('#/32')) return new Promise(function () { });
    if (!R.registered && await session()) return;   // この端末に発行済みのものがあれば、二重に発行しない
    if (!R.registered) { var o = await api(NEW, 'signup-options', { name: P.name }), g = await W.startRegistration({ optionsJSON: I.ask(o) }); I.take(g); await api(NEW, 'signup-finish', g); R.registered = g.id; }   // 1回目: 登録
    var secret = await confirm(R.registered);   // 2回目: 本人確認 → 発行
    if (P.name) await api(NEW, 'profile', Object.assign({ displayName: P.name }, P.avatar ? { avatar: P.avatar } : {}));
    R.registered = false; await only('new'); R.who = 'new'; await who();
    if (secret) for (var i = 1; i <= 3; i++) try { await innerWallet(secret, R.cred); break; } catch (e) {   // 通信などで止まったら、同じウォレットのまま 3 回までやり直す（2026-12-25: 1 回で黙ってあきらめ、ウォレットなしで発行が終わることがあった）
      console.warn('inner wallet try ' + i + ': ' + String(e && e.message).replace(/0x[0-9a-f]+/gi, '').slice(0, 60)); if (i < 3) { await new Promise(function (r) { setTimeout(r, 600 * i); }); await who().catch(function () { }); }
      else R.unmade = true;   // それでもだめなら、発行は取り消さず、画面で知らせる（パスポートのウォレットの頁から続けられる）
    }
    P.ways = ['pass', 'key']; P.existing = P.carried = false; remember({ who: 'new' }); SP.ppKeep('pass'); R.live = 0;
  }
  /* 登録済みのパスキーで本人確認する。戻り値は内蔵ウォレットの鍵を守る値（サーバーへは送らない） */
  async function confirm(id) { var a = I.ask(await api(NEW, 'login-options', id ? { id: id } : {})), r = await W.startAuthentication({ optionsJSON: a }), s = I.take(r); R.cred = r.id; await api(NEW, 'login-finish', r); return s; }
  /* 前からの会員（City 側のログイン）が、同じ SchoolPark ID のまま、パスポートのウォレットと第二弾の購入へ進む（2026-12-30 創業者「今日直す」。それまでは「準備中」で、買うところで断られていた）。
     別の人のパスポートになったら使わない */
  async function same(id) { var m = await api(NEW, 'me'); if (m.schoolParkId === id) return m; await api(NEW, 'logout', {}).catch(function () { }); throw Error('OTHER_PASSPORT'); }
  async function cross() { var id = R.id, b = await start('enter'), c = await api(OLD, 'member/passport', { bind: b.bind }); await api(NEW, 'proof-finish', { code: c.proof }); return same(id); }
  /* 同時に 2 回走らせない（一覧を開いてすぐ選ぶと、券を取り合って両方だめになっていた 2026-12-30） */
  var buying = null;
  function buyer() { if (!buying) { buying = crossing(); buying.then(function () { buying = null; }, function () { buying = null; }); } return buying; }
  async function crossing() { if (!LIVE || R.who !== 'member') return false; var m = await cross(); R.who = 'new'; took(m); P.issued = P.existing = true; mine(); return true; }
  async function home() { if (!LIVE || R.who !== 'new' || !R.me || !R.me.member) return; var v = await api(OLD, 'me').catch(function () { return null; }); if (v && v.passportId === R.id) { R.who = 'member'; took(v); P.issued = P.existing = true; mine(); } }   // パスポートの本は、会員の記録で見せる
  /* 会員の本人確認。はじめてなら、この端末のパスキーを 1 つ登録する */
  async function sure() {
    var id = R.id, rec = await I.record(id); if (R.who !== 'member') return confirm(rec && rec.cred);
    var m = await cross(), key = rec && rec.cred || m.keys.length === 1 && m.keys[0].id || '';
    if (!m.keys.length) { var o = await api(NEW, 'register-options', {}), g = await W.startRegistration({ optionsJSON: I.ask(o) }); I.take(g); await api(NEW, 'register-finish', g); key = g.id; }
    var s = await confirm(key); await same(id); return s;
  }
  async function innerWallet(secret, cred, words) {
    var rec = await I.record(R.id), w = rec && !words ? await I.open(R.id, secret) : null, want = R.me.innerWallet;
    if (words) { var e = await I.ethers(); if (!e.utils.isValidMnemonic(words)) throw Error('BAD_WORDS'); if (want && e.Wallet.fromMnemonic(words).address.toLowerCase() !== want) throw Error('OTHER_WALLET'); }
    if (!w) w = await I.make(R.id, secret, cred, words);
    if (want !== w.address.toLowerCase()) { var c = await api(NEW, 'wallet-options', { address: w.address }); await api(NEW, 'wallet-finish', { ticket: c.ticket, signature: await w.signMessage(c.message) }); await api(NEW, 'inner-wallet', { address: w.address }); }
    await who();
  }
  /* City の中（panel）では、City に入っている本人だけを出す。同じブラウザに別の人のログインが残っていても、そちらは開かない（2026-12-27 創業者の画面で、別の人のパスポートが開いた） */
  var inCity = window.parent !== window && query('panel') !== null;
  async function cityMan() {
    var v = await api(OLD, 'me'), ok = false;
    if (v.issued) { R.who = 'new'; try { await who(); ok = R.id === v.passportId; } catch (e) { if (e.status !== 401) { R.who = ''; throw e; } } }
    if (!ok) { R.who = 'member'; await who(); }   // 入口側のログインが切れている・別の人のとき: City のログイン（OLD）で、City の本人を出す
    mine(); return true;
  }
  async function session() { if (inCity) return cityMan(); try { var v = await api(NEW, 'me'); R.who = 'new'; took(v); mine(); return true; } catch (e) { return false; } }   // 確かめている間は R.who を変えない（同時にパスポートの本を開いた会員が「期限切れ」になっていた 2026-12-30）

  /* ---- ログイン ---- */
  var fb; function firebase() {
    return fb || (fb = (async function () {
      var c = await api(OLD, 'firebase-config'), a = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'), m = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
      var auth = m.getAuth(a.getApps()[0] || a.initializeApp(c)); await auth.authStateReady(); return { auth: auth, m: m };
    })().catch(function (e) { fb = null; throw e; }));
  }
  function wcUri(root) { var n = root.querySelectorAll('*'); for (var i = 0; i < n.length; i++) { var u = n[i].getAttribute('uri'); if (u && u.indexOf('wc:') === 0) return u; if (n[i].shadowRoot && (u = wcUri(n[i].shadowRoot))) return u; } return ''; }
  async function provider(kind) {
    var p;
    if (kind === 'metamask') { p = window.ethereum && window.ethereum.providers && window.ethereum.providers.find(function (x) { return x.isMetaMask; }) || window.ethereum; if (!p || !p.isMetaMask) throw Error('METAMASK_NOT_FOUND'); }
    else {
      var t = setInterval(function () { var u = wcUri(document), b = document.getElementById('rlWc'); if (u && b) { b.hidden = false; b.querySelector('textarea').value = u; } }, 400);
      try { if (!await window.emuChooseWallet()) throw Error('WALLET_CANCELLED'); } finally { clearInterval(t); } p = window.ethereum;
    }
    var a = await p.request({ method: 'eth_requestAccounts' });
    if (Number(await p.request({ method: 'eth_chainId' })) !== 137) await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] });
    if (Number(await p.request({ method: 'eth_chainId' })) !== 137) throw Error('WRONG_CHAIN');
    return { address: a[0], sign: async function (text) {
      var hex = '0x' + Array.from(new TextEncoder().encode(text), function (b) { return b.toString(16).padStart(2, '0'); }).join(''), s = await p.request({ method: 'personal_sign', params: [hex, a[0]] });
      var n = await p.request({ method: 'eth_accounts' }); if (!n[0] || n[0].toLowerCase() !== a[0].toLowerCase()) throw Error('ACCOUNT_CHANGED'); return s; } };
  }
  /* LINE へ行く前の控え。スマホの LINE は新しいタブで戻ることがあるので、10 分だけ端末にも残す（読むのは preview-client.js） */
  function away(o) { sessionStorage.setItem('spEntry', JSON.stringify(o)); if (LIVE) try { localStorage.setItem('spEntry', JSON.stringify(Object.assign({ at: Date.now() }, o))); } catch (e) { } }
  function drop() { sessionStorage.removeItem('spEntry'); try { localStorage.removeItem('spEntry'); } catch (e) { } }
  /* すでにログインしている人には、もう一度ログインさせない（2026-12-29 創業者「何回もログインになる」）。?again=1 は、わざと入り直すとき（送る公式パスのページ） */
  async function look() {
    if (!LIVE || inCity || R.who || R.looking || query('again')) return; R.looking = true;
    try {
      var h = location.hash, id = R.run, quick = /^#\/08\/quick/.test(h);
      for (var w of mem().who === 'member' ? ['member', 'new'] : ['new', 'member']) {
        var v = await api(w === 'new' ? NEW : OLD, 'me').catch(function () { return null; }); if (R.who || location.hash !== h || id !== R.run) return; if (!v) continue;
        R.who = w; took(v); P.issued = true; P.existing = w === 'member'; P.quick = quick; mine(); remember({ who: w }); if (stay) { stay = false; SP.walkReplace('09/found'); return; } SP.walkReplace('11/checking'); return;
      }
    } finally { R.looking = false; }
  }
  /* 公式パスの一覧やパスポート発行の画面を直接開いたとき: この端末でログイン中の人を思い出す。会員に、別のパスポートを新しく作らせない（2026-12-30） */
  async function known() {
    for (var w of mem().who === 'member' ? ['member', 'new'] : ['new', 'member']) {
      var v = await api(w === 'new' ? NEW : OLD, 'me').catch(function () { return null; }); if (R.who) return true; if (!v) continue;
      R.who = w; took(v); P.issued = true; P.existing = w === 'member' || !!v.member; mine(); return true;
    }
    return false;
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-p2]')) R.want = true; }, true);   // ログインを思い出す前に「この子にする」を押した人を、買う画面へ戻す
  var stay = /^#\/09\/found/.test(location.hash);   // City の「入口へ」から戻った人: City へ自動で進まず、確認の画面で止まる（街が開けない端末で、行き来をくり返さない）
  document.addEventListener('visibilitychange', function () { if (!document.hidden && /^#\/08(\/(default|more|quick|loading))?$/.test(location.hash)) look(); });   // 別のタブでログインが済んでいたとき
  /* 1 つのブラウザに、別の人のログインを残さない（覚える時間が長いので） */
  var only = function (w) { return LIVE ? api(w === 'new' ? OLD : NEW, 'logout', {}).catch(function () { }) : null; };
  // LINE の画面からブラウザの「戻る」で戻ったとき（127.0.0.1 の受け取り口に、何も持たずに戻ってくる）: やめたのと同じ扱いで元の画面へ
  function lineBack() {
    var raw = sessionStorage.getItem('spEntry'); if (!raw || !LIVE && location.hostname !== '127.0.0.1' || location.search.match(/[?&](proof|ng|line|code|error)=/) || R.method) return false;
    var from = {}; try { from = JSON.parse(raw) || {}; } catch (e) { } drop();
    if (from.link) { var u = new URL('/entry/', location.href); if (!LIVE) u.hostname = 'localhost'; u.search = '?ng=LINE_CANCELLED&way=line'; u.hash = '/33/adding'; location.replace(u); }
    else { sessionStorage.setItem('spEntryError', 'LINE_CANCELLED'); location.replace('/entry/#/08/error'); }
    return true;
  }
  async function login(m) {
    if (!LIVE && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && (m === 'line' || m === 'google')) throw Error('DEMO_OFF');   // 確認専用の公開サイトでは、今の Emu の会員のログインは止めている
    var way = { line: 'line', google: 'google', metamask: 'ext', hashport: 'ext', key: 'key', pass: 'pass' }[m];
    if (m === 'line') {
      SP.ppKeep('line'); remember({ who: 'member' });
      if (LIVE) { if (!R.cfg) R.cfg = await api(OLD, 'auth-config'); if (!R.cfg.line) throw Error('LINE_NOT_CONFIGURED'); R.bind = (await start('enter')).bind; R.link = false; }
      else if (location.hostname === 'localhost') { var b = await start('enter').catch(function () { return { bind: '0' }; }); return host('127.0.0.1', '#/08/loading', '?line=' + (P.quick ? 'quick' : '1') + '&bind=' + b.bind); }
      if (!R.bind) return host('localhost', '#/08/loading', '?line=' + (P.quick ? 'quick' : '1'));   // 受け渡しの券は、パスポートのある localhost で始める
      var u = (await api(OLD, 'line/start', {})).url; away({ quick: P.quick, link: R.link, bind: R.bind === '0' ? '' : R.bind }); location.assign(u); return new Promise(function () { });
    }
    if (m === 'pass') {
      if (local('#/08')) return new Promise(function () { });
      await confirm(); R.who = 'new'; P.existing = false;
    } else {
      if (m === 'google') { var f = await firebase(), g = new f.m.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); var t = await (await f.m.signInWithPopup(f.auth, g)).user.getIdToken();
        var own = R.cfg && R.cfg.googleLink && (LIVE || location.hostname === 'localhost') ? await start('enter').catch(function () { return null; }) : null, got = await api(OLD, 'login', own ? { idToken: t, bind: own.bind } : { idToken: t });
        if (got.proof) return entered('google', got.proof); }
      else if (m === 'key') { if (local('#/08')) return new Promise(function () { }); var k = await api(OLD, 'passkey/login/options', {});
        try { await api(OLD, 'passkey/login/finish', { ticket: k.ticket, response: await W.startAuthentication({ optionsJSON: k.options }) }); }
        catch (e) { if (e.message !== 'PASSKEY_VERIFICATION_FAILED') throw e;   // SchoolPark パスポート（新しく発行した人）のパスキーを選んだとき: パスポートの入口で確かめ直す
          await confirm(); await only('new'); R.who = 'new'; P.existing = false; remember({ who: 'new' }); SP.ppKeep('pass'); return; } }
      else if (m === 'metamask' || m === 'hashport') { var w = await provider(m), n = await api(OLD, 'wallet/nonce', { address: w.address }), sg = await w.sign(n.message), wb = location.hostname === '127.0.0.1' ? null : await start('enter').catch(function () { return null; });
        var wr = await api(OLD, 'wallet/login', Object.assign({ address: w.address, nonce: n.nonce, signature: sg }, wb ? { bind: wb.bind } : {})); remember({ ext: m }); if (wr.proof) return entered('ext', wr.proof); }
      else throw Error('METHOD_REQUIRED');
      R.who = 'member'; P.existing = true;
    }
    await only(R.who); await who(); P.issued = true; mine(way); SP.ppKeep(way); remember({ who: R.who });
  }
  /* 新しく発行した人が、登録した LINE・Google・ウォレットで入る。同じパスポートに戻る */
  async function entered(way, code) { await api(NEW, 'proof-finish', { code: code }); await only('new'); R.who = 'new'; P.existing = false; await who(); P.issued = true; mine(way); SP.ppKeep(way); remember({ who: 'new' }); }
  function outside() { return (R.me.wallet ? R.me.wallet.addresses : []).filter(function (a) { return a !== R.me.innerWallet; }); }
  function mine(way) {   // 登録済みとして見せるのは、サーバーの記録にある方法と、いま使えた方法だけ
    if (R.who === 'new') { P.ways = ['pass', 'key'].concat(['line', 'google'].filter(function (w) { return (R.me.methods || []).indexOf(w) >= 0; })); if (outside().length) P.ways.push('ext'); return; }
    var s = (R.me.providers || []).join(' '); P.ways = []; if (/LINE/i.test(s)) P.ways.push('line'); if (/Google/i.test(s)) P.ways.push('google'); if ((R.me.walletAddresses || []).length) P.ways.push('ext'); if (way && P.ways.indexOf(way) < 0) P.ways.push(way);
  }
  /* ---- 次回からの方法を足す ---- */
  async function add() {
    var code = query('proof'), ng = query('ng');
    if (code || ng) {   // LINE から戻った
      clean(); come(); R.who = 'new'; P.existing = false; P.issued = true; await who(); mine(); if (ng) throw Error(ng);
      await api(NEW, 'proof-finish', { code: code }); await who(); mine(); P.adding = ''; R.note = ''; return;
    }
    if (P.adding === 'line' && R.who === 'new') { if (local('#/33')) return new Promise(function () { }); var b = await startLink(); leave(); if (LIVE) { away({ quick: false, link: true, bind: b.bind }); location.assign((await api(OLD, 'line/start', {})).url); return new Promise(function () { }); } return host('127.0.0.1', '#/08/loading', '?line=link&bind=' + b.bind); }
    if (P.adding === 'google' && R.who === 'new') {
      if (!R.cfg || !R.cfg.googleLink) throw Error('GOOGLE_OFF');
      var f = await firebase(), g = new f.m.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); var t = await (await f.m.signInWithPopup(f.auth, g)).user.getIdToken();
      var s = await startLink(), r = await api(OLD, 'login', { idToken: t, bind: s.bind, link: true }); await api(NEW, 'proof-finish', { code: r.proof }); await who(); mine(); P.adding = ''; return;
    }
    if (P.adding === 'key' && R.who === 'member') {
      if (location.hostname === '127.0.0.1') { R.note = 'パスキーは https://localhost のアドレスで登録できます。LINE の方は、いまは LINE のままお使いください。'; return; }
      var k = await api(OLD, 'passkey/register/options', {}); await api(OLD, 'passkey/register/finish', { ticket: k.ticket, response: await W.startRegistration({ optionsJSON: k.options }) }); SP.ppKeep('key'); remember({ who: 'member' });
    } else if (P.adding === 'ext' && R.who === 'new') await linkWallet(/MetaMask/.test(P.ext) ? 'metamask' : 'hashport');
    else { R.note = 'この方法の追加は準備中です。'; return; }
    SP.ppAdded();
  }
  async function linkWallet(kind) { var w = await provider(kind), c = await api(NEW, 'wallet-options', { address: w.address }); await api(NEW, 'wallet-finish', { ticket: c.ticket, signature: await w.sign(c.message) }); await who(); mine(); }

  /* 1 画面につき 1 回だけ動かし、途中で画面を離れたら結果を捨てる */
  function go(fn, ok, ng) {
    var id = ++R.run; R.note = ''; R.busy = true;
    fn().then(function () { if (id === R.run) { R.busy = false; SP.walkReplace(typeof ok === 'function' ? ok() : ok); } }, function (e) { if (!LIVE && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) try { navigator.sendBeacon('/__clientlog', JSON.stringify({ code: String(e && (e.name + ':' + e.message) || e).slice(0, 120), screen: document.body.getAttribute('data-screen') })); } catch (x) { }   // 確認専用の公開サイトだけ: どこで止まったかをサーバーに残す
      if (id === R.run) { R.busy = false; R.note = say(e); SP.walkReplace(typeof ng === 'function' ? ng(e) : ng); } });
  }
  /* ---- 公式パス 第二弾のカード払い（Stripe のテスト環境。請求も NFT の移動もない） ---- */
  var SHOP = NEW.replace('setup/', 'phase02/shop/'), C = R.card = { state: '' };
  async function cardReady() { var v = await api(SHOP, 'products'), p = v.products.find(function (x) { return x.id === 'pass2-no-' + (SP.p2order.item || 1); }); var card = p && p.methods.indexOf('jpy_card') >= 0;
    /* 残高不足などで支払い終えていない自分の注文が、自分を締め出さないようにする（2026-12-30）。支払いへ進むと cardTidy が前の注文を片づける */
    if (card && p.soldOut && (await api(SHOP, 'orders')).orders.some(function (o) { return o.productId === p.id && o.method === 'jpy_card' && o.status === 'pending_payment'; })) return 'ready';
    return !p ? 'none' : p.soldOut ? 'taken' : card ? 'ready' : 'nokey'; }
  /* 前に開いたままのカードの支払い画面を片づける（2026-12-28 監査 A1-002: 届くまで 1 人 1 件）。払ってあればその注文へ、まだなら Stripe の画面ごと閉じる。確かめられないときは新しく作らない */
  async function cardTidy() {
    var rows = (await api(SHOP, 'orders')).orders.filter(function (o) { return /^pass2-no-\d+$/.test(o.productId) && o.method === 'jpy_card' && o.status === 'pending_payment'; });
    for (var o of rows) { try { C.order = (await api(SHOP, 'orders/' + o.id + '/confirm', {})).order; SP.p2order.item = +o.productId.slice(9); SP.p2order.how = 'card'; return true; } catch (e) { if (e.message !== 'CARD_NOT_PAID') throw e; await api(SHOP, 'orders/' + o.id + '/cancel', {}); } }
    return false;
  }
  R.cardTidy = cardTidy;
  async function cardPay() {
    if (await cardTidy()) return;
    var r = await api(SHOP, 'orders', { method: 'jpy_card', productId: 'pass2-no-' + SP.p2order.item, requestId: crypto.randomUUID() }), u = r.order.stripeUrl;
    if (!u || new URL(u).origin !== 'https://checkout.stripe.com') throw Error('CARD_UNAVAILABLE');
    sessionStorage.setItem('spOrder', r.order.id); leave(); location.assign(u); return new Promise(function () { });
  }
  async function cardBack() { var id = sessionStorage.getItem('spOrder'); sessionStorage.removeItem('spOrder'); clean(); come(); R.who = 'new'; await who(); P.existing = !!R.me.member; P.issued = true; mine(); if (!id) throw Error('CARD_NOT_PAID');
    try { C.order = (await api(SHOP, 'orders/' + id + '/confirm', {})).order; } catch (e) { if (e.message === 'CARD_NOT_PAID') await api(SHOP, 'orders/' + id + '/cancel', {}).catch(function () { }); throw e; } }
  async function check() {
    for (var i = 0; ; i++) {
      if (R.who || !await session()) await who();   // 読み込み直した直後は、まず入口のログインを見る
      R.pass = R.who === 'new' ? R.me.pass : R.me.admission;
      if (R.pass === 'verified' || R.who !== 'new' || !(R.jpyc && R.jpyc.got) || i >= 4) return;   // いま買ったばかりの人は、反映を少し待って確かめ直す
      await new Promise(function (ok) { setTimeout(ok, 1500); });
    }
  }
  /* 2026-12-27 創業者「ここらへんは作ってないの？」: 設計の見本のまま残っている画面（署名した（見本）・受付番号 REQ-SAMPLE など）は、本物の入口では絶対に出さない。どこから来ても、本物の画面へ送る */
  function sampleOnly(c) {
    var n = +c.id, isNew = R.who === 'new';
    if (c.id === '09' && c.st === 'link') return isNew ? '33' : '08/more';
    if (c.id === '09' && c.st !== 'found') return '32'; if (LIVE && c.id === '09' && !R.me) return '08/default';   // 読み直したとき: ログイン中なら look() がここへ戻す
    if (c.id === '10') return c.st === 'mismatch' ? '08/more' : ask('account');
    if (c.id === '13') return R.who ? '35/p1' : '02';
    if (n >= 15 && n <= 18) return '35/p1'; if (n === 19 || n === 20) return '35/p4'; if (n === 21) return isNew ? '33/wallet' : '08/more'; if (n >= 22 && n <= 24) return '35/p5';
    if (c.id === '26') return ask('emuer'); if (c.id === '27') return ask('nft'); if (c.id === '28' || c.id === '29') return '02'; if (c.id === '31') return '11/checking';
    if (c.id === '33' && c.st === 'review') return ask('nft'); if (c.id === '11' && (c.st === 'multi' || c.st === 'mismatch')) return '11/checking';
    return '';
  }
  /* お問い合わせ: 今の Emu と同じ受け口（/api/contact）へ送る。確認用の画面からは送らず、送っていないとはっきり出す */
  var Q = R.ask = { topic: 'general', text: '', email: '', state: '' }, TOPICS = [['nft', '公式パス・購入'], ['account', 'ログイン・以前の ID'], ['emuer', 'EMUER の移行'], ['membership', '支払い・返金・ご契約'], ['general', 'そのほか']];
  function ask(topic) { Q.topic = topic; Q.state = ''; return '30/contact'; }
  var OLD30 = SP.screens['30'].render;
  SP.screens['30'].render = function (st) {
    if (st === 'legal') return OLD30(st); var page = function (h) { return SP.page('<div class="stack-lg">' + h + '</div>', { w: 'mid', back: R.askBack || '02' }); };
    if (st !== 'contact') return page('<div class="stack-sm"><p class="kicker">Contract</p><h1 class="h1">ご契約の確認</h1></div>' + SP.status('info', 'これまでのご契約は、これまでどおりです', LIVE ? '確認・お支払い方法の変更・解約・返金は、公式パスが無くてもできます。' + (R.who ? '下の「契約の管理・解約・返金」から進めてください。' : 'ログインすると、契約の管理へ進むボタンが出ます。') : '確認・変更・解約は、入口の「契約の管理・解約・返金」からできます。できないときは、お問い合わせからご連絡ください。') + '<div class="row">' + (LIVE && R.who ? '' : SP.btn('ログインする', '08', 'primary')) + '<button type="button" class="btn ghost" data-go="30/contact" data-ask="membership">問い合わせる</button></div>');
    if (Q.state === 'sent') return page(SP.status('ok', 'お問い合わせを送りました', 'ご記入のメールアドレスへ、運営から返信します。') + '<div class="row">' + SP.btn('戻る', R.askBack || '02', 'primary') + '</div>');
    return page('<div class="stack-sm"><p class="kicker">Contact</p><h1 class="h1">お問い合わせ</h1></div>' + SP.keyNote() + '<form id="rlAsk" class="stack" novalidate><label class="field"><span>内容の種類</span><select name="topic">' + TOPICS.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === Q.topic ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label><label class="field"><span>返信先のメールアドレス</span><input type="email" name="email" autocomplete="email" maxlength="254" value="' + esc(Q.email) + '"></label><label class="field"><span>内容</span><textarea name="text" rows="6" maxlength="4800">' + esc(Q.text) + '</textarea></label>' + (R.id && R.who ? '<p class="tiny">SchoolPark ID（' + esc(R.id) + '）を添えて送ります。</p>' : '') + '<div id="rlAskMsg" role="alert">' + (Q.state ? SP.status('warn', Q.state, '書いた内容は消えていません。') : '') + '</div><button type="submit" class="btn primary block">送る</button></form>');
  };
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'rlAsk') return; e.preventDefault(); var f = e.target, b = f.querySelector('[type=submit]'), m = document.getElementById('rlAskMsg'), no = function (t) { Q.state = t; m.innerHTML = SP.status('warn', t, '書いた内容は消えていません。'); b.disabled = false; m.scrollIntoView({ block: 'nearest' }); };
    Q.topic = f.topic.value; Q.email = f.email.value.trim(); Q.text = f.text.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Q.email)) return no('返信先のメールアドレスを確かめてください'); if (!Q.text) return no('内容を書いてください');
    if (!LIVE) return no('確認用の画面なので、まだ送れません。どこにも送っていません');
    b.disabled = true; m.innerHTML = SP.status('wait', '送っています', '');
    fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: Q.topic === 'emuer' ? 'general' : Q.topic, topic: (TOPICS.filter(function (t) { return t[0] === Q.topic; })[0] || [])[1], email: Q.email, message: Q.text, passport: R.who ? R.id || '' : '', source: 'schoolpark-entry' }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (v) { if (!r.ok || !v.success) throw Error(); }); }).then(function () { Q.state = 'sent'; Q.text = ''; SP.walkReplace('30/contact'); }).catch(function () { no('送れませんでした。時間をおいて、もう一度お試しください'); });
  });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-go^="30"],[data-go^="10"],[data-go^="26"],[data-go^="27"],[data-go="33/review"]'); if (!g) return; var h = (location.hash.match(/^#\/([0-9]{2}(?:\/[a-z0-9]+)?)/) || [])[1] || '02'; if (!/^(30|10|26|27)/.test(h) && !/\/(checking|loading|adding|linking|making|deliver)$/.test(h)) R.askBack = h; Q.state = ''; if (g.getAttribute('data-go') === '30/contact') Q.topic = g.dataset.ask || 'general'; }, true);

  /* 2026-12-29 創業者: 公式パスのある人は「Emuを開く」、パスポートのある人はみんな、証明の画面と契約の管理へ行ける（本番だけ。使えるかはサーバーが決める） */
  var D = { usable: undefined }, doorBase = function () { return R.who === 'new' ? '/staging/api/phase02/' : OLD; };
  var holds = function () { return !!R.me && (R.who === 'new' ? R.me.pass : R.me.admission) === 'verified'; };   // 「見つかりました」の画面では、公式パスのある人にだけ出す（無い人の画面は変えない）
  function doorHtml() {
    var u = D.usable, b = function (k, t, cls) { return '<button type="button" class="btn block ' + (cls || '') + '" data-door="' + k + '">' + t + '</button>'; };
    return '<h2 class="h3">このパスポートで使えること</h2><div class="stack-sm">' + (u === true ? b('home', 'Emuを開く', 'primary') : u === null ? SP.status('unk', '確かめられませんでした。もう一度お試しください。', 'Emu forS を使えるかどうかを、まだ確かめられていません。') + b('retry', 'もう一度確かめる') : '') +
      b('passport', '証明を受け取る・見せる') + b('billing', '契約の管理・解約・返金', 'ghost') + '</div><div data-door-msg role="alert"></div>';
  }
  function doorPaint() { var e = document.querySelector('.rl-door'); if (e) e.innerHTML = doorHtml(); }
  function doorLoad() { var who = R.who; api(doorBase(), 'emu/access').then(function (v) { return v.usable; }, function () { return null; }).then(function (u) { if (who !== R.who) return; D.usable = u === true || u === false ? u : null; doorPaint(); }); }
  var doorTimer = 0;
  var DOORS = { passport: 'SchoolParkパスポート', effort: '探究・活動の記録' };
  function doorFrame(k) {   // 証明の画面は、今の Emu のパスポートをこの上に重ねて出す
    var w = document.createElement('div'); w.className = 'rl-door-frame'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', DOORS[k]); w.dataset.k = k;
    w.innerHTML = '<p role="status"></p><button type="button" class="btn sm" data-door="' + k + '" hidden>もう一度</button><button type="button" class="btn sm" data-door="close">閉じる</button>'; document.body.appendChild(w); doorWait(w); w.lastElementChild.focus(); return w;
  }
  function doorWait(w) {   // 20 秒たっても開かないときは、理由と、もう一度・閉じるを出す（あとから開けば、そのまま出す）
    clearTimeout(doorTimer); w.classList.remove('is-ask', 'is-open'); var p = w.querySelector('p'), again = w.querySelector('[data-door]'); p.textContent = (w.dataset.k === 'effort' ? DOORS.effort : 'パスポート') + 'を開いています…'; again.hidden = true;
    doorTimer = setTimeout(function () { if (!w.isConnected) return; p.textContent = '20秒たっても開きません。通信が遅いか、Emu forS の準備に時間がかかっています。このまま待つか、もう一度お試しください。'; again.hidden = false; }, 20000);
  }
  function doorFail(w, t) { clearTimeout(doorTimer); w.classList.remove('is-ask', 'is-open'); var f = w.querySelector('iframe'); if (f) f.remove(); w.querySelector('p').textContent = t; w.querySelector('[data-door]').hidden = false; }
  function doorPage(w, url) {
    var f = document.createElement('iframe'); f.title = DOORS[w.dataset.k]; f.name = 'city-emu'; f.allow = 'clipboard-write; web-share'; f.setAttribute('allowtransparency', 'true'); f.src = url; w.appendChild(f);
  }
  function doorClose(text) { clearTimeout(doorTimer); var w = document.querySelector('.rl-door-frame'); if (w) w.remove(); var m = document.querySelector('[data-door-msg]'); if (m) m.innerHTML = text ? SP.status('warn', text, '') : ''; }
  addEventListener('message', function (e) { var w = document.querySelector('.rl-door-frame iframe'); if (!w || e.source !== w.contentWindow || e.origin !== location.origin || !e.data) return; var box = w.parentNode;
    if (e.data.cityEmu === 'ask') { clearTimeout(doorTimer); box.classList.add('is-ask'); w.focus(); }   // この端末の Emu に別の人が入っている: 切り替えるかを本人に聞く画面を見せる
    else if (e.data.cityEmu === 'opening') doorWait(box);   // 本人が切り替えを選んだ
    else if (e.data.cityEmu === 'closed') doorClose(); else if (e.data.cityEmu === 'failed') doorFail(box, '開けませんでした。もう一度お試しください。'); else if (e.data.cityEmu === box.dataset.k) { clearTimeout(doorTimer); box.classList.remove('is-ask'); box.classList.add('is-open'); } });
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-door]'); if (!g) return; e.preventDefault(); var k = g.dataset.door;
    if (k === 'close') return doorClose(); if (k === 'retry') { g.disabled = true; g.textContent = '確かめています…'; return doorLoad(); }
    doorGo(k, g);
  });
  function doorGo(k, g) {
    g.disabled = true; doorClose(); var w = DOORS[k] ? doorFrame(k) : null, gone = function () { return w && !w.isConnected; };   // 待っている間に閉じたら、あとから返事が来ても何も出さない
    api(doorBase(), 'emu/open', { screen: k }).then(function (v) { g.disabled = false; if (gone()) return; if (w) doorPage(w, v.url); else location.assign(v.url); }, function (x) {
      g.disabled = false; if (gone()) return; if (x.status === 401) { doorClose(); return SP.goto('08/expired'); } if (w) return doorFail(w, '確かめられませんでした。もう一度お試しください。'); if (x.message === 'pass_required') { D.usable = false; doorPaint(); return doorClose('Emu forS を使えるのは、公式パスをお持ちの方だけです。'); } doorClose('確かめられませんでした。もう一度お試しください。'); });
  }
  if (LIVE) SP.book.effort = function (g) { doorGo('effort', g); };   // 入口で開いたパスポートの本の「探究・活動の記録を開く」

  /* 公式パスを確認できたら、今までどおり 1.8 秒で City へ進む。画面にふれた・キーを押したら止めて、下のボタンをゆっくり選べるようにする */
  function soon(id) {
    var p, t, on = ['pointerdown', 'keydown', 'wheel', 'touchmove'], stop = function () { clearTimeout(timer); on.forEach(function (n) { removeEventListener(n, stop, true); }); if (p && p.isConnected) p.textContent = t; };
    var timer = setTimeout(function () { stop(); if (id === R.run) SP.goto('12'); }, 1800);
    setTimeout(function () { p = document.querySelector('.status p'); if (!p || id !== R.run) return; t = p.textContent; p.textContent = t + 'このまま City に進みます。画面にふれると、ここで止まります。'; }); on.forEach(function (n) { addEventListener(n, stop, { capture: true, passive: true }); });
  }
  R.after = function (c) {
    var s = c.id + '/' + c.st; R.run++; C.on = false;
    var real = sampleOnly(c); if (real) { SP.walkReplace(real); return true; }
    /* 外へ出て戻ったとき（LINE を途中でやめた等）、ページを読み直すと「はじめての人」だったことを忘れる。この端末の発行済みパスポートがあれば戻す */
    if (!R.booted) { R.booted = true; var h0 = location.hash, mid = ['adding', 'linking', 'making', 'checking', 'loading', 'deliver', 'paid'].indexOf(c.st) >= 0;
      if (!R.who && !location.search.match(/[?&](proof|ng|line|billing|code)=/) && (inCity ? ['33', '34'] : ['32', '33', '34', '35', '06', '11']).indexOf(c.id) >= 0 && !(c.id === '06' && mid)) session().catch(function (e) { if (inCity) SP.walkReplace('35/p1'); return false; }).then(function (ok) {
        if (!ok || R.who !== 'new' || location.hash !== h0) return; P.issued = true; var le = sessionStorage.getItem('spEntryError'); if (le) { sessionStorage.removeItem('spEntryError'); R.note = say(Error(le)); }
        else if (mid && c.id === '33') R.note = 'ログイン方法の追加は完了していません。もう一度選ぶか、ほかの方法を選んでください。';
        SP.walkReplace(c.id + (c.st && !mid && c.st !== 'default' && c.st !== 'choose' ? '/' + c.st : '')); }); }
    if (LIVE && !inCity && !R.who && !R.known && (/^(03|04)$/.test(c.id) || s === '33/choose')) { R.known = true; var h4 = location.hash; known().then(function (ok) { if (ok && location.hash === h4) SP.walkReplace(s); }); }
    if (c.id === '08' && /^(default|more|quick)$/.test(c.st)) look();
    // ブラウザの「戻る」でキャッシュから戻ったときも、同じように確かめ直す
    if (!R.showHook) { R.showHook = true; addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); }); }   // ページを開いた最初の 1 回だけ
    if (LIVE && /^08\//.test(s)) (R.cfg ? Promise.resolve(R.cfg) : api(OLD, 'auth-config')).then(function (v) { R.cfg = v; if (!v.line) document.querySelectorAll('.auth-btn').forEach(function (b) { if (/LINE/.test(b.textContent)) { b.disabled = true; b.style.opacity = '.5'; b.title = 'LINE は準備中です'; } }); }, function () { });
    if (!LIVE && /^08\//.test(s) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) document.querySelectorAll('.auth-btn').forEach(function (b) { if (/LINE|Google/.test(b.textContent)) { b.disabled = true; b.style.opacity = '.5'; b.title = 'この確認用サイトでは使えません'; } });
    if (s === '08/default' || s === '08/linkpurchase' || s === '08/quick') firebase().catch(function () { });   // 押してすぐ Google の画面を開けるように先に読む
    if (s === '06/select' && !(LIVE && R.who === 'member' && R.cfg && R.cfg.sale)) cardReady().catch(function () { return new Promise(function (ok) { setTimeout(ok, 1500); }).then(cardReady).catch(function () { return 'err'; }); }).then(function (k) {   // カードが使えない環境では、JPYC を最初に選んでおく
      var ci = document.querySelector('input[name="p2how"][value="card"]'), ji = document.querySelector('input[name="p2how"][value="jpyc"]'); if (k === 'ready' || !ci || !ji || document.body.getAttribute('data-screen') !== s) return;
      ci.disabled = true; ci.closest('label').style.opacity = '.55'; var sm = ci.parentNode.querySelector('.small'); if (sm) sm.textContent = k === 'taken' ? 'この子は、いまカードでは買えません（ほかの方が取り置き中か、お迎え済みです）。' : k === 'err' ? 'いま、カードを使えるか確かめられません。この画面を開き直してください。' : 'いまは使えません（カード払いの準備中です）。';
      if (LIVE) ji = document.querySelector('input[name="p2how"][value="stable"]') || ji;   // 本番では、JPYC の直接払いは準備中。選んでも進めないので、すてぶるペイを選んでおく
      if (ci.checked) { ji.checked = true; ji.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    if (s === '06/pay' && SP.p2order.how === 'card') { C.state = ''; var cid = R.run; cardReady().catch(function (e) { return e.status === 401 ? 'login' : 'none'; }).then(function (k) { if (cid === R.run) { C.state = k; cardView(); } }); }
    if (s === '06/checking' && SP.p2order.how === 'card' && C.go) { C.go = false; C.on = true; go(cardPay, '06/paid', function (e) { return e.message === 'SOLD_OUT' ? '06/taken' : '06/failed'; }); }
    else if (s === '06/checking' && query('billing') === 'pass2') { C.on = true; go(cardBack, '06/paid', '06/failed'); }
    else if (s === '06/checking' && !(R.jpyc && R.jpyc.go) && !(R.stable && R.stable.go) && query('billing') !== 'stable') { var r6 = R.run; setTimeout(function () { if (r6 !== R.run) return; var k = null; try { k = JSON.parse(sessionStorage.getItem('spKeep')); } catch (e) { } if (k && k[0] && k[0].how === 'stable' && localStorage.getItem('spStable')) return location.replace('/entry/?billing=stable'); /* すてぶるペイの画面からブラウザの「戻る」で戻った: 払えたかどうかを確かめて見せる */ SP.walkReplace('06/pay'); }, 0); }   // 支払いの途中で読み直したとき: 支払いの画面へ戻る（何も進めない）
    else if (s === '32/making') go(issue, '32/issued', '32/failed');
    else if (s === '08/loading' && lineBack()) { /* LINE の画面からブラウザの「戻る」で戻った */ }
    else if (s === '08/loading') {
      var back = sessionStorage.getItem('spEntryBack'); sessionStorage.removeItem('spEntryBack');
      if (query('proof')) { var code = query('proof'), w8 = query('way'); P.quick = !!query('quick'); clean(); R.method = w8; go(function () { return entered(w8, code); }, '11/checking', '08/error'); }
      else if (back) { P.quick = back === 'quick'; go(async function () { R.who = 'member'; await only('member'); await who(); P.existing = P.issued = true; mine('line'); SP.ppKeep('line'); remember({ who: 'member' }); }, function () { return LIVE || P.quick ? '11/checking' : '09/found'; }, '08/error'); }
      else { var q = new URLSearchParams(location.search).get('line'); if (q) { R.bind = query('bind') || ''; R.link = q === 'link'; clean(); R.method = 'line'; P.quick = q === 'quick'; }
        if (LIVE && !R.method) { SP.walkReplace('08/default'); return true; }   // 途中で読み直されたとき: 方法を選ぶ画面へ（ログイン中なら、そのまま続く）
        go(function () { return login(R.method); }, function () { return LIVE || R.who === 'new' || P.quick ? '11/checking' : '09/found'; }, '08/error'); }
    }
    else if (s === '33/adding') go(add, '33', function (e) { R.used = e.owner || null; return e.message === 'already_used' ? '33/used' : '33'; });
    else if (s === '33/linking') go(function () { return R.who === 'new' ? linkWallet(window.ethereum && window.ethereum.isMetaMask ? 'metamask' : 'hashport').then(function () { R.note = 'アプリとつながりました。公式パスの保有は、次の確認で調べます。'; P.link = 'linked'; }) : Promise.resolve(); }, '33', '33');
    else if (s === '11/checking') go(check, function () { R.auto = R.pass === 'verified' && !query('again'); return R.auto && P.quick ? '12' : R.pass !== 'verified' && LIVE && !inCity ? '04/p2' : { verified: '11/holder', absent: '11/nonholder', revoked: '11/nonholder' }[R.pass] || '11/unknown'; }, function (e) { return e.status === 401 ? '08/expired' : '11/neterr'; });
    else if (s === '11/holder' && R.auto) { R.auto = false; soon(R.run); }
    else if (s === '12/loading') { var onto = function () { if (!(window.SPCityTurn && window.SPCityTurn.mount && window.SPCityTurn.mount())) location.replace('/city'); }; document.documentElement.style.background = '#0b1a2e'; document.body.style.visibility = 'hidden'; addEventListener('pageshow', function (e) { if (e.persisted) { document.body.style.visibility = ''; location.replace('/entry/'); } }); if (R.who === 'new') api(NEW, 'city-ticket', {}).then(function (t) { return api('/api/phase02/city/', 'enter-new', { ticket: t.ticket }); }).then(onto, function () { document.body.style.visibility = ''; SP.goto('11/neterr'); });   /* 隔離環境で発行した人は 1 回だけの券で City の入口へ（パスはそこで確かめ直す） */
      else onto(); }   // 入場の可否は /city がもう一度判断する
    return true;
  };
  /* 画面の行き先（本物の手順に合わせる） */
  R.route = function (c, to) {
    if (c.id === '08' && (to === '11/checking' || to === '09/new' || to.indexOf('21/') === 0 || to === '09/found')) return '08/loading';
    if (c.id === '32' && c.st === 'carry' && to === '32/making') return '08/loading';
    return null;
  };
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('.auth-btn,[data-quick],[data-rl]'); if (!g) return; var t = g.textContent, l = mem();
    if (g.dataset.rl === 'new') { e.preventDefault(); api(NEW, 'logout', {}).then(function () { R.live = 1; R.who = ''; R.registered = false; SP.walkReplace('32'); }); return; }
    if (g.dataset.rl === 'card') { C.go = true; return; }
    if (g.dataset.rl === 'again') { e.preventDefault(); e.stopPropagation(); SP.walkReplace('06/pay'); return; }
    if (g.dataset.rl === 'owner') { e.preventDefault(); R.method = R.used.way; P.quick = true; SP.goto('08/loading'); return; }   // その方法で入り直すと、つながっている ID のパスポートが開く
    if (g.dataset.rl === 'copy') { navigator.clipboard.writeText(g.parentNode.querySelector('textarea').value).then(function () { g.textContent = 'コピーしました'; }); return; }
    if (g.hasAttribute('data-quick')) { var k = SP.ppLast(); R.method = k === 'ext' ? l.ext || 'metamask' : k === 'key' && l.who === 'new' ? 'pass' : k; return; }   // 新しく発行した人のパスキーは、パスポートの入口で確かめる
    if (g.classList.contains('auth-btn')) R.method = /LINE/.test(t) ? 'line' : /Google/.test(t) ? 'google' : /パスキー/.test(t) ? 'key' : /パスポート/.test(t) ? 'pass' : /MetaMask/.test(t) || g.hasAttribute('data-carry') && window.ethereum && window.ethereum.isMetaMask ? 'metamask' : 'hashport';
  }, true);

  /* 支払いの準備を確かめられなかったとき: 行き止まりにせず、その場で確かめ直せるようにする（2026-12-25） */
  function again(b) { b.disabled = false; b.textContent = 'もう一度確かめる'; b.dataset.rl = 'again'; }
  function cardView() {
    var b = document.querySelector('[data-go="06/checking"]'); if (!b || document.body.getAttribute('data-screen') !== '06/pay') return; var p = document.querySelector('.status p'), h = document.querySelector('.status b');
    var t = { ready: LIVE ? ['2,000円を支払う', 'Stripe の画面に移ります。お支払いのあと、運営が公式パスをあなたのパスポートへ送ります。1 つずつ手で送るので、少し時間がかかります。'] : ['2,000円を支払う（テスト決済）', 'Stripe のテスト画面に移ります。実際の請求はありません。パスは確認用のテスト用の網で、あなたのパスポートに届きます。'], nokey: ['カードはまだ使えません', LIVE ? 'カードの準備中です。ほかの支払い方法をお使いください。' : 'Stripe のテスト用の鍵を設定すると、ここから決済画面を開けます。'], taken: ['この子は選べません', 'ほかの方が取り置き中か、購入済みです。別の子を選んでください。'], login: ['先にパスポートを発行してください', 'カードで支払うには、パスポートの発行かログインが必要です。'] }[C.state] || ['カードはまだ使えません', 'いま、決済の準備を確認できません。時間をおいてお試しください。'];
    b.textContent = t[0]; if (p) p.textContent = t[1]; if (h && C.state !== 'ready') h.textContent = t[0]; if (C.state !== 'ready') b.textContent = '支払いへ進めません'; b.disabled = C.state !== 'ready'; if (!b.disabled) b.dataset.rl = 'card'; if (C.state === 'none') again(b);
  }
  /* 登録できる方法は、サーバーの設定が決める。読めないうちは出さない */
  /* 第二弾が売り始める時刻になったら、開いたままの画面も、読み込み直さずに買えるようにする（売ってよいかは、注文のたびにサーバーが決める） */
  function saleWait(v) { if (LIVE && !v.sale && v.saleIn > 0) setTimeout(function () { api(OLD, 'auth-config').then(function (w) { R.cfg = w; var s = document.body.getAttribute('data-screen') || ''; if (w.sale && /^(04|06|07)\//.test(s)) SP.walkReplace(s); else saleWait(w); }, function () { saleWait({ saleIn: 5000 }); }); }, Math.min(v.saleIn + 300, 2e9)); }
  (function config(n) { api(OLD, 'auth-config').then(function (v) { var late = R.unsure; R.unsure = false; R.cfg = v; saleWait(v); var s = document.body.getAttribute('data-screen') || ''; if (s === '33/choose') SP.walkReplace('33'); else if (LIVE && (v.sale || late) && /^(03|04|07|34)\/|^06\/(select|pay)$/.test(s)) SP.walkReplace(s); }   /* 設定が届く前に開いた画面が「販売準備中」のままにならないように */, function () { if (LIVE && n < 40) setTimeout(function () { config(n + 1); }, 2500); }); })(0);   // サーバーが眠っていたときは、起きるまで聞く

  /* ---- 画面に本物の値を入れる ---- */
  R.lib = { adopt: function (w, v) { R.who = w; took(v); P.issued = true; P.existing = w === 'member' || !!v.member; mine(); remember({ who: w }); }, api: api, again: again, confirm: confirm, who: who, go: go, say: say, esc: esc, NEW: NEW, I: I, card: C, query: query, leave: leave, back: async function () { clean(); come(); R.who = 'new'; await who(); P.existing = !!R.me.member; P.issued = true; mine(); }, buyer: buyer };   // 第二弾の購入（pass2-real.js）が使う
  var SAMPLE = { '03': 1, '04': 1, '05': 1, '07': 1, '34': 1 };   // 06（第二弾の購入）は隔離環境のテスト用の網で本当に進む（pass2-real.js）
  /* 本番で、第二弾の販売用の設定がまだ無いとき: 買う操作を出さない（見本の購入を本番に見せない） */
  function closed(c, app) {
    var wait = !R.cfg; if (wait) R.unsure = true;   // まだ聞けていない間は「準備中」と言い切らない
    app.querySelectorAll('[data-p2],[data-go^="06/"],[data-go="06"],#p2pay').forEach(function (b) { if (!('disabled' in b)) { b.removeAttribute('data-go'); b.removeAttribute('href'); return; } b.disabled = true; b.removeAttribute('data-go'); b.textContent = wait ? '確かめています…' : '販売準備中'; });
    var m = app.querySelector('main .stack-lg') || app.querySelector('main');
    if (wait) { if (/^(06|34|07)$/.test(c.id) && m) m.innerHTML = SP.status('info', '確かめています', 'このままお待ちください。はじめは 1 分ほどかかることがあります。'); return; }
    if (c.id === '06' && m) m.innerHTML = SP.status('info', '第二弾の販売は準備中です', '始まりましたら、この画面から購入できるようになります。いまは購入もお支払いもできません。') + '<div class="row">' + SP.btn('公式パスを見る', '03', 'primary') + SP.btn('ログインする', '08') + '</div>';
    if (c.id === '34' && m) m.innerHTML = SP.status('info', '入金は準備中です', 'パスポートのお財布への入金の案内は、準備ができるまでお待ちください。') + '<div class="row">' + SP.btn('パスポートへ戻る', '35', 'primary') + '</div>';
    if (c.id === '07' && m) m.innerHTML = SP.status('info', '購入の記録はまだありません', '第二弾の販売は準備中です。HEXA で購入した公式パスは、ログインすると確かめられます。') + '<div class="row">' + SP.btn('ログインする', '08', 'primary') + '</div>';
  }
  R.decorate = function (c, app) {
    var s = c.id + '/' + c.st, q = function (x) { return app.querySelector(x); }, rb = q('.sample-ribbon');
    if (LIVE && rb) { rb.remove(); rb = null; }
    if (LIVE && !(R.cfg && R.cfg.sale) && (R.cfg || c.id !== '06' || /^(select|pay)$/.test(c.st))) closed(c, app);   // 支払いから戻った人に、確かめ終わる前の「準備中」を見せない
    if (rb) { if (SAMPLE[c.id]) { rb.textContent = 'ここは見本です。お金と公式パスは動きません'; rb.classList.add('rl-sample'); } else rb.remove(); }
    var note = function (at, kind) { if (R.note && at) { at.insertAdjacentHTML('afterbegin', '<div class="rl-note">' + SP.status(kind || 'warn', R.note, '') + '</div>'); R.note = ''; } };
    if (s === '32/form') { if (!R.live) { R.live = 1; (LIVE && !inCity ? known() : session()).then(function (ok) { if (ok && /^#\/32(\/form)?$/.test(location.hash)) { R.live = 2; var buy = R.want; R.want = false; SP.walkReplace(buy ? '06/select' : R.who === 'member' ? '09/found' : '32'); } }); }
      if (R.live === 2 && R.me && R.who === 'new') { var f = q('main .stack-lg'); while (f.children.length > 1) f.lastElementChild.remove(); f.insertAdjacentHTML('beforeend', '<div class="card white stack-sm rl-live"><b>この端末では、発行済みのパスポートを使っています</b><p class="mono">' + esc(R.id) + '</p><div class="row">' + SP.btn('このパスポートで続ける', '32/issued', 'primary') + '<button type="button" class="btn ghost" data-rl="new">別のパスポートを新しく発行する</button></div></div>'); } }
    if (s === '32/issued' && R.unmade && R.me && !R.me.innerWallet) { var iw = q('.pp-card'); if (iw) iw.insertAdjacentHTML('afterend', '<div class="rl-note">' + SP.status('warn', '受け取る場所の用意がまだです', 'パスポートは発行できています。パスポートの「私の持ちもの」の頁を開くと、続きから用意できます。') + '</div>'); }
    if (s === '33/used' && R.used) {   // どの ID につながっているかを見せて、そのまま入れるようにする
      var u = R.used, un = { line: 'LINE', google: 'Google' }[u.way], ud = u.createdAt ? new Date(u.createdAt) : null, ut = q('.status b'), up = q('.status p'), us = q('.status'), ub = q('main [data-go="33"]');
      if (ut) ut.textContent = 'この ' + un + ' は、別の SchoolPark ID につながっています'; if (up) up.textContent = '1つの ' + un + ' を2つの ID で使うことはできません。つながっている ID で入るか、このパスポートには別の方法を選んでください。';
      if (us) us.insertAdjacentHTML('afterend', '<div class="card white stack-sm rl-live"><b>' + un + ' がつながっている ID</b><p class="mono">' + esc(u.spid || '今の Emu の会員の ID') + '</p><p class="small">' + [u.member ? '今の Emu の会員の ID' : 'はじめから発行したパスポート', u.name ? '名前: ' + esc(u.name) : '', ud ? (ud.getMonth() + 1) + '月' + ud.getDate() + '日 ' + ud.getHours() + ':' + ('0' + ud.getMinutes()).slice(-2) + ' に発行' : ''].filter(Boolean).join('　') + '</p><button type="button" class="btn primary block" data-rl="owner">この ID で入る</button><b>いま開いているパスポート</b><p class="mono">' + esc(R.id) + '</p></div>');
      if (ub) ub.classList.remove('primary');
    }
    if (s === '06/pay' && SP.p2order.how === 'card') { var cb = q('[data-go="06/checking"]'); cb.disabled = true; cb.textContent = '確認しています…'; }
    if (s === '06/paid' && C.order) { app.querySelectorAll('.mono').forEach(function (m) { if (m.textContent === 'ORD-SAMPLE-0001') m.textContent = C.order.id.slice(0, 12); }); rb && (rb.textContent = 'テスト決済です。請求はなく、公式パスは動きません'); var nx = q('[data-go="06/deliver"]'); if (nx) nx.textContent = LIVE ? 'お届けの状況を見る' : '受け取りの画面を見る（見本）'; }
    if (s === '06/failed') { var tf = q('.status p'); if (tf && R.note) { tf.textContent = R.note + '　請求は発生していません。'; R.note = ''; } }   // 何で止まったかを、その場で見せる
    if (s === '32/failed') { var t = q('.status p'); if (t && R.note) { t.textContent = R.note; R.note = ''; } }
    if (s === '32/issued' && R.me) { var iw = document.getElementById('rlInner'), ad = R.me.innerWallet; if (iw) iw.innerHTML = ad ? (LIVE ? '' : '<span class="addr">' + esc(ad.slice(0, 6) + '…' + ad.slice(-4)) + '</span> ') + SP.chip('ok', '用意できました') : SP.chip('unk', 'まだつくっていません'); q('.pp-card').insertAdjacentHTML('afterend', '<p class="small center rl-where">' + (LIVE ? '名前とログイン方法は、パスポートからいつでも確かめられます。' : 'このパスポートは、確認用の環境に本当に発行しました。まだ本番の SchoolPark には登録されていません。') + '</p>'); }
    if (c.id === '08' && c.st !== 'loading') {
      var le = sessionStorage.getItem('spEntryError'); if (le) { sessionStorage.removeItem('spEntryError'); R.note = say(Error(le)); }   // LINE から戻ったときの理由
      if (c.st === 'error') { var p = q('.status p'); if (p && R.note) p.textContent = R.note; R.note = ''; }
    }
    if (c.id === '08' && c.st === 'loading') { var b = q('.auth-card .stack.center') || q('.auth-card'); b.insertAdjacentHTML('beforeend', '<div id="rlWc" class="stack-sm" hidden><p class="small">HashPort Wallet アプリの中の QR 読み取りを使うか、次の文字を「リンクを入力して接続」に貼ってください。</p><textarea readonly rows="3"></textarea><button type="button" class="btn sm" data-rl="copy">リンクをコピー</button></div>'); }
    if (s === '09/found' && R.me) {
      var st = holds() ? SP.chip('ok', '保有を確認済み') : SP.chip('unk', 'まだ見つかっていません'), ws = (R.me.walletAddresses || []).filter(function (a) { return (R.me.keyless || []).indexOf(String(a).toLowerCase()) < 0; }).map(function (a) { return '<span class="addr">' + esc(a.slice(0, 6) + '…' + a.slice(-4)) + '</span>'; }).join(' ');
      q('.card.white').innerHTML = SP.rows([['SchoolPark ID', '<span class="mono">' + esc(R.id) + '</span>'], ['ログイン方法', (R.me.providers || []).map(function (x) { return SP.chip('plain', /ウォレット/.test(x) ? 'MetaMask など' : esc(x)); }).join(' ') || '記録なし'], ['お財布', ws || '記録なし'], ['公式パス', st]]);
    }
    if (s === '33/choose') {
      var pw = q('.pp-way.is-on:not([data-way])'); if (pw && R.who === 'new') { var got = R.me && R.me.pass === 'verified'; pw.querySelector('small').textContent = LIVE ? (got ? '保有を確かめました' : 'まだ確かめられていません。HEXA で買ったパスは、買ったときのアプリをつなぐと確かめられます') : got ? '確認用のテスト用の網で受け取りました（本物の公式パスではありません）' : '受け取りを確かめています。「SchoolParkCity へ進む」で確かめ直します'; pw.querySelector('.st').textContent = LIVE ? (got ? '確認済み' : '未確認') : got ? '確認用' : '確認中'; }
      var sp = q('[data-way="pass"] small'); if (sp) sp.textContent = 'この端末で発行したパスポートで入ります';
      app.querySelectorAll('.pp-way[data-way]').forEach(function (b) {
        var w = b.dataset.way, on = P.ways.indexOf(w) >= 0, had = R.who !== 'new' && (w === 'line' || w === 'google') && R.me && (R.me.providers || []).some(function (x) { return new RegExp(w, 'i').test(x); }), ok = R.who === 'new' ? w === 'ext' || w === 'line' && R.cfg && R.cfg.line || w === 'google' && R.cfg && R.cfg.googleLink : w === 'key'; if (on) return;
        if (R.who !== 'new' && w === 'pass') { b.remove(); return; }   // はじめての人のための入り方。前からの会員には出さない
        if (had) { b.disabled = true; b.removeAttribute('data-go'); b.classList.add('is-on'); b.querySelector('.st').textContent = '✓ 登録済み'; return; }
        if (R.who !== 'new' && (w === 'line' || w === 'google')) { b.disabled = true; b.removeAttribute('data-go'); b.querySelector('small').textContent = 'Emu forS のパスポートの「' + (w === 'line' ? 'LINE' : 'Google') + 'を追加」から足せます'; b.querySelector('.st').textContent = 'あとで追加'; return; }   // 2026-12-28 創業者「なんで準備中になってる」
        if (!ok) { b.disabled = true; b.removeAttribute('data-go'); var here = !LIVE && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && (w === 'line' || w === 'google'); b.querySelector('.st').textContent = here ? '使えません' : '準備中'; if (here) b.querySelector('small').textContent = 'この確認用のアドレスでは使えません'; }
      });
      note(q('main .stack-lg'));
    }
    if (s === '33/wallet') app.querySelectorAll('[data-ext]').forEach(function (b) { if (b.dataset.ext === 'MetaMask' && !(window.ethereum && window.ethereum.isMetaMask)) b.querySelector('.tx').insertAdjacentHTML('beforeend', '<small>このブラウザには入っていません</small>'); });
    if (LIVE && (c.id === '11' && s !== '11/checking' || s === '30/default' || s === '09/found' && holds() || s === '04/p2' && !inCity && !holds()) && R.who && R.me) { var ds = document.createElement('section'); ds.className = 'card stack-sm rl-door'; D.usable = undefined; ds.innerHTML = doorHtml(); var dm = q('main .stack-lg') || q('main'); if (dm) { dm.appendChild(ds); doorLoad(); } }
    if (c.id === '11') {
      if (R.me && R.me.owner && !document.querySelector('[data-owner]') && s !== '11/checking') { var ow = document.createElement('a'); ow.className = 'btn block'; ow.dataset.owner = '1'; ow.href = '/pass-orders'; ow.textContent = '送る公式パスを見る（運営だけに出ます）'; var od = q('.status'); if (od) od.insertAdjacentElement('afterend', ow); }
      var card = q('.card.white'), box = q('.status p');
      if (s === '11/holder' && !R.me) { location.replace('#/11/checking'); return; }   // 確認の結果が無いとき（読み込み直しなど）は、確かめ直す
      if (s === '11/holder') { box.textContent = 'SchoolParkCity に入場できます。'; card.innerHTML = SP.rows([['SchoolPark ID', '<span class="mono">' + esc(R.id) + '</span>'], ['確認元', R.me.legacyRecord ? '既存 Emu の運営の記録' : R.who === 'new' && !LIVE ? '確認用のテスト用の網（第二弾）' : '公式パスの記録'], ['確認した時刻', new Date().toLocaleString('ja-JP')]]); }
      if ((s === '11/unknown' || s === '11/nonholder') && R.who !== 'new') {   // 会員: この ID に公式パスが見当たらない。何をすれば入れるかだけを出す
        q('.status b').textContent = 'この SchoolPark ID では、公式パスをまだ確認できていません'; box.textContent = '公式パスを買ったときのアプリや、別のログイン方法をお持ちなら、そちらで入り直してください。City に入るには公式パスが必要です。';
        q('.stack-lg > .stack-sm:not(:has(h1))').innerHTML = SP.btn('公式パスを持っている方法で入り直す', '08/more', 'primary block') + SP.btn('もう一度確認する', '11/checking', 'block') + SP.btn('公式パスを見る', '03', 'block') + '<button type="button" class="btn block ghost" data-go="30/contact" data-ask="nft">問い合わせる</button>'; }
      if (s === '11/unknown' && R.who === 'new') { q('.status b').textContent = 'ログインできました。City に入るには公式パスが必要です'; box.textContent = LIVE ? 'このパスポートでは、公式パスをまだ確かめられていません。お持ちの方は、購入に使ったアプリをつないでください。' : 'このパスポートには、公式パスの記録がまだありません。購入はまだ見本なので、買う操作をしても本物の公式パスは届きません。'; q('.stack-sm > .btn, .stack-sm .btn.primary').outerHTML = SP.btn('公式パスを見る', '03', 'primary block') + SP.btn('公式パスを持っている方のログイン', '08', 'block'); var lk = q('[data-go="09/link"]'); if (lk) { lk.dataset.go = '33'; lk.textContent = 'HEXA で買ったパスを紐付ける'; } }
    }
  };

  /* ---- パスポートの本（35）に本物の値を入れる ---- */
  var B = SP.book, sum = function (rows, test) { var r = rows.filter(test); if (!r.length) return '0'; if (r.some(function (x) { return x.amount == null; })) return null; return r.reduce(function (s, x) { return s + Number(x.amount); }, 0).toLocaleString('ja-JP', { maximumFractionDigits: 4 }); };
  B.say = say;
  /* City（/city）のパネルの中で開いたとき。閉じる合図だけを、外側の City の枠へ送る */
  if (inCity && query('card') !== null) { B.card = true; document.documentElement.classList.add('bk-card'); var hubCss = document.createElement('link'); hubCss.rel = 'stylesheet'; hubCss.href = '/hud/city-hub.css'; document.head.appendChild(hubCss); }   // もくじの写しをめくるための見た目
  if (inCity) { document.documentElement.classList.add('in-city'); B.then = { star: 'star', value: 'value', library: 'library' }[query('panel')] || ''; B.out = function () { window.parent.postMessage({ type: 'sp-panel-close' }, location.origin); }; }
  /* 住民クエスト: 記録と報酬の計算はサーバーだけ。記録はこの PC の試験用データベースに置き、本番の会員の記録には書かない。
     はじめての人は隔離環境のパスポートで、つづきからの人は今の SchoolPark ID で受けられる */
  async function questBase() {
    if (inCity && !R.who) { try { await session(); } catch (e) { return null; } }
    if (R.who === 'new' || (R.who !== 'member' && await session())) return NEW;
    if (R.who !== 'member') { R.who = 'member'; try { await who(); } catch (e) { R.who = ''; return null; } }
    return OLD;
  }
  SP.people.src = {
    load: async function () { var b = await questBase(); if (!b) return { off: 'パスポートを発行すると、依頼を受けられます。' }; return api(b, 'quests', {}); },
    act: async function (what, id, level) { var b = await questBase(); if (!b) throw Error('login_required'); return api(b, 'quest', { what: what, id: id, level: level }); }
  };
  function balances(p, more) {   // チェーンの読み取りは遅いことがあるので、本を先に見せて後から入れる
    p.then(function (v) { var b = v.balances; more({ balances: { EMUER: sum(b, function (x) { return x.name === 'EMUER'; }), JPYC: sum(b, function (x) { return x.name === 'JPYC'; }), pass: sum(b, function (x) { return x.name !== 'EMUER' && x.name !== 'JPYC'; }) }, passes: b.filter(function (x) { return x.name !== 'EMUER' && x.name !== 'JPYC' && Number(x.amount) > 0; }).map(function (x) { return { name: x.name, amount: x.amount }; }), testNet: !!v.testNetwork }); }, function () { more({ balances: null }); });
  }
  /* 記録。読めなかったとき・20 秒かかったときは理由を渡す（あとから届けば、そのまま出る）。別の人の記録（ほかのタブで入り直したなど）は出さない */
  function records(id, more) {
    var slow = setTimeout(function () { more({ rec: null, recWhy: 'slow' }); }, 20000);
    api(OLD, 'records').then(function (v) { clearTimeout(slow); more(v && v.passportId === id ? { rec: v, recWhy: '' } : { rec: null, recWhy: v && v.passportId ? 'other' : '' }); }, function (e) { clearTimeout(slow); more({ rec: null, recWhy: e.status === 401 ? 'login' : e.message === 'offline' ? 'offline' : '' }); });
  }
  var need = function (pw) { if (!pw) throw Error('NEED_PASSPHRASE'); return pw; };
  B.src = {
    load: async function (more) {
      if (!R.who) { if (!await session()) { R.who = 'member'; try { await who(); } catch (e) { R.who = ''; throw e; } } } else await who();
      await home(); var m = R.me, f = function (t) { var d = new Date(t && t._seconds ? t._seconds * 1000 : t); return isNaN(d) ? '' : d.toLocaleDateString('ja-JP'); };
      if (R.who === 'member') {
        var mrec = LIVE ? await I.record(R.id).catch(function () { return null; }) : null, got = LIVE && m.innerWallet !== undefined; if (mrec && mrec.kind === 'pw') B.src.needPw = true;
        balances(api(OLD, 'wallet/balances'), more); records(R.id, more); var pr = await api(OLD, 'profile').catch(function () { return null; }) || {}; try { pr = JSON.parse(localStorage.getItem('sp_city_me_' + pr.key)) || pr; } catch (e) { }
        var h = await api(OLD, 'pay/history').catch(function () { return null; });
        return { id: m.passportId, name: esc(pr.name || ''), plain: pr.name || '', avatar: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/.test(pr.avatar || '') ? pr.avatar : '', rec: undefined, joined: '', ways: m.providers || [], pass: m.admission, member: true, inner: got ? { address: m.innerWallet, here: !!mrec, backup: !!(mrec && mrec.backup) } : null, noInner: got ? '' : LIVE ? 'いま、お財布を確かめられません。少し待ってから「更新」を押してください。' : '既存の会員のお財布は準備中です。いまは、つないだお財布の資産を表示します。', inCity: inCity, others: (m.walletAddresses || []).filter(function (a) { a = String(a).toLowerCase(); return a !== m.innerWallet && (m.keyless || []).indexOf(a) < 0; }), balances: undefined, trial: null, goods: [], orders: h && h.orders.map(function (o) { return { name: o.product, status: o.status, method: o.method }; }), where: LIVE ? 'Emu forS の記録を表示しています。' : '既存の会員の記録を、読み取りだけで表示しています。' };
      }
      var rec = await I.record(R.id), v = await Promise.all([api(NEW.replace('setup/', 'phase02/shop/'), 'products').catch(function () { return null; }), api(NEW.replace('setup/', 'phase02/shop/'), 'orders').catch(function () { return null; })]);
      if (rec && rec.kind === 'pw') B.src.needPw = true;
      if (m.wallet.addresses.length) balances(api(NEW, 'balances', {}), more);
      return { id: R.id, name: esc(m.displayName || ''), plain: m.displayName || '', avatar: m.avatar || '', rec: false, joined: f(m.joinedAt), ways: ['SchoolParkパスポート', 'パスキー'].concat(outside().length ? ['MetaMask など'] : []), pass: m.pass, inner: { address: m.innerWallet, here: !!rec, backup: !!(rec && rec.backup) }, others: outside(), balances: m.wallet.addresses.length ? undefined : { EMUER: '0', JPYC: '0', pass: '0' },
        trial: m.trial, goods: v[0] ? v[0].products.filter(function (p) { return p.shopId === 'schoolpark-official' && p.prices.EMUER && p.methods.indexOf('emuer_ledger') >= 0 && !p.soldOut; }).map(function (p) { return { id: p.id, emoji: p.emoji, name: p.name, price: p.prices.EMUER }; }) : [], orders: v[1] && v[1].orders.map(function (o) { return { id: o.id, name: o.productName, status: o.status, method: o.method, amount: o.amount, stripeUrl: o.stripeUrl, mine: o.productId === 'pay-test-item' }; }), payGood: v[0] && v[0].products.filter(function (p) { return p.id === 'pay-test-item' && !p.soldOut; }).map(function (p) { return { id: p.id, emoji: p.emoji, name: p.name, prices: p.prices, methods: p.methods }; })[0] || null, where: LIVE ? 'SchoolPark に登録されているパスポートです。' : '確認用の環境に、本当に記録しています。本番の SchoolPark には登録されません。' };
    },
    make: async function (pw) { var rec = await I.record(R.id), s = await sure(); await innerWallet(rec && rec.kind === 'pw' ? need(pw) : s || need(pw), R.cred); },
    restore: async function (pw, words) { var s = R.who === 'member' ? await sure() : await confirm(); await innerWallet(s || need(pw), R.cred, I.normalize(words)); },
    backup: async function (pw) { var rec = await I.record(R.id); if (!rec) throw Error('NO_INNER_WALLET'); if (rec.kind === 'pw') need(pw); var s = R.who === 'member' ? await sure() : await confirm(rec.cred), w = await I.open(R.id, rec.kind === 'pw' ? pw : s || need('')); return w.mnemonic.phrase; },
    backed: function () { return I.backed(R.id); },
    trial: function () { return api(NEW, 'trial', {}); },
    /* Pay の JPYC・カード（確認用の品だけ）。カードは別のタブで Stripe を開き、戻ってから「支払いを確かめる」。JPYC は pass2-real.js */
    payCard: async function (g, key) { var u = (await api(NEW.replace('setup/', 'phase02/shop/'), 'orders', { method: 'jpy_card', productId: g.id, requestId: key })).order.stripeUrl; if (!u || new URL(u).origin !== 'https://checkout.stripe.com') throw Error('CARD_UNAVAILABLE'); },
    payCheck: async function (id) { var tx = localStorage.getItem('spPayTx:' + id); await api(NEW.replace('setup/', 'phase02/shop/'), 'orders/' + id + '/confirm', tx ? { txHash: tx } : {}); localStorage.removeItem('spPayTx:' + id); },
    payCancel: function (id) { return api(NEW.replace('setup/', 'phase02/shop/'), 'orders/' + id + '/cancel', {}); },
    pay: async function (g, key) { var r = await api(NEW.replace('setup/', 'phase02/shop/'), 'orders', { method: 'emuer_ledger', productId: g.id, requestId: key }); if (r.order.status !== 'paid') throw Error(r.order.status); }
  };
})(window.SP);
