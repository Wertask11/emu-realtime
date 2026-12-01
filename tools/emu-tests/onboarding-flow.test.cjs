'use strict';
/* はじめての冒険 ⑤〜⑰ を通しで（12/1 オーナー「全部やって」）。
   本物の画面のかわりに、同じ目印（[data-compose]・[data-react="good"]・[data-cheer]・#researchFind・[data-source]・#compareSources・
   #mixGo・#r1Helpful・ギルド/LEARN/やってみる・知恵ライブラリ・3Dの街へ入る・マイCity・聞く）を持つ見本の画面を使う。
   サーバー（/api/emu/onboarding）は見本：投稿・役に立った・応援の数は、見本のボタンを押すと増える。
   - 光る場所を押すと次へ進み、⑧ で 100、⑰ で 300 EMUER の贈り物が出て、最後にミッション帳へ */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PUB = path.join(__dirname, '../../frontend/public');

const PAGE = `<!doctype html><meta charset=utf-8><body style="margin:0;font-family:sans-serif"><div id="app" style="padding:20px;min-height:100vh"></div>
<script>
window.SP_OPERATOR_ADDRS=[]; window.connectedAccount='0x'+'a'.repeat(40); window._chesEntered=true; window.emuAuth={type:'chesFree'};
window.emuAuthHeaders=async()=>({Authorization:'Bearer t'});
window.emuProfileOf=async()=>({displayName:'めんま',avatar:''});
const app=document.getElementById('app'); const show=h=>{app.innerHTML=h;};
const hit=(n)=>fetch('/fake/'+n,{method:'POST'});
window.showEmuFeed=()=>show('<button data-compose onclick="document.getElementById(\\'cmp\\').hidden=false">＋ 知識を届ける</button><div id="cmp" hidden><button onclick="hit(\\'post\\')">🗣️ 冷蔵庫くんと話して書く</button></div> <button data-react="good" onclick="hit(\\'good\\');this.disabled=true">🫶</button> <button data-cheer onclick="hit(\\'cheer\\')">💐 応援</button>');
window.openEmuKnowledgeLab=(v)=>show(v==='research'
  ?'<form id="researchFind" onsubmit="event.preventDefault();document.getElementById(\\'cands\\').innerHTML=\\'<button data-source>研究に使う</button>\\'"><button type="submit">関連する知識を探す</button></form><div id="cands"></div><button id="compareSources" onclick="document.getElementById(\\'comparison\\').hidden=false">選んだ知識を比較する</button><div id="comparison" hidden>比較</div>'
  :'<label data-tour="mix-toggle">掛け合わせる</label><button id="mixGo">混ぜる ⚗️</button>');
window.openSpRoom=()=>show('<button id="r1Helpful" onclick="this.textContent=\\'🫶 役に立った（押しました）\\'">🫶 役に立った</button>');
window.showEmuPractice=()=>show('<article data-tour="guild-entry"><button onclick="show(\\'<button>LEARN</button><div>#001 Emuの知識</div><button>やってみる</button>\\')">ギルドへ</button></article>');
window.showEmuWisdom=()=>show('<button>自分の知恵</button>');
window.showEmuCity=()=>show('<button onclick="show(\\'<canvas width=300 height=200 style=&quot;background:#123&quot;></canvas><button>マイCity</button>\\')">3Dの街へ入る ↗</button>');
window.spReizoOpen=()=>show('<button>聞く</button>');
</script>
<link rel=stylesheet href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script>`;

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

test('⑤ パスポート（すでにある人）→ ⑥〜⑯ 光る所を押して進む → ⑧ 100・⑰ 300 EMUER → ミッション帳', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const S = { steps: {}, n: { post: 0, good: 0, cheer: 0 }, gifts: [] };
  const mission = () => [{ id: 'post1', n: S.n.post, goal: 1 }, { id: 'good10', n: S.n.good, goal: 10 }, { id: 'cheer3', n: S.n.cheer, goal: 3 }].map(m => ({ ...m, title: m.id, desc: '', reward: 30, state: m.n >= m.goal ? 'ready' : 'open' }));
  await ctx.route('https://emu-realtime.onrender.com/**', async r => {
    const u = new URL(r.request().url()), p = u.pathname.replace('/api/emu/onboarding', ''), body = r.request().postDataJSON?.() || {};
    let v = {};
    if (p === '/rollout') v = { rollout: 'all' };
    else if (p === '/me') v = { onboarding: { steps: S.steps, done: false }, missions: mission(), earned: 0, cap: 1000 };
    else if (p === '/step') { S.steps[body.step] = 1; v = { onboarding: { steps: S.steps } }; }
    else if (p === '/gift') { S.gifts.push(body.kind); v = { ok: true, amount: body.kind === 'gift100' ? 100 : 300 }; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(v), headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route('http://emu.test/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PAGE });
    if (u.pathname.startsWith('/fake/')) { S.n[u.pathname.slice(6)]++; return r.fulfill({ body: '{}' }); }
    const f = path.join(PUB, u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.addInitScript(() => { sessionStorage.setItem('emuOb.introSession', '1'); });
    await page.goto('http://emu.test/');
    const next = async () => { await page.locator('#obCoach .ob-actions button.primary').first().click(); await page.waitForTimeout(250); };
    const text = () => page.locator('#obCoach .text').innerText();
    const press = async (sel) => { const el = page.locator(sel).first(); await el.waitFor({ timeout: 8000 }); await page.locator('.ob-spot:not([hidden])').waitFor({ timeout: 8000 }); await page.waitForTimeout(300); await el.click(); };
    await page.locator('#obCoach:not([hidden])').waitFor({ timeout: 8000 });
    assert.match(await text(), /おかえり/, 'パスポートのある人は名前・画像を聞き直さない');
    await next();
    /* ⑥ 投稿 */
    await page.locator('#obCoach .text', { hasText: '知識を読む' }).waitFor({ timeout: 15000 }); await next();
    assert.match(await text(), /ひとつ届けてみよう/); await next();
    await page.locator('.ob-spot:not([hidden])').waitFor({ timeout: 5000 });   // 押すところが光る
    await press('[data-compose]');
    await page.locator('#obCoach .text', { hasText: '話して書く' }).waitFor();
    await press('text=冷蔵庫くんと話して書く');
    await page.locator('#obCoach .text', { hasText: 'とどいたよ' }).waitFor({ timeout: 15000 }); await next();
    /* ⑦ 役に立った */
    await press('[data-react="good"]');
    await page.locator('#obCoach .text', { hasText: 'おくれた' }).waitFor(); await next();
    /* ⑧ 応援 → 100 EMUER */
    assert.match(await text(), /応援/); await next();
    await page.locator('.ob-gift', { hasText: '+100 EMUER' }).waitFor();
    await page.click('.ob-gift button');
    await press('[data-cheer]');
    await page.locator('#obCoach .text', { hasText: '💐' }).waitFor({ timeout: 15000 }); await next();
    /* ⑨ 研究 */
    assert.match(await text(), /ナレッジラボ/); await next();
    await press('#researchFind button[type=submit]');
    await press('[data-source]');
    await press('#compareSources');
    await page.locator('#obCoach .text', { hasText: 'いい研究' }).waitFor(); await next();
    /* ⑩ かけ合わせる */
    await press('#mixGo');
    await page.locator('#obCoach .text', { hasText: '混ざった' }).waitFor(); await next();
    /* ⑪ ナレッジテキスト */
    await press('#r1Helpful');
    await page.locator('#obCoach .text', { hasText: '📘' }).waitFor(); await next();
    /* ⑫ ギルド → LEARN → やってみる */
    assert.match(await text(), /試してこそ/); await next();
    await press('[data-tour="guild-entry"] button');
    await press('text=LEARN');
    await press('text=やってみる');
    await page.locator('#obCoach .text', { hasText: '挑戦スタート' }).waitFor(); await next();
    /* ⑬ 知恵ライブラリ */
    await press('text=自分の知恵');
    await page.locator('#obCoach .text', { hasText: '📚' }).waitFor(); await next();
    /* ⑭ City：入って、少し歩く */
    await press('text=3Dの街へ入る');
    await page.locator('canvas').waitFor();
    await page.locator('canvas').click(); for (const k of ['w', 'w', 'a', 'd']) await page.keyboard.press(k);
    await page.locator('#obCoach .text', { hasText: 'じょうず' }).waitFor({ timeout: 10000 }); await next();
    /* ⑮ マイCity */
    assert.match(await text(), /マイCity/); await next();
    await press('text=マイCity');
    await page.locator('#obCoach .text', { hasText: '🏠' }).waitFor(); await next();
    /* ⑯ 聞く */
    await press('text=聞く');
    await page.locator('#obCoach .text', { hasText: '🧊' }).waitFor(); await next();
    /* ⑰ 300 EMUER */
    await page.locator('.ob-gift', { hasText: '+300 EMUER' }).waitFor({ timeout: 8000 });
    await page.click('.ob-gift button');
    assert.match(await text(), /ミッション/);
    await page.locator('#obCoach .ob-actions button.primary').click();
    await page.locator('.emm', { hasText: 'ミッション帳' }).waitFor();
    assert.deepEqual(S.gifts, ['gift100', 'complete300']);
    assert.deepEqual(Object.keys(S.steps).sort(), ['s05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16']);
    assert.equal(await page.evaluate(() => localStorage.getItem('emuOb.done')), '1');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
