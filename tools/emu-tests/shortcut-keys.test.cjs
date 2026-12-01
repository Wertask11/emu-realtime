'use strict';
/* キーボードのショートカット（11/30 オーナー：旧SchoolParkの「設定から番号→その画面」を今の仕様で。パソコンだけ） */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const JS = fs.readFileSync(path.join(__dirname, '../../frontend/public/shortcut-keys.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(__dirname, '../../frontend/public/index.html'), 'utf8');
const SHELL = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body>'
  + '<div id="mainApp" style="display:block">main<input id="txt"><textarea id="area"></textarea></div>'
  + '<div id="spSettingsPanel"><div class="sp-panel-body"><div class="sp-panel-section" id="emuIdentitySettings">名前</div><div class="sp-panel-section">招待</div></div></div>'
  + '<button id="openPostFormButton" onclick="__calls.push(\'post\')">投稿</button></body></html>';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

async function open(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts || { viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  /* 端末に残す（localStorage）ために、ちゃんとした場所から開く */
  await pg.route('http://emu.test/**', (r) => r.fulfill({ body: SHELL, contentType: 'text/html; charset=utf-8' }));
  await pg.goto('http://emu.test/');
  await pg.evaluate(() => {
    window.__calls = [];
    for (const n of ['showEmuFeed', 'showEmuRequests', 'showEmuPractice', 'showEmuWisdom', 'showEmuCity', 'openSpPassport', 'spReizoOpen', 'openSettingsSheet', 'spCalendarOpen'])
      window[n] = () => __calls.push(n);
    window.openSpRoom = (u) => __calls.push('room:' + u);
  });
  await pg.addScriptTag({ content: JS });
  return { ctx, pg, errors };
}

test('パソコン：1〜5 は左のメニューの番号どおり（知識を読む・探す・試す・知恵ライブラリ・City）。6 投稿・7 パスポート・8 冷蔵庫くん・9 カレンダー', async () => {
  const { ctx, pg, errors } = await open();
  try {
    // The body's center can land on #txt in Chromium; shortcut suppression while typing is intentional.
    await pg.click('body', { position: { x: 600, y: 400 } });
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) await pg.keyboard.press(k);
    assert.deepEqual(await pg.evaluate(() => __calls), ['showEmuFeed', 'showEmuRequests', 'showEmuPractice', 'showEmuWisdom', 'showEmuCity', 'post', 'openSpPassport', 'spReizoOpen', 'spCalendarOpen']);
    assert.match(await pg.locator('#emuKeyToast').innerText(), /9：カレンダー/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('文字を入力しているとき・Ctrl などと一緒のとき・ゲームや小部屋を開いているとき・ログイン前は動かない', async () => {
  const { ctx, pg } = await open();
  try {
    await pg.focus('#txt'); await pg.keyboard.press('1');
    await pg.focus('#area'); await pg.keyboard.press('2');
    assert.equal(await pg.inputValue('#txt'), '1', '入力欄にはそのまま数字が入る');
    await pg.click('body', { position: { x: 600, y: 400 } });
    await pg.keyboard.press('Control+1');
    await pg.evaluate(() => document.body.classList.add('room2-open'));
    await pg.keyboard.press('1');
    await pg.evaluate(() => { document.body.classList.remove('room2-open'); document.body.classList.add('sp-room-open'); });
    await pg.keyboard.press('1');
    await pg.evaluate(() => { document.body.classList.remove('sp-room-open'); document.getElementById('mainApp').style.display = 'none'; });
    await pg.keyboard.press('1');
    assert.deepEqual(await pg.evaluate(() => __calls), []);
  } finally { await ctx.close(); }
});

test('設定（⚙️）で割り当てを変えられ、この端末に残る。「はじめに戻す」もある。「?」で一覧', async () => {
  const { ctx, pg } = await open();
  try {
    const box = pg.locator('#emuKeySettings');
    assert.equal(await box.isVisible(), true);
    assert.equal(await pg.evaluate(() => document.getElementById('emuIdentitySettings').nextElementSibling.id), 'emuKeySettings', '名前の設定のすぐ下');
    assert.equal(await box.locator('select').count(), 9);
    await box.locator('select[data-key="9"]').selectOption('text');
    await box.locator('select[data-key="1"]').selectOption('city');
    assert.deepEqual(JSON.parse(await pg.evaluate(() => localStorage.getItem('emuShortcutKeys.v1')))['9'], 'text');
    await pg.click('body', { position: { x: 600, y: 10 } });
    await pg.keyboard.press('9'); await pg.keyboard.press('1');
    assert.deepEqual(await pg.evaluate(() => __calls), ['room:/admin/room1/index.html', 'showEmuCity']);
    await pg.keyboard.press('?');
    assert.match(await pg.locator('#emuKeyHelp').innerText(), /9 📖 Knowledge Text/);
    await pg.keyboard.press('Escape');
    assert.equal(await pg.locator('#emuKeyHelp').isHidden(), true);
    await box.locator('[data-key-reset]').click();
    assert.equal(await box.locator('select[data-key="1"]').inputValue(), 'read');
  } finally { await ctx.close(); }
});

test('スマホ（指で触る画面）では、設定の欄を出さず、キーも見ない', async () => {
  const { ctx, pg } = await open({ ...devices['iPhone 13'] });
  try {
    assert.equal(await pg.locator('#emuKeySettings').isHidden(), true);
    await pg.keyboard.press('1');
    assert.deepEqual(await pg.evaluate(() => __calls), []);
  } finally { await ctx.close(); }
});

test('index.html から読み込んでいる', () => {
  assert.ok(INDEX.includes('<script src="/shortcut-keys.js" defer></script>'));
});
