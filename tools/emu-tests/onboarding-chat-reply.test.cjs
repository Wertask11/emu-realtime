'use strict';
// Native knowledge composer + conversation script + chapter ⑥. Only the parent
// interview/save replies are fixtures: no production auth, generation or posts.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public');
const OUT = process.env.EMU_TEST_OUTPUT_DIR || '/workspace/outputs/onboarding-chat-reply-20261203';
let browser;
before(async () => { browser = require('./adventure-on.cjs')(await chromium.launch({args: ['--no-sandbox']})); fs.mkdirSync(OUT, {recursive:true}); });
after(async () => { await browser?.close(); });

function bootstrap() {
  const frame = document.getElementById('emuKnowledgeFrame');
  window.__requests = [];
  window.showEmuFeed = () => { window.__feedCalls = (window.__feedCalls || 0) + 1; };
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    const m = e.data;
    if (m.type === 'emu-knowledge-interview') {
      window.__requests.push(m);
      if (m.mode === 'ask') {
        const n = window.__requests.filter(r => r.mode === 'ask').length;
        setTimeout(() => frame.contentWindow.postMessage({type:'emu-knowledge-interview-result', requestId:m.requestId, ok:true, ready:n > 1,
          reply:`返信${n}：朝ごはんを作ったんだね。どんな工夫をしたの？\n${'そのとき気づいたことも、もう少し聞かせてね。'.repeat(5)}`}, location.origin), 700);
      } else {
        frame.contentWindow.postMessage({type:'emu-knowledge-interview-result', requestId:m.requestId, ok:true,
          title:'朝ごはんの工夫', body:'弱火で作ると、おいしくできた。', tags:['朝ごはん']}, location.origin);
      }
    }
    if (m.type === 'emu-knowledge-publish') {
      window.__saved = m;
      frame.contentWindow.postMessage({type:'emu-knowledge-save-result', requestId:m.requestId, ok:true}, location.origin);
      frame.contentWindow.postMessage({type:'emu-knowledge-post-added',post:{id:'fixture-post'}}, location.origin);
    }
  });
}

async function open(width, height) {
  const context = await browser.newContext({viewport:{width,height}, isMobile:width < 700, hasTouch:true, reducedMotion:'reduce'});
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'https://chat.test') return route.fulfill({json:{rollout:'owner'}});
    if (u.pathname.startsWith('/api/')) return route.fulfill({json:{items:[]}});
    if (u.pathname === '/') return route.fulfill({contentType:'text/html', body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:64px}iframe{display:block;width:100%;height:calc(100dvh - 128px);border:0}footer{height:64px}</style><header>Emu forS</header><iframe id="emuKnowledgeFrame" data-ready="true" src="/knowledge.html"></iframe><footer>知識を読む</footer><script>(${bootstrap.toString()})()</script><link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script>`});
    const file = path.resolve(PUB, '.' + u.pathname);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({status:404,body:''});
    // The production shell dresses this frame after load with the same theme.
    const body = u.pathname === '/knowledge.html'
      ? fs.readFileSync(file,'utf8').replace('</head>','<link rel="stylesheet" href="/emu-theme/emu-ehon.css"><script defer src="/emu-theme/emu-ehon.js"></script></head>')
      : fs.readFileSync(file);
    return route.fulfill({contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'})[path.extname(file)] || 'application/octet-stream',body});
  });
  const page = await context.newPage(); page.setDefaultTimeout(12000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://chat.test/', {waitUntil:'domcontentloaded'});
  const F = page.frameLocator('#emuKnowledgeFrame');
  await F.locator('[data-talk-open]').waitFor({state:'attached'});
  await page.evaluate(() => {
    EmuOnboarding.chapters.find(c => c.step === 's06').run().then(() => window.__completed = true).catch(e => window.__error = e.message);
  });
  const next = async () => { await page.locator('#obCoach .ob-actions button.primary').click(); };
  await page.locator('#obCoach .text', {hasText:'みんなの「やってみた」'}).waitFor();
  assert.equal(await page.locator('#obCoach img.ob-fridge').evaluate(el => getComputedStyle(el).animationName),'none','the mascot does not bob repeatedly');
  await next();
  await page.locator('#obCoach .text', {hasText:'ひとつ届けて'}).waitFor(); await next();
  await page.locator('#obCoach .text', {hasText:'＋ 知識を届ける'}).waitFor();
  if (width === 375) {
    const count = await page.evaluate(() => window.__feedCalls);
    await page.getByRole('button',{name:'この画面にもどる',exact:true}).click();
    await page.waitForFunction(count => window.__feedCalls > count, count);
    await page.waitForTimeout(600);
    assert.match(await page.locator('#obCoach .text').innerText(), /＋ 知識を届ける/, 'reopening never replaces the active guide with a stranded loading message');
  }
  await F.locator('[data-compose]').first().click();
  await page.locator('#obCoach .step', {hasText:'⑥ テーマ'}).waitFor();
  await F.locator('[data-compose-theme="経験"]').click();
  await page.locator('#obCoach .step', {hasText:'⑥ 話して書く'}).waitFor();
  await F.locator('[data-talk-open]').click();
  await F.locator('[data-ob-inline-guide]').waitFor();
  return {page,context,F,next,errors};
}

async function readableReply(page, F, number) {
  const reply = F.locator('[data-talk-log] > div').filter({hasText:`返信${number}：`});
  await reply.waitFor();
  await reply.scrollIntoViewIfNeeded();
  const r = await reply.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(r.y >= 63 && r.y < viewport.height - 64, JSON.stringify(r));
  assert.equal(await page.locator('#obCoach').isVisible(), false, 'no floating guide above the conversation');
  assert.equal(await page.locator('.ob-spot-shade:not([hidden]), .ob-dim:not([hidden])').count(), 0, 'no dim mask on replies');
  assert.equal(await reply.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(20, r.height / 2));
    return el.contains(hit);
  }), true, 'the reply itself receives pointer hits');
}

for (const [width,height] of [[375,740],[390,740],[412,915],[1280,800]]) {
  test(`${width}px: delayed replies remain readable through multiple turns, then explicitly summarize, use and publish`, async () => {
    const {page,context,F,next,errors} = await open(width,height);
    try {
      const note = F.locator('[data-ob-inline-guide]');
      assert.equal(await note.getAttribute('open'), null, 'long instructions start collapsed');
      await F.locator('[data-talk-input]').fill('朝ごはんを作った');
      await F.locator('[data-talk-send]').tap();
      await readableReply(page,F,1);
      assert.equal(await F.locator('[data-talk-preview]').isVisible(), false);
      if (width === 390) {
        await page.screenshot({path:path.join(OUT,'reply-390.png')});
        await page.setViewportSize({width,height:440}); // keyboard-sized visible area
      }
      await F.locator('[data-talk-input]').fill('弱火にして、ゆっくり焼いた');
      await F.locator('[data-talk-send]').tap();
      await readableReply(page,F,2);
      assert.equal(await page.evaluate(() => window.__requests.filter(r => r.mode === 'draft').length), 0, 'a ready reply never auto-summarizes');
      if (width === 390) {
        await page.screenshot({path:path.join(OUT,'reply-short-390.png')});
        await page.setViewportSize({width,height});
      }
      await F.locator('[data-talk-draft]').tap();
      await page.locator('#obCoach .step', {hasText:'案を使う'}).waitFor();
      assert.equal(await note.count(),0,'inline guidance is removed at the next instruction');
      await F.locator('[data-talk-use]').click();
      for (const text of ['ここがタイトル','ここが本文','ここはタグ']) {
        await page.locator('#obCoach .text',{hasText:text}).waitFor(); await next();
      }
      await page.locator('#obCoach .step',{hasText:'整えてもらう'}).waitFor(); await next();
      await page.locator('#obCoach .text',{hasText:'じゅんびできた'}).waitFor();
      await F.locator('#publish').click();
      await page.locator('#obCoach .text',{hasText:'やってみよう」になるかも'}).waitFor(); await next();
      await page.waitForFunction(() => window.__completed);
      assert.ok(await page.evaluate(() => window.__saved));
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  });
}

test('the inline instructions can expand and choose writing manually without losing entered text', async () => {
  const {page,context,F,errors} = await open(390,740);
  try {
    await page.locator('header').tap();
    assert.equal(await page.locator('.ob-nudge').count(),0,'blocked taps do not shake the guide');
    assert.equal(await page.locator('#obCoach img.ob-fridge').evaluate(el => getComputedStyle(el).animationName),'none');
    await F.locator('#title').fill('自分で書いた題名');
    await F.locator('[data-ob-inline-guide] summary').tap();
    await F.locator('[data-ob-inline-guide]').getByRole('button',{name:'自分で書く',exact:true}).tap();
    await page.locator('#obCoach .text',{hasText:'ここがタイトル'}).waitFor();
    assert.equal(await F.locator('#title').inputValue(),'自分で書いた題名');
    assert.equal(await F.locator('[data-ob-inline-guide]').count(),0);
    assert.equal(await page.evaluate(() => window.__requests.length),0);
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
});
