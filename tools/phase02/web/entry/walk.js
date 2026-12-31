/* 通し確認用のつなぎ（2026-12-19）。実際のログイン・署名・決済・保有確認・保存はしない（すべて見本の画面遷移）。
   流れ: ロゴ → 本が開く → はじめから／つづきから → Claude Design 第二工程の画面 → 保有確認 → 本物の SchoolParkCity（iframe、P02_03 v1 で通信） */
(function () {
  'use strict';
  var SP = window.SP, app, B = document.body, fresh = false, booked = false, auto = false, timer = 0;
  var still = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'); };
  var cur = function () { var m = location.hash.replace(/^#\/?/, '').split('/'); var s = SP.screens[m[0]] || SP.screens['01']; return { id: s.id, st: s.states.some(function (x) { return x.k === m[1]; }) ? m[1] : s.states[0].k }; };
  var replace = function (t) { if (location.hash === '#/' + t) dispatchEvent(new HashChangeEvent('hashchange')); else location.replace('#/' + t); };
  SP.walkReplace = replace;
  var log = function (s) { console.log('WALK ' + s); };

  /* ---- はじめから・つづきから ---- */
  var cont = function () { fresh = false; SP.ppReset(); SP.pp.issued = SP.pp.existing = true; if (SP.ppPend) { SP.pp.link = 'pending'; SP.pp.hexa = SP.ppPend.hexa; } SP.goto(SP.ppLast() && !SP.ppPend ? '08/quick' : '08'); };
  SP.walkLogin = cont;
  SPStartSelect.config({
    onStart: function () { fresh = true; SP.ppReset(); SP.goto('02'); },
    onContinue: cont,
    onBack: function () { booked = false; SP.goto('01/' + sky()); }
  });
  function sky() { return SP.sky(); } // 現行 Emu の起動画面と同じ区切り（quest-rules.js の 1 か所で決める）
  function select(instant) { clearTimeout(timer); booked = !SP.boot; SPSoundNote.bgm(true); if (SP.boot) { SP.boot.next(); return; } SPStartSelect.open(instant ? { instant: true, focus: fresh ? 'start' : 'cont' } : {}); }

  /* 扉の白い光の中から、同じ本の見開きが現れる（演出の白をそのまま受け取って、ゆっくり消す） */
  function arrive() { var w = document.createElement('div'); w.className = 'w-light'; B.appendChild(w); w.addEventListener('animationend', function () { w.remove(); }); setTimeout(function () { w.remove(); }, 2500); select(false); }

  /* ---- City（Unity）: P02_03 v1 の親ページ役。資格の判定はしない見本 ---- */
  var C = { frame: null, seq: 0, rx: 0, entered: false, open: null, prog: 0, t: 0 };
  function send(o) { o.v = 1; o.seq = ++C.seq; C.frame.contentWindow.postMessage(o, location.origin); log('tx ' + o.op); }
  function loadCity() {
    if (C.frame) return;
    C.t = Date.now(); var f = C.frame = document.createElement('iframe'); f.id = 'cityFrame'; f.title = 'SchoolParkCity'; f.allow = 'fullscreen'; f.src = 'city.html'; B.insertBefore(f, B.firstChild); log('city load');
    window.SPCityHud.start(f, ME);
  }
  var ME = { id: function () { return SP.data.user.id; }, emuNote: '見本です。保存・送信はできません', emu: function (k) { return 'emu.html?open=' + k; }, note: '見本です。変えた内容は、この端末だけに残ります。', load: function () { try { var v = JSON.parse(localStorage.getItem('sp_walk_me')); if (v) return v; } catch (e) { } return { name: SP.pp.name || SP.data.user.name }; }, save: function (v) { localStorage.setItem('sp_walk_me', JSON.stringify(v)); }, logout: function () { dropCity(); SP.ppReset(); booked = false; replace('01/' + sky()); } };
  function dropCity() { if (C.frame) { window.SPCityHud.stop(); C.frame.remove(); } C = { frame: null, seq: 0, rx: 0, entered: false, open: null, prog: 0, t: 0 }; }
  addEventListener('message', function (e) {
    if (!C.frame || e.source !== C.frame.contentWindow || e.origin !== location.origin) return;
    var m = e.data; if (!m || m.v !== 1 || !(m.seq > C.rx)) return; C.rx = m.seq; log('rx ' + m.op + (m.target ? ' ' + m.target : ''));
    if (m.op === 'ready' || m.op === 'status') {
      send({ op: 'session', requestId: m.requestId, state: 'entered', roles: [], expiresInSec: 3600, firstVisit: fresh });
      if (!C.entered) { C.entered = true; log('entered'); setTimeout(function () { if (cur().id === '12') replace('14'); }, 700); }
    } else if (m.op === 'open') {
      C.open = m.requestId; var v = window.SPCityHud.take(); SP.book.from = '14/idle'; SP.book.then = m.target === 'passport' ? v.act : ''; if (v.who && m.target === 'passport') B.classList.add('w-talk'); SP.goto(v.who && m.target === 'passport' ? '36/' + v.who : '35/p' + ({ wallet: 4, pay: 5 }[m.target] || v.page));   // 既存と同じ本のパスポートを、そのまま開く
      setTimeout(function () { if (C.open === m.requestId) send({ op: 'opened', requestId: m.requestId }); }, 60);
    } else if (m.op === 'error') C.open = null;
    else if (m.op === 'tutorial') send({ op: 'tutorialAck', requestId: m.requestId, saved: true });
  });
  function closePanel() { if (C.open) { send({ op: 'closed', requestId: C.open, refresh: ['session', 'membership'] }); C.open = null; } }
  function progress() {
    if (cur().id !== '12' || cur().st !== 'loading') return;
    var p = 0; try { var b = C.frame.contentDocument.querySelector('#unity-progress-bar-full'); p = parseFloat(b.style.width) || 0; } catch (e) { }
    C.prog = Math.max(C.prog, C.entered ? 100 : Math.min(99, Math.round(p)));
    var bar = app.querySelector('.loadbar'); if (bar) { bar.setAttribute('aria-valuenow', C.prog); bar.firstElementChild.style.width = C.prog + '%'; var n = app.querySelector('.num'); if (n) n.textContent = C.prog + '%'; }
    if (!C.entered && Date.now() - C.t > 180000) { log('city timeout'); dropCity(); replace('12/failed'); return; }
    setTimeout(progress, 250);
  }

  /* ---- 画面が変わるたび ---- */
  function after() {
    clearTimeout(timer); var c = cur(), city = app.querySelector('.city'), talk = B.classList.contains('w-talk') && (c.id === '36' || c.id === '38'), live = C.entered && (!!city || talk) && c.id !== '28';
    if (!talk) B.classList.remove('w-talk');   // 住民と話す小窓（36・38）を閉じたら、City の上の小窓もやめる
    if (!(c.id === '01' && c.st === 'book')) SPStartSelect.close();
    B.classList.toggle('w-live', live); B.classList.toggle('w-pre', !C.entered && c.id === '21');
    B.setAttribute('data-screen', c.id + '/' + c.st);
    if (c.id === '01' && c.st === 'book') { app.textContent = ''; if (booked || still()) select(booked); else SPEmuIntro.play().then(function (ok) { if (ok && cur().st === 'book') arrive(); }); }   // 既存 Emu と同じ文字と本の演出（タップで次へ）
    else SPEmuIntro.stop();
    var R = SP.real ? SP.real.after(c, app) : false;   // 本物のログイン・発行につないだときは、見本の自動遷移を使わない
    if (!R && c.id === '08' && c.st === 'loading') timer = setTimeout(function () { replace(SP.pp.quick ? '11/checking' : fresh ? '09/new' : '09/found'); }, SP.pp.quick ? 900 : 1600);
    if (!R && c.id === '11' && c.st === 'checking') timer = setTimeout(function () { auto = true; replace(SP.pp.quick ? '12' : '11/holder'); }, SP.pp.quick ? 1000 : 1800);
    if (c.id === '11' && c.st === 'holder' && auto) timer = setTimeout(function () { SP.goto('12'); }, 1800);
    if (c.id !== '11' || c.st === 'holder') auto = false;
    if (c.id === '11' && (c.st === 'holder' || c.st === 'multi')) {   // 2026-12-15 決裁: 公式パスの保有で入場（本人確認は条件にしない）
      var go = app.querySelector('[data-go="12"]'), k = app.querySelector('[data-go="31/hold"]'), d = app.querySelector('.status p');
      if (go) go.textContent = 'City に入る'; if (k) { var note = k.parentNode.nextElementSibling; k.remove(); if (note && note.classList.contains('tiny')) note.remove(); }
      if (d && c.st === 'holder') d.textContent = '第三弾（見本）。SchoolParkCity に入場できます。';
    }
    /* 本物の入口（real.js）では、支払いと受け取りの画面を時間で進めない。サーバーの確認が終わったときだけ進む */
    if (!R && c.id === '06' && c.st === 'checking') timer = setTimeout(function () { replace('06/deliver'); }, 1800);
    if (!R && c.id === '06' && c.st === 'deliver') timer = setTimeout(function () { replace('06/received'); }, 2400);
    if (!R && c.id === '32' && c.st === 'making') timer = setTimeout(function () { replace('32/issued'); }, 2200);
    if (c.id === '34' && c.st === 'waiting') timer = setTimeout(function () { replace('34/ready'); }, 2000);
    if (!R && c.id === '33' && c.st === 'linking') timer = setTimeout(function () { SP.pp.link = 'linked'; replace('33'); }, 1800);
    if (!R && c.id === '33' && c.st === 'adding') timer = setTimeout(function () { SP.ppAdded(); replace('33'); }, 1500);
    SPSoundNote.after(c.id); SPSoundNote.bgm(!C.entered && !(c.id === '01' && !booked)); SP.logoDraw(); SP.ppAfter(c, app); SP.p2after(c, app); SP.book.after(c, app); SP.people.after(c, app); if (SP.real) SP.real.decorate(c, app);
    if (!R && c.id === '12' && c.st === 'loading') { if (C.entered) { replace('14'); return; } var b = app.querySelector('.state-card .btn'); if (b) b.remove(); loadCity(); progress(); }
    if (c.id === '14' && c.st === 'idle') { if (!C.entered) { replace('12'); return; } closePanel(); try { C.frame.contentWindow.focus(); } catch (e) { } }
  }
  document.addEventListener('error', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('nft-img')) t.remove(); }, true);   // 絵が読めないとき: 絵を外して、後ろの札を見せる（画面に直接書いた onerror は、本物の入口の安全設定で動かない）
  document.addEventListener('click', function (e) {   // 行き先の補正（画面の元データは変えない）
    var g = e.target.closest && e.target.closest('[data-go]'); if (!g || !app.contains(g)) return; var c = cur(), to = g.getAttribute('data-go'), n = null;
    if (c.id === '01' && to === '02') { if (c.st === 'book') { e.preventDefault(); e.stopImmediatePropagation(); select(false); return; } n = '01/book'; }
    else if (c.id === '09' && c.st === 'optional' && to === '11/checking') n = '09/link';   // 03_SCREEN_FLOW: 09/new → 09/link → 21/sign → 11
    else if (c.id === '01' && to === '08' && SP.ppLast()) { SP.ppReset(); SP.pp.issued = SP.pp.existing = true; fresh = false; n = '08/quick'; }
    else if (SP.real && SP.real.route(c, to)) n = SP.real.route(c, to);
    else if (c.id === '08' && to === '11/checking') n = '08/loading';
    else if (c.id === '09' && c.st === 'found' && to === '09/link') n = '33';   // 既存の人: これまでの連携先を引き継ぐので、次回のログイン方法へ
    else if (c.id === '09' && c.st === 'new' && to === '09/optional') n = '32';   // 新しい人はパスポート発行から
    else if (to.indexOf('06/select') === 0 && c.id === '04' && !SP.pp.issued) n = '32';   // 受け取り先になるパスポートが先
    else if (c.id === '05' && to === '08/linkpurchase' && SP.pp.issued) n = '33';   // HEXA で買ったパスの紐付けとログイン方法を、同じ画面で
    else if (to === '11/checking' && c.id !== '33' && c.id !== '11' && !SP.pp.done) n = '33';   // 初回は、ログイン方法を決めてから保有確認へ
    if (n) { e.preventDefault(); e.stopImmediatePropagation(); SP.goto(n); }
  }, true);

  /* ---- 確認用の画面一覧 ---- */
  function list() {
    var c = cur(), g = '', h = '<button class="x" data-x>閉じる</button><h2>確認用：画面一覧</h2><p>この一覧は製品の画面ではありません。すべて見本で、実際のログイン・署名・決済は行いません。</p><button class="s" data-j="01/' + sky() + '">▶ 最初（ロゴ）から通して見る</button><button class="s" data-j="12">▶ City にすぐ入る</button>';
    SP.order.forEach(function (id) {
      var s = SP.screens[id]; if (s.group !== g) { g = s.group; h += '<h3>' + g + '</h3>'; }
      h += '<button class="s' + (id === c.id ? ' cur' : '') + '" data-j="' + id + '/' + s.states[0].k + '">' + id + '　' + s.title + '</button>';
      if (id === c.id) h += '<div>' + s.states.map(function (x) { return '<button class="st' + (x.k === c.st ? ' cur' : '') + '" data-j="' + id + '/' + x.k + '">' + x.l + '</button>'; }).join('') + '</div>';
    });
    L.firstElementChild.innerHTML = h; L.classList.add('on'); var k = L.querySelector('.cur'); if (k) k.scrollIntoView({ block: 'center' }); else L.querySelector('.x').focus();
  }
  var L;
  document.addEventListener('DOMContentLoaded', function () {
    app = document.getElementById('app'); if (window.SPCityHud) window.SPCityHud.use(ME);   // 本物の入口（3443）では City の部品を読み込まない
    var b = document.createElement('button'); b.id = 'wBtn'; b.type = 'button'; b.textContent = '画面一覧'; b.setAttribute('aria-label', '確認用の画面一覧を開く'); b.onclick = list; B.appendChild(b);
    L = document.createElement('div'); L.id = 'wList'; L.innerHTML = '<div class="in"></div>'; B.appendChild(L);
    L.addEventListener('click', function (e) {
      var j = e.target.closest('[data-j]'); if (j) { var t = j.getAttribute('data-j'); if (t.indexOf('01/') === 0) booked = false; L.classList.remove('on'); SPStartSelect.close(); if (location.hash === '#/' + t) after(); else SP.goto(t); }
      else if (e.target === L || e.target.closest('[data-x]')) L.classList.remove('on');
    });
    addEventListener('hashchange', after);
    if (!location.hash) replace('01/' + sky()); else after();
  });
})();
