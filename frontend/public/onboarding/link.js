/* はじめての冒険：ゲストのパスポートを「失くさないように」つなぐ（12/1 夜 オーナー）。
   冒険のはじめに、LINE・Google を使わずにその場で SchoolPark パスポート（ゲスト）を作る。
   さいごに、LINE・Google・メール・ウォレットのどれかをパスポートにつなぐ。

   - Google・メール：Firebase の「つなぐ」（link）で、同じ番号（同じ uid）のまま格上げする。投稿・EMUER・名前は全部そのまま。
   - LINE：LINE で確かめて、サーバー（/api/identity/link/line）がパスポートに LINE を足す。この端末はゲストのまま。
   - ウォレット：いまの「ウォレットを連携」（SPID.linkWallet：署名で確かめる）をそのまま使う。
   どれも、すでに別のパスポートで使われているものは付け替えない（断って、ほかの方法を選んでもらう）。
   結果は localStorage の emuOb.linkResult に残す（LINE・メール・スマホの Google はページを移るため）。 */
(function () {
  'use strict';
  if (window.EmuObLink) return;
  var w = window, d = document;
  var IDENTITY = 'https://emu-realtime.onrender.com/api/identity';
  var K = { line: 'emuOb.linkLine', google: 'emuOb.linkGoogle', email: 'emuOb.linkEmail', result: 'emuOb.linkResult' };
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function remember(method, ok, error) { set(K.result, JSON.stringify({ method: method, ok: !!ok, error: error || '', at: Date.now() })); }

  function authReady(ms) {
    return new Promise(function (resolve) {
      var t0 = Date.now();
      (function poll() {
        var u = w.auth && w.auth.currentUser;
        if (u) return resolve(u);
        if (Date.now() - t0 > (ms || 15000)) return resolve(null);
        setTimeout(poll, 250);
      })();
    });
  }
  function user() { return w.auth && w.auth.currentUser; }
  function isGuest() { var u = user(); return !!(u && u.isAnonymous); }
  function isMobile() { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''); }
  async function refreshIdentity() {
    /* 新しいトークン（つないだ入り方が入ったもの）で、パスポートの「入り方」を読み直す */
    try {
      var u = user(); if (!u) return;
      var token = await u.getIdToken(true);
      await fetch(IDENTITY + '/me', { headers: { Authorization: 'Bearer ' + token } });
      if (typeof w.spPassportLoad === 'function') await w.spPassportLoad(true);
    } catch (e) {}
  }
  function inUse(e) { var c = String((e && e.code) || ''); return /credential-already-in-use|email-already-in-use|account-exists-with-different-credential|provider-already-linked/.test(c); }

  var api = {
    /* いまの状態：guest（ゲストのまま）／linked（つないである or ふつうのログイン） */
    isGuest: isGuest,
    result: function () { try { return JSON.parse(get(K.result) || 'null'); } catch (e) { return null; } },
    clearResult: function () { del(K.result); },

    /* Google：パソコンは小さな窓、スマホはページを移って戻る（どちらも同じ番号のまま） */
    google: async function () {
      var u = user(); if (!u || !w.fbAuth || !w.fbAuth.linkWithPopup) return { ok: false, error: 'NOT_READY' };
      var provider = new w.fbAuth.GoogleAuthProvider();
      if (isMobile() && w.fbAuth.linkWithRedirect) { set(K.google, '1'); await w.fbAuth.linkWithRedirect(u, provider); return { ok: false, error: 'REDIRECT' }; }
      try {
        await w.fbAuth.linkWithPopup(u, provider);
        await refreshIdentity(); remember('google', true); return { ok: true };
      } catch (e) {
        if (String(e && e.code || '') === 'auth/popup-blocked' && w.fbAuth.linkWithRedirect) { set(K.google, '1'); await w.fbAuth.linkWithRedirect(u, provider); return { ok: false, error: 'REDIRECT' }; }
        if (/popup-closed|cancelled-popup/.test(String(e && e.code || ''))) return { ok: false, error: 'CANCELLED' };
        return { ok: false, error: inUse(e) ? 'IN_USE' : 'FAILED' };
      }
    },
    /* スマホの Google から戻ったとき（Firebase が読み込みのときにつなぎ終えている。失敗だけ拾う） */
    googleReturn: async function () {
      if (!get(K.google)) return null;
      del(K.google);
      await authReady(15000);
      try { await w.fbAuth.getRedirectResult(w.auth); await refreshIdentity(); remember('google', !isGuest() || hasGoogle(), isGuest() && !hasGoogle() ? 'FAILED' : ''); }
      catch (e) { remember('google', false, inUse(e) ? 'IN_USE' : 'FAILED'); }
      return api.result();
    },

    /* メール：ログイン用のリンクを送る。届いたリンクを同じ端末で開くと、同じ番号のままメールがつながる */
    email: async function (address) {
      var a = String(address || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) return { ok: false, error: 'BAD_EMAIL' };
      if (!w.fbAuth || !w.fbAuth.sendSignInLinkToEmail) return { ok: false, error: 'NOT_READY' };
      try {
        await w.fbAuth.sendSignInLinkToEmail(w.auth, a, { url: location.origin + '/?obLink=email', handleCodeInApp: true });
        set(K.email, a); return { ok: true, sent: true };
      } catch (e) { return { ok: false, error: 'FAILED' }; }
    },
    /* メールのリンクで戻ってきた（index.html の起動から呼ばれる）。この端末のゲストでなければ、ふつうのメールログイン（fallback）へ */
    emailReturn: async function (href, fallback) {
      var u = await authReady(12000);
      if (!u || !u.isAnonymous || !w.fbAuth.EmailAuthProvider) { if (fallback) fallback(); return; }
      var a = get(K.email) || w.prompt('確認のため、さっき入れたメールアドレスを入れてください') || '';
      try {
        var cred = w.fbAuth.EmailAuthProvider.credentialWithLink(a, href);
        await w.fbAuth.linkWithCredential(u, cred);
        del(K.email); await refreshIdentity(); remember('email', true);
      } catch (e) { remember('email', false, inUse(e) ? 'IN_USE' : 'FAILED'); }
      try { history.replaceState({}, '', location.origin + '/'); } catch (e) {}
    },

    /* LINE：LINE へ行って確かめ、戻ったらサーバーがパスポートに足す（この端末はゲストのまま） */
    line: function () {
      if (!w.CHES || typeof w.CHES.startLine !== 'function' || !(w.CHES.config && w.CHES.config.lineChannelId)) return { ok: false, error: 'NOT_READY' };
      set(K.line, '1'); w.CHES.startLine(); return { ok: false, error: 'REDIRECT' };
    },
    rejectLineReturn: function () { del(K.line); remember('line', false, 'STATE_MISMATCH'); },
    lineReturn: async function (code, redirectUri) {
      del(K.line);
      var u = await authReady(15000);
      if (!u) { remember('line', false, 'FAILED'); return; }
      try {
        var token = await u.getIdToken();
        var r = await fetch(IDENTITY + '/link/line', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ code: code, redirectUri: redirectUri }) });
        var v = await r.json().catch(function () { return {}; });
        if (r.ok && v.schoolParkId) { remember('line', true); if (typeof w.spPassportLoad === 'function') w.spPassportLoad(true); }
        else remember('line', false, v.error === 'AUTH_LINKED_TO_OTHER' ? 'IN_USE' : 'FAILED');
      } catch (e) { remember('line', false, 'FAILED'); }
    },

    /* ウォレット：いまの「ウォレットを連携」（署名で確かめる。手数料なし） */
    wallet: async function () {
      if (!w.SPID || typeof w.SPID.linkWallet !== 'function') return { ok: false, error: 'NOT_READY' };
      try { await w.SPID.linkWallet(); remember('wallet', true); if (typeof w.spPassportLoad === 'function') w.spPassportLoad(true); return { ok: true }; }
      catch (e) {
        /* 12/1 夜 オーナー「入れん」：前は "already" を含むだけで「別のパスポートで使われている」にしていた。
           MetaMask の「確認待ちの画面がある」（-32002 Already processing）までそう見えてしまうので、分けて言う。どのウォレットかも見せる */
        var m = String((e && e.message) || ''), c = e && e.code, addr = '';
        try { var acc = w.ethereum && await w.ethereum.request({ method: 'eth_accounts' }); addr = acc && acc[0] ? String(acc[0]) : ''; } catch (x) {}
        if (c === 4001 || /4001|User (denied|rejected)|rejected the request/i.test(m)) return { ok: false, error: 'CANCELLED' };
        if (c === -32002 || /already (processing|pending)|-32002/i.test(m)) return { ok: false, error: 'WALLET_PENDING' };
        if (/見つかりません|選べません/.test(m)) return { ok: false, error: 'NO_WALLET' };
        if (/WALLET_LINKED_TO_OTHER|別の SchoolPark ID/.test(m)) return { ok: false, error: 'IN_USE', address: addr };
        return { ok: false, error: 'FAILED', detail: m.slice(0, 80) };
      }
    }
  };
  function hasGoogle() { var u = user(); return !!(u && (u.providerData || []).some(function (p) { return p && p.providerId === 'google.com'; })); }

  /* ページを移って戻ってきたときの続き（LINE・メール・スマホの Google）が終わるまで、冒険のさいごを待たせる */
  ['lineReturn', 'emailReturn', 'googleReturn'].forEach(function (k) { var f = api[k]; api[k] = function () { var p = f.apply(api, arguments); api.pending = Promise.resolve(p).catch(function () {}); return p; }; });
  w.EmuObLink = api;
  /* スマホの Google から戻ったとき */
  if (get(K.google)) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { api.googleReturn(); }); else api.googleReturn(); }
})();
