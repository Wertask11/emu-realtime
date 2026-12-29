/* tools/phase02/emu-test/build-live.cjs が作るファイル。直すときは元（open.client.js・knowledge.client.js）を直す */
/* 入口の「Emuを開く」や、ログイン・支払いの戻りで / が開いたとき（しるし sp_emu があるときだけ動く。frontend/entry-rules.cjs）。
   使える人かをサーバーに聞き、使えない人は入口へ進める。確かめられないときは決めつけず、もう一度聞けるようにする。
   受け口そのものは backend/entry-gate.js が断る。ここは画面の案内だけ */
(function () {
  'use strict';
  if (window !== parent || !/(?:^|;\s*)sp_emu=1(?:;|$)/.test(document.cookie)) return;
  var cover, wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  function show(text, retry) {
    if (!cover) { cover = document.createElement('div'); cover.id = 'spEntryGuard'; cover.setAttribute('role', 'alertdialog'); cover.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#FBF5E9;color:#3B2417;font:16px/1.8 sans-serif;display:grid;place-items:center;text-align:center;padding:20px'; document.documentElement.appendChild(cover); }
    cover.innerHTML = '<div><p></p><p><button type="button" style="font:inherit;padding:10px 18px;min-height:44px"></button></p><p><a href="/entry/" style="color:inherit">入口へ戻る</a></p></div>';
    cover.querySelector('p').textContent = text; var b = cover.querySelector('button'); b.textContent = 'もう一度'; b.onclick = retry;
  }
  async function person() {   // ログインの処理は今の Emu がする。済むまで待つ
    var back = /[?&](?:code|oobCode|emailSignIn|obLink)=/.test(location.search), google = false; try { google = !!localStorage.getItem('ches_google_redirect'); } catch (e) { }
    for (var t = Date.now(); !window.auth && Date.now() - t < 30000;) await wait(100);
    if (!window.auth) return null; if (window.auth.authStateReady) await window.auth.authStateReady();
    for (t = Date.now(); !window.auth.currentUser && (back || google) && Date.now() - t < 180000;) await wait(250);
    return window.auth.currentUser || false;
  }
  async function check() {
    try {
      var u = await person(); if (u === null) throw Error('auth');
      if (!u) return leave();
      for (var n = 0; n < 2; n++) {
        var r = await fetch('/api/schoolpark/entry-status', { headers: { Authorization: 'Bearer ' + await u.getIdToken(n > 0) }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
        if (r.status !== 401) break;
      }
      var v = await r.json(); if (!r.ok) throw Error('status');
      if (!v.entry) { document.cookie = 'sp_emu=; Path=/; Max-Age=0; SameSite=Lax; Secure'; return done(); }   // 切り替えを戻したあと
      if (v.usable === true) return done(); if (v.usable === false) return leave();
      throw Error('unknown');
    } catch (e) { show('確かめられませんでした。もう一度お試しください。', function () { show('確かめています…'); cover.querySelector('button').remove(); check(); }); }
  }
  function done() { if (cover) cover.remove(); cover = null; }
  function leave() { location.replace('/entry/'); }
  check();
})();
/* City から選んだ画面を、今の Emu の関数で開くだけ。画面も動きも既存のまま（この1枚は配信のときに足していて、既存のファイルには無い）
   2026-12-21: ミッション・カレンダー・パスポート・投稿などの「窓」は、Emu の全画面を出さず、その窓だけを City の上に出す（周りは透明）。
   Emu のボタンは、ロゴを出さず「知識を読む」から。一度開いた Emu は City の裏で待っていて、次からは読み込み直さずに切り替える。 */
(function () {
  'use strict';
  try { if (window === parent || !/^\/(city|entry\/)$/.test(parent.location.pathname)) return; } catch (e) { return; }
  var entry = parent.location.pathname === '/entry/';   // 入口の上では、パスポート（証明）と探究・活動の記録の窓だけを出す
  if (!sessionStorage.getItem('cityOpen') && !window.name.startsWith('city-emu')) return;
  var CITY = location.origin, html = document.documentElement;
  var want = sessionStorage.getItem('cityOpen') || 'home';
  /* City の人は入口（ロゴ・本の演出）を通っているので、くり返さない。「はじめての冒険」を選んだときだけ、既存どおりロゴから始める */
  var css = document.createElement('style');
  css.textContent = 'html:not(.city-adventure):not(#_) #logoScreen{display:none!important}' +   /* 2026-12-22: 既存の「ロゴを出したまま待つ」（ob-logo-hold）より強く */
    /* 窓だけを出すとき: Emu の画面は見えなくして（場所はそのまま）、窓だけ見せる。後ろは City */
    'html.city-panel{color-scheme:normal!important}html.city-panel,html.city-panel body{background:transparent!important;background-image:none!important}' +
    'html.city-panel body{visibility:hidden!important}html.city-panel .city-panel-on,html.city-panel .city-panel-on *{visibility:visible!important}' +
    'html.city-panel #emuKnowledgeFrame.city-panel-on{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;z-index:2147483000!important;background:transparent!important;border:0!important;margin:0!important;transform:none!important}';
  html.appendChild(css);
  if (want === 'adventure') html.classList.add('city-adventure');
  else {
    html.classList.add('ches-resuming');
    var real = window.fetch; window.fetch = function (u, o) {
      var s = String(u && u.url || u);
      if (/\/api\/emu\/onboarding\/rollout$/.test(s)) return new Promise(function () { });   /* 答えを待たせたままにすると、自動の冒険は始まらない（'owner' と答えると、運営のアカウントでは始まってしまう）。設定の「冒険を続きから」は動く */
      return real.call(window, u, o);
    };
  }
  /* 選んだ画面が開くまでは、その手前の画面のガイドを始めない（既存のガイドが「冒険の途中」に待つのと同じ仕組み） */
  var opening = want !== 'home' && want !== 'adventure', hold = opening && setInterval(function () {
    var ob = window.EmuOnboarding; if (!ob || typeof ob.isRunning !== 'function') return; clearInterval(hold);
    var was = ob.isRunning; ob.isRunning = function () { return opening || was.apply(ob, arguments); };
  }, 20);
  /* 2026-12-27 創業者「切り替えたときはすぐメイン画面」: City から開いたときは、画面ごとの使い方ガイドを自分からは重ねない。冷蔵庫くんの「使い方」からは、いつでも見られる */
  if (want !== 'adventure') { var tour; Object.defineProperty(window, 'ReizoTour', { configurable: true, get: function () { return tour; }, set: function (t) { tour = t; if (t && typeof t.register === 'function') { var reg = t.register; t.register = function (id, steps, o) { return reg.call(t, id, steps, Object.assign({}, o, { auto: false })); }; } } }); }
  function go(v, s) { return function () { return window.EmuNavigation.go(v, s ? { screen: s } : {}); }; }
  function until(f, ms) { return new Promise(function (ok) { var t0 = Date.now(), t = setInterval(function () { var v = null; try { v = f(); } catch (e) { } if (v || Date.now() - t0 > (ms || 8000)) { clearInterval(t); ok(v || null); } }, 150); }); }
  function daoApp() { return until(function () { return window.spDaoAppSafe && window.spDaoAppSafe(); }); }
  function room(url, title) { return function () { return window.openSpRoom(url, title); }; }
  /* 2026-12-29 創業者: ギルドの門・共同プロジェクト室は、その場所の名前のギルドをまっすぐ開く（3ギルドの表示になったら、移った先のギルド） */
  function guild(id) { return async function () { await window.EmuNavigation.go('practice', {}); var a = await daoApp(); if (!a || typeof window.spGuildOpen !== 'function' || typeof window.spGuildDefs !== 'function') return; var S = window.SpGuildStore, defs = await window.spGuildDefs(), to = S && S.displayIdOf ? S.displayIdOf(id, defs) : id; if (to) window.spGuildOpen(to, a); }; }
  /* 募集の掲示板: 「知識を探す」の中の募集の一覧（いまの Emu では隠してある）を、City から開いたときだけ出す */
  async function requests() {
    await window.EmuNavigation.go('search'); var list = document.getElementById('emuRequestList'), page = document.getElementById('emuRequestsPage'); if (!list || !page) return;
    [].forEach.call(page.children, function (e) { if (e.hasAttribute('data-retired')) { e.removeAttribute('data-retired'); e.hidden = false; } else e.style.setProperty('display', 'none', 'important'); });
    if (typeof window.loadKnowledgeRequests === 'function') window.loadKnowledgeRequests(true); window.scrollTo(0, 0);
  }
  var OPEN = {
    'guild-learn': guild('learn'), 'guild-work': guild('work'), 'guild-play': guild('play'), 'guild-connect': guild('connect'), requests: requests,
    home: function () { return window.EmuNavigation.go('read'); }, adventure: null, calendar: function () { return window.spCalendarOpen(); }, mission: function () { return window.EmuMissions.open(); }, reward: function () { return window.wsOpenRewards(); },
    library: function () { return window.accountGo('library'); }, plan: function () { return window.accountGo('plan'); }, settings: function () { return window.accountGo('settings'); }, cheer: function () { return window.accountGo('feedback'); },
    passport: function () { return window.openSpPassport(); }, effort: function () { var b = document.createElement('button'); b.dataset.effortOpen = ''; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); },   /* 探究・活動の記録（effort.js の窓） */
    profile: go('profile'), post: function () { return window.emuOpenKnowledgeComposer(); }, search: go('search'), quest: go('practice', 'experiments'), guild: go('practice'), wisdom: go('wisdom'),
    lab: room('/knowledge-lab.html', 'Knowledge Lab'),
    /* 2026-12-22 創業者: CONNECT 棟は「たまり場」、SchoolPark 棟は「物語はこの場所から」と「理念と年内目標」。今の Emu の SchoolPark 画面（dao.html）をそのまま開く */
    yeargoals: go('practice', 'yeargoals'),
    orders: room('/schoolpark/dao.html?screen=city&cityView=orders', 'SchoolPark City · 注文履歴'), guarantee: function () { return window.openLegal('guarantee'); },   /* 2026-12-25 33機能の照合: 注文とチケット、「語り合える一人」保証 */
    /* 物語（Quest #000）は、ギルドホールの「詳細」の中のボタンが開く画面。City からは、その全文をまっすぐ開く */
    story: async function () { await window.EmuNavigation.go('practice', { screen: 'experiments' }); var a = await daoApp(); if (!a) return; var q = await until(function () { return (a.state.quests || []).filter(function (x) { return x.isFounder; })[0]; }, 15000); if (q) a.openExp(q.id)(); },
    tamariba: async function () { await window.EmuNavigation.go('practice', {}); var a = await daoApp(); if (!a || typeof window.spGuildOpen !== 'function' || typeof window.spGuildDefs !== 'function') return; var defs = await window.spGuildDefs(), g = (defs || []).filter(function (x) { return /connect/i.test(String(x.id) + ' ' + String(x.code || '') + ' ' + String(x.short || '')); })[0]; if (!g) return; var full = Promise.resolve(window.spGuildOpen(g.id, a)), d = document.getElementById('spDaoFrame').contentDocument, t = await until(function () { return d.getElementById('spTamariba'); }), to = function () { var e = d.getElementById('spTamariba'); if (e) e.scrollIntoView({ block: 'start' }); };
      to(); if (t) { var y = d.scrollingElement.scrollTop; full.then(function () { if (Math.abs(d.scrollingElement.scrollTop - y) < 40) to(); }, function () { }); } },   /* 参加者や議題の読み込みは待たない（見えたらすぐ開く） */
    /* 2026-12-22 City の場所の「開く」: 遊び（プラン・回数の判定は既存の spOpenPlay のまま）、Knowledge Text、星空、事業とサービス、EMUER 論文 */
    ringo: function () { return window.spOpenPlay('ringo'); }, gods: function () { return window.spOpenPlay('gods'); }, echo: function () { return window.spOpenPlay('echo'); },
    text: room('/admin/room1/index.html', 'Knowledge Text'), elevator: room('/schoolpark/south-elevator.html', 'エレベーター'),   /* 2026-12-26 南棟エレベーターの学び（英語の案内・管理室・地震と火災の訓練・各階・クイズ）を、今の画面のまま開く */
    stars: function () { return window.spPassportOpenStar(); }, services: room('/schoolpark/services.html', 'SchoolPark の事業とサービス'), paper: room('/schoolpark/emuer-paper.html', 'EMUER 論文'), shop: function () { return window.openEmuShopping('commerce'); }, room: room('/schoolpark/dao.html?screen=city&cityView=my', 'マイCity')
  };
  /* City の上に「窓」だけを出す画面 */
  var PANEL = { calendar: 1, mission: 1, reward: 1, passport: 1, post: 1, effort: 1 };
  if (entry) { want = want === 'effort' ? want : 'passport'; OPEN = { passport: OPEN.passport, effort: OPEN.effort }; }
  function tell(s, extra) { html.setAttribute('data-city-open', s); try { if (parent !== window) parent.postMessage(Object.assign({ cityEmu: s }, extra || {}), CITY); } catch (e) { } }
  function shown(e) {
    if (!e || !e.isConnected || e.getAttribute('aria-hidden') === 'true' || e.hidden) return false;
    var cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return cs.display !== 'none' && +cs.opacity > 0.05 && r.width * r.height > 0;
  }
  /* 画面の上に重なっている大きな窓（固定位置）を探す */
  function layers() {
    var out = []; document.querySelectorAll('body *').forEach(function (e) {
      var cs = getComputedStyle(e); if (cs.position !== 'fixed' || !shown(e) || e.id === 'logoScreen' || e.id === 'emuKnowledgeFrame') return;
      var r = e.getBoundingClientRect(); if (r.width * r.height < 90000) return; out.push(e);
    }); return out;
  }
  function z(e) { return +getComputedStyle(e).zIndex || 0; }
  var watch = 0, kFrame = function () { return document.getElementById('emuKnowledgeFrame'); };
  function clearPanel() { clearInterval(watch); document.querySelectorAll('.city-panel-on').forEach(function (e) { e.classList.remove('city-panel-on'); }); }
  function closed() { clearPanel(); html.classList.remove('city-panel'); var k = kFrame(); try { k && k.contentWindow.postMessage({ cityPanel: false }, location.origin); } catch (e) { } tell('closed'); }
  async function run(k) {
    clearPanel(); var panel = !!PANEL[k];
    html.classList.toggle('city-panel', panel);
    var before = panel ? layers() : [];
    if (k === 'post') { var f = kFrame(); if (f) f.classList.add('city-panel-on'); }
    if (OPEN[k]) await OPEN[k]();
    if (!panel) { tell(k); return; }
    if (k === 'post') {   /* 投稿の窓は「知識を読む」の中の iframe（knowledge.html）にある。中の knowledge.js が閉じたこと・届けたことを知らせる */
      var t0 = Date.now(); (function wait() { var f = kFrame(); try { if (f && f.dataset.ready === 'true') { f.contentWindow.postMessage({ cityPanel: true }, location.origin); tell(k); return; } } catch (e) { } if (Date.now() - t0 < 30000) setTimeout(wait, 100); else closed(); })();
      return;
    }
    var t1 = Date.now(), mark = function () { var n = 0; layers().forEach(function (e) { if (before.indexOf(e) < 0 && !e.classList.contains('city-panel-on')) { e.classList.add('city-panel-on'); n++; } }); return n; };
    await new Promise(function (done) { (function find() { if (mark() || Date.now() - t1 > 5000) done(); else setTimeout(find, 80); })(); });
    if (!document.querySelector('.city-panel-on')) { closed(); return; }
    /* その画面の窓（ガイドの札や、中から開く確認の窓も）は全部見せる。全部が閉じたら City に戻す */
    /* 「開いている」とは、見える・押せるものが中にあること（ガイドの外枠のように、透明で押せない入れ物だけが残っても閉じたとみなす） */
    var live = function (e) { if (!shown(e)) return false; if (getComputedStyle(e).pointerEvents !== 'none') return true; return [].some.call(e.querySelectorAll('*'), function (c) { var cs = getComputedStyle(c); return c.getClientRects().length && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.pointerEvents !== 'none' && +cs.opacity > .05; }); };
    watch = setInterval(function () { mark(); if (![].some.call(document.querySelectorAll('.city-panel-on'), live)) closed(); }, 250);
    tell(k);
  }
  /* 次からは City が窓の名前だけを送ってくる（読み込み直さない） */
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (e.source === parent && e.origin === CITY && typeof d.cityOpen === 'string' && Object.prototype.hasOwnProperty.call(OPEN, d.cityOpen) && d.cityOpen !== 'adventure') {
      opening = false; Promise.resolve(run(d.cityOpen)).catch(function (x) { console.error('CITY_OPEN_FAILED', d.cityOpen, x); tell('failed'); });
    }
    /* 知識を届けた・投稿の窓を閉じた（knowledge.js から） */
    var k = kFrame(); if (k && e.source === k.contentWindow && e.origin === location.origin && d.cityKnowledge) {
      if (d.cityKnowledge === 'posted') { closed(); tell('posted', { title: String(d.title || '').slice(0, 80) }); }
      else if (d.cityKnowledge === 'closed' && html.classList.contains('city-panel')) closed();
    }
  });
  function seen(id) { var e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none'; }
  var t0 = Date.now(), timer = setInterval(function () {
    if (want === 'adventure' ? !html.classList.contains('ob-logo-hold') : !window._chesEntered || !(seen('mainApp') || seen('spDaoPage'))) { if (Date.now() - t0 > 60000) { clearInterval(timer); tell('failed'); } return; }
    clearInterval(timer); sessionStorage.removeItem('cityOpen');
    var logo = document.getElementById('logoScreen'); if (want !== 'adventure' && logo) logo.style.display = 'none';
    setTimeout(async function () { try { if (want === 'adventure') tell('adventure'); else await run(want); setTimeout(function () { opening = false; }, 1500); } catch (e) { opening = false; console.error('CITY_OPEN_FAILED', want, e); tell('failed'); } }, 300);
  }, 100);
})();
