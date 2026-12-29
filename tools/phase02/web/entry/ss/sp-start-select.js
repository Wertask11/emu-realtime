/* sp-start-select.js — 新SchoolPark スタート選択画面（はじめから・つづきから）
   使い方（詳しくは docs/01_emu_connection.md）
     <link rel="stylesheet" href="/sp-start-select/sp-start-select.css">
     <script src="/sp-start-select/sp-start-select.js" defer></script>
     SPStartSelect.config({ onStart, onContinue, onBack });   // 行き先をつなぐ
     SPStartSelect.open();                  // 本がひらき切ったところで呼ぶ（文字がにじんで出る）
     SPStartSelect.open({ instant:true });  // 紹介・ログインから「もどる」で戻るとき（演出なし）
   画面の要素は最初の open() で1回だけ作る。既存の画面・ID・クラスには触れない（すべて ss- / #spStartSelect）。
   絵の場所は window.EHON_ASSETS（既定 '/ehon/'）。Emu の frontend/public/ehon/ に同じファイルがある。 */
(function () {
  'use strict';
  var A = window.EHON_ASSETS || '/ehon/';
  var FRIENDS = ['amagaeru','onsen','rabbit','gamer','batter','devil','gentleman','hero','vampire','plain','hunter','winter','ninja','chef','pirate','king','astronaut','cowboy','golden','skeleton'];
  var cfg = {
    onStart: null,      // 「はじめから」：SchoolPark 紹介へ（第二工程 画面02）。未設定なら 'spstartselect:choose' を出すだけ
    onContinue: null,   // 「つづきから」：既存ログイン（#walletScreen）。未設定なら #walletScreen を出す
    onBack: null,       // 「タイトルにもどる」：未設定なら #logoScreen を出す
    friend: 'pirate',   // 「つづきから」の頁の仲間。'random' で20体からその日のうちは同じ1体
    sky: null           // 'night'|'morning'|'day'。null なら html[data-sp-time]（Emu 本体が付ける）に従う
  };
  var root = null, busy = false, lastFocus = null, keyboard = false;
  document.addEventListener('keydown', function () { keyboard = true; }, true);
  document.addEventListener('pointerdown', function () { keyboard = false; }, true);

  function reduced() {
    return (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.classList.contains('ehon-still');
  }
  function friendName() {
    if (cfg.friend !== 'random') return cfg.friend || 'pirate';
    var k = 'spStartFriend', v = null;
    try { v = sessionStorage.getItem(k); } catch (e) {}
    if (!v || FRIENDS.indexOf(v) < 0) { v = FRIENDS[Math.floor(Math.random() * FRIENDS.length)]; try { sessionStorage.setItem(k, v); } catch (e) {} }
    return v;
  }
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    for (var k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }
  function build() {
    if (root) return root;
    root = el('div', { id: 'spStartSelect', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ssTitle' });
    var paper = "background-image:url('" + A + "common/paper-tile.webp')";
    var deco = function (f, s) { return '<img class="ss-deco" alt="" aria-hidden="true" src="' + A + 'common/' + f + '.webp" style="' + s + '">'; };
    root.innerHTML =
      deco('deco-star', 'left:7%;top:12%;width:34px;opacity:.9') + deco('deco-star', 'left:18%;top:30%;width:22px;opacity:.8') +
      deco('deco-star', 'right:9%;top:16%;width:30px;opacity:.9') + deco('deco-star', 'right:20%;top:8%;width:20px;opacity:.7') +
      deco('deco-cloud', 'left:4%;bottom:14%;width:72px;opacity:.85') + deco('deco-cloud', 'right:5%;bottom:22%;width:60px;opacity:.85') +
      '<div class="ss-stage">' +
        '<div class="ss-head"><div class="ss-kicker" aria-hidden="true">SCHOOL PARK</div>' +
        '<h1 class="ss-title" id="ssTitle">どちらの頁から、<br class="ss-br">はじめますか？</h1></div>' +
        '<div class="ss-book" role="group" aria-label="はじめから、または、つづきから">' +
          '<button type="button" class="ss-page ss-page--start" data-ss-choice="start" style="' + paper + '" ' +
            'aria-label="はじめから。はじめてSchoolParkを使う方。SchoolParkの紹介と公式パスへ進みます">' +
            '<span class="ss-who">はじめての方</span>' +
            '<span class="ss-name">はじめから</span>' +
            '<span class="ss-line">まだ白い頁から、あなたの物語を書きはじめよう。</span>' +
            '<span class="ss-fill"></span>' +
            '<span class="ss-foot"><span class="ss-cta ss-cta--shu">頁をめくる →</span>' +
              '<span class="ss-pics"><img class="ss-pic-s" alt="" src="' + A + 'text/pop-blue-map.webp"><img class="ss-pic-l" alt="" src="' + A + 'common/reizo-wave.webp"></span></span>' +
            '<span class="ss-dest">SchoolPark のしょうかい → 公式パス</span>' +
          '</button>' +
          '<button type="button" class="ss-page ss-page--cont" data-ss-choice="cont" style="' + paper + '" ' +
            'aria-label="つづきから。Emu forSを使ったことがある方、2回目からの方。ログイン画面へ進みます">' +
            '<span class="ss-ribbon" aria-hidden="true"></span>' +
            '<span class="ss-who">Emu forS を使ったことがある方・2回目からの方</span>' +
            '<span class="ss-name">つづきから</span>' +
            '<span class="ss-line">しおりをはさんだ頁から、冒険をつづけよう。</span>' +
            '<span class="ss-fill"></span>' +
            '<span class="ss-foot"><span class="ss-cta ss-cta--paper">しおりをひらく →</span>' +
              '<span class="ss-pics"><img class="ss-pic-s" alt="" src="' + A + 'text/pop-net-key.webp"><img class="ss-pic-l ss-friend" alt="" src="' + A + 'friends/friend-' + friendName() + '.webp"></span></span>' +
            '<span class="ss-dest">ログイン画面へ</span>' +
          '</button>' +
          '<span class="ss-gutter" aria-hidden="true"></span>' +
        '</div>' +
        '<button type="button" class="ss-back" data-ss-choice="back">タイトルにもどる</button>' +
      '</div>' +
      '<div class="ss-veil" aria-hidden="true" style="' + paper + '"></div>' +
      '<p class="ss-sr" aria-live="polite" id="ssLive"></p>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ss-choice]');
      if (b) choose(b.getAttribute('data-ss-choice'));
    });
    root.addEventListener('keydown', function (e) {
      var pages = root.querySelectorAll('.ss-page');
      var i = Array.prototype.indexOf.call(pages, document.activeElement);
      var k = e.key;
      if (i < 0) { if (/^Arrow/.test(k)) { pages[0].focus(); e.preventDefault(); } return; }
      if (k === 'ArrowRight' || k === 'ArrowDown') { pages[(i + 1) % 2].focus(); e.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'ArrowUp') { pages[(i + 1) % 2].focus(); e.preventDefault(); }
    });
    return root;
  }
  function setSky() {
    if (cfg.sky) root.setAttribute('data-sky', cfg.sky); else root.removeAttribute('data-sky');
  }
  function emit(choice) {
    try { window.dispatchEvent(new CustomEvent('spstartselect:choose', { detail: { choice: choice } })); } catch (e) {}
  }
  function show(id, display) { var n = document.getElementById(id); if (n) n.style.display = display; return !!n; }

  function finish(choice) {
    close();
    busy = false;
    if (choice === 'start') {
      if (typeof cfg.onStart === 'function') cfg.onStart();
      else console.warn('[SPStartSelect] onStart が未設定です。SchoolPark 紹介画面へつないでください（docs/01_emu_connection.md）');
    } else if (choice === 'cont') {
      if (typeof cfg.onContinue === 'function') cfg.onContinue(); else show('walletScreen', 'flex');
    } else if (choice === 'back') {
      if (typeof cfg.onBack === 'function') cfg.onBack(); else show('logoScreen', '');
    }
  }
  function choose(choice) {
    if (busy || !root) return;
    busy = true;
    root.querySelectorAll('.ss-page,.ss-back').forEach(function (b) { b.setAttribute('aria-disabled', 'true'); });
    emit(choice);
    var live = document.getElementById('ssLive');
    if (choice === 'back') { finish('back'); return; }
    if (live) live.textContent = choice === 'start' ? '頁をめくります。SchoolParkの紹介へ進みます。' : 'しおりをひらきます。ログイン画面へ進みます。';
    if (reduced()) {                         // 0.2 秒で切り替え
      root.classList.add('ss-leave');
      setTimeout(function () { finish(choice); }, 200);
      return;
    }
    if (choice === 'start') {                // 頁がめくれる 0.7 秒 → 紙の色で 0.3 秒
      root.classList.add('ss-go-start');
      setTimeout(function () { root.classList.add('ss-leave'); }, 700);
      setTimeout(function () { finish('start'); }, 1000);
    } else {                                 // しおりが下りる 0.5 秒 → 0.4 秒
      root.classList.add('ss-go-cont');
      setTimeout(function () { root.classList.add('ss-leave'); }, 500);
      setTimeout(function () { finish('cont'); }, 900);
    }
  }
  function open(opts) {
    opts = opts || {};
    build(); setSky();
    busy = false;
    root.classList.remove('ss-go-start', 'ss-go-cont', 'ss-leave', 'ss-enter');
    root.classList.toggle('ss-still', reduced());
    root.querySelectorAll('[aria-disabled]').forEach(function (b) { b.removeAttribute('aria-disabled'); });
    var live = document.getElementById('ssLive'); if (live) live.textContent = '';
    if (!opts.instant && !reduced()) { void root.offsetWidth; root.classList.add('ss-enter'); }
    lastFocus = document.activeElement;
    root.classList.add('ss-open');
    var first = root.querySelector('.ss-page--' + (opts.focus === 'cont' ? 'cont' : 'start'));
    /* キーボードで来たとき・もどってきたときだけ頁にフォーカス（読み上げは dialog の見出しから） */
    if (keyboard || opts.focus) setTimeout(function () { if (first) first.focus({ preventScroll: true }); }, opts.instant ? 0 : 160);
    else root.setAttribute('tabindex', '-1'), setTimeout(function () { root.focus({ preventScroll: true }); }, 0);
  }
  function close() {
    if (!root) return;
    root.classList.remove('ss-open', 'ss-enter');
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.blur(); } catch (e) {} }
  }
  window.SPStartSelect = {
    config: function (o) { for (var k in o) if (Object.prototype.hasOwnProperty.call(cfg, k)) cfg[k] = o[k]; return cfg; },
    open: open,
    close: close,
    isOpen: function () { return !!(root && root.classList.contains('ss-open')); }
  };
})();
