/* 入口の流れ（2026-12-31 創業者指示）: ロゴ → SchoolPark の文字と本 → ログインしている人はメイン画面（地球儀。/city）へ、ログインしていない人は公式パスの購入画面へ。
   公式パスがない人もメイン画面は開ける（Emu Inquiry OS は公式パスがいらないため）。街に入れるのは公式パスのある人だけ。
   ログインと公式パスの確認は、ロゴと本が出ている間に済ませる。確かめられなかったときも購入画面を出し、そこからログインして入れる。
   入ってよいかを決めるのはサーバー。ここは行き先を選ぶだけ。本番の入口（SP_LIVE）だけで動く */
(function (SP) {
  'use strict';
  var R = SP.real; if (!R || !window.SP_LIVE || window.parent !== window) return;
  var L = R.lib, OLD = '/api/phase02/', PASS = '04/p2', B = SP.boot = { state: '', warm: null }, touched = false, waiting = '';
  var screen = function () { return document.body.getAttribute('data-screen') || ''; };
  var passOf = function (w, v) { return w === 'new' ? v.pass : v.admission; };

  /* ---- ログインと公式パスの確認（2 つのログインを同時に聞く） ---- */
  /* 無料のサーバーは 15 分だれも使わないと眠り、起きるまで 1 分ほどかかる。その間は「確かめられません」とせず、起きるまで聞く（2026-12-31） */
  var PATIENCE = 90000;
  function one(w) {
    var from = Date.now();
    return (function ask() {
      return Promise.race([L.api(w === 'new' ? L.NEW : OLD, 'me'), new Promise(function (ok, no) { setTimeout(function () { no(Error('late')); }, 30000); })])
        .then(function (v) { return { w: w, v: v }; }, function (e) {
          if (e.status && e.status < 500) return { w: w, down: e.status !== 401 && e.status !== 403 };
          return Date.now() - from > PATIENCE ? { w: w, down: true } : sleep(1500).then(ask);
        });
    })();
  }
  async function look() {
    since = Date.now(); top = 0;
    B.state = 'wait'; B.slow = false; var slow = setTimeout(function () { if (B.state !== 'wait') return; B.slow = true; paint(); if (document.querySelector('.bt-hold')) hold.apply(null, WAKE); }, 5000);
    var last = ''; try { last = (JSON.parse(localStorage.getItem('sp_entry_kind')) || {}).who; } catch (e) { }
    var rows = await Promise.all((last === 'member' ? ['member', 'new'] : ['new', 'member']).map(one)); clearTimeout(slow);
    if (R.who) return;   // 待っている間に、自分でログインした
    var inn = rows.filter(function (r) { return r.v; }), hit = inn.find(function (r) { return passOf(r.w, r.v) === 'verified'; }) || inn[0];
    if (hit) L.adopt(hit.w, hit.v);
    B.state = hit ? '' : rows.some(function (r) { return r.down; }) ? 'down' : 'out';
    if (inside()) prepare();
  }
  function known() { try { return !!(JSON.parse(localStorage.getItem('sp_entry_kind')) || {}).who; } catch (e) { return false; } }
  function state() {
    if (!R.who || !R.me) return B.state || 'out';
    return passOf(R.who, R.me) === 'verified' ? 'ok' : 'none';   // 会員に公式パスの記録が無いときも、サーバーの答えは「まだ確認できない（unknown）」
  }

  function inside() { return state() === 'ok' || state() === 'none'; }   // ログインしている人

  /* ---- メイン画面（/city）の準備: 入場の確認を済ませ、使うファイルを先に読む。街の大きなファイル（41MB）は、メイン画面が出ている間に受け取る（hud/city-hub.js） ---- */
  function prepare() {
    if (B.warm) return;
    B.warm = (async function () {
      if (R.who === 'new') { var t = await L.api(L.NEW, 'city-ticket', {}); await L.api('/api/phase02/city/', 'enter-new', { ticket: t.ticket }); }
      var page = await fetch('/city', { cache: 'no-store' }); if (!page.ok) return;
      (((await page.text()).match(/(?:src|href)="\/[^"]+\.(?:js|css)"/g) || []).map(function (x) { return x.split('"')[1]; }).concat('/hud/hub/earth.webp', '/hud/hub/night.webp')).forEach(function (u) { fetch(u).catch(function () { }); });
    })().catch(function () { });
  }

  /* スマホ: 前に入ったことのある人がロゴを押したら、そのまま全画面にする。ログインの画面へ進むことになったら、全画面はやめる（文字の入力や LINE へ移るため） */
  var T = window.SPCityTurn;
  document.addEventListener('click', function (e) { if (T && T.full1 && screen().indexOf('01/') === 0 && screen() !== '01/book' && e.target.closest && e.target.closest('#logoScreen') && (inside() || known() && state() !== 'out')) T.full1(); }, true);

  /* ---- 本が開き終わったあと ---- */
  var WAKE = ['SchoolPark を起こしています', '少しだけお待ちください。はじめは 1 分ほどかかることがあります'];
  function hold(title, text) {
    document.getElementById('app').innerHTML = '<div class="scr bt-hold" data-screen-root role="status"><img src="' + SP.A + 'reizo-happy.webp" alt="" width="120" height="120"><b>' + title + '</b><span>' + text + '</span><strong><span class="bt-pct"></span><small>%</small></strong><i><u></u></i></div>'; count(); clearInterval(ticking); ticking = setInterval(count, 250);
  }
  /* 起きるまでの時間はサーバーから分からないので、％ はかかった時間からの目安（99 で止まり、確かめ終わったら次へ進む） */
  var since = Date.now(), ticking = 0;
  function pct() { return Math.min(99, Math.floor(100 * (1 - Math.exp(-(Date.now() - since) / (B.slow ? 22000 : 12000))))); }
  var top = 0;
  function count() { var n = document.querySelectorAll('.bt-pct'), u = document.querySelector('.bt-hold u'); if (!n.length) return clearInterval(ticking); top = Math.max(top, pct()); n.forEach(function (e) { e.textContent = top; }); if (u) u.style.width = top + '%'; }
  function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  B.next = async function () {
    var here = function () { return screen() === '01/book'; };
    if (state() === 'wait') { if (B.slow) hold.apply(null, WAKE); else hold('ログインを確かめています', '少しだけお待ちください'); var from = Date.now(), long = known() ? PATIENCE + 5000 : 5000; while (state() === 'wait' && Date.now() - from < long) await sleep(200); }   // 前に入ったことのある端末は起きるまで待つ。はじめての人には、先に購入画面を見せる
    if (!here()) return;
    if (!inside()) { if (T && T.back) T.back(); return SP.walkReplace(PASS); }
    if (here()) SP.walkReplace('12');
  };

  /* ---- 購入画面の上に、いまの状態と次の一歩を出す ---- */
  function card() {
    var s = state(), b = function (k, t, c) { return '<button type="button" class="btn ' + (c || '') + '" data-boot="' + k + '">' + t + '</button>'; }, t;
    if (waiting) t = ['公式パスのお届けを待っています', 'お支払いは確認済みです。第二弾 No.' + waiting + ' が届くと、SchoolParkCity に入れます。もう一度買う必要はありません。', b('order', 'お届けの状況を見る', 'primary')];
    else t = {
      wait: [(B.slow ? 'SchoolPark を起こしています' : 'ログインを確かめています') + ' <span class="bt-pct">' + top + '</span>%', (B.slow ? 'はじめは 1 分ほどかかることがあります。' : '') + '公式パスを持っている方は、このままお待ちください。', b('login', 'ログインする')],
      out: ['公式パスを持っている方', '買い直す必要はありません。公式パスがまだの方も、パスポートを作ると、メイン画面と Emu Inquiry OS を使えます。', b('login', 'ログインして入る', 'primary') + b('make', 'はじめての方：パスポートを作る')],
      down: ['ログインを確かめられませんでした', '通信が不安定なようです。公式パスを持っている方は、もう一度確かめるか、ログインしてください。', b('again', 'もう一度確かめる', 'primary') + b('login', 'ログインする')],
      none: ['このログインでは、公式パスをまだ確認できていません', 'まだの方は、この下から選べます。もう持っている方は、買い直さずに、買ったときの方法でログインしてください。Emu Inquiry OS は、公式パスがなくても使えます。', b('enter', 'メイン画面へ', 'primary') + b('other', '別の方法でログイン') + (R.who === 'new' ? b('hexa', 'HEXA で買ったパスをつなぐ') : '') + b('check', 'もう一度確かめる')],
      ok: ['公式パスを確認できました', 'メイン画面へ進めます。', b('enter', 'メイン画面へ', 'primary')]
    }[s];
    return '<b>' + t[0] + '</b><p class="small">' + t[1] + '</p>' + (R.who && R.id && s === 'none' && !waiting ? '<p class="small">いまのログイン: <span class="mono">' + L.esc(R.id) + '</span></p>' : '') + '<div class="row">' + t[2] + '</div>' + (s === 'none' && document.querySelector('.rl-door') ? '<button type="button" class="btn sm ghost" data-boot="door">Emu・証明・契約の管理はこちら ↓</button>' : '');
  }
  /* 残りの数と、もう選べない子（だれでも見られる番号だけ）。買うパスポートで入っている人には、pass2-real.js が本人の分も含めて出す */
  var stock = null, stockAt = 0;
  function left(s) {
    if (R.who === 'new' && R.cfg && R.cfg.sale) return;
    var show = function () {
      if (!stock || !stock.left || screen() !== s) return;
      var n = document.querySelector(s === '04/p2' ? '.p2-sum .num' : '.pass-card:has([data-go="04/p2"]) .stock .num'); if (n) n.textContent = stock.left.length;
      if (s === '04/p2') document.querySelectorAll('[data-p2]').forEach(function (b) {
        var id = +b.dataset.p2, held = stock.held.indexOf(id) >= 0; if (stock.left.indexOf(id) >= 0) return;
        b.disabled = true; b.removeAttribute('data-go'); b.textContent = held ? '取り置き中' : 'お迎え済み';
        var a = b.closest('.pass-card'), art = a && a.querySelector('.art'); if (art && !held && !a.classList.contains('is-sold')) { a.classList.add('is-sold'); art.insertAdjacentHTML('beforeend', '<span class="sold-band">SOLD OUT</span>'); }
      });
    };
    if (stock && Date.now() - stockAt < 60000) return show();
    L.api(L.NEW, 'left').then(function (v) { stock = v; stockAt = Date.now(); show(); }, function () { });
  }
  function paint() { var e = document.querySelector('.bt-card'); if (e) { e.innerHTML = card(); if (state() === 'wait') { clearInterval(ticking); ticking = setInterval(count, 250); } } }
  R.waits = function (no) { waiting = no; paint(); };   // 支払い済みでお届け待ち（pass2-real.js が知らせる）
  var old = R.decorate;
  R.decorate = function (c, app) {
    old(c, app); if (c.id !== '03' && c.id !== '04') return;
    var m = app.querySelector('main > .stack-lg') || app.querySelector('main'); if (!m) return;
    var e = document.createElement('section'); e.className = 'card white stack-sm bt-card'; e.setAttribute('role', 'status'); m.insertAdjacentElement('afterbegin', e); paint();
    if (c.id === '03' || c.st === 'p2') left(c.id + '/' + c.st);
    if (c.id === '03') m.querySelectorAll('.card.cream').forEach(function (x) { if (x.querySelector('[data-go="08"]')) x.remove(); });   // 同じ案内を 2 回出さない
  };
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-boot]'); if (!g) return; var k = g.dataset.boot; e.preventDefault();
    if (k === 'login') SP.walkLogin(); else if (k === 'make') { SP.ppReset(); SP.goto('32'); } else if (k === 'other') SP.goto('08/more'); else if (k === 'check') SP.goto('11/checking'); else if (k === 'enter') SP.goto('12'); else if (k === 'door') { var dr = document.querySelector('.rl-door'); if (dr) dr.scrollIntoView({ block: 'center' }); } else if (k === 'hexa') SP.goto('33'); else if (k === 'order') SP.goto('06/waiting');
    else if (k === 'again') { look().then(settle); paint(); }
  });
  ['pointerdown', 'keydown', 'wheel'].forEach(function (n) { addEventListener(n, function () { if (/^0[34]\//.test(screen())) touched = true; }, { capture: true, passive: true }); });
  /* 購入画面を出したあとで分かったとき: まだ何もさわっていなければ、そのまま City へ */
  function settle() { if (!/^0[34]\//.test(screen())) return; if (state() === 'ok' && !touched) SP.walkReplace('12'); else if (R.who) SP.walkReplace(screen()); else paint(); }
  if (/^(#\/?(01.*|04\/p2)?)?$/.test(location.hash) && !/[?&](proof|ng|line|billing|code|error)=/.test(location.search)) look().then(settle);
})(window.SP);
