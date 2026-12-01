'use strict';
/* はじめての冒険（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）：①ロゴ → ②SchoolPark → ③本と扉 → ④Emu の見本 → ⑤冷蔵庫くん
   - 全部できるまでは、運営と ?onboarding=1 のときだけ出る（ふだんの人のロゴは今までどおりログイン画面へ）
   - ⑤ の「LINEでつなぐ」「Googleでつなぐ」は今のログインの仕組み（CHES.startLine / startGoogle）をそのまま呼ぶ */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.join(__dirname, '../../frontend/public');
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="logoScreen" style="position:fixed;inset:0">LOGO</div><div id="walletScreen" style="display:none">LOGIN</div>
<script>window.SP_OPERATOR_ADDRS=[];window.CHES={startLine(){window.__line=1},startGoogle(){window.__google=1}};
document.getElementById('logoScreen').addEventListener('click',()=>{document.getElementById('logoScreen').style.display='none';document.getElementById('walletScreen').style.display='flex';});</script>
<link rel=stylesheet href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script>`;
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });
async function open(query, rollout = 'owner') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
  await ctx.route('https://emu-realtime.onrender.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ rollout }), headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('http://emu.test/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PAGE });
    if (u.pathname === '/knowledge.html') return r.fulfill({ contentType: 'text/html', body: '<body>知識を読む</body>' });
    const f = path.join(PUB, u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://emu.test/' + query); await page.waitForTimeout(300);
  return { ctx, page, errors };
}

test('ふだんの人（まだ全員に出していないあいだ）：ロゴをタップすると、今までどおりログイン画面', async () => {
  const { ctx, page, errors } = await open('');
  try {
    await page.click('#logoScreen');
    assert.equal(await page.locator('#walletScreen').isVisible(), true);
    assert.equal(await page.locator('.ob-brand').count(), 0);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('?onboarding=1：② SchoolPark → ③ 本と扉 → ④ 見本の上に ⑤ 冷蔵庫くん。説明を3つ聞いて、LINE でつなぐ', async () => {
  const { ctx, page, errors } = await open('?onboarding=1');
  try {
    await page.click('#logoScreen');
    await page.locator('.ob-brand').waitFor();
    assert.equal(await page.locator('#walletScreen').isVisible(), false, 'ログイン画面へは行かない');
    assert.equal((await page.locator('.ob-brand-word').innerText()).replace(/\s/g, ''), 'SchoolPark');
    await page.waitForTimeout(500);
    await page.click('.ob-brand');
    await page.locator('.ob-bookfx').waitFor();
    await page.locator('.ob-door.open').waitFor({ timeout: 12000 });
    await page.locator('.ob-preview iframe').waitFor({ timeout: 8000 });
    await page.locator('.ob-coach:not([hidden])').waitFor();
    assert.match(await page.locator('.ob-bubble .text').innerText(), /冷蔵庫くん/);
    assert.equal(await page.locator('#obCoach img.ob-fridge').getAttribute('src'), '/assets/mascot.jpg', 'いつもの冷蔵庫くんの絵');
    for (let i = 0; i < 3; i++) { await page.click('.ob-actions button.primary'); await page.waitForTimeout(150); }
    assert.match(await page.locator('.ob-bubble .text').innerText(), /どっちにする/);
    await page.click('.ob-actions button.line');
    assert.equal(await page.evaluate(() => window.__line), 1, '今のログインの仕組みを呼ぶ');
    assert.equal(await page.evaluate(() => localStorage.getItem('emuOb.stage')), 'after-login', 'LINE から戻ったら続きから');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('全員に出す設定（rollout=all）：?onboarding=1 が無くても出る', async () => {
  const { ctx, page } = await open('', 'all');
  try {
    await page.waitForTimeout(300);
    await page.click('#logoScreen');
    await page.locator('.ob-brand').waitFor();
  } finally { await ctx.close(); }
});
