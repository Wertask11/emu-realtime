/* SchoolParkCity 中央地区：実ブラウザ（ヘッドレス Chromium・ソフトウェア描画）で歩いて確かめる。
   受入条件（基本設計書 10章）：入口から内部へ・1F→4F をスロープで・大階段に座る・屋上庭園・
   落下／壁抜け／移動不能が無い・光の柱で星空デッキへ・水には入れない。
   playwright は tools/guild-tests のものを使う（npm ci 済みであること）。 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.join(__dirname, '../guild-tests/node_modules/playwright'));
const PUB = path.join(__dirname, '../../frontend/public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let server, browser, page, base;
const D = Math.PI / 180, pol = (r, b) => [r * Math.sin(b * D), -r * Math.cos(b * D)];

before(async () => {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.join(PUB, u);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  /* 外の API（Render・Google Fonts）には出ない。読めなかったときの表示で動くことも確かめる */
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('spc.quality', 'low'); } catch (e) {} });
  await page.goto(base + '/schoolpark/district.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.SPCD, null, { timeout: 120000 });
});
after(async () => { await browser?.close(); server?.close(); });

const ev = (fn, ...a) => page.evaluate(fn, ...a);

test('起動：City Gate に立ち、北へ歩ける（並木道は歩行速度 4.5m/s）', async () => {
  await ev(() => SPCD.teleport('gate'));
  const p = await ev(() => SPCD.sim(4, 'KeyW', 0));
  assert.ok(p[2] < 500 - 15 && p[2] > 500 - 20, '北へ進んでいない: ' + p);
  assert.ok(Math.abs(p[1]) < .2);
});

test('外観から内部へ：南の入口からグレートホール（1F）へ入れる', async () => {
  /* 入口（方位166–194°）から入り、書架の柱（R29.6・方位180°）の脇を通って中央広場へ */
  await ev(() => SPCD.place(0, 0, 60));
  const r = await ev(() => SPCD.walkTo([[0, 34], [1.6, 29.5], [0, 20]], 30));
  assert.ok(Math.hypot(r.p[0], r.p[2] - 20) < 1, '入口を通れない: ' + JSON.stringify(r));
});

test('環状スロープ：1F から 4F（+15m）まで歩いて上がれる', async () => {
  const pts = []; for (let k = 1; k <= 3 * 36; k++) pts.push(pol(24.25, 200 + k * 10));
  const [x0, z0] = pol(24.25, 200);
  await ev(([x, z]) => SPCD.place(x, 0, z), [x0, z0]);
  const r = await ev(p => SPCD.walkTo(p, 400), pts);
  assert.ok(Math.abs(r.p[1] - 15) < .4, '4F に着いていない: ' + JSON.stringify(r));
});

test('4F から空中ブリッジを渡って屋上庭園（+15m）へ', async () => {
  const [x0, z0] = pol(36, 45), [x1, z1] = pol(62, 45);
  await ev(([x, z]) => SPCD.place(x, 15, z), [x0, z0]);
  const r = await ev(p => SPCD.walkTo(p, 30), [[x1, z1]]);
  assert.ok(Math.hypot(r.p[0] - x1, r.p[2] - z1) < 1 && Math.abs(r.p[1] - 15.08) < .3, '屋上庭園に渡れない: ' + JSON.stringify(r));
});

test('庭園大階段（東）：地上から +15m の屋上庭園へ', async () => {
  await ev(() => SPCD.place(114, 0, 0));
  const r = await ev(() => SPCD.walkTo([[66, 0]], 40));
  assert.ok(r.p[1] > 14.5, '上がれない: ' + JSON.stringify(r));
});

test('周辺棟（LEARN）：1F→2F の曲線階段', async () => {
  const b0 = 315 - 28, pts = []; for (let b = b0 + 2; b <= b0 + 15; b += 1) pts.push(pol(54.5, b));
  const [x, z] = pol(54.5, b0 + .5);
  await ev(([x, z]) => SPCD.place(x, 0, z), [x, z]);
  const r = await ev(p => SPCD.walkTo(p, 30), pts);
  assert.ok(Math.abs(r.p[1] - 5) < .3, '2F に上がれない: ' + JSON.stringify(r));
});

test('光の柱：4F から星空デッキ（+24m）へ上がる', async () => {
  const [cx, cz] = pol(14, 200);
  await ev(([x, z]) => SPCD.place(x * 1.35, 15, z * 1.35), [cx, cz]);
  const r = await ev(p => SPCD.walkTo(p, 1.6), [[cx, cz]]);
  assert.ok(Math.abs(r.p[1] - 24) < .5, '星空デッキへ上がらない: ' + JSON.stringify(r));
});

test('大階段に座る・立つ（UI の操作）', async () => {
  const [x, z] = pol(15, 225);
  await ev(([x, z]) => SPCD.place(x, 2.5, z), [x, z]);
  await ev(() => SPCD.step(.5));
  await ev(() => SPCD.sit(true));
  let s = await ev(() => SPCD.state()); assert.equal(s.seated, true);
  const before = s.p; await ev(() => SPCD.sim(1, 'KeyW')); s = await ev(() => SPCD.state());
  assert.deepEqual(s.p, before, '座っているのに動いた');
  await ev(() => SPCD.sit(false)); s = await ev(() => SPCD.state()); assert.equal(s.seated, false);
});

test('水には入れない（Folia のラグーン）', async () => {
  await ev(() => SPCD.place(220, .5, 300));
  const r = await ev(() => SPCD.walkTo([[220, 340]], 10));
  /* コンパス広場は FA+(0,74) の半径13.4。南の縁から先はラグーン */
  assert.ok(r.p[2] < 304 + 13.6, '水の上を歩けてしまう: ' + JSON.stringify(r));
});

test('壁抜けしない：外周ガラスに向かって歩いても外へ出ない（2F）', async () => {
  await ev(() => SPCD.place(0, 5, -35));
  const r = await ev(() => SPCD.walkTo([[0, -45]], 6));
  assert.ok(Math.hypot(r.p[0], r.p[2]) < 39.6, 'ガラスを抜けた: ' + JSON.stringify(r));
});

test('落下からの復帰：床の無いところに出ても、最後に立っていた場所へ戻る', async () => {
  await ev(() => SPCD.place(0, 0, 30)); await ev(() => SPCD.step(.2));
  await ev(() => SPCD.drop(9000, 50, 9000));
  const p = await ev(() => SPCD.step(3.5));
  assert.ok(Math.hypot(p[0], p[2] - 30) < 1, '戻らない: ' + p);
});

test('近づくと操作が出る：知恵の樹・書架・City Portal', async () => {
  for (const [id, xyz] of [['tree', [0, 0, 8]], ['shelf0', [...[0, 5, 0]]], ['portal', [-100, 0, 0]]]) {
    let at = xyz; if (id === 'shelf0') { const [x, z] = pol(27.4, 11.25); at = [x, 5, z]; }
    await ev(a => SPCD.place(...a), at); await page.waitForTimeout(400);
    const s = await ev(() => SPCD.state()); assert.equal(s.near, id, id + ' の操作が出ない: ' + JSON.stringify(s));
  }
});

test('読めないデータを作らない：公開 API に届かないときは「読めませんでした」', async () => {
  await page.waitForTimeout(500);
  const note = await page.textContent('#dataNote');
  assert.match(note, /読み込めませんでした/);
  const d = await ev(() => { const x = SPCD.data(); return { f: x.fields, q: x.quests, e: x.events }; });
  assert.equal(d.f, null); assert.equal(d.q, null); assert.equal(d.e, null);
});
