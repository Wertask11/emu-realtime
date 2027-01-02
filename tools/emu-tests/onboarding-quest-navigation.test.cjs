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
before(async () => { browser = require('./adventure-on.cjs')(await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] })); });
after(async () => { await browser?.close(); });
for (const width of [390, 1440]) for (const screen of ['experiments', 'guild']) {
  test(`${width}px: ${screen}: chapter ⑫ selects #001 in the real Quest screen and opens its actual report action`, async () => {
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
        window.showEmuPractice=()=>{${screen === 'guild' ? 'window.openHall();' : `f.srcdoc='<button data-tour="practice-guild" onclick="parent.openHall()">ギルドの活動を見る →</button>';`}};
        window.spDaoReloadAll=app=>app.setState({guilds:[{id:'learn',short:'LEARN',name:'LEARN',concept:'知識を試す',open:()=>window.openQuests()}]});
        window.openHall=()=>{f.removeAttribute('srcdoc');f.src='/schoolpark/dao.html?screen=logs'};
        window.openQuests=()=>{f.removeAttribute('srcdoc');f.src='/schoolpark/dao.html';f.onload=()=>{
          const timer=setInterval(()=>{const app=f.contentWindow.app;if(!app)return;clearInterval(timer);
            const quests=[{id:'special001',series:'special',questNumber:1,status:'OPEN',title:'特殊 #001 構造解剖'},
              {id:'other',series:'general',questNumber:2,status:'OPEN',title:'#002 別のクエスト'},
              {id:'q001',series:'general',questNumber:1,status:'OPEN',title:'#001 Emuの知識を、やってみる'}];
            const guild={id:'learn',short:'LEARN',quests:[],votes:[]};
            app.setState({screen:'${screen}',curGuild:guild,quests:[]});
            window.__releaseQuests=()=>app.setState({quests,curGuild:{...guild,quests:quests.map(q=>({...q,open:app.openExp(q.id)}))}});},50)}};
        window.spDaoAppSafe=()=>f.contentWindow.app;
        window.openSpTryForm=(id)=>{window.__openedReport=id};
        </script><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script>` });
      const file = path.resolve(PUB, '.' + url.pathname);
      if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' })[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    });
    const page = await context.newPage(); page.setDefaultTimeout(25000);
    page.on('pageerror', e => errors.push(e.message));
    try {
      await page.goto('http://onboarding.test/',{waitUntil:'domcontentloaded'});
      await page.evaluate(() => { EmuOnboarding.chapters.find(c => c.step === 's12').run().catch(e => { window.__chapterError = e.message; }); });
      await page.locator('#obCoach .primary').click({noWaitAfter:true});
      if(screen === 'experiments') {
        await page.locator('#obCoach .step', { hasText: 'ギルドホールへ' }).waitFor();
        await page.frameLocator('#experience').locator('[data-tour="practice-guild"]').click({noWaitAfter:true});
      }
      await page.locator('#obCoach .step', { hasText: 'LEARN の扉' }).waitFor();
      await page.frameLocator('#experience').locator('button.gh-door:visible').filter({hasText:'LEARN'}).click({noWaitAfter:true});
      await page.locator('#obCoach .step', { hasText: '#001' }).waitFor();
      await page.locator('#obCoach .text', { hasText: '読み込んでいるよ' }).waitFor();
      assert.equal(await page.locator('#obCoach .text', { hasText: '並んでいるよ' }).count(), 0);
      await page.getByRole('button', {name:'一覧を読み直す',exact:true}).click({noWaitAfter:true});
      await page.waitForTimeout(9500); // longer than the former auto-reopen interval
      assert.equal(await page.evaluate(()=>window.__chapterError||''),'');
      await page.evaluate(()=>window.__releaseQuests());
      const target = page.frameLocator('#experience').locator('[data-tour="quest-list"]', { hasText: '#001 Emuの知識' });
      await target.click({noWaitAfter:true});
      await page.locator('#obCoach .primary', { hasText: 'わかった' }).click({noWaitAfter:true});
      await page.locator('#obCoach .step', { hasText: 'やってみた記録' }).waitFor();
      await page.frameLocator('#experience').locator('.sp-try-btn').click({noWaitAfter:true});
      await page.waitForFunction(() => window.__openedReport);
      assert.equal(await page.evaluate(() => window.__openedReport), 'q001');
      assert.equal(await page.evaluate(() => window.__chapterError || ''), '');
      assert.deepEqual(errors, []);
    } catch(e) { console.error('Fixture diagnostics',JSON.stringify({errors,step:await page.locator('#obCoach .step').textContent().catch(()=>''),chapter:await page.evaluate(()=>window.__chapterError||'').catch(()=>'' )})); throw e; } finally { await context.close(); }
  });
}
