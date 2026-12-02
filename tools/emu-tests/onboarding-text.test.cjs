'use strict';
// Real Knowledge Text HTML, inline handlers and onboarding guide. Only API/auth are fixtures.
// No production writes, EMUER or injected buttons over the real controls.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser.close(); });

async function open(width, { failHelpful = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 850 } });
  const writes = [], errors = [];
  const contents = [
    { id: 'money-one', theme: 'money', subTheme: '増やし方', summary: 'お金の記録', body: '毎日の支出を記録し、予算を比較します。', createdAt: 1 },
    { id: 'blue-one', theme: 'blue', subTheme: 'エネルギー', subSubTheme: '継続力', summary: '小さく続ける', body: '一度に増やさず、できたことを記録します。', createdAt: 1 }
  ];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'emu-realtime.onrender.com') {
      if (url.pathname === '/api/room1/contents') return route.fulfill({ json: contents });
      if (url.pathname === '/api/room1/helpful') return route.fulfill({ json: { counts: {}, mine: [] } });
      if (/\/contents\/[^/]+\/helpful$/.test(url.pathname)) {
        writes.push(url.pathname);
        if (failHelpful && writes.length === 1) return route.fulfill({ status: 503, json: { error: 'UNAVAILABLE' } });
        return route.fulfill({ json: { ok: true, count: 1 } });
      }
      return route.fulfill({ json: { rollout: 'owner' } });
    }
    if (url.origin !== 'http://onboarding.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
      <style>body{margin:0}#experience{width:100%;height:95vh;border:0}</style>
      <iframe id="experience"></iframe><link rel="stylesheet" href="/onboarding/onboarding.css">
      <script>window.emuAuthHeaders=async()=>({Authorization:'Bearer isolated-fixture'});
      window.showEmuRequests=()=>{const f=document.querySelector('iframe');f.removeAttribute('src');f.srcdoc='<button class="emu-text-entry" onclick="parent.openSpRoom()">Knowledge Textを開く →</button>'};
      window.openSpRoom=()=>{const f=document.querySelector('iframe');f.removeAttribute('srcdoc');f.src='/admin/room1/index.html'};</script>
      <script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script>` });
    const file = path.resolve(PUB, '.' + url.pathname);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' })[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  const page = await context.newPage(); page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://onboarding.test/', {waitUntil:'domcontentloaded'});
  await page.evaluate(() => { window.__finished = false; window.__failure = ''; EmuOnboarding.chapters.find(c => c.step === 's11').run().then(() => { window.__finished = true; }, e => { window.__failure = e.message; }); });
  const next = () => page.locator('#obCoach .primary').click();
  await next();
  await page.frameLocator('#experience').locator('.emu-text-entry').click();
  try { await page.locator('#obCoach .step', { hasText: '本棚を選ぶ' }).waitFor(); }
  catch (e) {
    const state = await page.evaluate(() => ({ text: document.querySelector('#obCoach')?.innerText, failure: window.__failure, frames: [...document.querySelectorAll('iframe')].map(f => ({ src: f.src, body: f.contentDocument?.body?.innerText?.slice(0, 150) })) }));
    await context.close(); throw new Error(JSON.stringify(state), { cause: e });
  }
  return { page, context, writes, errors, next, frame: page.frameLocator('#experience') };
}

for (const width of [390, 1440]) {
  for (const blue of [false, true]) {
    test(`${width}px: actual Text ${blue ? 'blue shelf → category → topic → article' : 'money shelf → category → article'} → helpful`, async () => {
      const x = await open(width);
      try {
        const { page, frame } = x;
        if (width <= 760) await frame.locator(`.kt-swipe__dot[data-mode="${blue ? 'blue' : 'money'}"]`).click();
        else await frame.locator('.mode-btns .card', { hasText: blue ? 'ブルーファイル' : 'マネーリテラシー' }).click();
        await page.locator('#obCoach .step', { hasText: '本を選ぶ' }).waitFor();
        await frame.locator(`#list .bfx-book[data-title="${blue ? 'エネルギー' : '増やし方'}"]`).click();
        if (blue) {
          await page.locator('#obCoach .step', { hasText: 'お話を選ぶ' }).waitFor();
          await frame.locator('#bfxSubShelf .bfx-book[data-title="継続力"]').click();
        }
        await page.locator('#obCoach .step', { hasText: 'お話を開く' }).waitFor();
        await frame.locator(`#detailList .bfx-book[data-title="${blue ? '小さく続ける' : 'お金の記録'}"]`).click();
        await page.locator('#obCoach .step', { hasText: '読んで、役に立った' }).waitFor();
        if (blue && process.env.ONBOARDING_SCREENSHOTS) {
          await frame.locator('.bfx-fx').waitFor({ state: 'detached' });
          fs.mkdirSync(process.env.ONBOARDING_SCREENSHOTS, { recursive: true });
          await page.screenshot({ path: path.join(process.env.ONBOARDING_SCREENSHOTS, `text-blue-${width}.png`) });
        }
        await frame.locator('#r1Helpful').click();
        await page.locator('#obCoach .text', { hasText: 'ありがとう' }).waitFor(); await x.next();
        await page.waitForFunction(() => window.__finished);
        assert.deepEqual(x.writes, [`/api/room1/contents/${blue ? 'blue-one' : 'money-one'}/helpful`]);
        assert.deepEqual(x.errors, []);
        assert.equal(await page.evaluate(() => window.__failure), '');
        assert.equal(await page.locator('.ob-spot:not([hidden])').count(), 0);
      } finally { await x.context.close(); }
    });
  }
}

test('Empty published category: choose a real shelf again; no helpful/complete is invented', async () => {
  const x = await open(390);
  try {
    const { page, frame } = x;
    await frame.locator('.kt-swipe__dot[data-mode="net"]').click();
    await page.locator('#obCoach .step', { hasText: '本を選ぶ' }).waitFor();
    await frame.locator('#list .bfx-book').first().click();
    await page.locator('#obCoach .step', { hasText: 'ほかの本を探す' }).waitFor();
    assert.deepEqual(x.writes, []);
    assert.equal(await page.evaluate(() => window.__finished), false);
    await frame.locator('.kt-swipe__dot[data-mode="money"]').click();
    await page.locator('#obCoach .step', { hasText: '本を選ぶ' }).waitFor();
    await frame.locator('#list .bfx-book[data-title="増やし方"]').click();
    await page.locator('#obCoach .step', { hasText: 'お話を開く' }).waitFor();
    assert.equal(await frame.locator('#detailList .bfx-book[data-title="お金の記録"]').count(), 1);
    assert.deepEqual(x.errors, []);
  } finally { await x.context.close(); }
});

test('Helpful failure: no thank-you before explicit retry and acknowledged API success', async () => {
  const x = await open(1440, { failHelpful: true });
  try {
    const { page, frame } = x;
    await frame.locator('.mode-btns .card', { hasText: 'マネーリテラシー' }).click();
    await page.locator('#obCoach .step', { hasText: '本を選ぶ' }).waitFor();
    await frame.locator('#list .bfx-book[data-title="増やし方"]').click();
    await page.locator('#obCoach .step', { hasText: 'お話を開く' }).waitFor();
    await frame.locator('#detailList .bfx-book').click();
    await page.locator('#obCoach .step', { hasText: '読んで、役に立った' }).waitFor();
    await frame.locator('#r1Helpful').click();
    await page.locator('#obCoach .primary', { hasText: '届けてもらう' }).waitFor();
    assert.equal(x.writes.length, 1); assert.equal(await page.evaluate(() => window.__finished), false);
    await page.locator('#obCoach .primary', { hasText: '届けてもらう' }).click();
    await page.locator('#obCoach .text', { hasText: 'ありがとう' }).waitFor(); await x.next();
    await page.waitForFunction(() => window.__finished);
    assert.deepEqual(x.writes, Array(2).fill('/api/room1/contents/money-one/helpful'));
    assert.deepEqual(x.errors, []);
  } finally { await x.context.close(); }
});
