'use strict';
// Actual dao.html rendering and #001 click handler. Parent navigation/auth/data
// are isolated fixtures; this test does not submit a report or grant rewards.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser.close(); });
for (const width of [390, 1440]) {
  test(`${width}px: chapter ⑫ selects #001 in the real Quest screen and opens its actual report action`, async () => {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    const errors = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'emu-realtime.onrender.com') return route.fulfill({ json: { rollout: 'owner' } });
      if (url.origin !== 'http://onboarding.test') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
        <style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style>
        <iframe id="experience"></iframe><link rel="stylesheet" href="/onboarding/onboarding.css">
        <script>
        const f=document.querySelector('iframe');
        window.showEmuPractice=()=>{f.srcdoc='<button data-tour="practice-guild" onclick="parent.openHall()">ギルドの活動を見る →</button>'};
        window.openHall=()=>{f.srcdoc='<button class="gh-door" onclick="parent.openQuests()">LEARN</button>'};
        window.openQuests=()=>{f.removeAttribute('srcdoc');f.src='/schoolpark/dao.html';f.onload=()=>{
          const timer=setInterval(()=>{const app=f.contentWindow.app;if(!app)return;clearInterval(timer);
            app.setState({screen:'experiments', quests:[
              {id:'other',series:'general',questNumber:2,status:'OPEN',title:'#002 別のクエスト'},
              {id:'q001',series:'general',questNumber:1,status:'OPEN',title:'#001 Emuの知識を、やってみる'}]});},50)}};
        window.spDaoAppSafe=()=>f.contentWindow.app;
        window.openSpTryForm=(id)=>{window.__openedReport=id};
        </script><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script>` });
      const file = path.resolve(PUB, '.' + url.pathname);
      if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' })[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    });
    const page = await context.newPage(); page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    try {
      await page.goto('http://onboarding.test/');
      await page.evaluate(() => { EmuOnboarding.chapters.find(c => c.step === 's12').run().catch(e => { window.__chapterError = e.message; }); });
      await page.locator('#obCoach .primary').click();
      await page.locator('#obCoach .step', { hasText: 'ギルドホールへ' }).waitFor();
      await page.frameLocator('#experience').locator('[data-tour="practice-guild"]').click();
      await page.locator('#obCoach .step', { hasText: 'LEARN の扉' }).waitFor();
      await page.frameLocator('#experience').locator('.gh-door').click();
      await page.locator('#obCoach .step', { hasText: '#001' }).waitFor();
      const target = page.frameLocator('#experience').locator('[data-tour="quest-list"]', { hasText: '#001' });
      await target.click();
      await page.locator('#obCoach .primary', { hasText: 'わかった' }).click();
      await page.locator('#obCoach .step', { hasText: 'やってみた記録' }).waitFor();
      await page.frameLocator('#experience').locator('.sp-try-btn').click();
      await page.waitForFunction(() => window.__openedReport);
      assert.equal(await page.evaluate(() => window.__openedReport), 'q001');
      assert.equal(await page.evaluate(() => window.__chapterError || ''), '');
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });
}
