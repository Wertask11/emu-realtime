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
