'use strict';
/* 左タブの下のプロフィール（12/1 オーナー：「赤枠の部分も画像反映させて（プロフィールのやつ）」）。
   写真があれば丸く切って出し、無い・読めない・ログインしていないときは名前の頭文字。
   右上と違って「名前だけ表示」の設定は見ない。名前の写し直し（emuSideNavSync）で写真が消えないこと。
   index.html の本物の関数を取り出して確かめる。 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readHtml, grab } = require('../year-goals-tests/extract.cjs');

const INDEX = readHtml('frontend/public/index.html');
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const FUNCS = ['emuPaintSideAvatar', 'emuSideNavSync'].map(n => grab(INDEX, n)).join('\n');
const PAGE = `<!doctype html><meta charset="utf-8"><body>
<span id="esnBalance"></span><b id="esnUserName"></b><small id="esnUserSub"></small><span class="esn-avatar" id="esnAvatar">–</span>
<script>
var _esnInitial = ''; let _emuHeadBroken = '';
window.__addr = '0x' + 'a'.repeat(40); window.__me = { headerIdentityMode: 'name', avatar: ${JSON.stringify(PHOTO)} };
const _emuAddress = () => window.__addr;
const emuProfileKnown = () => window.__me;
const _emuSafeAvatar = v => String(v || '');
function emuPaintHeaderIdentity() { emuPaintSideAvatar(); }
window._spPassport = { name: 'めんま', short: 'MEMBER', initial: 'め' };
${FUNCS}
</script></body>`;

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });
const shown = page => page.evaluate(() => { const el = document.getElementById('esnAvatar'); return el.querySelector('img')?.getAttribute('src') || el.textContent; });

test('写真があれば左下に写真（「名前だけ表示」でも）。名前を写し直しても写真のまま', async () => {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.setContent(PAGE);
    await page.evaluate(() => emuSideNavSync());
    assert.equal(await shown(page), PHOTO);
    assert.equal(await page.textContent('#esnUserName'), 'めんま');
    assert.equal(await page.evaluate(() => document.getElementById('esnAvatar').classList.contains('has-photo')), true);
    await page.evaluate(() => { emuSideNavSync(); emuSideNavSync(); });
    assert.equal(await shown(page), PHOTO);
    assert.equal(await page.locator('#esnAvatar img').count(), 1, '同じ写真を何度も作り直さない');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test('写真が無い・読めない・ログインしていないときは頭文字に戻る', async () => {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.setContent(PAGE);
    await page.evaluate(() => { window.__me = { avatar: '' }; emuSideNavSync(); });
    assert.equal(await shown(page), 'め');
    /* 写真を保存した → 出る */
    await page.evaluate(p => { window.__me = { avatar: p }; emuPaintHeaderIdentity(); }, PHOTO);
    assert.equal(await shown(page), PHOTO);
    /* 読めない画像 → 頭文字 */
    await page.evaluate(() => { window.__me = { avatar: 'http://127.0.0.1:9/none.png' }; emuPaintSideAvatar(); });
    await page.waitForFunction(() => document.getElementById('esnAvatar').textContent === 'め');
    assert.equal(await page.evaluate(() => document.getElementById('esnAvatar').classList.contains('has-photo')), false);
    /* ログアウト */
    await page.evaluate(p => { window.__me = { avatar: p }; window.__addr = ''; emuPaintSideAvatar(); }, PHOTO);
    assert.equal(await shown(page), 'め');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});
