/* SchoolParkパスポートの内蔵ウォレット（確認用の環境だけ。第二工程の採用条件: 本人だけが署名・自分で復旧と持ち出し・運営は鍵を持たない）。
   鍵はこのブラウザの中で作り、パスキー（使えない端末では合言葉）で暗号化して、このブラウザにだけ置く。
   サーバーへ送るのはアドレスと「このアドレスを紐付ける」署名だけ。送金・承認の機能は持たない。 */
(function (SP) {
  'use strict';
  var enc = new TextEncoder(), W = SP.inner = {}, lib;
  var SALT = enc.encode('SchoolPark-inner-wallet-prf-v1--');   // 32 バイト
  W.ethers = function () { return lib || (lib = new Promise(function (ok, ng) { var s = document.createElement('script'); s.src = 'ethers.js'; s.onload = function () { ok(window.ethers); }; s.onerror = function () { lib = null; ng(Error('offline')); }; document.head.appendChild(s); })); };
  /* パスキーから、この用途だけの秘密の値を受け取る（WebAuthn PRF）。サーバーへ送る前に必ず取り除く */
  W.ask = function (o) { o.extensions = Object.assign({}, o.extensions, { prf: { eval: { first: SALT } } }); return o; };
  W.take = function (r) { var x = r.clientExtensionResults, v = x && x.prf && x.prf.results && x.prf.results.first; r.clientExtensionResults = {}; return v ? new Uint8Array(v) : null; };

  function store(mode, fn) { return new Promise(function (ok, ng) { var q = indexedDB.open('sp-inner-wallet', 1); q.onupgradeneeded = function () { q.result.createObjectStore('w'); }; q.onerror = function () { ng(q.error); }; q.onsuccess = function () { var d = q.result, t = d.transaction('w', mode), r = fn(t.objectStore('w')); t.oncomplete = function () { d.close(); ok(r && r.result); }; t.onerror = t.onabort = function () { d.close(); ng(t.error); }; }; }); }
  async function slot(id) { var h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('sp-inner:' + id))); return Array.from(h, function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  W.record = async function (id) { var k = await slot(id); return store('readonly', function (s) { return s.get(k); }); };
  async function save(id, v) { var k = await slot(id); return store('readwrite', function (s) { return s.put(v, k); }); }
  async function aes(secret, rec) {
    var bits;
    if (rec.kind === 'prf') bits = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: rec.salt, info: enc.encode('SchoolPark inner wallet') }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    else bits = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: rec.salt, iterations: 600000 }, await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return bits;
  }
  /* 鍵を作る（words があれば控えから戻す）。暗号化して保存できてから、アドレスを返す */
  W.make = async function (id, secret, cred, words) {
    var e = await W.ethers(), m = words || e.utils.entropyToMnemonic(crypto.getRandomValues(new Uint8Array(16)));
    if (!e.utils.isValidMnemonic(m)) throw Error('BAD_WORDS');
    var w = e.Wallet.fromMnemonic(m), rec = { v: 1, kind: typeof secret === 'string' ? 'pw' : 'prf', cred: cred || '', salt: crypto.getRandomValues(new Uint8Array(16)), iv: crypto.getRandomValues(new Uint8Array(12)), backup: !!words };
    rec.ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: enc.encode(id) }, await aes(secret, rec), enc.encode(m));
    await save(id, rec); return w;
  };
  W.open = async function (id, secret) {
    var rec = await W.record(id); if (!rec) throw Error('NO_INNER_WALLET');
    var m; try { m = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: enc.encode(id) }, await aes(secret, rec), rec.ct)); } catch (x) { throw Error(rec.kind === 'pw' ? 'WRONG_PASSPHRASE' : 'WRONG_PASSKEY'); }
    return (await W.ethers()).Wallet.fromMnemonic(m);
  };
  W.backed = async function (id) { var r = await W.record(id); if (r) { r.backup = true; await save(id, r); } };
  W.normalize = function (t) { return t.normalize('NFKC').toLowerCase().trim().split(/\s+/).join(' '); };
})(window.SP);
