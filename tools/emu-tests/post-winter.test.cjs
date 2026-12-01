'use strict';
/* 投稿したあとの演出の冬版（12/1 オーナー：「今は落ち葉の秋 → 冬バージョン。一ヶ月だけ。1月はまた替える」）。
   日本時間の12月だけ雪の結晶・雪の粒・金の星。ほかの月は今までどおり落ち葉。 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readHtml } = require('../year-goals-tests/extract.cjs');

const INDEX = readHtml('frontend/public/index.html');
const CSS = INDEX.slice(INDEX.indexOf('/* 秋モーダル（投稿を公開したあとの演出） */'), INDEX.indexOf('#skBtnMore {'));
const JS = INDEX.slice(INDEX.indexOf('// ════════ 秋モーダル（投稿を公開したあとの演出） ════════'), INDEX.indexOf('function ppOpenWalletOnly()'));

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

async function open(nowIso) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 760 } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.setContent('<!doctype html><html><head><meta charset="utf-8"><style>' + CSS + '</style></head><body></body></html>');
  /* 時計をその日に合わせる（本物の今日に左右されないように） */
  await pg.evaluate((t) => { const T = Date.parse(t); Date.now = () => T; }, nowIso);
  await pg.addScriptTag({ content: JS + '\nwindow.__sk = { _skSeason, get petals() { return _skPetals; } };' });
  return { ctx, pg, errors };
}

test('日本時間の12月は冬：雪の結晶・雪の粒・金の星が舞い、カードは冬の色。ひとことも出る', async () => {
  const { ctx, pg, errors } = await open('2026-12-01T03:00:00Z');
  try {
    await pg.evaluate(() => showSakuraModal());
    await pg.waitForTimeout(700);
    assert.equal(await pg.locator('#sakuraModal').getAttribute('class'), 'active sk-winter');
    const kinds = await pg.evaluate(() => [...new Set(__sk.petals.map((p) => p.kind))].sort());
    assert.ok(kinds.includes('snow') && kinds.includes('flake'), '雪：' + kinds);
    assert.ok(!kinds.includes('leaf'), '12月に落ち葉は出さない');
    assert.equal(await pg.locator('#skCheck svg').getAttribute('stroke'), '#2f4f86');
    assert.match(await pg.locator('#skSeasonNote').innerText(), /12月は「ふりかえる」月/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('12月の境目は日本時間で決める。11月・1月は今までどおり落ち葉（秋）', async () => {
  const { ctx, pg } = await open('2026-11-20T03:00:00Z');
  try {
    const r = await pg.evaluate(() => [
      __sk._skSeason(Date.parse('2026-11-30T14:59:00Z')),   // 11/30 23:59 JST
      __sk._skSeason(Date.parse('2026-11-30T15:00:00Z')),   // 12/1 0:00 JST
      __sk._skSeason(Date.parse('2026-12-31T14:59:00Z')),   // 12/31 23:59 JST
      __sk._skSeason(Date.parse('2026-12-31T15:00:00Z'))    // 1/1 0:00 JST
    ]);
    assert.deepEqual(r, ['autumn', 'winter', 'winter', 'autumn']);
    await pg.evaluate(() => showSakuraModal());
    await pg.waitForTimeout(300);
    assert.equal(await pg.locator('#sakuraModal').getAttribute('class'), 'active');
    assert.deepEqual(await pg.evaluate(() => [...new Set(__sk.petals.map((p) => p.kind))]), ['leaf']);
    assert.equal(await pg.locator('#skSeasonNote').isVisible(), false);
  } finally { await ctx.close(); }
});
