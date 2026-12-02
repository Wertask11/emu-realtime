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

// Component fixtures deliberately model successful and unsuccessful operations; this is not Production acceptance.
function fixtureBootstrap() {
  window.EmuObLink={status:async()=>({ok:true,schoolParkId:'SP-FIXTURE',methods:{line:true}}),result:()=>null,clearResult(){}};
  window.SP_OPERATOR_ADDRS = []; window.connectedAccount = '0x' + 'a'.repeat(40); window._chesEntered = true; window.emuAuth = { type: 'chesFree' };
  window.emuAuthHeaders = async () => ({ Authorization: 'Bearer component-fixture' });
  window.emuProfileOf = async () => ({ displayName: 'めんま', avatar: '' });
  window.openSpPassport = async () => { const p = document.createElement('div'); p.id = 'spPassport'; p.innerHTML = '<div data-tour="pp-id"><div class="spp-num-val">SP-FIXTURE</div></div>'; document.body.append(p); };
  window.closeSpPassport = () => document.querySelector('#spPassport')?.remove();
  const hit = n => fetch('/fake/' + n, { method: 'POST' });
  const send = (type, data = {}) => document.querySelector('iframe').contentWindow.postMessage({ type, ...data }, location.origin);
  const show = h => { const f = document.querySelector('iframe'); f.contentDocument.body.innerHTML = h; return f.contentDocument; };
  window.showEmuFeed = () => {
    const doc = show('<button id="sideReizo">冷蔵庫くん</button><button data-compose>＋ 知識を届ける</button><form id="cmp" hidden><details id="composeThemeFold"><summary>テーマ：<b data-theme-now>経験</b></summary><div id="composeThemes"><button type="button" class="active" aria-pressed="true">経験</button><button type="button" id="th2" aria-pressed="false">失敗</button></div></details><input id="title" required aria-label="タイトル"><textarea id="body"></textarea><input id="tags"><button type="button" data-proofread>🧊 冷蔵庫くんに整えてもらう</button><button type="button" id="talk">🗣️ 冷蔵庫くんと話して書く</button><div data-talk-panel hidden><div data-talk-log></div><textarea data-talk-input></textarea><button type="button" data-talk-send>送る</button><button type="button" id="matome" data-talk-draft>📝 投稿用にまとめて</button><div data-talk-preview hidden>案<button type="button" data-talk-use>この案を使う</button></div></div><button id="publish">知識を届ける</button></form><button data-react="good">役に立った</button><button data-cheer>💐 応援</button>');
    doc.querySelector('[data-compose]').onclick = () => { doc.querySelector('form').hidden = false; };
    doc.querySelector('#sideReizo').onclick = () => window.spReizoOpen();
    const P = doc.querySelector('[data-talk-panel]'), L = doc.querySelector('[data-talk-log]'), row = (me, t) => { const r = doc.createElement('div'); if (me) r.setAttribute('style', 'display:flex;justify-content:flex-end'); r.textContent = t; L.append(r); };
    doc.querySelector('#talk').onclick = () => { P.hidden = false; row(false, 'いっしょに書こう'); };
    doc.querySelector('[data-talk-send]').onclick = () => { const v = doc.querySelector('[data-talk-input]').value.trim(); if (!v) return; row(true, v); setTimeout(() => row(false, 'いいね！'), 300); };
    doc.querySelector('[data-talk-draft]').onclick = () => { if (!L.querySelector('[style]')) { row(false, 'まずは話してみてね'); return; } doc.querySelector('[data-talk-preview]').innerHTML = '<div data-talk-preview-title>あいさつ</div><div data-talk-preview-body>よろしくお願いします</div><button data-talk-use>この案を使う</button>'; doc.querySelector('[data-talk-preview]').hidden = false; doc.querySelector('[data-talk-use]').onclick = () => { doc.querySelector('#title').value = 'はじめまして'; doc.querySelector('#body').value = 'よろしくね'; doc.querySelector('[data-talk-preview]').hidden = true; }; };
    doc.querySelector('[data-talk-use]').onclick = () => { doc.querySelector('#title').value = 'はじめまして'; doc.querySelector('#body').value = 'よろしくね'; doc.querySelector('[data-talk-preview]').hidden = true; };
    doc.querySelector('form').onsubmit = e => { e.preventDefault(); hit('post').then(() => send('emu-knowledge-post-added', { post: { id: Date.now() } })); };
    doc.querySelector('[data-react]').onclick = () => hit('good').then(() => send('emu-knowledge-reaction-result', { ok: true }));
    doc.querySelector('[data-cheer]').onclick = () => { let b = doc.querySelector('[data-cheer-amount]'); if (!b) { b = doc.createElement('button'); b.dataset.cheerAmount = '1'; b.textContent = '1 EMUER'; doc.body.append(b); b.onclick = () => hit('cheer'); } };
  };
  window.openEmuKnowledgeLab = v => {
    const doc = show(v === 'research' ? '<button id="otherFeature">ほかの機能</button><form id="researchFind"><div id="researchFields"><label><input type="checkbox" value="a">美容</label><label><input type="checkbox" value="b">教育</label><label><input type="checkbox" value="c">心理</label></div><button type="submit">関連する知識を探す</button></form><div id="researchCandidates"></div><div id="selectedSources"></div><button id="compareSources">選んだ知識を比較する</button><div id="comparison" hidden>比較結果</div>' : '<label data-tour="mix-toggle"><input type="checkbox" id="mixMode">掛け合わせる</label><button id="mixGo">混ぜる ⚗️</button><div id="mixStage" class="burst done" hidden><div class="mix-result">発見</div></div>');
    if (v === 'research') {
      doc.querySelector('#otherFeature').onclick = () => { window.__other = 1; };
      doc.querySelector('form').onsubmit = e => { e.preventDefault(); doc.querySelector('#researchCandidates').innerHTML = '<article class="card"><button data-source="p1">研究に使う</button></article><article class="card"><button data-source="p2">研究に使う</button></article>';
        doc.querySelectorAll('[data-source]').forEach(b => b.onclick = () => { b.textContent = '研究に選択済み'; doc.querySelector('#selectedSources').insertAdjacentHTML('beforeend', '<p><button data-remove-source="' + b.dataset.source + '">外す</button></p>'); }); };
      doc.querySelector('#compareSources').onclick = () => { doc.querySelector('#comparison').hidden = false; };
    } else doc.querySelector('#mixGo').onclick = () => { const st = doc.querySelector('#mixStage'); st.className = 'mix-stage lab mixing'; st.hidden = false; setTimeout(() => { st.className = 'mix-stage lab burst done'; st.innerHTML = '<div class="mix-result"><p>混ぜてできた仮説</p><div id="mixActions"><button data-act="private">自分だけに保存</button><button data-act="public">公開する</button><p id="mixActMsg"></p></div></div>'; st.querySelector('[data-act="public"]').onclick = () => { const msg = st.querySelector('#mixActMsg'); window.__publishAttempts = (window.__publishAttempts || 0) + 1; msg.className = window.__publishAttempts === 1 ? 'error' : ''; msg.textContent = window.__publishAttempts === 1 ? '保存できませんでした' : '公開しました！みんなの新しい発見に載りました。'; }; }, 2500); };
  };
  window.showEmuRequests = () => { const doc = show('<button id="labBtn">Knowledge Lab</button><button class="emu-text-entry">Knowledge Textを開く →</button>'); doc.querySelector('.emu-text-entry').onclick = () => window.openSpRoom(); doc.querySelector('#labBtn').onclick = () => { window.__lab = 1; }; };
  window.openSpRoom = () => {
    const doc = show('<div class="mode-btns"><div class="card" id="mMoney">マネーリテラシー</div><div class="card">ネットリテラシー</div></div><div id="list"><button class="bfx-book" id="book1">増やし方</button></div><ul id="subList"></ul><div id="detailBody"></div>');
    doc.querySelector('#book1').onclick = () => { doc.querySelector('#list').innerHTML = ''; doc.querySelector('#detailBody').innerHTML = '<p>本文</p><button id="r1Helpful">🫶 役に立った</button><small id="r1HelpfulMsg"></small>';
      doc.querySelector('#r1Helpful').onclick = e => { e.target.textContent = '🫶 役に立った（押しました）'; }; };
  };
  window.spDaoAppSafe = () => ({ state: { quests: [{ id: 'q001', series: 'general', questNumber: 1 }] } });
  window.showEmuPractice = () => {
    const doc = show('<button id="otherQ">クエストの内容を見る</button><div data-tour="guild-entry"><button data-tour="practice-guild">ギルドの活動を見る →</button></div>');
    doc.querySelector('#otherQ').onclick = () => { window.__otherQ = 1; };
    doc.querySelector('[data-tour="practice-guild"]').onclick = () => {
      const hall = show('<button class="gh-door" id="dWork">WORK</button><button class="gh-door" id="dLearn"><span class="gh-name">LEARN</span></button>');
      hall.querySelector('#dLearn').onclick = () => { const q = show('<button id="q001">#001 Emuの知識</button>'); q.querySelector('#q001').onclick = () => {
        const page = show('<h2>#001 Emuの知識を、やってみる</h2><button id="accept">このクエストを受ける</button><button class="sp-try-btn">書く</button>');
        page.querySelector('.sp-try-btn').onclick = () => {
          const sh = document.createElement('div'); sh.id = 'spTrySheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
          sh.innerHTML = '<div id="stPicked" hidden>選んだ</div><div id="stPickWrap"><input id="stSearch"><div id="stResults"><button id="pick1">先輩の知識</button></div></div><textarea id="stDid"></textarea><textarea id="stStuck"></textarea><textarea id="stFound"></textarea><button id="stSubmit">記録する</button>';
          document.body.append(sh);
          sh.querySelector('#pick1').onclick = () => { sh.querySelector('#stPicked').hidden = false; };
          sh.querySelector('#stSubmit').onclick = () => { hit('try'); sh.remove(); const c = document.createElement('div'); c.id = 'spWisdomCelebrate'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.innerHTML = '<h2>知恵が、ひとつ残りました</h2><button class="spwc-primary">知恵ライブラリで見る</button>'; c.querySelector('button').onclick = () => { c.hidden = true; }; document.body.append(c); };
        };
      }; };
    };
  };
  window.showEmuWisdom = () => { const doc = show('<button aria-pressed="false">自分の知恵だけ</button><div data-tour="wisdom-card">朝5分なら続けやすい</div>'); doc.querySelector('button').onclick = e => e.target.setAttribute('aria-pressed', 'true'); };
  window.showEmuCity = () => {
    const doc = show('<nav class="city-nav"><button data-action="page" data-value="my">MY CITY</button></nav><button id="enter3d">3Dの街へ入る</button>');
    doc.querySelector('#enter3d').onclick = () => {
      const ex = doc.createElement('div'); ex.id = 'city-explorer'; ex.innerHTML = '<button data-shop="close">← City</button><canvas class="cs-canvas" width=300 height=200 style="background:#123"></canvas>'; doc.body.append(ex);
      const canvas = ex.querySelector('canvas'); canvas.dataset.position = JSON.stringify({ x: 0, z: 0 }); canvas.onclick = () => { canvas.dataset.position = JSON.stringify({ x: 3, z: 0 }); };
      ex.querySelector('[data-shop="close"]').onclick = () => ex.remove();
    };
    doc.querySelector('[data-value="my"]').onclick = () => show('<section class="sp-city-room"><h2>自分の部屋</h2><div class="room-scene" style="height:180px;background:#fee"><div data-room-instance>冷蔵庫くん</div></div><div class="room-save"><button>配置を保存する</button></div><aside class="room-panel"><h3>持ち物</h3><p>机・椅子・冷蔵庫くん</p></aside></section>');
  };
  window.auth = { currentUser: { uid: 'fixture', isAnonymous: false } };
  { const box = document.createElement('div'); box.id = 'spReizoPanel'; box.hidden = true; box.style.cssText = 'position:fixed;z-index:10060;right:10px;bottom:10px;width:320px;height:470px;background:#fff;overflow:auto';
    box.innerHTML = '<div class="sp-reizo-header" style="display:flex;padding:10px"><img src="/assets/mascot.jpg" width="24"><div><div class="sp-reizo-header-title">冷蔵庫くん</div></div></div><div id="spReizoMessages"><div class="sp-reizo-msg sp-reizo-msg-bot">こんにちは<div id="spReizoOpening"><button>EMUERは？</button></div></div></div><input id="spReizoInput"><button id="askSend">送信</button>';
    document.body.append(box); box.querySelector('#askSend').onclick = () => { box.querySelector('#spReizoMessages').insertAdjacentHTML('beforeend', '<div class="sp-reizo-msg sp-reizo-msg-user">EMUERってなに？</div><div class="sp-reizo-msg sp-reizo-msg-bot">この街で応援に使えます</div>'); };
    window.spReizoOpen = () => { box.hidden = false; box.classList.add('open'); };
    window.spReizoClose = () => { box.classList.remove('open'); box.hidden = true; };
  }
  window._spReizoAppendMsg = text => { const el = document.createElement('div');el.className='sp-reizo-msg sp-reizo-msg-bot';const bubble=document.createElement('div');bubble.className='sp-reizo-bubble';bubble.textContent=text;el.append(bubble);document.getElementById('spReizoMessages').append(el);return el; };
  window.ReizoTourScreen = () => 'emu-feed';

}
const PAGE = '<!doctype html><meta charset=utf-8><body style="margin:0;font-family:sans-serif"><iframe name="experience" id="experience" style="width:100%;height:90vh;border:0"></iframe><script>(' + fixtureBootstrap.toString() + ')()</script><link rel=stylesheet href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script><link rel=stylesheet href="/tour/reizo-tour.css"><script src="/tour/reizo-tour.js"></script><script>ReizoTour.register("emu-feed",[{target:"#experience",label:"読む",text:"読む画面の案内"},{target:"#experience",label:"届ける",text:"投稿の案内"}]);</script><script src="/reizo/request-chat.js"></script><script src="/reizo/mode-switch.js"></script><script src="/reizo-float.js"></script>';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

// Enter is the documented SchoolPark screen input. Do not wait for unrelated
// iframe navigations after it; the book may also finish automatically in 10s.
async function enterAdventure(page) {
  await page.locator('.ob-brand').press('Enter', { noWaitAfter: true });
  await page.waitForFunction(() => document.querySelector('.ob-bookfx') || document.querySelector('#obCoach:not([hidden])'));
  if (await page.locator('.ob-bookfx').count()) {
    const box = await page.locator('.ob-bookfx').boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
}
async function experienceReizo(page) {
  const next = async () => { await page.locator('#obCoach .ob-actions button.primary').click(); await page.waitForTimeout(250); };
    await page.locator('#obCoach .text', { hasText: 'ひとつずつ触って' }).waitFor(); await next();
    await page.frameLocator('#experience').locator('#sideReizo').click();
    await page.locator('#obCoach .text', { hasText: '上の帯をつかんで' }).waitFor();
    await page.locator('#spReizoPanel .emu-float-handle').waitFor();
    const beforeMove = await page.locator('#spReizoPanel').boundingBox();
    await page.locator('#spReizoPanel .emu-float-handle').press(beforeMove.y <= 8 ? 'ArrowDown' : 'ArrowUp');
    const afterMove = await page.locator('#spReizoPanel').boundingBox();
    assert.ok(Math.abs(afterMove.y - beforeMove.y) >= 5, 'actual floating header moves the window');
    const resize = page.locator('.emu-float-resize:not([hidden])').first();
    await resize.press('ArrowLeft');
    assert.ok((await page.locator('#spReizoPanel').boundingBox()).width < afterMove.width, 'actual resize control changes width');
    await next();
    await page.locator('#obCoach .text', { hasText: 'ボタンを押すだけ' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '聞いてみよう' }).waitFor();
    await page.locator('#spReizoInput').fill('EMUERってなに？');
    await page.locator('#askSend').click();
    await page.locator('#obCoach .text', { hasText: 'こんなふうに' }).waitFor(); await next();
    await page.locator('#obCoach .step', { hasText: '切り替える' }).waitFor(); await page.locator('#spReizoPanel .sp-reizo-mode').click();
    await page.locator('#obCoach .step', { hasText: '⑯ 頼む' }).waitFor(); await page.locator('#spReizoPanel [data-mode=request]').click();
    await page.locator('#obCoach .text', { hasText: '今回は開いて見るだけ' }).waitFor();
    const beforeDemo = await page.locator('#spReizoMessages>*').count();
    await page.locator('#spReizoMessages .rq-row button').first().click({ force: true });
    assert.equal(await page.locator('#spReizoMessages>*').count(), beforeDemo, 'read-only tutorial does not dispatch even a demo request');
    assert.deepEqual(await page.locator('#spReizoInput').evaluate(input => ['Tab','Enter'].map(key => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))), [true, false], 'keyboard navigation stays available, while sending is blocked');
    await next();
    await page.locator('#obCoach .step', { hasText: '切り替える' }).waitFor(); await page.locator('#spReizoPanel .sp-reizo-mode').click();
    await page.locator('#obCoach .step', { hasText: '⑯ ガイド' }).waitFor(); await page.locator('#spReizoPanel [data-mode=guide]').click();
    await page.locator('#rk-tour .rk-primary:visible, #rk-tour .rk-mini-next:visible').first().click();
    await page.locator('#rk-tour .rk-close').click();
    await page.locator('#obCoach .text', { hasText: '使い分けられたね' }).waitFor(); await next();
    assert.equal(await page.locator('#spReizoPanel').isVisible(), false, '⑰ の前に冷蔵庫くんの窓を閉じる');

}

test('⑤ パスポート（すでにある人）→ ⑥〜⑯ 光る所を押して進む → ⑧ 100・⑰ 300 EMUER → ミッション帳', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const S = { steps: {}, n: { post: 0, good: 0, cheer: 0, try: 0 }, gifts: [] };
  const mission = () => [{ id: 'post1', n: S.n.post, goal: 1 }, { id: 'good10', n: S.n.good, goal: 10 }, { id: 'cheer3', n: S.n.cheer, goal: 3 }].map(m => ({ ...m, title: m.id, desc: '', reward: 30, state: m.n >= m.goal ? 'ready' : 'open' }));
  await ctx.route('https://emu-realtime.onrender.com/**', async r => {
    const u = new URL(r.request().url()), p = u.pathname.replace('/api/emu/onboarding', ''), body = r.request().postDataJSON?.() || {};
    let v = {};
    if (p === '/rollout') v = { rollout: 'all' };
    else if (p === '/me') v = { linked: true, guest: false, onboarding: { steps: S.steps, done: false }, missions: mission(), earned: 0, cap: 1000 };
    else if (p === '/progress') v = { ok:true, completed: u.searchParams.get('step') === 's08' ? S.n.cheer > 0 : S.n.try > 0 };
    else if (p === '/step') { S.steps[body.step] = 1; v = { onboarding: { steps: S.steps } }; }
    else if (p === '/finish') { S.farewellVersion = 2; v = { ok: true, onboarding: { steps: S.steps, farewellVersion: 2, linkReviewVersion: 2 } }; }
    else if (p === '/gift') { S.gifts.push(body.kind); v = { ok: true, created: true, amount: body.kind === 'gift100' ? 100 : 300 }; }
    else if (p === '/api/emu/gifts/me') v = { ok: true, balance: 400 };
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
    await page.goto('http://emu.test/', {waitUntil:'domcontentloaded'});
    const next = async () => { await page.locator('#obCoach .ob-actions button.primary').first().click(); await page.waitForTimeout(250); };
    const text = () => page.locator('#obCoach .text').innerText();
    const press = async (sel) => { const el = page.frameLocator('#experience').locator(sel).first(); await el.waitFor({ timeout: 8000 }); await page.locator('.ob-spot:not([hidden])').waitFor({ timeout: 8000 }); await page.waitForTimeout(300); await el.click(); };
    await enterAdventure(page);
    await page.locator('#obCoach:not([hidden])').waitFor({ timeout: 8000 });
    assert.match(await text(), /おかえり/, 'パスポートのある人は名前・画像を聞き直さない');
    await next();
    /* ⑥ 投稿 */
    await page.locator('#obCoach .text', { hasText: '知識を読む' }).waitFor({ timeout: 15000 }); await next();
    assert.match(await text(), /ひとつ届けてみよう/); await next();
    await page.locator('.ob-spot:not([hidden])').waitFor({ timeout: 5000 });   // 押すところが光る
    await press('[data-compose]');
    /* 12/1 夜 オーナー：テーマを選ぶ → 今回は特別に「話して書く」→ タイトル・本文・タグを確かめる（空なら進めない）→ 整えてもらうの紹介 → 届ける */
    const F = page.frameLocator('#experience');
    await page.locator('#obCoach .text', { hasText: '近いものを選んで' }).waitFor();
    await press('#th2');
    await page.locator('#obCoach .text', { hasText: '今回は特別に' }).waitFor();
    await press('#talk');
    /* 12/1 夜 オーナー「話してないのに まとめて はおかしい」：まず話す → 返事 → まとめる → 案を使う */
    await page.locator('#obCoach .text', { hasText: '話してみよう' }).waitFor().catch(() => {});
    await page.locator('#obCoach .text', { hasText: '「送る」' }).waitFor();
    /* 12/2 ChatGPT の確認「投稿フォームを閉じるとガイドが残って進めない」：閉じても開き直して続けられる */
    await F.locator('#cmp').evaluate(f => { f.hidden = true; });
    await page.locator('.ob-back, #obCoach .ob-actions button:has-text("この画面にもどる")').first().waitFor({ timeout: 8000 });
    await page.click('#obCoach .ob-actions button:has-text("この画面にもどる")');
    await F.locator('#title').waitFor({ timeout: 10000 });
    await page.locator('#obCoach .text', { hasText: '「送る」' }).waitFor({ timeout: 8000 }).catch(async () => { throw new Error('coach now: ' + await text()); });
    if (!(await F.locator('[data-talk-input]').isVisible())) await press('#talk');
    assert.equal(await page.locator('#obCoach .text', { hasText: '投稿用にまとめて' }).count(), 0, '話す前に「まとめて」を出さない');
    await F.locator('[data-talk-input]').fill('朝ごはんを作った'); await F.locator('[data-talk-send]').click();
    await page.waitForTimeout(900);
    assert.match(await text(), /何度でも話を続け/);
    assert.doesNotMatch(await text(), /この案を使う|できた案/);
    assert.equal(await F.locator('[data-talk-preview]').isVisible(), false);
    await F.locator('[data-talk-input]').fill('少し焦げたけれど、おいしくできた'); await F.locator('[data-talk-send]').click();
    await page.waitForTimeout(900);
    assert.match(await text(), /何度でも話を続け/, '2回話しても本人がまとめるまで会話を続ける');
    await press('#matome');
    await page.locator('#obCoach .text', { hasText: 'この案を使う' }).waitFor({ timeout: 8000 });
    await press('[data-talk-use]');
    /* 「タイトル」で、光っているのがタイトルの欄であること（前の「この案を使う」の場所に残らない） */
    await page.locator('#obCoach .text', { hasText: 'ここがタイトル' }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(400);
    { const sp = await page.locator('.ob-spot').boundingBox(), tt = await F.locator('#title').boundingBox();
      assert.ok(sp && tt && Math.abs(sp.y - (tt.y - 6)) < 4 && Math.abs(sp.x - (tt.x - 6)) < 4, 'タイトルを光らせる ' + JSON.stringify([sp, tt])); }
    await page.locator('#obCoach .text', { hasText: 'タイトル' }).waitFor({ timeout: 10000 }); await next();
    await page.locator('#obCoach .text', { hasText: '本文' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'タグ' }).waitFor();
    await page.locator('#obCoach .ob-actions button.primary').click(); await page.waitForTimeout(300);
    assert.match(await page.locator('#obCoach .ob-msg').innerText(), /空っぽ/, '空のままでは進めない');
    await F.locator('#tags').fill('あいさつ'); await next();
    await page.locator('#obCoach .text', { hasText: '整えてもらう' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '「知識を届ける」を押そう' }).waitFor();
    await press('#publish');
    await page.locator('#obCoach .text', { hasText: 'やってみよう」になるかも' }).waitFor({ timeout: 15000 }); await next();
    /* ⑦ 役に立った */
    await press('[data-react="good"]');
    await page.locator('#obCoach .text', { hasText: 'おくれた' }).waitFor(); await next();
    /* ⑧ 応援 → 100 EMUER */
    await press('[data-cheer]');
    await page.locator('#obCoach .text', { hasText: '一度だけ' }).waitFor(); await next();
    await page.locator('.ob-gift', { hasText: '+100 EMUER' }).waitFor();
    await page.click('.ob-gift button');
    await press('[data-cheer-amount]');
    await page.locator('#obCoach .text', { hasText: '💐' }).waitFor({ timeout: 15000 }); await next();
    /* ⑨ 研究 */
    assert.match(await text(), /ナレッジラボ/); await next();
    assert.match(await text(), /3つの手順/); await next();
    /* ほかの機能は押せない */
    await page.locator('#obCoach .text', { hasText: '2つか3つ' }).waitFor();
    await page.frameLocator('#experience').locator('#otherFeature').click({ force: true });
    assert.equal(await page.evaluate(() => window.__other || 0), 0, '光らせたところ以外は押せない');
    await page.frameLocator('#experience').locator('#researchFields input').nth(0).check();
    await page.frameLocator('#experience').locator('#researchFields input').nth(1).check();
    await page.locator('#obCoach .text', { hasText: '関連する知識を探す' }).waitFor();
    await press('#researchFind button[type=submit]');
    await page.locator('#obCoach .text', { hasText: '研究に使う' }).waitFor({ timeout: 8000 }).catch(async () => { throw new Error('now2: ' + await text() + ' n=' + await page.frameLocator('#experience').locator('#researchCandidates .card').count()); });
    await press('[data-source="p1"]'); await press('[data-source="p2"]');
    await page.locator('#obCoach .text', { hasText: '2つ選べた' }).waitFor();
    await press('#compareSources');
    await page.locator('#obCoach .text', { hasText: '研究の結果' }).waitFor({ timeout: 8000 }).catch(async e => { throw new Error('now: ' + await text() + ' cmp=' + await page.frameLocator('#experience').locator('#comparison').evaluate(e => e.hidden + '|' + e.textContent)); }); await next();
    await page.locator('#obCoach .text', { hasText: 'いい研究' }).waitFor(); await next();
    /* ⑩ かけ合わせる。先に説明 → オンにする（ほかは押せない）→ 混ぜる。オンにしただけでは完了しない */
    await page.locator('#obCoach .text', { hasText: '新しい発見' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '手順は3つ' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'オンにしよう' }).waitFor();
    assert.equal(await page.locator('#obCoach .ob-actions button', { hasText: 'この画面にもどる' }).count(), 1, '失敗にしない「もどる」');
    await press('[data-tour="mix-toggle"]');
    await page.locator('#obCoach .text', { hasText: '準備できた' }).waitFor({ timeout: 10000 });
    await press('#mixGo');
    /* 12/1 夜 オーナー：混ぜているあいだは「混ぜているよ」に変わり、左のメニュー（ラボの外）は押せない */
    await page.locator('#obCoach .text', { hasText: '混ぜているよ' }).waitFor({ timeout: 5000 });
    await page.evaluate(() => { const b = document.createElement('button'); b.id = 'sideMenu'; b.textContent = '知識を読む'; b.style.cssText = 'position:fixed;left:0;top:0;z-index:5'; b.onclick = () => { window.__side = 1; }; document.body.append(b); });
    await page.locator('#sideMenu').click({ force: true });
    assert.equal(await page.evaluate(() => window.__side || 0), 0, '混ぜているあいだ、左のメニューは押せない');
    await page.evaluate(() => document.getElementById('sideMenu').remove());
    await page.locator('#obCoach .text', { hasText: '混ざった' }).waitFor();
    await page.frameLocator('#experience').locator('[data-act="private"]').click({ force: true });
    await press('[data-act="public"]');
    await page.locator('#obCoach .text', { hasText: '公開できなかった' }).waitFor({ timeout: 5000 });
    assert.match(await text(), /公開できなかった/, '公開失敗では⑪へ進めない');
    assert.equal(S.steps.s10, undefined);
    await press('[data-act="public"]');
    await page.locator('#obCoach .text', { hasText: '公開できたよ' }).waitFor(); await next();
    /* ⑪ ナレッジテキスト：知識を探す の「Knowledge Textを開く」から → 本棚 → 本 → 読んで役に立った。ほかは押せない */
    await page.locator('#obCoach .text', { hasText: '生きる知識' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'Knowledge Textを開く' }).waitFor();
    await page.frameLocator('#experience').locator('#labBtn').click({ force: true });
    assert.equal(await page.evaluate(() => window.__lab || 0), 0, 'ほかのボタンは押せない');
    await press('.emu-text-entry');
    await page.locator('#obCoach .text', { hasText: '本棚を1つ選んで' }).waitFor();
    await press('#mMoney');
    await page.locator('#obCoach .text', { hasText: '1冊選んで' }).waitFor();
    await press('#book1');
    await page.locator('#obCoach .text', { hasText: 'ゆっくり読んで' }).waitFor();
    await press('#r1Helpful');
    await page.locator('#obCoach .text', { hasText: '📘' }).waitFor(); await next();
    /* ⑫ 知識を試す → ギルドホール → LEARN の扉 → #001 → やってみる。ほかは押せない */
    await page.locator('#obCoach .text', { hasText: '試してこそ' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'ギルドホール' }).waitFor();
    await page.frameLocator('#experience').locator('#otherQ').click({ force: true });
    assert.equal(await page.evaluate(() => window.__otherQ || 0), 0, 'ほかのボタンは押せない');
    await press('[data-tour="practice-guild"]');
    await page.locator('#obCoach .text', { hasText: 'LEARN の扉' }).waitFor();
    await press('#dLearn');
    await page.locator('#obCoach .ob-actions button', { hasText: '#001 を開く' }).waitFor({ timeout: 10000 });
    await press('text=#001');
    await page.locator('#obCoach .text', { hasText: 'Emu の知識を、やってみる' }).waitFor(); await next();
    await press('.sp-try-btn');
    await page.locator('#obCoach .text', { hasText: '試してみたい' }).waitFor();
    await page.locator('#pick1').click();
    await page.locator('#obCoach .text', { hasText: 'いま実際に試せること' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'やったこと' }).waitFor();
    await page.locator('#stDid').fill('朝5分やってみた'); await next();
    await page.locator('#obCoach .text', { hasText: 'つまずいたこと' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '分かったこと' }).waitFor();
    await page.locator('#stFound').fill('続けやすい'); await next();
    await page.locator('#obCoach .text', { hasText: '「記録する」' }).waitFor();
    S.n.try = 1; // A pre-existing report must not complete the new, unsaved form.
    await page.waitForTimeout(900);
    assert.equal(S.steps.s12, undefined);
    assert.equal(await page.locator('#stSubmit').isVisible(), true);
    assert.doesNotMatch(await text(), /ここが知恵ライブラリ/);
    await page.locator('#stSubmit').click();
    await page.locator('#obCoach .text', { hasText: '知恵ライブラリで見る' }).waitFor({ timeout: 15000 });
    await page.locator('#spWisdomCelebrate .spwc-primary').click();
    /* ⑬ 知恵ライブラリ */
    await press('text=自分の知恵だけ');
    await page.locator('#obCoach .text', { hasText: 'これが、実際に残った' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '引用する' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '📚' }).waitFor(); await next();
    /* ⑭ City：説明 → 入る → ① 歩く → ② 見まわす → ③ お店 */
    await page.locator('#obCoach .text', { hasText: 'SchoolPark City' }).waitFor(); await next();
    await press('text=3Dの街へ入る');
    await page.locator('#obCoach .text', { hasText: '① 歩く' }).waitFor();
    assert.equal(await page.locator('#obCoach kbd').count(), 8, 'パソコンは歩くキーを見せる');
    await page.frameLocator('#experience').locator('canvas').waitFor(); await page.waitForTimeout(700);
    await page.frameLocator('#experience').locator('canvas').click();
    await page.locator('#obCoach .text', { hasText: '② 見まわす' }).waitFor({ timeout: 10000 }); await next();
    await page.locator('#obCoach .text', { hasText: '③ お店' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'じょうず' }).waitFor({ timeout: 10000 }); await next();
    /* ⑮ マイCity：← City → MY CITY → 部屋・持ち物・保存 */
    await page.locator('#obCoach .text', { hasText: '← City' }).waitFor();
    await press('[data-shop="close"]');
    await page.locator('#obCoach .text', { hasText: 'MY CITY' }).waitFor();
    await press('[data-value="my"]');
    await page.locator('#obCoach .text', { hasText: 'きみの部屋' }).waitFor(); await page.locator('.ob-spot:not([hidden])').waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '持ち物' }).waitFor(); await page.locator('.ob-spot:not([hidden])').waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '配置を保存する' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: '🏠' }).waitFor(); await next();
    /* ⑯ 聞く：説明 → 窓・モード → 質問ボタン → 聞いてみる → 答え → 窓を閉じる */
    await experienceReizo(page);
    /* ⑰ Linked accounts also see all four ways to return, without logging in again. */
    await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await next();
    await page.getByRole('button', { name: 'このパスポートで続ける' }).click();
    await page.locator('.ob-gift', { hasText: '+300 EMUER' }).waitFor({ timeout: 8000 });
    assert.match(await page.locator('.ob-gift').innerText(), /アプリの中で使える EMUER：400 EMUER/, '受け取ったあとの残高を見せる');
    await page.click('.ob-gift button');
    assert.match(await text(), /ミッション/);
    await page.locator('#obCoach .ob-actions button.primary').click();
    await page.locator('.emm', { hasText: 'ミッション帳' }).waitFor();
    await page.locator('.emm-head button').click();
    await page.locator('#obCoach .text', { hasText: '自由に遊んでみてね' }).waitFor(); await next();
    assert.deepEqual(S.gifts, ['gift100', 'complete300']);
    assert.deepEqual(Object.keys(S.steps).sort(), ['s05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16']);
    assert.equal(await page.evaluate(() => localStorage.getItem('emuOb.done')), null, '端末共通の完了フラグを認証の代わりにしない');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

/* 12/1 夜 オーナー：はじめにゲストのパスポートを作り、本物のパスポートの画面で1つずつ説明しながら作る。
   さいごに「失くしちゃいけないから繋げとこう！」で LINE・Google・メール・ウォレットのどれかをつなぐ。つないでから 300 */
const PASS_PAGE = `<!doctype html><meta charset=utf-8><body style="margin:0;font-family:sans-serif"><div id="app" style="padding:20px;min-height:100vh">EMU</div>
<div id="spPassport" style="display:none;position:fixed;inset:0;z-index:1800;align-items:center;justify-content:center;background:rgba(0,0,0,.5)"><div id="sppBody" style="background:#fff;width:640px;padding:20px"></div></div>
<script>
window.SP_OPERATOR_ADDRS=[]; window.connectedAccount='0x'+'c'.repeat(40); window._chesEntered=true; window.emuAuth={type:'chesFree'};
window.auth={currentUser:{isAnonymous:true,providerData:[]}};
window.emuAuthHeaders=async()=>({Authorization:'Bearer t'});
window.emuProfileOf=async()=>null; window.__saved=[];
window.emuProfileSaved=(a,n,p)=>window.__saved.push([n,!!p]);
window.openSpPassport=async()=>{ document.getElementById('spPassport').style.display='flex';
  const n=(window.__saved.slice(-1)[0]||[''])[0];
  document.getElementById('sppBody').innerHTML='<div class="spp-num" data-tour="pp-id"><div class="spp-photo" id="sppPhoto" style="width:60px;height:60px;background:#eee"></div><div class="spp-num-main"><div class="spp-num-val">SP-ABCD-1234</div></div><div class="spp-stamp">入門</div></div>'
   +'<dl><div class="spp-row"><dt>名前</dt><dd>'+(n||'—')+'</dd></div><div class="spp-row"><dt>入った日</dt><dd>2026年12月1日</dd></div><div class="spp-row"><dt>入り方</dt><dd>ゲスト（まだつないでいません）</dd></div></dl>'; };
window.closeSpPassport=()=>{ document.getElementById('spPassport').style.display='none'; };
window.EmuObLink={ async status(){return {ok:true,schoolParkId:'SP-ABCD-1234',methods:{google:!auth.currentUser.isAnonymous||!!window.__linkDone}};}, _r:null, result(){return this._r;}, clearResult(){this._r=null;}, async google(){ if (window.__inUse) return {ok:false,error:'IN_USE'}; await fetch('https://emu-realtime.onrender.com/test/link',{method:'POST'});window.__linkDone=true; return {ok:true}; }, line(){ return {ok:false,error:'REDIRECT'}; }, async wallet(){ return {ok:false,error:'IN_USE',address:'0xDCc6800000000000000000000000000000006eF7'}; } };
</script>
<link rel=stylesheet href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script>`;

test('ゲスト：本物のパスポートの画面で ID・名前・写真・入った日を1つずつ → （⑥〜⑯）→ さいごに Google でつなぐ → 300', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const S = { steps: { s06: 1, s07: 1, s08: 1, s09: 1, s10: 1, s11: 1, s12: 1, s13: 1, s14: 1, s15: 1, s16: 1 }, gifts: [] };
  await ctx.route('https://emu-realtime.onrender.com/**', async r => {
    const u = new URL(r.request().url()), p = u.pathname.replace('/api/emu/onboarding', ''), body = r.request().postDataJSON?.() || {};
    let v = {};
    if (p === '/rollout') v = { rollout: 'all' };
    else if (p === '/me') v = { onboarding: { steps: S.steps, done: false, gifts: {} }, missions: [], earned: 0, cap: 1000, guest: true, linked: !!S.linked };
    else if (p === '/test/link') { S.linked = true; v = { ok: true }; }
    else if (p === '/step') { S.steps[body.step] = 1; v = { onboarding: { steps: S.steps } }; }
    else if (p === '/gift') { if (!S.failed) { S.failed = 1; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"GIFT_FAILED"}', headers: { 'access-control-allow-origin': '*' } }); } S.gifts.push(body.kind); v = { ok: true, created: true, amount: 300 }; }
    else if (p === '/api/emu/gifts/me') v = { ok: true, balance: 300 };
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(v), headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route('http://emu.test/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PASS_PAGE });
    const f = path.join(PUB, u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.addInitScript(() => { sessionStorage.setItem('emuOb.introSession', '1'); });
    await page.goto('http://emu.test/', {waitUntil:'domcontentloaded'});
    await enterAdventure(page);
    const text = () => page.locator('#obCoach .text').innerText();
    const next = async () => { await page.locator('#obCoach .ob-actions button.primary').first().click(); await page.waitForTimeout(300); };
    /* 光らせたところと吹き出しが重ならない（ガイドのように、そばへよける） */
    const apart = async () => {
      await page.waitForTimeout(450);
      const [a, b] = await Promise.all([page.locator('.ob-spot').boundingBox(), page.locator('#obCoach').boundingBox()]);
      assert.ok(a && b); assert.ok(b.y >= a.y + a.height - 2 || b.y + b.height <= a.y + 2 || b.x >= a.x + a.width - 2 || b.x + b.width <= a.x + 2, '吹き出しが光らせたところに重なっていない');
      assert.equal(await page.locator('#obCoach.ob-guide').count(), 1);
    };
    await page.locator('#obCoach .text', { hasText: 'SchoolPark ID' }).waitFor({ timeout: 10000 });
    assert.equal(await page.locator('#spPassport').isVisible(), true, '本物のパスポートの画面を開く');
    await apart(); await next();
    assert.match(await text(), /名前/); await apart();
    await page.fill('#obCoach input[type=text]', 'ゆき');
    await next();
    await page.locator('#obCoach .text', { hasText: '写真' }).waitFor(); await apart();
    await page.locator('.ob-avatar-pick button').first().click(); await next();
    await page.locator('#obCoach .text', { hasText: '記念日' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'スタンプ' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'この端末の中だけ' }).waitFor(); await next();
    await page.locator('#obCoach .text', { hasText: 'できた' }).waitFor();
    assert.equal(await page.locator('#obCoach.ob-talk').count(), 1, '話すときはまん中');
    await next();
    assert.deepEqual(await page.evaluate(() => window.__saved), [['ゆき', false], ['ゆき', true]], '名前と写真を、いつもの保存（setname）で');
    /* さいご：つなげよう */
    await page.locator('#obCoach .text', { hasText: 'つなげとこう' }).waitFor({ timeout: 10000 }); await next();
    await page.locator('[data-ob-link]').first().waitFor();
    assert.match(await text(), /どれでつなぐ/);
    assert.equal(await page.locator('[data-ob-link]').count(),4);
    /* 使用中のウォレット：どのウォレットかと「別のアカウント」を言い、ほかの方法も選べる */
    await page.locator('[data-ob-link=wallet]').click();await next();
    await page.locator('#obCoach .text', { hasText: '0xDCc6…6eF7' }).waitFor({ timeout: 8000 });
    assert.match(await text(), /別のアカウント/);
    await page.click('#obCoach .ob-actions button:has-text("ほかの方法を選ぶ")');
    await page.locator('#obCoach .text', { hasText: 'どれでつなぐ' }).waitFor();
    await page.locator('[data-ob-link=google]').click();await next();
    await page.locator('#obCoach .text', { hasText: 'つながった' }).waitFor({ timeout: 8000 }); await next();
    await page.getByRole('button', { name: 'このパスポートで続ける' }).click();
    /* 受け取れなかったときは、だまって止まらず、理由と「もう一度ためす」 */
    await page.locator('#obCoach .text', { hasText: '渡せなかった' }).waitFor({ timeout: 8000 });
    await page.click('#obCoach .ob-actions button:has-text("もう一度ためす")');
    await page.locator('.ob-gift', { hasText: '+300 EMUER' }).waitFor({ timeout: 8000 });
    assert.match(await page.locator('.ob-gift').innerText(), /使える EMUER：300 EMUER/);
    assert.deepEqual(S.gifts, ['complete300']);
    assert.ok(S.steps.s05);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

/* 12/1 夜 オーナー「俺なんだけど」：つなごうとした方法が本人の別のパスポートのもの → そのパスポートで入りなおし、冒険の進みを引きつぐ */
async function carryRun(page0, { guest, S }) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  await ctx.route('https://emu-realtime.onrender.com/**', async r => {
    const u = new URL(r.request().url()), p = u.pathname.replace('/api/emu/onboarding', ''), body = r.request().postDataJSON?.() || {};
    let v = {};
    if (p === '/rollout') v = { rollout: 'all' };
    else if (p === '/me') v = { onboarding: { steps: S.steps, done: false, gifts: {} }, missions: [], earned: 0, cap: 1000, guest, linked: !guest };
    else if (p === '/carry/ticket') { S.tickets = (S.tickets || 0) + 1; v = { ok: true, ticket: 'a'.repeat(32) }; }
    else if (p === '/carry') { S.carried = body.ticket; S.steps = Object.fromEntries(['s05','s06','s07','s08','s09','s10','s11','s12','s13','s14','s15','s16'].map(k => [k, 1])); v = { ok: true }; }
    else if (p === '/gift') { S.gifts.push(body.kind); v = { ok: true, created: true, amount: 300 }; }
    else if (p === '/api/emu/gifts/me') v = { ok: true, balance: 300 };
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(v), headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route('http://emu.test/**', r => { const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: guest ? PASS_PAGE : PASS_PAGE.replace('isAnonymous:true', 'isAnonymous:false') });
    const f = path.join(PUB, u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(page0);
  await page.goto('http://emu.test/', {waitUntil:'domcontentloaded'});
  await enterAdventure(page);
  return { ctx, page, errors };
}
test('つなぐ方法が本人の別のパスポートのもの → そのパスポートで入りなおす → 冒険の進みを引きついで 300', async () => {
  const S = { steps: { s05: 1, s06: 1, s07: 1, s08: 1, s09: 1, s10: 1, s11: 1, s12: 1, s13: 1, s14: 1, s15: 1, s16: 1 }, gifts: [] };
  let { ctx, page, errors } = await carryRun(() => { sessionStorage.setItem('emuOb.introSession', '1'); window.__inUse = true; window.CHES = { logout(o) { window.__logout = o; } }; }, { guest: true, S });
  const next = async () => { await page.locator('#obCoach .ob-actions button.primary').first().click(); await page.waitForTimeout(300); };
  try {
    await page.locator('#obCoach .text', { hasText: 'つなげとこう' }).waitFor({ timeout: 10000 }); await next();
    await page.locator('[data-ob-link=google]').click();await next();
    await page.locator('#obCoach .text', { hasText: '別のパスポート' }).waitFor({ timeout: 8000 });
    assert.match(await page.locator('#obCoach .text').innerText(), /この Google/);
    await page.click('#obCoach .ob-actions button:has-text("そのパスポートで入る")');
    await page.waitForFunction(() => window.__logout);
    assert.deepEqual(await page.evaluate(() => window.__logout), { carry: true }, 'ゲストのログアウト確認を出さずにログアウト');
    const carry = JSON.parse(await page.evaluate(() => localStorage.getItem('emuOb.carry')));
    assert.equal(carry.ticket, 'a'.repeat(32)); assert.equal(carry.method, 'google');
    assert.deepEqual(S.gifts, [], 'ゲストのままでは 300 を渡さない');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
  /* 入りなおした（ゲストではない本人のパスポート。冒険はまだ） */
  S.steps = {};
  ({ ctx, page, errors } = await carryRun(() => { sessionStorage.setItem('emuOb.introSession', '1'); localStorage.setItem('emuOb.carry', JSON.stringify({ ticket: 'a'.repeat(32), method: 'google', at: Date.now() })); }, { guest: false, S }));
  try {
    await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await next();
    await page.getByRole('button', { name: 'このパスポートで続ける' }).click();
    await page.locator('.ob-gift', { hasText: '+300 EMUER' }).waitFor({ timeout: 10000 });
    assert.equal(S.carried, 'a'.repeat(32));
    assert.equal(await page.evaluate(() => localStorage.getItem('emuOb.carry')), null, '券は1回で消す');
    assert.deepEqual(S.gifts, ['complete300']);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

for (const width of [390, 1440]) test(`${width}px: real mode switch, window move/resize and guide; request demo sends no paid job`, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 850 } });
  const paid = [], errors=[];
  await ctx.route('https://emu-realtime.onrender.com/**', r => r.fulfill({json:{rollout:'owner'}}));
  await ctx.route('http://emu.test/**', r => {
    const u=new URL(r.request().url());
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:PAGE});
    if(u.pathname.startsWith('/api/economy')) { if(r.request().method()==='POST')paid.push(u.pathname);return r.fulfill({json:{eligibility:{eligible:false},balances:{spendable:0}}}); }
    const f=path.join(PUB,u.pathname);if(!fs.existsSync(f))return r.fulfill({status:404,body:''});
    return r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.css')?'text/css':'text/javascript'});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(10000);page.on('pageerror', e=>errors.push(e.message));
  try {
    await page.goto('http://emu.test/', {waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{EmuOnboarding.chapters.find(c=>c.step==='s16').run().then(()=>window.__done=true).catch(e=>window.__chapterError=e.message)});
    await experienceReizo(page); await page.waitForFunction(()=>window.__done);
    assert.deepEqual(paid,[]);assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
});
