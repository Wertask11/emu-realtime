'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { build, readHtml } = require('../year-goals-tests/extract.cjs');
const HTML = readHtml('frontend/public/index.html');
const A = '0x' + 'a'.repeat(40);
function setup({ maintenance = false, cachedUid = 'u1' } = {}) {
  const timers = [], seen = { entered: 0, login: 0, checks: 0, cancelled: 0, maintenance: [] };
  let resolve, reject;
  const account = new Promise((a,b) => { resolve = a; reject = b; });
  const user = { uid: 'u1' }, window = { auth: { currentUser: user },
    emuCheckMaintenance: async () => { seen.checks++; return maintenance; },
    emuShowMaintenance: at => seen.maintenance.push(at) };
  const f = build(HTML, ['cachedAccountFor','completeCommonFlow'], {
    window, localStorage: { getItem: k => ({ ches_uid: cachedUid, emuWallet: A, ches_name: 'fixture' })[k] || null },
    CHES: { findOrCreateAccount: () => account, enterSchoolPark: async () => { seen.entered++; } },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); },
    cancelLoading: () => { seen.cancelled++; }, restoreLoginScreen: () => { seen.login++; },
    console: { warn() {}, error() {} }
  }).completeCommonFlow;
  return { start: () => f(user, 'google'), resolve, reject, timers, seen, window };
}
test('A cold backend taking over 12 seconds is awaited; cached app is not opened while its account request is pending', async () => {
  const t = setup(); const pending = t.start();
  t.timers.filter(x => x.ms <= 12001).forEach(x => x.fn());
  await Promise.resolve(); assert.equal(t.seen.entered, 0);
  t.resolve({ uid: 'u1', walletAddress: A }); await pending;
  assert.equal(t.seen.entered, 1); assert.equal(t.seen.login, 0);
});
test('Timed-out account + known quota does not enter stale cache or demand another login', async () => {
  const t = setup({ maintenance: true }); const pending = t.start();
  t.timers.forEach(x => x.fn()); await pending;
  assert.equal(t.seen.checks, 1); assert.equal(t.seen.entered, 0); assert.equal(t.seen.login, 0);
  assert.equal(t.window._chesBusy, false);
});
test('Explicit quota response goes straight to maintenance with the reported reset time', async () => {
  const t = setup(); const pending = t.start();
  t.reject(Object.assign(new Error('SERVICE_MAINTENANCE'), { retryAt: 12345 })); await pending;
  assert.deepEqual(t.seen.maintenance, [12345]); assert.equal(t.seen.entered, 0); assert.equal(t.seen.login, 0);
});
test('A changed Firebase account cannot enter the old cached profile after a timeout', async () => {
  const t = setup(); const pending = t.start(); t.window.auth.currentUser = { uid: 'u2' };
  t.reject(new Error('ACCOUNT_CHANGED')); await pending;
  assert.equal(t.seen.entered, 0); assert.equal(t.seen.login, 0);
});
test('Other transient failures still reuse only a matching authenticated cache', async () => {
  for (const cachedUid of ['u1','other']) {
    const t = setup({ cachedUid }); const pending = t.start(); t.reject(new Error('ACCOUNT_UNAVAILABLE')); await pending;
    assert.equal(t.seen.entered, cachedUid === 'u1' ? 1 : 0);
    assert.equal(t.seen.login, cachedUid === 'u1' ? 0 : 1);
  }
});
