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
  var K = { line: 'emuOb.linkLine', google: 'emuOb.linkGoogle', email: 'emuOb.linkEmail', emailIntent: 'emuOb.linkEmailIntent', result: 'emuOb.linkResult' };
  var INTENT_TTL = 60 * 60 * 1000;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function uid() { return user() && user().uid || ''; }
  function remember(method, ok, error) { set(K.result, JSON.stringify({ uid: uid(), method: method, ok: !!ok, error: error || '', at: Date.now() })); }
  function intent(key) { try { return JSON.parse(get(key) || 'null'); } catch (_) { return null; } }
  function ownIntent(v) { return !!(v && v.uid === uid() && Date.now() - Number(v.at) >= 0 && Date.now() - Number(v.at) < INTENT_TTL); }
  function saveIntent(key, value) { var text = JSON.stringify(value); set(key, text); return get(key) === text; }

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
      var u = user(), owner = uid(); if (!u) return;
      var token = await u.getIdToken(true);
      if (uid() !== owner) return;
      await fetch(IDENTITY + '/me', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
      if (uid() === owner && typeof w.spPassportLoad === 'function') Promise.resolve(w.spPassportLoad(true)).catch(function () {});
    } catch (e) {}
  }
  function inUse(e) { var c = String((e && e.code) || ''); return /credential-already-in-use|email-already-in-use|account-exists-with-different-credential|provider-already-linked/.test(c); }

  var api = {
    /* いまの状態：guest（ゲストのまま）／linked（つないである or ふつうのログイン） */
    isGuest: isGuest,
    result: function () { var v = intent(K.result); return ownIntent(v) ? v : null; },
    clearResult: function () { del(K.result); },

    // Display evidence only. Authorization/rewards still use server checks.
    status: async function () {
      var u = user(), owner = uid(); if (!u || !owner) throw new Error('NOT_READY');
      var token = await u.getIdToken(); if (uid() !== owner) throw new Error('ACCOUNT_CHANGED');
      var r = await fetch(IDENTITY + '/me', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
      var v = await r.json(); if (uid() !== owner) throw new Error('ACCOUNT_CHANGED');
      if (!r.ok || !v.schoolParkId || (v.status && v.status !== 'active')) throw new Error('LINK_STATUS_UNAVAILABLE');
      var methods = { line: false, google: false, email: false, wallet: false };
      (v.links || []).forEach(function (l) { if (l.kind === 'wallet') methods.wallet = true; else if (l.kind === 'fb' && Object.prototype.hasOwnProperty.call(methods, l.provider)) methods[l.provider] = true; });
      // A Firebase UID can have both Google and email linked. Identity's legacy
      // login row contains one provider, so use the actual SDK provider list too.
      (user().providerData || []).forEach(function (p) { if (p.providerId === 'google.com') methods.google = true; if (p.providerId === 'password') methods.email = true; });
      return { ok: true, schoolParkId: v.schoolParkId, methods: methods };
    },

    /* Google：パソコンは小さな窓、スマホはページを移って戻る（どちらも同じ番号のまま） */
    google: async function (expectedUid) {
      if (expectedUid && expectedUid !== uid()) return { ok: false, error: 'STATE_MISMATCH' };
      var u = user(), owner = uid(); if (!u || !w.fbAuth || !w.fbAuth.linkWithPopup) return { ok: false, error: 'NOT_READY' };
      var provider = new w.fbAuth.GoogleAuthProvider();
      if (isMobile() && w.fbAuth.linkWithRedirect) { if (!saveIntent(K.google, { uid: uid(), at: Date.now() })) return { ok: false, error: 'STORAGE_UNAVAILABLE' }; await w.fbAuth.linkWithRedirect(u, provider); return { ok: false, error: 'REDIRECT' }; }
      try {
        await w.fbAuth.linkWithPopup(u, provider);
        if (uid() !== owner) return { ok: false, error: 'STATE_MISMATCH' };
        await refreshIdentity(); if (uid() !== owner) return { ok: false, error: 'STATE_MISMATCH' }; remember('google', true); return { ok: true };
      } catch (e) {
        if (uid() !== owner) return { ok: false, error: 'STATE_MISMATCH' };
        if (String(e && e.code || '') === 'auth/popup-blocked' && w.fbAuth.linkWithRedirect) { if (!saveIntent(K.google, { uid: uid(), at: Date.now() })) return { ok: false, error: 'STORAGE_UNAVAILABLE' }; await w.fbAuth.linkWithRedirect(u, provider); return { ok: false, error: 'REDIRECT' }; }
        if (/popup-closed|cancelled-popup/.test(String(e && e.code || ''))) return { ok: false, error: 'CANCELLED' };
        return { ok: false, error: inUse(e) ? 'IN_USE' : 'FAILED' };
      }
    },
    /* スマホの Google から戻ったとき（Firebase が読み込みのときにつなぎ終えている。失敗だけ拾う） */
    googleReturn: async function () {
      if (!get(K.google)) return null;
      var pending = intent(K.google); del(K.google);
      await authReady(15000);
      if (!ownIntent(pending)) { remember('google', false, 'STATE_MISMATCH'); return api.result(); }
      try { await w.fbAuth.getRedirectResult(w.auth); if (!ownIntent(pending)) throw new Error('ACCOUNT_CHANGED'); await refreshIdentity(); if (!ownIntent(pending)) return null; remember('google', hasGoogle(), hasGoogle() ? '' : 'FAILED'); }
      catch (e) { if (ownIntent(pending)) remember('google', false, inUse(e) ? 'IN_USE' : 'FAILED'); }
      return api.result();
    },

    /* メール：ログイン用のリンクを送る。届いたリンクを同じ端末で開くと、同じ番号のままメールがつながる */
    email: async function (address, expectedUid) {
      if (expectedUid && expectedUid !== uid()) return { ok: false, error: 'STATE_MISMATCH' };
      var a = String(address || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) return { ok: false, error: 'BAD_EMAIL' };
      if (!w.fbAuth || !w.fbAuth.sendSignInLinkToEmail) return { ok: false, error: 'NOT_READY' };
      if (!uid() || !w.crypto || !w.crypto.getRandomValues) return { ok: false, error: 'NOT_READY' };
      try {
        var bytes = new Uint8Array(16); w.crypto.getRandomValues(bytes);
        var nonce = Array.from(bytes).map(function (n) { return n.toString(16).padStart(2, '0'); }).join('');
        var request = { uid: uid(), email: a, nonce: nonce, at: Date.now() };
        if (!saveIntent(K.emailIntent, request)) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
        await w.fbAuth.sendSignInLinkToEmail(w.auth, a, { url: location.origin + '/?obLink=email&obLinkId=' + nonce, handleCodeInApp: true });
        if (uid() !== request.uid) return { ok: false, error: 'STATE_MISMATCH' };
        set(K.email, a); return { ok: true, sent: true };
      } catch (e) { return { ok: false, error: 'FAILED' }; }
    },
    /* Link to the initiating UID, including an already-signed-in LINE/Google
       account. Never fall back to sign-in, which would switch Passports. */
    emailReturn: async function (href, fallback) {
      var u = await authReady(12000);
      var pending = intent(K.emailIntent), nonce = '';
      try { var url = new URL(href); nonce = url.searchParams.get('obLinkId') || new URL(url.searchParams.get('continueUrl') || url.href).searchParams.get('obLinkId') || ''; } catch (_) {}
      if (!u || !ownIntent(pending) || pending.nonce !== nonce || !w.fbAuth.EmailAuthProvider) { remember('email', false, 'STATE_MISMATCH'); return; }
      try {
        var cred = w.fbAuth.EmailAuthProvider.credentialWithLink(pending.email, href);
        await w.fbAuth.linkWithCredential(u, cred);
        if (uid() !== pending.uid) return;
        del(K.email); del(K.emailIntent); await refreshIdentity(); if (uid() !== pending.uid) return; remember('email', true);
      } catch (e) { if (uid() === pending.uid) remember('email', false, inUse(e) ? 'IN_USE' : 'FAILED'); }
      try { history.replaceState({}, '', location.origin + '/'); } catch (e) {}
    },

    /* LINE：LINE へ行って確かめ、戻ったらサーバーがパスポートに足す（この端末はゲストのまま） */
    line: function (expectedUid) {
      if (expectedUid && expectedUid !== uid()) return { ok: false, error: 'STATE_MISMATCH' };
      if (!w.CHES || typeof w.CHES.startLine !== 'function' || !(w.CHES.config && w.CHES.config.lineChannelId)) return { ok: false, error: 'NOT_READY' };
      if (!saveIntent(K.line, { uid: uid(), at: Date.now() }) || !uid()) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
      w.CHES.startLine(); return { ok: false, error: 'REDIRECT' };
    },
    rejectLineReturn: function () { del(K.line); remember('line', false, 'STATE_MISMATCH'); },
    lineReturn: async function (code, redirectUri) {
      var pending = intent(K.line); del(K.line);
      var u = await authReady(15000);
      if (!u || !ownIntent(pending)) { remember('line', false, 'STATE_MISMATCH'); return; }
      try {
        var token = await u.getIdToken();
        if (uid() !== pending.uid) return;
        var r = await fetch(IDENTITY + '/link/line', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ code: code, redirectUri: redirectUri }) });
        var v = await r.json().catch(function () { return {}; });
        if (uid() !== pending.uid) return;
        if (r.ok && v.schoolParkId) { remember('line', true); if (typeof w.spPassportLoad === 'function') Promise.resolve(w.spPassportLoad(true)).catch(function () {}); }
        else remember('line', false, v.error === 'AUTH_LINKED_TO_OTHER' ? 'IN_USE' : 'FAILED');
      } catch (e) { if (uid() === pending.uid) remember('line', false, 'FAILED'); }
    },

    /* ウォレット：いまの「ウォレットを連携」（署名で確かめる。手数料なし） */
    wallet: async function (expectedUid) {
      if (expectedUid && expectedUid !== uid()) return { ok: false, error: 'STATE_MISMATCH' };
      if (!w.SPID || typeof w.SPID.linkWallet !== 'function') return { ok: false, error: 'NOT_READY' };
      var owner = uid();
      try { await w.SPID.linkWallet(); if (uid() !== owner) return { ok: false, error: 'STATE_MISMATCH' }; remember('wallet', true); if (typeof w.spPassportLoad === 'function') Promise.resolve(w.spPassportLoad(true)).catch(function () {}); return { ok: true }; }
      catch (e) {
        if (uid() !== owner) return { ok: false, error: 'STATE_MISMATCH' };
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
  ['lineReturn', 'emailReturn', 'googleReturn'].forEach(function (k) { var f = api[k]; api[k] = function () {
    var p = f.apply(api, arguments), observed = Promise.resolve(p).catch(function () {});
    api.pending = observed; api.returning = k;
    observed.finally(function () { if (api.pending === observed) api.returning = ''; });
    return p;
  }; });
  w.EmuObLink = api;
  /* スマホの Google から戻ったとき */
  if (get(K.google)) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { api.googleReturn(); }); else api.googleReturn(); }
})();
