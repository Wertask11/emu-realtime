'use strict';
/* City の夜祭りの屋台（12/1 オーナー：「Cityの夜の屋台、旧SchoolParkで使ってたやつリメイクして使えるようにして」）。
   旧SchoolPark（開園祭）の6つの屋台を City の窓（幅440・高さ760／スマホ 366×620）で遊ぶ。
   - 1画面に収まる（上下に動かない）。札は「夜祭り」。値段（¥）は出さない（City の屋台はお金を使わない）
   - 選ぶと、メニューをしまって窓いっぱいに遊ぶ・作る。遊びの下が見切れない
   - Esc でも閉じる（× と同じ知らせを City へ） */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const PUB = path.join(__dirname, '../../frontend/public');
const STALLS = {
  kakigori: ['.menu-card', 'closeKakigori'], karaage: ['.menu-card', 'closeKaraage'], takoyaki: ['.menu-card', 'closeTakoyaki'],
  kingyo: ['.ticket-card', 'closeKingyo'], shageki: ['.gun-card', 'closeShageki'], yoyo: ['.hook-card', 'closeYoyo']
};
/* City と同じ枠：iframe の中で開く（閉じる知らせを受けとる） */
const PARENT = name => `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000">
<iframe id="f" src="/event/${name}/index.html" style="width:100vw;height:100vh;border:0"></iframe>
<script>window.__msgs=[];addEventListener('message',e=>__msgs.push(e.data&&e.data.type));</script></body>`;

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

async function open(name, size) {
  const ctx = await browser.newContext({ viewport: size, hasTouch: size.width < 400 });
  await ctx.route('http://emu.test/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/parent') return r.fulfill({ body: PARENT(name), contentType: 'text/html; charset=utf-8' });
    const f = path.join(PUB, u.pathname);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
  });
  await ctx.route(/^(?!http:\/\/emu\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://emu.test/parent');
  const frame = page.frameLocator('#f');
  await frame.locator(STALLS[name][0]).first().waitFor();
  const inner = page.frames().find(f => f.url().includes('/event/' + name + '/'));
  return { ctx, page, frame, inner, errors };
}

for (const [label, size] of [['パソコン', { width: 440, height: 760 }], ['スマホ', { width: 366, height: 620 }]]) {
  test(`${label}：6つの屋台が1画面に収まり、札は「夜祭り」、値段は出ない。選ぶと窓いっぱいで遊べて、下が見切れない。Esc で閉じる`, async () => {
    for (const name of Object.keys(STALLS)) {
      const { ctx, page, frame, inner, errors } = await open(name, size);
      try {
        const before = await inner.evaluate(() => ({
          scroll: document.documentElement.scrollHeight - innerHeight, badge: document.querySelector('.badge')?.textContent,
          yen: /¥|開園祭/.test(document.body.innerText), title: document.title,
          menuBottom: Math.max(...[...document.querySelectorAll('.menu-card,.ticket-card,.gun-card,.hook-card')].map(c => c.getBoundingClientRect().bottom))
        }));
        assert.ok(before.scroll <= 0, `${name}：上下に動く（${before.scroll}px はみ出し）`);
        assert.equal(before.badge, '夜祭り', name);
        assert.equal(before.yen, false, `${name}：値段か「開園祭」が残っている`);
        assert.match(before.title, /SchoolPark City 夜祭り/);
        assert.ok(before.menuBottom <= size.height, `${name}：メニューが見切れる`);
        await frame.locator(STALLS[name][0]).first().click();
        await inner.waitForFunction(() => document.body.classList.contains('yatai-playing'));
        await page.waitForTimeout(400);
        const playing = await inner.evaluate(() => {
          const card = document.querySelector('.game-overlay.show .game-card, .cook-overlay.show .cook-card');
          const r = card.getBoundingClientRect(), menu = document.querySelector('.menu, .play-panel');
          return { top: r.top, bottom: r.bottom, menu: getComputedStyle(menu).display, scroll: document.documentElement.scrollHeight - innerHeight };
        });
        assert.equal(playing.menu, 'none', `${name}：遊ぶあいだはメニューをしまう`);
        assert.ok(playing.top >= 0 && playing.bottom <= size.height + 1, `${name}：遊びの枠が見切れる（${playing.top}〜${playing.bottom}）`);
        assert.ok(playing.scroll <= 0, name);
        await inner.evaluate(() => document.body.focus());
        await page.keyboard.press('Escape');
        await page.waitForFunction(t => window.__msgs.includes(t), STALLS[name][1]);
        assert.deepEqual(errors, [], name);
      } finally { await ctx.close(); }
    }
  });
}

/* 12/1 夕方 オーナー：「金魚すくい、早い金魚が早いのは良いけどそれ以外も同じ速さになってる」「ヨーヨーも釣れたかどうかわからん」「無音で寂しい」 */
test('金魚すくい：「はやい金魚」だけが速い（ほかのポイは遅いまま）。ふちに当たったり逃げたりしても、ふだんの速さにもどる', async () => {
  const avg = async (nth) => {
    const { ctx, page, frame, inner, errors } = await open('kingyo', { width: 440, height: 760 });
    try {
      await frame.locator('.ticket-card').nth(nth).click();
      await page.waitForTimeout(6000);       // ふちに何度も当たるくらい泳がせる
      const v = await inner.evaluate(() => { const f = __kingyo.fish; return { base: f.reduce((s, x) => s + x.base, 0) / f.length, now: f.reduce((s, x) => s + x.speed, 0) / f.length }; });
      assert.deepEqual(errors, []);
      return v;
    } finally { await ctx.close(); }
  };
  const normal = await avg(0), fast = await avg(2);
  assert.ok(normal.now < normal.base * 1.5, 'ふつうのポイ：速くなりつづけない ' + JSON.stringify(normal));
  assert.ok(fast.now > normal.now * 1.5, '「はやい金魚」は速い ' + JSON.stringify({ normal, fast }));
});

test('ヨーヨー釣り：輪をねらうと金色に光り、釣れると持ち上がって下のひもに並ぶ（数・「つれた！」が出る）。射的：倒すと景品が落ちて点が入る', async () => {
  let { ctx, page, frame, inner, errors } = await open('yoyo', { width: 440, height: 760 });
  try {
    await frame.locator('.hook-card').nth(1).click();
    await page.waitForTimeout(1500);
    const box = await frame.locator('#gameCanvas').boundingBox();
    let banner = '';
    for (let i = 0; i < 10 && !(await inner.evaluate(() => __yoyo.caught)); i++) {
      const r = await inner.evaluate(() => __yoyo.ringOf(__yoyo.yoyos.find(y => !y.caught)));
      await page.mouse.click(box.x + r.x, box.y + r.y);
      banner = await inner.evaluate(() => document.querySelector('.yatai-banner b')?.textContent || '') || banner;
      await page.waitForTimeout(450);
    }
    assert.ok(await inner.evaluate(() => __yoyo.caught) >= 1, '何度かねらえば釣れる');
    assert.match(banner + (await inner.evaluate(() => document.getElementById('yataiLive').textContent)), /つれた|やった/);
    assert.match(await inner.evaluate(() => document.getElementById('caughtVal').textContent), /[1-9]個/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
  ({ ctx, page, frame, inner, errors } = await open('shageki', { width: 440, height: 760 }));
  try {
    await frame.locator('.gun-card').nth(3).click();        // スナイパー（ぶれない）
    await page.waitForTimeout(1500);
    const box = await frame.locator('#gameCanvas').boundingBox();
    const q = await inner.evaluate(() => { const p = __shageki.prizes.find(x => x.id === 'caramel'); return { x: p.x, y: p.y - p.ph * 0.8 }; });
    await page.mouse.click(box.x + q.x, box.y + q.y);
    await inner.waitForFunction(() => __shageki.score > 0, null, { timeout: 4000 });
    await inner.waitForFunction(() => __shageki.prizes.find(x => x.id === 'caramel').gone, null, { timeout: 4000 });
    assert.equal(await inner.evaluate(() => document.getElementById('hudHit').textContent), '1');
    assert.equal(await inner.evaluate(() => getComputedStyle(document.getElementById('resultScreen')).display), 'none', '遊んでいるあいだ、結果の札は出ない');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('音：右上の 🔊 で消せて、開き直しても覚えている', async () => {
  const { ctx, page, frame, inner, errors } = await open('kakigori', { width: 440, height: 760 });
  try {
    assert.equal(await frame.locator('#yataiSound').textContent(), '🔊');
    await frame.locator('#yataiSound').click();
    assert.equal(await frame.locator('#yataiSound').textContent(), '🔇');
    assert.equal(await frame.locator('#yataiSound').getAttribute('aria-pressed'), 'true');
    await inner.evaluate(() => location.reload());
    await page.waitForTimeout(800);
    const again = page.frames().find(f => f.url().includes('/event/kakigori/'));
    assert.equal(await again.evaluate(() => document.getElementById('yataiSound').textContent), '🔇');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
