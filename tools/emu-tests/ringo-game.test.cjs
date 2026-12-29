'use strict';
/* 林檎の方程式（11/30 オーナーの5つの直し）。
   ① 偏りすぎ（ほぼ必ず勝てた）　② 臨場感（場面・顔・効いたときの動き）　③ 毎回同じ（その日の機嫌・相手の手・出来事）
   ④ レベルアップ（端末に残る・特典・★）　⑤ 不具合（結果の二重表示・風呂場の手番・手札が尽きると止まる・降りても経験値）
   と、遊んでいる間は問い合わせの💬を隠すこと。 */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../../frontend/public');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let server, base, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
    fs.createReadStream(file).pipe(res);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

async function open({ fast } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (fast) await page.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f) => st(f, 0); });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(base + '/ringo-game.html');
  return { ctx, page, errors };
}
async function startWith(page, sit, oppName) {
  await page.click('text=スキップしてプレイ');
  await page.click(`.sit-c:has-text("${sit}")`);
  await page.click('#btn-sit-nxt');
  await page.click(`.opp-c:has-text("${oppName}")`);
  await page.click('#btn-opp-nxt');
}

test('② 対戦の画面に場面・相手の大きな顔・今日の機嫌が出る。カードを出すと相手が揺れて数字が出る', async () => {
  const { ctx, page, errors } = await open();
  try {
    await startWith(page, '職場', '上司');
    await page.locator('#g-battle-work .stage').waitFor();
    assert.match(await page.locator('#g-battle-work .stage-mood').innerText(), /今日の相手：(ふつう|機嫌がいい|機嫌が悪い|急いでいる|興味しんしん)/);
    assert.equal(await page.locator('#opp-big').innerText(), '👔');
    assert.equal(await page.locator('#opp-face').innerText(), '😠');
    const before = await page.evaluate(() => G.eHP);
    await page.evaluate(() => { const i = G.hand.findIndex(c => c.p > 0); playCard(i, false, 'work'); });
    assert.ok(await page.evaluate(() => G.eHP) < before, 'カードが効く');
    assert.match(await page.locator('#dmg-pop').getAttribute('class'), /on/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('① 相手ごとに「刺さる／苦手」があり、効き目が変わる。全員に設定がある', async () => {
  const { ctx, page } = await open();
  try {
    const r = await page.evaluate(() => {
      const missing = [];
      for (const s of ['home', 'school', 'park']) for (const o of ALL_OPPS[s]) if (!PROFILES[s + ':' + o.id]) missing.push(s + ':' + o.id);
      for (const o of BATH_THEMES) if (!PROFILES['bath:' + o.id]) missing.push('bath:' + o.id);
      for (const o of WORK_OPPS) if (!PROFILES['work:' + o.id]) missing.push('work:' + o.id);
      G.sit = 'work'; G.opp = WORK_OPPS.find(o => o.id === 'boss'); G.extraLike = null;
      return { missing, like: affinity({ t: 'データ' }), dis: affinity({ t: '感情' }), none: affinity({ t: '準備' }) };
    });
    assert.deepEqual(r, { missing: [], like: 'like', dis: 'dislike', none: '' });
  } finally { await ctx.close(); }
});

test('① 勝ち負けが偏りすぎない：うまく打っても必ずは勝てない（前はほぼ100%）。手ごわい相手はふつうの相手より勝ちにくい', async () => {
  const { ctx, page, errors } = await open({ fast: true });
  try {
    const rate = await page.evaluate(async () => {
      const sleep = () => new Promise(r => setTimeout(r, 0));
      const play = async (sit, id, n) => {
        let w = 0;
        const list = sit === 'work' ? WORK_OPPS : ALL_OPPS[sit];
        for (let i = 0; i < n; i++) {
          G.level = 1; G.sit = sit; G.opp = list.find(o => o.id === id); G.workOpp = sit === 'work' ? G.opp : null; G.bathTheme = null;
          startBattle();
          for (let k = 0; k < 300 && !G.ended; k++) {
            if (G.turn === 'player' && G.hand.length) {
              let bi = 0, bs = -1;
              G.hand.forEach((c, j) => { let sc = c.p + (G.known[c.t] === 'like' ? 1.5 : 0) - (G.known[c.t] === 'dislike' ? 1.5 : 0); if (c.p === 0) sc = 0.5; if (sc > bs) { bs = sc; bi = j; } });
              playCard(bi, false, sit === 'work' ? 'work' : '');
            }
            await sleep();
          }
          if (document.getElementById('r-ttl').textContent.includes('成功')) w++;
        }
        return w / n;
      };
      const normal = (await play('home', 'mother', 60) + await play('park', 'parent', 60)) / 2;
      const hard = (await play('work', 'boss', 60) + await play('home', 'father', 60)) / 2;
      return { normal, hard };
    });
    assert.ok(rate.normal < 0.97, 'ふつうの相手でも必ずは勝てない：' + rate.normal);
    assert.ok(rate.normal > 0.5, 'ふつうの相手には半分以上勝てる：' + rate.normal);
    assert.ok(rate.hard < rate.normal, '手ごわい相手の方が勝ちにくい：' + JSON.stringify(rate));
    assert.ok(rate.hard > 0.2, '手ごわい相手にも勝てる：' + rate.hard);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('③ その日の機嫌と相手の手が毎回変わる（同じ相手でも）', async () => {
  const { ctx, page } = await open();
  try {
    const r = await page.evaluate(() => {
      const moods = new Set(), acts = new Set();
      G.sit = 'home'; G.opp = ALL_OPPS.home.find(o => o.id === 'father');
      for (let i = 0; i < 80; i++) { setupBattle(); moods.add(G.mood.id); G.eHP = G.eMax - 2; acts.add(pickEnemyAction()); }
      return { moods: moods.size, acts: [...acts].sort() };
    });
    assert.ok(r.moods >= 4, '機嫌は4種類以上出る');
    assert.ok(r.acts.length >= 5, '相手の手は5種類以上：' + r.acts);
  } finally { await ctx.close(); }
});

test('④ 経験値・レベル・学んだ法律・★は端末に残る。レベルで特典が付く。降りたら経験値なし', async () => {
  const { ctx, page } = await open();
  try {
    await startWith(page, '家', '母');
    await page.evaluate(() => { G.pHP = G.pMax; G.xp = 95; endGame(true, '交渉成功！'); });
    const r1 = await page.evaluate(() => ({ level: G.level, laws: G.acquiredLaws.length, stored: JSON.parse(localStorage.getItem('ringo.progress.v1')) }));
    assert.equal(r1.level, 2);
    assert.equal(r1.laws, 1);
    assert.equal(r1.stored.level, 2);
    assert.equal(r1.stored.stars['home:mother'], 3, '気力が満タンで勝つと★3');
    assert.match(await page.locator('#r-lv').innerText(), /レベルアップ！[\s\S]*開始時にバフ \+1/);
    assert.doesNotMatch(await page.locator('#r-msg').innerText(), /^交渉成功！/, '見出しと同じ「交渉成功！」をもう一度出さない');
    await page.reload();
    const r2 = await page.evaluate(() => ({ level: G.level, laws: G.acquiredLaws.length }));
    assert.deepEqual(r2, { level: 2, laws: 1 }, '開き直してもレベルと法律が残る（前は Lv.1 に戻った）');
    assert.match(await page.locator('#title-progress').innerText(), /Lv\.2 交渉士/);
    /* 特典：Lv.2 は開始時にバフ +1、Lv.3 は手札5枚、Lv.4 は気力+1 */
    const perks = await page.evaluate(() => {
      G.sit = 'home'; G.opp = ALL_OPPS.home[0];
      const at = lv => { G.level = lv; setupBattle(); return { buff: G.buff, hand: handSize(), pMax: G.pMax, redraw: G.redrawLeft }; };
      return [at(1), at(2), at(3), at(4), at(5)];
    });
    assert.deepEqual(perks.map(p => [p.buff, p.hand, p.pMax, p.redraw]), [[0,4,5,0],[1,4,5,0],[1,5,5,0],[1,5,6,0],[1,5,6,1]]);
    /* 降りたら経験値なし */
    await page.evaluate(() => { G.level = 2; G.xp = 10; saveProgress(); });
    await startWith(page, '家', '父');
    await page.click('#g-battle .btn-stop');
    assert.equal(await page.evaluate(() => G.xp), 10, '停止で降りたら経験値は増えない（前は +5）');
    /* 相手を選ぶ画面に★と手ごわさ */
    await page.click('text=もう一度プレイ');
    await page.click('.sit-c:has-text("家")'); await page.click('#btn-sit-nxt');
    assert.match(await page.locator('.opp-c:has-text("母") .stars').innerText(), /★★★/);
    assert.equal(await page.locator('.opp-c:has-text("父") .hard').count(), 1);
  } finally { await ctx.close(); }
});

test('⑤ 風呂場の最初は「あなたのターン」。手札が尽きても山札を切り直して続けられる', async () => {
  const { ctx, page } = await open();
  try {
    await startWith(page, '風呂場', '過去の後悔');
    assert.equal(await page.locator('#turn-lbl-bath').innerText(), 'あなたのターン', '前は「内なる声のターン」と出ていた');
    const r = await page.evaluate(() => {
      G.eHP = 999; G.eMax = 999; G.pHP = 999; G.pMax = 999;
      let plays = 0;
      for (let i = 0; i < 20; i++) { if (!G.hand.length) break; G.turn = 'player'; playCard(0, true, 'bath'); plays++; G.turn = 'player'; }
      return { plays, hand: G.hand.length };
    });
    assert.equal(r.plays, 20, '20回出せる（カードは6枚しかないが、使ったカードを切り直す）');
    assert.ok(r.hand > 0);
  } finally { await ctx.close(); }
});

test('遊んでいる間は問い合わせの💬を隠す（閉じたら戻す）', () => {
  const at = INDEX.indexOf('function openRingoGame()');
  const fn = INDEX.slice(at, at + 1400);
  assert.match(fn, /classList\.add\('room2-open'\)/);
  const close = INDEX.slice(INDEX.indexOf('function closeRingoGame()'), INDEX.indexOf('function closeRingoGame()') + 300);
  assert.match(close, /classList\.remove\('room2-open'\)/);
});
