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
before(async () => { browser = require('./adventure-on.cjs')(await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] })); });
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
    assert.match(await page.locator('.ob-bubble .text').innerText(), /SchoolPark の頼れる相棒さ/);
    assert.equal(await page.locator('#obCoach.ob-talk').count(), 1, '話すときは、まん中に大きく');
    assert.equal(await page.locator('.ob-dim:not([hidden])').count(), 1);
    for (let i = 0; i < 3; i++) { await page.click('.ob-actions button.primary'); await page.waitForTimeout(150); }
    assert.match(await page.locator('.ob-bubble .text').innerText(), /使ったことはある/);
    await page.click('.ob-actions button:has-text("使ったことがある")'); await page.waitForTimeout(150);
    assert.match(await page.locator('.ob-bubble .text').innerText(), /前と同じ方法/);
    await page.click('.ob-actions button:has-text("ログイン画面へ")');
    assert.equal(await page.locator('#walletScreen').isVisible(), true, '今のログイン画面（LINE・Google・メール・ウォレット）を出す');
    assert.equal(await page.locator('#obCoach:not([hidden])').count(), 0, '冷蔵庫くんはログイン画面にかぶらない');
    assert.equal(await page.locator('.ob-preview').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('emuOb.stage')), 'after-login', 'LINE から戻ったら続きから');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('はじめての人：ゲストのパスポートをその場で作る（LINE・Google へは行かない）。作れないときは LINE・Google で', async () => {
  for (const works of [true, false]) {
    const { ctx, page, errors } = await open('?onboarding=1');
    try {
      await page.evaluate((works) => { window.CHES.startGuest = async () => { window.__guest = 1; if (works) { window._chesEntered = true; window.connectedAccount = '0x' + 'b'.repeat(40); } return works; }; }, works);
      await page.evaluate(() => { window.EmuOnboarding._welcome(); });
      for (let i = 0; i < 3; i++) { await page.click('.ob-actions button.primary'); await page.waitForTimeout(150); }
      await page.click('.ob-actions button:has-text("はじめて")');
      await page.waitForFunction(() => window.__guest === 1);
      if (works) {
        await page.waitForFunction(() => window._chesEntered === true);
        assert.equal(await page.evaluate(() => window.__line || window.__google || 0), 0, 'LINE・Google へは行かない');
      } else {
        await page.locator('.ob-bubble .text', { hasText: 'ごめんね' }).waitFor({ timeout: 8000 });
        await page.click('.ob-actions button.primary');
        await page.locator('.ob-bubble .text', { hasText: 'どれかで作ろう' }).waitFor({ timeout: 8000 });
        await page.click('.ob-actions button:has-text("ログイン画面へ")');
        assert.equal(await page.locator('#walletScreen').isVisible(), true);
      }
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }
});

test('② 文字の着地と音：音は音の時計に先に予約し、着地（52%）の瞬間に鳴る。1文字 1.25 秒', async () => {
  const { ctx, page } = await open('?onboarding=1');
  try {
    const js = fs.readFileSync(path.join(PUB, 'onboarding/onboarding.js'), 'utf8');
    const css = fs.readFileSync(path.join(PUB, 'onboarding/onboarding.css'), 'utf8');
    const m = js.match(/LETTER_FALL = (\d+), LETTER_LAND = (\d+)/);
    assert.ok(m); assert.equal(Number(m[2]) / Number(m[1]), 0.52, '着地は obFall の 52%');
    assert.match(css, /@keyframes obFall[\s\S]*?52%\s*\{ transform: translateY\(0\)/);
    assert.doesNotMatch(js, /setTimeout\(function \(\) \{ SFX\.letter/, '文字の音は setTimeout で鳴らさない');
    assert.doesNotMatch(js, /SFX\.page|page: function/, 'めくる音は鳴らさない（12/1 オーナー）');
    await page.click('#logoScreen');
    await page.locator('.ob-brand-word span').first().waitFor();
    assert.equal(await page.locator('.ob-brand-word span').first().evaluate(e => getComputedStyle(e).animationDuration), '1.25s');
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

/* 12/1 夜 オーナー「ロゴ画面クリック（タップ）で SchoolPark 画面にして。あと音出ない」：ログインしたことのある端末でも、ロゴを押すまで始めない */
test('ログインしたことのある端末：ロゴ画面を前に出したまま待ち、押したら SchoolPark（押す前に自動で始めない＝音が出せる）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(() => { localStorage.setItem('ches_uid', 'u1'); });
  await ctx.route('https://emu-realtime.onrender.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ rollout: 'all' }), headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('http://emu.test/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PAGE.replace('<div id="logoScreen" style="position:fixed;inset:0">', '<div id="logoScreen" style="position:fixed;inset:0;display:none">') });
    const f = path.join(PUB, u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); });
  const page = await ctx.newPage();
  try {
    await page.goto('http://emu.test/'); await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('ob-logo-hold')), true);
    assert.equal(await page.locator('#logoScreen').isVisible(), true, 'ロゴ画面を前に出す');
    assert.equal(await page.locator('.ob-brand').count(), 0, '押す前に始めない');
    await page.click('#logoScreen');
    await page.locator('.ob-brand').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('ob-logo-hold')), false);
  } finally { await ctx.close(); }
});
