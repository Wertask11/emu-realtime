'use strict';
// Run the real entry/session functions with isolated provider/auth endpoints.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readHtml, build } = require('../year-goals-tests/extract.cjs');
const INDEX = readHtml('frontend/public/index.html');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const defer = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
test('Wallet entry: repeated clicks and automatic resume share one login; a later attempt remains possible', async () => {
  let calls = 0, current = defer();
  const f = build(INDEX, ['emuStartWalletLogin'], { _emuCompleteWalletLogin: () => { calls++; return current.promise; } }, 'let _emuWalletLoginPending=null;').emuStartWalletLogin;
  const first = f('metamask'), second = f('metamask'), resume = f('metamask');
  assert.equal(calls, 1); current.resolve('entered');
  assert.deepEqual(await Promise.all([first, second, resume]), Array(3).fill('entered'));
  current = defer(); const next = f('metamask'); assert.equal(calls, 2); current.reject(new Error('cancelled'));
  await assert.rejects(next, /cancelled/);
  current = defer(); const retry = f('metamask'); assert.equal(calls, 3); current.resolve('entered'); await retry;
});
function session({ existing = false } = {}) {
  const gate = defer(), calls = { nonce: 0, sign: 0, token: 0, custom: 0 };
  const storage = new Map(); let rejectSignature = false;
  const context = {
    CHES: { config: { walletAuthEndpoint: '/isolated/wallet' }, deriveWalletAddress: () => B },
    window: { auth: { currentUser: existing ? { uid: 'wallet:' + A } : null },
      ethereum: { request: async () => { calls.sign++; await gate.promise; if (rejectSignature) throw new Error('User rejected'); return 'isolated-signature'; } },
      fbAuth: { signInWithCustomToken: async () => { calls.custom++; context.window.auth.currentUser = { uid: 'wallet:' + A }; } } },
    ethers: { utils: { getAddress: a => a.toLowerCase() } },
    whenFirebaseReady: fn => fn(), whenAuthStateResolved: async () => context.window.auth.currentUser,
    localStorage: { setItem: (k, v) => storage.set(k, v) },
    fetch: async (_url, options) => { if (!options) { calls.nonce++; return { ok: true, json: async () => ({ nonce: 'once', message: 'Sign in, isolated test' }) }; } calls.token++; return { ok: true, json: async () => ({ uid: 'wallet:' + A, firebaseToken: 'isolated-token', chesAddress: B }) }; }
  };
  const start = INDEX.indexOf('  var walletAuthFlight = null;');
  const end = INDEX.indexOf('  function restoreLoginScreen(message)', start);
  assert.ok(start > 0 && end > start);
  vm.runInNewContext(INDEX.slice(start, end), context);
  return { login: context.CHES.signInWithWallet, gate, calls, fail: () => { rejectSignature = true; } };
}
test('Concurrent requests for the same wallet cause one signature and one custom-token login', async () => {
  const t = session(); const first = t.login(A), again = t.login(A.toUpperCase());
  assert.equal(first, again);
  await assert.rejects(t.login(B), /WALLET_AUTH_IN_PROGRESS/);
  t.gate.resolve(); await Promise.all([first, again]);
  assert.deepEqual(t.calls, { nonce: 1, sign: 1, token: 1, custom: 1 });
});
test('Existing authenticated wallet session is reused without a new signature', async () => {
  const t = session({ existing: true }); const result = await t.login(A);
  assert.equal(result.reused, true); assert.deepEqual(t.calls, { nonce: 0, sign: 0, token: 0, custom: 0 });
});
test('Rejected signature does not create a token or leave authentication locked', async () => {
  const t = session(); t.fail(); const first = t.login(A); t.gate.resolve();
  await assert.rejects(first, /User rejected/); await assert.rejects(t.login(A), /User rejected/);
  assert.equal(t.calls.sign, 2); assert.equal(t.calls.token, 0); assert.equal(t.calls.custom, 0);
});
test('Authenticated connected MetaMask restores once; stale storage, another account and guest sessions never auto-login', async () => {
  for (const state of [
    { saved: { type: 'wallet', address: A }, uid: 'wallet:' + A, account: A, expected: 1 },
    { saved: { type: 'wallet', address: A }, uid: 'guest-uid', account: A, expected: 0 },
    { saved: { type: 'wallet', address: A }, uid: null, account: A, expected: 0 },
    { saved: { type: 'wallet', address: A }, uid: 'wallet:' + A, account: B, expected: 0 },
    { saved: { type: 'wallet', address: A, provider: 'walletconnect' }, uid: 'wallet:' + A, account: A, expected: 0 },
    { saved: { type: 'chesFree', address: A }, uid: 'wallet:' + A, account: A, expected: 0 },
    { saved: { type: 'wallet', address: A }, uid: 'wallet:' + A, account: A, directReturn: true, expected: 0 },
    { saved: { type: 'wallet', address: A }, uid: 'wallet:' + A, account: A, billingReturn: true, expected: 0 }
  ]) {
    let calls = 0;
    const f = build(INDEX, ['_emuRestoreAuthenticatedWallet'], {
      localStorage: { getItem: () => JSON.stringify(state.saved) },
      _fpDirectReturn: !!state.directReturn, _billingReturn: !!state.billingReturn,
      window: { CHES: { whenAuthStateResolved: async () => state.uid ? { uid: state.uid } : null }, ethereum: { request: async request => { assert.equal(request.method, 'eth_accounts'); return [state.account]; } } },
      emuStartWalletLogin: async kind => { assert.equal(kind, 'metamask'); calls++; }
    })._emuRestoreAuthenticatedWallet;
    assert.equal(await f(), !!state.expected); assert.equal(calls, state.expected);
  }
});
