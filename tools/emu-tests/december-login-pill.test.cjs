'use strict';
/* 12月の「挑戦納めカレンダー」：開いたら「今日のログインボーナス」の札を出す（11/30 オーナー「ちゃんと12月イベントに向けてできてる？ログボとか」）。
   受け取りの「報酬を受け取る」はプロフィールの奥にしか無かったので、12月のあいだだけ画面の上に知らせる。
   - 押すといつもの受け取りの窓（wsOpenRewards）を開く。押した日・×の日・受け取り済みの日は、その日は出さない
   - 12月以外・ログインしていない・EMUER v2 が止まっているときは出さない
   - 札の額は backend/emuer-v2/calendar.js・jpyc-gifts.js と同じ */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const calendar = require('../../backend/emuer-v2/calendar');
const { DAYS: JPYC_DAYS } = require('../../backend/emuer-v2/jpyc-gifts');

const ROOT = path.join(__dirname, '../../frontend/public');
const page = (day, { account = '0x' + 'a'.repeat(40), enabled = true } = {}) => `<!doctype html><meta charset="utf-8"><body><script>
window.__EMU_PILL_DATE = ${JSON.stringify(day)};
window.connectedAccount = ${JSON.stringify(account)};
window.opened = 0;
window.wsOpenRewards = () => { window.opened++; };
window.emuerV2ConfigOnce = async () => ({ enabled: ${enabled}, chainId: 137 });
window.calOpened = 0; window.spCalendarOpen = () => { window.calOpened++; };
</script><script src="/december-login-pill.js"></script></body>`;

let server, base, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/test') {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      return res.end(page(url.searchParams.get('day'), { account: url.searchParams.get('account') ?? undefined, enabled: url.searchParams.get('enabled') !== '0' }));
    }
    const file = path.normalize(path.join(ROOT, url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    fs.createReadStream(file).pipe(res);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

async function openAt(p, q) {
  await p.goto(base + '/test?' + new URLSearchParams(q));
  await p.evaluate(() => window.emuLoginPillCheck());
  return p.locator('#emuLoginPill');
}

test('12/25：札に今日の額（+100 EMUER＋30 JPYC・クリスマス）を出し、押すと受け取りの窓を開く。その日はもう出さない', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  try {
    const pill = await openAt(p, { day: '2026-12-25' });
    await pill.waitFor();
    assert.match(await pill.innerText(), /🎄 今日のログインボーナス \+100 EMUER＋30 JPYC（クリスマス） 受け取る ›/);
    const box = await pill.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, 'スマホの幅からはみ出さない');
    await p.locator('[data-login-pill-open]').click();
    assert.equal(await p.evaluate(() => window.opened), 1, 'いつもの受け取りの窓を開く');
    assert.equal(await pill.count(), 0);
    const again = await openAt(p, { day: '2026-12-25' });
    assert.equal(await again.count(), 0, '押した日は、開き直しても出さない');
    const next = await openAt(p, { day: '2026-12-26' });
    await next.waitFor();
    assert.match(await next.innerText(), /\+20 EMUER 受け取る/, '次の日はまた出す（ふだんの日は JPYC なし）');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('×で閉じた日・受け取り済みと分かった日は出さない', async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  try {
    let pill = await openAt(p, { day: '2026-12-01' });
    await pill.waitFor();
    await p.locator('[data-login-pill-close]').click();
    assert.equal(await p.evaluate(() => window.opened), 0, '×では窓を開かない');
    assert.equal(await (await openAt(p, { day: '2026-12-01' })).count(), 0);
    pill = await openAt(p, { day: '2026-12-02' });
    await pill.waitFor();
    await p.evaluate(() => window.dispatchEvent(new Event('emu-login-claimed')));
    assert.equal(await pill.count(), 0, '受け取り済みと分かったら閉じる');
    assert.equal(await (await openAt(p, { day: '2026-12-02' })).count(), 0);
  } finally { await ctx.close(); }
});

test('12月以外・ログインしていない・EMUER v2 が止まっているときは出さない', async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  try {
    for (const q of [{ day: '2026-11-30' }, { day: '2027-01-01' }, { day: '2026-12-03', account: '' }, { day: '2026-12-03', enabled: '0' }]) {
      assert.equal(await (await openAt(p, q)).count(), 0, JSON.stringify(q));
    }
  } finally { await ctx.close(); }
});

test('札の額はサーバー（calendar.js・jpyc-gifts.js）と同じ', async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  try {
    await p.goto(base + '/test?day=2026-12-01');
    for (let d = 1; d <= 31; d++) {
      const day = '2026-12-' + String(d).padStart(2, '0');
      assert.equal(await p.evaluate(x => window.emuLoginPillAmountFor(x), day), calendar.loginAmountFor(day), day);
    }
    const src = fs.readFileSync(path.join(ROOT, 'december-login-pill.js'), 'utf8');
    const jp = JSON.parse(src.match(/var JPYC = (\{[^}]*\})/)[1].replace(/'/g, '"'));
    assert.deepEqual(jp, { ...JPYC_DAYS });
  } finally { await ctx.close(); }
});

/* 12/1 オーナー「ログボ受け取った後、同じ場所に次回予告…次回につながるような導線入れて。毎日入ってもらう」 */
test('受け取ったら、同じ場所に次回予告：連続日数・あしたの額・次の特別な日まであと何日・今月の合計。カレンダーへ行ける。×の日は出さない', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  try {
    const pill = await openAt(p, { day: '2026-12-02' });
    await pill.waitFor();
    const before = await pill.boundingBox();
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('emu-login-claimed', { detail: { month: { claimedDays: 2, streak: 2, earned: 40, max: 1000 } } })));
    const next = p.locator('#emuLoginNext');
    await next.waitFor();
    assert.equal(await pill.count(), 0, '受け取る札は消える');
    const text = await next.innerText();
    assert.match(text, /受け取り済み/);
    assert.match(text, /🔥 2日連続/);
    assert.match(text, /あした（12\/3）も \+20 EMUER/);
    assert.match(text, /次の特別な日：12\/5 週末のクエストDay \+60 EMUER＋10 JPYC（あと3日）/);
    assert.match(text, /今月 40 \/ 1000 EMUER/);
    const box = await next.boundingBox();
    assert.ok(Math.abs(box.y - before.y) < 4, '同じ場所（画面の上）に出す');
    assert.ok(box.x >= 0 && box.x + box.width <= 390, 'スマホの幅からはみ出さない');
    await p.locator('[data-login-next-calendar]').click();
    assert.equal(await p.evaluate(() => window.calOpened), 1, 'カレンダーを開ける');
    /* 開き直しても、その日はたたんだ形で出す（連続日数は覚えている） */
    const again = await openAt(p, { day: '2026-12-02' });
    assert.equal(await again.count(), 0);
    await next.waitFor();
    assert.equal(await next.getAttribute('data-folded'), '1');
    assert.match(await next.innerText(), /🔥2日連続・あした（12\/3）も \+20 EMUER/);
    await p.locator('[data-login-next-body]').click();
    assert.equal(await next.getAttribute('data-folded'), '0', '押すと開く');
    await p.locator('[data-login-next-close]').click();
    assert.equal(await next.count(), 0);
    await openAt(p, { day: '2026-12-02' });
    assert.equal(await p.locator('#emuLoginNext').count(), 0, '×の日は出さない');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('次回予告：あしたが特別な日なら大きく知らせる。12/31 は完走のあいさつ', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  try {
    for (const [day, want] of [['2026-12-24', /あしたは「クリスマス」！ \+100 EMUER＋30 JPYC/], ['2026-12-31', /完走おつかれさま/]]) {
      await openAt(p, { day });
      await p.evaluate(() => window.dispatchEvent(new Event('emu-login-claimed')));
      const next = p.locator('#emuLoginNext');
      await next.waitFor();
      assert.match(await next.innerText(), want, day);
      assert.doesNotMatch(await next.innerText(), /連続|今月/, 'サーバーの数が無いときは出さない');
    }
  } finally { await ctx.close(); }
});
