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
