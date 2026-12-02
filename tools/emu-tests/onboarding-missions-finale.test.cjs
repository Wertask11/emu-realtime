'use strict';
// Real mission UI/onboarding components and root styles, isolated API receipts.
// No production credentials, payments, grants or publications.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
const ROOT = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const STEPS = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['s' + String(i + 5).padStart(2, '0'), 1]));
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser.close(); });
async function open(width, options = {}) {
  const state = { version: options.version || 0, linkReview: 0, gifts: 0, finishes: 0, claims: [], paid: 0, claimed: {}, failure: options.failure || '', failFinish: false };
  const missions = [ ['post1', 'はじめての知識', 30], ['post5', '知識の種まき', 100], ['good10', 'ありがとうの人', 30] ];
  const context = await browser.newContext({ viewport: { width, height: 740 } });
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'emu-realtime.onrender.com') {
      const p = u.pathname.replace('/api/emu/onboarding', ''); let data = {}, status = 200;
      if (p === '/rollout') data = { rollout: 'owner' };
      if (p === '/me') data = { onboarding: { steps: STEPS, done: true, gifts: { complete300: 1 }, farewellVersion: state.version, linkReviewVersion: state.linkReview }, guest: false, linked: true,
        missions: missions.map(([id, title, reward]) => ({ id, title, reward, goal: 1, n: 1, desc: '知識を届ける', state: state.claimed[id] ? 'claimed' : 'ready' })), earned: state.paid, cap: 1000 };
      if (p === '/gift') { state.gifts++; data = { ok: true, created: false }; }
      if (p === '/finish') {
        state.finishes++;
        if (state.failFinish) { status = 503; data = { error: 'FINISH_UNAVAILABLE' }; }
        else { state.version = 2; state.linkReview = 2; data = { ok: true, onboarding: { farewellVersion: 2, linkReviewVersion: 2 } }; }
      }
      const match = p.match(/^\/missions\/([^/]+)\/claim$/);
      if (match) {
        const id = match[1]; state.claims.push(id);
        const row = missions.find(m => m[0] === id); assert.ok(row);
        const amount = state.claimed[id] ? 0 : row[2]; state.paid += amount; state.claimed[id] = true;
        if (state.failure === id) { state.failure = ''; status = 503; data = { error: 'RESPONSE_LOST' }; }
        else data = { ok: true, amount };
      }
      return route.fulfill({ status, json: data });
    }
    if (u.origin !== 'http://finale.test') return route.abort();
    if (u.pathname === '/') {
      const boot = `<script>window.connectedAccount='0x'+'a'.repeat(40);window.auth={currentUser:{uid:'fixture',isAnonymous:false}};window.emuAuthHeaders=async()=>({});window.SP_OPERATOR_ADDRS=[];window._chesEntered=false;window.EmuObLink={status:async()=>({ok:true,schoolParkId:'SP-FIXTURE',methods:{line:true,google:false,email:false,wallet:false}}),result:()=>null,clearResult(){}};window.openSpPassport=async()=>{document.body.classList.add('sp-passport-open');document.getElementById('spPassport').innerHTML='<div class=\"spp-card spp-lite\"><button id=\"fixturePassportClose\">閉じる</button><div class=\"spp-num-val\">SP-FIXTURE</div><dl class=\"spp-row\"><dt>連携ログイン方法</dt><dd>Google</dd></dl></div>';document.getElementById('fixturePassportClose').onclick=()=>document.body.classList.remove('sp-passport-open');};</script>`;
      return route.fulfill({ contentType: 'text/html', body: ROOT.replace('</body>', boot + '<link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script></body>') });
    }
    const file = path.resolve(PUB, '.' + u.pathname);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: ({ '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' })[path.extname(file)] || 'text/html', body: fs.readFileSync(file) });
  });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  await page.goto('http://finale.test/', {waitUntil:'domcontentloaded'});
  return { page, context, state };
}
async function resume(page, review = true) {
  await page.evaluate(() => { window._chesEntered = true; EmuOnboarding.run(); });
  await page.locator('.ob-brand').click({noWaitAfter:true}); await page.locator('.ob-bookfx').click({noWaitAfter:true});
  if (review) { await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await page.locator('#obCoach .primary').click();await page.getByRole('button',{name:'このパスポートで続ける'}).click(); }
}
test('Closing missions reaches farewell; reload resumes it even after the 300 receipt, without another gift', async () => {
  const { page, context, state } = await open(390);
  try {
    await resume(page);
    await page.locator('#obCoach .text', { hasText: 'いつもの行動の記録' }).waitFor();
    let releaseRead; const pendingRead = new Promise(resolve => { releaseRead = resolve; });
    await page.route('https://emu-realtime.onrender.com/api/emu/onboarding/me', async route => { await pendingRead; return route.fallback(); });
    await page.locator('#obCoach .primary').click();
    await page.locator('.emm-head button').click();
    await page.locator('#obCoach .text', { hasText: '自由に遊んでみてね' }).waitFor();
    const response = page.waitForResponse(r => r.url() === 'https://emu-realtime.onrender.com/api/emu/onboarding/me');
    releaseRead(); await response; await page.unroute('https://emu-realtime.onrender.com/api/emu/onboarding/me');
    assert.equal(state.finishes, 0); assert.equal(state.gifts, 0);
    await page.reload({waitUntil:'domcontentloaded'}); await resume(page);
    await page.locator('#obCoach .text', { hasText: 'いつもの行動の記録' }).waitFor();
    await page.getByRole('button', { name: '説明だけでOK' }).click();
    await page.locator('#obCoach .text', { hasText: '自由に遊んでみてね' }).waitFor();
    state.failFinish = true; await page.locator('#obCoach .primary').click();
    await page.locator('#obCoach .text', { hasText: '最後の確認を保存できなかった' }).waitFor();
    assert.equal(state.version, 0);
    state.failFinish = false; await page.locator('#obCoach .primary').click();
    await page.locator('#obCoach').waitFor({ state: 'hidden' });
    await page.reload({waitUntil:'domcontentloaded'}); await resume(page, false);
    await page.locator('#obCoach').waitFor({ state: 'hidden' });
    assert.equal(state.gifts, 0); assert.equal(state.finishes, 2); assert.deepEqual(state.claims, []);
  } finally { await context.close(); }
});
test('One bulk claim uses existing receipts; a lost response refreshes the list and never repeats a grant', async () => {
  const { page, context, state } = await open(390, { failure: 'post5' });
  try {
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('[data-claim-all]:not([disabled])').click();
    await page.locator('.emm-msg', { hasText: '残りは確認できませんでした' }).waitFor();
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    assert.deepEqual(state.claims, ['post1', 'post5']);
    assert.equal(await page.locator('[data-claim=post1]').count(), 0);
    await page.locator('[data-claim-all]').click();
    await page.locator('[data-claim-all]:disabled', { hasText: 'ありません' }).waitFor();
    assert.equal(state.paid, 160); assert.deepEqual(state.claims, ['post1', 'post5', 'good10']);
    assert.equal(state.finishes, 0); assert.equal(state.gifts, 0);
  } finally { await context.close(); }
});
test('An account switch while headers are pending sends no claim for the new account', async () => {
  const { page, context, state } = await open(390);
  try {
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    await page.evaluate(() => { window.emuAuthHeaders=async write => write ? new Promise(r=>{window.__resolveHeaders=r}) : {}; });
    await page.locator('[data-claim-all]').click();
    await page.waitForFunction(() => window.__resolveHeaders);
    await page.evaluate(() => { window.connectedAccount='0x'+'b'.repeat(40);window.auth.currentUser={uid:'other'};__resolveHeaders({}); });
    await page.locator('.emm-back').waitFor({ state: 'detached' });
    assert.deepEqual(state.claims, []); assert.equal(state.paid, 0);
  } finally { await context.close(); }
});
test('Closing during pending headers stops the batch, and reopening enables receipt controls again', async () => {
  const { page, context, state } = await open(390);
  try {
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    await page.evaluate(() => { window.emuAuthHeaders=async write => write ? new Promise(r=>{window.__resolveHeaders=r}) : {}; });
    await page.locator('[data-claim-all]').click(); await page.waitForFunction(() => window.__resolveHeaders);
    await page.locator('.emm-head button').click();
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('.emm-row').first().waitFor();
    assert.equal(await page.locator('[data-claim-all]').isDisabled(), true);
    await page.evaluate(() => __resolveHeaders({}));
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    assert.deepEqual(state.claims, []); assert.equal(state.paid, 0);
  } finally { await context.close(); }
});
test('A double tap dispatches one bounded batch and no duplicate reward requests', async () => {
  const { page, context, state } = await open(390);
  try {
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    await page.evaluate(() => { const b=document.querySelector('[data-claim-all]');b.click();b.click(); });
    await page.locator('[data-claim-all]:disabled', { hasText: 'ありません' }).waitFor();
    assert.deepEqual(state.claims, ['post1', 'post5', 'good10']); assert.equal(state.paid, 160);
  } finally { await context.close(); }
});
for (const width of [375, 390, 412]) test(`${width}px: mission titles and bulk/close controls fit the actual mobile page styles`, async () => {
  const { page, context } = await open(width);
  try {
    await page.evaluate(() => { EmuMissions.open(); });
    await page.locator('[data-claim-all]:not([disabled])').waitFor();
    const layout = await page.evaluate(() => {
      const title=document.querySelector('.emm-row>div:nth-child(2)').getBoundingClientRect();
      const list=document.querySelector('.emm');return { title:title.width, overflow:list.scrollWidth-list.clientWidth };
    });
    assert.ok(layout.title >= 150, JSON.stringify(layout)); assert.ok(layout.overflow <= 1);
    if (width === 390) { fs.mkdirSync('/workspace/outputs/onboarding-finale-missions-20261202', { recursive: true }); await page.screenshot({ path: '/workspace/outputs/onboarding-finale-missions-20261202/missions-390.png' }); }
    await page.locator('.emm-head button').click(); await page.locator('.emm-back').waitFor({ state: 'detached' });
  } finally { await context.close(); }
});

for (const width of [390, 1440]) test(`${width}px: already-completed account reviews all login methods and resumes after closing the Passport surface`, async () => {
  const { page, context, state } = await open(width, { version: 2 });
  try {
    await resume(page, false);
    await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await page.locator('#obCoach .primary').click();await page.locator('[data-ob-link]').first().waitFor();
    const text = await page.locator('#obCoach').innerText();
    for (const method of ['LINE','Google','メール','ウォレット']) assert.ok(text.includes(method));
    assert.equal(await page.locator('[data-ob-link]').count(),4);
    fs.mkdirSync('/workspace/outputs/onboarding-link-review-20261202', {recursive:true});
    await page.screenshot({path:`/workspace/outputs/onboarding-link-review-20261202/link-review-${width}.png`});
    await page.getByRole('button', {name:'パスポートを見る',exact:true}).click();
    await page.locator('#fixturePassportClose').waitFor();
    assert.equal(await page.locator('#obCoach').isVisible(), false, 'no coach covers the real linking controls');
    assert.match(await page.locator('#spPassport').innerText(), /Google/);
    await page.locator('#fixturePassportClose').click();
    await page.getByRole('button', {name:'このパスポートで続ける'}).click();
    await page.getByRole('button', {name:'説明だけでOK'}).click();
    await page.getByRole('button', {name:'自由に遊んでみる'}).click();
    await page.locator('#obCoach').waitFor({state:'hidden'});
    assert.equal(state.linkReview,2); assert.equal(state.gifts,0); assert.equal(state.finishes,1);
    await page.reload({waitUntil:'domcontentloaded'}); await resume(page,false); await page.locator('#obCoach').waitFor({state:'hidden'});
  } finally { await context.close(); }
});
