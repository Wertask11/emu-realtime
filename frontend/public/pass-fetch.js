/* 2026-12-29: パスの無い人をサーバーが断るようになったあと（SCHOOLPARK_PASS_ONLY_FROM の日時から）だけ働く。
   今の画面には、ログイン情報を付けずに読む所（ランキング・名前・分類など）が残っている。サーバーが「パスが必要」と断ったときだけ、
   ログイン中の人の情報を付けて、同じ読み込みを 1 回やり直す。断られない間は、何も変えない。 */
(function () {
  'use strict';
  if (window.__passFetch) return; window.__passFetch = true;
  var plain = window.fetch, needed = false, HOSTS = [location.origin, 'https://emu-realtime.onrender.com'];
  function ours(url) { try { var u = new URL(url, location.href); return HOSTS.indexOf(u.origin) >= 0 && /^\/(?:api|upload)(?:\/|$)/.test(u.pathname); } catch (e) { return false; } }
  function user() {   // 枠の中の画面は、外側の Emu のログインを使う（同じサイトのときだけ読める）
    for (var w = window, i = 0; i < 4; i++) { try { if (w.auth && w.auth.currentUser && !w.auth.currentUser.isAnonymous) return w.auth.currentUser; if (w === w.parent) return null; w = w.parent; void w.location.href; } catch (e) { return null; } }
    return null;
  }
  async function again(input, init) {
    var u = user(); if (!u) return null;
    var h = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined)); h.set('Authorization', 'Bearer ' + await u.getIdToken());
    return plain.call(window, input, Object.assign({}, init, { headers: h }));
  }
  window.fetch = async function (input, init) {
    var request = input instanceof Request, url = request ? input.url : String(input);
    if (!ours(url) || new Headers((init && init.headers) || (request ? input.headers : undefined)).has('Authorization')) return plain.apply(window, arguments);
    var spare = request ? input.clone() : input;
    if (needed) { var first = await again(input, init).catch(function (e) { if (e && e.name === 'AbortError') throw e; return null; }); if (first) return first; input = spare; if (request) spare = input.clone(); }
    var r = await plain.call(window, input, init); if (r.status !== 403) return r;
    var v = await r.clone().json().catch(function () { return {}; }); if (v.error !== 'PASS_REQUIRED') return r;
    var second = await again(spare, init).catch(function () { return null; }); if (second && second.status !== 403) needed = true;
    return second || r;
  };
})();
