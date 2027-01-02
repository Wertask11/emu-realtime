'use strict';
/* 2027-01-02 創業者「初めての冒険はいらない」。本物の onboarding.js は、だれにも冒険を出さず、ロゴも押さえない */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '../../frontend/public'); let browser;
before(async () => { browser = await chromium.launch(); }); after(async () => { await browser?.close(); });
for (const [name, query, keep] of [['ふつうの人', '', {}], ['前に ?onboarding=1 を開いた端末', '?onboarding=1', { 'emuOb.force': '1' }], ['途中まで進めていた人・運営', '', { ches_uid: 'u1', emuWallet: '0x' + 'a'.repeat(40), 'emuOb.stage': 's07', 'emuOb.carry': JSON.stringify({ ticket: 't', at: Date.now() }) }]])
  test(name + 'にも、冒険を出さない。ロゴは 1 回押すだけで進む', async () => {
    const c = await browser.newContext(), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await c.addInitScript(k => { for (const x in k) localStorage.setItem(x, k[x]); window.SP_OPERATOR_ADDRS = ['0x' + 'a'.repeat(40)]; }, keep);
    await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.host === 'emu-realtime.onrender.com') return r.fulfill({ json: { rollout: 'all' }, headers: { 'access-control-allow-origin': '*' } }); if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=logoScreen onclick="window.__in=1">Emu</div><script>window.connectedAccount=localStorage.getItem("emuWallet")||"";window._chesEntered=!!connectedAccount;window.emuAuth={}</script><script src=/onboarding/onboarding.js defer></script><script src=/onboarding/chapters.js defer></script><script src=/onboarding/missions.js defer></script><script src=/onboarding/link.js defer></script>' }); const f = path.join(PUB, u.pathname); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
    await p.goto('http://off.test/' + query); await p.waitForTimeout(3200);
    const look = () => p.evaluate(() => ({ active: EmuOnboarding.active(), running: EmuOnboarding.isRunning(), hold: document.documentElement.classList.contains('ob-logo-hold'), kids: document.body.children.length, entered: window.__in || 0 })), a = await look();
    assert.deepEqual([a.active, a.running, a.hold, a.entered], [false, false, false, 0]); await p.click('#logoScreen'); await p.waitForTimeout(300); const b = await look();
    assert.deepEqual([b.running, b.entered, b.kids], [false, 1, a.kids]); assert.deepEqual(errors, []); await c.close();
  });
test('設定に「冒険を続きから」は無い', () => { const h = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.doesNotMatch(h, /冒険を続きから体験する|sp-panel-section-title">🧭 はじめての冒険/); assert.match(h, /REIZO_TOUR_AUTO\s*=\s*false/); });
