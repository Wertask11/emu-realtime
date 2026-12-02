'use strict';
// Actual root styles/onboarding. Authentication and server responses are isolated fixtures.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
const ROOT = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const STEPS = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['s' + String(i + 5).padStart(2, '0'), 1]));
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser.close(); });
async function open({ busy = false, selected = A, failure = 0, walletKind = 'metamask', restoreSession = false, noCarry = false, partiallyEntered = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const calls = { carry: [], gifts: 0, reads: 0, applied: restoreSession && noCarry }, errors = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'emu-realtime.onrender.com') {
      const endpoint = url.pathname.replace('/api/emu/onboarding', '');
      let data = { rollout: 'all' }, status = 200;
      if (endpoint === '/me') { calls.reads++; data = { onboarding: { steps: calls.applied ? STEPS : {}, done: calls.applied, farewellVersion: calls.applied ? 2 : 0, linkReviewVersion: calls.applied ? 2 : 0, gifts: { complete300: 1 } }, linked: true, guest: false }; }
      if (endpoint === '/carry') {
        calls.carry.push(route.request().postDataJSON()); calls.applied = true;
        if (failure && calls.carry.length === 1) { status = failure; data = { error: failure === 401 ? 'AUTH_REQUIRED' : 'CARRY_FAILED' }; }
        else data = { ok: true, reused: calls.carry.length > 1 };
      }
      if (endpoint === '/gift') { calls.gifts++; data = { ok: false }; }
      return route.fulfill({ status, json: data });
    }
    if (url.origin !== 'http://onboarding.test') return route.abort();
    if (url.pathname === '/') {
      const bootstrap = `<script>
      window.SP_OPERATOR_ADDRS=[];window._chesEntered=false;window.connectedAccount='';window.emuAuth=null;window._chesBusy=${busy};
      window.__walletLogins=0;window.__tokenRefreshes=0;window.__logouts=0;
      window.completeLogin=()=>{window.auth.currentUser={uid:'wallet:${A}',isAnonymous:false,getIdToken:async()=>{window.__tokenRefreshes++}};window._chesEntered=true;window.connectedAccount='${A}';window.emuAuth={type:'wallet'};window._chesBusy=false};
      window.auth={currentUser:null};window.emuAuthHeaders=async()=>({Authorization:'Bearer isolated-fixture'});
      window.CHES={whenAuthStateResolved:async()=>null,logout:()=>{window.__logouts++}};
      window.ethereum={request:async()=>['${selected}']};
      window.emuStartWalletLogin=async()=>{window.__walletLogins++;window.completeLogin()};
      ${partiallyEntered ? `window.connectedAccount='${A}';window.emuAuth={type:'wallet'};` : ''}
      ${noCarry ? '' : `localStorage.setItem('emuOb.carry',JSON.stringify({ticket:'${'a'.repeat(32)}',method:'wallet',address:'${A}',walletKind:'${walletKind}',at:Date.now()}));`}
      ${restoreSession ? 'window.emuWalletRestoreReady=new Promise(resolve=>{window.finishRestore=()=>{window.completeLogin();resolve(true)}});' : ''}
      </script>`;
      return route.fulfill({ contentType: 'text/html', body: ROOT.replace('</body>', bootstrap + '<link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script></body>') });
    }
    const file = path.resolve(PUB, '.' + url.pathname);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' })[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  const page = await context.newPage(); page.setDefaultTimeout(9000); page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://onboarding.test/', {waitUntil:'domcontentloaded'});
  await page.locator('#logoScreen').click(); await page.locator('.ob-brand').click({noWaitAfter:true}); await page.locator('.ob-bookfx').click({noWaitAfter:true});
  return { page, context, calls, errors };
}
async function complete(x) {
  await x.page.waitForFunction(() => !localStorage.getItem('emuOb.carry'));
  await x.page.locator('#obCoach').waitFor({ state: 'hidden' });
  assert.equal(await x.page.evaluate(() => window.__logouts), 0);
  assert.equal(x.calls.gifts, 0); assert.deepEqual(x.errors, []);
}
test('Selected MetaMask: one login, automatic progress carry and no additional welcome/Next/login dialog', async () => {
  const x = await open();
  try {
    await complete(x); assert.equal(await x.page.evaluate(() => window.__walletLogins), 1);
    assert.deepEqual(x.calls.carry, [{ ticket: 'a'.repeat(32) }]);
  } finally { await x.context.close(); }
});
test('Restoration beyond 12 seconds does not demand another login over the existing one', async () => {
  const x = await open({ busy: true });
  try {
    await x.page.waitForTimeout(13500);
    assert.equal(await x.page.evaluate(() => window.__walletLogins), 0);
    assert.equal(await x.page.locator('#obCoach:not([hidden])').count(), 0);
    await x.page.evaluate(() => window.completeLogin()); await complete(x);
    assert.equal(x.calls.carry.length, 1);
  } finally { await x.context.close(); }
});
test('Returning wallet session: wait for restoration before showing first-time/login questions', async () => {
  const x = await open({ restoreSession: true, noCarry: true, partiallyEntered: true });
  try {
    await x.page.waitForTimeout(1800);
    assert.equal(await x.page.locator('#obCoach:not([hidden])').count(), 0);
    assert.equal(x.calls.reads, 0, 'wallet address alone is not a finished restoration');
    assert.equal(await x.page.evaluate(() => window.__walletLogins), 0);
    await x.page.evaluate(() => window.finishRestore());
    await x.page.waitForFunction(() => !EmuOnboarding.isRunning());
    assert.equal(x.calls.carry.length, 0); assert.equal(x.calls.gifts, 0);
    assert.equal(await x.page.evaluate(() => window.__walletLogins), 0);
  } finally { await x.context.close(); }
});
test('Lost carry response: keep ticket, retry same request without logout or another wallet login', async () => {
  const x = await open({ failure: 503 });
  try {
    await x.page.locator('#obCoach .primary', { hasText: '進みをもう一度確認する' }).waitFor();
    assert.equal(JSON.parse(await x.page.evaluate(() => localStorage.getItem('emuOb.carry'))).ticket, 'a'.repeat(32));
    await x.page.locator('#obCoach .primary').click(); await complete(x);
    assert.equal(await x.page.evaluate(() => window.__walletLogins), 1);
    assert.deepEqual(x.calls.carry, Array(2).fill({ ticket: 'a'.repeat(32) }));
  } finally { await x.context.close(); }
});
test('Cancelled existing login: no automatic second wallet attempt', async () => {
  const x = await open({ busy: true });
  try {
    await x.page.waitForTimeout(1600);
    await x.page.evaluate(() => { window._chesBusy = false; });
    await x.page.waitForTimeout(900);
    assert.equal(await x.page.evaluate(() => window.__walletLogins), 0);
    assert.equal(await x.page.locator('#walletScreen').isVisible(), true);
    assert.equal(x.calls.carry.length, 0); assert.equal(x.calls.gifts, 0);
  } finally { await x.context.close(); }
});
test('Expired auth token: refresh once and carry without requesting another signature', async () => {
  const x = await open({ failure: 401 });
  try {
    await complete(x); assert.equal(await x.page.evaluate(() => window.__walletLogins), 1);
    assert.equal(await x.page.evaluate(() => window.__tokenRefreshes), 1);
    assert.equal(x.calls.carry.length, 2);
  } finally { await x.context.close(); }
});
for (const options of [{ selected: B }, { walletKind: 'walletconnect' }]) {
  test(`No silent sign-in using a different wallet/provider: ${JSON.stringify(options)}`, async () => {
    const x = await open(options);
    try {
      await x.page.waitForTimeout(1800);
      assert.equal(await x.page.evaluate(() => window.__walletLogins), 0);
      assert.equal(await x.page.locator('#obCoach:not([hidden])').count(), 0);
      assert.equal(await x.page.locator('#walletScreen').isVisible(), true);
      assert.equal(x.calls.carry.length, 0); assert.equal(x.calls.gifts, 0);
    } finally { await x.context.close(); }
  });
}
