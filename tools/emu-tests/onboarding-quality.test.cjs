'use strict';
// Actual root DOM/styles, actual preview page, actual Passport welcome and onboarding components.
// Authentication/business endpoints here are fixtures. Native Auth/Firestore coverage is in tools/onboarding-tests.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
const ROOT = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser.close(); });
async function open(width, { entered = false, steps = {}, giftError = false, stepFailures = 0 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  let stepWrites = [], gifts = 0;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.host === 'emu-realtime.onrender.com') {
      const endpoint = url.pathname.replace('/api/emu/onboarding', '');
      let body = { rollout: 'all' }, status = 200;
      if (endpoint === '/me') body = { onboarding: { steps, done: false, gifts: {} }, guest: false, linked: true };
      if (endpoint === '/step') { const step = route.request().postDataJSON().step; stepWrites.push(step); if (stepFailures-- > 0) { status = 503; body = { error: 'RESOURCE_EXHAUSTED' }; } else { steps[step] = Date.now(); body = { onboarding: { steps } }; } }
      if (endpoint === '/gift') { gifts++; status = giftError ? 503 : 200; body = giftError ? { error: 'RESOURCE_EXHAUSTED' } : { ok: true, created: true }; }
      return route.fulfill({ status, json: body });
    }
    if (url.origin !== 'http://onboarding.test') return route.abort();
    if (url.pathname === '/') {
      const bootstrap = `<script>window.EmuObLink={status:async()=>({ok:true,schoolParkId:'SP-COMPONENT-TEST',methods:{line:true}}),result:()=>null,clearResult(){}};window.SP_OPERATOR_ADDRS=[];window.connectedAccount=${entered ? "'0x'+'a'.repeat(40)" : "''"};window._chesEntered=${entered};window.emuAuthHeaders=async()=>({Authorization:'Bearer component-fixture'});window.emuProfileOf=async()=>({displayName:'冒険者'});window.openSpPassport=async()=>{document.body.classList.add('sp-passport-open');document.querySelector('#sppBody').innerHTML='<div data-tour="pp-id"><div class="spp-num-val">SP-COMPONENT-TEST</div></div>';window.dispatchEvent(new CustomEvent('schoolpark-id',{detail:{isNew:true,schoolParkId:'SP-COMPONENT-TEST'}}))};window.showEmuFeed=()=>{document.querySelector('#emuKnowledgeFrame').dataset.ready='true'};window.closeSpPassport=()=>document.body.classList.remove('sp-passport-open');</script>`;
      const components = '<script src="/schoolpark/passport-welcome.js"></script><link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script>';
      return route.fulfill({ contentType: 'text/html', body: ROOT.replace('</body>', bootstrap + components + '</body>') });
    }
    const file = path.resolve(PUB, '.' + url.pathname);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream';
    return route.fulfill({ contentType: type, body: fs.readFileSync(file) });
  });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  await page.goto('http://onboarding.test/', { waitUntil: 'domcontentloaded' });
  return { page, context, writes: () => stepWrites, gifts: () => gifts };
}
for (const width of [375, 390, 412, 768, 1280, 1440, 1920]) {
  test(`${width}px: a long guide leaves the target clickable, including a shortened mobile viewport`, async () => {
    const { page, context } = await open(width);
    try {
      await page.setViewportSize({ width, height: 620 });
      await page.evaluate(() => {
        document.querySelector('#logoScreen').style.display = 'none';
        const target = document.createElement('button'); target.id = 'qaTarget'; target.textContent = '公開する';
        target.style.cssText = 'position:fixed;left:16px;top:220px;width:calc(100vw - 32px);height:130px;z-index:99999';
        target.onclick = () => { window.__targetClicks = (window.__targetClicks || 0) + 1; };
        document.body.append(target);
        EmuOnboarding.tools.say({ step: '操作確認', text: '内容と参照元を読んで、届けてよいか確かめよう。'.repeat(12), mode: 'guide', actions: [{ label: 'この画面にもどる', onClick: () => { window.__guideClicks = (window.__guideClicks || 0) + 1; return false; } }] });
        EmuOnboarding.tools.point(target);
      });
      for (const height of [620, 460]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(450);
        const target = await page.locator('#qaTarget').boundingBox(), coach = await page.locator('#obCoach').boundingBox();
        const overlap = Math.max(0, Math.min(target.x + target.width, coach.x + coach.width) - Math.max(target.x, coach.x)) * Math.max(0, Math.min(target.y + target.height, coach.y + coach.height) - Math.max(target.y, coach.y));
        assert.equal(overlap, 0, JSON.stringify({ width, height, target, coach }));
        assert.ok(coach.y >= 0 && coach.y + coach.height <= height + 1, JSON.stringify({ width, height, coach, viewport: await page.evaluate(() => ({ inner: innerHeight, visual: visualViewport.height, offset: visualViewport.offsetTop, cls: document.getElementById('obCoach').className, style: document.getElementById('obCoach').getAttribute('style') })) }));
        await page.locator('#qaTarget').click(); // Actual pointer hit-testing; no force.
        await page.locator('#obCoach .ob-actions button').click(); // Long notes remain scrollable and operable too.
        if ([390, 1280].includes(width)) {
          fs.mkdirSync('/workspace/outputs/onboarding-mobile-flow-20261202', { recursive: true });
          await page.screenshot({ path: `/workspace/outputs/onboarding-mobile-flow-20261202/guide-${width}-${height}.png` });
        }
      }
      assert.equal(await page.evaluate(() => window.__targetClicks), 2);
      assert.equal(await page.evaluate(() => window.__guideClicks), 2);
    } finally { await context.close(); }
  });
}
for (const width of [375, 390, 412, 1280]) {
  test(`${width}px: the door and camera are centred on the open book`, async () => {
    const { page, context } = await open(width);
    try {
      await page.emulateMedia({ reducedMotion: 'no-preference' }); // The shared book FX is intentionally hidden in reduced-motion mode.
      await page.evaluate(() => { EmuOnboarding._book(); });
      await page.locator('.ob-door.on').waitFor({ timeout: 8000 });
      const centres = await page.evaluate(() => {
        const door = document.querySelector('.ob-door'); door.getAnimations().forEach(a => a.finish());
        const r = door.getBoundingClientRect(), stage = document.querySelector('.ob-bfx .bfx-fx__stage').getBoundingClientRect();
        return { door: [r.x + r.width / 2, r.y + r.height / 2], book: [stage.x, stage.y] };
      });
      assert.ok(Math.abs(centres.door[0] - centres.book[0]) < 2 && Math.abs(centres.door[1] - centres.book[1]) < 2, JSON.stringify(centres));
      if ([390, 1280].includes(width)) await page.screenshot({ path: `/workspace/outputs/onboarding-mobile-flow-20261202/door-${width}.png` });
    } finally { await context.close(); }
  });
}
async function passIntro(page) {
  await page.locator('.ob-brand').click(); await page.locator('.ob-bookfx').click();
}
for (const width of [375, 390, 412, 768, 1280, 1440, 1920]) {
  test(`${width}px: real page styles do not cover the preview's Next button; each tap advances once`, async () => {
    const { page, context } = await open(width);
    try {
      await page.locator('#logoScreen').click(); await passIntro(page);
      await page.locator('#obCoach .text', { hasText: '頼れる相棒' }).waitFor();
      assert.equal(await page.locator('.ob-layer:not([hidden])').count(), 1, 'only the preview, no lingering brand/book');
      for (const expected of ['知識', 'パスポート', '使ったことはある']) {
        await page.locator('#obCoach .ob-actions button.primary').click();
        await page.locator('#obCoach .text', { hasText: expected }).waitFor();
      }
      const box = await page.locator('#obCoach').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= 901);
      assert.equal(await page.locator('#spPassportWelcome').count(), 0);
      if ([390, 1440].includes(width)) {
        fs.mkdirSync('/workspace/outputs/onboarding-audit-20261201', { recursive: true });
        await page.screenshot({ path: `/workspace/outputs/onboarding-audit-20261201/preview-${width}.png` });
      }
    } finally { await context.close(); }
  });
}
test('Passport issuance does not stack the legacy welcome dialog over the real Passport explanation', async () => {
  const { page, context } = await open(1440, { entered: true });
  try {
    await passIntro(page);
    await page.locator('#obCoach .text', { hasText: 'おかえり' }).waitFor();
    assert.equal(await page.locator('#spPassportWelcome').count(), 0);
    assert.equal(await page.locator('#spPassport').isVisible(), true);
    await page.locator('#obCoach .ob-actions button.primary').click();
    await page.locator('#obCoach .text', { hasText: '知識を読む' }).waitFor();
    assert.equal(await page.locator('#spPassport').isVisible(), false);
  } finally { await context.close(); }
});
test('Reload after Passport: ignore old device-wide done/introSession flags, replay both scenes then resume chapter ⑥', async () => {
  const { page, context } = await open(390, { entered: true, steps: { s05: 1 } });
  try {
    await page.evaluate(() => { localStorage.setItem('emuOb.done', '1'); sessionStorage.setItem('emuOb.introSession', '1'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await passIntro(page);
    await page.locator('#obCoach .text', { hasText: '知識を読む' }).waitFor();
    assert.equal(await page.locator('.ob-brand,.ob-bookfx').count(), 0);
    assert.equal(await page.locator('#spPassportWelcome').count(), 0);
  } finally { await context.close(); }
});
test('Gift API failure never displays +300 or completes the adventure', async () => {
  const steps = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['s' + String(i + 5).padStart(2, '0'), 1]));
  const { page, context, gifts } = await open(390, { entered: true, steps, giftError: true });
  try {
    await passIntro(page);
    await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await page.locator('#obCoach .primary').click();
    await page.getByRole('button', { name: 'このパスポートで続ける' }).click();
    /* 12/1 夜：だまって止まらず、理由と「もう一度ためす」を出す。+300 は出さない */
    await page.locator('#obCoach .text', { hasText: '渡せなかった' }).waitFor();
    assert.equal(await page.locator('#obCoach .ob-actions button', { hasText: 'もう一度ためす' }).count(), 1);
    assert.equal(gifts(), 1); assert.equal(await page.locator('.ob-gift').count(), 0);
  } finally { await context.close(); }
});

test('Saving progress can be retried without repeating a completed post/action', async () => {
  const { page, context, writes, gifts } = await open(390, { entered: true, steps: { s05: 1 }, stepFailures: 1 });
  try {
    await page.evaluate(() => {
      window.__experiences = 0;
      window.EmuOnboarding.chapters.splice(0, 99, { step: 's06', run: async () => { window.__experiences++; } });
    });
    await passIntro(page);
    await page.locator('#obCoach .ob-actions button', { hasText: '保存をもう一度確認する' }).waitFor();
    assert.equal(await page.evaluate(() => window.__experiences), 1);
    await page.locator('#obCoach .ob-actions button', { hasText: '保存をもう一度確認する' }).click();
    await page.locator('#obCoach').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => window.__experiences), 1);
    assert.deepEqual(writes(), ['s06', 's06']); assert.equal(gifts(), 0);
  } finally { await context.close(); }
});
test('The ordinary Passport invitation remains available outside the adventure', async () => {
  const { page, context } = await open(1280);
  try {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('schoolpark-id', { detail: { isNew: true, schoolParkId: 'SP-COMPONENT-NORMAL' } })));
    await page.locator('#spPassportWelcome').waitFor();
    assert.match(await page.locator('#spPassportWelcome').innerText(), /クエスト #005/);
  } finally { await context.close(); }
});
test('A persistent guide error returns to retry and releases the click blocker', async () => {
  const { page, context, gifts } = await open(390);
  try {
    await page.evaluate(() => {
      document.getElementById('logoScreen').style.display = 'none';
      const button = document.createElement('button'); button.id = 'guideTarget'; button.textContent = '対象';
      button.onclick = () => { window.__clicked = true; }; document.body.append(button);
      window.__ticks = 0;
      EmuOnboarding.dom.guide({ step: '⑪ 検証', text: '検証', find: '#guideTarget', block: true,
        signal() { window.__ticks++; throw new Error('private fixture detail must not be rendered'); }
      }).catch(e => { window.__guideError = e.message; EmuOnboarding.tools.quiet(); });
    });
    await page.waitForFunction(() => window.__guideError);
    assert.equal(await page.evaluate(() => window.__guideError), 'GUIDE_WATCH_FAILED');
    assert.equal(await page.evaluate(() => window.__ticks), 3);
    await page.locator('#guideTarget').click();
    assert.equal(await page.evaluate(() => window.__clicked), true);
    assert.equal(gifts(), 0);
    assert.equal(await page.locator('.ob-spot:not([hidden])').count(), 0);
  } finally { await context.close(); }
});
test('Guide retries stop after three and never mark or grant an unfinished chapter', async () => {
  const { page, context, writes, gifts } = await open(390, { entered: true, steps: { s05: 1 } });
  try {
    await page.evaluate(() => {
      window.__attempts = 0;
      EmuOnboarding.chapters.splice(0, 99, { step: 's11', run: async () => { window.__attempts++; throw new Error('GUIDE_WATCH_FAILED'); } });
    });
    await passIntro(page);
    for (let attempt = 1; attempt <= 3; attempt++) {
      await page.locator('#obCoach .text', { hasText: 'いっしょにやろう' }).waitFor();
      assert.equal(await page.evaluate(() => window.__attempts), attempt);
      await page.locator('#obCoach .primary', { hasText: 'つづける' }).click();
    }
    await page.locator('#obCoach small', { hasText: '画面の切り替え' }).waitFor();
    assert.equal(await page.evaluate(() => window.__attempts), 4);
    assert.deepEqual(writes(), []); assert.equal(gifts(), 0);
  } finally { await context.close(); }
});
test('MyCity: close the real 3D overlay before pointing at the existing room navigation', async () => {
  const { page, context, gifts } = await open(390);
  try {
    await page.evaluate(() => {
      document.getElementById('logoScreen').style.display = 'none'; window.__rooms = 0;
      const host = document.createElement('section'); host.innerHTML = '<nav class="city-nav"><button data-action="page" data-value="my">MY CITY 自分の部屋</button></nav><div id="city-explorer" style="position:fixed;inset:0;z-index:2000;background:#ddd"><button data-shop="close">← City</button></div>';
      document.body.append(host);
      host.querySelector('[data-shop=close]').onclick = () => host.querySelector('#city-explorer').remove();
      host.querySelector('[data-value=my]').onclick = () => { window.__rooms++; const room = document.createElement('div'); room.className = 'sp-city-room'; room.innerHTML = '<div class="room-scene" style="height:120px"><div data-room-instance="reizo">冷蔵庫くん</div></div><div class="room-save"><button>配置を保存する</button></div><aside class="room-panel"><h3>持ち物</h3></aside>'; host.append(room); };
      window.EmuOnboarding.chapters.find(c => c.step === 's15').run().then(() => { window.__roomGuideDone = true; });
    });
    await page.locator('#obCoach .text', { hasText: '← City' }).waitFor();
    await page.locator('[data-shop=close]').click();
    assert.equal(await page.evaluate(() => window.__rooms), 0);
    await page.locator('#obCoach .text', { hasText: 'MY CITY' }).waitFor();
    await page.locator('.city-nav [data-value=my]').click();
    for (const t of ['きみの部屋', '持ち物', '配置を保存する', '自分だけの部屋']) {
      await page.locator('#obCoach .text', { hasText: t }).waitFor();
      await page.locator('#obCoach .ob-actions button.primary').click(); await page.waitForTimeout(200);
    }
    await page.waitForFunction(() => window.__roomGuideDone === true);
    assert.equal(await page.evaluate(() => window.__rooms), 1); assert.equal(gifts(), 0);
  } finally { await context.close(); }
});

for (const input of ['pointer', 'Enter']) test(`SchoolPark remembers one early ${input} while its font is pending`, async () => {
  const {page, context} = await open(390);
  try {
    await page.evaluate(() => {
      window.AudioContext = undefined; window.webkitAudioContext = undefined;
      const timeout = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) => ms === 1500 ? 0 : timeout(fn, ms, ...args);
      document.fonts.load = () => new Promise(resolve => { window.__releaseFont = resolve; });
      EmuOnboarding._brand().then(() => { window.__brandAdvanced = true; });
    });
    await page.locator('.ob-brand').waitFor();
    assert.equal(await page.locator('.ob-brand-word').count(), 0, 'input occurs before font preparation finishes');
    if (input === 'pointer') await page.mouse.click(12, 12);
    else await page.locator('.ob-brand').press('Enter', {noWaitAfter:true});
    await page.evaluate(() => window.__releaseFont([]));
    await page.waitForFunction(() => window.__brandAdvanced === true);
  } finally { await context.close(); }
});
