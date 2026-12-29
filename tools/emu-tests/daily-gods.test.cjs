'use strict';
/* 日常の神々（11/30 オーナーの7つの直し）。
   ① 大きすぎ ② 対戦カードゲームらしい画面 ③ 上下に動かさずに遊べる ④ 召喚の演出が見える
   ⑤ 絵が切れる ⑥ お札（入れ替え・千里眼・返し罠） ⑦ 不具合 */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../../frontend/public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' };
let server, base, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(viewport = { width: 390, height: 700 }, { reduced = true } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(base + '/daily-gods/index.html');
  await page.waitForFunction(() => window.__dailyGods && [...document.querySelectorAll('#gg-hand img')].every(i => i.complete));
  return { ctx, page, errors };
}
const inView = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.height > 0;
}, sel);

test('①③ スマホでもパソコンでも1画面に収まり、上下に動かさずに遊べる（場・手札・召喚ボタンが全部見える）', async () => {
  for (const vp of [{ width: 390, height: 700 }, { width: 360, height: 560 }, { width: 1280, height: 900 }]) {
    const { ctx, page, errors } = await open(vp);
    try {
      const m = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }));
      assert.ok(m.sh <= m.ih && m.sw <= m.iw, `はみ出し ${JSON.stringify(m)}`);
      for (const sel of ['#gg-back', '#gg-field', '#gg-hand', '#gg-play', '#gg-charms']) assert.ok(await inView(page, sel), `${vp.width}x${vp.height} で ${sel} が見えない`);
      const handH = await page.evaluate(() => document.getElementById('gg-hand').getBoundingClientRect().height);
      assert.ok(handH <= vp.height * 0.3, `手札が大きすぎる ${handH}`);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }
});

test('⑤ 19柱それぞれの絵があり、縦横比を保って見せる（伸ばしたり、大きな絵をずらして切ったりしない）', async () => {
  for (let i = 0; i < 19; i++) assert.ok(fs.existsSync(path.join(ROOT, 'daily-gods/cards', String(i).padStart(2, '0') + '.jpg')), 'カード ' + i);
  const { ctx, page } = await open();
  try {
    await page.click('#gg-menu-btn'); await page.click('[data-tab=catalog]');
    const r = await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('#gg-catalog img.art')];
      await Promise.all(imgs.map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); }));
      return { n: imgs.length, ok: imgs.every(i => i.naturalWidth > 100), fit: getComputedStyle(imgs[0]).objectFit, bg: imgs.some(i => getComputedStyle(i).backgroundImage !== 'none') };
    });
    assert.deepEqual(r, { n: 19, ok: true, fit: 'cover', bg: false });
    const css = fs.readFileSync(path.join(ROOT, 'daily-gods/game.css'), 'utf8');
    assert.doesNotMatch(css, /gods(-extra)?\.jpg/, '大きな絵の切り出しはもう使わない');
  } finally { await ctx.close(); }
});

test('④ 召喚すると、場（画面の中）で両方の神の演出・VS・ダメージの数字が見える。終わると次へ進める', async () => {
  const { ctx, page, errors } = await open({ width: 390, height: 700 }, { reduced: false });
  try {
    await page.evaluate(() => { const s = __dailyGods.state; s.cCharms.trap = 0; s.cTrap = false; });
    await page.click('.godcard >> nth=0');
    await page.click('#gg-play');
    await page.waitForSelector('#gg-pslot .summon');
    assert.equal(await page.locator('#gg-play').isVisible(), true, '戦っている間もボタンの場所は残る（手札が動かない）');
    assert.equal(await page.locator('#gg-play').innerText(), '召喚中…');
    await page.waitForSelector('#gg-cslot .summon');
    assert.match(await page.locator('#gg-vs').getAttribute('class'), /on/);
    assert.ok(await inView(page, '#gg-pslot .summon'), '自分の神の演出が画面の中');
    assert.ok(await inView(page, '#gg-cslot .summon'), 'CPUの神の演出が画面の中');
    await page.waitForSelector('#gg-next:not([hidden])', { timeout: 8000 });
    const s = await page.evaluate(() => { const st = __dailyGods.state; return { vis: st.visual, php: st.p.hp, chp: st.c.hp }; });
    assert.equal(await page.locator('#gg-php').innerText(), `気力 ${s.php} / 24`);
    assert.equal(await page.locator('#gg-chp').innerText(), `気力 ${s.chp} / 24`);
    assert.ok(await inView(page, '#gg-next'));
    await page.click('#gg-next');
    assert.equal(await page.evaluate(() => __dailyGods.state.round), 2);
    assert.equal(await page.locator('.godcard').count(), 3);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('⑥ 入れ替え札：えらんだ手札を山札に戻し、ランダムに1枚引く。1回だけ', async () => {
  const { ctx, page } = await open();
  try {
    assert.equal(await page.locator('[data-charm=swap]').isDisabled(), true, 'カードをえらぶ前は押せない');
    await page.click('.godcard >> nth=0');
    const out = await page.evaluate(() => __dailyGods.state.selected);
    const deckBefore = await page.evaluate(() => __dailyGods.state.p.deck.length);
    await page.click('[data-charm=swap]');
    const r = await page.evaluate(() => { const s = __dailyGods.state; return { hand: s.p.hand.slice(), deck: s.p.deck.slice(), sel: s.selected, left: s.pCharms.swap }; });
    assert.equal(r.hand.length, 3);
    assert.ok(!r.hand.includes(out), '戻したカードは手札に無い');
    assert.ok(r.deck.includes(out), '戻したカードは山札に入る');
    assert.equal(r.deck.length, deckBefore);
    assert.equal(new Set([...r.hand, ...r.deck]).size, 19, '19柱が1枚ずつのまま');
    assert.equal(r.left, 0);
    assert.equal(await page.locator('[data-charm=swap]').isDisabled(), true, '2回目は使えない');
    assert.match(await page.locator('[data-charm=swap]').innerText(), /使用済み/);
    assert.equal(await page.locator('#gg-play').isDisabled(), false, '引いたカードがそのまま選ばれていて召喚できる');
  } finally { await ctx.close(); }
});

test('⑥ 千里眼札：CPUがえらんだ神が場に見える', async () => {
  const { ctx, page } = await open();
  try {
    await page.click('[data-charm=peek]');
    const cpu = await page.evaluate(() => __dailyGods.gods[__dailyGods.state.cpu].name);
    assert.match(await page.locator('#gg-cslot').innerText(), new RegExp(cpu));
    assert.match(await page.locator('#gg-cslot').innerText(), /千里眼/);
    assert.equal(await page.locator('[data-charm=peek]').isDisabled(), true);
  } finally { await ctx.close(); }
});

test('⑥ 返し罠：受けるダメージを半分（切り上げ）にして残りを返す。受けなければ空振り。CPUも使い、罠は召喚まで見えない', async () => {
  const { ctx, page, errors } = await open();
  try {
    const r = await page.evaluate(() => {
      const { resolve } = __dailyGods;
      const P = () => ({ hp: 20, last: 0, lastHeal: 0, nextBonus: 0 });
      /* あなた：キャベ神（攻0・防0）　CPU：ドセイロン（攻6） → 6 のところ 3 だけ受け、3 を返す */
      const a = resolve(P(), P(), 8, 13, { p: true });
      /* 受けるダメージが0（CPU：キャベ神）なら空振り */
      const b = resolve(P(), P(), 13, 8, { p: true });
      /* 両方が罠：返した分はもう一度は返らない（ドセイロン同士：6-1=5 → 3受けて2返す） */
      const c = resolve(P(), P(), 13, 13, { p: true, c: true });
      return { a: [a.toP, a.toC, a.backC], b: [b.toP, b.toC, b.backC], c: [c.toP, c.toC] };
    });
    assert.deepEqual(r.a, [3, 3, 3]);
    assert.deepEqual(r.b, [0, 6, 0]);
    assert.deepEqual(r.c, [5, 5]);
    /* 画面：罠を仕掛ける → 仕掛け中。もう一度押すと外せる（まだ使っていない） */
    await page.click('[data-charm=trap]');
    assert.match(await page.locator('[data-charm=trap]').innerText(), /仕掛け中/);
    await page.click('[data-charm=trap]');
    assert.equal(await page.evaluate(() => __dailyGods.state.pCharms.trap), 1);
    /* CPU の罠は召喚の前には見えない（お札の数の表示が変わらない） */
    const hidden = await page.evaluate(() => {
      const g = __dailyGods; let seen = 0, shown = 0;
      for (let i = 0; i < 300; i++) {
        g.start(); const s = g.state; s.round = 17; s.cCharms.trap = 1; g.lockCPU();
        if (s.cTrap) { seen++; g.start(); }
      }
      g.start(); const s = g.state; s.cCharms.trap = 1; s.round = 17;
      while (!s.cTrap) { s.cCharms.trap = 1; g.lockCPU(); }
      document.querySelector('[data-charm=peek]').click();
      shown = document.getElementById('gg-ccharms').textContent.includes('🌀');
      return { seen, shown };
    });
    assert.ok(hidden.seen > 50, 'CPU も終盤には罠を使う');
    assert.equal(hidden.shown, true, '仕掛けたあとも、召喚まではお札が残っているように見える');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('⑦ 運送の神の +2 は攻撃する神だけ（回復だけの神は攻撃しない）。重複の神は +2 が乗っても最大8', async () => {
  const { ctx, page } = await open();
  try {
    const r = await page.evaluate(() => {
      const { power } = __dailyGods;
      const self = { hp: 20, last: 6, lastHeal: 0, nextBonus: 2 }, other = { hp: 20, last: 0, lastHeal: 0, nextBonus: 0 };
      return { cabbage: power(8, self, other).atk, forgive: power(4, self, other).atk, king: power(13, self, other).atk, echo: power(5, self, other).atk };
    });
    assert.deepEqual(r, { cabbage: 0, forgive: 0, king: 8, echo: 8 });
  } finally { await ctx.close(); }
});

test('⑦ 最後まで遊べる：19戦（または決着）で結果の画面が出て、戦績が残り、もう一度遊べる', async () => {
  const { ctx, page, errors } = await open();
  try {
    for (let i = 0; i < 19; i++) {
      if (!(await page.locator('#gg-over').isHidden())) break;
      await page.click('.godcard >> nth=0');
      await page.click('#gg-play');
      await page.waitForFunction(() => ['result', 'end'].includes(__dailyGods.state.phase));
      if (await page.evaluate(() => __dailyGods.state.phase === 'end')) break;
      await page.click('#gg-next');
    }
    await page.waitForSelector('#gg-over:not([hidden])');
    assert.match(await page.locator('#gg-over-title').innerText(), /勝利|敗北|引き分け/);
    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('dailyGods.record.v1')));
    assert.equal(rec.win + rec.lose + rec.draw, 1);
    await page.click('#gg-over-again');
    assert.equal(await page.evaluate(() => __dailyGods.state.round), 1);
    assert.equal(await page.locator('#gg-over').isHidden(), true);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('遊び方・図鑑・記録はメニューの中（画面を長くしない）。カードはもう一度タップで大きく見られる', async () => {
  const { ctx, page } = await open();
  try {
    assert.equal(await page.locator('#gg-sheet').isHidden(), true);
    await page.click('#gg-menu-btn');
    assert.match(await page.locator('[data-pane=rules]').innerText(), /返し罠/);
    await page.click('[data-tab=log]');
    assert.equal(await page.locator('[data-pane=log]').isVisible(), true);
    await page.click('#gg-sheet [data-close]');
    await page.click('.godcard >> nth=1');
    await page.click('.godcard >> nth=1');
    assert.equal(await page.locator('#gg-zoom').isVisible(), true);
    await page.click('#gg-zoom-play');
    await page.waitForFunction(() => ['result', 'end'].includes(__dailyGods.state.phase));
    assert.equal(await page.locator('#gg-zoom').isHidden(), true);
  } finally { await ctx.close(); }
});
