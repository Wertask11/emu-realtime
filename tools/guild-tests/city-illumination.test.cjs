/* City の12月のイルミネーション（12/1 オーナー：Claude Design の指定書 → frontend/public/schoolpark/city-illumination.js）。
   12/1〜25 はクリスマス、12/26〜31 は年越し、ほかの日は何も出さない。夜は光り、昼は消灯（形だけ）。
   CITY_QA_DIR を付けると、見た目の写真を残す。 */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { chromium } = require('playwright');
const { startFixture } = require('./city-3d-fixture.cjs');
let browser, fixture;
const qa = process.env.CITY_QA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'city-illum-'));
before(async () => {
  fixture = await startFixture(); fs.mkdirSync(qa, { recursive: true });
  browser = await chromium.launch({ ...(process.env.CITY_CHROMIUM_PATH ? { executablePath: process.env.CITY_CHROMIUM_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); await fixture?.close(); });

async function open({ day, time, weather = 'clear', width = 1280 }) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 700 });
  const errors = [];
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname === 'emu-realtime.onrender.com') {
      const r = await fetch(fixture.base + url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() || undefined });
      return route.fulfill({ status: r.status, body: await r.text(), contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (url.origin !== fixture.base) return route.abort(); return route.continue();
  });
  await context.addInitScript(([d, t, w]) => { window.__SP_CITY_DATE = d; window.__SP_CITY_TIME = t; try { localStorage.setItem('sp-city-view', 'first'); localStorage.setItem('sp-city-weather', w); } catch (_) {} }, [day, time, weather]);
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /WebGL|THREE|shader|illumination/i.test(m.text())) errors.push(m.text()); if (m.type() === 'warning' && /illumination/i.test(m.text())) errors.push(m.text()); });
  await page.goto(fixture.base + '/test/parent');
  const frame = page.frames().find(f => f.url().endsWith('/schoolpark/dao.html'));
  await frame.waitForFunction(() => window.app && typeof window.app.setState === 'function' && window.app.state.me?.name);
  await frame.evaluate(() => window.app.setState({ screen: 'city' }));
  await frame.getByRole('button', { name: '3Dの街へ入る ↗', exact: true }).click();
  const canvas = frame.locator('.cs-canvas[data-ready="true"]'); await canvas.waitFor({ timeout: 30000 });
  return { page, frame, canvas, errors, close: () => context.close() };
}
async function menu(f, name) { if (await f.frame.locator('.cs-menu').isHidden()) await f.frame.locator('[data-shop="menu"]').click(); return f.frame.locator('.cs-menu').getByRole('button', { name, exact: true }).click(); }
async function drawCalls(f) {
  // ready means the scene exists, not that the first render metric is sampled.
  // Software WebGL in CI may need more than the old fixed 800ms sleep.
  await f.frame.waitForFunction(() => Number(document.querySelector('.cs-canvas')?.dataset.drawCalls) > 0, null, { timeout: 30000 });
  return Number(await f.canvas.getAttribute('data-draw-calls'));
}

test('12/1 の夜：クリスマスのイルミネーションが出て、広場から灯る。エラーなし・描く回数は増えすぎない', async () => {
  const f = await open({ day: '2026-12-01', time: 'night' });
  try {
    assert.equal(await f.canvas.getAttribute('data-illumination'), 'xmas');
    await f.page.waitForTimeout(7500);   // 広場から順に灯る（最大6秒＋1.5秒）
    await f.page.screenshot({ path: path.join(qa, 'illum-xmas-night-street.png') });
    await menu(f, '夜祭りへ ↗'); await f.page.waitForTimeout(800);
    await f.page.screenshot({ path: path.join(qa, 'illum-xmas-night-plaza.png') });
    const calls = await drawCalls(f);
    await menu(f, '縁日の屋台'); await f.page.waitForTimeout(800);
    await f.page.screenshot({ path: path.join(qa, 'illum-xmas-night-yatai.png') });
    assert.deepEqual(f.errors, []);
    await f.close();
    /* イルミネーションの無い日（同じ夜の広場）と比べて、描く回数の増え方を確かめる */
    const g = await open({ day: '2027-01-01', time: 'night' });
    try {
      await menu(g, '夜祭りへ ↗'); await g.page.waitForTimeout(800);
      const base = await drawCalls(g);
      console.log('# draw calls: illumination ' + calls + ' / none ' + base);
      assert.ok(calls - base <= 90, 'draw calls が増えすぎ：' + base + ' → ' + calls);
    } finally { await g.close(); }
  } finally { await f.close().catch(() => {}); }
});

test('12/1 の昼：消灯（形だけ）。12/26 の夜：年越しの飾りに切りかわる。12/1 の雪の夜も動く', async () => {
  let f = await open({ day: '2026-12-01', time: 'day' });
  try {
    assert.equal(await f.canvas.getAttribute('data-illumination'), 'xmas');
    await f.page.waitForTimeout(800);
    await f.page.screenshot({ path: path.join(qa, 'illum-xmas-day-street.png') });
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
  f = await open({ day: '2026-12-26', time: 'night' });
  try {
    assert.equal(await f.canvas.getAttribute('data-illumination'), 'newyear');
    await f.page.waitForTimeout(1500);
    await f.page.screenshot({ path: path.join(qa, 'illum-newyear-night-street.png') });
    await menu(f, '夜祭りへ ↗'); await f.page.waitForTimeout(800);
    await f.page.screenshot({ path: path.join(qa, 'illum-newyear-night-plaza.png') });
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
  f = await open({ day: '2026-12-10', time: 'night', weather: 'snow' });
  try {
    await f.page.waitForTimeout(7500);
    await f.page.screenshot({ path: path.join(qa, 'illum-xmas-snow-night.png') });
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('12月以外は何も出さない（1/1・11/30）', async () => {
  for (const day of ['2027-01-01', '2026-11-30']) {
    const f = await open({ day, time: 'night' });
    try {
      assert.equal(await f.canvas.getAttribute('data-illumination'), '');
      assert.deepEqual(f.errors, []);
    } finally { await f.close(); }
  }
});
