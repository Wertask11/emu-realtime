/* 入口の流れ（2026-12-31 創業者指示）: ロゴ → SchoolPark の文字と本 → 公式パスを持っている人はメイン画面（City）へ、持っていない人は公式パスの購入画面へ。
   ログインと公式パスの確認は、ロゴと本が出ている間に済ませる。確かめられなかったときも購入画面を出し、そこからログインして入れる。
   入ってよいかを決めるのはサーバー。ここは行き先を選ぶだけ。本番の入口（SP_LIVE）だけで動く */
(function (SP) {
  'use strict';
  var R = SP.real; if (!R || !window.SP_LIVE || window.parent !== window) return;
  var L = R.lib, OLD = '/api/phase02/', PASS = '04/p2', B = SP.boot = { state: '', warm: null, bytes: 0, all: 0 }, touched = false, waiting = '';
  var screen = function () { return document.body.getAttribute('data-screen') || ''; };
  var passOf = function (w, v) { return w === 'new' ? v.pass : v.admission; };

  /* ---- ログインと公式パスの確認（2 つのログインを同時に聞く） ---- */
  function one(w) {
    return Promise.race([L.api(w === 'new' ? L.NEW : OLD, 'me'), new Promise(function (ok, no) { setTimeout(function () { no(Error('late')); }, 15000); })])
      .then(function (v) { return { w: w, v: v }; }, function (e) { return { w: w, down: e.status !== 401 && e.status !== 403 }; });
  }
  async function look() {
    B.state = 'wait';
    var last = ''; try { last = (JSON.parse(localStorage.getItem('sp_entry_kind')) || {}).who; } catch (e) { }
    var rows = await Promise.all((last === 'member' ? ['member', 'new'] : ['new', 'member']).map(one));
    if (R.who) return;   // 待っている間に、自分でログインした
    var inn = rows.filter(function (r) { return r.v; }), hit = inn.find(function (r) { return passOf(r.w, r.v) === 'verified'; }) || inn[0];
    if (hit) L.adopt(hit.w, hit.v);
    B.state = hit ? '' : rows.some(function (r) { return r.down; }) ? 'down' : 'out';
    if (state() === 'ok') prepare();
  }
  function state() {
    if (!R.who || !R.me) return B.state || 'out';
    return passOf(R.who, R.me) === 'verified' ? 'ok' : 'none';   // 会員に公式パスの記録が無いときも、サーバーの答えは「まだ確認できない（unknown）」
  }

  /* 受け取る大きさ（ほどいた後）。サーバーは縮めた大きさしか知らせないので、縮み方のおおよその割合から出す */
  var SIZE = { 'framework.js': [69730, 4.95], wasm: [7512953, 5.17], data: [33688267, 3.37] };
  B.pct = function () { return B.all ? Math.min(99, Math.floor(100 * B.bytes / B.all)) : 0; };

  /* ---- City の準備: 使うファイルを先に受け取る。置き場所と形は City の読み込み役（city-app/index.html の sp-city）と同じ。だめでも City が自分で読む ---- */
  function prepare() {
    if (B.warm || navigator.connection && navigator.connection.saveData || !window.caches) return;
    B.warm = (async function () {
      if (R.who === 'new') { var t = await L.api(L.NEW, 'city-ticket', {}); await L.api('/api/phase02/city/', 'enter-new', { ticket: t.ticket }); }
      var page = await fetch('/city', { cache: 'no-store' }); if (!page.ok) return;
      var html = await page.text(), box = await caches.open('sp-city');
      (html.match(/(?:src|href)="\/[^"]+\.(?:js|css)"/g) || []).forEach(function (x) { fetch(x.split('"')[1]).catch(function () { }); });
      await Promise.all(['framework.js', 'wasm', 'data'].map(async function (n) {
        var url = location.origin + '/city-app/Build/web_city_embed.' + n + '.unityweb', old = await box.match(url), tag = old && old.headers.get('ETag');
        var r = await fetch(url, tag ? { headers: { 'If-None-Match': tag } } : {}); if (r.status !== 200 || !r.body || !r.headers.get('ETag')) return;
        var zip = !!r.headers.get('Content-Encoding') || !r.headers.get('Content-Length'), len = +r.headers.get('Content-Length') || SIZE[n][0]; B.all += zip ? len * SIZE[n][1] : len;
        var h = new Headers(); ['ETag', 'Content-Type', 'Content-Length', 'Content-Encoding'].forEach(function (k) { var v = r.headers.get(k); if (v) h.set(k, v); });
        await box.put(url, new Response(r.body.pipeThrough(new TransformStream({ transform: function (b, c) { B.bytes += b.length; c.enqueue(b); } })), { headers: h }));
      }));
    })().catch(function () { });
  }

  /* ---- 本が開き終わったあと ---- */
  function hold(title, text, count) {
    document.getElementById('app').innerHTML = '<div class="scr bt-hold" data-screen-root role="status"><img src="' + SP.A + 'reizo-happy.webp" alt="" width="120" height="120"><b>' + title + '</b><span>' + text + '</span>' + (count ? '<strong class="bt-num">0<small>%</small></strong>' : '') + '<i' + (count ? ' class="is-num"' : '') + '><u></u></i></div>';
  }
  /* 0〜60% は受け取り。残りの 60〜100% は City の画面（js/city-shell.js）が続きから数える */
  function tell() {
    var n = document.querySelector('.bt-num'), v = Math.round(B.pct() * .6); if (!n) return; try { sessionStorage.setItem('sp_city_pct', String(v)); } catch (e) { }
    n.firstChild.textContent = v; document.querySelector('.bt-hold u').style.width = v + '%';
  }
  function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  B.next = async function () {
    var here = function () { return screen() === '01/book'; };
    if (state() === 'wait') { hold('ログインを確かめています', '少しだけお待ちください'); for (var i = 0; i < 25 && state() === 'wait'; i++) await sleep(200); }
    if (!here()) return;
    if (state() !== 'ok') return SP.walkReplace(PASS);
    if (B.warm) {   // 受け取り中なら、終わるまで待つ（ここで移ると、City で初めから受け取り直しになる）。8 秒進まなければ、待たずに移る
      var end = false, seen = -1, at = Date.now(); B.warm.then(function () { end = true; }); await sleep(60);
      if (!end) hold('SchoolParkCity を準備しています', 'はじめての1回だけ、少し時間がかかります', true);
      while (!end && here() && Date.now() - at < 8000) { if (B.bytes !== seen) { seen = B.bytes; at = Date.now(); } tell(); await sleep(150); }
    }
    if (here()) SP.walkReplace('12');
  };

  /* ---- 購入画面の上に、いまの状態と次の一歩を出す ---- */
  function card() {
    var s = state(), b = function (k, t, c) { return '<button type="button" class="btn ' + (c || '') + '" data-boot="' + k + '">' + t + '</button>'; }, t;
    if (waiting) t = ['公式パスのお届けを待っています', 'お支払いは確認済みです。第二弾 No.' + waiting + ' が届くと、SchoolParkCity に入れます。もう一度買う必要はありません。', b('order', 'お届けの状況を見る', 'primary')];
    else t = {
      wait: ['ログインを確かめています', '公式パスを持っている方は、このままお待ちください。', b('login', 'ログインする')],
      out: ['公式パスを持っている方', '買い直す必要はありません。ログインすると SchoolParkCity に入れます。', b('login', 'ログインして入る', 'primary') + b('make', 'はじめての方：パスポートを作る')],
      down: ['ログインを確かめられませんでした', '通信が不安定なようです。公式パスを持っている方は、もう一度確かめるか、ログインしてください。', b('again', 'もう一度確かめる', 'primary') + b('login', 'ログインする')],
      none: ['このログインでは、公式パスをまだ確認できていません', 'まだの方は、この下から選べます。もう持っている方は、買い直さずに、買ったときの方法でログインしてください。', b('other', '別の方法でログイン', 'primary') + (R.who === 'new' ? b('hexa', 'HEXA で買ったパスをつなぐ') : '') + b('check', 'もう一度確かめる')],
      ok: ['公式パスを確認できました', 'SchoolParkCity に入れます。', b('enter', 'SchoolParkCity に入る', 'primary')]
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
  function paint() { var e = document.querySelector('.bt-card'); if (e) e.innerHTML = card(); }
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
  if (/^(#\/?(01.*)?)?$/.test(location.hash) && !/[?&](proof|ng|line|billing|code|error)=/.test(location.search)) look().then(settle);
})(window.SP);
