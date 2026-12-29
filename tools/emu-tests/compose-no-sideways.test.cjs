'use strict';
/* 11/30 オーナー「投稿フォームがずれる。動く。スワイプしたらね（スマホ版）」。
   入力欄が枠より少しはみ出すと、フォーム（overflow:auto）が横にもスクロールでき、指で横に動いていた。
   スマホの幅で、絵本の見た目（emu-ehon.css）を当てた投稿フォームが横に動かないこと・入力欄が枠に収まることを確かめる。 */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '../../frontend/public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let server, base, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8');
    fs.createReadStream(file).pipe(res);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

test('スマホ：投稿フォームは横に動かない。タイトル・本文の欄は枠に収まる（絵本の見た目でも）', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  try {
    await page.goto(base + '/knowledge.html', { waitUntil: 'domcontentloaded' });
    /* 字体の @import は外へ取りに行くので外す（外への通信は止めている） */
    await page.addStyleTag({ content: fs.readFileSync(path.join(ROOT, 'emu-theme/emu-ehon.css'), 'utf8').replace(/@import[^;]*;/g, '') });
    await page.evaluate(() => { const o = document.getElementById('composer'); o.classList.add('open'); o.setAttribute('aria-hidden', 'false'); });
    const form = page.locator('#composeForm');
    await form.waitFor();
    /* 前に起きたのと同じ形：中のものが枠より広くなっても */
    await page.evaluate(() => { document.getElementById('title').style.width = '130%'; });
    const r = await page.evaluate(() => {
      const f = document.getElementById('composeForm');
      f.scrollLeft = 80;
      const fr = f.getBoundingClientRect();
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      return { scrollLeft: f.scrollLeft, overflowX: getComputedStyle(f).overflowX, formRight: fr.right, title: box('title').right, body: box('body').right };
    });
    assert.equal(r.overflowX, 'hidden');
    assert.equal(r.scrollLeft, 0, '横にスクロールしない（指で横に動かない）');
    assert.ok(r.title <= r.formRight, 'タイトルの欄は枠に収まる');
    assert.ok(r.body <= r.formRight, '本文の欄は枠に収まる');
    /* テーマの選択肢は今までどおり横に送れる（overflow-x:auto のまま） */
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('composeThemes')).overflowX), 'auto');
  } finally { await ctx.close(); }
});
