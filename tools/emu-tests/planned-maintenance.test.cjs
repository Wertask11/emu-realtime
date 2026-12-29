'use strict';
/* 11/30 オーナー「明日午前中だけメンテナンスにして、運営以外誰も入れないようにして」。
   maintenance.json の from〜until のあいだ、運営以外にはメンテナンス中の画面を出す（理由の文は message）。
   運営のアドレスでログインしている端末には出さない。from より前に開いた画面にも、from になったら出す。until を過ぎたら出さない。
   本物の index.html から、メンテナンスの画面と出し方の部分を切り出して確かめる。 */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../../frontend/public');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const start = INDEX.indexOf('<div id="emuMaintenance"');
const end = INDEX.indexOf('</script>', INDEX.indexOf("window.emuPlannedMaintenance = function")) + '</script>'.length;
const BLOCK = INDEX.slice(start, end);
const PLANNED = JSON.parse(fs.readFileSync(path.join(ROOT, 'maintenance.json'), 'utf8'));

let server, base, browser, served = {};
before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/maintenance.json') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(served)); }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    const wallet = url.searchParams.get('wallet');
    res.end(`<!doctype html><meta charset="utf-8"><body><script>${wallet ? `localStorage.setItem('emuWallet', ${JSON.stringify(wallet)});` : 'localStorage.clear();'}</script>${BLOCK}</body>`);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

const iso = (ms) => new Date(ms).toISOString();
async function open(json, wallet) {
  served = json;
  const page = await browser.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(base + '/' + (wallet ? '?wallet=' + wallet : ''));
  await page.waitForTimeout(400);
  return page;
}
const shown = (page) => page.evaluate(() => !document.getElementById('emuMaintenance').hidden);

test('いまの分（maintenance.json）：12/1 夕方からの大規模改修・運営は入れる・データは消えていない', () => {
  assert.equal(PLANNED.from, '2026-12-01T00:00:00+09:00');
  /* 12/2：オーナーの指示で、いったん解除（until を過去）にすることがある。解除中かどうかではなく、日時として正しいかを見る */
  assert.ok(Number.isFinite(Date.parse(PLANNED.until)) && Date.parse(PLANNED.until) >= Date.parse(PLANNED.from));
  assert.equal(PLANNED.operatorsOnly, true);
  assert.match(PLANNED.message, /改修/); assert.match(PLANNED.message, /データは消えていません/);
});

test('あいだ：運営以外には出す。理由の文と再開の時刻を出す。運営のアドレスの端末には出さない', async () => {
  const now = Date.now();
  const json = { from: iso(now - 60000), until: iso(now + 3600000), operatorsOnly: true, message: '冬の模様替え中です。' };
  let page = await open(json);
  try {
    assert.equal(await shown(page), true, 'ログインしていない人');
    assert.equal(await page.locator('.emu-mt-why').innerText(), '冬の模様替え中です。');
    assert.match(await page.locator('#emuMaintenanceWhen').innerText(), /ごろ（日本時間）に再開する予定です/);
  } finally { await page.close(); }
  page = await open(json, '0x' + 'a'.repeat(40));
  try { assert.equal(await shown(page), true, '運営でない人'); } finally { await page.close(); }
  page = await open(json, '0x195f4478ee3865ee1dd360b79e121c638bdd42ac');
  try { assert.equal(await shown(page), false, '俺たちの青春（SchoolParkパスポート）は入れる'); } finally { await page.close(); }
  page = await open(json, '0x8ab838ebb2e3bf160bc61b7182d348a8500b35f7');
  try { assert.equal(await shown(page), false, 'メンマ（スマホ）は入れる'); } finally { await page.close(); }
  /* 11/30 オーナー「この２つだけ」：運営のほかのアカウント（単3電池）はメンテナンス中は入れない */
  page = await open(json, '0x66a676fdb1d45914472d3e0b53c75c8d0cfd2a98');
  try { assert.equal(await shown(page), true, '単3電池は入れない'); } finally { await page.close(); }
  page = await open(json, '0xDCC687C05F130E57597A8525771299A4EFB6EDF7');
  try { assert.equal(await shown(page), false, '俺たちの青春（実ウォレット・大文字でも）は入れる'); } finally { await page.close(); }
});

test('始まる前に開いた画面にも、始まったら出す。終わったあとは出さない', async () => {
  const now = Date.now();
  let page = await open({ from: iso(now + 1500), until: iso(now + 3600000), operatorsOnly: true, message: 'x' });
  try {
    assert.equal(await shown(page), false, 'まだ始まっていない');
    await page.waitForFunction(() => !document.getElementById('emuMaintenance').hidden, null, { timeout: 5000 });
  } finally { await page.close(); }
  page = await open({ from: iso(now - 7200000), until: iso(now - 1000), operatorsOnly: true });
  try { assert.equal(await shown(page), false, '終わったら出さない'); } finally { await page.close(); }
  page = await open({});
  try { assert.equal(await shown(page), false, '何も無ければ出さない'); } finally { await page.close(); }
});

test('上限（無料枠）のときの文は今までどおり（理由を渡さなければ差しかえない）', async () => {
  const page = await open({});
  try {
    await page.evaluate(() => window.emuShowMaintenance(Date.now() + 3600000));
    assert.match(await page.locator('.emu-mt-why').innerText(), /混み合いました/);
  } finally { await page.close(); }
});

test('Firestore outage remains visible after operator identity arrives; no extra login can bypass the outage', async () => {
  const page = await open({ from: iso(Date.now() - 1000), until: iso(Date.now() + 3600000), operatorsOnly: true, message: '改修中' });
  try {
    const retryAt = Date.now() + 1800000;
    await page.route('https://emu-realtime.onrender.com/api/auth/status', r => r.fulfill({ json: { maintenance: true, retryAt } }));
    assert.equal(await page.evaluate(() => window.emuCheckMaintenance()), true);
    assert.equal(await page.locator('#emuMaintenanceOp').isVisible(), false);
    await page.evaluate(() => {
      window.connectedAccount = '0x195f4478ee3865ee1dd360b79e121c638bdd42ac';
      window.dispatchEvent(new CustomEvent('schoolpark-id', { detail: { schoolParkId: 'SP-OWNER-FIXTURE' } }));
    });
    assert.equal(await shown(page), true);
    assert.equal(Number(await page.evaluate(() => localStorage.getItem('emu.quotaUntil'))), retryAt);
  } finally { await page.close(); }
});

/* 11/30 オーナー「運営だけ入れてほかは入れない形にして。最初の頃それしてたでしょ」：
   ログインしていない端末でも、メンテナンス画面の「運営の方はこちら（ログイン）」からログインできる。
   運営ならそのまま入れて、運営でなければメンテナンス画面に戻す。LINE などで画面を移って戻ってきても、ログインを待つ */
test('「運営の方はこちら」：ログイン画面に進める。運営なら入れる・運営でなければ戻す。画面を移って戻っても待つ', async () => {
  const now = Date.now();
  const json = { from: iso(now - 60000), until: iso(now + 3600000), operatorsOnly: true, message: '冬の模様替え中です。' };
  let page = await open(json);
  try {
    await page.getByRole('button', { name: '運営の方はこちら（ログイン）' }).click();
    assert.equal(await shown(page), false, 'ログイン画面に進める');
    await page.evaluate(() => { window.connectedAccount = '0x8ab838ebb2e3bf160bc61b7182d348a8500b35f7'; });
    await page.waitForTimeout(1200);
    assert.equal(await shown(page), false, 'メンマ（スマホ）はそのまま入れる');
  } finally { await page.close(); }
  page = await open(json);
  try {
    await page.getByRole('button', { name: '運営の方はこちら（ログイン）' }).click();
    await page.evaluate(() => { window.connectedAccount = '0x' + 'b'.repeat(40); });
    await page.waitForFunction(() => !document.getElementById('emuMaintenance').hidden, null, { timeout: 13000 }); /* パスポートIDが届くのを最大10秒待ってから決める */
    assert.match(await page.locator('#emuMaintenance').innerText(), /このアカウントは運営ではないため、再開までお待ちください。/);
    assert.equal(await page.locator('#emuMaintenanceOp').count(), 1, 'ボタンは1つだけ');
    assert.match(await page.locator('#emuMaintenanceOp').innerText(), /ログアウトして入り直す/, '運営ではないアカウントのときは、ログアウトして入り直す');
  } finally { await page.close(); }
  /* LINE のログインで画面を移って戻ってきた（同じタブ・sessionStorage に印）：メンテナンス画面を出さずにログインを待つ */
  page = await open(json);
  try {
    await page.getByRole('button', { name: '運営の方はこちら（ログイン）' }).click();
    await page.reload();
    await page.waitForTimeout(400);
    assert.equal(await shown(page), false, '戻ってきてもログイン画面のまま');
    await page.evaluate(() => { localStorage.setItem('emuWallet', '0x' + 'c'.repeat(40)); });
    await page.waitForFunction(() => !document.getElementById('emuMaintenance').hidden, null, { timeout: 13000 }); /* パスポートIDが届くのを最大10秒待ってから決める */
  } finally { await page.close(); }
});

/* 11/30 オーナーからパスポートID：アドレスが変わっても、2つのアカウントのパスポートIDなら入れる */
test('パスポートID（俺たちの青春・メンマ）でも入れる。ほかのパスポートは入れない。あとから届いても閉じる', async () => {
  const now = Date.now();
  const json = { from: iso(now - 60000), until: iso(now + 3600000), operatorsOnly: true, message: 'x' };
  let page = await open(json, '0x' + 'd'.repeat(40));
  try {
    assert.equal(await shown(page), true, 'アドレスだけでは分からない');
    await page.evaluate(() => { window._spIdentity = { schoolParkId: 'SP-MYZH-V5K9-MTVN-X1JX' }; window.dispatchEvent(new CustomEvent('schoolpark-id')); });
    assert.equal(await shown(page), false, '俺たちの青春のパスポートIDが届いたら閉じる');
  } finally { await page.close(); }
  page = await open(json);
  try {
    await page.getByRole('button', { name: '運営の方はこちら（ログイン）' }).click();
    await page.evaluate(() => { window.connectedAccount = '0x' + 'e'.repeat(40); setTimeout(() => { window._spIdentity = { schoolParkId: 'SP-Z29B-SE17-XZRA-7AZS' }; }, 1500); });
    await page.waitForTimeout(3000);
    assert.equal(await shown(page), false, 'メンマのパスポートIDが少し遅れて届いても入れる');
  } finally { await page.close(); }
  page = await open(json, '0x' + 'f'.repeat(40));
  try {
    await page.evaluate(() => { window._spIdentity = { schoolParkId: 'SP-AAAA-BBBB-CCCC-DDDD' }; window.dispatchEvent(new CustomEvent('schoolpark-id')); });
    assert.equal(await shown(page), true, 'ほかのパスポートは入れない');
  } finally { await page.close(); }
});

/* 12/1 オーナー：テスト用の別アカウント（緑茶）でログインしたままメンテナンスになり、運営のアカウントに入り直せなかった */
test('運営ではないアカウントでログインしたままの端末：「運営の方はこちら」でいったんログアウトして、運営のログインを待つ', async () => {
  const now = Date.now();
  const json = { from: iso(now - 60000), until: iso(now + 3600000), operatorsOnly: true, message: '改修中です。' };
  const page = await open(json, '0x' + 'd'.repeat(40));
  try {
    assert.equal(await shown(page), true);
    assert.match(await page.locator('#emuMaintenanceOp').innerText(), /ログアウトして入り直す/);
    await page.evaluate(() => { window.CHES = { logout() { window.__logout = 1; } }; });
    await page.locator('#emuMaintenanceOp').click();
    assert.equal(await page.evaluate(() => window.__logout), 1, 'ログアウトする');
    assert.ok(await page.evaluate(() => sessionStorage.getItem('emu.opLogin')), '読み込み直したら、ログイン画面のまま運営のログインを待つ');
  } finally { await page.close(); }
});

/* 12/1 オーナー「テストのために新しいアカウントを作るとメンテ画面になる」：運営で入ったことのある端末なら、新しいアカウントでも入れる */
test('運営で入ったことのある端末は、テスト用の新しいアカウントでも入れる（ほかの端末の新しいアカウントは入れない）', async () => {
  const now = Date.now();
  const json = { from: iso(now - 60000), until: iso(now + 3600000), operatorsOnly: true, message: '改修中です。' };
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  served = json;
  try {
    await page.goto(base + '/?wallet=0x195f4478ee3865ee1dd360b79e121c638bdd42ac'); await page.waitForTimeout(400);
    assert.equal(await shown(page), false, '俺たちの青春');
    await page.goto(base + '/?wallet=0x' + 'e'.repeat(40)); await page.waitForTimeout(400);
    assert.equal(await shown(page), false, '同じ端末で作ったテスト用のアカウント');
  } finally { await ctx.close(); }
  const other = await open(json, '0x' + 'e'.repeat(40));
  try { assert.equal(await shown(other), true, 'ほかの端末'); } finally { await other.close(); }
});
