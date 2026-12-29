/* 確認専用の公開入口（tools/phase02/demo-preview.cjs）だけで読み込む。本番・3443 では読み込まない。
   パスキーの代わりのテスト用の本人確認: このブラウザの中で P-256 の鍵を作り、WebAuthn と同じ形で署名する。
   サーバー側の確かめ（署名・チャレンジ・アドレス・回数）は本物のパスキーと同じ。AI のブラウザなど、パスキーを使えない環境でも通して確認するため。
   PRF（パスポートのウォレットの鍵を守る値）も、この鍵ごとの秘密から同じ形で返す。 */
(function () {
  'use strict';
  if (!window.crypto || !crypto.subtle) return;
  var enc = new TextEncoder(), KEY = 'sp-demo-authn-v1';
  var b64u = function (b) { var s = '', a = new Uint8Array(b); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var unb64u = function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
  var bytes = function (x) { return x instanceof Uint8Array ? x : new Uint8Array(x instanceof ArrayBuffer ? x : x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)); };
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  var save = function (a) { localStorage.setItem(KEY, JSON.stringify(a)); };
  var cat = function () { var n = 0, i, parts = Array.prototype.map.call(arguments, function (p) { return bytes(Array.isArray(p) ? new Uint8Array(p) : p); }); parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), k = 0; for (i = 0; i < parts.length; i++) { o.set(parts[i], k); k += parts[i].length; } return o; };
  var u32 = function (n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; };
  var sha = async function (b) { return new Uint8Array(await crypto.subtle.digest('SHA-256', b)); };
  function cbor(v) {
    var out = [];
    function head(m, n) { if (n < 24) out.push(m << 5 | n); else if (n < 256) out.push(m << 5 | 24, n); else if (n < 65536) out.push(m << 5 | 25, n >> 8, n & 255); else out.push(m << 5 | 26, n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255); }
    function w(x) {
      if (typeof x === 'number') { if (x >= 0) head(0, x); else head(1, -1 - x); }
      else if (typeof x === 'string') { var b = enc.encode(x); head(3, b.length); for (var i = 0; i < b.length; i++) out.push(b[i]); }
      else if (x instanceof Uint8Array) { head(2, x.length); for (var j = 0; j < x.length; j++) out.push(x[j]); }
      else if (x instanceof Map) { head(5, x.size); x.forEach(function (val, k) { w(k); w(val); }); }
    }
    w(v); return new Uint8Array(out);
  }
  function der(raw) {   // WebCrypto の r||s を ASN.1 DER に
    function int(b) { var i = 0; while (i < b.length - 1 && b[i] === 0) i++; b = b.slice(i); return b[0] & 0x80 ? cat([0], b) : b; }
    var r = int(raw.slice(0, 32)), s = int(raw.slice(32));
    return cat([0x30, r.length + s.length + 4, 0x02, r.length], r, [0x02, s.length], s);
  }
  async function prf(c, ext) {
    var first = ext && ext.prf && ext.prf.eval && ext.prf.eval.first; if (!first) return {};
    var k = await crypto.subtle.importKey('raw', unb64u(c.prf), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return { prf: { enabled: true, results: { first: await crypto.subtle.sign('HMAC', k, bytes(first)) } } };
  }
  function cred(id, response, ext) {
    return { id: b64u(id), rawId: id.buffer, type: 'public-key', authenticatorAttachment: 'platform', response: response, getClientExtensionResults: function () { return ext; } };
  }
  async function create(p) {
    var rp = (p.rp && p.rp.id) || location.hostname;
    var kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    var raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)), spki = await crypto.subtle.exportKey('spki', kp.publicKey);
    var id = crypto.getRandomValues(new Uint8Array(16));
    var cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, raw.slice(1, 33)], [-3, raw.slice(33)]]));
    var auth = cat(await sha(enc.encode(rp)), [0x45], u32(0), new Uint8Array(16), [0, 16], id, cose);
    var att = cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', auth]]));
    var cd = enc.encode(JSON.stringify({ type: 'webauthn.create', challenge: b64u(bytes(p.challenge)), origin: location.origin, crossOrigin: false }));
    var c = { id: b64u(id), rp: rp, jwk: await crypto.subtle.exportKey('jwk', kp.privateKey), user: b64u(bytes(p.user.id)), count: 0, prf: b64u(crypto.getRandomValues(new Uint8Array(32))) };
    var list = load().filter(function (x) { return !(x.rp === rp && x.user === c.user); }); list.push(c); save(list);
    var ext = p.extensions && p.extensions.prf ? { prf: { enabled: true } } : {};
    return cred(id, { clientDataJSON: cd.buffer, attestationObject: att.buffer, getTransports: function () { return ['internal']; }, getAuthenticatorData: function () { return auth.buffer; },
      getPublicKey: function () { return spki; }, getPublicKeyAlgorithm: function () { return -7; } }, ext);
  }
  async function get(p) {
    var rp = p.rpId || location.hostname, allow = (p.allowCredentials || []).map(function (a) { return b64u(bytes(a.id)); });
    var list = load(), c = list.filter(function (x) { return x.rp === rp && (!allow.length || allow.indexOf(x.id) >= 0); }).pop();
    if (!c) throw new DOMException('この確認用サイトで作ったテスト用の本人確認が、このブラウザにありません。', 'NotAllowedError');
    c.count++; save(list);
    var auth = cat(await sha(enc.encode(rp)), [0x05], u32(c.count));
    var cd = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: b64u(bytes(p.challenge)), origin: location.origin, crossOrigin: false }));
    var key = await crypto.subtle.importKey('jwk', c.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    var sig = der(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, cat(auth, await sha(cd)))));
    return cred(unb64u(c.id), { clientDataJSON: cd.buffer, authenticatorData: auth.buffer, signature: sig.buffer, userHandle: unb64u(c.user).buffer }, await prf(c, p.extensions));
  }
  /* ブラウザ本物のパスキーは一切呼ばない。AI のブラウザは navigator.credentials を差し替えられない（または自分の物に置き直す）ことがあるので、
     画面が使うライブラリ（SimpleWebAuthnBrowser）の 2 つの関数を、このテスト用の本人確認に直接つなぎ替える（2026-12-24 Muse の NotAllowedError） */
  var ids = function (a) { return (a || []).map(function (c) { return { id: unb64u(c.id), type: 'public-key' }; }); };
  var bin = function (v) { return typeof v === 'string' ? unb64u(v) : v; };
  function json(c) {
    var r = c.response, o = { clientDataJSON: b64u(r.clientDataJSON) };
    if (r.attestationObject) { o.attestationObject = b64u(r.attestationObject); o.transports = ['internal']; }
    else { o.authenticatorData = b64u(r.authenticatorData); o.signature = b64u(r.signature); o.userHandle = b64u(r.userHandle); }
    return { id: c.id, rawId: c.id, type: c.type, authenticatorAttachment: c.authenticatorAttachment, response: o, clientExtensionResults: c.getClientExtensionResults() };
  }
  window.SP_DEMO_WEBAUTHN = {
    browserSupportsWebAuthn: function () { return true; },
    browserSupportsWebAuthnAutofill: function () { return Promise.resolve(false); },
    platformAuthenticatorIsAvailable: function () { return Promise.resolve(true); },
    startRegistration: async function (x) { var o = x.optionsJSON; return json(await create(Object.assign({}, o, { challenge: bin(o.challenge), user: Object.assign({}, o.user, { id: bin(o.user.id) }) }))); },
    startAuthentication: async function (x) { var o = x.optionsJSON; return json(await get(Object.assign({}, o, { challenge: bin(o.challenge), allowCredentials: ids(o.allowCredentials) }))); }
  };
  window.SP_DEMO_AUTHN = true;
})();
