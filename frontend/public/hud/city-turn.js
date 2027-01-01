/* City はいつも横画面（2026-12-31 創業者指示「縦では使って欲しくない」「ゲームみたいに自動で横に」）。スマホとタブレットだけ。パソコンは何も変えない。
   /city を開くと、外側の画面がもう一つの /city を枠に入れて置く。本体が縦の間は、枠ごと 90 度まわす。枠の中は、いつも横長の画面として動く（指の位置もブラウザが直す）。
   Android は、最初に画面にさわったときに全画面にして、本体も横に固定する（ブラウザの決まりで、開いただけではできない）。iPhone は枠をまわすだけ */
window.SPCityTurn = (function () {
  'use strict';
  var d = document, outer = null, so = window.screen && screen.orientation;
  try { outer = parent !== window && parent.SPCityTurn && parent.SPCityTurn.outer ? parent.SPCityTurn : null; } catch (e) { outer = null; }

  if (outer) {   /* 枠の中（本物の City）: さわったことを外へ伝える。3D の街は、さらに中の枠にある */
    var tell = function () { outer.tap(); };
    var hear = function (doc) { try { if (doc.__turn) return; doc.__turn = 1; doc.addEventListener('touchend', tell, true); doc.addEventListener('click', tell, true); } catch (e) { } };
    var join = function (f) { if (f.__turn) return; f.__turn = 1; var go = function () { try { if (f.contentDocument) hear(f.contentDocument); } catch (e) { } }; f.addEventListener('load', go); go(); };
    hear(d); new MutationObserver(function () { Array.prototype.forEach.call(d.querySelectorAll('iframe'), join); }).observe(d.documentElement, { childList: true, subtree: true });
    /* 入口などへ移るリンクは、まわした枠の中ではなく、画面全体で開く */
    d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a && !a.target) a.target = '_top'; }, true);
    return { full: outer.full };
  }

  var phone = matchMedia('(hover: none) and (pointer: coarse)').matches || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
  if (!phone || parent !== window) return null;

  /* 入口（/entry/）では、まだ何もしない。ロゴを押したときに全画面にしておき（full1）、メイン画面へ進むときは、ページを移らずにここへ枠を置く（mount）。ページを移ると、ブラウザが全画面をやめてしまうため（2027-01-01 創業者「このブラウザ特有のやつ隠せない？」） */
  if (/^\/entry\//.test(location.pathname)) return {
    full1: function () { var e = d.documentElement; if (e.requestFullscreen && !d.fullscreenElement) e.requestFullscreen({ navigationUI: 'hide' }).catch(function () { }); },
    back: function () { if (d.fullscreenElement) d.exitFullscreen().catch(function () { }); },
    mount: function () {
      if (!d.fullscreenElement) return false; if (window.SPSoundNote) window.SPSoundNote.bgm(false);
      var c = d.createElement('link'); c.rel = 'stylesheet'; c.href = '/city-shell.css'; d.head.appendChild(c); d.body.removeAttribute('class'); d.body.removeAttribute('style'); d.title = 'SchoolPark'; history.replaceState(null, '', '/city'); addEventListener('popstate', function () { location.reload(); });
      window.SPCityTurn = run(); window.SPCityTurn.tap(); return true;
    }
  };
  window.stop();   /* 外側では City を動かさない。このあとのスクリプトは読まない（city-shell.js も outer を見て止まる） */
  return run();
  function run() {
  var tall = matchMedia('(orientation: portrait)'), canLock = !!(so && so.lock && d.documentElement.requestFullscreen), done = !canLock, busy = false, tries = 0, f;
  /* 文字を打つ間は画面の高さが縮むので、本体の向きが分かるときはそちらで見る */
  function turn() { d.documentElement.classList.toggle('city-tall', so && so.type ? /^portrait/.test(so.type) : tall.matches); }
  function soon() { turn(); setTimeout(turn, 350); }
  function wide() {
    return Promise.resolve(d.fullscreenElement || d.documentElement.requestFullscreen({ navigationUI: 'hide' }))
      .then(function () { return so.lock('landscape').catch(function () { }); });   /* 固定できない端末でも、枠はまわっている */
  }
  function tap() {   /* 自分から全画面をやめた人を、もう一度全画面にはしない */
    if (done || busy) return; busy = true;
    wide().then(function () { done = true; }, function () { if (++tries >= 4) done = true; }).then(function () { busy = false; });
  }
  function full() { done = true; if (d.fullscreenElement) d.exitFullscreen(); else if (canLock) wide().catch(function () { }); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(function () { }); }
  d.documentElement.classList.add('city-outer'); turn();
  if (so && so.addEventListener) so.addEventListener('change', soon);
  if (tall.addEventListener) tall.addEventListener('change', soon);
  addEventListener('resize', soon); addEventListener('pageshow', soon);
  setTimeout(function () {
    d.body.textContent = ''; f = d.createElement('iframe'); f.id = 'city-wide'; f.title = 'SchoolParkCity'; f.allow = 'fullscreen; clipboard-write; autoplay';
    /* 読み込みが途中で止まったとき・ブラウザの「アクセスできません」になったときは、暗い画面のままにせず、押せるボタンを出す（2026-12-31 創業者のスマホ） */
    var late = 0, again = null;
    var stuck = function () { if (again) return; again = d.createElement('div'); again.id = 'city-again'; again.setAttribute('role', 'alert'); again.innerHTML = '<p>つながりにくいようです。電波を確かめて、もう一度お試しください。</p><button type="button">もう一度読み込む</button>'; again.lastChild.onclick = load; d.body.appendChild(again); };
    var load = function () { if (again) { again.remove(); again = null; } clearTimeout(late); late = setTimeout(stuck, 30000); f.src = '/city'; };
    f.addEventListener('load', function () {
      clearTimeout(late);
      try { var l = f.contentWindow.location; if (l.href === 'about:blank') return; if (l.origin === location.origin && l.pathname.replace(/\/$/, '') !== '/city') return location.replace(l.href); if (again) { again.remove(); again = null; } f.contentWindow.focus(); } catch (e) { stuck(); }
    });
    d.body.appendChild(f); load();
  }, 0);
  return { outer: true, tap: tap, full: full };
  }
})();
